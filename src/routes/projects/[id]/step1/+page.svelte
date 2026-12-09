<script lang="ts">
  import { useI18n } from '#lib/i18n/index.svelte.js';
  import { uuidv7 } from 'uuidv7';
  import { useWorkspace } from '#lib/workspace.svelte.js';
  import { nextNumber, remove, upsert } from '#lib/domain/edits.js';
  import RecordEditor from '#lib/components/tables/RecordEditor.svelte';
  import { options, selected, value, type Editor, type Field } from '#lib/components/tables/editor.js';

  type Kind = 'project_goals' | 'project_assumptions' | 'losses' | 'hazards' | 'safety_constraints';
  const workspace = useWorkspace();
  const i18n = useI18n();
  const m = $derived(i18n.m.step1);
  const sections = $derived([
    { kind: 'project_goals', prefix: 'G', label: m.goals, addLabel: m.addGoal, editorTitle: () => m.newGoal, emptyLabel: m.noGoals },
    { kind: 'project_assumptions', prefix: 'A', label: m.assumptions, addLabel: m.addAssumption, editorTitle: () => m.newAssumption, emptyLabel: m.noAssumptions },
    { kind: 'losses', prefix: 'L', label: m.losses, addLabel: m.addLoss, editorTitle: () => m.newLoss, emptyLabel: m.noLosses },
    { kind: 'hazards', prefix: 'H', label: m.hazards, addLabel: m.addHazard, editorTitle: () => m.newHazard, emptyLabel: m.noHazards },
    { kind: 'safety_constraints', prefix: 'SSC', label: m.constraints, addLabel: m.addConstraint, editorTitle: () => m.newConstraint, emptyLabel: m.noConstraints }
  ] as const);
  const data = $derived(workspace.current!.tables);
  let editor = $state.raw<() => Editor>();
  const relations = (kind: Kind, id: string) => kind === 'hazards'
    ? data.hazard_losses.filter((item) => item.hazard_id === id).map((row) => row.loss_id)
    : kind === 'safety_constraints' ? data.safety_constraint_hazards.filter((item) => item.constraint_id === id).map((row) => row.hazard_id) : [];

  function edit({ kind, prefix, editorTitle }: typeof sections[number], existing?: (typeof data)[Kind][number]) {
    editor = () => {
      const fields: Field[] = [{ name: 'description', label: i18n.m.common.description, kind: 'textarea', required: true }];
      if (kind === 'hazards' || kind === 'safety_constraints') {
        fields.push({
          name: 'links', label: kind === 'hazards' ? m.linkedLosses : m.linkedHazards, kind: 'multi',
          options: options(kind === 'hazards' ? data.losses : data.hazards, (item) => `${item.code} — ${item.description}`)
        });
      }
      return {
        title: existing ? i18n.m.common.editRecord(existing.code) : editorTitle(),
        initial: existing ? { description: existing.description, links: relations(kind, existing.id) } : undefined,
        fields,
        save: (values) => workspace.edit((snapshot) => {
          const description = value(values, 'description');
          if (!description) throw new Error(m.descriptionRequired);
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
    };
  }
</script>

<div class="module-intro"><div><h2>{m.title}</h2><p>{m.intro}</p></div></div>
<div class="columns">
  {#each sections as section (section.kind)}
    {@const { kind, label, addLabel, emptyLabel } = section}
    <section class="panel" style="margin:0" aria-label={label}>
      <div class="section-heading"><h3>{label}</h3><button class="secondary compact" onclick={() => edit(section)}>{addLabel}</button></div>
      {#if !data[kind].length}<p class="muted">{emptyLabel}</p>{/if}
      <ul class="records">
        {#each [...data[kind]].sort((a, b) => a.sort_order - b.sort_order) as row (row.id)}
          {@const codes = (kind === 'hazards' ? data.losses : data.hazards).filter((item) => relations(kind, row.id).includes(item.id)).map((item) => item.code)}
          <li><div class="record-content"><span class="record-code">{row.code}</span><p>{row.description}</p>
            {#if codes.length}<span class="record-meta">{m.linkedTo(codes.join(', '))}</span>{/if}
          </div><button class="secondary compact" aria-label={i18n.m.common.editRecord(row.code)} onclick={() => edit(section, row)}>{i18n.m.common.edit}</button></li>
        {/each}
      </ul>
    </section>
  {/each}
</div>
{#if editor}<RecordEditor {editor} close={() => editor = undefined} />{/if}
