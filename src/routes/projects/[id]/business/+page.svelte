<script lang="ts">
  import { uuidv7 } from 'uuidv7';
  import { useWorkspace } from '#lib/workspace.svelte.js';
  import { componentName, eligibleController } from '#lib/domain/control-structure-checker.js';
  import { nextNumber, remove, upsert } from '#lib/domain/edits.js';
  import type { Row } from '#lib/domain/stpa-schema.js';
  import RecordEditor from '#lib/components/tables/RecordEditor.svelte';
  import { options, value, type Editor } from '#lib/components/tables/editor.js';

  const workspace = useWorkspace();
  const data = $derived(workspace.current!.tables);
  const controllers = $derived(data.components.filter(eligibleController));
  let scope = $state('');
  let editor = $state.raw<Editor>();
  const requirements = $derived(data.business_requirements.filter((item) => !scope || item.controller_id === scope));

  function edit(row?: Row<'business_requirements'>) {
    const owners = data.components.filter((item) => eligibleController(item) || item.id === row?.controller_id);
    editor = {
      title: row ? `Edit ${row.code}` : 'Add business requirement',
      fields: [
        { name: 'controller', label: 'Controller', kind: 'select', options: options(owners, (item) => item.name) },
        { name: 'requirement', label: 'Requirement', kind: 'textarea', required: true },
        { name: 'mechanism', label: 'Mechanism', kind: 'textarea' },
        { name: 'performance', label: 'Performance requirement', kind: 'textarea' }
      ],
      initial: { controller: row?.controller_id ?? (scope || owners[0]?.id) ?? '', requirement: row?.requirement ?? '',
        mechanism: row?.mechanism ?? '', performance: row?.performance_req ?? '' },
      save: (fields) => workspace.edit(({ tables, project }) => {
        const controller_id = value(fields, 'controller');
        const requirement = value(fields, 'requirement');
        if (!requirement) throw new Error('Enter a business requirement.');
        if (row?.controller_id !== controller_id && !tables.components.some((item) => eligibleController(item) && item.id === controller_id)) {
          throw new Error('Choose an internal, non-human controller.');
        }
        if (row && row.controller_id !== controller_id && tables.resource_requirement_allocations.some((item) => item.business_requirement_id === row.id)) {
          throw new Error('Remove resource allocations for this requirement before moving it.');
        }
        upsert(tables, 'business_requirements', { id: row?.id ?? uuidv7(), project_id: project.id,
          code: row?.code ?? `R_Bus-${nextNumber(tables.business_requirements, 'R_Bus')}`, controller_id, requirement,
          mechanism: value(fields, 'mechanism'), performance_req: value(fields, 'performance') });
      }),
      remove: row ? () => workspace.edit(({ tables }) => remove(tables, 'business_requirements', row)) : undefined
    };
  }
</script>

<div class="module-intro"><div><h2>Business Requirements</h2><p>Record business requirements and their performance implications by controller.</p></div>
  <button class="primary" disabled={!controllers.length} onclick={() => edit()}>Add Business Requirement</button></div>
<section class="panel stack">
  <label class="field">Controller<select bind:value={scope}><option value="">All controllers</option>
    {#each controllers as row (row.id)}<option value={row.id}>{row.name}</option>{/each}
  </select></label>
  {#if !requirements.length}<p class="muted">{controllers.length ? 'No business requirements for this selection.' : 'Add an internal, non-human controller in Step 2.'}</p>{/if}
  <ul class="records">{#each requirements as row (row.id)}
    <li><div class="record-content"><span class="record-code">{row.code}</span> · {componentName(data, row.controller_id)}
      <p>{row.requirement}</p>{#if row.mechanism}<p class="record-meta">Mechanism: {row.mechanism}</p>{/if}
      {#if row.performance_req}<p class="record-meta">Performance: {row.performance_req}</p>{/if}
    </div><button class="secondary compact" onclick={() => edit(row)}>Edit</button></li>
  {/each}</ul>
</section>
{#if editor}<RecordEditor {editor} close={() => editor = undefined} />{/if}
