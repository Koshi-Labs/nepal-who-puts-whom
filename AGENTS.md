# Who puts whom in office

An interactive map of Nepal's federal offices, in Nepali and English, and the tables behind it. `README.md` explains the files, `data/README.md` the columns.

- Change facts only in the tables in `data/`, then run `uv run scripts/build_map_data.py`. Never edit `src/data/map.json` or `public/constitution/` by hand.
- Every link needs a constitution article and a source. Every named officeholder needs an official page and the date it was read. If no official page confirms someone, leave the name empty.
- An office's `id` never changes meaning. It is in shared addresses, such as `?office=president`.
- Write every sentence in both languages. The build script stops if one is missing or a page would show the other script.
- The map describes. It does not score, rank or argue, and its colours never match a party.
- The offices' places are set by hand in `src/map/topdown.ts` and `src/map/radial.ts`, each with a wide and a phone version. A new office or link needs a place or route in all four.
- After a change to the page, look at it in both languages, both shapes and both themes, on a wide screen and at 375 pixels.
- `docs/map-*.png` and `public/share-*.png` are pictures of the page. Take them again when its look or title changes.
- The Koshi Labs post draws the circle from `scripts/export_circle.mjs`. After a change to an office, a link or the circle, run it again for the post.
- When something is unconfirmed, say so under "Known limits" in the README.
- For a new version, change the number and date in `CITATION.cff`, `pyproject.toml` and the README's "Cite" section, then make a GitHub release with the same number.
- Every push to `main` publishes the site.
