import { linkSignals } from './control-structure-checker';
import type { Row, Tables } from './stpa-schema';

type Component = Row<'components'>;
type Scenario = Pick<Row<'loss_scenario_requirements'>, 'category' | 'cause' | 'recommendation' |
  'causal_component_id' | 'source_component_id' | 'target_component_id'> & { pattern: string; variant: string };

type Template = [string, (subject: string) => string, (subject: string) => string];
const maintenance = (subject: string) => `Verify ${subject} remains reliable and schedule periodic maintenance.`;
const review = (subject: string) => `Review and test ${subject} after a change to the system.`;

const patterns: Record<string, [Scenario['category'], Template[]]> = {
  Algorithm: ['unsafe_controller_behavior', [
    ['incorrect', (s) => `${s} computes an incorrect action.`, review],
    ['ineffective', (s) => `${s} is ineffective after changes to the controlled process.`, review],
    ['updated', (s) => `${s} was updated incorrectly.`, review]
  ]],
  Process_model: ['unsafe_controller_behavior', [
    ['wrong', (s) => `${s} does not represent the current state of the controlled process.`,
      (s) => `Verify ${s} against observed process state and keep it current.`]
  ]],
  Controller: ['unsafe_controller_behavior', [
    ['failure', (s) => `${s} fails to send a control action or receive feedback.`, review]
  ]],
  Sensor: ['inadequate_feedback', [
    ['delayed', (s) => `${s} reports the state too late.`, (s) => `Set and verify the maximum feedback delay for ${s}.`],
    ['wrong', (s) => `${s} reports the wrong process state.`, (s) => `Verify accuracy and calibration of ${s}.`],
    ['missing', (s) => `${s} does not report the process state.`, (s) => `Detect missing feedback from ${s} and define a safe response.`],
    ['failure', (s) => `${s} fails to perform its monitoring function.`, maintenance]
  ]],
  Feedback_of_CP: ['inadequate_feedback', [
    ['inadequate', (s) => `Feedback from ${s} is insufficient to establish the process state.`,
      (s) => `Identify and verify the feedback needed from ${s} to establish the process state.`],
    ['missing', (s) => `Feedback from ${s} is missing.`, (s) => `Detect loss of feedback from ${s} and define a safe response.`],
    ['delayed', (s) => `Feedback from ${s} arrives too late.`, (s) => `Verify feedback from ${s} meets its deadline.`]
  ]],
  Feedback_of_controller: ['inadequate_feedback', [
    ['delayed', (s) => `Feedback from ${s} is delayed.`, (s) => `Verify feedback from ${s} meets its deadline.`],
    ['missing', (s) => `Feedback from ${s} is missing.`, (s) => `Detect and safely handle missing feedback from ${s}.`]
  ]],
  'External-information-received': ['inadequate_feedback', [
    ['wrong', (s) => `Incorrect external information arrives from ${s}.`, (s) => `Validate external information from ${s} before use.`],
    ['missing', (s) => `External information expected from ${s} does not arrive.`,
      (s) => `Detect missing information from ${s} and define a safe response.`]
  ]],
  Actuator: ['control_path', [
    ['delayed', (s) => `${s} enforces the issued action too late.`, maintenance],
    ['executed', (s) => `${s} performs an action that was not issued.`, maintenance],
    ['not-executed', (s) => `${s} receives or is expected to receive the action but does not enforce it.`, maintenance],
    ['failure', (s) => `${s} fails to perform its function.`, review]
  ]],
  Control_action_actuator: ['control_path', [
    ['missing', (s) => `The issued action is missing at ${s}.`, (s) => `Verify that control actions arrive at ${s}; detect an absent action.`],
    ['inappropriate', (s) => `An inappropriate action reaches ${s}.`,
      (s) => `Verify action applicability against the process state before sending it to ${s}.`]
  ]],
  Control_action_CP: ['control_path', [
    ['missing', (s) => `An expected direct control action is missing at ${s}.`,
      (s) => `Detect missing direct control actions at ${s}.`],
    ['inappropriate', (s) => `An action sent directly to ${s} is inappropriate for its state.`,
      (s) => `Verify the action against the current state of ${s}.`]
  ]],
  Control_action_HLC_CP: ['control_path', [
    ['conflicting', (s) => `Higher- and lower-level controllers issue conflicting actions to ${s}.`,
      (s) => `Resolve controller precedence for conflicting commands to ${s}.`]
  ]],
  Control_action_HLC_controller: ['control_path', [
    ['inappropriate', (s) => `An action sent to subordinate controller ${s} is inappropriate.`,
      (s) => `Validate supervisory actions against the operating context of ${s}.`],
    ['missing', (s) => `An expected supervisory action is missing at ${s}.`,
      (s) => `Detect missing supervisory actions at ${s}.`],
    ['conflicting', (s) => `Supervisory actions at ${s} conflict with other control actions.`,
      (s) => `Specify how ${s} identifies and resolves conflicting control actions.`]
  ]],
  Environmental_disturbances: ['controlled_process_factors', [
    ['unidentified-disturbance', (s) => `An unidentified environmental disturbance affects ${s}.`,
      (s) => `Identify disturbances affecting ${s} and verify that the process remains within its operating limits.`]
  ]],
  Input: ['controlled_process_factors', [
    ['missing', (s) => `A required input to ${s} is missing.`, (s) => `Detect missing inputs to ${s} and define a safe response.`],
    ['wrong', (s) => `${s} receives incorrect input.`, (s) => `Validate the inputs to ${s} before they affect the process.`]
  ]]
};

export function generateScenarios(data: Tables, uca: Row<'ucas'>): Scenario[] {
  if (!uca.is_hazardous) return [];
  const components = new Map(data.components.map((row) => [row.id, row]));
  const controller = components.get(uca.controller_id);
  if (!controller) return [];
  const action = data.control_actions.find((row) => row.id === uca.control_action_id);
  const result: Scenario[] = [];
  function add(pattern: string, subject: Component, source: Component, target: Component, context = '') {
    const [category, variants] = patterns[pattern];
    for (const [variant, cause, recommendation] of variants) {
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
        controlled_process: 'Feedback_of_CP', external_system: 'External-information-received' }[source.kind as 'sensor'];
      const context = signals.variables.length ? ` Feedback: ${signals.variables.map((item) => item.name).join(', ')}.` : '';
      if (pattern && (source.kind !== 'controller' || signals.variables.length)) add(pattern, source, source, controller, context);
      if (source.kind === 'controlled_process') affectedProcesses.set(source.id, source);
    }
    if (source.id !== controller.id) continue;
    const relevant = signals.actions.some((item) => item.id === action?.id);
    const context = action ? ` Control action: ${action.name}.` : '';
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
