<script lang="ts">
  import { useI18n } from '#lib/i18n/index.svelte.js';
  import { uuidv7 } from 'uuidv7';
  import { useWorkspace } from '#lib/workspace.svelte.js';
  import { componentName, eligibleController } from '#lib/domain/control-structure-checker.js';
  import { nextNumber, remove, upsert } from '#lib/domain/edits.js';
  import type { Row } from '#lib/domain/stpa-schema.js';
  import RecordEditor from '#lib/components/tables/RecordEditor.svelte';
  import { options, value, type Editor } from '#lib/components/tables/editor.js';

  const workspace = useWorkspace();
  const i18n = useI18n();
  const m = $derived(i18n.m.business);
  const data = $derived(workspace.current!.tables);
  const controllers = $derived(data.components.filter(eligibleController));
  let scope = $state('');
  let editor = $state.raw<() => Editor>();
  const requirements = $derived(data.business_requirements.filter((item) => !scope || item.controller_id === scope));

  function edit(row?: Row<'business_requirements'>) {
    const owners = data.components.filter((item) => eligibleController(item) || item.id === row?.controller_id);
    editor = () => ({
      title: row ? i18n.m.common.editRecord(row.code) : m.newEditor,
      fields: [
        { name: 'controller', label: i18n.m.common.controller, kind: 'select', options: options(owners, (item) => item.name) },
        { name: 'requirement', label: i18n.m.common.requirement, kind: 'textarea', required: true },
        { name: 'mechanism', label: i18n.m.common.mechanism, kind: 'textarea' },
        { name: 'performance', label: i18n.m.common.performance, kind: 'textarea' }
      ],
      initial: { controller: row?.controller_id ?? (scope || owners[0]?.id) ?? '', requirement: row?.requirement ?? '',
        mechanism: row?.mechanism ?? '', performance: row?.performance_req ?? '' },
      save: (fields) => workspace.edit(({ tables, project }) => {
        const controller_id = value(fields, 'controller');
        const requirement = value(fields, 'requirement');
        if (!requirement) throw new Error(m.required);
        if (row?.controller_id !== controller_id && !tables.components.some((item) => eligibleController(item) && item.id === controller_id)) {
          throw new Error(m.eligible);
        }
        if (row && row.controller_id !== controller_id && tables.resource_requirement_allocations.some((item) => item.business_requirement_id === row.id)) {
          throw new Error(m.mustRemove);
        }
        upsert(tables, 'business_requirements', { id: row?.id ?? uuidv7(), project_id: project.id,
          code: row?.code ?? `R_Bus-${nextNumber(tables.business_requirements, 'R_Bus')}`, controller_id, requirement,
          mechanism: value(fields, 'mechanism'), performance_req: value(fields, 'performance') });
      }),
      remove: row ? () => workspace.edit(({ tables }) => remove(tables, 'business_requirements', row)) : undefined
    });
  }
</script>

<div class="module-intro"><div><h2>{m.title}</h2><p>{m.intro}</p></div>
  <button class="primary" disabled={!controllers.length} onclick={() => edit()}>{m.add}</button></div>
<section class="panel stack">
  <label class="field">{i18n.m.common.controller}<select bind:value={scope}><option value="">{m.allControllers}</option>
    {#each controllers as row (row.id)}<option value={row.id}>{row.name}</option>{/each}
  </select></label>
  {#if !requirements.length}<p class="muted">{controllers.length ? m.noMatches : m.needController}</p>{/if}
  <ul class="records">{#each requirements as row (row.id)}
    <li><div class="record-content"><span class="record-code">{row.code}</span> · {componentName(data, row.controller_id, i18n.locale)}
      <p>{row.requirement}</p>{#if row.mechanism}<p class="record-meta">{i18n.m.common.mechanism}: {row.mechanism}</p>{/if}
      {#if row.performance_req}<p class="record-meta">{m.performance}: {row.performance_req}</p>{/if}
    </div><button class="secondary compact" onclick={() => edit(row)}>{i18n.m.common.edit}</button></li>
  {/each}</ul>
</section>
{#if editor}<RecordEditor {editor} close={() => editor = undefined} />{/if}
