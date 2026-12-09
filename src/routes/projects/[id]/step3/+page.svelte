<script lang="ts">
  import { useI18n } from '#lib/i18n/index.svelte.js';
  import { uuidv7 } from 'uuidv7';
  import { useWorkspace } from '#lib/workspace.svelte.js';
  import { ucaTypes, type Row } from '#lib/domain/stpa-schema.js';
  import { nextNumber, remove, upsert } from '#lib/domain/edits.js';
  import { computeMatrix, contextPhrase, contextVariables, controllerConstraintCodes, isCompleteContext, markContexts, matrixLimit, sameContext, ucaText, validContextFilters, type Context, type UcaType } from '#lib/domain/uca-matrix.js';
  import ProcessVariables from '#lib/components/tables/ProcessVariables.svelte';
  import ContextMatrix from '#lib/components/tables/ContextMatrix.svelte';
  import RecordEditor from '#lib/components/tables/RecordEditor.svelte';
  import { choices, options, selected, value, type Editor, type Field, type Values } from '#lib/components/tables/editor.js';

  const workspace = useWorkspace();
  const i18n = useI18n();
  const m = $derived(i18n.m.step3);
  const data = $derived(workspace.current!.tables);
  const controllers = $derived(data.components.filter((item) => item.kind === 'controller' && !item.is_external));
  let controller = $state('');
  let action = $state('');
  const controllerId = $derived(controllers.some((item) => item.id === controller) ? controller : controllers[0]?.id ?? '');
  const actions = $derived(data.control_actions.filter((item) => item.controller_id === controllerId));
  const actionId = $derived(actions.some((item) => item.id === action) ? action : actions[0]?.id ?? '');
  const variables = $derived(contextVariables(data, controllerId));
  let filters = $state.raw<Context>({});
  let page = $state(0);
  let matrix = $state.raw<ReturnType<typeof computeMatrix>>();
  let loading = $state(false);
  let editor = $state.raw<() => Editor>();
  const constraintCodes = $derived(controllerConstraintCodes(data));
  const marks = $derived(data.ucas.filter((row) => row.control_action_id === actionId && row.controller_id === controllerId));
  const contexts = $derived(markContexts(data));
  const outOfSync = $derived(marks.filter((row) => row.origin === 'cell' && !isCompleteContext(variables, contexts.get(row.id) ?? {})));
  $effect(() => {
    const valid = validContextFilters(variables, filters);
    if (Object.keys(valid).length !== Object.keys(filters).length) {
      filters = valid;
      page = 0;
    }
  });
  $effect(() => {
    const project = workspace.current?.project;
    const request = { controllerId, actionId, filters, page };
    let alive = true;
    if (!project || !request.actionId) {
      matrix = undefined;
      loading = false;
      return;
    }
    loading = true;
    void workspace.connection.run((api) => api.matrix(project.id, request))
      .then((result) => { if (alive) matrix = result; })
      .catch((error) => { if (alive) workspace.report(error); })
      .finally(() => { if (alive) loading = false; });
    return () => { alive = false; };
  });

  function editMark(origin: Row<'ucas'>['origin'], type?: UcaType, cell?: Context, existing?: Row<'ucas'>) {
    if (!actionId) return;
    const currentController = controllerId;
    const currentAction = actionId;
    const position = cell ?? (existing ? contexts.get(existing.id) ?? {} : {});
    const rescope = origin === 'cell' && Boolean(existing) && !isCompleteContext(variables, position);
    const scopeVariables = variables;
    editor = () => {
      const variableFields: Field[] = scopeVariables.map((variable) => ({
        name: variable.id, label: variable.name, kind: 'select',
        options: [{ value: '', label: rescope ? m.chooseValue : i18n.m.common.any }, ...options(variable.values, (item) => item.value)]
      }));
      const fields: Field[] = [
        ...(origin === 'rule' ? [
          { name: 'type', label: m.ucaType, kind: 'select' as const, options: choices(ucaTypes, (type) => i18n.m.enums.ucaType[type]) },
          ...variableFields
        ] : [{
          name: 'hazardous', label: m.markCellAs, kind: 'select' as const,
          options: [{ value: '1', label: m.hazardous }, { value: '0', label: m.notHazardous }]
        }, ...(rescope ? variableFields : [])]),
        { name: 'hazards', label: m.hazards, kind: 'multi',
          options: options(data.hazards, (item) => `${item.code} — ${item.description}`) },
        { name: 'description', label: m.notes, kind: 'textarea' },
        { name: 'override', label: m.override, kind: 'textarea' }
      ];
      const initial: Values = {
        ...(rescope ? validContextFilters(scopeVariables, position) : position),
        type: existing?.uca_type ?? type ?? ucaTypes[0], hazardous: String(existing?.is_hazardous ?? 1),
        hazards: data.uca_hazards.filter((row) => row.uca_id === existing?.id).map((row) => row.hazard_id),
        description: existing?.description ?? '', override: existing?.safety_constraint_override ?? ''
      };
      return {
        title: rescope ? m.rescope(existing!.code) : existing ? i18n.m.common.editRecord(existing.code) : origin === 'rule' ? m.addEditor : m.markEditor,
        message: rescope ? m.rescopeHint :
          origin === 'cell' ? `${i18n.m.enums.ucaType[type ?? existing!.uca_type]} · ${contextPhrase(Object.entries(position).map(([variable_id, value_id]) =>
          ({ uca_id: '', variable_id, value_id })), data, i18n.locale)}` : m.anyHint,
        fields, initial,
        save: (fields) => workspace.edit(({ tables, project }) => {
          if (existing && !tables.ucas.some((row) => row.id === existing.id)) throw new Error(m.markMissing);
          const is_hazardous = origin === 'rule' || value(fields, 'hazardous') === '1' ? 1 : 0;
          const uca_type = (origin === 'rule' ? value(fields, 'type') : type ?? existing?.uca_type) as UcaType;
          const hazards = is_hazardous ? selected(fields, 'hazards') : [];
          if (is_hazardous && !hazards.length) throw new Error(m.linkHazard);
          if (existing?.is_hazardous && !is_hazardous && tables.loss_scenario_requirements.some((row) => row.uca_id === existing.id)) {
            throw new Error(m.removeScenarios);
          }
          let context = position;
          if (origin === 'rule' || rescope) {
            const selectedContext = Object.fromEntries(variableFields.map(({ name }) => [name, value(fields, name)]));
            context = origin === 'rule' ? { ...position, ...selectedContext } : selectedContext;
          }
          if (origin === 'cell') {
            if (!isCompleteContext(contextVariables(tables, currentController), context)) {
              throw new Error(m.needCompleteContext);
            }
            if (!existing || rescope) {
              const currentContexts = markContexts(tables);
              if (tables.ucas.some((row) => row.id !== existing?.id && row.origin === 'cell' &&
                  row.controller_id === currentController && row.control_action_id === currentAction && row.uca_type === uca_type &&
                  sameContext(currentContexts.get(row.id) ?? {}, context))) {
                throw new Error(m.duplicateCell);
              }
            }
          }
          const prefix = !is_hazardous ? 'NH' : origin === 'rule' ? 'UCA_R' : 'UCA_C';
          const number = nextNumber(tables.ucas, prefix);
          const id = existing?.id ?? uuidv7();
          upsert(tables, 'ucas', {
            id, project_id: project.id, controller_id: currentController, control_action_id: currentAction, origin,
            is_hazardous, uca_type, sort_order: existing?.sort_order ?? tables.ucas.reduce((max, row) => Math.max(max, row.sort_order), 0) + 1,
            code: existing?.code.startsWith(`${prefix}-`) ? existing.code : `${prefix}-${number}`,
            description: value(fields, 'description'), safety_constraint_override: is_hazardous ? value(fields, 'override') || null : null
          });
          tables.uca_context_conditions = tables.uca_context_conditions.filter((row) => row.uca_id !== id);
          tables.uca_context_conditions.push(...Object.entries(context).filter(([, value_id]) => value_id).map(([variable_id, value_id]) =>
            ({ uca_id: id, variable_id, value_id })));
          tables.uca_hazards = tables.uca_hazards.filter((row) => row.uca_id !== id);
          tables.uca_hazards.push(...hazards.map((hazard_id) => ({ uca_id: id, hazard_id })));
        }),
        remove: existing ? () => workspace.edit(({ tables }) => remove(tables, 'ucas', existing)) : undefined
      };
    };
  }

  function selectCell(type: UcaType, context: Context) {
    const existing = marks.find((row) => row.origin === 'cell' && row.uca_type === type &&
      sameContext(contexts.get(row.id) ?? {}, context));
    editMark('cell', type, context, existing);
  }
</script>

<div class="module-intro"><div><h2>{m.title}</h2><p>{m.intro}</p></div>
  <button class="primary" disabled={!actionId || !data.hazards.length} onclick={() => editMark('rule')}>{m.addRule}</button></div>
<section class="panel stack">
  <div class="toolbar wrap">
    <label class="field">{i18n.m.common.controller}<select value={controllerId} onchange={(event) => { controller = event.currentTarget.value; action = ''; filters = {}; page = 0; }}>
      {#each controllers as item (item.id)}<option value={item.id}>{item.name}</option>{/each}</select></label>
    <label class="field">{m.controlAction}<select value={actionId} onchange={(event) => { action = event.currentTarget.value; page = 0; }}>
      {#each actions as item (item.id)}<option value={item.id}>{item.name}</option>{/each}</select></label>
  </div>
  <details><summary>{m.manageVariables}</summary><div class="filter-list"><ProcessVariables /></div></details>
  {#if !actionId}
    <p class="muted">{m.noAction}</p>
  {:else}
    {#if !data.hazards.length}<p class="callout">{m.needHazard}</p>{/if}
    {#if outOfSync.length}
      <div class="callout">
        <p role="status">{m.scopeChanged}</p>
        <div class="toolbar wrap">
          {#each outOfSync as row (row.id)}
            <button class="secondary compact" onclick={() => editMark('cell', row.uca_type, undefined, row)}>{m.rescope(row.code)}</button>
          {/each}
        </div>
      </div>
    {/if}
    {#if variables.length}
      <details><summary>{m.filter}</summary>
        <div class="toolbar wrap filter-list">{#each variables as variable (variable.id)}
          <label class="field">{variable.name}<select value={filters[variable.id] ?? ''} onchange={(event) => {
            filters = validContextFilters(variables, { ...filters, [variable.id]: event.currentTarget.value }); page = 0;
          }}><option value="">{i18n.m.common.any}</option>{#each variable.values as item (item.id)}<option value={item.id}>{item.value}</option>{/each}</select></label>
        {/each}</div>
      </details>
    {/if}
    {#if loading}<p role="status">{m.loading}</p>
    {:else if matrix}
      {#if matrix.guarded}<p class="callout">{m.guarded(i18n.formatNumber(BigInt(matrix.total)), i18n.formatNumber(matrixLimit))}</p>{/if}
      {#if matrix.rows.length}<ContextMatrix {matrix} select={selectCell} />{:else}<p class="muted">{m.noMatches}</p>{/if}
      {#if matrix.guarded}
        <div class="toolbar"><button class="secondary compact" disabled={!matrix.page} onclick={() => page = matrix!.page - 1}>{i18n.m.common.previous}</button>
          <span>{m.page(i18n.formatNumber(matrix.page + 1))}</span><button class="secondary compact" disabled={!matrix.hasNext} onclick={() => page = matrix!.page + 1}>{i18n.m.common.next}</button>
        </div>
      {/if}
    {/if}
  {/if}
</section>
{#if actionId}
  <section class="panel">
    <div class="section-heading"><h3>{m.marks}</h3></div>
    {#if !marks.length}<p class="muted">{m.noMarks}</p>{/if}
    <ul class="records">{#each marks as row (row.id)}
      <li><div class="record-content"><span class="record-code">{row.code}</span> · {row.is_hazardous ? m.hazardous : m.notHazardous}
        <p>{ucaText(row, data, false, i18n.locale)}</p>{#if row.description}<p class="record-meta">{row.description}</p>{/if}
        {#if row.is_hazardous}<p class="record-meta"><strong>{constraintCodes.get(row.id)}</strong> · {ucaText(row, data, true, i18n.locale)}</p>{/if}
      </div><button class="secondary compact" onclick={() => editMark(row.origin, row.uca_type, undefined, row)}>{i18n.m.common.edit}</button></li>
    {/each}</ul>
  </section>
{/if}
{#if editor}<RecordEditor {editor} close={() => editor = undefined} />{/if}

<style>
  .filter-list { padding-top: .65rem; }
</style>
