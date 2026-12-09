import { getMessages } from '../i18n/catalog';
import type { Locale } from '../i18n/types';
import { allocationRefs, requirementDetails } from '../domain/performance';
import { componentName } from '../domain/control-structure-checker';
import { resourceIds, type StpaFile } from '../domain/stpa-schema';
import { line, type Report, type ReportSection } from './report-model';

export function performanceReport({ project, tables }: StpaFile, locale: Locale = 'en'): Report {
  const { common, domain, enums, performance, reports: m } = getMessages(locale);
  const sections: ReportSection[] = [];
  const owners = new Set([
    ...tables.resource_requirement_allocations.map((row) => row.controller_id),
    ...tables.consolidated_resource_requirements.map((row) => row.controller_id),
    ...tables.requirement_interactions.map((row) => row.controller_id)
  ]);
  for (const owner of owners) {
    for (const resource of [...resourceIds, null]) {
      const name = resource ? enums.resource[resource] : m.allResources;
      const records: ReportSection['records'] = [];
      for (const row of tables.resource_requirement_allocations.filter((item) => item.controller_id === owner && item.resource_id === resource)) {
        const requirement = requirementDetails(tables, row.domain, row[allocationRefs[row.domain]]!);
        if (!requirement) continue;
        records.push({ title: `${enums.domain[row.domain]} · ${requirement.code}`, lines: [
          line(m.causeOrThreat, requirement.cause), line(common.requirement, requirement.text),
          line(common.mechanism, requirement.mechanism), line(common.performance, requirement.performance),
          line(performance.resourceAllocation, row.resource_requirement)
        ] });
      }
      for (const row of tables.consolidated_resource_requirements.filter((item) => item.controller_id === owner && item.resource_id === resource)) {
        records.push({ title: `${enums.requirementDomain.consolidated_resource} · ${row.code}`, lines: [row.requirement] });
      }
      for (const row of tables.requirement_interactions.filter((item) => item.controller_id === owner && item.resource_id === resource)) {
        const a = requirementDetails(tables, row.req_a_domain, row.req_a_id);
        const b = requirementDetails(tables, row.req_b_domain, row.req_b_id);
        records.push({ title: `${enums.interactionKind[row.kind].toLowerCase()} · ${enums.severity[row.severity].toLowerCase()}`, lines: [
          `${a?.code ?? domain.sanity.unspecified} ↔ ${b?.code ?? domain.sanity.unspecified}`, line(performance.rationale, row.rationale),
          line(performance.resolution, row.resolution_notes)
        ] });
      }
      if (records.length) sections.push({ title: `${componentName(tables, owner, locale)} · ${name}`, records });
    }
  }
  return { name: m.performance, project, sections };
}
