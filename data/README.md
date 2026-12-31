# Data

Four hand-checked tables with a source on every row. `scripts/build_map_data.py` turns them into `src/data/map.json`, the file the site reads.

| File | What it holds |
|---|---|
| `offices.csv` | The offices on the map, with a one-line description in each language. |
| `links.csv` | Who elects, appoints, recommends, hears or sits with whom, with the constitution article. |
| `holders.csv` | Who holds each office. |
| `members.csv` | Members of the House of Representatives and the National Assembly. |

## Columns

Columns that end in `_en` and `_ne` hold the same text in English and Nepali.

| Column | In | Meaning |
|---|---|---|
| `id` | offices | The office's ID, used by every other table and in the map's address |
| `office` | holders, members | ID of the office the person holds |
| `from`, `to` | links | ID of the office that acts, and of the office it acts on |
| `type` | links | `elects`, `majority` (gives its confidence), `recommends`, `hearing`, `appoints` or `member` (has a seat) |
| `group` | offices | `people`, `parliament`, `executive`, `judiciary`, `commission` or `subnational` |
| `seats` | offices | Number of seats, for the two houses of parliament |
| `article` | offices, links | Article of the constitution |
| `role_en`, `role_ne` | holders | Which post, where an office has more than one |
| `seat_en`, `seat_ne` | members | Constituency, or how the member was chosen |
| `since` | holders, members | Date the person took office, if the source gives it |
| `source`, `checked` | all, people only | Page the row comes from, and the date it was read |

## offices.csv and links.csv

Checked on 23 December 2026 against the article text of [Constitute's English translation](https://www.constituteproject.org/constitution/Nepal_2016) (revised 2016). The Nepali wording is our own, not the official text, and has not been read by a native speaker. In `links.csv`:

- `in_*` is the sentence shown in the `to` office's panel and `out_*` the one in the `from` office's panel. Offices are written `[shown words](office-id)`. An act done jointly has the same sentence on every row, so that the panel shows it once.
- `step` (1 to 3) is set only where the constitution fixes the order of filling the office: recommendation, any parliamentary hearing, appointment.
- `role` is `chair`, `head` or `member` for a seat on a body, blank otherwise.
- `who` is set only for a seat that one member of a many-person office takes. It repeats that person's `role_en` from `holders.csv`.

## holders.csv

Read on 23 December 2026 from government, parliament, court and constitutional-body websites; every named holder was found again on the office's own website on 30 December 2026. `since` is blank where the site gives no date. A row with no name means no official page could confirm a holder.

`name_en_source` is filled where the English spelling comes from an official page other than `source`, usually the office's own site switched to English. For the Attorney General, the National Women Commission chair and the Tharu Commission acting chair, the English spelling follows published news reports.

## members.csv

From parliament's own member lists for the [House of Representatives](https://hr.parliament.gov.np/en/members) and the [National Assembly](https://na.parliament.gov.np/), read on 23 December 2026 (275 of 275 and 57 of 59 seats listed; the site does not explain the other two). No start dates are published. The file keeps what the list prints.

## Spelling on the map

The build script tidies member and district names, and stops if a name is missing in one language, a page would show the other script, or one person is spelled two ways.

- District names follow the usual spelling where the parliament list differs (भक्तपूर becomes भक्तपुर), checked against [nepal-map-base](https://github.com/Koshi-Labs/nepal-map-base).
- Initials are written one way, courtesy titles (श्रीमति) are dropped, and stray zero-width joiners are removed. Titles such as डा. stay where a source prints them.
- Where a person is in two official lists with different spellings, the parliament member list wins.

## Constitution text

| File | What it holds | SHA-256 |
|---|---|---|
| raw/constitution-en/constitution-en.pdf | The Constitution of Nepal in English, with both amendments (202 pages). [Linked](https://giwmscdnone.gov.np/media/files/Constitution%20of%20Nepal%20(2nd%20amd.%20English)_xf33zb3.pdf) from the [Nepal Law Commission's page](https://www.lawcommission.gov.np/content/13437/nepal-s-constitution/), downloaded 23 Dec 2026 | `13e93bd7caf254c49229b09bf8b3a9ca8f7d4d8a2c5cc1c077150f553cab2176` |
| raw/constitution-ne/constitution-ne.pdf | The same in Nepali, dated भाद्र २०८१ (September 2024), with both amendments (183 pages). [Linked](https://giwmscdnone.gov.np/media/pdf_upload/%E0%A4%A8%E0%A5%87%E0%A4%AA%E0%A4%BE%E0%A4%B2%E0%A4%95%E0%A5%8B%20%E0%A4%B8_%E0%A4%82%E0%A4%B5%E0%A4%BF%E0%A4%A7%E0%A4%BE%E0%A4%A8%20unicode%20%E0%A4%AD%E0%A4%BE%E0%A4%A6%E0%A5%8D%E0%A4%B0%20%E0%A5%A8%E0%A5%A6%E0%A5%AE%E0%A5%A7_mtbuyjt.pdf) from the [Nepal Law Commission's constitution list](https://lawcommission.gov.np/category/1807/), downloaded 24 Dec 2026 | `5110a034bd4e37d5970a9515a4f9d937614b47509082642542aa3c004d1ff6b4` |

The text is the Nepal Law Commission's; reuse terms are not stated. The PDFs are not stored here: download them into `data/raw/` at the paths above to rebuild.

`uv run scripts/build_constitution.py` writes `public/constitution/en.json` and `ne.json`, the text of each article the map cites, for the popup. It needs macOS, for the system's PDF and text libraries. Run it again when a row cites a new article.

The Nepali PDF's own text copies out scrambled (ह and त both come out as ि), so `scripts/nepali_pdf.py` rebuilds it from the glyphs on each page and the tables in the embedded font, then draws every line again with that font: 7 of 4,889 lines differ. No native reader has proofread it.

Slips in the Nepali file, corrected in the script: सटृा for सट्टा, a doubled र in कार्य and सम्पूर्ण, a missing bracket in Article 250(8), seven vowel signs typed twice or out of order, and a few letters typed in the old Preeti font.
