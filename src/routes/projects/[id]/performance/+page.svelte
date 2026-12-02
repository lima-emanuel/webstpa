<script lang="ts">
  import { uuidv7 } from 'uuidv7';
  import { useWorkspace } from '#lib/workspace.svelte.js';
  import { componentName, eligibleController, linkLabel } from '#lib/domain/control-structure-checker.js';
  import { nextNumber, remove, upsert } from '#lib/domain/edits.js';
  import { allocationRefs, candidates, domainNames, requirementDetails, type Allocation, type Domain, type RequirementDomain, type Resource } from '#lib/domain/performance.js';
  import { priorities, requirementTables, resources, type Row } from '#lib/domain/stpa-schema.js';
  import RecordEditor from '#lib/components/tables/RecordEditor.svelte';
  import { choices, value, type Editor, type Values } from '#lib/components/tables/editor.js';

  const workspace = useWorkspace();
  const data = $derived(workspace.current!.tables);
  const allocationDomains = ['safety', 'security', 'business'] as const;
  const resourceOptions = Object.entries(resources) as [Resource, string][];
  const controllers = $derived(data.components.filter((item) => eligibleController(item) ||
    data.resource_requirement_allocations.some((allocation) => allocation.controller_id === item.id) ||
    data.consolidated_resource_requirements.some((requirement) => requirement.controller_id === item.id)));
  let chosen = $state('');
  const controller = $derived(controllers.find((item) => item.id === chosen) ?? controllers[0]);
  let resource = $state<Resource>('application');
  let mode = $state<Domain | 'compare'>('compare');
  let timingOnly = $state(true);
  let priority = $state('');
  let query = $state('');
  let visible = $state({ cause: true, mechanism: true, performance: true, allocation: true });
  let editor = $state.raw<Editor>();
  let inline = $state('');
  let inlineFields = $state({ text: '', cause: '', mechanism: '', performance: '' });
  let inlineBusy = $state(false);
  const allocations = $derived(data.resource_requirement_allocations.filter((row) =>
    row.controller_id === controller?.id && row.resource_id === resource));
  const consolidated = $derived(data.consolidated_resource_requirements.filter((row) =>
    row.controller_id === controller?.id && row.resource_id === resource));
  const interactions = $derived(data.requirement_interactions.filter((row) =>
    row.controller_id === controller?.id && (row.resource_id === resource || row.resource_id === null)));
  const suggested = $derived(mode !== 'compare' && controller ? candidates(data, mode, controller.id, timingOnly, priority)
    .filter((row) => !query || `${row.code} ${'recommendation' in row ? row.recommendation : row.requirement}`.toLowerCase().includes(query.trim().toLowerCase())) : []);

  function editAllocation(domain: Domain, requirementId: string, existing?: Allocation) {
    const owner = controller?.id;
    if (!owner) return;
    const details = requirementDetails(data, domain, requirementId);
    if (!details) return;
    const resourceId = resource;
    editor = {
      title: existing ? 'Edit resource allocation' : `Allocate ${details.code}`,
      message: `${componentName(data, owner)} · ${resources[resourceId]}`,
      fields: [{ name: 'requirement', label: 'Resource allocation requirement', kind: 'textarea', required: true }],
      initial: { requirement: existing?.resource_requirement ?? details.performance },
      save: (fields) => workspace.edit(({ tables, project }) => {
        const requirement = value(fields, 'requirement');
        if (!requirement) throw new Error('Enter a resource allocation requirement.');
        if (!existing && tables.resource_requirement_allocations.some((row) => row.controller_id === owner &&
          row.resource_id === resourceId && row[allocationRefs[domain]] === requirementId)) {
          throw new Error('This requirement is already allocated to this resource.');
        }
        upsert(tables, 'resource_requirement_allocations', {
          id: existing?.id ?? uuidv7(), project_id: project.id, controller_id: owner, resource_id: resourceId,
          domain, safety_requirement_id: domain === 'safety' ? requirementId : null,
          stride_requirement_id: domain === 'security' ? requirementId : null,
          business_requirement_id: domain === 'business' ? requirementId : null, resource_requirement: requirement
        });
      }),
      remove: existing ? () => workspace.edit(({ tables }) => remove(tables, 'resource_requirement_allocations', existing)) : undefined
    };
  }
  function beginInline(domain: Domain, id: string) {
    const details = requirementDetails(data, domain, id);
    if (!details) return;
    inlineFields = { text: details.text, cause: details.cause, mechanism: details.mechanism, performance: details.performance };
    inline = id;
  }
  async function saveInline(domain: Domain, id: string) {
    if (inlineBusy) return;
    const fields = $state.snapshot(inlineFields);
    if (!fields.text.trim()) throw new Error('Enter the requirement.');
    inlineBusy = true;
    try {
      await workspace.edit(({ tables }) => {
        const row = tables[requirementTables[domain]].find((item) => item.id === id);
        if (!row) throw new Error('Requirement not found.');
        if ('recommendation' in row) row.recommendation = fields.text.trim();
        else row.requirement = fields.text.trim();
        if ('cause' in row) row.cause = fields.cause.trim();
        if ('threat_description' in row) row.threat_description = fields.cause.trim();
        row.mechanism = fields.mechanism.trim();
        row.performance_req = fields.performance.trim();
      });
      inline = '';
    } finally { inlineBusy = false; }
  }
  function editConsolidated(existing?: Row<'consolidated_resource_requirements'>) {
    const owner = controller?.id;
    const resourceId = resource;
    if (!owner) return;
    editor = {
      title: existing ? `Edit ${existing.code}` : 'Add consolidated requirement',
      fields: [{ name: 'requirement', label: 'Consolidated requirement', kind: 'textarea', required: true }],
      initial: { requirement: existing?.requirement ?? '' },
      save: (fields) => workspace.edit(({ tables, project }) => {
        const requirement = value(fields, 'requirement');
        if (!requirement) throw new Error('Enter a consolidated requirement.');
        upsert(tables, 'consolidated_resource_requirements', { id: existing?.id ?? uuidv7(), project_id: project.id,
          controller_id: owner, resource_id: resourceId, code: existing?.code ?? `RQ-${nextNumber(tables.consolidated_resource_requirements, 'RQ')}`, requirement });
      }),
      remove: existing ? () => workspace.edit(({ tables }) => remove(tables, 'consolidated_resource_requirements', existing)) : undefined
    };
  }
  const interactionOptions = $derived([
    ...allocations.map((row) => requirementDetails(data, row.domain, row[allocationRefs[row.domain]]!)),
    ...consolidated.map((row) => requirementDetails(data, 'consolidated_resource', row.id))
  ].flatMap((row) => row ? [{ value: `${row.domain}:${row.id}`, label: `${row.code} · ${row.text}` }] : []));
  function editInteraction(existing?: Row<'requirement_interactions'>) {
    const owner = controller?.id;
    if (!owner) return;
    const resourceId = existing ? existing.resource_id : resource;
    const selected = [...interactionOptions];
    if (existing) {
      const refs = [[existing.req_a_domain, existing.req_a_id], [existing.req_b_domain, existing.req_b_id]] as const;
      for (const [domain, id] of refs) {
        if (selected.some((row) => row.value === `${domain}:${id}`)) continue;
        const found = requirementDetails(data, domain, id);
        if (found) selected.push({ value: `${domain}:${id}`, label: `${found.code} · ${found.text}` });
      }
    }
    function ref(values: Values, name: string) {
      const [domain, id] = value(values, name).split(':');
      if (!id || !Object.hasOwn(requirementTables, domain)) throw new Error('Choose an allocated requirement.');
      return [domain as RequirementDomain, id] as const;
    }
    editor = {
      title: existing ? 'Edit requirement interaction' : 'Record requirement interaction',
      fields: [
        { name: 'a', label: 'First requirement', kind: 'select', options: selected },
        { name: 'b', label: 'Second requirement', kind: 'select', options: selected },
        { name: 'kind', label: 'Interaction type', kind: 'select', options: choices(['conflict', 'reinforcement']) },
        { name: 'severity', label: 'Severity', kind: 'select', options: choices(['low', 'medium', 'high', 'critical']) },
        { name: 'rationale', label: 'Rationale', kind: 'textarea' },
        { name: 'resolution', label: 'Resolution notes', kind: 'textarea' }
      ],
      initial: { a: existing ? `${existing.req_a_domain}:${existing.req_a_id}` : selected[0]?.value ?? '',
        b: existing ? `${existing.req_b_domain}:${existing.req_b_id}` : selected[1]?.value ?? '',
        kind: existing?.kind ?? 'conflict', severity: existing?.severity ?? 'medium',
        rationale: existing?.rationale ?? '', resolution: existing?.resolution_notes ?? '' },
      save: (fields) => workspace.edit(({ tables, project }) => {
        const [req_a_domain, req_a_id] = ref(fields, 'a');
        const [req_b_domain, req_b_id] = ref(fields, 'b');
        if (req_a_id === req_b_id) throw new Error('Choose two distinct requirements.');
        upsert(tables, 'requirement_interactions', { id: existing?.id ?? uuidv7(), project_id: project.id,
          controller_id: owner, resource_id: resourceId, req_a_domain, req_a_id, req_b_domain, req_b_id,
          kind: value(fields, 'kind') as Row<'requirement_interactions'>['kind'],
          severity: value(fields, 'severity') as Row<'requirement_interactions'>['severity'],
          rationale: value(fields, 'rationale'), resolution_notes: value(fields, 'resolution') });
      }),
      remove: existing ? () => workspace.edit(({ tables }) => remove(tables, 'requirement_interactions', existing)) : undefined
    };
  }
</script>

<div class="module-intro"><div><h2>Resources &amp; Conflicts</h2><p>Allocate requirements to shared resources and compare trade-offs across domains.</p></div></div>
{#if controller}
  <section class="panel stack">
    <div class="toolbar wrap">
      <label class="field">Controller<select value={controller.id} onchange={(event) => { chosen = event.currentTarget.value; inline = ''; }}>
        {#each controllers as item (item.id)}<option value={item.id}>{item.name}</option>{/each}</select></label>
      <label class="field">Shared resource<select bind:value={resource} onchange={() => inline = ''}>
        {#each resourceOptions as [key, name] (key)}<option value={key}>{name}</option>{/each}</select></label>
    </div>
    <div class="toolbar wrap" aria-label="Resource views">
      {#each ['compare', ...allocationDomains] as entry}
        <button class={mode === entry ? 'primary compact' : 'secondary compact'} aria-pressed={mode === entry} onclick={() => {
          mode = entry as typeof mode; query = ''; inline = '';
        }}>{entry === 'compare' ? 'Compare Domains' : `${domainNames[entry as Domain]} Allocations`}</button>
      {/each}
    </div>
  </section>
  {#if mode === 'compare'}
    <section class="panel stack">
      <div class="toolbar wrap">
        <label class="check-field"><input type="checkbox" bind:checked={visible.cause} />Cause / requirement</label>
        <label class="check-field"><input type="checkbox" bind:checked={visible.mechanism} />Mechanism</label>
        <label class="check-field"><input type="checkbox" bind:checked={visible.performance} />Performance requirement</label>
        <label class="check-field"><input type="checkbox" bind:checked={visible.allocation} />Resource allocation</label>
      </div>
      <div class="columns three-columns">
        {#each allocationDomains as domain (domain)}
          {@const rows = allocations.filter((item) => item.domain === domain)}
          <section class="domain-column">
            <h3>{domainNames[domain]}</h3>
            {#if !rows.length}<p class="record-meta">No allocations.</p>{/if}
            {#each rows as row (row.id)}
              {@const requirement = requirementDetails(data, domain, row[allocationRefs[domain]]!)}
              {#if requirement}
                <article class="comparison-record stack">
                  <div class="toolbar wrap"><span class="record-code">{requirement.code}</span><span class="spacer"></span>
                    <button class="secondary compact" onclick={() => beginInline(domain, requirement.id)}>Edit Requirement</button>
                    <button class="secondary compact" onclick={() => editAllocation(domain, requirement.id, row)}>Allocation</button></div>
                  {#if inline === requirement.id}
                    {@const shared = domain === 'security' ? data.stride_requirement_imports.filter((item) => item.stride_requirement_id === requirement.id)
                      .flatMap((item) => data.component_links.filter((link) => item.link_id === link.id)) : []}
                    <form class="form-stack" onsubmit={(event) => { event.preventDefault(); workspace.run(() => saveInline(domain, requirement.id)); }}>
                      {#if shared.length}<p class="callout">Also shared with: {shared.map((link) => linkLabel(data, link)).join('; ')}.</p>{/if}
                      {#if domain !== 'business'}<label class="field">{domain === 'safety' ? 'Cause' : 'Threat'}<textarea rows="2" bind:value={inlineFields.cause}></textarea></label>{/if}
                      <label class="field">Requirement<textarea rows="2" required bind:value={inlineFields.text}></textarea></label>
                      <label class="field">Mechanism<textarea rows="2" bind:value={inlineFields.mechanism}></textarea></label>
                      <label class="field">Performance requirement<textarea rows="2" bind:value={inlineFields.performance}></textarea></label>
                      <div class="toolbar wrap"><button type="submit" class="primary compact" disabled={inlineBusy}>Save Requirement</button>
                        <button type="button" class="text-button compact" disabled={inlineBusy} onclick={() => inline = ''}>Cancel</button></div>
                    </form>
                  {:else}
                    {#if visible.cause}<div>{#if requirement.cause}<p class="record-meta">{requirement.cause}</p>{/if}<p>{requirement.text}</p></div>{/if}
                    {#if visible.mechanism && requirement.mechanism}<p class="record-meta"><strong>Mechanism</strong> {requirement.mechanism}</p>{/if}
                    {#if visible.performance && requirement.performance}<p class="record-meta"><strong>Performance</strong> {requirement.performance}</p>{/if}
                    {#if visible.allocation}<p class="record-meta"><strong>Allocation</strong> {row.resource_requirement}</p>{/if}
                  {/if}
                </article>
              {/if}
            {/each}
          </section>
        {/each}
      </div>
    </section>
    <div class="columns">
      <section class="panel" style="margin:0">
        <div class="section-heading"><h3>Consolidated Requirements</h3><button class="secondary compact" onclick={() => editConsolidated()}>Add Consolidated Requirement</button></div>
        {#if !consolidated.length}<p class="muted">No consolidated requirements for this resource.</p>{/if}
        <ul class="records">{#each consolidated as row (row.id)}
          <li><div class="record-content"><span class="record-code">{row.code}</span><p>{row.requirement}</p></div>
            <button class="secondary compact" onclick={() => editConsolidated(row)}>Edit</button></li>
        {/each}</ul>
      </section>
      <section class="panel" style="margin:0">
        <div class="section-heading"><h3>Conflicts &amp; Reinforcements</h3><button class="secondary compact" disabled={interactionOptions.length < 2} onclick={() => editInteraction()}>Record Interaction</button></div>
        {#if !interactions.length}<p class="muted">No interactions recorded. Allocate two requirements or add consolidated requirements to compare them.</p>{/if}
        <ul class="records">{#each interactions as row (row.id)}
          <li><div class="record-content"><span class="record-code">{row.kind} · {row.severity}</span>
            <p>{requirementDetails(data, row.req_a_domain, row.req_a_id)?.code} ↔ {requirementDetails(data, row.req_b_domain, row.req_b_id)?.code}</p>
            <p>{row.rationale}</p>{#if row.resolution_notes}<p class="record-meta">Resolution: {row.resolution_notes}</p>{/if}</div>
            <button class="secondary compact" onclick={() => editInteraction(row)}>Edit</button></li>
        {/each}</ul>
      </section>
    </div>
  {:else}
    <section class="panel stack">
      <div class="section-heading"><h3>{domainNames[mode]} requirements · {resources[resource]}</h3></div>
      <div class="toolbar wrap">
        <label class="field">Search requirements<input type="search" bind:value={query} /></label>
        {#if mode === 'safety'}<label class="check-field"><input type="checkbox" checked={!timingOnly} onchange={(event) => timingOnly = !event.currentTarget.checked} />Include all UCA types</label>{/if}
        {#if mode === 'security'}<label class="field">Priority<select bind:value={priority}>
          <option value="">All priorities</option>{#each priorities as item (item)}<option value={item}>{item}</option>{/each}</select></label>{/if}
      </div>
      {#if !suggested.length}<p class="muted">No requirements match the selected controller and filters.</p>{/if}
      <ul class="records">{#each suggested as row (row.id)}
        {@const domain = mode as Domain}
        {@const existing = allocations.find((item) => item.domain === domain && item[allocationRefs[domain]] === row.id)}
        <li><div class="record-content"><span class="record-code">{row.code}</span>
          <p>{'recommendation' in row ? row.recommendation : row.requirement}</p>
          {#if existing}<p class="record-meta">{existing.resource_requirement}</p>{/if}</div>
          <button class="secondary compact" onclick={() => editAllocation(domain, row.id, existing)}>{existing ? 'Edit Allocation' : 'Allocate'}</button>
        </li>
      {/each}</ul>
    </section>
  {/if}
{:else}<p class="panel muted">Add an internal, non-human controller in Step 2 before allocating requirements.</p>{/if}
{#if editor}<RecordEditor {editor} close={() => editor = undefined} />{/if}

<style>
  .domain-column { border: 1px solid var(--line); border-radius: 8px; padding: .7rem; min-width: 0; }
  .domain-column > h3 { margin-bottom: .6rem; }
  .comparison-record { border-top: 1px solid var(--line); padding: .65rem 0; overflow-wrap: anywhere; }
  .comparison-record:last-child { padding-bottom: 0; }
</style>
