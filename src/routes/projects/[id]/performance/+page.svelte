<script lang="ts">
  import { useI18n } from '#lib/i18n/index.svelte.js';
  import { uuidv7 } from 'uuidv7';
  import { useWorkspace } from '#lib/workspace.svelte.js';
  import { componentName, eligibleController } from '#lib/domain/control-structure-checker.js';
  import { sharedRequirementMessage } from '#lib/domain/stride-engine.js';
  import { nextNumber, remove, upsert } from '#lib/domain/edits.js';
  import { allocationRefs, candidates, requirementDetails, type Allocation, type Domain, type RequirementDomain, type Resource } from '#lib/domain/performance.js';
  import { priorities, requirementTables, resourceIds, type Row } from '#lib/domain/stpa-schema.js';
  import RecordEditor from '#lib/components/tables/RecordEditor.svelte';
  import { choices, value, type Editor, type Values } from '#lib/components/tables/editor.js';

  const workspace = useWorkspace();
  const i18n = useI18n();
  const m = $derived(i18n.m.performance);
  const data = $derived(workspace.current!.tables);
  const allocationDomains = ['safety', 'security', 'business'] as const;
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
  let editor = $state.raw<() => Editor>();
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
    editor = () => ({
      title: existing ? m.editAllocationTitle : m.allocateCode(details.code),
      message: `${componentName(data, owner, i18n.locale)} · ${i18n.m.enums.resource[resourceId]}`,
      fields: [{ name: 'requirement', label: m.allocationRequirement, kind: 'textarea', required: true }],
      initial: { requirement: existing?.resource_requirement ?? details.performance },
      save: (fields) => workspace.edit(({ tables, project }) => {
        const requirement = value(fields, 'requirement');
        if (!requirement) throw new Error(m.requiredAllocation);
        if (!existing && tables.resource_requirement_allocations.some((row) => row.controller_id === owner &&
          row.resource_id === resourceId && row[allocationRefs[domain]] === requirementId)) {
          throw new Error(m.duplicateAllocation);
        }
        upsert(tables, 'resource_requirement_allocations', {
          id: existing?.id ?? uuidv7(), project_id: project.id, controller_id: owner, resource_id: resourceId,
          domain, safety_requirement_id: domain === 'safety' ? requirementId : null,
          stride_requirement_id: domain === 'security' ? requirementId : null,
          business_requirement_id: domain === 'business' ? requirementId : null, resource_requirement: requirement
        });
      }),
      remove: existing ? () => workspace.edit(({ tables }) => remove(tables, 'resource_requirement_allocations', existing)) : undefined
    });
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
    if (!fields.text.trim()) throw new Error(m.required);
    inlineBusy = true;
    try {
      await workspace.edit(({ tables }) => {
        const row = tables[requirementTables[domain]].find((item) => item.id === id);
        if (!row) throw new Error(m.notFound);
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
    editor = () => ({
      title: existing ? i18n.m.common.editRecord(existing.code) : m.consolidatedTitle,
      fields: [{ name: 'requirement', label: m.consolidatedRequirement, kind: 'textarea', required: true }],
      initial: { requirement: existing?.requirement ?? '' },
      save: (fields) => workspace.edit(({ tables, project }) => {
        const requirement = value(fields, 'requirement');
        if (!requirement) throw new Error(m.requiredConsolidated);
        upsert(tables, 'consolidated_resource_requirements', { id: existing?.id ?? uuidv7(), project_id: project.id,
          controller_id: owner, resource_id: resourceId, code: existing?.code ?? `RQ-${nextNumber(tables.consolidated_resource_requirements, 'RQ')}`, requirement });
      }),
      remove: existing ? () => workspace.edit(({ tables }) => remove(tables, 'consolidated_resource_requirements', existing)) : undefined
    });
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
      if (!id || !Object.hasOwn(requirementTables, domain)) throw new Error(m.chooseAllocated);
      return [domain as RequirementDomain, id] as const;
    }
    editor = () => ({
      title: existing ? m.editInteraction : m.interactionTitle,
      fields: [
        { name: 'a', label: m.first, kind: 'select', options: selected },
        { name: 'b', label: m.second, kind: 'select', options: selected },
        { name: 'kind', label: m.kind, kind: 'select', options: choices(['conflict', 'reinforcement'], (kind) => i18n.m.enums.interactionKind[kind]) },
        { name: 'severity', label: m.severity, kind: 'select', options: choices(['low', 'medium', 'high', 'critical'], (severity) => i18n.m.enums.severity[severity]) },
        { name: 'rationale', label: m.rationale, kind: 'textarea' },
        { name: 'resolution', label: m.resolutionNotes, kind: 'textarea' }
      ],
      initial: { a: existing ? `${existing.req_a_domain}:${existing.req_a_id}` : selected[0]?.value ?? '',
        b: existing ? `${existing.req_b_domain}:${existing.req_b_id}` : selected[1]?.value ?? '',
        kind: existing?.kind ?? 'conflict', severity: existing?.severity ?? 'medium',
        rationale: existing?.rationale ?? '', resolution: existing?.resolution_notes ?? '' },
      save: (fields) => workspace.edit(({ tables, project }) => {
        const [req_a_domain, req_a_id] = ref(fields, 'a');
        const [req_b_domain, req_b_id] = ref(fields, 'b');
        if (req_a_id === req_b_id) throw new Error(m.distinct);
        upsert(tables, 'requirement_interactions', { id: existing?.id ?? uuidv7(), project_id: project.id,
          controller_id: owner, resource_id: resourceId, req_a_domain, req_a_id, req_b_domain, req_b_id,
          kind: value(fields, 'kind') as Row<'requirement_interactions'>['kind'],
          severity: value(fields, 'severity') as Row<'requirement_interactions'>['severity'],
          rationale: value(fields, 'rationale'), resolution_notes: value(fields, 'resolution') });
      }),
      remove: existing ? () => workspace.edit(({ tables }) => remove(tables, 'requirement_interactions', existing)) : undefined
    });
  }
</script>

<div class="module-intro"><div><h2>{i18n.m.projectNav.performance}</h2><p>{m.intro}</p></div></div>
{#if controller}
  <section class="panel stack">
    <div class="toolbar wrap">
      <label class="field">{i18n.m.common.controller}<select value={controller.id} onchange={(event) => { chosen = event.currentTarget.value; inline = ''; }}>
        {#each controllers as item (item.id)}<option value={item.id}>{item.name}</option>{/each}</select></label>
      <label class="field">{m.resource}<select bind:value={resource} onchange={() => inline = ''}>
        {#each resourceIds as key (key)}<option value={key}>{i18n.m.enums.resource[key]}</option>{/each}</select></label>
    </div>
    <div class="toolbar wrap" aria-label={m.views}>
      {#each ['compare', ...allocationDomains] as const as entry (entry)}
        <button class={mode === entry ? 'primary compact' : 'secondary compact'} aria-pressed={mode === entry} onclick={() => {
          mode = entry; query = ''; inline = '';
        }}>{entry === 'compare' ? m.compare : m.allocationsFor(i18n.m.enums.domain[entry])}</button>
      {/each}
    </div>
  </section>
  {#if mode === 'compare'}
    <section class="panel stack">
      <div class="toolbar wrap">
        <label class="check-field"><input type="checkbox" bind:checked={visible.cause} />{m.causeRequirement}</label>
        <label class="check-field"><input type="checkbox" bind:checked={visible.mechanism} />{i18n.m.common.mechanism}</label>
        <label class="check-field"><input type="checkbox" bind:checked={visible.performance} />{i18n.m.common.performance}</label>
        <label class="check-field"><input type="checkbox" bind:checked={visible.allocation} />{m.resourceAllocation}</label>
      </div>
      <div class="columns three-columns">
        {#each allocationDomains as domain (domain)}
          {@const rows = allocations.filter((item) => item.domain === domain)}
          <section class="domain-column">
            <h3>{i18n.m.enums.domain[domain]}</h3>
            {#if !rows.length}<p class="record-meta">{m.noAllocations}</p>{/if}
            {#each rows as row (row.id)}
              {@const requirement = requirementDetails(data, domain, row[allocationRefs[domain]]!)}
              {#if requirement}
                <article class="comparison-record stack">
                  <div class="toolbar wrap"><span class="record-code">{requirement.code}</span><span class="spacer"></span>
                    <button class="secondary compact" onclick={() => beginInline(domain, requirement.id)}>{m.editRequirement}</button>
                    <button class="secondary compact" onclick={() => editAllocation(domain, requirement.id, row)}>{m.allocation}</button></div>
                  {#if inline === requirement.id}
                    {@const shared = domain === 'security' ? sharedRequirementMessage(data, requirement.id, undefined, i18n.locale) : undefined}
                    <form class="form-stack" onsubmit={(event) => { event.preventDefault(); workspace.run(() => saveInline(domain, requirement.id)); }}>
                      {#if shared}<p class="callout">{shared}</p>{/if}
                      {#if domain !== 'business'}<label class="field">{domain === 'safety' ? i18n.m.step4.cause : m.threat}<textarea rows="2" bind:value={inlineFields.cause}></textarea></label>{/if}
                      <label class="field">{i18n.m.common.requirement}<textarea rows="2" required bind:value={inlineFields.text}></textarea></label>
                      <label class="field">{i18n.m.common.mechanism}<textarea rows="2" bind:value={inlineFields.mechanism}></textarea></label>
                      <label class="field">{i18n.m.common.performance}<textarea rows="2" bind:value={inlineFields.performance}></textarea></label>
                      <div class="toolbar wrap"><button type="submit" class="primary compact" disabled={inlineBusy}>{m.saveRequirement}</button>
                        <button type="button" class="text-button compact" disabled={inlineBusy} onclick={() => inline = ''}>{i18n.m.common.cancel}</button></div>
                    </form>
                  {:else}
                    {#if visible.cause}<div>{#if requirement.cause}<p class="record-meta">{requirement.cause}</p>{/if}<p>{requirement.text}</p></div>{/if}
                    {#if visible.mechanism && requirement.mechanism}<p class="record-meta"><strong>{i18n.m.common.mechanism}</strong> {requirement.mechanism}</p>{/if}
                    {#if visible.performance && requirement.performance}<p class="record-meta"><strong>{i18n.m.business.performance}</strong> {requirement.performance}</p>{/if}
                    {#if visible.allocation}<p class="record-meta"><strong>{m.allocation}</strong> {row.resource_requirement}</p>{/if}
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
        <div class="section-heading"><h3>{m.consolidated}</h3><button class="secondary compact" onclick={() => editConsolidated()}>{m.addConsolidated}</button></div>
        {#if !consolidated.length}<p class="muted">{m.noConsolidated}</p>{/if}
        <ul class="records">{#each consolidated as row (row.id)}
          <li><div class="record-content"><span class="record-code">{row.code}</span><p>{row.requirement}</p></div>
            <button class="secondary compact" onclick={() => editConsolidated(row)}>{i18n.m.common.edit}</button></li>
        {/each}</ul>
      </section>
      <section class="panel" style="margin:0">
        <div class="section-heading"><h3>{m.interactions}</h3><button class="secondary compact" disabled={interactionOptions.length < 2} onclick={() => editInteraction()}>{m.record}</button></div>
        {#if !interactions.length}<p class="muted">{m.noInteractions}</p>{/if}
        <ul class="records">{#each interactions as row (row.id)}
          <li><div class="record-content"><span class="record-code">{i18n.m.enums.interactionKind[row.kind]} · {i18n.m.enums.severity[row.severity]}</span>
            <p>{requirementDetails(data, row.req_a_domain, row.req_a_id)?.code} ↔ {requirementDetails(data, row.req_b_domain, row.req_b_id)?.code}</p>
            <p>{row.rationale}</p>{#if row.resolution_notes}<p class="record-meta">{m.resolution}: {row.resolution_notes}</p>{/if}</div>
            <button class="secondary compact" onclick={() => editInteraction(row)}>{i18n.m.common.edit}</button></li>
        {/each}</ul>
      </section>
    </div>
  {:else}
    <section class="panel stack">
      <div class="section-heading"><h3>{m.requirementsFor(i18n.m.enums.domain[mode], i18n.m.enums.resource[resource])}</h3></div>
      <div class="toolbar wrap">
        <label class="field">{i18n.m.shell.search}<input type="search" bind:value={query} /></label>
        {#if mode === 'safety'}<label class="check-field"><input type="checkbox" checked={!timingOnly} onchange={(event) => timingOnly = !event.currentTarget.checked} />{m.allTypes}</label>{/if}
        {#if mode === 'security'}<label class="field">{i18n.m.common.priority}<select bind:value={priority}>
          <option value="">{m.allPriorities}</option>{#each priorities as item (item)}<option value={item}>{i18n.m.enums.priority[item]}</option>{/each}</select></label>{/if}
      </div>
      {#if !suggested.length}<p class="muted">{m.noMatches}</p>{/if}
      <ul class="records">{#each suggested as row (row.id)}
        {@const domain = mode as Domain}
        {@const existing = allocations.find((item) => item.domain === domain && item[allocationRefs[domain]] === row.id)}
        <li><div class="record-content"><span class="record-code">{row.code}</span>
          <p>{'recommendation' in row ? row.recommendation : row.requirement}</p>
          {#if existing}<p class="record-meta">{existing.resource_requirement}</p>{/if}</div>
          <button class="secondary compact" onclick={() => editAllocation(domain, row.id, existing)}>{existing ? m.editAllocation : m.allocate}</button>
        </li>
      {/each}</ul>
    </section>
  {/if}
{:else}<p class="panel muted">{m.needController}</p>{/if}
{#if editor}<RecordEditor {editor} close={() => editor = undefined} />{/if}

<style>
  .domain-column { border: 1px solid var(--line); border-radius: 8px; padding: .7rem; min-width: 0; }
  .domain-column > h3 { margin-bottom: .6rem; }
  .comparison-record { border-top: 1px solid var(--line); padding: .65rem 0; overflow-wrap: anywhere; }
  .comparison-record:last-child { padding-bottom: 0; }
</style>
