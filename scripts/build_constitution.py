"""Write public/constitution/en.json and ne.json: the text of every article the map cites.

Both come from the Nepal Law Commission's PDFs in data/raw/. Needs macOS:
scripts/pdf_lines.swift reads the English PDF in the order it is seen, because the plain text
order detaches many article numbers from their headings. The Nepali PDF's text is scrambled, so
nepali_pdf.py rebuilds it from the glyphs.
"""
import csv
import json
import re
import subprocess
import tempfile
from pathlib import Path

import nepali_pdf

ROOT = Path(__file__).resolve().parent.parent
RAW = ROOT / "data/raw"
OUT = ROOT / "public/constitution"
ARTICLES = 308

# Sub-clause letters, so that a citation such as 153(1)(a) finds (क) too.
LETTERS = str.maketrans("कखगघङचछजझञ", "abcdefghij")
ENDS_SENTENCE = ("।", ",", ";", "ः", ":", "–", "—")


def english_lines():
    with tempfile.TemporaryDirectory() as tmp:
        out = Path(tmp) / "lines.txt"
        pdf = RAW / "constitution-en/constitution-en.pdf"
        subprocess.run(["swift", str(ROOT / "scripts/pdf_lines.swift"), str(pdf), str(out)], check=True, capture_output=True)
        split = (line.split("|", 1) for line in out.read_text(encoding="utf-8").splitlines() if "|" in line)
        return [(int(x), text) for x, text in split]


def join(a, b):
    # A hyphen or dash at the end of a line splits a compound word, unless it introduces a list.
    if a.endswith(("-", "–")) and not a.endswith((":-", ":–", "ः–", " -", " –")):
        return a + b
    return f"{a} {b}"


def level(x, text, before):
    """1 for a clause or proviso, 2 for a sub-clause, 0 for a wrapped line. Indents tell them apart."""
    if re.match(r"(Explanation|Provided)\b", text) or (x >= 125 and re.match(r"(तर[ ,]|स्पष्टीकरण)", text)):
        return 1
    marker = re.match(r"\(([^()\s]{1,3})\)", text)
    if not marker or x < 125:
        return 0
    number = marker[1].isdigit()
    if x > 200:  # deeper items; a wrapped line can also start with "(2)", so ask that the last one ended
        return 2 if before.endswith(ENDS_SENTENCE) else 0
    return 1 if number else 2


def parse(lines):
    """{number: [[level, text], ...]}"""
    articles, paras, part = {}, None, False
    for x, text in lines:
        if x > 200 and text.startswith(("Schedule-1", "अनुसूची")) and paras is not None:
            break
        if part and x > 200:  # the name under "Part-N"
            part = False
            continue
        part = x > 200 and text.startswith(("Part-", "भाग"))
        if part or text == "www.lawcommission.gov.np" or (x > 200 and text.isdigit()):  # footers, page numbers
            continue
        head = re.match(r"(\d{1,3})(?:\.\s*|\s+)(.*)", text)  # a Nepali heading may lack its stop or its space
        if x < 90 and head and int(head[1]) == len(articles) + 1:
            paras = articles[int(head[1])] = [[0, head[2]]]
        elif paras is None:
            continue
        elif found := level(x, text, paras[-1][1]):
            paras.append([found, text])
        else:
            paras[-1][1] = join(paras[-1][1], text)
    assert len(articles) == ARTICLES, f"found {len(articles)} of {ARTICLES} articles"
    return articles


def shape(paras):
    """Split off the heading, and give each paragraph the key a citation names: "2" or "2a"."""
    # A heading ends at its colon (ः in Nepali); a few lack it, so clause (1) also ends one.
    head = re.match(r"(.+?)(?::|ः(?=\s|\(|$)|\s+(?=\([1१]\)\s))(.*)", paras[0][1])
    assert head, f"no heading: {paras[0][1][:60]}"
    title, first = head[1], head[2].strip()
    body = ([[1 if first.startswith("(") else 0, first]] if first else []) + paras[1:]
    clause, sub, out = "", "", []
    for lvl, text in body:
        marker = re.match(r"\(([^()\s]{1,3})\)", text)
        number = marker and marker[1].isdigit()
        if lvl == 1 and number:
            clause = sub = str(int(marker[1]))
        elif lvl == 1:
            sub = clause
        elif lvl == 2 and marker and not number:
            sub = clause + marker[1].translate(LETTERS)
        out.append({"k": sub if lvl == 2 else clause, "l": lvl, "t": text})
    return {"title": title.strip(), "paras": out}


def cited():
    numbers = set()
    for name in ("offices.csv", "links.csv"):
        for row in csv.DictReader((ROOT / "data" / name).open(encoding="utf-8")):
            for item in row["article"].split(","):
                m = re.match(r"\s*(\d+)(?:-(\d+))?", item)
                if m:
                    numbers.update(range(int(m[1]), int(m[2] or m[1]) + 1))
    return sorted(numbers)


OUT.mkdir(parents=True, exist_ok=True)
for lang, lines in (("en", english_lines()), ("ne", nepali_pdf.page_lines(RAW / "constitution-ne/constitution-ne.pdf"))):
    articles = parse(lines)
    wanted = {str(n): shape(articles[n]) for n in cited()}
    out = OUT / f"{lang}.json"
    out.write_text(json.dumps(wanted, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    print(f"{out.name}: {len(wanted)} articles, {out.stat().st_size / 1000:.1f} kB")
