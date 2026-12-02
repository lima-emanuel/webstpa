import { componentName, linkKind, linkLabel, linkSignals, systemComponent } from '../domain/control-structure-checker';
import type { Row, StpaFile, Tables } from '../domain/stpa-schema';
import { controllerConstraintCodes, readable, ucaText } from '../domain/uca-matrix';
import { line, type Report } from './report-model';

function signalText(data: Tables, link: Row<'component_links'>) {
  const { actions, variables } = linkSignals(data, link.id);
  const context = variables.map((item) => {
    const values = data.variable_values.filter((value) => value.variable_id === item.id).map((value) => value.value);
    return values.length ? `${item.name} [${values.join(', ')}]` : item.name;
  });
  return [line('Control actions', actions.map((item) => item.name).join(', ')), line('Process variables', context.join(', '))].filter(Boolean).join('; ');
}

export function stpaReport({ project, tables }: StpaFile): Report {
  const trace = (ids: string[], rows: { id: string; code: string }[]) => {
    const codes = rows.filter((row) => ids.includes(row.id)).map((row) => row.code);
    return codes.length ? ` [${codes.join(', ')}]` : '';
  };
  const step1 = [...tables.project_goals, ...tables.project_assumptions, ...tables.losses, ...tables.hazards, ...tables.safety_constraints]
    .map((row) => {
      const hazards = tables.safety_constraint_hazards.filter((item) => item.constraint_id === row.id).map((item) => item.hazard_id);
      const losses = tables.hazard_losses.filter((item) => item.hazard_id === row.id).map((item) => item.loss_id);
      return { title: row.code + trace(hazards, tables.hazards) + trace(losses, tables.losses), lines: [row.description] };
    });
  const structure = tables.components.filter(systemComponent).map((row) => {
    const directions = tables.component_links.filter((link) => link.source_id === row.id || link.target_id === row.id);
    return { title: `${row.name} · ${readable(row.kind)}`, lines: [
      [row.is_human && 'Human', row.is_external && 'External'].filter(Boolean).join(' · '), row.description,
      ...tables.responsibilities.filter((item) => item.controller_id === row.id).map((item) => {
        const constraints = tables.responsibility_constraints.filter((association) => association.responsibility_id === item.id).map((association) => association.constraint_id);
        return `${item.code}${trace(constraints, tables.safety_constraints)}: ${item.description}`;
      }),
      ...directions.map((link) => `${link.source_id === row.id ? 'Outgoing' : 'Incoming'}: ${linkLabel(tables, link)} · ${linkKind(tables, link)}${link.is_trust_boundary ? ' · trust boundary' : ''}. ${signalText(tables, link)}`),
      ...tables.components.filter((child) => child.parent_id === row.id).map((child) => {
        const context = tables.process_variables.filter((item) => item.component_id === child.id).map((item) => {
          const values = tables.variable_values.filter((value) => value.variable_id === item.id).map((value) => value.value);
          return values.length ? `${item.name} [${values.join(', ')}]` : item.name;
        });
        return `${readable(child.kind)}: ${child.name}${context.length ? ` · ${context.join(', ')}` : ''}`;
      })
    ] };
  });
  const constraintCodes = controllerConstraintCodes(tables);
  const actions = tables.ucas.map((row) => ({ title: row.code, lines: [
    ucaText(row, tables), line('Analysis notes', row.description),
    row.is_hazardous ? line(constraintCodes.get(row.id)!, ucaText(row, tables, true)) : 'Not hazardous'
  ] }));
  const scenarios = tables.loss_scenario_requirements.map((row) => ({
    title: `${row.code} · ${readable(row.category)}`, lines: [
      line('Unsafe action', tables.ucas.find((item) => item.id === row.uca_id)?.code),
      `Interaction: ${componentName(tables, row.source_component_id)} → ${componentName(tables, row.target_component_id)}`,
      line('Causal component', componentName(tables, row.causal_component_id)), line('Priority', row.priority),
      line('Cause', row.cause), line('Recommendation', row.recommendation), line('Mechanism', row.mechanism),
      line('Performance requirement', row.performance_req)
    ]
  }));
  return { name: 'STPA Report', project, sections: [
    { title: '1. Purpose of the analysis', records: step1 },
    { title: '2. Control structure', records: structure },
    { title: 'Physical / energy links', records: tables.component_links.filter((item) => linkKind(tables, item) === 'physical')
      .map((item) => ({ title: linkLabel(tables, item), lines: [] })) },
    { title: '3. Unsafe control actions and controller constraints', records: actions },
    { title: '4. Loss scenarios and safety recommendations', records: scenarios }
  ], attachments: [...tables.project_attachments].sort((a, b) => a.slot_order - b.slot_order) };
}
