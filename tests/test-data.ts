import { uuidv7 } from 'uuidv7';
import { emptyProject, type Row } from '../src/lib/domain/stpa-schema';

export const stamp = '2026-01-01T00:00:00.000Z';

export function sampleProject() {
  const id = uuidv7();
  const file = emptyProject({ id, name: 'Test analysis', description: 'An example analysis', created_at: stamp, updated_at: stamp });
  const data = file.tables;
  function component(name: string, kind: Row<'components'>['kind'], parent_id: string | null = null) {
    const row: Row<'components'> = { id: uuidv7(), project_id: id, name, kind, parent_id, description: '',
      is_external: kind === 'external_system' ? 1 : 0, is_human: 0,
      dfd_kind: kind === 'external_system' ? 'external_entity' : 'process', ui_json: '{}' };
    data.components.push(row);
    return row;
  }
  const controller = component('Controller', 'controller');
  const secondary = component('Secondary', 'controller');
  const process = component('Process', 'controlled_process');
  const actuator = component('Actuator', 'actuator');
  const sensor = component('Sensor', 'sensor');
  const external = component('External', 'external_system', controller.id);
  component('Logic', 'algorithm', controller.id);
  component('Model', 'process_model', controller.id);
  component('Supply', 'input', process.id);
  component('External conditions', 'environmental_disturbance', process.id);
  function link(source: Row<'components'>, target: Row<'components'>) {
    const row: Row<'component_links'> = { id: uuidv7(), project_id: id, source_id: source.id, target_id: target.id,
      is_trust_boundary: 0, dfd_kind: 'data_flow', label: '', ui_json: '{}' };
    data.component_links.push(row);
    return row;
  }
  const action = { id: uuidv7(), project_id: id, controller_id: controller.id, name: 'Open valve', description: '' };
  data.control_actions.push(action);
  const toActuator = link(controller, actuator);
  const toProcess = link(controller, process);
  const toController = link(controller, secondary);
  for (const entry of [toActuator, toProcess, toController]) {
    data.link_control_actions.push({ link_id: entry.id, control_action_id: action.id });
  }
  link(actuator, process);
  link(process, sensor);
  link(secondary, process);
  const feedback = [link(sensor, controller), link(process, controller), link(secondary, controller), link(external, controller)];
  const variable = { id: uuidv7(), project_id: id, component_id: controller.id, name: 'State' };
  const on = { id: uuidv7(), variable_id: variable.id, sort_order: 1, value: 'On' };
  const off = { id: uuidv7(), variable_id: variable.id, sort_order: 2, value: 'Off' };
  data.process_variables.push(variable);
  data.variable_values.push(on, off);
  for (const entry of feedback) data.link_variables.push({ link_id: entry.id, variable_id: variable.id });
  const loss = { id: uuidv7(), project_id: id, sort_order: 1, code: 'L-1', description: 'Loss of service' };
  const hazard = { id: uuidv7(), project_id: id, sort_order: 1, code: 'H-1', description: 'Wrong valve state' };
  data.losses.push(loss);
  data.hazards.push(hazard);
  data.hazard_losses.push({ hazard_id: hazard.id, loss_id: loss.id });
  const uca: Row<'ucas'> = {
    id: uuidv7(), project_id: id, controller_id: controller.id, control_action_id: action.id,
    origin: 'rule', is_hazardous: 1, uca_type: 'not_provided', sort_order: 1, code: 'UCA_R-1',
    description: '', safety_constraint_override: null
  };
  data.ucas.push(uca);
  data.uca_hazards.push({ uca_id: uca.id, hazard_id: hazard.id });
  return { file, data, controller, action, uca, toActuator, feedback, variable, on, off, loss, hazard };
}
