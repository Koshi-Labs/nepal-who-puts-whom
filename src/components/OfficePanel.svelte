<script lang="ts">
  import { tick, untrack } from 'svelte';
  import type { LinkType, Role, ShownLink, ShownOffice } from '../map/types';
  import { TEXT, digits, type Lang } from '../text';
  import ArticlePopup from './ArticlePopup.svelte';

  type Holder = ShownOffice['holders'][number];
  type Cite = { article: string; source: string };
  type Person = { name: string; lang?: Lang };
  type Statement = { text: string; links: ShownLink[]; cites: Cite[]; people: Person[]; number: number | null; again: boolean };
  type Props = {
    lang: Lang;
    offices: ShownOffice[];
    links: ShownLink[];
    picked: string;
    onfollow: (id: string) => void;
    onclear: () => void;
    onpoint: (links: ShownLink[]) => void;
  };
  let { lang, offices, links, picked, onfollow, onclear, onpoint }: Props = $props();

  const t = $derived(TEXT[lang].map);
  const TYPES: LinkType[] = ['elects', 'majority', 'recommends', 'hearing', 'appoints', 'member']; // the order in which they happen
  const ROLES: Role[] = ['chair', 'head', 'member', ''];
  const MANY = 12; // a longer list of members goes last,
  const FIRST = 8; // and opens with this many

  let query = $state('');
  let all = $state(false);
  // Below 1200 px the details are a drawer: resting at the bottom with its header in view, or raised.
  let full = $state(false);
  let pull = $state<number | null>(null); // how far down it is while a finger holds it
  let held: { y: number; from: number } | null = null;
  let dragged = false;
  let bar = $state(0);
  let aside: HTMLElement;
  let header: HTMLElement;
  let heading = $state<HTMLElement>();
  let list = $state<HTMLElement>();
  let popup: ArticlePopup;

  const byId = $derived(new Map(offices.map((o) => [o.id, o])));
  const office = $derived(byId.get(picked));
  const holders = $derived(office?.holders ?? []);
  const sole = $derived(holders.length === 1 ? holders[0] : undefined);
  const many = $derived(holders.length > MANY);

  /** Joiners change how Devanagari letters are drawn, not which letters they are. */
  const plain = (s: string) => s.normalize('NFC').replace(/[\u200c\u200d]/g, '').toLocaleLowerCase();
  const found = $derived.by(() => {
    const q = plain(query.trim());
    return many && q ? holders.filter((h) => plain(`${h.name} ${h.role}`).includes(q)) : holders;
  });
  const rows = $derived(many && !all ? found.slice(0, FIRST) : found);
  // One source, or one date, for everyone is given once under the list.
  const oneDate = $derived(holders.every((h) => h.checked === holders[0].checked));
  const oneSource = $derived(oneDate && holders.every((h) => h.source === holders[0].source));

  const sections = $derived(
    [
      { side: 'in', title: t.filled, list: statements(links.filter((l) => l.to === picked && l.type !== 'member'), 'in') },
      { side: 'in', title: t.sits, list: statements(links.filter((l) => l.to === picked && l.type === 'member'), 'in') },
      { side: 'out', title: t.say, list: statements(links.filter((l) => l.from === picked), 'out') },
    ].filter((s) => s.list.length),
  );

  /** Links that read the same are one statement, with all their citations. */
  function statements(from: ShownLink[], side: 'in' | 'out'): Statement[] {
    const groups = new Map<string, ShownLink[]>();
    for (const l of from) if (l[side]) groups.set(l[side], [...(groups.get(l[side]) ?? []), l]);
    const step = (ls: ShownLink[]) => (side === 'in' ? Math.min(...ls.map((l) => l.step ?? Infinity)) : Infinity);
    const sorted = [...groups].sort(([, a], [, b]) => {
      const [x, y] = [step(a), step(b)];
      if (x !== y) return x - y;
      return ROLES.indexOf(side === 'in' ? a[0].role : '') - ROLES.indexOf(side === 'in' ? b[0].role : '') || TYPES.indexOf(a[0].type) - TYPES.indexOf(b[0].type);
    });
    const steps = [...new Set(sorted.map(([, ls]) => step(ls)))].filter(Number.isFinite);
    return sorted.map(([text, ls], i) => ({
      text,
      links: ls,
      cites: cites(ls),
      people: side === 'in' ? people(ls) : [],
      number: steps.includes(step(ls)) ? steps.indexOf(step(ls)) + 1 : null,
      again: i > 0 && step(sorted[i - 1][1]) === step(ls), // a second way to take the same step
    }));
  }

  /** Articles from one source become one citation: "Articles 129(2), 284(1)". */
  function cites(ls: Cite[]): Cite[] {
    const merged = new Map<string, Cite & { parts: Set<string> }>();
    for (const { article, source } of ls) {
      if (!source) continue;
      const key = /^\d/.test(article) ? source : `${source} ${article}`;
      const c = merged.get(key) ?? { article, source, parts: new Set<string>() };
      article.split(', ').forEach((a) => c.parts.add(a));
      merged.set(key, c);
    }
    return [...merged.values()].map(({ source, parts }) => ({ source, article: [...parts].join(', ') }));
  }

  /** Who takes each seat, where the seat has one known person or is known to have one. */
  function people(ls: ShownLink[]): Person[] {
    const out = new Map<string, Person>();
    for (const l of ls) {
      if (l.type !== 'member') continue;
      const from = byId.get(l.from)?.holders ?? [];
      if (l.who) out.set(l.who, { name: l.who });
      else if (from.length === 1) out.set(from[0].name, { name: from[0].name, lang: from[0].nameLang });
    }
    return [...out.values()];
  }

  /** `[shown words](office-id)` becomes a button, unless it names the office being read. */
  function parts(text: string) {
    const out: { words: string; id: string }[] = [];
    let at = 0;
    for (const m of text.matchAll(/\[([^\]]+)\]\(([^)]+)\)/g)) {
      if (m.index > at) out.push({ words: text.slice(at, m.index), id: '' });
      out.push({ words: m[1], id: m[2] !== picked && byId.has(m[2]) ? m[2] : '' });
      at = m.index + m[0].length;
    }
    if (at < text.length) out.push({ words: text.slice(at), id: '' });
    return out;
  }

  const articleText = (a: string) => (/^\d/.test(a) ? t.article(digits(lang, a)) : a || t.source);
  const about = (h: Holder) => [h.role !== office?.name && h.role, h.since && t.since(h.since)].filter(Boolean).join(', ');

  const motion = (): ScrollBehavior => (matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth');
  const glide = (el: Element | null | undefined, block: ScrollLogicalPosition) => el?.scrollIntoView({ block, behavior: motion() });
  const docked = () => getComputedStyle(aside).position === 'fixed';

  function read(article: string) {
    const twoColumns = matchMedia('(min-width: 1200px)').matches;
    popup.open(article, twoColumns ? document.documentElement.clientWidth - aside.getBoundingClientRect().left + 16 : 0);
  }

  // The header drags the drawer. The details below it only scroll, so the two never compete.
  // The moves are heard on the window, because a quick drag leaves the header at once.
  function grab(e: PointerEvent) {
    dragged = false;
    if (!office || !e.isPrimary || e.button || !docked()) return;
    held = { y: e.clientY, from: full ? 0 : aside.offsetHeight - header.offsetHeight };
  }

  function drag(e: PointerEvent) {
    if (!held) return;
    if (!e.buttons) return drop();
    const by = e.clientY - held.y;
    if (!dragged && Math.abs(by) < 6) return;
    dragged = true;
    pull = Math.max(0, held.from + by);
  }

  /** One step up or down, or back to where it was. */
  function release(e: PointerEvent) {
    const by = held && dragged ? e.clientY - held.y : 0;
    drop();
    if (by < -30) full = true;
    else if (by > 30) full ? (full = false) : onclear();
  }

  function drop() {
    held = pull = null;
  }

  /** A press anywhere on the header but the cross raises or lowers the drawer. A drag that ends in a click does not. */
  function tap(e: MouseEvent) {
    if (!office || !docked() || (dragged && e.detail)) return;
    if (!(e.target as Element).closest('.close')) full = !full;
  }

  /** Tabbing out of the raised drawer lowers it, so the focus is never behind it. */
  function leave(e: FocusEvent) {
    const to = e.relatedTarget as Node | null;
    if (to && !aside.contains(to)) full = false;
  }

  /** Keeps the chosen office in sight above the lowered drawer, or the one the keyboard is on. */
  function reveal() {
    const map = aside.parentElement?.querySelector('.map');
    const node = map?.querySelector(':focus-visible') ?? map?.querySelector(`[data-id="${picked}"]`);
    if (!node || !docked()) return;
    document.documentElement.style.setProperty('--drawer', `${header.offsetHeight}px`); // room to scroll, before scrolling
    const { top, bottom, height } = node.getBoundingClientRect();
    const room = innerHeight - header.offsetHeight;
    if (top < 8 || bottom > room - 8) scrollBy({ top: top + height / 2 - room / 2, behavior: motion() });
  }

  async function toggle() {
    all = !all;
    await tick();
    if (!all) glide(list, 'nearest'); // the list just closed above the button
  }

  function escape(e: KeyboardEvent) {
    if (e.key !== 'Escape' || !query) return;
    e.preventDefault();
    e.stopPropagation();
    query = '';
  }

  export async function focusHeading() {
    await tick();
    heading?.focus({ preventScroll: true });
  }

  // A new office starts from the top, with nothing pointed at.
  $effect(() => {
    picked;
    query = '';
    all = false;
    aside.scrollTop = 0;
    popup.close(); // the Back button can change the office under an open article
    untrack(() => onpoint([]));
    if (!picked) full = false;
  });

  // The page keeps room under the lowered drawer, so that its own end can still be reached.
  $effect(() => document.documentElement.style.setProperty('--drawer', office ? `${bar}px` : '0px'));

  $effect(() => {
    if (!picked || full) return;
    // Two frames: on arrival the map takes one to learn how wide it is.
    let frame = requestAnimationFrame(() => (frame = requestAnimationFrame(reveal)));
    return () => cancelAnimationFrame(frame);
  });
</script>

{#snippet branch()}
  {#if office}<p class="branch {office.group}">{t.groups[office.group]}{#if office.seats}<span>{t.seats(digits(lang, office.seats))}</span>{/if}</p>{/if}
{/snippet}

{#snippet citation(c: Cite)}{#if /^\d/.test(c.article)}<button class="cite" aria-haspopup="dialog" onclick={() => read(c.article)}>{articleText(c.article)}</button>{:else}<a href={c.source}>{articleText(c.article)}</a>{/if}{/snippet}

{#snippet citations(list: Cite[])}
  {#if list.length}<span class="cites">{#each list as c, i}{i ? ' ' : ''}{@render citation(c)}{/each}</span>{/if}
{/snippet}

{#snippet source(h: Holder, link = true, date = true)}
  {#if (link && h.source) || (date && h.checked)}
    <p class="cites">{#if link && h.source}<a href={h.source}>{t.official}</a>{/if}{#if date && h.checked}<span>{link && h.source ? ', ' : ''}{t.checked(h.checked)}</span>{/if}</p>
  {/if}
{/snippet}

{#snippet person(p: Person)}{#if p.name}<span lang={p.lang}>{p.name}</span>{:else}<i>{t.unconfirmed}</i>{/if}{/snippet}

{#snippet sentence(text: string)}{#each parts(text) as p}{#if p.id}<span
  class="mention {byId.get(p.id)?.group}"
  role="button"
  tabindex="0"
  onclick={() => onfollow(p.id)}
  onkeydown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onfollow(p.id); } }}>{p.words}</span>{:else}{p.words}{/if}{/each}{/snippet}

{#snippet members()}
  <h3 bind:this={list}>{t.holders}</h3>
  {#if many}
    <div class="filter">
      <input type="search" placeholder={t.filter} aria-label={t.filter} bind:value={query} onkeydown={escape} onfocus={() => docked() && glide(list, 'start')} />
      <span class="count" role="status">{query.trim() ? t.found(digits(lang, found.length), digits(lang, holders.length)) : ''}</span>
    </div>
  {/if}
  <ul class="holders" class:many>
    {#each rows as h}
      <li>
        <b>{@render person({ name: h.name, lang: h.nameLang })}</b>
        {#if about(h)}<span class="about">{about(h)}</span>{/if}
        {#if !oneSource}{@render source(h, true, !oneDate)}{/if}
      </li>
    {/each}
  </ul>
  {#if many && found.length > FIRST}
    <button class="more" aria-expanded={all} onclick={toggle}>{all ? t.showFewer : t.showAll(digits(lang, found.length))}</button>
  {/if}
  {@render source(holders[0], oneSource, oneDate)}
{/snippet}

{#if full}
  <!-- The dimmed page behind the raised drawer. The keyboard has Escape and the header's button. -->
  <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
  <div class="shade" onclick={() => (full = false)}></div>
{/if}

<svelte:window onpointermove={drag} onpointerup={release} onpointercancel={drop} />

<aside bind:this={aside} class:drawer={office} class:full class:pulled={pull !== null} style:--bar="{bar}px" style:transform={pull === null ? undefined : `translateY(${pull}px)`} onfocusout={leave}>
  <!-- The button inside does for the keyboard what a press on the header does. -->
  <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
  <div class="top" bind:this={header} bind:offsetHeight={bar} onclick={tap} onpointerdown={grab}>
    <div class="title" aria-live="polite">
      {#if office}
        {@render branch()}
        <h2 bind:this={heading} tabindex="-1">{office.name}</h2>
        {#if sole}<p class="brief">{@render person({ name: sole.name, lang: sole.nameLang })}</p>{/if}
      {:else}
        <p class="invite">{t.invite}</p>
      {/if}
    </div>
    {#if office}
      <button class="open" aria-label={full ? t.toMap : t.details}><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3,10.5L8,5.5L13,10.5" /></svg></button>
      <button class="close" aria-label={TEXT[lang].close} onclick={onclear}><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3.5,3.5L12.5,12.5M12.5,3.5L3.5,12.5" /></svg></button>
    {/if}
  </div>

  {#if office}
    {#key picked}
      <div class="body">
        {@render branch()}
        {#if office.text || office.source}
          <p class="text">{office.text} {@render citations(cites([office]))}</p>
        {/if}

        {#if sole}
          <h3>{t.holders}</h3>
          <p class="holder" class:unknown={!sole.name}>{@render person({ name: sole.name, lang: sole.nameLang })}</p>
          {#if about(sole)}<p class="about">{about(sole)}</p>{/if}
          {#if sole.name && !sole.since}<p class="about">{t.noStart}</p>{/if}
          {@render source(sole)}
        {:else if holders.length && !many}
          {@render members()}
        {/if}

        {#each sections as s}
          {@const numbered = s.list.some((x) => x.number)}
          <h3 class={s.side}>{s.title}</h3>
          <svelte:element this={numbered ? 'ol' : 'ul'} role="list" class="statements {s.side}">
            {#each s.list as x}
              <li
                class:numbered
                onpointerenter={(e) => e.pointerType !== 'touch' && onpoint(x.links)}
                onpointerleave={() => onpoint([])}
                onfocusin={() => onpoint(x.links)}
                onfocusout={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) onpoint([]); }}
              >
                {#if numbered}<span class="number">{x.number && !x.again ? digits(lang, x.number) : ''}</span>{/if}
                <div>
                  <p>{@render sentence(x.text)} {#if !x.people.length}{@render citations(x.cites)}{/if}</p>
                  {#if x.people.length}
                    <p class="who">{#each x.people as p, i}{i ? ', ' : ''}{@render person(p)}{/each} {@render citations(x.cites)}</p>
                  {/if}
                </div>
              </li>
            {/each}
          </svelte:element>
        {/each}

        {#if many}{@render members()}{/if}
      </div>
    {/key}
  {/if}

  <ArticlePopup bind:this={popup} {lang} />
</aside>

<style>
  aside { position: sticky; top: 16px; max-height: calc(100vh - 32px); overflow-y: auto; padding: 0 6px 32px 24px; border-left: 1px solid var(--axis); }

  /* The same branch colours as the map. */
  .people { --hue: light-dark(#5c5a53, #b4b1a7); }
  .parliament { --hue: light-dark(#4c7672, #86aca7); }
  .executive { --hue: light-dark(#8a6a45, #c3a37c); }
  .judiciary { --hue: light-dark(#7d5a76, #b893b0); }
  .commission { --hue: light-dark(#62658a, #9c9fc2); }
  .subnational { --hue: light-dark(#6f7148, #a9ab80); }
  .in { --line: var(--a); }
  .out { --line: var(--b); }

  p, ul, ol { margin: 0; padding: 0; list-style: none; }
  button { font: inherit; color: inherit; background: none; cursor: pointer; }
  i { color: var(--ink-2); }

  /* Wider than the text and a pixel high, so nothing shows past its edges as the text slides under. */
  .top { position: sticky; top: -1px; z-index: 1; display: flex; align-items: flex-start; gap: 8px; margin: 0 -6px 0 -16px; padding: 1px 6px 0 16px; background: var(--page); }
  /* Text fades as it slides under the heading. */
  .top::after { content: ''; position: absolute; inset: 100% 0 auto; height: 14px; background: linear-gradient(var(--page), transparent); pointer-events: none; }
  .title { flex: 1; min-width: 0; }
  h2 { font-size: 26px; line-height: 1.25; outline: none; }
  h2:lang(ne) { font-size: 24px; }
  .branch { display: flex; align-items: center; gap: 7px; min-height: 28px; font-size: 13px; color: var(--ink-2); }
  .branch::before { content: ''; flex: none; width: 9px; height: 9px; border-radius: 50%; background: var(--hue); }
  .branch span::before { content: '· '; }
  .invite { color: var(--ink-2); text-wrap: pretty; }
  :is(.open, .close) { flex: none; display: grid; place-items: center; width: 44px; height: 44px; padding: 0; color: var(--ink-2); border: 0; border-radius: 50%; transition: background 0.15s; }
  :is(.open, .close):hover { background: var(--grid); color: var(--ink); }
  :is(.open, .close) svg { width: 16px; height: 16px; fill: none; stroke: currentColor; stroke-width: 1.7; stroke-linecap: round; stroke-linejoin: round; }
  .close { margin: -6px -6px 0 0; }
  .brief, .open, .shade, .body > .branch { display: none; }

  .body { padding-top: 14px; font-size: 16px; animation: appear 0.2s ease-out; }
  .body, h3 { scroll-margin-top: var(--bar); }
  .body :is(a, button, input, .mention) { scroll-margin-block: calc(var(--bar) + 12px); }
  .text, .statements p { line-height: 1.6; text-wrap: pretty; }
  h3 { display: flex; align-items: center; gap: 9px; margin: 36px 0 10px; font: 600 14px/1.5 system-ui, -apple-system, 'Segoe UI', 'Noto Sans Devanagari', 'Kohinoor Devanagari', Mangal, sans-serif; color: var(--ink-2); }
  h3:is(.in, .out)::before { content: ''; flex: none; width: 3px; height: 14px; border-radius: 2px; background: var(--line); }

  .cites { font-size: 13px; line-height: 1.5; color: var(--ink-2); }
  .cites :is(a, button) { display: inline-block; text-decoration: underline; text-decoration-color: var(--axis); } /* so a short citation never breaks in two */
  .cites :is(a, button):hover { color: var(--ink); text-decoration-color: currentColor; }
  .cite { padding: 0; line-height: inherit; text-align: left; border: 0; }
  .about { font-size: 14px; line-height: 1.5; color: var(--ink-2); }

  .holder { font-size: 23px; font-weight: 500; line-height: 1.35; }
  aside:lang(en) .holder:not(.unknown) span:lang(en) { font-family: Charter, 'Iowan Old Style', 'Palatino Linotype', Georgia, serif; }
  .holder.unknown { font-size: 17px; font-weight: 400; }
  .holder + .about { margin-top: 2px; font-size: 15px; }
  .about + .cites { margin-top: 4px; }

  .statements li { position: relative; }
  .statements li + li { margin-top: 16px; }
  .statements li::before { content: ''; position: absolute; inset: 3px auto 3px -13px; width: 2px; border-radius: 1px; background: var(--line); opacity: 0; transition: opacity 0.15s; }
  .statements li:is(:hover, :focus-within)::before { opacity: 1; }
  .numbered { display: grid; grid-template-columns: 24px minmax(0, 1fr); }
  .number { line-height: 1.6; color: var(--ink-2); font-variant-numeric: tabular-nums; }
  .mention { font-weight: 500; text-decoration: underline 1.5px; text-decoration-color: var(--hue); text-underline-offset: 4px; border-radius: 2px; cursor: pointer; -webkit-tap-highlight-color: transparent; }
  .mention:hover { text-decoration-thickness: 2.5px; }
  .statements .who { font-size: 15px; }
  .who > span:not(.cites) { font-weight: 600; }
  .who .cites { margin-left: 4px; }

  .holders li { padding: 7px 0; }
  .holders b { display: block; font-weight: 600; line-height: 1.45; }
  .holders b i { font-weight: 400; }
  .holders .about { display: block; }
  .holders.many li { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0 16px; align-items: baseline; padding: 9px 0; border-bottom: 1px solid var(--grid); }
  .holders.many b { font-weight: 500; }
  .holders + .cites { margin-top: 10px; }
  .filter { display: flex; align-items: center; gap: 12px; }
  .filter input { flex: 1; min-width: 0; height: 44px; padding: 0 12px; font: inherit; color: inherit; background: none; border: 1px solid var(--rest); border-radius: 8px; }
  .filter input::placeholder { color: var(--ink-2); opacity: 1; }
  .count { font-size: 13px; color: var(--ink-2); }
  .count:empty { display: none; }
  .more { display: block; min-height: 44px; margin: 6px 0; padding: 0; font-size: 15px; font-weight: 500; text-align: left; border: 0; text-decoration: underline; text-decoration-color: var(--rest); text-underline-offset: 4px; }
  .more:hover { text-decoration-color: currentColor; }

  @keyframes appear { from { opacity: 0; } }
  @keyframes rise { from { transform: translateY(100%); } }

  @media (max-width: 1199px) {
    aside { display: contents; }
    /* Until an office is chosen, the invitation rides along the bottom of the screen under the map. */
    .top { top: 0; bottom: 0; align-items: center; margin: 12px 0 0; padding: 8px 4px 8px 12px; border-top: 1px solid var(--axis); }
    .top::after { display: none; }

    /* With one chosen, the details are a drawer: its header rests at the bottom until it is raised. */
    aside.drawer { display: block; position: fixed; inset: auto 0 0; z-index: 2; width: min(720px, 100%); height: calc(100vh - 44px); height: calc(100dvh - 44px); max-height: none; margin: 0 auto; padding: 0; overflow: hidden; overscroll-behavior: contain; background: var(--page); border: 1px solid var(--axis); border-bottom: 0; border-radius: 16px 16px 0 0; box-shadow: 0 -6px 24px rgb(0 0 0 / 0.16); transform: translateY(calc(100% - var(--bar))); transition: transform 0.3s cubic-bezier(0.3, 0, 0.1, 1); animation: rise 0.25s ease-out; }
    aside.full { overflow-y: auto; transform: none; }
    aside.pulled { transition: none; user-select: none; -webkit-user-select: none; }
    aside:not(.full, .pulled) .body { visibility: hidden; transition: visibility 0s 0.3s; } /* after it has slid down */
    .drawer .top { margin: 0; padding: 14px 8px 8px 16px; border: 0; cursor: grab; touch-action: pinch-zoom; user-select: none; -webkit-user-select: none; }
    .drawer .top::before { content: ''; position: absolute; top: 6px; left: calc(50% - 18px); width: 36px; height: 4px; border-radius: 2px; background: var(--axis); }
    .full .top { border-bottom: 1px solid var(--grid); }
    .shade { display: block; position: fixed; inset: 0; z-index: 2; background: rgb(0 0 0 / 0.35); animation: appear 0.3s ease-out; }
    :global(html:has(.shade)) { overflow: hidden; }
    :global(html) { scroll-padding-bottom: var(--drawer, 0px); }
    :global(body) { padding-bottom: var(--drawer, 0px); }

    .title .branch { display: none; }
    .body > .branch { display: flex; margin-bottom: 6px; }
    h2, h2:lang(ne) { font-size: 18px; line-height: 1.3; }
    .brief { display: block; font-size: 14px; line-height: 1.4; color: var(--ink-2); }
    .invite { padding: 4px 8px 4px 0; font-size: 15px; }
    .open { display: grid; }
    .full .open svg { rotate: 180deg; }
    .close { margin: 0; }

    .drawer .body { margin-inline: auto; padding-bottom: 32px; }
    /* Room under the member list while it is being filtered, or a short result ends up behind the keyboard. */
    .drawer .body:has(.filter input:focus), .drawer .body:has(.filter input:not(:placeholder-shown)) { padding-bottom: 60dvh; }
    .body { max-width: 680px; padding: 14px 16px 0; font-size: 17px; }
    /* Room for a finger: lines far enough apart to press a name, and sources on their own line. */
    .text, .statements p, .number { line-height: 1.8; }
    .mention { padding-block: 12px; }
    .cites { display: flex; flex-wrap: wrap; align-items: center; column-gap: 16px; }
    p.cites { column-gap: 0; }
    p.cites span { white-space: pre; }
    .cites :is(a, button) { display: inline-flex; align-items: center; min-width: 44px; min-height: 44px; }
    .who .cites { margin-left: 0; }
    .statements li + li { margin-top: 8px; }
    .about + .cites, .holders + .cites { margin-top: 0; }
  }
  @media (prefers-reduced-motion: reduce) { .body, aside.drawer, .shade { animation: none; } aside.drawer, aside .body, .open, .close, .statements li::before { transition: none; } }
</style>
