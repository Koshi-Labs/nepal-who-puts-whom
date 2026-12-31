import { arc } from 'd3-shape';
import type { Group, Layout, LayoutFn, Link, Office, Placed } from './types';

// The people sit in the centre. Each branch is a wedge cut into terraces, one per step: an office stands on terrace n
// when the shortest chain of votes, appointments and seats from the people to it has n links. A branch only begins
// where its first office does, so the courts and commissions float further out than the House. A phone has no room for
// a circle, so there the terraces become ripples running down the page from the people, one branch after another.
//
// label.y is the baseline of the label's FIRST line; further lines run downwards.

type Spot = [id: string, across: number, along: number, chars?: number];
type Point = [number, number];
type Circle = { x: number; y: number; r: number };

const PEOPLE = 54;
const size = (o: Office) => (o.id === 'people' ? PEOPLE * 2 : o.seats ? 20 + Math.sqrt(o.seats) * 1.3 : 22);

// Degrees run clockwise from the top.
const polar = (cx: number, cy: number, deg: number, r: number): Point => {
  const a = (deg * Math.PI) / 180;
  return [cx + r * Math.sin(a), cy - r * Math.cos(a)];
};

function place(o: Office, x: number, y: number, chars: number): Placed {
  const w = size(o);
  const label = o.id === 'people'
    ? { x, y: y - 3, anchor: 'middle' as const, chars: 9 }
    : { x, y: y + w / 2 + 15, anchor: 'middle' as const, chars };
  return { id: o.id, x, y, shape: 'dot', w, h: w, label };
}

// ---- Wide: the circle ----

const C = { x: 500, y: 404 };
/** Inner and outer radius of each terrace. */
const STEPS: Point[] = [[74, 168], [172, 268], [272, 428], [432, 500]];

/** The degrees each terrace spans, and where its branch is named on the outer edge. `outer` trims a sparse last terrace. */
const WEDGES: { group: Group; steps: Partial<Record<1 | 2 | 3 | 4, Point>>; name: number; outer?: number }[] = [
  { group: 'parliament', steps: { 1: [-44, 46], 2: [-44, 46], 3: [-44, 46] }, name: 1, outer: 372 },
  { group: 'executive', steps: { 2: [46, 114], 3: [46, 114] }, name: 80 },
  { group: 'commission', steps: { 3: [114, 214] }, name: 190 },
  { group: 'judiciary', steps: { 3: [214, 262], 4: [214, 262] }, name: 238 },
  { group: 'subnational', steps: { 1: [262, 316] }, name: 289 },
];

// Degrees, then radius.
const WIDE: Spot[] = [
  ['people', 0, 0],
  ['hor', 1, 137, 15],
  ['provinces', 300, 128, 12], ['local', 273, 116, 11],
  ['na', -29, 246, 10], ['speaker', -10, 236, 11], ['deputy-speaker', 12, 236, 10], ['opposition-leader', 34, 240, 11],
  ['na-chair', -10, 344, 17],
  ['president', 60, 222, 12], ['vice-president', 81, 220, 14], ['prime-minister', 102, 222, 10],
  ['ministers', 98, 350, 12], ['attorney-general', 77, 350, 12], ['army-chief', 58, 350, 13],
  ['constitutional-council', 164, 296, 14],
  ['ciaa', 124, 360, 17], ['psc', 143, 297, 14], ['auditor-general', 146, 378, 12], ['nnrfc', 166, 364, 20],
  ['nhrc', 187, 296, 14], ['election-commission', 187, 375, 12], ['inclusion-commissions', 206, 340, 14],
  ['chief-justice', 226, 330, 10], ['supreme-court', 249, 345, 10],
  ['judicial-council', 226, 456, 10], ['lower-courts', 249, 460, 12],
];

function wideRegions(): Layout['regions'] {
  const terrace = arc<{ i: number; o: number; from: number; to: number }>()
    .innerRadius((d) => d.i).outerRadius((d) => d.o)
    .startAngle((d) => (d.from * Math.PI) / 180).endAngle((d) => (d.to * Math.PI) / 180)
    // A constant gap between wedges, whatever the radius.
    .padAngle(0.02).padRadius(300).cornerRadius(9);
  return WEDGES.map(({ group, steps, name, outer }) => {
    const spans = Object.entries(steps).map(([n, [from, to]]) => ({ from, to, i: STEPS[+n - 1]![0], o: STEPS[+n - 1]![1] }));
    if (outer) spans.at(-1)!.o = outer;
    const below = name > 90 && name < 270;
    const [x, y] = polar(C.x, C.y, name, spans.at(-1)!.o + (below ? 20 : 10));
    return {
      group,
      d: spans.map((d) => shift(terrace(d)!, C.x, C.y)).join(''),
      label: { x, y, anchor: 'middle' as const, rotate: below ? name - 180 : name > 180 ? name - 360 : name },
    };
  });
}

/** Moves d3's arc, drawn about 0,0, to its centre. */
const shift = (d: string, dx: number, dy: number) =>
  d.replace(/([MLA])([^MLAZ]+)/g, (_, c: string, body: string) => {
    const n = body.split(',').map(Number);
    n[n.length - 2]! += dx;
    n[n.length - 1]! += dy;
    return c + n.map((v) => +v.toFixed(2)).join(',');
  });

// ---- Narrow: ripples ----

const RIPPLE = 420; // Radius of the curve every row follows.
/** How far a row rises at `x`: 0 in the middle, more towards the sides, so the rows spread out from the people. */
const rise = (x: number) => RIPPLE - Math.sqrt(RIPPLE ** 2 - (x - 180) ** 2);

const BANDS: { group: Group; top: number; bottom: number }[] = [
  { group: 'subnational', top: 134, bottom: 233 },
  { group: 'parliament', top: 239, bottom: 530 },
  { group: 'executive', top: 536, bottom: 737 },
  { group: 'commission', top: 743, bottom: 1052 },
  { group: 'judiciary', top: 1058, bottom: 1256 },
];

// x, then the row's y at the middle of the page.
const NARROW: Spot[] = [
  ['people', 180, 62],
  ['provinces', 66, 178, 12], ['local', 294, 178, 12],
  ['hor', 180, 288, 16],
  ['na', 62, 386, 10], ['speaker', 180, 386, 12], ['deputy-speaker', 298, 386, 10],
  ['na-chair', 104, 474, 17], ['opposition-leader', 256, 474, 14],
  ['prime-minister', 62, 580, 10], ['president', 180, 580, 12], ['vice-president', 298, 580, 14],
  ['ministers', 62, 672, 12], ['army-chief', 180, 672, 13], ['attorney-general', 292, 672, 12],
  ['auditor-general', 62, 786, 12], ['constitutional-council', 180, 786, 14], ['psc', 298, 786, 14],
  ['nhrc', 62, 878, 14], ['election-commission', 180, 878, 12], ['inclusion-commissions', 298, 878, 14],
  ['ciaa', 94, 970, 19], ['nnrfc', 266, 970, 20],
  ['chief-justice', 104, 1102, 10], ['supreme-court', 256, 1102, 10],
  ['judicial-council', 104, 1190, 10], ['lower-courts', 256, 1190, 17],
];

function narrowRegions(): Layout['regions'] {
  const [l, r, k] = [6, 354, 10]; // left, right, corner
  const up = rise(l);
  const y = (v: number) => +(v - up).toFixed(1);
  return BANDS.map(({ group, top, bottom }) => ({
    group,
    d: `M${l},${y(top) + k}Q${l},${y(top)} ${l + k},${y(top) + 4}A${RIPPLE},${RIPPLE} 0 0 0 ${r - k},${y(top) + 4}Q${r},${y(top)} ${r},${y(top) + k}`
      + `V${y(bottom) - k}Q${r},${y(bottom)} ${r - k},${y(bottom) + 4}A${RIPPLE},${RIPPLE} 0 0 1 ${l + k},${y(bottom) + 4}Q${l},${y(bottom)} ${l},${y(bottom) - k}Z`,
    // Set along the curve at the left, where few links run.
    label: { x: 20, y: +(top + 21 - rise(20)).toFixed(1), anchor: 'start' as const, rotate: 17 },
  }));
}

function layoutOf(nodes: Placed[], width: number, height: number, regions: Layout['regions'], links: Link[], centre?: Circle): Layout {
  const at = new Map(nodes.map((n) => [n.id, n]));
  const made = new Map<string, string>();
  return {
    width, height, nodes, regions,
    path: (from, to) => {
      const key = `${from}>${to}`;
      if (!made.has(key)) made.set(key, curve(at.get(from)!, at.get(to)!, nodes, links.some((l) => l.from === to && l.to === from), centre));
      return made.get(key)!;
    },
  };
}

/** The gentlest curve that keeps clear of the other dots and their labels. */
function curve(a: Placed, b: Placed, nodes: Placed[], twoWay: boolean, centre?: Circle): string {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const others = nodes.filter((n) => n !== a && n !== b);
  let best = { cost: Infinity, d: '' };
  // The people's own links are straight spokes. When two offices act on each other, both links bend to their own right,
  // so they part instead of lying on top of each other.
  const sizes = [0.1, 0.2, 0.32, 0.46, 0.62, 0.8];
  const bends = a.id === 'people' ? [0] : twoWay ? sizes : sizes.flatMap((b) => [b, -b]);
  for (const bend of bends) {
    const q: Point = [(a.x + b.x) / 2 - dy * bend, (a.y + b.y) / 2 + dx * bend];
    const point = (t: number): Point => [
      (1 - t) ** 2 * a.x + 2 * t * (1 - t) * q[0] + t * t * b.x,
      (1 - t) ** 2 * a.y + 2 * t * (1 - t) * q[1] + t * t * b.y,
    ];
    let cost = Math.abs(bend) * 60 + (bend < 0 ? 1 : 0);
    for (let i = 1; i < 40; i++) {
      const [x, y] = point(i / 40);
      if (centre && a.id !== 'people' && Math.hypot(x - centre.x, y - centre.y) < centre.r) cost += 40;
      for (const n of others) {
        if (Math.hypot(x - n.x, y - n.y) < n.w / 2 + 5) cost += 12;
        else if (n.id !== 'people' && Math.abs(x - n.label.x) < 34 && y > n.label.y - 11 && y < n.label.y + 18) cost += 2;
      }
    }
    if (cost >= best.cost) continue;
    const start = edge(a, q, 0);
    const end = edge(b, q, 1.5);
    best = { cost, d: `M${start.join(',')}Q${q.map((v) => +v.toFixed(1)).join(',')} ${end.join(',')}` };
  }
  return best.d;
}

/** Where the line from a dot's centre towards `p` leaves the dot, plus a small gap. */
function edge(n: Placed, p: Point, gap: number): Point {
  const d = Math.hypot(p[0] - n.x, p[1] - n.y) || 1;
  const r = n.w / 2 + gap;
  return [+(n.x + ((p[0] - n.x) / d) * r).toFixed(1), +(n.y + ((p[1] - n.y) / d) * r).toFixed(1)];
}

export const radial: LayoutFn = (offices, links, narrow) => {
  const spots = new Map((narrow ? NARROW : WIDE).map((s) => [s[0], s]));
  const nodes = offices.flatMap((o) => {
    const s = spots.get(o.id);
    if (!s) throw new Error(`radial layout has no place for "${o.id}"`);
    const [x, y] = narrow ? [s[1], s[2] - rise(s[1])] : polar(C.x, C.y, s[1], s[2]);
    return place(o, x, y, s[3] ?? 14);
  });
  return narrow
    ? layoutOf(nodes, 360, 1262, narrowRegions(), links)
    : layoutOf(nodes, 1000, 868, wideRegions(), links, { ...C, r: PEOPLE + 14 });
};
