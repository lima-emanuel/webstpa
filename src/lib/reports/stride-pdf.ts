import { componentName, eligibleController, linkKind, linkLabel, linkSignals } from '../domain/control-structure-checker';
import { categoryNames, strideLinks } from '../domain/stride-engine';
import type { StpaFile } from '../domain/stpa-schema';
import { readable } from '../domain/uca-matrix';
import { line, type Report } from './report-model';

export function strideReport({ project, tables }: StpaFile): Report {
  const omitted = tables.component_links.filter((row) => linkKind(tables, row) !== 'signal');
  const controllers = new Map(tables.components.filter(eligibleController).map((row) => [row.id, row.name]));
  const sections = strideLinks(tables).map((link) => {
    const controller = controllers.get(link.source_id) ?? controllers.get(link.target_id);
    const imported = new Set(tables.stride_requirement_imports.filter((item) => item.link_id === link.id).map((item) => item.stride_requirement_id));
    const { actions, variables } = linkSignals(tables, link.id);
    return {
      title: `${controller} · ${linkLabel(tables, link)}`,
      records: [
        { title: link.is_trust_boundary ? 'Data flow · trust boundary' : 'Data flow · no trust boundary',
          lines: [line('Control actions', actions.map((row) => row.name).join(', ')),
            line('Process variables', variables.map((row) => row.name).join(', '))] },
        ...tables.stride_requirements.filter((row) => row.link_id === link.id || imported.has(row.id)).map((row) => ({
          title: `${row.code}${imported.has(row.id) ? ' [IMPORTED]' : ''} · ${row.title}`, lines: [
            `${categoryNames[row.stride_category]} · ${row.locus} · ${readable(row.dfd_kind)} · ${row.priority} priority`,
            row.component_id ? line('Component', componentName(tables, row.component_id)) : '',
            line('Threat', row.threat_description), line('Recommendation', row.recommendation),
            line('Mechanism', row.mechanism), line('Performance requirement', row.performance_req)
          ]
        }))
      ]
    };
  });
  return { name: 'STRIDE Report', project, sections: [
    ...sections, { title: 'Omitted physical and empty links', records: omitted.map((row) =>
      ({ title: linkLabel(tables, row), lines: [linkKind(tables, row) === 'physical' ? 'Physical / energy link' : 'No carried signals'] })) }
  ] };
}
