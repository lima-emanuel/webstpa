<script lang="ts">
  import { uuidv7 } from 'uuidv7';
  import { useWorkspace } from '#lib/workspace.svelte.js';
  import { nextNumber, remove, upsert } from '#lib/domain/edits.js';
  import RecordEditor from '#lib/components/tables/RecordEditor.svelte';
  import { options, selected, value, type Editor, type Field } from '#lib/components/tables/editor.js';

  type Kind = 'project_goals' | 'project_assumptions' | 'losses' | 'hazards' | 'safety_constraints';
  const sections: [Kind, string, string, string][] = [
    ['project_goals', 'Goals', 'goal', 'G'],
    ['project_assumptions', 'Assumptions', 'assumption', 'A'],
    ['losses', 'Losses', 'loss', 'L'],
    ['hazards', 'Hazards', 'hazard', 'H'],
    ['safety_constraints', 'System-Level Safety Constraints', 'constraint', 'SSC']
  ];
  const workspace = useWorkspace();
  const data = $derived(workspace.current!.tables);
  let editor = $state.raw<Editor>();
  const title = (text: string) => text[0].toUpperCase() + text.slice(1);
  const relations = (kind: Kind, id: string) => kind === 'hazards'
    ? data.hazard_losses.filter((item) => item.hazard_id === id).map((row) => row.loss_id)
    : kind === 'safety_constraints' ? data.safety_constraint_hazards.filter((item) => item.constraint_id === id).map((row) => row.hazard_id) : [];

  function edit(kind: Kind, label: string, prefix: string, existing?: (typeof data)[Kind][number]) {
    const fields: Field[] = [{ name: 'description', label: 'Description', kind: 'textarea', required: true }];
    if (kind === 'hazards' || kind === 'safety_constraints') {
      fields.push({
        name: 'links', label: kind === 'hazards' ? 'Linked losses' : 'Linked hazards', kind: 'multi',
        options: options(kind === 'hazards' ? data.losses : data.hazards, (item) => `${item.code} — ${item.description}`)
      });
    }
    editor = {
      title: existing ? `Edit ${existing.code}` : `Add ${label}`,
      initial: existing ? { description: existing.description, links: relations(kind, existing.id) } : undefined,
      fields,
      save: (values) => workspace.edit((snapshot) => {
        const description = value(values, 'description');
        if (!description) throw new Error('Enter a description.');
        const number = nextNumber(snapshot.tables[kind], prefix);
        const row = existing ?? { id: uuidv7(), project_id: snapshot.project.id, sort_order: number, code: `${prefix}-${number}`, description };
        upsert(snapshot.tables, kind, { ...row, description });
        if (kind === 'hazards') {
          snapshot.tables.hazard_losses = snapshot.tables.hazard_losses.filter((link) => link.hazard_id !== row.id);
          snapshot.tables.hazard_losses.push(...selected(values, 'links').map((loss_id) => ({ hazard_id: row.id, loss_id })));
        }
        if (kind === 'safety_constraints') {
          snapshot.tables.safety_constraint_hazards = snapshot.tables.safety_constraint_hazards.filter((link) => link.constraint_id !== row.id);
          snapshot.tables.safety_constraint_hazards.push(...selected(values, 'links').map((hazard_id) => ({ constraint_id: row.id, hazard_id })));
        }
      }),
      remove: existing ? () => workspace.edit(({ tables }) => remove(tables, kind, existing)) : undefined
    };
  }
</script>

<div class="module-intro"><div><h2>Purpose of the Analysis</h2><p>Define what must be protected and trace each constraint back to the losses it addresses.</p></div></div>
<div class="columns">
  {#each sections as [kind, label, singular, prefix] (kind)}
    <section class="panel" style="margin:0" aria-label={label}>
      <div class="section-heading"><h3>{label}</h3><button class="secondary compact" onclick={() => edit(kind, singular, prefix)}>Add {title(singular)}</button></div>
      {#if !data[kind].length}<p class="muted">No {label.toLowerCase()} yet.</p>{/if}
      <ul class="records">
        {#each [...data[kind]].sort((a, b) => a.sort_order - b.sort_order) as row (row.id)}
          {@const codes = (kind === 'hazards' ? data.losses : data.hazards).filter((item) => relations(kind, row.id).includes(item.id)).map((item) => item.code)}
          <li><div class="record-content"><span class="record-code">{row.code}</span><p>{row.description}</p>
            {#if codes.length}<span class="record-meta">Linked to {codes.join(', ')}</span>{/if}
          </div><button class="secondary compact" aria-label={`Edit ${row.code}`} onclick={() => edit(kind, singular, prefix, row)}>Edit</button></li>
        {/each}
      </ul>
    </section>
  {/each}
</div>
{#if editor}<RecordEditor {editor} close={() => editor = undefined} />{/if}
