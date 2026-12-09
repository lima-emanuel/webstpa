import { getMessages } from '../i18n/catalog';
import type { DomainMessages, Locale } from '../i18n/types';
import { linkSignals } from './control-structure-checker';
import type { Row, Tables } from './stpa-schema';

type Component = Row<'components'>;
type Scenario = Pick<Row<'loss_scenario_requirements'>, 'category' | 'cause' | 'recommendation' |
  'causal_component_id' | 'source_component_id' | 'target_component_id'> & { pattern: string; variant: string };

type Pattern = keyof DomainMessages['scenarios']['patterns'];
const categories: Record<Pattern, Scenario['category']> = {
  Algorithm: 'unsafe_controller_behavior',
  Process_model: 'unsafe_controller_behavior',
  Controller: 'unsafe_controller_behavior',
  Sensor: 'inadequate_feedback',
  Feedback_of_CP: 'inadequate_feedback',
  Feedback_of_controller: 'inadequate_feedback',
  'External-information-received': 'inadequate_feedback',
  Actuator: 'control_path',
  Control_action_actuator: 'control_path',
  Control_action_CP: 'control_path',
  Control_action_HLC_CP: 'control_path',
  Control_action_HLC_controller: 'control_path',
  Environmental_disturbances: 'controlled_process_factors',
  Input: 'controlled_process_factors'
};

export function generateScenarios(data: Tables, uca: Row<'ucas'>, locale: Locale = 'en'): Scenario[] {
  if (!uca.is_hazardous) return [];
  const components = new Map(data.components.map((row) => [row.id, row]));
  const controller = components.get(uca.controller_id);
  if (!controller) return [];
  const action = data.control_actions.find((row) => row.id === uca.control_action_id);
  const m = getMessages(locale).domain.scenarios;
  const result: Scenario[] = [];
  function add(pattern: Pattern, subject: Component, source: Component, target: Component, context = '') {
    const category = categories[pattern];
    for (const [variant, cause, recommendation] of m.patterns[pattern]) {
      result.push({ pattern, variant, category, cause: `${cause(subject.name)}${context}`,
        recommendation: recommendation(subject.name),
        causal_component_id: subject.id, source_component_id: source.id, target_component_id: target.id });
    }
  }

  add('Controller', controller, controller, controller);
  for (const child of data.components.filter((row) => row.parent_id === controller.id)) {
    if (child.kind === 'algorithm') add('Algorithm', child, child, controller);
    if (child.kind === 'process_model') add('Process_model', child, child, controller);
  }

  const affectedProcesses = new Map<string, Component>();
  const subordinate = new Set<string>();
  for (const link of data.component_links) {
    const source = components.get(link.source_id);
    const target = components.get(link.target_id);
    if (!source || !target) continue;
    const signals = linkSignals(data, link.id);
    if (target.id === controller.id) {
      const pattern = { sensor: 'Sensor', controller: 'Feedback_of_controller',
        controlled_process: 'Feedback_of_CP', external_system: 'External-information-received' } as const;
      const feedbackPattern = pattern[source.kind as keyof typeof pattern];
      const context = signals.variables.length ? m.feedback(signals.variables.map((item) => item.name).join(', ')) : '';
      if (feedbackPattern && (source.kind !== 'controller' || signals.variables.length)) add(feedbackPattern, source, source, controller, context);
      if (source.kind === 'controlled_process') affectedProcesses.set(source.id, source);
    }
    if (source.id !== controller.id) continue;
    const relevant = signals.actions.some((item) => item.id === action?.id);
    const context = action ? m.action(action.name) : '';
    if (target.kind === 'controlled_process') {
      affectedProcesses.set(target.id, target);
      if (relevant) add('Control_action_CP', target, controller, target, context);
    }
    if (target.kind === 'actuator') {
      if (relevant || !signals.actions.length) add('Actuator', target, controller, target, context);
      if (relevant) add('Control_action_actuator', target, controller, target, context);
      for (const downstream of data.component_links.filter((item) => item.source_id === target.id)) {
        const process = components.get(downstream.target_id);
        if (process?.kind === 'controlled_process') affectedProcesses.set(process.id, process);
      }
    }
    if (target.kind === 'controller' && signals.actions.length) {
      subordinate.add(target.id);
      if (relevant) add('Control_action_HLC_controller', target, controller, target, context);
    }
  }

  const subordinateOutputs = new Set(data.component_links
    .filter((link) => subordinate.has(link.source_id)).map((link) => link.target_id));
  const subordinateActuators = new Set([...subordinateOutputs].filter((id) => components.get(id)?.kind === 'actuator'));
  for (const link of data.component_links) {
    if (subordinateActuators.has(link.source_id) && components.get(link.target_id)?.kind === 'controlled_process') {
      subordinateOutputs.add(link.target_id);
    }
  }
  for (const process of affectedProcesses.values()) {
    for (const child of data.components.filter((row) => row.parent_id === process.id)) {
      if (child.kind === 'input') add('Input', child, child, process);
      if (child.kind === 'environmental_disturbance') add('Environmental_disturbances', child, child, process);
    }
    if (subordinateOutputs.has(process.id)) {
      add('Control_action_HLC_CP', process, controller, process);
    }
  }
  return result;
}
