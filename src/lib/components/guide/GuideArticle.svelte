<script lang="ts">
  import type { Article } from '#lib/guide/types.js';
  import { useI18n } from '#lib/i18n/index.svelte.js';

  let { article }: { article: Article } = $props();
  const i18n = useI18n();
</script>

<article>
  <h3>{article.title}</h3>
  {#each article.blocks as block}
    {#if typeof block === 'string'}
      <p>{block}</p>
    {:else if 'heading' in block}
      <h4>{block.heading}</h4>
    {:else if 'warning' in block}
      <p class="callout"><strong>{i18n.m.shell.caution}:</strong> {block.warning}</p>
    {:else if 'steps' in block}
      <ol>{#each block.steps as step}<li>{step}</li>{/each}</ol>
    {:else if 'list' in block}
      <ul>{#each block.list as item}<li>{item}</li>{/each}</ul>
    {:else}
      <div class="table-scroll">
        <table class="data-table">
          <thead><tr>{#each block.table[0] as label}<th scope="col">{label}</th>{/each}</tr></thead>
          <tbody>{#each block.table.slice(1) as [term, description]}
            <tr><th scope="row">{term}</th><td>{description}</td></tr>
          {/each}</tbody>
        </table>
      </div>
    {/if}
  {/each}
</article>

<style>
  article { display: grid; grid-template-columns: minmax(0, 1fr); gap: .9rem; line-height: 1.6; }
  h3 { font-size: 1.35rem; letter-spacing: -.025em; line-height: 1.25; text-wrap: balance; }
  h4 { margin-top: .45rem; font-weight: 680; font-size: 1rem; }
  ol, ul { padding-left: 1.35rem; }
  ol { list-style: decimal; }
  ul { list-style: disc; }
  li { padding-left: .15rem; }
  li + li { margin-top: .75rem; }
  li::marker { font-weight: 700; color: var(--teal-dark); }
  th, td { padding: .5rem; font-size: .85rem; }
  tbody th { background: var(--surface-soft); font-weight: 600; }
  .callout { border-inline-start: 3px solid var(--teal); }
</style>
