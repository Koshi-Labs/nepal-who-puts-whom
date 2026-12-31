import type { Layout, LayoutFn, Placed } from './types';

// Authority passes down the page. The people are a bar across the top; under it come the bodies they elect,
// then whom those choose, and so on. Links run in shared lanes with rounded corners, like a wiring diagram,
// so that the many links of one office read as one line that branches.

type Point = [number, number];
type Box = [x: number, y: number, w: number, h: number];
type Route = (from: string, to: string) => Point[];

const commissions = ['ciaa', 'auditor-general', 'psc', 'election-commission', 'nhrc', 'nnrfc', 'inclusion-commissions'];

/** A line through right-angled points, with rounded corners. */
function rounded(points: Point[], radius = 7) {
  let d = `M${points[0]}`;
  for (let i = 1; i < points.length - 1; i++) {
    const [a, b, c] = [points[i - 1], points[i], points[i + 1]];
    const before = Math.hypot(a[0] - b[0], a[1] - b[1]);
    const after = Math.hypot(c[0] - b[0], c[1] - b[1]);
    if (!before || !after) continue;
    const r = Math.min(radius, before / 2, after / 2);
    const toward = (p: Point, length: number): Point => [b[0] + ((p[0] - b[0]) * r) / length, b[1] + ((p[1] - b[1]) * r) / length];
    d += `L${toward(a, before)}Q${b} ${toward(c, after)}`;
  }
  return `${d}L${points[points.length - 1]}`;
}

const panel = (x0: number, y0: number, x1: number, y1: number) =>
  rounded([[(x0 + x1) / 2, y0], [x1, y0], [x1, y1], [x0, y1], [x0, y0], [(x0 + x1) / 2, y0]], 10) + 'Z';

const edges = ([x, y, w, h]: Box) => ({ l: x - w / 2, r: x + w / 2, t: y - h / 2, b: y + h / 2, x, y });

/** For a link with no lane of its own: a plain curve between the facing edges. */
function curve(a: Box, b: Box) {
  const [p, q] = [edges(a), edges(b)];
  if (q.t >= p.b || q.b <= p.t) {
    const [y0, y1] = q.t >= p.b ? [p.b, q.t] : [p.t, q.b];
    return `M${p.x},${y0}C${p.x},${(y0 + y1) / 2} ${q.x},${(y0 + y1) / 2} ${q.x},${y1}`;
  }
  return p.x < q.x ? `M${p.r},${p.y}L${q.l},${q.y}` : `M${p.l},${p.y}L${q.r},${q.y}`;
}

function wide() {
  const boxes: Record<string, Box> = {
    people: [500, 32, 968, 36],
    hor: [489, 145, 150, 46], na: [681, 205, 88, 46],
    provinces: [810, 145, 100, 46], local: [921, 145, 110, 46],
    'vice-president': [92, 323, 126, 46], president: [250, 323, 126, 46],
    speaker: [393, 323, 88, 58], 'deputy-speaker': [489, 323, 88, 58], 'opposition-leader': [585, 323, 88, 58], 'na-chair': [681, 323, 88, 58],
    'prime-minister': [250, 412, 126, 46], 'constitutional-council': [537, 412, 190, 50], 'chief-justice': [861, 412, 172, 50],
    'attorney-general': [92, 492, 126, 46], ministers: [250, 492, 126, 46], 'judicial-council': [850, 492, 100, 46],
    'army-chief': [250, 572, 126, 46], 'supreme-court': [810, 572, 100, 46], 'lower-courts': [921, 572, 110, 46],
  };
  commissions.forEach((id, i) => (boxes[id] = [92 + i * 136, 725, 126, 78]));
  const e = (id: string) => edges(boxes[id]);

  const route: Route = (from, to) => {
    const [a, b] = [e(from), e(to)];
    const commission = commissions.includes(to);
    // Votes for the head of state drop onto the right-hand side of the box, clear of the panel's name.
    const port = to === 'president' ? 250 : 124;
    switch (from) {
      case 'people': {
        // Kept to the outer corners on the right, so the panel's name sits between the two arrows.
        const x = to === 'provinces' ? 773 : to === 'local' ? 963 : b.x;
        return [[x, a.b], [x, b.t]];
      }
      case 'hor':
        if (to === 'president' || to === 'vice-president') return [[a.l, 141], [port - 12, 141], [port - 12, b.t]];
        if (to === 'prime-minister') return [[a.l, 153], [338, 153], [338, 404], [b.r, 404]];
        if (to === 'deputy-speaker') return [[489, a.b], [489, b.t]];
        if (to === 'speaker') return [[489, a.b], [489, 279], [b.x, 279], [b.x, b.t]];
        if (to === 'opposition-leader') return [[504, a.b], [504, 279], [b.x, 279], [b.x, b.t]];
      // falls through
      case 'na': {
        if (to === 'president' || to === 'vice-president') return [[a.l, 198], [port, 198], [port, b.t]];
        if (to === 'na-chair') return [[691, a.b], [691, b.t]];
        const x = from === 'hor' ? 530 : 668;
        if (to === 'chief-justice') return [[x, a.b], [x, 265], [b.x, 265], [b.x, b.t]];
        if (to === 'judicial-council') return [[x, a.b], [x, 265], [992, 265], [992, b.y], [b.r, b.y]];
        if (to === 'supreme-court') return [[x, a.b], [x, 265], [992, 265], [992, 604], [b.x, 604], [b.x, b.b]];
        if (commission) return [[x, a.b], [x, 265], [992, 265], [992, 675], [b.x + 16, 675], [b.x + 16, b.t]];
        return [];
      }
      case 'provinces':
        if (to === 'na') return [[a.l, 145], [742, 145], [742, 198], [b.r, 198]];
        if (to === 'president' || to === 'vice-president') return [[795, a.b], [795, 241], [port + 12, 241], [port + 12, b.t]];
        return [];
      case 'local': return to === 'na' ? [[a.x, a.b], [a.x, 211], [b.r, 211]] : [];
      case 'president':
        if (to === 'na') return [[a.r, a.y], [326, a.y], [326, 212], [b.l, 212]];
        if (to === 'provinces') return [[a.r, a.y], [326, a.y], [326, 253], [825, 253], [825, b.b]];
        if (to === 'prime-minister') return [[250, a.b], [250, b.t]];
        if (to === 'ministers' || to === 'army-chief') return [[a.l, a.y], [171, a.y], [171, b.y], [b.l, b.y]];
        if (to === 'attorney-general') return [[a.l, a.y], [171, a.y], [171, b.y], [b.r, b.y]];
        if (to === 'chief-justice') return [[a.l, a.y], [171, a.y], [171, 612], [742, 612], [742, 427], [b.l, 427]];
        if (to === 'judicial-council') return [[a.l, a.y], [171, a.y], [171, 612], [742, 612], [742, 504], [b.l, 504]];
        if (to === 'supreme-court') return [[a.l, a.y], [171, a.y], [171, 612], [742, 612], [742, b.y], [b.l, b.y]];
        if (commission) return [[a.l, a.y], [171, a.y], [171, 665], [b.x, 665], [b.x, b.t]];
        return [];
      case 'prime-minister':
        if (to === 'ministers') return [[250, a.b], [250, b.t]];
        if (to === 'attorney-general') return [[a.l, a.y], [b.x, a.y], [b.x, b.t]];
        if (to === 'constitutional-council') return [[a.r, 416], [b.l, 416]];
        if (to === 'judicial-council') return [[a.r, 428], [338, 428], [338, 477], [b.l, 477]];
      // falls through
      case 'ministers':
        if (to === 'army-chief') return [[250, a.b], [250, b.t]];
        if (from === 'ministers') {
          if (to === 'na') return [[a.r, 503], [332, 503], [332, 223], [b.l, 223]];
          if (to === 'provinces') return [[a.r, 481], [320, 481], [320, 245], [845, 245], [845, b.b]];
          if (to === 'constitutional-council') return [[a.r, 490], [500, 490], [500, b.b]];
          if (to === 'judicial-council') return [[a.r, 490], [b.l, 490]];
        }
        return [];
      case 'speaker': case 'deputy-speaker': case 'opposition-leader': case 'na-chair':
        return to === 'constitutional-council' ? [[a.x, a.b], [a.x, 366], [b.x, 366], [b.x, b.t]] : [];
      case 'constitutional-council':
        if (to === 'chief-justice') return [[a.r, 399], [b.l, 399]];
        if (commission) return [[a.x, a.b], [a.x, 653], [b.x - 16, 653], [b.x - 16, b.t]];
        return [];
      case 'chief-justice':
        if (to === 'constitutional-council') return [[a.l, 413], [b.r, 413]];
        if (to === 'judicial-council') return [[b.x, a.b], [b.x, b.t]];
        if (to === 'supreme-court') return [[785, a.b], [785, b.t]];
        if (to === 'lower-courts') return [[934, a.b], [934, b.t]];
        return [];
      case 'judicial-council':
        if (to === 'supreme-court') return [[814, a.b], [814, b.t]];
        if (to === 'lower-courts') return [[882, a.b], [882, 532], [908, 532], [908, b.t]];
        return [];
      case 'supreme-court': return to === 'judicial-council' ? [[838, a.t], [838, b.b]] : [];
    }
    return [];
  };

  const start = 'start' as const;
  const regions: Layout['regions'] = [
    { group: 'parliament', d: panel(340, 92, 734, 360), label: { x: 352, y: 111, anchor: start } },
    { group: 'subnational', d: panel(750, 92, 984, 178), label: { x: 784, y: 111, anchor: start } },
    { group: 'executive', d: panel(16, 270, 324, 604), label: { x: 28, y: 289, anchor: start } },
    { group: 'judiciary', d: panel(750, 352, 984, 604), label: { x: 762, y: 371, anchor: start } },
    // The council that recommends and the bodies it recommends for, as one upside-down T.
    { group: 'commission', d: rounded([[537, 372], [734, 372], [734, 620], [984, 620], [984, 786], [16, 786], [16, 620], [340, 620], [340, 372], [537, 372]], 10) + 'Z', label: { x: 28, y: 641, anchor: start } },
  ];
  return { width: 1000, height: 800, boxes, route, regions };
}

/** Room between two rows of boxes for an arrow and the word beside it: everything below each of these heights moves down. */
const GAPS = [130, 188, 243, 306, 363, 592, 650, 708];
const down = (y: number) => y + GAPS.filter((g) => g < y).length * 8;
const lower = (points: Point[]) => points.map(([x, y]): Point => [x, down(y)]);

/** Phone: the same order in two columns, with the lanes between and beside them. */
function tall() {
  const [L, R] = [86, 272];
  const boxes: Record<string, Box> = {
    people: [180, 24, 348, 32],
    local: [L, 101, 108, 42], provinces: [L, 159, 108, 42],
    'vice-president': [L, 275, 108, 42], president: [L, 333, 108, 42], 'prime-minister': [L, 477, 108, 42],
    ministers: [L, 563, 108, 42], 'army-chief': [L, 621, 108, 42], 'attorney-general': [L, 737, 108, 42],
    hor: [R, 101, 120, 42], speaker: [R, 159, 120, 42], 'deputy-speaker': [R, 217, 120, 42], 'opposition-leader': [R, 275, 120, 52],
    na: [R, 333, 120, 48], 'na-chair': [R, 398, 120, 56],
    'constitutional-council': [R, 477, 120, 42],
    'chief-justice': [R, 563, 120, 42], 'judicial-council': [R, 621, 120, 42], 'supreme-court': [R, 679, 120, 42], 'lower-courts': [R, 737, 120, 42],
  };
  commissions.forEach((id, i) => (boxes[id] = [i % 2 ? 273 : 87, 850 + Math.floor(i / 2) * 80, 146, 60]));
  const e = (id: string) => edges(boxes[id]);

  const route: Route = (from, to) => {
    const [a, b] = [e(from), e(to)];
    const commission = commissions.includes(to);
    const near = b.x < 180 ? b.r : b.l; // the side of a commission that faces the middle lanes
    switch (from) {
      case 'people':
        if (to === 'provinces') return [[154, a.b], [154, 149], [b.r, 149]];
        return [[b.x + 40, a.b], [b.x + 40, b.t]];
      case 'hor':
        if (to === 'speaker') return [[a.x, a.b], [a.x, b.t]];
        if (to === 'deputy-speaker') return [[a.r, 113], [339, 113], [339, b.y], [b.r, b.y]];
        if (to === 'opposition-leader') return [[a.r, 104], [344, 104], [344, b.y], [b.r, b.y]];
        if (to === 'prime-minister') return [[a.l, 92], [162, 92], [162, 469], [b.r, 469]];
        if (to === 'president' || to === 'vice-president') return [[a.l, 92], [162, 92], [162, b.y - 12], [b.r, b.y - 12]];
      // falls through
      case 'na': {
        if (to === 'president' || to === 'vice-president') return to === 'president' ? [[a.l, 326], [b.r, 326]] : [[a.l, 326], [170, 326], [170, b.y - 4], [b.r, b.y - 4]];
        if (to === 'na-chair') return [[a.x, a.b], [a.x, b.t]];
        const y = from === 'hor' ? 95 : a.y;
        if (to === 'chief-justice' || to === 'judicial-council' || to === 'supreme-court') return [[a.r, y], [349, y], [349, b.y - 6], [b.r, b.y - 6]];
        if (commission) return [[a.r, y], [349, y], [349, 773], [180, 773], [180, b.y], [near, b.y]];
        return [];
      }
      case 'provinces':
        if (to === 'na') return [[a.r, 159], [185, 159], [185, 336], [b.l, 336]];
        if (to === 'vice-president') return [[126, a.b], [126, b.t]];
        if (to === 'president') return [[a.r, 169], [154, 169], [154, b.y + 4], [b.r, b.y + 4]];
        return [];
      case 'local': return to === 'na' ? [[a.r, 110], [185, 110], [185, 336], [b.l, 336]] : [];
      case 'president':
        if (to === 'na') return [[a.r, 345], [b.l, 345]];
        if (to === 'provinces') return [[a.l, a.y], [20, a.y], [20, b.y], [b.l, b.y]];
        if (to === 'prime-minister') return [[a.x, a.b], [a.x, b.t]];
        if (to === 'ministers' || to === 'army-chief' || to === 'attorney-general') return [[a.l, a.y], [20, a.y], [20, b.y], [b.l, b.y]];
        if (to === 'chief-justice' || to === 'judicial-council' || to === 'supreme-court') return [[a.r, 345], [177, 345], [177, b.y], [b.l, b.y]];
        if (commission) return [[a.l, a.y], [20, a.y], [20, 789], [173, 789], [173, b.y - 9], [near, b.y - 9]];
        return [];
      case 'prime-minister':
        if (to === 'ministers') return [[a.x, a.b], [a.x, b.t]];
        if (to === 'attorney-general') return [[a.r, 487], [154, 487], [154, b.y], [b.r, b.y]];
        if (to === 'constitutional-council') return [[a.r, 478], [b.l, 478]];
        if (to === 'judicial-council') return [[a.r, 487], [154, 487], [154, 633], [b.l, 633]];
      // falls through
      case 'ministers':
        if (to === 'army-chief') return [[a.x, a.b], [a.x, b.t]];
        if (from === 'ministers') {
          if (to === 'na') return [[a.r, 553], [170, 553], [170, 353], [b.l, 353]];
          if (to === 'provinces') return [[a.l, a.y - 8], [20, a.y - 8], [20, b.y + 8], [b.l, b.y + 8]];
          if (to === 'constitutional-council') return [[a.r, a.y], [162, a.y], [162, 490], [b.l, 490]];
          if (to === 'judicial-council') return [[a.r, a.y], [162, a.y], [162, 609], [b.l, 609]];
        }
        return [];
      case 'speaker': case 'deputy-speaker': case 'opposition-leader': case 'na-chair':
        if (to !== 'constitutional-council') return [];
        if (from === 'na-chair') return [[a.x, a.b], [a.x, b.t]];
        return [[a.l, a.y], [201, a.y], [201, 466], [b.l, 466]];
      case 'constitutional-council':
        if (to === 'chief-justice') return [[290, a.b], [290, b.t]];
        if (commission) return [[224, a.b], [224, 508], [187, 508], [187, b.y + 9], [near, b.y + 9]];
        return [];
      case 'chief-justice':
        if (to === 'constitutional-council') return [[308, a.t], [308, b.b]];
        if (to === 'judicial-council') return [[a.x, a.b], [a.x, b.t]];
        if (to === 'supreme-court') return [[a.l, 575], [201, 575], [201, 668], [b.l, 668]];
        if (to === 'lower-courts') return [[a.r, 571], [343, 571], [343, 742], [b.r, 742]];
        return [];
      case 'judicial-council':
        if (to === 'supreme-court') return [[a.x, a.b], [a.x, b.t]];
        if (to === 'lower-courts') return [[a.r, a.y], [338, a.y], [338, 730], [b.r, 730]];
        return [];
      case 'supreme-court': return to === 'judicial-council' ? [[a.x + 24, a.t], [a.x + 24, b.b]] : [];
    }
    return [];
  };

  const start = 'start' as const;
  const regions: Layout['regions'] = [
    { group: 'subnational', d: panel(6, 54, 148, down(190)), label: { x: 14, y: 71, anchor: start } },
    { group: 'parliament', d: panel(192, 54, 354, down(436)), label: { x: 202, y: 71, anchor: start } },
    { group: 'executive', d: panel(6, down(228), 148, down(768)), label: { x: 32, y: down(246), anchor: start } },
    { group: 'judiciary', d: panel(192, down(518), 354, down(768)), label: { x: 202, y: down(535), anchor: start } },
    { group: 'commission', d: rounded(lower([[300, 446], [354, 446], [354, 510], [190, 510], [190, 778], [354, 778], [354, 1142], [6, 1142], [6, 778], [150, 778], [150, 446], [300, 446]]), 8) + 'Z', label: { x: 14, y: down(809), anchor: start } },
  ];
  // The rows are written as if they were tight, then moved apart.
  const spread = Object.fromEntries(Object.entries(boxes).map(([id, [x, y, w, h]]) => [id, [x, down(y), w, h] as Box]));
  return { width: 360, height: down(1148), boxes: spread, route: (from: string, to: string) => lower(route(from, to)), regions };
}

export const topdown: LayoutFn = (offices, _links, narrow) => {
  const { width, height, boxes, route, regions } = narrow ? tall() : wide();
  const nodes: Placed[] = offices
    .filter((o) => boxes[o.id])
    .map(({ id }) => {
      const [x, y, w, h] = boxes[id];
      return { id, x, y, w, h, shape: 'box', label: { x, y, anchor: 'middle', chars: Math.floor((w - 4) / 7) } };
    });
  return {
    width,
    height,
    nodes,
    regions,
    path: (from, to) => {
      if (!boxes[from] || !boxes[to]) return '';
      const points = route(from, to);
      return points.length ? rounded(points) : curve(boxes[from], boxes[to]);
    },
  };
};
