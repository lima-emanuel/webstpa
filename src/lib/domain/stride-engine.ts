import { componentName, eligibleController, linkKind, linkLabel, linkSignals } from './control-structure-checker';
import type { Row, Tables } from './stpa-schema';

export type ThreatCategory = Row<'stride_requirements'>['stride_category'];
export type Dfd = Row<'stride_requirements'>['dfd_kind'];
export const categoryNames: Record<ThreatCategory, string> = {
  S: 'Spoofing', T: 'Tampering', R: 'Repudiation', I: 'Information disclosure',
  D: 'Denial of service', E: 'Elevation of privilege'
};
export const categoriesByDfd: Record<Dfd, ThreatCategory[]> = {
  external_entity: ['S', 'R'],
  data_flow: ['T', 'I', 'D'],
  process: ['S', 'T', 'R', 'I', 'D', 'E'],
  data_store: ['T', 'R', 'I', 'D']
};
export const controls: Record<ThreatCategory, string[]> = {
  S: ['Authentication', 'Protect secrets', 'Authenticated channel'],
  T: ['Authenticated encryption', 'Digital signatures', 'Integrity checks', 'Input validation', 'Tamper-resistant protocols'],
  R: ['Audit trail', 'Digital signatures', 'Protected logs', 'Receipt confirmation', 'Timestamps'],
  I: ['Authorization', 'Encryption', 'Privacy protections', 'Secret management'],
  D: ['Authentication', 'Authorization', 'Filtering', 'Rate limiting', 'Replication', 'Throttling'],
  E: ['Restrict inputs', 'Role-based access control', 'Least privilege', 'Source authentication', 'Strong credentials']
};
const exposure: Record<ThreatCategory, (subject: string, other: string, signal: string) => string> = {
  S: (subject, other) => `An unverified identity can be mistaken for ${subject}, granting unauthorized trust at ${other}.`,
  T: (subject, _, signal) => `${subject} may accept or produce unauthorized changes to ${signal}.`,
  R: (subject, _, signal) => `${subject} may dispute its participation in an exchange of ${signal} without an auditable record.`,
  I: (subject, _, signal) => `${signal} associated with ${subject} may be disclosed to an unauthorized party.`,
  D: (subject, _, signal) => `An interruption at ${subject} could make ${signal} unavailable when required.`,
  E: (subject, other) => `Insufficient privilege separation at ${subject} could allow unauthorized operations affecting ${other}.`
};
export function allowedDfd(component: Row<'components'>): Exclude<Dfd, 'data_flow'>[] {
  if (component.is_human) return [];
  if (component.kind === 'controller') return ['data_store', 'external_entity', 'process'];
  if (component.kind === 'external_system') return ['external_entity'];
  return ['controlled_process', 'sensor', 'actuator'].includes(component.kind) ? ['data_store', 'process'] : [];
}
export function strideLinks(data: Tables, controllerId?: string) {
  const eligible = new Set(data.components.filter(eligibleController)
    .filter((row) => !controllerId || row.id === controllerId).map((row) => row.id));
  const nonHuman = new Set(data.components.filter((row) => !row.is_human).map((row) => row.id));
  return data.component_links.filter((row) => nonHuman.has(row.source_id) && nonHuman.has(row.target_id) &&
    (eligible.has(row.source_id) || eligible.has(row.target_id)) && linkKind(data, row) === 'signal');
}

export function sharedRequirementMessage(data: Tables, requirementId: string, activeLinkId?: string) {
  const requirement = data.stride_requirements.find((row) => row.id === requirementId);
  if (!requirement) return;
  const imports = data.stride_requirement_imports.filter((row) => row.stride_requirement_id === requirementId);
  if (!imports.length) return;
  const links = new Set([requirement.link_id, ...imports.map((row) => row.link_id)]);
  links.delete(activeLinkId ?? '');
  const names = data.component_links.filter((link) => links.has(link.id)).map((link) => linkLabel(data, link)).join('; ');
  const action = activeLinkId === requirement.link_id ? 'Edits and deletion' : 'Edits';
  return `This requirement is shared. ${action} will also affect: ${names}.`;
}

export function generateThreats(data: Tables, link: Row<'component_links'>) {
  if (!strideLinks(data).some((row) => row.id === link.id)) return [];
  const signals = linkSignals(data, link.id);
  const signal = [...signals.actions, ...signals.variables].map((row) => row.name).join(', ');
  const route = linkLabel(data, link);
  const source = componentName(data, link.source_id);
  const target = componentName(data, link.target_id);
  return (['source', 'link', 'target'] as const).flatMap((locus) => {
    const component = data.components.find((row) => row.id === (locus === 'source' ? link.source_id : link.target_id));
    const dfd: Dfd | null | undefined = locus === 'link' ? 'data_flow' : component?.dfd_kind;
    if (!dfd) return [];
    const subject = locus === 'link' ? `The ${route} data flow` : locus === 'source' ? source : target;
    const direction = { source: 'for data sent', target: 'for data received', link: 'for data in transit' }[locus];
    return categoriesByDfd[dfd].map((category) => ({
      locus, component_id: locus === 'link' ? null : component!.id, dfd_kind: dfd,
      stride_category: category, title: `${categoryNames[category]} — ${subject}`,
      threat_description: `${exposure[category](subject, locus === 'source' ? target : source, signal)} Context: ${signal} (${direction}).`,
      recommendation: `${subject} shall have ${controls[category].join(' or ')} ${direction}.`,
      controls_json: JSON.stringify(controls[category])
    }));
  });
}
