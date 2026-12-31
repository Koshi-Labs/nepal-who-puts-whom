<script lang="ts" module>
  type Para = { k: string; l: number; t: string };
  type Article = { title: string; paras: Para[] };

  /** The government's text, fetched the first time a citation is opened. */
  const loaded = new Map<string, Promise<Record<string, Article>>>();
  function load(lang: string) {
    let text = loaded.get(lang);
    if (!text) {
      text = fetch(`${import.meta.env.BASE_URL.replace(/\/$/, '')}/constitution/${lang}.json`).then((r) => {
        if (!r.ok) throw new Error(String(r.status));
        return r.json();
      });
      text.catch(() => loaded.delete(lang)); // so the next press tries again
      loaded.set(lang, text);
    }
    return text;
  }

  /** The Law Commission's pages that link each PDF. */
  const SOURCES = {
    en: 'https://www.lawcommission.gov.np/content/13437/nepal-s-constitution/',
    ne: 'https://lawcommission.gov.np/category/1807/',
  };
  const LONG = 3; // more articles than this start closed, all but the first
</script>

<script lang="ts">
  import { tick } from 'svelte';
  import { TEXT, digits, type Lang } from '../text';

  let { lang }: { lang: Lang } = $props();
  const t = $derived(TEXT[lang].map);

  let dialog: HTMLDialogElement;
  let scroller: HTMLElement;
  let heading = $state('');
  let status = $state<'loading' | 'ready' | 'failed'>('loading');
  let shown = $state<{ n: string; title: string; paras: (Para & { cited: boolean })[] }[]>([]);
  let asked = 0;

  /** "129(2), 76(1)-(5)" gives each article number with the clauses named in it. */
  function named(article: string) {
    const out = new Map<string, string[]>();
    for (const item of article.split(', ')) {
      const [, n, rest] = item.match(/^(\d+)(.*)$/) ?? [];
      if (!n) continue;
      const range = rest.match(/^\((\d+)\)-\((\d+)\)$/);
      const keys = range
        ? Array.from({ length: +range[2] - +range[1] + 1 }, (_, i) => String(+range[1] + i))
        : [[...rest.matchAll(/\((\w+)\)/g)].map((m) => m[1]).join('')].filter(Boolean);
      out.set(n, [...(out.get(n) ?? []), ...keys]);
    }
    return out;
  }

  /** Clause "1" takes its sub-clauses "1a", "1b" with it, but not clause "10". */
  const within = (key: string, cited: string) => key === cited || (key.startsWith(cited) && /^[a-z]/.test(key.slice(cited.length)));

  /** `beside` is the room to leave on the right, so the sentence being cited stays in sight. */
  export async function open(article: string, beside: number) {
    const mine = ++asked;
    heading = t.article(digits(lang, article));
    status = 'loading';
    shown = [];
    dialog.style.setProperty('--beside', beside ? `${beside}px` : 'auto');
    dialog.showModal();
    try {
      const all = await load(lang);
      if (mine !== asked) return;
      shown = [...named(article)].map(([n, keys]) => ({
        n,
        title: all[n].title,
        paras: all[n].paras.map((p) => ({ ...p, cited: keys.some((k) => within(p.k, k)) })),
      }));
      status = 'ready';
      await tick();
      // Only within the first article: a later one may be closed, and the first should stay in sight.
      const first = scroller.firstElementChild?.querySelector<HTMLElement>('.cited');
      scroller.scrollTop = first && first.offsetTop + first.offsetHeight > scroller.clientHeight ? first.offsetTop - 48 : 0;
    } catch {
      if (mine === asked) status = 'failed';
    }
  }

  export const close = () => dialog.close();
</script>

{#snippet paragraphs(paras: (Para & { cited: boolean })[])}
  {#each paras as p}<p class:sub={p.l === 2} class:cited={p.cited}>{p.t}</p>{/each}
{/snippet}

<!-- A press on the dimmed page lands on the dialog itself. -->
<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
<dialog bind:this={dialog} aria-labelledby="law-heading" onclick={(e) => e.target === dialog && dialog.close()}>
  <div class="sheet">
    <header>
      <div>
        <p class="from">{t.constitution}</p>
        <h2 id="law-heading">{heading}</h2>
      </div>
      <button class="close" aria-label={TEXT[lang].close} onclick={close}><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3.5,3.5L12.5,12.5M12.5,3.5L3.5,12.5" /></svg></button>
    </header>

    <div class="scroll" bind:this={scroller}>
      {#if status === 'ready'}
        {#each shown as a (a.n)}
          {#if shown.length > LONG}
            <details open={a === shown[0]}>
              <summary><h3>{digits(lang, a.n)}. {a.title}</h3></summary>
              {@render paragraphs(a.paras)}
            </details>
          {:else}
            <section>
              <h3>{digits(lang, a.n)}. {a.title}</h3>
              {@render paragraphs(a.paras)}
            </section>
          {/if}
        {/each}
      {:else}
        <p role="status">{status === 'failed' ? t.lawFailed : t.lawLoading}</p>
      {/if}
    </div>

    <footer><p>{t.lawFrom} <a href={SOURCES[lang]}>{t.official}</a></p></footer>
  </div>
</dialog>

<style>
  dialog { position: fixed; inset: 0; margin: auto var(--beside, auto) auto auto; width: min(460px, calc(100vw - 32px)); height: fit-content; padding: 0; overflow: hidden; color: var(--ink); background: var(--page); border: 1px solid var(--axis); border-radius: 12px; box-shadow: 0 12px 40px rgb(0 0 0 / 0.18); }
  dialog::backdrop { background: rgb(0 0 0 / 0.3); }
  .sheet { display: flex; flex-direction: column; max-height: min(640px, calc(100dvh - 32px)); }
  p { margin: 0; }

  header { display: flex; align-items: flex-start; gap: 12px; padding: 14px 14px 12px 20px; border-bottom: 1px solid var(--grid); }
  header div { flex: 1; min-width: 0; }
  .from { font-size: 13px; color: var(--ink-2); }
  h2 { margin: 0; font-size: 21px; line-height: 1.3; }
  .close { flex: none; display: grid; place-items: center; width: 44px; height: 44px; margin: -4px -4px 0 0; padding: 0; font: inherit; color: var(--ink-2); background: none; border: 0; border-radius: 50%; cursor: pointer; }
  .close:hover { background: var(--grid); color: var(--ink); }
  .close svg { width: 16px; height: 16px; fill: none; stroke: currentColor; stroke-width: 1.7; stroke-linecap: round; }

  .scroll { position: relative; flex: 1 1 auto; min-height: 0; overflow-y: auto; overscroll-behavior: contain; padding: 4px 20px 16px; }
  section, details { margin-top: 14px; }
  section + section { margin-top: 28px; }
  h3 { margin: 0 0 8px; font-size: 16px; line-height: 1.4; }
  summary { min-height: 32px; cursor: pointer; }
  summary h3 { display: inline; }
  .scroll p { margin: 0 -8px; padding: 4px 8px; font-size: 15px; line-height: 1.65; border-left: 2px solid transparent; }
  .scroll p.sub { padding-left: 32px; }
  .scroll p.cited { background: var(--grid); border-left-color: var(--ink-2); }

  footer { padding: 10px 20px 12px; font-size: 13px; line-height: 1.5; color: var(--ink-2); border-top: 1px solid var(--grid); }
  footer a { color: inherit; white-space: nowrap; text-decoration-color: var(--axis); }
  footer a:hover { color: var(--ink); text-decoration-color: currentColor; }

  /* On a phone it rises from the bottom, within reach of a thumb. */
  @media (max-width: 639px) {
    dialog { margin: auto 0 0; width: 100%; max-width: 100%; border-width: 1px 0 0; border-radius: 14px 14px 0 0; }
    .sheet { max-height: 80dvh; }
    .scroll p { font-size: 16px; }
    footer a { display: inline-block; padding-block: 10px; }
  }
</style>
