<script lang="ts">
  import { uuidv7 } from 'uuidv7';
  import { useWorkspace } from '#lib/workspace.svelte.js';
  import { ucaTypes, type Row } from '#lib/domain/stpa-schema.js';
  import { nextNumber, remove, upsert } from '#lib/domain/edits.js';
  import { computeMatrix, contextPhrase, contextVariables, controllerConstraintCodes, isCompleteContext, markContexts, readable, sameContext, ucaText, validContextFilters, type Context, type UcaType } from '#lib/domain/uca-matrix.js';
  import ProcessVariables from '#lib/components/tables/ProcessVariables.svelte';
  import ContextMatrix from '#lib/components/tables/ContextMatrix.svelte';
  import RecordEditor from '#lib/components/tables/RecordEditor.svelte';
  import { choices, options, selected, value, type Editor, type Field, type Values } from '#lib/components/tables/editor.js';

  const workspace = useWorkspace();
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
  let editor = $state.raw<Editor>();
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
    const variableFields: Field[] = variables.map((variable) => ({
      name: variable.id, label: variable.name, kind: 'select',
      options: [{ value: '', label: rescope ? 'Choose a value' : 'Any' }, ...options(variable.values, (item) => item.value)]
    }));
    const fields: Field[] = [
      ...(origin === 'rule' ? [
        { name: 'type', label: 'UCA type', kind: 'select' as const, options: choices(ucaTypes) },
        ...variableFields
      ] : [{
        name: 'hazardous', label: 'Mark cell as', kind: 'select' as const,
        options: [{ value: '1', label: 'Hazardous' }, { value: '0', label: 'Not hazardous' }]
      }, ...(rescope ? variableFields : [])]),
      { name: 'hazards', label: 'Linked hazards (required for a hazardous mark)', kind: 'multi',
        options: options(data.hazards, (item) => `${item.code} — ${item.description}`) },
      { name: 'description', label: 'Analysis notes', kind: 'textarea' },
      { name: 'override', label: 'Controller safety constraint override (optional)', kind: 'textarea' }
    ];
    const initial: Values = {
      ...(rescope ? validContextFilters(variables, position) : position),
      type: existing?.uca_type ?? type ?? ucaTypes[0], hazardous: String(existing?.is_hazardous ?? 1),
      hazards: data.uca_hazards.filter((row) => row.uca_id === existing?.id).map((row) => row.hazard_id),
      description: existing?.description ?? '', override: existing?.safety_constraint_override ?? ''
    };
    editor = {
      title: rescope ? `Re-scope ${existing!.code}` : existing ? `Edit ${existing.code}` : origin === 'rule' ? 'Add unsafe action rule' : 'Mark context cell',
      message: rescope ? 'Choose one value for every variable to place this mark back in the matrix.' :
        origin === 'cell' ? `${readable(type ?? existing!.uca_type)} · ${contextPhrase(Object.entries(position).map(([variable_id, value_id]) =>
        ({ uca_id: '', variable_id, value_id })), data)}` : 'Choose Any for a variable to match all its values.',
      fields, initial,
      save: (fields) => workspace.edit(({ tables, project }) => {
        if (existing && !tables.ucas.some((row) => row.id === existing.id)) throw new Error('This mark no longer exists.');
        const is_hazardous = origin === 'rule' || value(fields, 'hazardous') === '1' ? 1 : 0;
        const uca_type = (origin === 'rule' ? value(fields, 'type') : type ?? existing?.uca_type) as UcaType;
        const hazards = is_hazardous ? selected(fields, 'hazards') : [];
        if (is_hazardous && !hazards.length) throw new Error('Link at least one hazard to a hazardous mark.');
        if (existing?.is_hazardous && !is_hazardous && tables.loss_scenario_requirements.some((row) => row.uca_id === existing.id)) {
          throw new Error('Remove its loss scenarios before changing this mark to not hazardous.');
        }
        let context = position;
        if (origin === 'rule' || rescope) {
          const selectedContext = Object.fromEntries(variableFields.map(({ name }) => [name, value(fields, name)]));
          context = origin === 'rule' ? { ...position, ...selectedContext } : selectedContext;
        }
        if (origin === 'cell') {
          if (!isCompleteContext(contextVariables(tables, currentController), context)) {
            throw new Error('Choose a current value for every context variable.');
          }
          if (!existing || rescope) {
            const currentContexts = markContexts(tables);
            if (tables.ucas.some((row) => row.id !== existing?.id && row.origin === 'cell' &&
                row.controller_id === currentController && row.control_action_id === currentAction && row.uca_type === uca_type &&
                sameContext(currentContexts.get(row.id) ?? {}, context))) {
              throw new Error('This context cell already has a mark.');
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
  }

  function selectCell(type: UcaType, context: Context) {
    const existing = marks.find((row) => row.origin === 'cell' && row.uca_type === type &&
      sameContext(contexts.get(row.id) ?? {}, context));
    editMark('cell', type, context, existing);
  }
</script>

<div class="module-intro"><div><h2>Unsafe Control Actions</h2><p>Classify unsafe actions across contexts and derive controller safety constraints.</p></div>
  <button class="primary" disabled={!actionId || !data.hazards.length} onclick={() => editMark('rule')}>Add Rule</button></div>
<section class="panel stack">
  <div class="toolbar wrap">
    <label class="field">Controller<select value={controllerId} onchange={(event) => { controller = event.currentTarget.value; action = ''; filters = {}; page = 0; }}>
      {#each controllers as item (item.id)}<option value={item.id}>{item.name}</option>{/each}</select></label>
    <label class="field">Control action<select value={actionId} onchange={(event) => { action = event.currentTarget.value; page = 0; }}>
      {#each actions as item (item.id)}<option value={item.id}>{item.name}</option>{/each}</select></label>
  </div>
  <details><summary>Manage variables and values</summary><div class="filter-list"><ProcessVariables /></div></details>
  {#if !actionId}
    <p class="muted">Add an internal controller and a control action in Step 2 to generate the context matrix.</p>
  {:else}
    {#if !data.hazards.length}<p class="callout">Add a hazard in Step 1 before making a hazardous mark.</p>{/if}
    {#if outOfSync.length}
      <div class="callout">
        <p role="status">The context variables changed. These cell marks are not shown in the matrix until you choose their new context.</p>
        <div class="toolbar wrap">
          {#each outOfSync as row (row.id)}
            <button class="secondary compact" onclick={() => editMark('cell', row.uca_type, undefined, row)}>Re-scope {row.code}</button>
          {/each}
        </div>
      </div>
    {/if}
    {#if variables.length}
      <details><summary>Filter context variables</summary>
        <div class="toolbar wrap filter-list">{#each variables as variable (variable.id)}
          <label class="field">{variable.name}<select value={filters[variable.id] ?? ''} onchange={(event) => {
            filters = validContextFilters(variables, { ...filters, [variable.id]: event.currentTarget.value }); page = 0;
          }}><option value="">Any</option>{#each variable.values as item (item.id)}<option value={item.id}>{item.value}</option>{/each}</select></label>
        {/each}</div>
      </details>
    {/if}
    {#if loading}<p role="status">Computing contexts…</p>
    {:else if matrix}
      {#if matrix.guarded}<p class="callout">There are {matrix.total} contexts. Results above 2,000 are paginated; use the filters to narrow the matrix.</p>{/if}
      {#if matrix.rows.length}<ContextMatrix {matrix} select={selectCell} />{:else}<p class="muted">No contexts match these filters.</p>{/if}
      {#if matrix.guarded}
        <div class="toolbar"><button class="secondary compact" disabled={!matrix.page} onclick={() => page = matrix!.page - 1}>Previous</button>
          <span>Page {matrix.page + 1}</span><button class="secondary compact" disabled={!matrix.hasNext} onclick={() => page = matrix!.page + 1}>Next</button>
        </div>
      {/if}
    {/if}
  {/if}
</section>
{#if actionId}
  <section class="panel">
    <div class="section-heading"><h3>Marks and controller safety constraints</h3></div>
    {#if !marks.length}<p class="muted">No rules or cells marked for this action.</p>{/if}
    <ul class="records">{#each marks as row (row.id)}
      <li><div class="record-content"><span class="record-code">{row.code}</span> · {row.is_hazardous ? 'Hazardous' : 'Not hazardous'}
        <p>{ucaText(row, data)}</p>{#if row.description}<p class="record-meta">{row.description}</p>{/if}
        {#if row.is_hazardous}<p class="record-meta"><strong>{constraintCodes.get(row.id)}</strong> · {ucaText(row, data, true)}</p>{/if}
      </div><button class="secondary compact" onclick={() => editMark(row.origin, row.uca_type, undefined, row)}>Edit</button></li>
    {/each}</ul>
  </section>
{/if}
{#if editor}<RecordEditor {editor} close={() => editor = undefined} />{/if}

<style>
  .filter-list { padding-top: .65rem; }
</style>
