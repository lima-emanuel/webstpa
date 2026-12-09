import { getMessages } from '../i18n/catalog';
import type { Locale } from '../i18n/types';
import { componentName, linkKind, linkLabel, linkSignals, systemComponent } from '../domain/control-structure-checker';
import type { Row, StpaFile, Tables } from '../domain/stpa-schema';
import { controllerConstraintCodes, ucaText } from '../domain/uca-matrix';
import { line, type Report } from './report-model';

function signalText(data: Tables, link: Row<'component_links'>, locale: Locale) {
  const m = getMessages(locale).step2;
  const { actions, variables } = linkSignals(data, link.id);
  const context = variables.map((item) => {
    const values = data.variable_values.filter((value) => value.variable_id === item.id).map((value) => value.value);
    return values.length ? `${item.name} [${values.join(', ')}]` : item.name;
  });
  return [line(m.actions, actions.map((item) => item.name).join(', ')), line(m.variables, context.join(', '))].filter(Boolean).join('; ');
}

export function stpaReport({ project, tables }: StpaFile, locale: Locale = 'en'): Report {
  const { common, enums, graph, reports: m, step3, step4, traceability } = getMessages(locale);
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
    return { title: `${row.name} · ${enums.componentKind[row.kind].toLowerCase()}`, lines: [
      [row.is_human && graph.human, row.is_external && graph.external].filter(Boolean).join(' · '), row.description,
      ...tables.responsibilities.filter((item) => item.controller_id === row.id).map((item) => {
        const constraints = tables.responsibility_constraints.filter((association) => association.responsibility_id === item.id).map((association) => association.constraint_id);
        return `${item.code}${trace(constraints, tables.safety_constraints)}: ${item.description}`;
      }),
      ...directions.map((link) => `${link.source_id === row.id ? m.outgoing : m.incoming}: ${linkLabel(tables, link, locale)} · ${enums.linkKind[linkKind(tables, link)].toLowerCase()}${link.is_trust_boundary ? ` · ${m.trustBoundary}` : ''}. ${signalText(tables, link, locale)}`),
      ...tables.components.filter((child) => child.parent_id === row.id).map((child) => {
        const context = tables.process_variables.filter((item) => item.component_id === child.id).map((item) => {
          const values = tables.variable_values.filter((value) => value.variable_id === item.id).map((value) => value.value);
          return values.length ? `${item.name} [${values.join(', ')}]` : item.name;
        });
        return `${enums.componentKind[child.kind].toLowerCase()}: ${child.name}${context.length ? ` · ${context.join(', ')}` : ''}`;
      })
    ] };
  });
  const constraintCodes = controllerConstraintCodes(tables);
  const actions = tables.ucas.map((row) => ({ title: row.code, lines: [
    ucaText(row, tables, false, locale), line(step3.notes, row.description),
    row.is_hazardous ? line(constraintCodes.get(row.id)!, ucaText(row, tables, true, locale)) : step3.notHazardous
  ] }));
  const scenarios = tables.loss_scenario_requirements.map((row) => ({
    title: `${row.code} · ${enums.scenarioCategory[row.category].toLowerCase()}`, lines: [
      line(traceability.action, tables.ucas.find((item) => item.id === row.uca_id)?.code),
      `${m.interaction}: ${componentName(tables, row.source_component_id, locale)} → ${componentName(tables, row.target_component_id, locale)}`,
      line(step4.component, componentName(tables, row.causal_component_id, locale)), line(common.priority, enums.priority[row.priority].toLowerCase()),
      line(step4.cause, row.cause), line(common.recommendation, row.recommendation), line(common.mechanism, row.mechanism),
      line(common.performance, row.performance_req)
    ]
  }));
  return { name: m.stpa, project, sections: [
    { title: m.purpose, records: step1 },
    { title: m.structure, records: structure },
    { title: m.physicalLinks, records: tables.component_links.filter((item) => linkKind(tables, item) === 'physical')
      .map((item) => ({ title: linkLabel(tables, item, locale), lines: [] })) },
    { title: m.unsafeActions, records: actions },
    { title: m.scenarios, records: scenarios }
  ], attachments: [...tables.project_attachments].sort((a, b) => a.slot_order - b.slot_order) };
}
