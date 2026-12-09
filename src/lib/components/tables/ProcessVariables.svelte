<script lang="ts">
  import { useI18n } from '#lib/i18n/index.svelte.js';
  import { uuidv7 } from 'uuidv7';
  import { componentName } from '#lib/domain/control-structure-checker.js';
  import { remove, upsert } from '#lib/domain/edits.js';
  import type { Row } from '#lib/domain/stpa-schema.js';
  import { useWorkspace } from '#lib/workspace.svelte.js';
  import RecordEditor from './RecordEditor.svelte';
  import { options, value, type Editor } from './editor';

  const workspace = useWorkspace();
  const i18n = useI18n();
  const m = $derived(i18n.m.variables);
  const data = $derived(workspace.current!.tables);
  let editor = $state.raw<() => Editor>();
  let variableId = $state('');
  const variable = $derived(data.process_variables.find((row) => row.id === variableId));

  function editVariable(row?: Row<'process_variables'>) {
    editor = () => ({
      title: row ? m.editVariable : m.newVariable,
      message: row && data.uca_context_conditions.some((item) => item.variable_id === row.id)
        ? m.deleteVariable : undefined,
      fields: [
        ...(!row ? [{ name: 'component', label: m.component, kind: 'select' as const, options: options(data.components, (item) => item.name) }] : []),
        { name: 'name', label: m.name, required: true }
      ],
      initial: row ? { name: row.name } : undefined,
      save: (fields) => workspace.edit(({ tables, project }) => {
        const id = row?.id ?? uuidv7();
        upsert(tables, 'process_variables', { id, project_id: project.id,
          component_id: row?.component_id ?? value(fields, 'component'), name: value(fields, 'name') });
        variableId = id;
      }),
      remove: row ? () => workspace.edit(({ tables }) => remove(tables, 'process_variables', row)) : undefined
    });
  }
  function editValue(owner: Row<'process_variables'>, row?: Row<'variable_values'>) {
    editor = () => ({
      title: row ? m.editValue : m.newValue,
      message: row && data.uca_context_conditions.some((item) => item.value_id === row.id)
        ? m.deleteValue : undefined,
      fields: [{ name: 'description', label: m.value, required: true }],
      initial: row ? { description: row.value } : undefined,
      save: (fields) => workspace.edit(({ tables }) => {
        const text = value(fields, 'description');
        const values = tables.variable_values.filter((item) => item.variable_id === owner.id);
        if (values.some((item) => item.id !== row?.id && item.value === text)) throw new Error(m.duplicate);
        upsert(tables, 'variable_values', { id: row?.id ?? uuidv7(), variable_id: owner.id, value: text,
          sort_order: row?.sort_order ?? Math.max(0, ...values.map((item) => item.sort_order)) + 1 });
      }),
      remove: row ? () => workspace.edit(({ tables }) => remove(tables, 'variable_values', row)) : undefined
    });
  }
</script>

<div class="section-heading"><h3>{m.title}</h3><button class="secondary compact" disabled={!data.components.length} onclick={() => editVariable()}>{m.addVariable}</button></div>
<div class="columns">
  <ul class="records">{#each data.process_variables as row (row.id)}
    <li><div class="record-content"><button class="text-button compact" aria-pressed={row.id === variableId} onclick={() => variableId = row.id}>{row.name}</button><p class="record-meta">{componentName(data, row.component_id, i18n.locale)}</p></div>
      <button class="secondary compact" onclick={() => editVariable(row)}>{i18n.m.common.edit}</button></li>
  {/each}</ul>
  {#if variable}
    <div class="panel"><div class="section-heading"><h3>{m.valuesFor(variable.name)}</h3><button class="secondary compact" onclick={() => editValue(variable!)}>{m.addValue}</button></div>
      <ul class="records">{#each data.variable_values.filter((item) => item.variable_id === variable?.id) as row (row.id)}
        <li><span>{row.value}</span><button class="secondary compact" onclick={() => editValue(variable!, row)}>{i18n.m.common.edit}</button></li>
      {/each}</ul>
    </div>
  {:else}<p class="muted">{m.empty}</p>{/if}
</div>
{#if editor}<RecordEditor {editor} close={() => editor = undefined} />{/if}
