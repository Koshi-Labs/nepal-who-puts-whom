// Prints the circle as JSON: places, lines and names in both languages. The Koshi Labs post draws its figure from it.
// Run: node scripts/export_circle.mjs > circle.json
import { readFileSync } from 'node:fs';
import { radial } from '../src/map/radial.ts';
import { TEXT } from '../src/text.ts';

const { offices, links } = JSON.parse(readFileSync(new URL('../src/data/map.json', import.meta.url), 'utf8'));
const { nodes, regions, path } = radial(offices, links, false);
const round = (n) => +n.toFixed(1);

console.log(JSON.stringify({
  regions: regions.map(({ group, d, label }) => ({
    id: group, en: TEXT.en.map.groups[group], ne: TEXT.ne.map.groups[group], d, x: round(label.x), y: round(label.y), rotate: label.rotate,
  })),
  offices: nodes.map(({ id, x, y, w, label }) => {
    const { en, ne } = offices.find((o) => o.id === id);
    return { id, en: en.name, ne: ne.name, x: round(x), y: round(y), r: round(w / 2), chars: label.chars };
  }),
  // Hearings are left out, as on the map before an office is chosen
  links: links.filter(({ type }) => type !== 'hearing').map(({ from, to, type }) => ({ from, to, type, d: path(from, to) })),
}, null, 1));
