import { allocationRefs, domainNames, requirementDetails, type Resource } from '../domain/performance';
import { componentName } from '../domain/control-structure-checker';
import { resources, type StpaFile } from '../domain/stpa-schema';
import { line, type Report, type ReportSection } from './report-model';

export function performanceReport({ project, tables }: StpaFile): Report {
  const sections: ReportSection[] = [];
  const owners = new Set([
    ...tables.resource_requirement_allocations.map((row) => row.controller_id),
    ...tables.consolidated_resource_requirements.map((row) => row.controller_id),
    ...tables.requirement_interactions.map((row) => row.controller_id)
  ]);
  for (const owner of owners) {
    for (const [resource, name] of [...Object.entries(resources), [null, 'All resources']] as [Resource | null, string][]) {
      const records: ReportSection['records'] = [];
      for (const row of tables.resource_requirement_allocations.filter((item) => item.controller_id === owner && item.resource_id === resource)) {
        const requirement = requirementDetails(tables, row.domain, row[allocationRefs[row.domain]]!);
        if (!requirement) continue;
        records.push({ title: `${domainNames[row.domain]} · ${requirement.code}`, lines: [
          line('Cause or threat', requirement.cause), line('Requirement', requirement.text),
          line('Mechanism', requirement.mechanism), line('Performance requirement', requirement.performance),
          line('Resource allocation', row.resource_requirement)
        ] });
      }
      for (const row of tables.consolidated_resource_requirements.filter((item) => item.controller_id === owner && item.resource_id === resource)) {
        records.push({ title: `Consolidated · ${row.code}`, lines: [row.requirement] });
      }
      for (const row of tables.requirement_interactions.filter((item) => item.controller_id === owner && item.resource_id === resource)) {
        const a = requirementDetails(tables, row.req_a_domain, row.req_a_id);
        const b = requirementDetails(tables, row.req_b_domain, row.req_b_id);
        records.push({ title: `${row.kind} · ${row.severity}`, lines: [
          `${a?.code ?? 'Unspecified'} ↔ ${b?.code ?? 'Unspecified'}`, line('Rationale', row.rationale),
          line('Resolution', row.resolution_notes)
        ] });
      }
      if (records.length) sections.push({ title: `${componentName(tables, owner)} · ${name}`, records });
    }
  }
  return { name: 'Performance & Conflict Report', project, sections };
}
