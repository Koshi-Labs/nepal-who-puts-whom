// The contract between the map component and its layouts.
export type Group = 'people' | 'parliament' | 'executive' | 'judiciary' | 'commission' | 'subnational';
export type LinkType = 'elects' | 'majority' | 'appoints' | 'recommends' | 'hearing' | 'member';

export interface Office { id: string; group: Group; seats: number | null }
export interface Link { from: string; to: string; type: LinkType }

/** A node, centred on (x, y). The label is drawn by the component and wrapped to about `chars` characters a line. */
export interface Placed {
  id: string;
  x: number;
  y: number;
  shape: 'box' | 'dot';
  w: number;
  h: number;
  label: { x: number; y: number; anchor: 'start' | 'middle' | 'end'; chars: number };
}

export interface Layout {
  /** The SVG viewBox is 0 0 width height. */
  width: number;
  height: number;
  nodes: Placed[];
  /** SVG path data for a link, ending at the edge of the target node so an arrowhead shows. */
  path: (from: string, to: string) => string;
  /** Background shapes that name the branches, drawn under everything else. */
  regions: { group: Group; d: string; label: { x: number; y: number; anchor: 'start' | 'middle' | 'end'; rotate?: number } }[];
}

/** `narrow` is a phone: give a tall layout that stays readable 360 pixels wide. */
export type LayoutFn = (offices: Office[], links: Link[], narrow: boolean) => Layout;

// The data, as scripts/build_map_data.py writes it to src/data/map.json.
/** `since` and `checked` are ready to print in each language: `since` is '' when the source gives no date. */
export interface HolderText { name: string; role: string; since: string; checked: string }
export interface Holder { en: HolderText; ne: HolderText; source: string }
export interface MapOffice extends Office { article: string; source: string; en: { name: string; text: string }; ne: { name: string; text: string }; holders: Holder[] }
/** A seat's standing on the body it sits on; '' for links that are not seats. */
export type Role = '' | 'chair' | 'head' | 'member';
/** `in` is read in the target's panel, `out` in the source's. Offices are written `[shown words](office-id)`.
 * `who` names the person in a seat that one member of a many-person office takes; '' otherwise. */
export interface LinkWords { in: string; out: string; who: string }
/** `step` is the link's place in the order that fills the target; null where there is no fixed order. */
export interface MapLink extends Link { article: string; source: string; step: number | null; role: Role; en: LinkWords; ne: LinkWords }
export interface MapData { offices: MapOffice[]; links: MapLink[] }

// What a page's island receives: one language only.
export type ShownOffice = Office & { name: string; text: string; article: string; source: string; holders: (HolderText & { source: string; nameLang?: 'en' | 'ne' })[] };
export type ShownLink = Link & LinkWords & { article: string; source: string; step: number | null; role: Role };
