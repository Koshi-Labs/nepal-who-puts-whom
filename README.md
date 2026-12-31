# Who puts whom in office · कसले कसलाई पदमा पुर्‍याउँछ

An interactive map of Nepal's federal offices: who elects, appoints and recommends whom, and who holds each office now. In Nepali and English.

**[Open the map](https://koshi-labs.github.io/nepal-who-puts-whom/en/)** · **[नेपालीमा हेर्नुहोस्](https://koshi-labs.github.io/nepal-who-puts-whom/)**

Independent. Not affiliated with the Government of Nepal. This is an early version.

## What was checked, and what is still open

- **Who elects, appoints and recommends whom:** checked on 23 December 2026 against the article text of Constitute's English translation of the constitution.
- **Who holds each office:** from government, parliament, court and constitutional-body websites, read on 23 December 2026 and found again on each office's own website on 30 December 2026. Members of both houses are from parliament's own lists.
- **Constitution popups:** the text of each cited article, extracted by computer from the Nepal Law Commission's PDFs. The extraction has not been proofread, so rely on the [official text](https://lawcommission.gov.np/category/1807/).
- **Still open:** the Nepali wording of the offices and links has not been read by a native speaker. The site has not yet been tested on real phones or with screen readers.

Details and sources, row by row, are in [data/](data/).

Found a mistake? Please [open an issue](https://github.com/Koshi-Labs/nepal-who-puts-whom/issues) with a link to an official source.

## Principles

- The map describes; it does not score, rank or argue. Colours never match a party.
- An officeholder appears with name, office, start date and official source only.
- Where no official page confirms a holder, the office says so instead of guessing.

## Run it

Needs Node 22 or later.

```bash
npm ci
```

```bash
npm run dev
```

To change the data, edit the tables in `data/`, then rebuild `src/data/map.json` with [uv](https://docs.astral.sh/uv/):

```bash
uv run scripts/build_map_data.py
```

The script stops on a missing source, a missing language or a name spelled two ways. Every push to `main` publishes the site, and fails if `map.json` does not match the tables.

## Licence

- **Code:** [MIT](LICENSE).
- **Tables in `data/` and our own wording:** [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Please credit Koshi Labs.
- **Font:** a subset of [Newsreader](https://github.com/productiontype/Newsreader), © The Newsreader Project Authors, [SIL Open Font License 1.1](https://openfontlicense.org/).
- **Constitution text in `public/constitution/`:** published by the Nepal Law Commission. It is not ours and these licences do not cover it.
- The Koshi Labs name and logo are not covered by these licences.

Built by [Koshi Labs](https://github.com/Koshi-Labs). For maps of Nepal's places, see [nepal-map-base](https://github.com/Koshi-Labs/nepal-map-base).
