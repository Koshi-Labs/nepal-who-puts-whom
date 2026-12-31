"""Write src/data/map.json from the hand-checked office tables in data/."""
import csv
import datetime as dt
import json
import re
from pathlib import Path

import nepali_datetime

ROOT = Path(__file__).resolve().parent.parent
REF = ROOT / "data"
GROUPS = {"people", "parliament", "executive", "judiciary", "commission", "subnational"}
TYPES = {"elects", "majority", "appoints", "recommends", "hearing", "member"}
ROLES = {"chair", "head", "member"}
# The parliament site's seat labels that would mislead as printed. "Direct" is what it calls an indirectly
# elected National Assembly seat; "Indirect" is its English for the proportional list (Nepali: समानुपातिक).
# "मनोनित" is its misspelling of मनोनीत.
SEATS = {"Direct": "", "प्रत्यक्ष": "", "Indirect": "Proportional list", "समानुपातिक": "समानुपातिक सूची", "मनोनित": "मनोनीत"}
# The parliament list's district names that differ from the usual spelling, checked against
# Koshi-Labs/nepal-map-base (data/places.csv).
DISTRICTS = {
    "en": {"Sankhubasabha": "Sankhuwasabha", "Nawalparasi": "Nawalparasi West", "Nawalparasi (East of Bardaghat Susta)": "Nawalparasi East"},
    "ne": {"अर्घाँखाची": "अर्घाखाँची", "ईलाम": "इलाम", "उदयपूर": "उदयपुर", "कन्चनपुर": "कञ्चनपुर", "काठमाण्डौ": "काठमाडौं",
           "खोटाङ्ग": "खोटाङ", "गुल्मि": "गुल्मी", "ताप्लेजुङ्ग": "ताप्लेजुङ", "तनहुं": "तनहुँ", "दाङ्ग": "दाङ", "धादिङ्ग": "धादिङ",
           "नवलपरासी": "नवलपरासी पश्चिम", "नवलपरासी (बर्दघाट सुस्ता पूर्व)": "नवलपरासी पूर्व", "पर्बत": "पर्वत", "बझाङ्ग": "बझाङ",
           "बागलुङ्ग": "बागलुङ", "बांके": "बाँके", "भक्तपूर": "भक्तपुर", "भोजपूर": "भोजपुर", "मनाङ्ग": "मनाङ", "मुस्ताङ्ग": "मुस्ताङ",
           "मोरङ्ग": "मोरङ", "रसूवा": "रसुवा", "लमजुङ्ग": "लमजुङ", "ललितपूर": "ललितपुर"},
}
# A zero-width joiner changes the word only in र्‍ (गर्‍यो). Elsewhere it is typing residue that splits letters.
JOINER = re.compile("(?<!र्)[\u200c\u200d]")
# Offices whose holders also sit in the member list.
FROM_PARLIAMENT = {"prime-minister", "ministers", "speaker", "deputy-speaker", "na-chair"}


NE_MONTHS = ["वैशाख", "जेठ", "असार", "साउन", "भदौ", "असोज", "कात्तिक", "मंसिर", "पुस", "माघ", "फागुन", "चैत"]
NE_DIGITS = str.maketrans("0123456789", "०१२३४५६७८९")


def date_text(lang, iso):
    """A date to print: Bikram Sambat in Nepali, as on the rest of the site."""
    if not iso:
        return ""
    d = dt.date.fromisoformat(iso)
    if lang == "en":
        return f"{d.day} {d:%B %Y}"
    n = nepali_datetime.date.from_datetime_date(d)
    return f"{n.year} {NE_MONTHS[n.month - 1]} {n.day}".translate(NE_DIGITS)


def rows(name):
    path = REF / name
    return list(csv.DictReader(path.open(encoding="utf-8"))) if path.exists() else []


offices = {}
for r in rows("offices.csv"):
    assert r["id"] not in offices, f"office twice: {r['id']}"
    assert r["group"] in GROUPS, f"unknown group: {r['group']}"
    assert r["source"] and r["name_en"] and r["name_ne"], f"incomplete office: {r['id']}"
    offices[r["id"]] = {
        "id": r["id"], "group": r["group"], "seats": int(r["seats"]) if r["seats"] else None,
        "article": r["article"], "source": r["source"],
        **{lang: {"name": r[f"name_{lang}"], "text": r[f"text_{lang}"]} for lang in ("en", "ne")},
        "holders": [],
    }

holders = rows("holders.csv")


def seat_names(r):
    """The person in a seat taken by one member of a many-person office, found by the role in holders.csv."""
    if not r["who"]:
        return {"en": "", "ne": ""}
    found = [h for h in holders if h["office"] == r["from"] and h["role_en"] == r["who"]]
    assert len(found) == 1 and found[0]["name_en"] and found[0]["name_ne"], f"{len(found)} holders for seat: {r['from']} {r['who']}"
    return {lang: found[0][f"name_{lang}"] for lang in ("en", "ne")}


links = []
for r in rows("links.csv"):
    assert r["from"] in offices and r["to"] in offices, f"link to unknown office: {r['from']} {r['to']}"
    assert r["type"] in TYPES, f"unknown link type: {r['type']}"
    assert r["source"] and r["article"], f"link without source: {r['from']} {r['to']}"
    assert r["step"] in {"", "1", "2", "3"}, f"bad step: {r['from']} {r['to']} {r['step']}"
    assert r["role"] in ROLES if r["type"] == "member" else not r["role"], f"bad role: {r['from']} {r['to']} {r['role']}"
    for key in ("in_en", "out_en", "in_ne", "out_ne"):
        assert r[key], f"no {key}: {r['from']} {r['to']}"
        mentioned = re.findall(r"\[[^\[\]()]+\]\(([^()]*)\)", r[key])
        assert mentioned and len(mentioned) == r[key].count("[") == r[key].count("]("), f"broken mention: {r[key]}"
        assert set(mentioned) <= offices.keys(), f"unknown office in: {r[key]}"
    who = seat_names(r)
    links.append({"from": r["from"], "to": r["to"], "type": r["type"], "article": r["article"], "source": r["source"],
                  "step": int(r["step"]) if r["step"] else None, "role": r["role"],
                  **{lang: {"in": r[f"in_{lang}"], "out": r[f"out_{lang}"], "who": who[lang]} for lang in ("en", "ne")}})


def holder(r, role):
    # A row with no name says no official page confirmed a holder on the date checked.
    named = bool(r["name_en"] or r["name_ne"])
    assert r["checked"] and bool(r["source"]) == named, f"incomplete holder: {r}"
    return {**{lang: {"name": r[f"name_{lang}"], "role": r[f"{role}_{lang}"], "since": date_text(lang, r["since"]), "checked": date_text(lang, r["checked"])}
               for lang in ("en", "ne")}, "source": r["source"]}


def tidy_seat(label, lang):
    """'काठमाण्डौ ९' as the parliament prints it, to 'काठमाडौं ९'."""
    district, number = re.fullmatch(r"(.*?)( [0-9०-९]+)?", SEATS.get(label, label)).groups()
    return DISTRICTS[lang].get(district, district) + (number or "")


def tidy_name(name, lang):
    """One way of writing initials, no courtesy titles, no stray joiners. Letters stay as the source has them."""
    name = JOINER.sub("", name)
    if lang == "en":
        return re.sub(r"\bKC\b", "K.C.", name)
    name = name.removeprefix("श्रीमति ").replace("वि. क.", "वि.क.")
    return re.sub(r"के\.सी(?!\.)", "के.सी.", name)


members = rows("members.csv")
for r in members:
    for lang in ("en", "ne"):
        r[f"seat_{lang}"] = tidy_seat(r[f"seat_{lang}"], lang)
        r[f"name_{lang}"] = tidy_name(r[f"name_{lang}"], lang)

# One person, one spelling.
spelled = lambda r: (r["name_en"], r["name_ne"])
fold = lambda r: re.sub(r"डा\.|ई\.|प्रा\.|\s", "", r["name_ne"]).replace("ी", "ि").replace("ू", "ु").replace("ब", "व")
for h in holders:
    if h["office"] in FROM_PARLIAMENT and h["name_ne"]:
        same = [m for m in members if fold(m) == fold(h)]
        assert len(same) != 1 or spelled(same[0]) == spelled(h), f"spelled differently in members.csv: {spelled(h)} / {spelled(same[0])}"
districts = [m["seat_en"] for m in members if m["office"] == "hor" and m["seat_en"] != SEATS["Indirect"]]
assert len(districts) == len(set(districts)), "two members for one constituency"

for r in holders:
    offices[r["office"]]["holders"].append(holder(r, "role"))
for r in members:
    offices[r["office"]]["holders"].append(holder(r, "seat"))

# Every word a page prints is in that page's script, in both languages, and clean.
printed = [*offices.values(), *links, *(h for o in offices.values() for h in o["holders"])]
for item in printed:
    assert [bool(v) for v in item["en"].values()] == [bool(v) for v in item["ne"].values()], f"missing in one language: {item['en']} / {item['ne']}"
    for lang, wrong in (("en", r"[\u0900-\u097f]"), ("ne", r"[A-Za-z0-9]")):
        for text in item[lang].values():
            shown = re.sub(r"\]\([^)]*\)", "]", text)  # what a mention links to is an office id
            assert not re.search(wrong, shown), f"wrong script on the {lang} page: {text}"
            assert text == text.strip() and "  " not in text and not JOINER.search(text), f"untidy text: {text!r}"

out = ROOT / "src/data/map.json"
out.write_text(json.dumps({"offices": list(offices.values()), "links": links}, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
print(f"map.json: {len(offices)} offices, {len(links)} links, {sum(len(o['holders']) for o in offices.values())} holders, {out.stat().st_size / 1000:.1f} kB")
