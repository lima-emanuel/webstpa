import { requirementTables, type Row, type Tables } from './stpa-schema';

export type Allocation = Row<'resource_requirement_allocations'>;
export type Domain = Allocation['domain'];
export type RequirementDomain = keyof typeof requirementTables;
export type Resource = Allocation['resource_id'];

export const domainNames: Record<RequirementDomain, string> = {
  safety: 'Safety', security: 'Security', business: 'Business', consolidated_resource: 'Consolidated'
};
export const allocationRefs = {
  safety: 'safety_requirement_id', security: 'stride_requirement_id', business: 'business_requirement_id'
} as const;

export function requirementDetails(data: Tables, domain: RequirementDomain, id: string) {
  const row = data[requirementTables[domain]].find((item) => item.id === id);
  if (!row) return;
  return {
    id, domain, code: row.code, text: 'recommendation' in row ? row.recommendation : row.requirement,
    cause: 'cause' in row ? row.cause : 'threat_description' in row ? row.threat_description : '',
    mechanism: 'mechanism' in row ? row.mechanism : '',
    performance: 'performance_req' in row ? row.performance_req : ''
  };
}

export function candidates(data: Tables, domain: Domain, controllerId: string, timingOnly: boolean, priority: string) {
  if (domain === 'safety') {
    const ids = new Set(data.ucas.filter((row) => !timingOnly ||
      ['not_provided', 'provided_too_early', 'stopped_too_soon'].includes(row.uca_type)).map((row) => row.id));
    return data.loss_scenario_requirements.filter((row) => row.controller_id === controllerId && ids.has(row.uca_id));
  }
  if (domain === 'business') return data.business_requirements.filter((row) => row.controller_id === controllerId);
  const linkIds = new Set(data.component_links.filter((row) => row.source_id === controllerId || row.target_id === controllerId).map((row) => row.id));
  const imports = new Set(data.stride_requirement_imports.filter((row) => linkIds.has(row.link_id)).map((row) => row.stride_requirement_id));
  return data.stride_requirements.filter((row) => (linkIds.has(row.link_id) || imports.has(row.id)) && (!priority || row.priority === priority));
}
