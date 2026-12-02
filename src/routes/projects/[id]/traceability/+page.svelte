<script lang="ts">
  import { useWorkspace } from '#lib/workspace.svelte.js';
  import { traceability } from '#lib/domain/traceability.js';

  const workspace = useWorkspace();
  const trails = $derived(traceability(workspace.current!.tables));
  let query = $state('');
  let gapsOnly = $state(false);
  let page = $state(0);
  const columns = [
    ['loss', 'Loss'], ['hazard', 'Hazard'], ['constraint', 'System constraint'], ['responsibility', 'Responsibility'],
    ['uca', 'Unsafe action'], ['scenario', 'Loss scenario'], ['recommendation', 'Recommendation']
  ] as const;
  const matched = $derived(trails.filter((row) => (!gapsOnly || columns.some(([key]) => !row[key])) &&
    (!query || columns.some(([key]) => row[key].toLowerCase().includes(query.toLowerCase())))));
</script>

<div class="module-intro"><div><h2>Traceability</h2><p>Review coverage from losses to recommendations. Empty cells mark gaps in a trace.</p></div></div>
<section class="panel stack">
  <div class="toolbar wrap">
    <label class="field">Filter traces<input type="search" value={query} oninput={(event) => { query = event.currentTarget.value; page = 0; }} /></label>
    <label class="check-field"><input type="checkbox" checked={gapsOnly} onchange={(event) => { gapsOnly = event.currentTarget.checked; page = 0; }} />Show gaps only</label>
  </div>
  {#if matched.length}
    <div class="table-scroll"><table class="data-table"><thead><tr>{#each columns as [, name]}<th scope="col">{name}</th>{/each}</tr></thead>
      <tbody>{#each matched.slice(page * 100, (page + 1) * 100) as trace}
        <tr>{#each columns as [key]}<td class:gap={!trace[key]}>{trace[key] || '—'}</td>{/each}</tr>
      {/each}</tbody></table></div>
    {#if matched.length > 100}
      <div class="toolbar"><button class="secondary compact" disabled={!page} onclick={() => page--}>Previous</button>
        <span>Page {page + 1} of {Math.ceil(matched.length / 100)}</span>
        <button class="secondary compact" disabled={(page + 1) * 100 >= matched.length} onclick={() => page++}>Next</button></div>
    {/if}
  {:else}<p class="muted">{trails.length ? 'No traces match these filters.' : 'Add analysis records to start tracing coverage.'}</p>{/if}
</section>
