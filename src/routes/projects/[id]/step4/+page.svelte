<script lang="ts">
  import { useI18n } from '#lib/i18n/index.svelte.js';
  import { uuidv7 } from 'uuidv7';
  import { useWorkspace } from '#lib/workspace.svelte.js';
  import { generateScenarios } from '#lib/domain/causal-scenarios.js';
  import { componentName } from '#lib/domain/control-structure-checker.js';
  import { nextNumber, remove, upsert } from '#lib/domain/edits.js';
  import { ucaText } from '#lib/domain/uca-matrix.js';
  import { priorities, scenarioCategories, type Row } from '#lib/domain/stpa-schema.js';
  import RecordEditor from '#lib/components/tables/RecordEditor.svelte';
  import { choices, options, value, type Editor } from '#lib/components/tables/editor.js';
  const workspace = useWorkspace();
  const i18n = useI18n();
  const m = $derived(i18n.m.step4);
  const data = $derived(workspace.current!.tables);
  const marks = $derived(data.ucas.filter((row) => row.is_hazardous));
  let markId = $state('');
  const current = $derived(marks.find((row) => row.id === markId) ?? marks[0]);
  const rows = $derived(data.loss_scenario_requirements.filter((row) => row.uca_id === current?.id));
  const suggestions = $derived(current ? generateScenarios(data, current, i18n.locale) : []);
  type Suggestion = (typeof suggestions)[number];
  let editor = $state.raw<() => Editor>();
  let showSuggestions = $state(false);

  function adopt(uca: Row<'ucas'>, suggestion?: Suggestion, row?: Row<'loss_scenario_requirements'>, fields?: Record<string, string>) {
    const initial = row ?? suggestion;
    return workspace.edit(({ tables, project }) => {
      const draft: Row<'loss_scenario_requirements'> = {
        id: row?.id ?? uuidv7(), project_id: project.id, controller_id: uca.controller_id, uca_id: uca.id,
        causal_component_id: fields ? fields.causal || null : initial?.causal_component_id ?? null,
        source_component_id: fields ? fields.source || null : initial?.source_component_id ?? null,
        target_component_id: fields ? fields.target || null : initial?.target_component_id ?? null,
        code: row?.code ?? `R-${nextNumber(tables.loss_scenario_requirements, 'R')}`,
        category: fields?.category as Row<'loss_scenario_requirements'>['category'] ?? initial?.category ?? scenarioCategories[0],
        priority: fields?.priority as Row<'loss_scenario_requirements'>['priority'] ?? 'high',
        cause: fields?.cause ?? initial?.cause ?? '', recommendation: fields?.recommendation ?? initial?.recommendation ?? '',
        mechanism: fields?.mechanism ?? row?.mechanism ?? '', performance_req: fields?.performance ?? row?.performance_req ?? ''
      };
      if (!draft.cause || !draft.recommendation) throw new Error(m.needText);
      if (!row && suggestion && tables.loss_scenario_requirements.some((item) => item.uca_id === uca.id &&
        item.cause === draft.cause && item.recommendation === draft.recommendation &&
        item.causal_component_id === draft.causal_component_id && item.source_component_id === draft.source_component_id &&
        item.target_component_id === draft.target_component_id)) throw new Error(m.duplicate);
      upsert(tables, 'loss_scenario_requirements', draft);
    });
  }
  function edit(uca: Row<'ucas'>, row?: Row<'loss_scenario_requirements'>, suggestion?: Suggestion) {
    const initial = row ?? suggestion;
    const componentOptions = options(data.components, (item) => item.name);
    const components = () => [{ value: '', label: i18n.m.domain.sanity.unspecified }, ...componentOptions];
    editor = () => ({
      title: row ? i18n.m.common.editRecord(row.code) : m.newEditor,
      fields: [
        { name: 'category', label: m.category, kind: 'select', options: choices(scenarioCategories, (category) => i18n.m.enums.scenarioCategory[category]) },
        { name: 'causal', label: m.component, kind: 'select', options: components() },
        { name: 'source', label: i18n.m.step2.source, kind: 'select', options: components() },
        { name: 'target', label: i18n.m.step2.target, kind: 'select', options: components() },
        { name: 'cause', label: m.cause, kind: 'textarea', required: true },
        { name: 'recommendation', label: i18n.m.common.recommendation, kind: 'textarea', required: true },
        { name: 'mechanism', label: i18n.m.common.mechanism, kind: 'textarea' },
        { name: 'priority', label: i18n.m.common.priority, kind: 'select', options: choices(priorities, (priority) => i18n.m.enums.priority[priority]) },
        { name: 'performance', label: i18n.m.common.performance, kind: 'textarea' }
      ],
      initial: { category: initial?.category ?? scenarioCategories[0], priority: row?.priority ?? 'high',
        causal: initial?.causal_component_id ?? '', source: initial?.source_component_id ?? '', target: initial?.target_component_id ?? '',
        cause: initial?.cause ?? '', recommendation: initial?.recommendation ?? '', mechanism: row?.mechanism ?? '', performance: row?.performance_req ?? '' },
      save: (fields) => adopt(uca, suggestion, row, Object.fromEntries(Object.keys(fields).map((key) => [key, value(fields, key)]))),
      remove: row ? () => workspace.edit(({ tables }) => remove(tables, 'loss_scenario_requirements', row)) : undefined
    });
  }
</script>

<div class="module-intro"><div><h2>{m.title}</h2><p>{m.intro}</p></div>
  <button class="primary" disabled={!current} onclick={() => current && edit(current)}>{m.add}</button>
</div>
{#if current}
  <section class="panel stack">
    <label class="field">{m.hazardousAction}<select value={current.id} onchange={(event) => markId = event.currentTarget.value}>
      {#each marks as row (row.id)}<option value={row.id}>{row.code} · {componentName(data, row.controller_id, i18n.locale)} · {i18n.m.enums.ucaType[row.uca_type]}</option>{/each}
    </select></label>
    <p>{ucaText(current, data, false, i18n.locale)}</p>
    <button class="secondary compact" aria-expanded={showSuggestions} onclick={() => showSuggestions = !showSuggestions}>
      {showSuggestions ? m.hide : m.show(i18n.formatNumber(suggestions.length))}
    </button>
    {#if showSuggestions}
      {#each scenarioCategories as category (category)}
        {@const matches = suggestions.filter((item) => item.category === category)}
        {#if matches.length}<h3>{i18n.m.enums.scenarioCategory[category]}</h3>
          <ul class="records">{#each matches as item}
            <li><div class="record-content"><p>{item.cause}</p><p class="record-meta">{item.recommendation}</p></div>
              <div class="toolbar wrap"><button class="secondary compact" onclick={() => current && edit(current, undefined, item)}>{m.customize}</button>
                <button class="primary compact" onclick={() => current && workspace.run(() => adopt(current!, item))}>{m.adopt}</button></div></li>
          {/each}</ul>
        {/if}
      {/each}
    {/if}
  </section>
  <section class="panel">
    <div class="section-heading"><h3>{m.saved}</h3></div>
    {#if !rows.length}<p class="muted">{m.empty}</p>{/if}
    <ul class="records">{#each rows as row (row.id)}
      <li><div class="record-content"><span class="record-code">{row.code}</span> · {i18n.m.enums.scenarioCategory[row.category]} · {i18n.m.enums.priority[row.priority]}
        <p>{row.cause}</p><p class="record-meta">{row.recommendation}</p>
        {#if row.mechanism}<p class="record-meta">{i18n.m.common.mechanism}: {row.mechanism}</p>{/if}</div>
        <button class="secondary compact" onclick={() => current && edit(current, row)}>{i18n.m.common.edit}</button></li>
    {/each}</ul>
  </section>
{:else}<p class="panel muted">{m.needUca}</p>{/if}
{#if editor}<RecordEditor {editor} close={() => editor = undefined} />{/if}
