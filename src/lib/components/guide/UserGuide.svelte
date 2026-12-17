<script lang="ts">
  import { tick, untrack } from 'svelte';
  import { MediaQuery } from 'svelte/reactivity';
  import { manuals, related, searchGuide, sections, topics } from '#lib/guide/catalog.js';
  import type { Topic } from '#lib/guide/types.js';
  import { useI18n } from '#lib/i18n/index.svelte.js';
  import Icon from '../layout/Icon.svelte';
  import { hasOpenModal } from '../layout/Modal.svelte';
  import GuideArticle from './GuideArticle.svelte';

  let { open, close }: { open: boolean; close: () => void } = $props();
  const i18n = useI18n();
  const m = $derived(i18n.m.shell);
  const manual = $derived(manuals[i18n.locale]);
  const narrow = new MediaQuery('(max-width: 1050px)');
  let selected = $state<Topic>('overview');
  let contents = $state(false);
  let query = $state('');
  const index = $derived(topics.findIndex(t => t.id === selected));
  const current = $derived(topics[index]);
  const searching = $derived(Boolean(query.trim()));
  const results = $derived(searching ? searchGuide(manual, query) : topics);
  let reader = $state<HTMLDivElement>();
  let offset = 0;

  // Keep the article position separate from the contents and search result scroll.
  $effect(() => {
    i18n.locale;
    offset = 0;
    untrack(() => { if (reader) reader.scrollTop = 0; });
  });

  function restorePosition(node: HTMLDivElement) {
    void tick().then(() => node.scrollTop = offset);
  }

  function focusGuide(node: HTMLElement) {
    if (!hasOpenModal()) node.querySelector('button')?.focus({ preventScroll: true });
  }

  function showDialog(node: HTMLDialogElement) {
    node.showModal();
    return { destroy: () => node.close() };
  }

  async function read(id: Topic) {
    if (selected !== id) offset = 0;
    selected = id;
    contents = false;
    query = '';
    await tick();
    if (!reader) return;
    reader.scrollTop = offset;
    reader.focus({ preventScroll: true });
  }
</script>

{#snippet pane()}
  <header>
    <Icon name="book" size={21} />
    <h2 id="guide-title">{m.guide}</h2>
    <button class="icon-button" aria-label={m.closeGuide} title={m.closeGuide} onclick={close}><Icon name="close" /></button>
  </header>
  <div class="guide-tools">
    <button class="secondary compact" aria-expanded={contents || searching}
      onclick={() => { if (contents || searching) void read(selected); else contents = true; }}>
      <Icon name="list" size={16} />{m.contents}
    </button>
    <label>
      <Icon name="search" size={16} />
      <input type="search" aria-label={m.searchGuide} placeholder={m.searchGuide} bind:value={query} />
    </label>
  </div>
  {#if contents || searching}
    <nav class="guide-scroll" aria-label={m.contents}>
      {#if !results.length}<p class="muted" role="status">{m.noTopics}</p>{/if}
      {#each sections as stage, i}
        {@const items = results.filter(t => t.stage === stage)}
        {#if items.length}
          <details open={searching || current.stage === stage}>
            <summary>{i + 1}. {manual.stages[stage]}</summary>
            {#each items as item (item.id)}
              <button class="topic" aria-current={item.id === selected ? 'step' : undefined} onclick={() => read(item.id)}>
                <span>{item.number}</span>{manual.articles[item.id].title}
              </button>
            {/each}
          </details>
        {/if}
      {/each}
    </nav>
    <footer><button class="text-button" onclick={() => read(selected)}>← {m.backToArticle}</button></footer>
  {:else}
    <!-- svelte-ignore a11y_no_noninteractive_tabindex (keyboard scrolling within the reading pane) -->
    <div class="guide-scroll" bind:this={reader} use:restorePosition tabindex="0" role="region"
      aria-label={manual.articles[selected].title} onscroll={(event) => offset = event.currentTarget.scrollTop}>
      <div class="chapter">{current.number} · {manual.stages[current.stage]}</div>
      <GuideArticle article={manual.articles[selected]} />
      {#if related[selected]?.length}
        <section>
          <h3>{m.related}</h3>
          {#each related[selected] ?? [] as id}
            <button class="topic" onclick={() => read(id)}><span>→</span>{manual.articles[id].title}</button>
          {/each}
        </section>
      {/if}
    </div>
    <footer>
      <button class="text-button" disabled={index === 0} onclick={() => read(topics[index - 1].id)}>← {i18n.m.common.previous}</button>
      <span class="muted">{index + 1} / {topics.length}</span>
      <button class="text-button" disabled={index === topics.length - 1} onclick={() => read(topics[index + 1].id)}>{i18n.m.common.next} →</button>
    </footer>
  {/if}
{/snippet}

{#if open}
  {#if !narrow.current}
    <aside class="user-guide no-print" aria-labelledby="guide-title" use:focusGuide>
      {@render pane()}
    </aside>
  {:else if !hasOpenModal()}
    <dialog class="user-guide no-print" aria-labelledby="guide-title" use:showDialog oncancel={close}>
      {@render pane()}
    </dialog>
  {/if}
{/if}

<style>
  .user-guide {
    height: 100dvh; display: grid; grid-template-rows: auto auto minmax(0, 1fr) auto;
    grid-template-columns: minmax(0, 1fr); background: var(--surface); color: var(--ink);
    font-size: .93rem; overflow-wrap: anywhere; min-width: 0;
  }
  aside { position: sticky; top: 0; border-inline-start: 1px solid var(--line); }
  dialog { inset: 0; margin: 0; max-width: none; max-height: none; width: 100%; padding: 0; border: 0; }
  :global(html:has(dialog.user-guide[open])) { overflow: hidden; }
  header, footer, .guide-tools { display: flex; align-items: center; gap: .55rem; padding: .8rem 1.15rem; }
  header, .guide-tools { border-bottom: 1px solid var(--line); }
  header { min-height: 68px; color: var(--teal-dark); }
  h2 { flex: 1; font-size: 1.08rem; color: var(--ink); }
  .guide-tools { background: var(--surface-soft); }
  .guide-tools button[aria-expanded=true] { background: var(--icon-fill); color: var(--teal-dark); }
  label { position: relative; min-width: 0; flex: 1; color: var(--muted); }
  label :global(svg) { position: absolute; top: 50%; left: .55rem; transform: translateY(-50%); }
  label input[type=search] { padding: .35rem .45rem .35rem 1.85rem; font-size: .85rem; min-height: 2.2rem; color: var(--ink); }
  .guide-scroll { overflow: auto; overflow-anchor: none; overscroll-behavior: contain; padding: 1.35rem; outline-offset: -3px; }
  .chapter { font-size: .78rem; color: var(--teal-dark); font-weight: 700; text-transform: uppercase; letter-spacing: .075em; margin-bottom: .45rem; }
  details { border-bottom: 1px solid var(--line); padding-bottom: .35rem; }
  summary { cursor: pointer; font-weight: 660; padding: .7rem 0; }
  .topic { display: flex; gap: .65rem; text-align: left; width: 100%; padding: .55rem; border-radius: 6px; color: var(--teal-dark); }
  .topic span { font-weight: 650; }
  nav .topic span { min-width: 2rem; }
  .topic:hover, .topic[aria-current] { background: var(--icon-fill); }
  .topic[aria-current] { font-weight: 650; }
  section { margin-top: 1.4rem; border-top: 1px solid var(--line); padding-top: 1rem; }
  footer { border-top: 1px solid var(--line); justify-content: space-between; padding: .55rem .75rem; font-size: .8rem; }
  @media (max-width: 1050px) {
    .guide-scroll { padding-inline: max(1.2rem, (100% - 44rem) / 2); }
    header { min-height: 52px; }
  }
</style>
