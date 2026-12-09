import { getMessages } from '../i18n/catalog';
import type { Locale } from '../i18n/types';
import { componentName, eligibleController, linkKind, linkLabel, linkSignals } from '../domain/control-structure-checker';
import { strideLinks } from '../domain/stride-engine';
import type { StpaFile } from '../domain/stpa-schema';
import { line, type Report } from './report-model';

export function strideReport({ project, tables }: StpaFile, locale: Locale = 'en'): Report {
  const { common, enums, performance, reports: m, step2, variables: variableLabels } = getMessages(locale);
  const omitted = tables.component_links.filter((row) => linkKind(tables, row) !== 'signal');
  const controllers = new Map(tables.components.filter(eligibleController).map((row) => [row.id, row.name]));
  const sections = strideLinks(tables).map((link) => {
    const controller = controllers.get(link.source_id) ?? controllers.get(link.target_id);
    const imported = new Set(tables.stride_requirement_imports.filter((item) => item.link_id === link.id).map((item) => item.stride_requirement_id));
    const { actions, variables } = linkSignals(tables, link.id);
    return {
      title: `${controller} · ${linkLabel(tables, link, locale)}`,
      records: [
        { title: link.is_trust_boundary ? m.boundaryFlow : m.internalFlow,
          lines: [line(step2.actions, actions.map((row) => row.name).join(', ')),
            line(step2.variables, variables.map((row) => row.name).join(', '))] },
        ...tables.stride_requirements.filter((row) => row.link_id === link.id || imported.has(row.id)).map((row) => ({
          title: `${row.code}${imported.has(row.id) ? ` [${m.imported}]` : ''} · ${row.title}`, lines: [
            `${enums.strideCategory[row.stride_category]} · ${enums.locus[row.locus].toLowerCase()} · ${enums.dfdKind[row.dfd_kind].toLowerCase()} · ${m.priority(enums.priority[row.priority])}`,
            row.component_id ? line(variableLabels.component, componentName(tables, row.component_id, locale)) : '',
            line(performance.threat, row.threat_description), line(common.recommendation, row.recommendation),
            line(common.mechanism, row.mechanism), line(common.performance, row.performance_req)
          ]
        }))
      ]
    };
  });
  return { name: m.stride, project, sections: [
    ...sections, { title: m.omitted, records: omitted.map((row) =>
      ({ title: linkLabel(tables, row, locale), lines: [linkKind(tables, row) === 'physical' ? m.physicalLink : m.noSignals] })) }
  ] };
}
