<script lang="ts">
  import { uuidv7 } from 'uuidv7';
  import ControlGraph from '#lib/components/diagrams/ControlGraph.svelte';
  import { componentName, eligibleController, linkKind, linkLabel, linkSignals } from '#lib/domain/control-structure-checker.js';
  import { allowedDfd, categoryNames, generateThreats, strideLinks } from '#lib/domain/stride-engine.js';
  import { nextNumber, remove, upsert } from '#lib/domain/edits.js';
  import { readable } from '#lib/domain/uca-matrix.js';
  import { priorities, type Row } from '#lib/domain/stpa-schema.js';
  import { useWorkspace } from '#lib/workspace.svelte.js';
  import RecordEditor from '#lib/components/tables/RecordEditor.svelte';
  import { choices, options, value, type Editor } from '#lib/components/tables/editor.js';

  const workspace = useWorkspace();
  const data = $derived(workspace.current!.tables);
  const controllers = $derived(data.components.filter(eligibleController));
  let controller = $state('');
  let linkId = $state('');
  const links = $derived(strideLinks(data, controller || undefined));
  const link = $derived(links.find((item) => item.id === linkId) ?? links[0]);
  const suggestions = $derived(link ? generateThreats(data, link) : []);
  const related = $derived(data.stride_requirement_imports.filter((item) => item.link_id === link?.id));
  const requirements = $derived(data.stride_requirements.filter((item) => item.link_id === link?.id ||
    related.some((reference) => reference.stride_requirement_id === item.id)));
  const omitted = $derived(data.component_links.filter((item) => linkKind(data, item) !== 'signal'));
  let editor = $state.raw<Editor>();
  let locus = $state<Row<'stride_requirements'>['locus']>('link');
  let showSuggestions = $state(false);
  type Suggestion = (typeof suggestions)[number];

  function setDfd(id: string, kind: string) {
    workspace.run(() => workspace.edit(({ tables }) => {
      const component = tables.components.find((item) => item.id === id);
      if (!component) return;
      const selected = allowedDfd(component).find((item) => item === kind) ?? null;
      component.dfd_kind = selected;
    }));
  }
  function toggleBoundary(id: string, checked: boolean) {
    workspace.run(() => workspace.edit(({ tables }) => {
      const row = tables.component_links.find((entry) => entry.id === id);
      if (row) row.is_trust_boundary = checked ? 1 : 0;
    }));
  }
  function edit(row?: Row<'stride_requirements'>, suggestion?: Suggestion) {
    const initial = row ?? suggestion;
    const owner = link;
    if (!initial || !owner) return;
    const existingLink = row ? data.component_links.find((item) => item.id === row.link_id) : undefined;
    const shares = row ? data.stride_requirement_imports.filter((item) => item.stride_requirement_id === row.id && item.link_id !== owner.id)
      .flatMap((item) => data.component_links.filter((candidate) => candidate.id === item.link_id)) : [];
    if (existingLink && existingLink.id !== owner.id) shares.unshift(existingLink);
    editor = {
      title: row ? `Edit ${row.code}` : 'Add STRIDE recommendation',
      message: shares.length ? `This requirement is shared. Edits will also affect: ${shares.map((item) => linkLabel(data, item)).join('; ')}.` : undefined,
      fields: [
        { name: 'title', label: 'Title', required: true },
        { name: 'threat', label: 'Threat description', kind: 'textarea', required: true },
        { name: 'recommendation', label: 'Recommendation', kind: 'textarea', required: true },
        { name: 'priority', label: 'Priority', kind: 'select', options: choices(priorities) },
        { name: 'mechanism', label: 'Mechanism', kind: 'textarea' },
        { name: 'controls', label: 'Controls (one per line)', kind: 'textarea' },
        { name: 'performance', label: 'Performance requirement', kind: 'textarea' }
      ],
      initial: { title: initial.title, threat: initial.threat_description, recommendation: initial.recommendation,
        priority: row?.priority ?? 'high', mechanism: row?.mechanism ?? '', performance: row?.performance_req ?? '',
        controls: (JSON.parse(initial.controls_json) as string[]).join('\n') },
      save: (fields) => workspace.edit(({ tables, project }) => {
        const title = value(fields, 'title');
        const threat_description = value(fields, 'threat');
        const recommendation = value(fields, 'recommendation');
        if (!title || !threat_description || !recommendation) throw new Error('Enter a title, threat description, and recommendation.');
        upsert(tables, 'stride_requirements', {
          id: row?.id ?? uuidv7(), project_id: project.id, link_id: row?.link_id ?? owner.id,
          code: row?.code ?? `R_Sec-${nextNumber(tables.stride_requirements, 'R_Sec')}`,
          component_id: initial.component_id, locus: initial.locus, stride_category: initial.stride_category, dfd_kind: initial.dfd_kind,
          title, threat_description, recommendation, priority: value(fields, 'priority') as Row<'stride_requirements'>['priority'],
          mechanism: value(fields, 'mechanism'), performance_req: value(fields, 'performance'),
          controls_json: JSON.stringify(value(fields, 'controls').split('\n').map((item) => item.trim()).filter(Boolean))
        });
      }),
      remove: row && row.link_id === owner.id ? () => workspace.edit(({ tables }) => remove(tables, 'stride_requirements', row)) : undefined
    };
  }
  function detach(linkId: string, requirementId: string) {
    workspace.run(() => workspace.edit(({ tables }) => {
      tables.stride_requirement_imports = tables.stride_requirement_imports.filter((item) =>
        item.link_id !== linkId || item.stride_requirement_id !== requirementId);
    }));
  }
  function importExisting() {
    if (!link) return;
    const owner = link.id;
    const other = data.stride_requirements.filter((item) => item.link_id !== owner && !requirements.some((row) => row.id === item.id));
    editor = {
      title: 'Reuse a STRIDE requirement',
      fields: [{ name: 'requirement', label: 'Existing requirement', kind: 'select',
        options: options(other, (row) => `${row.code} · ${row.title}`), required: true }],
      message: 'The original and all imported links share the same requirement. Detaching a link does not delete it.',
      submit: 'Import Requirement',
      save: (fields) => workspace.edit(({ tables }) =>
        upsert(tables, 'stride_requirement_imports', { link_id: owner, stride_requirement_id: value(fields, 'requirement') }))
    };
  }
</script>

<div class="module-intro"><div><h2>STRIDE Security</h2><p>Map data flows, mark trust boundaries, and document defensive requirements.</p></div></div>
<div class="stack">
  <ControlGraph {data} dfd activeLink={link?.id} onLink={(id) => { controller = ''; linkId = id; }} />
  <section class="panel stack">
    <div class="toolbar wrap">
      <label class="field">Controller<select bind:value={controller}><option value="">All eligible controllers</option>
        {#each controllers as item (item.id)}<option value={item.id}>{item.name}</option>{/each}</select></label>
      <label class="field">Signal link<select value={link?.id ?? ''} onchange={(event) => linkId = event.currentTarget.value}>
        {#each links as item (item.id)}<option value={item.id}>{linkLabel(data, item)}</option>{/each}</select></label>
    </div>
    {#if link}
      {@const signals = linkSignals(data, link.id)}
      <p class="record-meta">Signals: {[...signals.actions, ...signals.variables].map((item) => item.name).join(', ')}</p>
      <div class="toolbar wrap">
        {#each [link.source_id, link.target_id] as id, index (id)}
          {@const node = data.components.find((item) => item.id === id)!}
          <label class="field">{index === 0 ? 'Source' : 'Target'} DFD type · {node.name}
            <select value={node.dfd_kind ?? ''} onchange={(event) => setDfd(id, event.currentTarget.value)}>
              <option value="">Unmapped</option>{#each allowedDfd(node) as type (type)}<option value={type}>{readable(type)}</option>{/each}
            </select>
          </label>
        {/each}
        <label class="check-field"><input type="checkbox" checked={Boolean(link.is_trust_boundary)} onchange={(event) => toggleBoundary(link!.id, event.currentTarget.checked)} />Crosses a trust boundary</label>
      </div>
    {:else}<p class="muted">Add a signal-carrying link involving an internal, non-human controller in Step 2.</p>{/if}
    {#if omitted.length}<details><summary>Omitted physical or empty links ({omitted.length})</summary>
      <ul>{#each omitted as item (item.id)}<li>{linkLabel(data, item)} · {linkKind(data, item)}</li>{/each}</ul></details>{/if}
  </section>
  {#if link}
    <section class="panel stack">
      <div class="section-heading"><h3>Threats and countermeasures</h3><div class="toolbar wrap">
        <button class="secondary compact" disabled={!data.stride_requirements.some((item) => item.link_id !== link?.id && !requirements.some((row) => row.id === item.id))} onclick={importExisting}>Reuse Requirement</button>
        <button class="primary compact" aria-expanded={showSuggestions} onclick={() => showSuggestions = !showSuggestions}>{showSuggestions ? 'Hide Threat Templates' : 'Show Threat Templates'}</button>
      </div></div>
      {#if showSuggestions}
        <div class="toolbar wrap" aria-label="Threat locus">
          {#each ['source', 'link', 'target'] as item}
            <button class={locus === item ? 'primary compact' : 'secondary compact'} aria-pressed={locus === item}
              onclick={() => locus = item as typeof locus}>{item[0].toUpperCase() + item.slice(1)}</button>
          {/each}
        </div>
        {#if !suggestions.some((item) => item.locus === locus)}<p class="muted">Map the selected component to a DFD type first.</p>{/if}
        <ul class="records">{#each suggestions.filter((item) => item.locus === locus) as template (template.stride_category)}
          <li><div class="record-content"><strong>{template.title}</strong><p>{template.threat_description}</p><p class="record-meta">{template.recommendation}</p></div>
            <button class="secondary compact" onclick={() => edit(undefined, template)}>Use Template</button></li>
        {/each}</ul>
      {/if}
      {#if !requirements.length}<p class="muted">No STRIDE requirements recorded for this link.</p>{/if}
      <ul class="records">{#each requirements as row (row.id)}
        {@const imported = row.link_id !== link.id}
        <li><div class="record-content"><span class="record-code">{row.code}</span> · {categoryNames[row.stride_category]} · {row.locus} · {row.priority}
          {#if imported}<span class="pill attention">Imported</span>{/if}
          <p><strong>{row.title}</strong></p><p>{row.recommendation}</p>
          {#if row.component_id}<small class="muted">{componentName(data, row.component_id)}</small>{/if}
        </div><div class="toolbar wrap">
          {#if imported}<button class="secondary compact" onclick={() => detach(link!.id, row.id)}>Detach</button>{/if}
          <button class="secondary compact" onclick={() => edit(row)}>Edit</button>
        </div></li>
      {/each}</ul>
    </section>
  {/if}
</div>
{#if editor}<RecordEditor {editor} close={() => editor = undefined} />{/if}
