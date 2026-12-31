# Who puts whom in office in Nepal

Who elects, appoints and recommends whom in 26 of Nepal's federal offices and bodies, and who holds each one now. An interactive map in Nepali and English, and the tables behind it, with a constitution article for every link.

**[Open the map](https://koshi-labs.github.io/nepal-who-puts-whom/en/)** · **[नक्सा हेर्नुहोस्](https://koshi-labs.github.io/nepal-who-puts-whom/)** · Read about it in [English](https://koshilabs.prayashjoshi.com/who-puts-whom/) or [नेपाली](https://koshilabs.prayashjoshi.com/ne/who-puts-whom/)

<a href="https://koshi-labs.github.io/nepal-who-puts-whom/en/"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/map-dark.png"><img src="docs/map-light.png" alt="Map of Nepal's federal offices, with the people at the top and lines for votes, recommendations, appointments and seats"></picture></a>

## Quick start

```python
import pandas as pd

data = "https://raw.githubusercontent.com/Koshi-Labs/nepal-who-puts-whom/main/data/"
links = pd.read_csv(data + "links.csv")

# Whom does the Constitutional Council recommend, and under which article?
links.query("`from` == 'constitutional-council' and type == 'recommends'")[["to", "article"]]

# The President fills 16 offices. Who must recommend a name first?
filled = links.query("`from` == 'president' and type == 'appoints'")["to"]
links.query("type == 'recommends' and to in @filled")["from"].value_counts()
```

To link to one office on the map, add its ID to the address: [`?office=constitutional-council`](https://koshi-labs.github.io/nepal-who-puts-whom/en/?office=constitutional-council).

## Which file

| Table | One row for each |
|---|---|
| [`data/offices.csv`](data/offices.csv) | Office or body (26), and one for the people of Nepal, with its names, branch, seats and constitution articles |
| [`data/links.csv`](data/links.csv) | Link between two offices (79): a vote, recommendation, hearing, appointment or seat, with its article |
| [`data/holders.csv`](data/holders.csv) | Person in office, with the official page and the date it was read |
| [`data/members.csv`](data/members.csv) | Member of the House of Representatives (275) or the National Assembly (57) |

All four have Nepali and English text and join on the office ID. [data/README.md](data/README.md) explains the columns.

## Known limits

- **Rules, not practice:** the links show what the constitution says. They do not show how a rule was followed in a given case, or what other laws add, such as how the Constitutional Council makes its decisions.
- **Offices, not people:** a link joins two offices, so counting links does not count appointments. The Supreme Court is one office with up to 21 justices, and the seven inclusion commissions share one entry.
- **Who puts whom:** checked on 23 December 2026 against Constitute's English translation of the constitution, not against the Nepali original.
- **Who holds office:** read from official websites on 23 December 2026 and found again on each office's own website on 30 December 2026. Later changes are not included.
- **Missing names:** no official page confirmed the Leader of the Opposition, the chair of the National Human Rights Commission or the chair of the Muslim Commission, so the map says so.
- **Missing dates:** most official pages do not say when a person took office.
- **National Assembly:** parliament's own list names 57 of 59 members and does not explain the other two.
- **Constitution popups:** a computer extracted the text from the Nepal Law Commission's PDFs, and nobody has proofread it. Rely on the [official text](https://lawcommission.gov.np/category/1807/).
- **Nepali wording:** the names of offices and links have not been read by a native speaker.
- **Devices:** not yet tested on real phones or with screen readers.

Found a mistake? [Open an issue](https://github.com/Koshi-Labs/nepal-who-puts-whom/issues) with the office's name and a link to an official source.

## Principles

- The map describes; it does not score, rank or argue. Its colours never match a party.
- An officeholder appears with name, office, start date and official source only.
- If no official page confirms a holder, the map says so instead of guessing.

## Licence

| Part | Licence |
|---|---|
| Tables in `data/` and our own wording | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), with [the sources listed here](data/LICENSE.md). Please credit Koshi Labs |
| Code | [MIT](LICENSE) |
| Constitution text in `public/constitution/` | Published by the Nepal Law Commission. It is not ours, and these licences do not cover it |
| Font, a subset of [Newsreader](https://github.com/productiontype/Newsreader) | © The Newsreader Project Authors, [SIL Open Font License 1.1](https://openfontlicense.org/) |
| Koshi Labs name and logo | Not covered by these licences |

## Cite

If you use this in research, please cite it with the version you used:

```bibtex
@misc{joshi2026whoputswhom,
  author    = {Joshi, Prayash},
  title     = {Who puts whom in office in {Nepal}},
  year      = {2026},
  version   = {0.1.0},
  publisher = {Koshi Labs},
  url       = {https://github.com/Koshi-Labs/nepal-who-puts-whom}
}
```

> Joshi, P. (2026). *Who puts whom in office in Nepal* (Version 0.1.0) [Data set]. Koshi Labs. https://github.com/Koshi-Labs/nepal-who-puts-whom

To cite the article about it instead:

> Joshi, P. (2026). *Who puts whom in office in Nepal*. Koshi Labs. https://koshilabs.prayashjoshi.com/who-puts-whom/

## Build and check

Needs [uv](https://docs.astral.sh/uv/) and Node 22.23.4 or later.

```bash
uv run scripts/build_map_data.py    # check the tables and write src/data/map.json
npm ci
npm run dev                         # open the page on your own computer
```

The script stops on a missing source, a missing language or a name spelled two ways. Every push to `main` publishes the site, and stops if `map.json` does not match the tables.

Made by [Prayash Joshi](https://github.com/PrayashJoshi) at Koshi Labs. Independent, and not affiliated with the Government of Nepal. For maps of Nepal's places, see [nepal-map-base](https://github.com/Koshi-Labs/nepal-map-base).
