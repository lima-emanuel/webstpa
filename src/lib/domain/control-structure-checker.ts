import { readable } from './uca-matrix';
import type { Row, Tables } from './stpa-schema';

export const topKinds = ['controller', 'controlled_process', 'actuator', 'sensor', 'external_system'] as const;
type Kind = Row<'components'>['kind'];
const linkTargets: Record<typeof topKinds[number], Kind[]> = {
  controller: ['actuator', 'controlled_process', 'controller', 'external_system'],
  actuator: ['controlled_process'],
  controlled_process: ['sensor', 'controller'],
  sensor: ['controller'],
  external_system: ['controller']
};
export const systemComponent = (row: Row<'components'>) => topKinds.some((kind) => kind === row.kind);
export const eligibleController = (row: Row<'components'>) =>
  row.kind === 'controller' && !row.is_external && !row.is_human;
export const allowedLink = (source: Row<'components'>, target: Row<'components'>) =>
  source.id !== target.id && (linkTargets[source.kind as keyof typeof linkTargets] ?? []).includes(target.kind);

export function linkSignals(data: Tables, id: string) {
  const actions = new Set(data.link_control_actions.filter((row) => row.link_id === id).map((row) => row.control_action_id));
  const variables = new Set(data.link_variables.filter((row) => row.link_id === id).map((row) => row.variable_id));
  return {
    actions: data.control_actions.filter((row) => actions.has(row.id)),
    variables: data.process_variables.filter((row) => variables.has(row.id))
  };
}
export function linkKind(data: Tables, link: Row<'component_links'>) {
  const signals = linkSignals(data, link.id);
  if (signals.actions.length || signals.variables.length) return 'signal';
  const source = data.components.find((row) => row.id === link.source_id)?.kind;
  const target = data.components.find((row) => row.id === link.target_id)?.kind;
  return (source === 'actuator' && target === 'controlled_process') ||
    (source === 'controlled_process' && target === 'sensor') ? 'physical' : 'empty';
}
export function checkStructure(data: Tables) {
  const messages: string[] = [];
  for (const component of data.components.filter(systemComponent)) {
    const inbound = data.component_links.filter((link) => link.target_id === component.id);
    const outbound = data.component_links.filter((link) => link.source_id === component.id);
    if (!inbound.length) messages.push(`${component.name}: no incoming link.`);
    if (!outbound.length) messages.push(`${component.name}: no outgoing link.`);
    if (component.kind !== 'controller') continue;
    if (!data.control_actions.some((action) => action.controller_id === component.id)) {
      messages.push(`${component.name}: no control action defined.`);
    }
    if (!inbound.some((link) => data.link_variables.some((item) => item.link_id === link.id))) {
      messages.push(`${component.name}: no feedback variable on an incoming link.`);
    }
    for (const variable of data.process_variables.filter((item) => item.component_id === component.id)) {
      if (data.variable_values.filter((item) => item.variable_id === variable.id).length < 2) {
        messages.push(`${component.name} / ${variable.name}: needs at least two discrete values.`);
      }
    }
    for (const responsibility of data.responsibilities.filter((item) => item.controller_id === component.id)) {
      if (!data.responsibility_constraints.some((item) => item.responsibility_id === responsibility.id)) {
        messages.push(`${component.name} / ${responsibility.code}: not linked to a system safety constraint.`);
      }
    }
  }
  for (const link of data.component_links) {
    if (linkKind(data, link) === 'empty') messages.push(`${linkLabel(data, link)}: no control actions or variables assigned.`);
  }
  return messages;
}
export function componentName(data: Tables, id: string | null) {
  return data.components.find((row) => row.id === id)?.name ?? 'Unspecified';
}
export function linkLabel(data: Tables, link: Row<'component_links'>) {
  return `${componentName(data, link.source_id)} → ${componentName(data, link.target_id)}`;
}

export const subcomponents = {
  controller: ['algorithm', 'process_model'],
  controlled_process: ['input', 'output', 'environmental_disturbance']
} as const;
export function childName(name: string, kind: Kind) {
  const suffix = { algorithm: 'Algorithm/Logic', process_model: 'Process Model', input: 'Input',
    output: 'Output', environmental_disturbance: 'Environmental Disturbances' }[kind as 'algorithm'];
  return `${name} ${suffix ?? readable(kind)}`;
}
