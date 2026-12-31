"""Read the Nepali constitution PDF, whose own text layer is scrambled (ह and त both copy out as ि).

The page is drawn with glyph numbers, and the embedded font still holds the tables that turn
characters into glyphs. This reads those tables backwards, puts the letters in typing order, and
then draws every line again with the same font to check that the same glyphs come out.

Needs macOS: scripts/pdf_glyphs.swift reads the pages and draws the check.
"""
import json
import re
import struct
import subprocess
import tempfile
from pathlib import Path

SWIFT = Path(__file__).resolve().parent / "pdf_glyphs.swift"
REPH = "\ue000"  # the hook drawn over a syllable, until it is put back in front of it
JOINER = "\ue001"  # a space that takes no room: an invisible joiner in the file
ALLOWED_DIFFERENCES = 10  # lines that may redraw differently: ligature choices and doubled marks in the file

# Slips in the government file itself, checked against the page image.
TYPOS = {
    "सटृा": "सट्टा",
    "कार्र्\u200dय": "कार्य",
    "सम्पूर्र्\u200dण": "सम्पूर्ण",
    "८) राष्ट्रिय प्राकृतिक": "(८) राष्ट्रिय प्राकृतिक",  # Article 250(8) lacks its opening bracket
}


def u16(b, o):
    return struct.unpack_from(">H", b, o)[0]


def tables(font):
    out = {}
    for i in range(u16(font, 4)):
        tag, _, off, size = struct.unpack_from(">4sIII", font, 12 + 16 * i)
        out[tag.decode("latin1")] = font[off:off + size]
    return out


def cmap(t):
    """Glyph number -> the character the font maps straight to it."""
    out = {}
    for i in range(u16(t, 2)):
        platform, _, off = struct.unpack_from(">HHI", t, 4 + 8 * i)
        if platform != 3 or u16(t, off) != 4:
            continue
        n = u16(t, off + 6) // 2
        ends, starts, deltas, ranges = (off + 14, off + 16 + 2 * n, off + 16 + 4 * n, off + 16 + 6 * n)
        for s in range(n):
            start, end = u16(t, starts + 2 * s), u16(t, ends + 2 * s)
            delta, ro = u16(t, deltas + 2 * s), u16(t, ranges + 2 * s)
            for c in range(start, min(end, 0xFFFE) + 1):
                g = (c + delta) & 0xFFFF if not ro else u16(t, ranges + 2 * s + ro + 2 * (c - start))
                if ro and g:
                    g = (g + delta) & 0xFFFF
                # Prefer the Devanagari character when a glyph serves two.
                if g and (g not in out or (0x0900 <= c <= 0x097F and not 0x0900 <= ord(out[g]) <= 0x097F)):
                    out[g] = chr(c)
    return out


def coverage(t, o):
    if u16(t, o) == 1:
        return [u16(t, o + 4 + 2 * i) for i in range(u16(t, o + 2))]
    out = []
    for i in range(u16(t, o + 2)):
        out.extend(range(u16(t, o + 4 + 6 * i), u16(t, o + 6 + 6 * i) + 1))
    return out


def gsub(t):
    """Glyph number -> [(glyphs it replaces, lookup)], and which features each lookup serves."""
    features, lookups = u16(t, 6), u16(t, 8)
    used_by = {}
    for i in range(u16(t, features)):
        tag, off = struct.unpack_from(">4sH", t, features + 2 + 6 * i)
        f = features + off
        for j in range(u16(t, f + 2)):
            used_by.setdefault(u16(t, f + 4 + 2 * j), set()).add(tag.decode("latin1"))
    made = {}
    for index in range(u16(t, lookups)):
        look = lookups + u16(t, lookups + 2 + 2 * index)
        for s in range(u16(t, look + 4)):
            kind, o = u16(t, look), look + u16(t, look + 6 + 2 * s)
            if kind == 7:  # a pointer to the real table
                kind, o = u16(t, o + 2), o + struct.unpack_from(">I", t, o + 4)[0]
            if kind not in (1, 3, 4):
                continue
            covered = coverage(t, o + u16(t, o + 2))
            if kind == 1:
                for n, g in enumerate(covered):
                    new = (g + u16(t, o + 4)) & 0xFFFF if u16(t, o) == 1 else u16(t, o + 6 + 2 * n)
                    made.setdefault(new, []).append(((g,), index))
            elif kind == 3:
                for n, g in enumerate(covered):
                    alt = o + u16(t, o + 6 + 2 * n)
                    for j in range(u16(t, alt)):
                        made.setdefault(u16(t, alt + 2 + 2 * j), []).append(((g,), index))
            else:
                for n, first in enumerate(covered):
                    group = o + u16(t, o + 6 + 2 * n)
                    for j in range(u16(t, group)):
                        lig = group + u16(t, group + 2 + 2 * j)
                        rest = [u16(t, lig + 4 + 2 * k) for k in range(u16(t, lig + 2) - 1)]
                        made.setdefault(u16(t, lig), []).append(((first, *rest), index))
    return made, used_by


class Font:
    def __init__(self, path):
        self.path = path
        t = tables(Path(path).read_bytes())
        self.cmap = cmap(t["cmap"])
        self.made, self.used_by = gsub(t["GSUB"])
        self.known = {}

    def read(self, g, seen=()):
        """The characters the font turns into glyph g, or None."""
        if g in self.cmap:
            return self.cmap[g]
        for parts, lookup in self.made.get(g, []):
            if g in seen:
                break
            pieces = [self.read(p, (*seen, g)) for p in parts]
            if not all(pieces):
                continue
            text = "".join(pieces)
            # A half letter taking the under-stroke stays half: the virama goes after the ra.
            if len(pieces) == 2 and pieces[0].endswith("\u094d") and pieces[1] == "\u094d\u0930":
                text = pieces[0][:-1] + "\u094d\u0930\u094d"
            if text == "\u0930\u094d":  # the same two characters, drawn three ways
                features = self.used_by.get(lookup, set())
                if "rphf" in features:
                    text = REPH  # a hook over the syllable
                elif "half" in features:
                    text += "\u200d"  # the eyelash, as in पुर्‍याउनु
                else:
                    text = "\u094d\u0930"  # a stroke under the consonant
            return text
        return None

    def text(self, g):
        if g not in self.known:
            self.known[g] = self.read(g)
            assert self.known[g] is not None, f"the font gives no characters for glyph {g}"
        return self.known[g]


CONSONANT = "[\u0915-\u0939\u0958-\u095f]\u093c?"
CLUSTER = f"(?:{CONSONANT}\u094d[\u200c\u200d]?)*{CONSONANT}"
PREBASE = re.compile(f"\u093f({CLUSTER})")
REPHED = re.compile(f"({CLUSTER}[\u093e-\u094c\u0962\u0963]*[\u0901-\u0903]?){REPH}")


def typed(s):
    """Glyphs run in the order drawn. Put them in the order typed."""
    s = re.sub(f"(?<=\u094d){JOINER}+(?=[\u0915-\u0939])", "\u200d", s).replace(JOINER, "")
    s = REPHED.sub("\u0930\u094d\\1", PREBASE.sub("\\1\u093f", s))
    s = s.replace("\u0907" + REPH, "\u0908").replace("\u0908" + REPH, "\u0908")  # ई is इ with the hook
    return " ".join(s.split())


def mended(s):
    """Fix what the file itself got wrong, once the text is known to match the page."""
    # A few letters were typed in the old Preeti font, which draws Nepali over Latin codes.
    s = s.replace("\u00a5", "\u0930\u094d\u200d").replace("\u092am", "\u092b")
    s = re.sub("([\u093e-\u094c]?)\u00ab", "\u094d\u0930\\1", s)
    # A dotted circle marks a vowel sign typed twice, or ahead of its anusvara.
    s = s.replace("\u0902\u25cc\u0948", "\u0948\u0902")
    s = re.sub("(?<=[\u093e-\u094c])\u25cc[\u093e-\u094c]", "", s)
    for wrong, right in TYPOS.items():
        s = s.replace(wrong, right)
    return s


def assemble(doc, main, font):
    """[(x, text, glyphs)] for every line, top to bottom."""
    out = []
    for runs in doc["pages"]:
        rows = []  # within a line, keep the file's drawing order: a vowel mark may sit left of the next letter
        for x, y, f, codes, xs, size in runs:
            row = next((r for r in rows if abs(r[0] - y) < 4), None)
            if not row:
                rows.append(row := [y, []])
            row[1].append((x, f, codes, xs, size))
        for _, row in sorted(rows, key=lambda r: -r[0]):
            drawn = [(f, c, x, size) for _, f, codes, xs, size in row for c, x in zip(codes, xs)]
            s, glyphs = "", []
            for i, (f, c, x, size) in enumerate(drawn):
                if f == main:
                    glyphs.append(c)
                elif not f.startswith("TrueType"):  # bullets and the like
                    continue
                if c == (3 if f == main else 32):  # a space
                    takes_room = i + 1 == len(drawn) or drawn[i + 1][2] - x >= 0.12 * size
                    s += " " if takes_room else JOINER
                else:
                    s += font.text(c) if f == main else bytes([c]).decode("cp1252", "replace")
            if typed(s):
                out.append((round(min(r[0] for r in row)), typed(s), glyphs))
    return out


def with_joiners(font, out):
    """A copy of the font that also knows the two invisible joiners, so macOS does not switch fonts at them."""
    m = {ord(c): g for g, c in font.cmap.items()}
    m.update({0x200C: 3, 0x200D: 3})
    codes = sorted(m) + [0xFFFF]
    n = len(codes)
    ends = starts = struct.pack(f">{n}H", *codes)
    deltas = struct.pack(f">{n}H", *[(m[c] - c) & 0xFFFF if c != 0xFFFF else 1 for c in codes])
    sub = struct.pack(">7H", 4, 16 + 8 * n, 0, 2 * n, 0, 0, 0) + ends + b"\0\0" + starts + deltas + bytes(2 * n)
    table = struct.pack(">HHHHI", 0, 1, 3, 1, 12) + sub
    data = bytearray(Path(font.path).read_bytes())
    for i in range(u16(data, 4)):
        if data[12 + 16 * i:16 + 16 * i] == b"cmap":
            data += bytes(-len(data) % 4)
            struct.pack_into(">II", data, 20 + 16 * i, len(data), len(table))
    out.write_bytes(data + table)


def check(lines, font, tmp):
    """Draw each line again and count the lines whose glyphs differ from the page's."""
    with_joiners(font, tmp / "check.ttf")
    (tmp / "texts.json").write_text(json.dumps([text for _, text, _ in lines]), encoding="utf-8")
    run = subprocess.run(["swift", str(SWIFT), "shape", str(tmp / "check.ttf"), str(tmp / "texts.json")],
                         check=True, capture_output=True, text=True)
    drawn = json.loads(run.stdout.strip().splitlines()[-1])
    # Some lines take their spaces and punctuation from another font.
    plain = {g for g, c in font.cmap.items() if c in " \xa0().,-;:/"}
    keep = lambda glyphs: [g for g in glyphs if g not in plain and g != 0]
    differ = sum(keep(page) != keep(again) for (_, _, page), again in zip(lines, drawn) if keep(page))
    print(f"Nepali: {differ} of {len(lines)} lines redraw differently from the page")
    assert differ <= ALLOWED_DIFFERENCES, "the recovered text does not match the page"


def page_lines(pdf):
    """[(x, text)] for every line of the PDF."""
    with tempfile.TemporaryDirectory() as tmp:
        tmp = Path(tmp)
        subprocess.run(["swift", str(SWIFT), "read", str(pdf), str(tmp)], check=True, capture_output=True)
        doc = json.loads((tmp / "glyphs.json").read_text(encoding="utf-8"))
        main = next(f for f in doc["fonts"] if f.startswith("Type0") and "Kalimati" in f)
        font = Font(doc["fonts"][main]["file"])
        lines = assemble(doc, main, font)
        check(lines, font, tmp)
    return [(x, mended(text)) for x, text, _ in lines]
