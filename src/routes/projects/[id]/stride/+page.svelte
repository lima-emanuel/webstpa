<script lang="ts">
  import { useI18n } from '#lib/i18n/index.svelte.js';
  import { uuidv7 } from 'uuidv7';
  import ControlGraph from '#lib/components/diagrams/ControlGraph.svelte';
  import { componentName, eligibleController, linkKind, linkLabel, linkSignals } from '#lib/domain/control-structure-checker.js';
  import { allowedDfd, generateThreats, sharedRequirementMessage, strideLinks } from '#lib/domain/stride-engine.js';
  import { nextNumber, remove, upsert } from '#lib/domain/edits.js';
  import { loci, priorities, type Row } from '#lib/domain/stpa-schema.js';
  import { useWorkspace } from '#lib/workspace.svelte.js';
  import RecordEditor from '#lib/components/tables/RecordEditor.svelte';
  import { choices, options, value, type Editor } from '#lib/components/tables/editor.js';

  const workspace = useWorkspace();
  const i18n = useI18n();
  const m = $derived(i18n.m.stride);
  const data = $derived(workspace.current!.tables);
  const controllers = $derived(data.components.filter(eligibleController));
  let controller = $state('');
  let linkId = $state('');
  const links = $derived(strideLinks(data, controller || undefined));
  const link = $derived(links.find((item) => item.id === linkId) ?? links[0]);
  const suggestions = $derived(link ? generateThreats(data, link, i18n.locale) : []);
  const related = $derived(data.stride_requirement_imports.filter((item) => item.link_id === link?.id));
  const requirements = $derived(data.stride_requirements.filter((item) => item.link_id === link?.id ||
    related.some((reference) => reference.stride_requirement_id === item.id)));
  const omitted = $derived(data.component_links.filter((item) => linkKind(data, item) !== 'signal'));
  let editor = $state.raw<() => Editor>();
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
    editor = () => ({
      title: row ? i18n.m.common.editRecord(row.code) : m.newEditor,
      message: row ? sharedRequirementMessage(data, row.id, owner.id, i18n.locale) : undefined,
      fields: [
        { name: 'title', label: m.requirementTitle, required: true },
        { name: 'threat', label: m.threatDescription, kind: 'textarea', required: true },
        { name: 'recommendation', label: i18n.m.common.recommendation, kind: 'textarea', required: true },
        { name: 'priority', label: i18n.m.common.priority, kind: 'select', options: choices(priorities, (priority) => i18n.m.enums.priority[priority]) },
        { name: 'mechanism', label: i18n.m.common.mechanism, kind: 'textarea' },
        { name: 'controls', label: m.controls, kind: 'textarea' },
        { name: 'performance', label: i18n.m.common.performance, kind: 'textarea' }
      ],
      initial: { title: initial.title, threat: initial.threat_description, recommendation: initial.recommendation,
        priority: row?.priority ?? 'high', mechanism: row?.mechanism ?? '', performance: row?.performance_req ?? '',
        controls: (JSON.parse(initial.controls_json) as string[]).join('\n') },
      save: (fields) => workspace.edit(({ tables, project }) => {
        const title = value(fields, 'title');
        const threat_description = value(fields, 'threat');
        const recommendation = value(fields, 'recommendation');
        if (!title || !threat_description || !recommendation) throw new Error(m.required);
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
    });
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
    editor = () => ({
      title: m.reuseEditor,
      fields: [{ name: 'requirement', label: m.existing, kind: 'select',
        options: options(other, (row) => `${row.code} · ${row.title}`), required: true }],
      message: m.detachHint,
      submit: m.import,
      save: (fields) => workspace.edit(({ tables }) =>
        upsert(tables, 'stride_requirement_imports', { link_id: owner, stride_requirement_id: value(fields, 'requirement') }))
    });
  }
</script>

<div class="module-intro"><div><h2>{m.title}</h2><p>{m.intro}</p></div></div>
<div class="stack">
  <ControlGraph {data} dfd activeLink={link?.id} onLink={(id) => { controller = ''; linkId = id; }} />
  <section class="panel stack">
    <div class="toolbar wrap">
      <label class="field">{i18n.m.common.controller}<select bind:value={controller}><option value="">{m.allControllers}</option>
        {#each controllers as item (item.id)}<option value={item.id}>{item.name}</option>{/each}</select></label>
      <label class="field">{m.signalLink}<select value={link?.id ?? ''} onchange={(event) => linkId = event.currentTarget.value}>
        {#each links as item (item.id)}<option value={item.id}>{linkLabel(data, item, i18n.locale)}</option>{/each}</select></label>
    </div>
    {#if link}
      {@const signals = linkSignals(data, link.id)}
      <p class="record-meta">{m.signals}: {[...signals.actions, ...signals.variables].map((item) => item.name).join(', ')}</p>
      <div class="toolbar wrap">
        {#each [link.source_id, link.target_id] as id, index (id)}
          {@const node = data.components.find((item) => item.id === id)!}
          <label class="field">{index === 0 ? m.sourceDfd : m.targetDfd} · {node.name}
            <select value={node.dfd_kind ?? ''} onchange={(event) => setDfd(id, event.currentTarget.value)}>
              <option value="">{i18n.m.graph.unmapped}</option>{#each allowedDfd(node) as type (type)}<option value={type}>{i18n.m.enums.dfdKind[type]}</option>{/each}
            </select>
          </label>
        {/each}
        <label class="check-field"><input type="checkbox" checked={Boolean(link.is_trust_boundary)} onchange={(event) => toggleBoundary(link!.id, event.currentTarget.checked)} />{i18n.m.step2.boundary}</label>
      </div>
    {:else}<p class="muted">{m.needLink}</p>{/if}
    {#if omitted.length}<details><summary>{m.omitted(i18n.formatNumber(omitted.length))}</summary>
      <ul>{#each omitted as item (item.id)}<li>{linkLabel(data, item, i18n.locale)} · {i18n.m.enums.linkKind[linkKind(data, item)]}</li>{/each}</ul></details>{/if}
  </section>
  {#if link}
    <section class="panel stack">
      <div class="section-heading"><h3>{m.threats}</h3><div class="toolbar wrap">
        <button class="secondary compact" disabled={!data.stride_requirements.some((item) => item.link_id !== link?.id && !requirements.some((row) => row.id === item.id))} onclick={importExisting}>{m.reuse}</button>
        <button class="primary compact" aria-expanded={showSuggestions} onclick={() => showSuggestions = !showSuggestions}>{showSuggestions ? m.hide : m.show}</button>
      </div></div>
      {#if showSuggestions}
        <div class="toolbar wrap" aria-label={m.locus}>
          {#each loci as item (item)}
            <button class={locus === item ? 'primary compact' : 'secondary compact'} aria-pressed={locus === item}
              onclick={() => locus = item}>{i18n.m.enums.locus[item]}</button>
          {/each}
        </div>
        {#if !suggestions.some((item) => item.locus === locus)}<p class="muted">{m.needMapping}</p>{/if}
        <ul class="records">{#each suggestions.filter((item) => item.locus === locus) as template (template.stride_category)}
          <li><div class="record-content"><strong>{template.title}</strong><p>{template.threat_description}</p><p class="record-meta">{template.recommendation}</p></div>
            <button class="secondary compact" onclick={() => edit(undefined, template)}>{m.useTemplate}</button></li>
        {/each}</ul>
      {/if}
      {#if !requirements.length}<p class="muted">{m.empty}</p>{/if}
      <ul class="records">{#each requirements as row (row.id)}
        {@const imported = row.link_id !== link.id}
        <li><div class="record-content"><span class="record-code">{row.code}</span> · {i18n.m.enums.strideCategory[row.stride_category]} · {i18n.m.enums.locus[row.locus]} · {i18n.m.enums.priority[row.priority]}
          {#if imported}<span class="pill attention">{m.imported}</span>{/if}
          <p><strong>{row.title}</strong></p><p>{row.recommendation}</p>
          {#if row.component_id}<small class="muted">{componentName(data, row.component_id, i18n.locale)}</small>{/if}
        </div><div class="toolbar wrap">
          {#if imported}<button class="secondary compact" onclick={() => detach(link!.id, row.id)}>{m.detach}</button>{/if}
          <button class="secondary compact" onclick={() => edit(row)}>{i18n.m.common.edit}</button>
        </div></li>
      {/each}</ul>
    </section>
  {/if}
</div>
{#if editor}<RecordEditor {editor} close={() => editor = undefined} />{/if}
