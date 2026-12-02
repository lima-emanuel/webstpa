<script lang="ts">
  import { uuidv7 } from 'uuidv7';
  import { type Connection, type XYPosition } from '@xyflow/svelte';
  import ControlGraph from '#lib/components/diagrams/ControlGraph.svelte';
  import { allowedLink, checkStructure, childName, componentName, linkKind, linkLabel, linkSignals, subcomponents, systemComponent, topKinds } from '#lib/domain/control-structure-checker.js';
  import { nextNumber, remove, upsert } from '#lib/domain/edits.js';
  import { readable } from '#lib/domain/uca-matrix.js';
  import type { Row } from '#lib/domain/stpa-schema.js';
  import { useWorkspace } from '#lib/workspace.svelte.js';
  import ProcessVariables from '#lib/components/tables/ProcessVariables.svelte';
  import RecordEditor from '#lib/components/tables/RecordEditor.svelte';
  import { choices, options, selected, value, type Editor } from '#lib/components/tables/editor.js';

  const workspace = useWorkspace();
  const data = $derived(workspace.current!.tables);
  const components = $derived(data.components.filter(systemComponent));
  const controllers = $derived(data.components.filter((row) => row.kind === 'controller'));
  const checks = $derived(checkStructure(data));
  let editor = $state.raw<Editor>();
  let domain = $state<'components' | 'links' | 'actions' | 'variables' | 'responsibilities'>('components');
  const tabs = [['components', 'Components'], ['links', 'Links'], ['actions', 'Control Actions'], ['variables', 'Variables & Values'], ['responsibilities', 'Responsibilities']] as const;

  function editComponent(row?: Row<'components'>) {
    editor = {
      title: row ? `Edit ${row.name}` : 'Add component',
      fields: [
        { name: 'name', label: 'Component name', required: true },
        ...(!row ? [{ name: 'kind', label: 'Component kind', kind: 'select' as const, options: choices(topKinds) }] : []),
        { name: 'description', label: 'Description', kind: 'textarea' },
        { name: 'is_human', label: 'Human component', kind: 'checkbox' },
        { name: 'is_external', label: 'External component', kind: 'checkbox' },
        { name: 'parent', label: 'Parent controller (external systems only)', kind: 'select',
          options: [{ value: '', label: 'None' }, ...options(controllers, (item) => item.name)] }
      ],
      initial: row ? { name: row.name, description: row.description, is_human: Boolean(row.is_human),
        is_external: Boolean(row.is_external), parent: row.parent_id ?? '' } : undefined,
      save: (fields) => workspace.edit(({ tables, project }) => {
        const kind = row?.kind ?? value(fields, 'kind') as Row<'components'>['kind'];
        const name = value(fields, 'name');
        const is_human = fields.is_human ? 1 : 0;
        const is_external = fields.is_external || kind === 'external_system' ? 1 : 0;
        const parent_id = value(fields, 'parent') || null;
        if (parent_id && kind !== 'external_system') throw new Error('Only external systems can be assigned a parent here.');
        const position = tables.components.filter(systemComponent).length;
        const component: Row<'components'> = {
          id: row?.id ?? uuidv7(), project_id: project.id, parent_id,
          name, kind, is_human, is_external, description: value(fields, 'description'),
          dfd_kind: is_human ? null : row?.dfd_kind ?? null,
          ui_json: row?.ui_json ?? JSON.stringify({ x: (position % 3) * 260, y: Math.floor(position / 3) * 150 })
        };
        upsert(tables, 'components', component);
        for (const child of tables.components.filter((item) => item.parent_id === component.id && !systemComponent(item))) {
          upsert(tables, 'components', { ...child, name: childName(name, child.kind), is_human, is_external });
        }
        if (!row && (kind === 'controller' || kind === 'controlled_process')) {
          for (const childKind of subcomponents[kind]) {
            const childId = uuidv7();
            tables.components.push({ id: childId, project_id: project.id, parent_id: component.id,
              name: childName(name, childKind), kind: childKind, is_human, is_external, dfd_kind: null, description: '', ui_json: '{}' });
            if (kind === 'controlled_process') tables.process_variables.push({
              id: uuidv7(), project_id: project.id, component_id: childId, name: readable(childKind)
            });
          }
        }
      }),
      remove: row ? () => workspace.edit(({ tables }) => remove(tables, 'components', row)) : undefined
    };
  }
  function editLink(row?: Row<'component_links'>, connection?: Connection) {
    if (connection) {
      const existing = data.component_links.find((item) => item.source_id === connection.source && item.target_id === connection.target);
      if (existing) return editLink(existing);
    }
    const signals = row ? linkSignals(data, row.id) : undefined;
    const endpoints = options(components, (item) => item.name);
    editor = {
      title: row ? 'Edit link' : 'Add link',
      fields: [
        ...(!row ? [
          { name: 'source', label: 'Source component', kind: 'select' as const, options: endpoints },
          { name: 'target', label: 'Target component', kind: 'select' as const, options: endpoints }
        ] : []),
        { name: 'label', label: 'Link label' },
        { name: 'actions', label: 'Control actions', kind: 'multi', options: options(data.control_actions, (item) => `${item.name} · ${componentName(data, item.controller_id)}`) },
        { name: 'variables', label: 'Process variables', kind: 'multi', options: options(data.process_variables, (item) => `${item.name} · ${componentName(data, item.component_id)}`) },
        { name: 'boundary', label: 'Crosses a trust boundary', kind: 'checkbox' }
      ],
      initial: { source: connection?.source ?? row?.source_id ?? endpoints[0]?.value ?? '',
        target: connection?.target ?? row?.target_id ?? endpoints[1]?.value ?? '', label: row?.label ?? '',
        actions: signals?.actions.map((item) => item.id) ?? [], variables: signals?.variables.map((item) => item.id) ?? [],
        boundary: Boolean(row?.is_trust_boundary) },
      save: (fields) => workspace.edit(({ tables, project }) => {
        const source_id = row?.source_id ?? value(fields, 'source');
        const target_id = row?.target_id ?? value(fields, 'target');
        const source = tables.components.find((item) => item.id === source_id);
        const target = tables.components.find((item) => item.id === target_id);
        if (!row && (!source || !target || !allowedLink(source, target))) throw new Error('This directed connection is not allowed for these component types.');
        if (!row && tables.component_links.some((item) => item.source_id === source_id && item.target_id === target_id)) {
          throw new Error('These components already have a link in this direction.');
        }
        const id = row?.id ?? uuidv7();
        const actions = selected(fields, 'actions');
        const allowed = new Set(tables.control_actions.filter((item) => item.controller_id === source_id).map((item) => item.id));
        if (actions.some((action) => !allowed.has(action) && !signals?.actions.some((item) => item.id === action))) {
          throw new Error('New control actions on this link must belong to its source controller.');
        }
        upsert(tables, 'component_links', { id, project_id: project.id, source_id, target_id, dfd_kind: 'data_flow',
          label: value(fields, 'label'), ui_json: row?.ui_json ?? JSON.stringify({
            sourceHandle: connection?.sourceHandle ?? 'out', targetHandle: connection?.targetHandle ?? 'in'
          }), is_trust_boundary: fields.boundary ? 1 : 0 });
        tables.link_control_actions = tables.link_control_actions.filter((item) => item.link_id !== id);
        tables.link_variables = tables.link_variables.filter((item) => item.link_id !== id);
        tables.link_control_actions.push(...actions.map((control_action_id) => ({ link_id: id, control_action_id })));
        tables.link_variables.push(...selected(fields, 'variables').map((variable_id) => ({ link_id: id, variable_id })));
      }),
      remove: row ? () => workspace.edit(({ tables }) => remove(tables, 'component_links', row)) : undefined
    };
  }
  function moveNodes(nodes: { id: string; position: XYPosition; width?: number; height?: number }[]) {
    workspace.run(() => workspace.edit(({ tables }) => {
      for (const node of nodes) {
        const row = tables.components.find((item) => item.id === node.id);
        if (row) row.ui_json = JSON.stringify({
          ...node.position,
          width: node.width && node.width > 0 ? node.width : undefined,
          height: node.height && node.height > 0 ? node.height : undefined
        });
      }
    }));
  }
  function editAction(row?: Row<'control_actions'>) {
    editor = {
      title: row ? 'Edit control action' : 'Add control action',
      fields: [
        ...(!row ? [{ name: 'controller', label: 'Controller', kind: 'select' as const, options: options(controllers, (item) => item.name) }] : []),
        { name: 'name', label: 'Action name', required: true },
        { name: 'description', label: 'Description', kind: 'textarea' }
      ],
      initial: row ? { name: row.name, description: row.description } : undefined,
      save: (fields) => workspace.edit(({ tables, project }) => upsert(tables, 'control_actions', {
        id: row?.id ?? uuidv7(), project_id: project.id, controller_id: row?.controller_id ?? value(fields, 'controller'),
        name: value(fields, 'name'), description: value(fields, 'description')
      })),
      remove: row ? () => workspace.edit(({ tables }) => remove(tables, 'control_actions', row)) : undefined
    };
  }
  function editResponsibility(row?: Row<'responsibilities'>) {
    editor = {
      title: row ? `Edit ${row.code}` : 'Add responsibility',
      fields: [
        { name: 'controller', label: 'Controller', kind: 'select', options: options(controllers, (item) => item.name) },
        { name: 'description', label: 'Responsibility', kind: 'textarea', required: true },
        { name: 'constraints', label: 'System-level safety constraints', kind: 'multi',
          options: options(data.safety_constraints, (item) => `${item.code} — ${item.description}`) }
      ],
      initial: row ? { controller: row.controller_id, description: row.description,
        constraints: data.responsibility_constraints.filter((item) => item.responsibility_id === row.id).map((item) => item.constraint_id) } : undefined,
      save: (fields) => workspace.edit(({ tables, project }) => {
        const description = value(fields, 'description');
        if (!description) throw new Error('Enter a responsibility.');
        const id = row?.id ?? uuidv7();
        const number = row?.sort_order ?? nextNumber(tables.responsibilities, 'R');
        upsert(tables, 'responsibilities', { id, project_id: project.id, controller_id: value(fields, 'controller'),
          sort_order: number, code: row?.code ?? `R-${number}`, description });
        tables.responsibility_constraints = tables.responsibility_constraints.filter((item) => item.responsibility_id !== id);
        tables.responsibility_constraints.push(...selected(fields, 'constraints').map((constraint_id) => ({ responsibility_id: id, constraint_id })));
      }),
      remove: row ? () => workspace.edit(({ tables }) => remove(tables, 'responsibilities', row)) : undefined
    };
  }
</script>

<div class="module-intro"><div><h2>Control Structure</h2><p>Model components, directed links, control actions, and feedback.</p></div>
  <div class="toolbar"><button class="secondary" disabled={components.length < 2} onclick={() => editLink()}>Add Link</button>
    <button class="primary" onclick={() => editComponent()}>Add Component</button></div>
</div>
<div class="stack">
  <ControlGraph {data} onMove={moveNodes} onConnect={(connection) => editLink(undefined, connection)}
    onNode={(id) => editComponent(data.components.find((row) => row.id === id))}
    onLink={(id) => editLink(data.component_links.find((row) => row.id === id))} />
  <details class="panel"><summary><strong>Sanity checker</strong> · {checks.length ? `${checks.length} items to review` : 'No issues detected'}</summary>
    {#if checks.length}<ul class="issues">{#each checks as item}<li>{item}</li>{/each}</ul>{:else}<p class="muted">No missing links, signals, or responsibility references detected.</p>{/if}
  </details>
  <section class="panel">
    <div class="toolbar wrap" aria-label="Control structure records">
      {#each tabs as [key, label] (key)}
        <button class={domain === key ? 'primary compact' : 'secondary compact'} aria-pressed={domain === key} onclick={() => domain = key}>{label}</button>
      {/each}
    </div>
    <hr class="module-rule" />
    {#if domain === 'components'}
      <ul class="records">{#each components as row (row.id)}
        <li><div class="record-content"><strong>{row.name}</strong> <span class="pill">{readable(row.kind)}</span>
          {#if row.is_human}<span class="pill">Human</span>{/if}{#if row.is_external}<span class="pill">External</span>{/if}
          <p>{row.description}</p><small class="muted">{data.components.filter((item) => item.parent_id === row.id).map((item) => item.name).join(' · ')}</small>
        </div><button class="secondary compact" onclick={() => editComponent(row)}>Edit</button></li>
      {/each}</ul>
      {#if !components.length}<p class="muted">No components yet.</p>{/if}
    {:else if domain === 'links'}
      <ul class="records">{#each data.component_links as row (row.id)}
        {@const signals = linkSignals(data, row.id)}
        <li><div class="record-content"><strong>{linkLabel(data, row)}</strong> <span class="pill">{linkKind(data, row)}</span>
          {#if row.is_trust_boundary}<span class="pill attention">Trust boundary</span>{/if}
          <p>{row.label}</p><small>{[...signals.actions, ...signals.variables].map((item) => item.name).join(' · ')}</small>
        </div><button class="secondary compact" onclick={() => editLink(row)}>Edit</button></li>
      {/each}</ul>
      {#if !data.component_links.length}<p class="muted">No links yet.</p>{/if}
    {:else if domain === 'actions'}
      <div class="section-heading"><h3>Control actions</h3><button class="secondary compact" disabled={!controllers.length} onclick={() => editAction()}>Add Control Action</button></div>
      <ul class="records">{#each data.control_actions as row (row.id)}
        <li><div class="record-content"><strong>{row.name}</strong><p>{row.description}</p><small class="muted">{componentName(data, row.controller_id)}</small></div>
          <button class="secondary compact" onclick={() => editAction(row)}>Edit</button></li>
      {/each}</ul>
      {#if !data.control_actions.length}<p class="muted">No actions yet.</p>{/if}
    {:else if domain === 'variables'}
      <ProcessVariables />
    {:else}
      <div class="section-heading"><h3>Controller responsibilities</h3><button class="secondary compact" disabled={!controllers.length} onclick={() => editResponsibility()}>Add Responsibility</button></div>
      <ul class="records">{#each data.responsibilities as row (row.id)}
        {@const constraints = data.responsibility_constraints.filter((item) => item.responsibility_id === row.id).map((item) => item.constraint_id)}
        <li><div class="record-content"><span class="record-code">{row.code}</span> · {componentName(data, row.controller_id)}<p>{row.description}</p>
          <small class="muted">{data.safety_constraints.filter((item) => constraints.includes(item.id)).map((item) => item.code).join(', ')}</small></div>
          <button class="secondary compact" onclick={() => editResponsibility(row)}>Edit</button></li>
      {/each}</ul>
      {#if !data.responsibilities.length}<p class="muted">No responsibilities yet.</p>{/if}
    {/if}
  </section>
</div>
{#if editor}<RecordEditor {editor} close={() => editor = undefined} />{/if}

<style>
  .issues { padding-left: 1.35rem; margin: .65rem 0 0; list-style: disc; color: #664c20; }
  .module-rule { border: 0; border-top: 1px solid var(--line); margin: .8rem 0; }
  .records .pill { text-transform: capitalize; }
</style>
