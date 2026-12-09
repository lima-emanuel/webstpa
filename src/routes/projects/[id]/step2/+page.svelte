<script lang="ts">
  import { useI18n } from '#lib/i18n/index.svelte.js';
  import { uuidv7 } from 'uuidv7';
  import { type Connection, type XYPosition } from '@xyflow/svelte';
  import ControlGraph from '#lib/components/diagrams/ControlGraph.svelte';
  import { allowedLink, checkStructure, childName, componentName, linkKind, linkLabel, linkSignals, subcomponents, systemComponent, topKinds } from '#lib/domain/control-structure-checker.js';
  import { nextNumber, remove, upsert } from '#lib/domain/edits.js';
  import type { Row } from '#lib/domain/stpa-schema.js';
  import { useWorkspace } from '#lib/workspace.svelte.js';
  import ProcessVariables from '#lib/components/tables/ProcessVariables.svelte';
  import RecordEditor from '#lib/components/tables/RecordEditor.svelte';
  import { choices, options, selected, value, type Editor } from '#lib/components/tables/editor.js';

  const workspace = useWorkspace();
  const i18n = useI18n();
  const m = $derived(i18n.m.step2);
  const data = $derived(workspace.current!.tables);
  const components = $derived(data.components.filter(systemComponent));
  const controllers = $derived(data.components.filter((row) => row.kind === 'controller'));
  const checks = $derived(checkStructure(data, i18n.locale));
  let editor = $state.raw<() => Editor>();
  let domain = $state<'components' | 'links' | 'actions' | 'variables' | 'responsibilities'>('components');
  const tabs = $derived([['components', m.components], ['links', m.links], ['actions', m.actionsTab], ['variables', m.variablesTab], ['responsibilities', m.responsibilities]] as const);

  function editComponent(row?: Row<'components'>) {
    editor = () => ({
      title: row ? i18n.m.common.editRecord(row.name) : m.componentTitle,
      fields: [
        { name: 'name', label: m.componentName, required: true },
        ...(!row ? [{ name: 'kind', label: m.componentKind, kind: 'select' as const, options: choices(topKinds, (kind) => i18n.m.enums.componentKind[kind]) }] : []),
        { name: 'description', label: i18n.m.common.description, kind: 'textarea' },
        { name: 'is_human', label: m.human, kind: 'checkbox' },
        { name: 'is_external', label: m.external, kind: 'checkbox' },
        { name: 'parent', label: m.parent, kind: 'select',
          options: [{ value: '', label: m.none }, ...options(controllers, (item) => item.name)] }
      ],
      initial: row ? { name: row.name, description: row.description, is_human: Boolean(row.is_human),
        is_external: Boolean(row.is_external), parent: row.parent_id ?? '' } : undefined,
      save: (fields) => workspace.edit(({ tables, project }) => {
        const kind = row?.kind ?? value(fields, 'kind') as Row<'components'>['kind'];
        const name = value(fields, 'name');
        const is_human = fields.is_human ? 1 : 0;
        const is_external = fields.is_external || kind === 'external_system' ? 1 : 0;
        const parent_id = value(fields, 'parent') || null;
        if (parent_id && kind !== 'external_system') throw new Error(m.externalParent);
        const position = tables.components.filter(systemComponent).length;
        const component: Row<'components'> = {
          id: row?.id ?? uuidv7(), project_id: project.id, parent_id,
          name, kind, is_human, is_external, description: value(fields, 'description'),
          dfd_kind: is_human ? null : row?.dfd_kind ?? null,
          ui_json: row?.ui_json ?? JSON.stringify({ x: (position % 3) * 260, y: Math.floor(position / 3) * 150 })
        };
        upsert(tables, 'components', component);
        for (const child of tables.components.filter((item) => item.parent_id === component.id && !systemComponent(item))) {
          upsert(tables, 'components', { ...child, name: name === row?.name ? child.name : childName(name, child.kind, i18n.locale), is_human, is_external });
        }
        if (!row && (kind === 'controller' || kind === 'controlled_process')) {
          for (const childKind of subcomponents[kind]) {
            const childId = uuidv7();
            tables.components.push({ id: childId, project_id: project.id, parent_id: component.id,
              name: childName(name, childKind, i18n.locale), kind: childKind, is_human, is_external, dfd_kind: null, description: '', ui_json: '{}' });
            if (kind === 'controlled_process') tables.process_variables.push({
              id: uuidv7(), project_id: project.id, component_id: childId, name: i18n.m.enums.componentKind[childKind]
            });
          }
        }
      }),
      remove: row ? () => workspace.edit(({ tables }) => remove(tables, 'components', row)) : undefined
    });
  }
  function editLink(row?: Row<'component_links'>, connection?: Connection) {
    if (connection) {
      const existing = data.component_links.find((item) => item.source_id === connection.source && item.target_id === connection.target);
      if (existing) return editLink(existing);
    }
    const signals = row ? linkSignals(data, row.id) : undefined;
    const endpoints = options(components, (item) => item.name);
    editor = () => ({
      title: row ? m.editLink : m.linkTitle,
      fields: [
        ...(!row ? [
          { name: 'source', label: m.source, kind: 'select' as const, options: endpoints },
          { name: 'target', label: m.target, kind: 'select' as const, options: endpoints }
        ] : []),
        { name: 'label', label: m.linkLabel },
        { name: 'actions', label: m.actions, kind: 'multi', options: options(data.control_actions, (item) => `${item.name} · ${componentName(data, item.controller_id, i18n.locale)}`) },
        { name: 'variables', label: m.variables, kind: 'multi', options: options(data.process_variables, (item) => `${item.name} · ${componentName(data, item.component_id, i18n.locale)}`) },
        { name: 'boundary', label: m.boundary, kind: 'checkbox' }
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
        if (!row && (!source || !target || !allowedLink(source, target))) throw new Error(m.invalidLink);
        if (!row && tables.component_links.some((item) => item.source_id === source_id && item.target_id === target_id)) {
          throw new Error(m.duplicateLink);
        }
        const id = row?.id ?? uuidv7();
        const actions = selected(fields, 'actions');
        const allowed = new Set(tables.control_actions.filter((item) => item.controller_id === source_id).map((item) => item.id));
        if (actions.some((action) => !allowed.has(action) && !signals?.actions.some((item) => item.id === action))) {
          throw new Error(m.actionOwner);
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
    });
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
    editor = () => ({
      title: row ? m.editAction : m.actionTitle,
      fields: [
        ...(!row ? [{ name: 'controller', label: i18n.m.common.controller, kind: 'select' as const, options: options(controllers, (item) => item.name) }] : []),
        { name: 'name', label: m.actionName, required: true },
        { name: 'description', label: i18n.m.common.description, kind: 'textarea' }
      ],
      initial: row ? { name: row.name, description: row.description } : undefined,
      save: (fields) => workspace.edit(({ tables, project }) => upsert(tables, 'control_actions', {
        id: row?.id ?? uuidv7(), project_id: project.id, controller_id: row?.controller_id ?? value(fields, 'controller'),
        name: value(fields, 'name'), description: value(fields, 'description')
      })),
      remove: row ? () => workspace.edit(({ tables }) => remove(tables, 'control_actions', row)) : undefined
    });
  }
  function editResponsibility(row?: Row<'responsibilities'>) {
    editor = () => ({
      title: row ? i18n.m.common.editRecord(row.code) : m.responsibilityTitle,
      fields: [
        { name: 'controller', label: i18n.m.common.controller, kind: 'select', options: options(controllers, (item) => item.name) },
        { name: 'description', label: m.responsibility, kind: 'textarea', required: true },
        { name: 'constraints', label: m.constraints, kind: 'multi',
          options: options(data.safety_constraints, (item) => `${item.code} — ${item.description}`) }
      ],
      initial: row ? { controller: row.controller_id, description: row.description,
        constraints: data.responsibility_constraints.filter((item) => item.responsibility_id === row.id).map((item) => item.constraint_id) } : undefined,
      save: (fields) => workspace.edit(({ tables, project }) => {
        const description = value(fields, 'description');
        if (!description) throw new Error(m.responsibilityRequired);
        const id = row?.id ?? uuidv7();
        const number = row?.sort_order ?? nextNumber(tables.responsibilities, 'R');
        upsert(tables, 'responsibilities', { id, project_id: project.id, controller_id: value(fields, 'controller'),
          sort_order: number, code: row?.code ?? `R-${number}`, description });
        tables.responsibility_constraints = tables.responsibility_constraints.filter((item) => item.responsibility_id !== id);
        tables.responsibility_constraints.push(...selected(fields, 'constraints').map((constraint_id) => ({ responsibility_id: id, constraint_id })));
      }),
      remove: row ? () => workspace.edit(({ tables }) => remove(tables, 'responsibilities', row)) : undefined
    });
  }
</script>

<div class="module-intro"><div><h2>{m.title}</h2><p>{m.intro}</p></div>
  <div class="toolbar"><button class="secondary" disabled={components.length < 2} onclick={() => editLink()}>{m.addLink}</button>
    <button class="primary" onclick={() => editComponent()}>{m.addComponent}</button></div>
</div>
<div class="stack">
  <ControlGraph {data} onMove={moveNodes} onConnect={(connection) => editLink(undefined, connection)}
    onNode={(id) => editComponent(data.components.find((row) => row.id === id))}
    onLink={(id) => editLink(data.component_links.find((row) => row.id === id))} />
  <details class="panel"><summary><strong>{m.sanity}</strong> · {checks.length ? m.issueCount(i18n.formatNumber(checks.length), checks.length === 1) : m.noIssues}</summary>
    {#if checks.length}<ul class="issues">{#each checks as item}<li>{item}</li>{/each}</ul>{:else}<p class="muted">{m.checksPassed}</p>{/if}
  </details>
  <section class="panel">
    <div class="toolbar wrap" aria-label={m.records}>
      {#each tabs as [key, label] (key)}
        <button class={domain === key ? 'primary compact' : 'secondary compact'} aria-pressed={domain === key} onclick={() => domain = key}>{label}</button>
      {/each}
    </div>
    <hr class="module-rule" />
    {#if domain === 'components'}
      <ul class="records">{#each components as row (row.id)}
        <li><div class="record-content"><strong>{row.name}</strong> <span class="pill">{i18n.m.enums.componentKind[row.kind]}</span>
          {#if row.is_human}<span class="pill">{i18n.m.graph.human}</span>{/if}{#if row.is_external}<span class="pill">{i18n.m.graph.external}</span>{/if}
          <p>{row.description}</p><small class="muted">{data.components.filter((item) => item.parent_id === row.id).map((item) => item.name).join(' · ')}</small>
        </div><button class="secondary compact" onclick={() => editComponent(row)}>{i18n.m.common.edit}</button></li>
      {/each}</ul>
      {#if !components.length}<p class="muted">{m.noComponents}</p>{/if}
    {:else if domain === 'links'}
      <ul class="records">{#each data.component_links as row (row.id)}
        {@const signals = linkSignals(data, row.id)}
        <li><div class="record-content"><strong>{linkLabel(data, row, i18n.locale)}</strong> <span class="pill">{i18n.m.enums.linkKind[linkKind(data, row)]}</span>
          {#if row.is_trust_boundary}<span class="pill attention">{i18n.m.graph.trustBoundary}</span>{/if}
          <p>{row.label}</p><small>{[...signals.actions, ...signals.variables].map((item) => item.name).join(' · ')}</small>
        </div><button class="secondary compact" onclick={() => editLink(row)}>{i18n.m.common.edit}</button></li>
      {/each}</ul>
      {#if !data.component_links.length}<p class="muted">{m.noLinks}</p>{/if}
    {:else if domain === 'actions'}
      <div class="section-heading"><h3>{m.actions}</h3><button class="secondary compact" disabled={!controllers.length} onclick={() => editAction()}>{m.addAction}</button></div>
      <ul class="records">{#each data.control_actions as row (row.id)}
        <li><div class="record-content"><strong>{row.name}</strong><p>{row.description}</p><small class="muted">{componentName(data, row.controller_id, i18n.locale)}</small></div>
          <button class="secondary compact" onclick={() => editAction(row)}>{i18n.m.common.edit}</button></li>
      {/each}</ul>
      {#if !data.control_actions.length}<p class="muted">{m.noActions}</p>{/if}
    {:else if domain === 'variables'}
      <ProcessVariables />
    {:else}
      <div class="section-heading"><h3>{m.controllerResponsibilities}</h3><button class="secondary compact" disabled={!controllers.length} onclick={() => editResponsibility()}>{m.addResponsibility}</button></div>
      <ul class="records">{#each data.responsibilities as row (row.id)}
        {@const constraints = data.responsibility_constraints.filter((item) => item.responsibility_id === row.id).map((item) => item.constraint_id)}
        <li><div class="record-content"><span class="record-code">{row.code}</span> · {componentName(data, row.controller_id, i18n.locale)}<p>{row.description}</p>
          <small class="muted">{data.safety_constraints.filter((item) => constraints.includes(item.id)).map((item) => item.code).join(', ')}</small></div>
          <button class="secondary compact" onclick={() => editResponsibility(row)}>{i18n.m.common.edit}</button></li>
      {/each}</ul>
      {#if !data.responsibilities.length}<p class="muted">{m.noResponsibilities}</p>{/if}
    {/if}
  </section>
</div>
{#if editor}<RecordEditor {editor} close={() => editor = undefined} />{/if}

<style>
  .issues { padding-left: 1.35rem; margin: .65rem 0 0; list-style: disc; color: var(--issues-ink); }
  .module-rule { border: 0; border-top: 1px solid var(--line); margin: .8rem 0; }
</style>
