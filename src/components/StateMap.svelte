<script lang="ts">
  import { onMount, tick } from 'svelte';
  import { radial } from '../map/radial';
  import { topdown } from '../map/topdown';
  import type { Placed, ShownLink, ShownOffice } from '../map/types';
  import { TEXT, digits, type Lang } from '../text';
  import OfficePanel from './OfficePanel.svelte';

  let { lang, offices, links }: { lang: Lang; offices: ShownOffice[]; links: ShownLink[] } = $props();

  const t = $derived(TEXT[lang].map);
  const LAYOUTS = { topdown, circle: radial };

  let layout = $state<keyof typeof LAYOUTS>('topdown');
  let picked = $state('');
  let hovered = $state('');
  let near = $state.raw<ShownLink[]>([]); // the links of the statement in the panel that is under the pointer
  let width = $state(0);
  let ready = $state(false);
  let moving = $state(false); // offices glide only when the reader switches layout
  let svg: SVGSVGElement;
  let panel: OfficePanel;

  const byId = $derived(new Map(offices.map((o) => [o.id, o])));
  const drawn = $derived(LAYOUTS[layout](offices, links, width > 0 && width < 760));
  const nodes = $derived(drawn.nodes.filter((n) => byId.has(n.id)).map((n) => ({ ...n, office: byId.get(n.id)!, lines: wrap(byId.get(n.id)!.name, n.label.chars) })));
  const focus = $derived(picked || hovered);
  const lit = $derived(focus ? links.filter((l) => l.from === focus || l.to === focus) : []);
  const related = $derived(new Set([focus, ...lit.flatMap((l) => [l.from, l.to])]));
  const pointed = $derived(new Set(near.flatMap((l) => [l.from, l.to])));
  const verbs = $derived(ready && picked ? placeVerbs() : []);

  /** Letters as the eye counts them: Devanagari vowel signs take no room of their own. */
  const letters = (s: string) => s.replace(/\p{Mn}/gu, '').length;
  function wrap(name: string, chars: number) {
    const lines: string[] = [];
    for (const word of name.split(' ')) {
      const last = lines[lines.length - 1];
      if (last && letters(`${last} ${word}`) <= chars) lines[lines.length - 1] = `${last} ${word}`;
      else lines.push(word);
    }
    return lines;
  }

  /** The first line's baseline. The layout gives it for a dot; a box has its name centred inside. */
  const baseline = (n: Placed, count: number) => n.label.y - n.y - (n.shape === 'box' ? (count - 1) * 8 - 4.5 : 0);

  /** Stops a line short of its office, so that its blunt end hides inside the arrowhead. */
  function short(d: string) {
    const [x0, y0, x, y] = d.match(/-?[\d.]+/g)!.slice(-4).map(Number);
    const length = Math.hypot(x - x0, y - y0), k = Math.min(6.5 / length, 0.9) || 0;
    return d.replace(/-?[\d.]+[ ,]-?[\d.]+$/, `${x - (x - x0) * k},${y - (y - y0) * k}`);
  }

  type Rect = [left: number, top: number, right: number, bottom: number];
  type Part = { text: string; side: 'in' | 'out' };
  const UP = 11, DOWN = 5, LINE = UP + DOWN; // the room a line of text takes above and below its baseline

  /** The verb beside each office linked to the chosen one, set in the clearest free spot around that office. */
  function placeVerbs() {
    const pen = document.createElement('canvas').getContext('2d')!;
    const family = getComputedStyle(svg).fontFamily;
    const measure = (text: string, weight = 400) => ((pen.font = `${weight} 13px ${family}`), pen.measureText(text).width);
    const beside = (x: number, y: number, w: number, h: number): Rect => [x - w / 2, y - h / 2, x + w / 2, y + h / 2];
    const meets = (a: Rect, b: Rect, room: number) => a[0] < b[2] + room && a[2] > b[0] - room && a[1] < b[3] + room && a[3] > b[1] - room;
    const shapeOf = (n: Placed) => beside(n.x, n.y, n.w, n.h);
    const nameOf = (n: (typeof nodes)[number]): Rect => {
      const w = Math.max(...n.lines.map((l) => measure(l, n.id === picked ? 600 : 400)));
      const top = n.y + baseline(n, n.lines.length) - UP;
      return [n.label.x - w / 2, top, n.label.x + w / 2, top + n.lines.length * LINE];
    };
    const taken: Rect[] = nodes.flatMap((n) => [shapeOf(n), nameOf(n)]);
    for (const r of drawn.regions) {
      const w = measure(t.groups[r.group], 600), { x, y, anchor, rotate = 0 } = r.label;
      // A tilted name is covered by a few small squares along it.
      const turn = (rotate * Math.PI) / 180, from = anchor === 'middle' ? -w / 2 : 0;
      for (let d = 6; d < w + 6; d += 12) {
        const along = from + Math.min(d, w - 6);
        taken.push(beside(x + along * Math.cos(turn) + 4 * Math.sin(turn), y + along * Math.sin(turn) - 4 * Math.cos(turn), 12, 13));
      }
    }
    const ink = lit.flatMap((l) => {
      const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      path.setAttribute('d', drawn.path(l.from, l.to));
      const length = path.getTotalLength();
      // The last stretch holds the arrowhead, which must stay in sight.
      return Array.from({ length: Math.ceil(length / 4) }, (_, i) => {
        const { x, y } = path.getPointAtLength(length - i * 4);
        return { x, y, cost: i < 4 ? 40 : 4 };
      });
    });

    const parts = new Map<string, Part[]>();
    for (const l of [...lit].sort((a, b) => (a.step ?? 9) - (b.step ?? 9) || +(a.from === picked) - +(b.from === picked))) {
      const side = l.to === picked ? 'in' : 'out';
      const word = t.verbs[side][l.role === 'chair' || l.role === 'head' ? l.role : l.type];
      const id = side === 'in' ? l.from : l.to;
      parts.set(id, [...(parts.get(id) ?? []), { side, text: side === 'in' && l.step ? `${digits(lang, l.step)} ${word}` : word }]);
    }

    return nodes.filter((n) => parts.has(n.id)).map((n) => {
      const all = parts.get(n.id)!;
      const own = n.shape === 'box' ? [shapeOf(n)] : [nameOf(n), shapeOf(n)];
      let best = { cost: Infinity, x: 0, y: 0, rows: [all] };
      for (const rows of all.length > 1 ? [[all], all.map((p) => [p])] : [[all]]) {
        const w = Math.max(...rows.map((r) => measure(r.map((p) => p.text).join(' · '), 600)));
        const h = rows.length * LINE;
        own.forEach(([l, top, r, b], k) => {
          const mid = (l + r) / 2, reach = Math.max(0, (r - l - w) / 2), y = (top + b) / 2;
          const spots: [number, number][] = [b + h / 2 + 1, top - h / 2 - 1].flatMap((cy) => [0, -reach, reach, -reach / 2, reach / 2, -w / 2, w / 2].map((dx): [number, number] => [mid + dx, cy]));
          spots.push([r + w / 2 + 5, y], [l - w / 2 - 5, y]);
          spots.forEach(([at, cy], i) => {
            const cx = Math.min(Math.max(at, w / 2 + 2), drawn.width - w / 2 - 2), box = beside(cx, cy, w + 2, h);
            let cost = i + k * 3 + (rows.length - 1) * 2;
            if (box[1] < 0 || box[3] > drawn.height) cost += 5000;
            for (const o of taken) {
              if (meets(box, o, -0.5)) cost += 1000;
              else if (meets(box, o, 6) && !own.some((p) => meets(p, o, -1))) cost += 6; // too near another office to be plainly this one's
            }
            for (const p of ink) if (p.x > box[0] - 2 && p.x < box[2] + 2 && p.y > box[1] && p.y < box[3]) cost += p.cost;
            if (cost < best.cost) best = { cost, x: cx, y: cy - h / 2 + UP, rows };
          });
        });
      }
      const w = Math.max(...best.rows.map((r) => measure(r.map((p) => p.text).join(' · '), 600)));
      taken.push([best.x - w / 2 - 3, best.y - UP, best.x + w / 2 + 3, best.y - UP + best.rows.length * LINE]);
      return { id: n.id, ...best };
    });
  }

  const address = $derived.by(() => {
    const q = new URLSearchParams();
    if (picked) q.set('office', picked);
    if (layout === 'circle') q.set('layout', 'circle');
    return q.size ? `?${q}` : '';
  });

  /** Each choice is a step the Back button can undo. */
  function choose(id: string) {
    picked = id;
    near = [];
    history.pushState(null, '', location.pathname + address);
  }

  async function follow(id: string) {
    if (id !== picked) choose(id);
    await tick();
    panel.focusHeading();
  }

  function clear() {
    const id = picked, inside = document.activeElement?.closest('aside');
    choose('');
    if (inside) svg.querySelector<SVGGElement>(`[data-id="${id}"]`)?.focus({ preventScroll: true });
  }

  function restore() {
    const q = new URLSearchParams(location.search), id = q.get('office') ?? '';
    layout = q.get('layout') === 'circle' ? 'circle' : 'topdown';
    picked = byId.has(id) ? id : '';
    near = [];
  }

  onMount(() => {
    restore();
    ready = true;
  });

  // The choice lives in the address, so a view can be shared and survives a change of language.
  $effect(() => {
    if (!ready) return;
    if (location.search !== address) history.replaceState(null, '', location.pathname + address);
    document.querySelectorAll<HTMLAnchorElement>('header nav a').forEach((link) => (link.search = address));
  });
</script>

<!-- Escape closes an open article first, and only then the chosen office. -->
<svelte:window onkeydown={(e) => e.key === 'Escape' && picked && !document.querySelector('dialog[open]') && clear()} onpopstate={restore} />

<section>
  <div class="controls">
    <fieldset class="segments">
      <legend class="hide">{t.layout}</legend>
      {#each ['topdown', 'circle'] as const as id}
        <label><input type="radio" name="layout" value={id} bind:group={layout} onchange={() => (moving = true)} /><span>{t.layouts[id]}</span></label>
      {/each}
    </fieldset>
    <ul class="key" aria-label={t.key}>
      {#each ['elects', 'recommends', 'hearing', 'appoints', 'member'] as const as type}
        <li><svg viewBox="0 0 30 8" aria-hidden="true"><path class="link {type}" d="M0,4H{type === 'member' ? 24 : 30}" />{#if type === 'member'}<circle class="tip" cx="26" cy="4" r="3.5" />{/if}</svg>{t.lines[type]}</li>
      {/each}
    </ul>
  </div>

  <div class="map" class:ready bind:clientWidth={width}>
    <!-- A click on empty paper clears the choice; the keyboard has Escape. -->
    <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
    <svg bind:this={svg} viewBox="0 0 {drawn.width} {drawn.height}" style:max-width="{drawn.width * (drawn.width < 400 ? 1.3 : 1.15)}px" class:lighting={focus} class:moving role="group" aria-label={t.map} onclick={() => picked && clear()}>
      <defs>
        {#each ['in', 'out'] as side}
          <marker id="tip-{side}" class={side} viewBox="0 0 9 8" refX="2.5" refY="4" markerWidth="9" markerHeight="8" markerUnits="userSpaceOnUse" orient="auto"><path class="tip" d="M0,0L9,4L0,8Z" /></marker>
          <marker id="seat-{side}" class={side} viewBox="0 0 8 8" refX="7" refY="4" markerWidth="8" markerHeight="8" markerUnits="userSpaceOnUse" orient="auto"><circle class="tip" cx="4" cy="4" r="3.5" /></marker>
        {/each}
        <marker id="seat" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="6" markerHeight="6" markerUnits="userSpaceOnUse" orient="auto"><circle class="tip" cx="4" cy="4" r="3.5" /></marker>
      </defs>
      {#each drawn.regions as r}
        <g class="region {r.group}">
          <path d={r.d} />
          <text x={r.label.x} y={r.label.y} text-anchor={r.label.anchor} transform={r.label.rotate ? `rotate(${r.label.rotate} ${r.label.x} ${r.label.y})` : undefined}>{t.groups[r.group]}</text>
        </g>
      {/each}
      <g class="faint">
        <!-- Hearings would add twenty lines from the two houses, so they are drawn only for the chosen office. -->
        {#each links.filter((l) => l.type !== 'hearing') as l}<path class="link {l.type}" d={drawn.path(l.from, l.to)} marker-end={l.type === 'member' ? 'url(#seat)' : undefined} />{/each}
      </g>
      {#key `${focus} ${layout}`}
        <g class="lit">
          {#each lit as l}
            {@const side = l.to === focus ? 'in' : 'out'}
            <path class="link {l.type} {side}" class:near={near.includes(l)} class:far={near.length && !near.includes(l)} d={l.type === 'member' ? drawn.path(l.from, l.to) : short(drawn.path(l.from, l.to))} marker-end="url(#{l.type === 'member' ? 'seat' : 'tip'}-{side})" />
          {/each}
        </g>
      {/key}
      {#each nodes as n (n.id)}
        {@const top = baseline(n, n.lines.length)}
        <g
          class="node {n.office.group} {n.shape}"
          class:picked={picked === n.id}
          class:inside={Math.abs(n.label.y - n.y) < n.h / 2 && n.label.anchor === 'middle'}
          class:off={focus && !related.has(n.id)}
          class:near={picked !== n.id && pointed.has(n.id)}
          style:transform="translate({n.x}px, {n.y}px)"
          data-id={n.id}
          role="button"
          tabindex="0"
          aria-pressed={picked === n.id}
          aria-label="{n.office.name}, {t.groups[n.office.group]}"
          onclick={(e) => { e.stopPropagation(); choose(picked === n.id ? '' : n.id); }}
          onkeydown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); follow(n.id); } }}
          onpointerenter={(e) => e.pointerType === 'mouse' && (hovered = n.id)}
          onpointerleave={() => (hovered = '')}
        >
          {#if n.shape === 'box'}
            <rect class="ring" x={-n.w / 2 - 4} y={-n.h / 2 - 4} width={n.w + 8} height={n.h + 8} rx="9" />
            <rect class="shape" x={-n.w / 2} y={-n.h / 2} width={n.w} height={n.h} rx="6" />
          {:else}
            <circle class="hit" r={Math.max(n.w / 2 + 4, 18)} />
            <circle class="ring" r={n.w / 2 + 4} />
            <circle class="shape" r={n.w / 2} />
          {/if}
          <text text-anchor={n.label.anchor} aria-hidden="true">
            {#each n.lines as line, i}<tspan x={n.label.x - n.x} y={top + i * 16}>{line}</tspan>{/each}
          </text>
        </g>
      {/each}
      {#each verbs as v (v.id)}
        <text class="verb" data-for={v.id} text-anchor="middle" aria-hidden="true">
          {#each v.rows as row, i}<tspan x={v.x} y={v.y + i * LINE}>{#each row as p, j}{j ? ' · ' : ''}<tspan class={p.side}>{p.text}</tspan>{/each}</tspan>{/each}
        </text>
      {/each}
    </svg>
  </div>

  <OfficePanel bind:this={panel} {lang} {offices} {links} {picked} onfollow={follow} onclear={clear} onpoint={(list) => (near = list)} />
</section>

<style>
  section { --panel: 330px; display: grid; grid-template-columns: minmax(0, 1fr) var(--panel); gap: 8px 32px; align-items: start; margin-inline: calc(50% - min(640px, 50vw - 20px)); }
  .hide { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }

  /* Branch colours: dull earth and slate tones, kept away from the parties' reds, blues, greens and yellows. */
  .people { --hue: light-dark(#5c5a53, #b4b1a7); }
  .parliament { --hue: light-dark(#4c7672, #86aca7); }
  .executive { --hue: light-dark(#8a6a45, #c3a37c); }
  .judiciary { --hue: light-dark(#7d5a76, #b893b0); }
  .commission { --hue: light-dark(#62658a, #9c9fc2); }
  .subnational { --hue: light-dark(#6f7148, #a9ab80); }
  .in { --line: var(--a); }
  .out { --line: var(--b); }

  .controls { grid-column: 1 / -1; display: flex; flex-wrap: wrap; align-items: center; gap: 10px 24px; }
  .segments { display: flex; margin: 0; padding: 0; border: 1px solid var(--axis); border-radius: 8px; overflow: hidden; }
  .segments input { position: absolute; opacity: 0; }
  .segments span { display: flex; align-items: center; height: 42px; padding: 0 14px; font-size: 15px; cursor: pointer; transition: background 0.15s, color 0.15s; }
  .segments label + label span { border-left: 1px solid var(--axis); }
  .segments span:hover { background: var(--grid); }
  .segments input:checked + span { background: var(--ink); color: var(--page); }
  .segments input:focus-visible + span { outline: 2px solid var(--a); outline-offset: -4px; }
  .key { display: flex; flex-wrap: wrap; gap: 4px 18px; margin: 0; padding: 0; list-style: none; font-size: 14px; color: var(--ink-2); }
  .key li { display: flex; align-items: center; gap: 7px; white-space: nowrap; }
  .key svg { flex: none; width: 30px; height: 8px; }
  /* Five styles: thick for elections, dashed for a recommendation, dotted for a hearing, thin for appointments and, with a dot at the end, for seats. */
  .link { fill: none; stroke: var(--line, var(--ink-2)); stroke-width: 1.6; }
  .link:is(.elects, .majority) { stroke-width: 3.2; }
  .recommends { stroke-dasharray: 6 4; }
  .link.hearing { stroke-width: 2.6; stroke-dasharray: 0 5.5; stroke-linecap: round; }
  .tip { fill: var(--line, var(--ink-2)); }

  .map > svg { display: block; width: 100%; height: auto; margin: 0 auto; overflow: visible; }
  .region path { fill: var(--hue); opacity: 0.07; }
  .region text { font-size: 12px; fill: var(--hue); font-weight: 600; }
  .faint { opacity: 0.5; transition: opacity 0.2s; }
  .faint .link { stroke-width: 1; }
  .faint :is(.elects, .majority) { stroke-width: 2.2; }
  .lighting .faint { opacity: 0.1; }
  .lit { pointer-events: none; animation: appear 0.22s ease-out; }
  .lit .link { transition: opacity 0.15s; }
  .lit .near { stroke-width: 2.8; }
  .lit .near:is(.elects, .majority) { stroke-width: 4.4; }
  .lit .far { opacity: 0.25; }

  .node { cursor: pointer; outline: none; transition: opacity 0.2s; -webkit-tap-highlight-color: transparent; }
  .moving .node { transition: opacity 0.2s, transform 0.55s cubic-bezier(0.3, 0, 0.1, 1); }
  .moving .faint, .moving .lit { animation: appear 0.4s 0.3s ease-out backwards; }
  .shape { fill: color-mix(in oklab, var(--hue) 16%, var(--page)); stroke: var(--hue); stroke-width: 1.4; transition: fill 0.15s, stroke-width 0.15s; }
  .dot .shape { fill: var(--hue); stroke: var(--page); }
  .ring { fill: none; stroke: var(--a); stroke-width: 2; opacity: 0; transition: opacity 0.12s; }
  .hit { fill: transparent; }
  .node text { font-size: 13px; fill: var(--ink); user-select: none; }
  .dot text { paint-order: stroke; stroke: var(--page); stroke-width: 4; stroke-linejoin: round; }
  .node:hover .shape, .node.near .shape { stroke-width: 2.6; fill: color-mix(in oklab, var(--hue) 32%, var(--page)); }
  .dot:hover .shape, .dot.near .shape { fill: var(--hue); stroke: var(--ink); }
  .picked .shape, .picked:hover .shape { fill: var(--hue); }
  .dot.inside text { fill: var(--page); stroke: none; font-weight: 600; }
  .box.picked text { fill: var(--page); font-weight: 600; }
  .dot.picked text { font-weight: 600; }
  .dot.picked .ring { stroke: var(--hue); opacity: 1; }
  .node:focus-visible .ring { stroke: var(--a); opacity: 1; }
  /* The rest step back, but their names stay readable. */
  .off .shape { fill: color-mix(in oklab, var(--hue) 5%, var(--page)); stroke: color-mix(in oklab, var(--hue) 35%, var(--page)); }
  .off.dot .shape { fill: color-mix(in oklab, var(--hue) 22%, var(--page)); stroke: var(--page); }
  .off.dot.inside .shape { fill: color-mix(in oklab, var(--hue) 10%, var(--page)); stroke: var(--rest); }
  .off text, .off.dot.inside text { fill: var(--ink-2); }
  .verb { font-size: 13px; font-weight: 600; pointer-events: none; paint-order: stroke; stroke: var(--page); stroke-width: 4; stroke-linejoin: round; fill: var(--ink-2); animation: appear 0.22s ease-out; }
  .verb tspan { fill: var(--line); }

  @keyframes appear { from { opacity: 0; } }

  @media (max-width: 1199px) {
    section { display: block; }
    .controls { margin-bottom: 12px; }
  }
  /* A narrow map is known only once the page runs, so hold back the wide one. */
  @media (max-width: 799px) { .map:not(.ready) { visibility: hidden; } }
  @media (max-width: 639px) {
    section { margin-inline: -12px; }
    .controls { margin-inline: 12px; }
  }
  @media (prefers-reduced-motion: no-preference) { :global(html) { scroll-behavior: smooth; } }
  @media (prefers-reduced-motion: reduce) { *, .moving .node { transition: none; animation: none; } }
</style>
