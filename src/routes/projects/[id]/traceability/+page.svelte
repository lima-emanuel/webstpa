<script lang="ts">
  import { useI18n } from '#lib/i18n/index.svelte.js';
  import { useWorkspace } from '#lib/workspace.svelte.js';
  import { traceability } from '#lib/domain/traceability.js';

  const workspace = useWorkspace();
  const i18n = useI18n();
  const m = $derived(i18n.m.traceability);
  const trails = $derived(traceability(workspace.current!.tables));
  let query = $state('');
  let gapsOnly = $state(false);
  let page = $state(0);
  const columns = $derived([
    ['loss', m.loss], ['hazard', m.hazard], ['constraint', i18n.m.search.safetyConstraint], ['responsibility', i18n.m.step2.responsibility],
    ['uca', m.action], ['scenario', m.scenario], ['recommendation', i18n.m.common.recommendation]
  ] as const);
  const matched = $derived(trails.filter((row) => (!gapsOnly || columns.some(([key]) => !row[key])) &&
    (!query || columns.some(([key]) => row[key].toLowerCase().includes(query.toLowerCase())))));
</script>

<div class="module-intro"><div><h2>{i18n.m.projectNav.traceability}</h2><p>{m.intro}</p></div></div>
<section class="panel stack">
  <div class="toolbar wrap">
    <label class="field">{m.filter}<input type="search" value={query} oninput={(event) => { query = event.currentTarget.value; page = 0; }} /></label>
    <label class="check-field"><input type="checkbox" checked={gapsOnly} onchange={(event) => { gapsOnly = event.currentTarget.checked; page = 0; }} />{m.gaps}</label>
  </div>
  {#if matched.length}
    <div class="table-scroll"><table class="data-table"><thead><tr>{#each columns as [, name]}<th scope="col">{name}</th>{/each}</tr></thead>
      <tbody>{#each matched.slice(page * 100, (page + 1) * 100) as trace}
        <tr>{#each columns as [key]}<td class:gap={!trace[key]}>{trace[key] || '—'}</td>{/each}</tr>
      {/each}</tbody></table></div>
    {#if matched.length > 100}
      <div class="toolbar"><button class="secondary compact" disabled={!page} onclick={() => page--}>{i18n.m.common.previous}</button>
        <span>{m.page(i18n.formatNumber(page + 1), i18n.formatNumber(Math.ceil(matched.length / 100)))}</span>
        <button class="secondary compact" disabled={(page + 1) * 100 >= matched.length} onclick={() => page++}>{i18n.m.common.next}</button></div>
    {/if}
  {:else}<p class="muted">{trails.length ? m.noMatches : m.empty}</p>{/if}
</section>
