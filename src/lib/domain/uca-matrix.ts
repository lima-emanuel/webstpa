import { ucaTypes, type Row, type Tables } from './stpa-schema';

export const matrixLimit = 2_000;
export type UcaType = typeof ucaTypes[number];
export type Context = Record<string, string>;

const inversions: Record<UcaType, string> = {
  not_provided: 'shall provide',
  provided: 'shall not provide',
  provided_too_early: 'shall not provide too early',
  provided_too_late: 'shall not provide too late',
  provided_in_wrong_order: 'shall not provide in wrong order',
  applied_too_long: 'shall not provide too long',
  stopped_too_soon: 'shall not stop too soon'
};
const unsafePhrases: Record<UcaType, (action: string) => string> = {
  not_provided: (action) => `does not provide ${action}`,
  provided: (action) => `provides ${action}`,
  provided_too_early: (action) => `provides ${action} too early`,
  provided_too_late: (action) => `provides ${action} too late`,
  provided_in_wrong_order: (action) => `provides ${action} in the wrong order`,
  applied_too_long: (action) => `applies ${action} too long`,
  stopped_too_soon: (action) => `stops ${action} too soon`
};
export function controllerConstraintCodes(data: Tables) {
  return new Map(data.ucas.filter((row) => row.is_hazardous)
    .sort((a, b) => a.sort_order - b.sort_order || a.id.localeCompare(b.id))
    .map((row, index) => [row.id, `SC-${index + 1}`]));
}
export const readable = (value: string) => value.replaceAll('_', ' ');
export const contextPhrase = (conditions: Row<'uca_context_conditions'>[], data: Tables) =>
  conditions.length ? `when ${conditions.map(({ variable_id, value_id }) =>
    `${data.process_variables.find((row) => row.id === variable_id)?.name ?? 'Variable'} is ${data.variable_values.find((row) => row.id === value_id)?.value ?? 'unknown'}`
  ).join(', ')}` : 'in any context';

export function ucaText(row: Row<'ucas'>, data: Tables, constraint = false) {
  const controller = data.components.find((item) => item.id === row.controller_id)?.name ?? 'Controller';
  const action = data.control_actions.find((item) => item.id === row.control_action_id)?.name ?? 'the action';
  const context = contextPhrase(data.uca_context_conditions.filter((item) => item.uca_id === row.id), data);
  if (constraint) return row.safety_constraint_override || `${controller} ${inversions[row.uca_type]} ${action} ${context}.`;
  const links = new Set(data.uca_hazards.filter((item) => item.uca_id === row.id).map((item) => item.hazard_id));
  const codes = data.hazards.filter((item) => links.has(item.id)).map((item) => item.code);
  return `${controller} ${unsafePhrases[row.uca_type](action)} ${context}.${codes.length ? ` [${codes.join(', ')}]` : ''}`;
}

export function contextVariables(data: Tables, controllerId: string) {
  const components = new Set([controllerId, ...data.components
    .filter((component) => component.kind === 'controlled_process' ||
      (component.kind === 'external_system' && component.parent_id === controllerId))
    .map((component) => component.id)]);
  const values = new Map<string, Row<'variable_values'>[]>();
  for (const row of data.variable_values) {
    const rows = values.get(row.variable_id) ?? [];
    rows.push(row);
    values.set(row.variable_id, rows);
  }
  return data.process_variables.filter((variable) => components.has(variable.component_id) && values.has(variable.id))
    .map((variable) => ({
      ...variable, values: values.get(variable.id)!.sort((a, b) => a.sort_order - b.sort_order || a.id.localeCompare(b.id))
    }));
}

export interface MatrixRequest {
  controllerId: string;
  actionId: string;
  filters: Context;
  page: number;
}

type ContextVariables = ReturnType<typeof contextVariables>;

export function validContextFilters(variables: ContextVariables, filters: Context): Context {
  return Object.fromEntries(variables
    .filter(({ id, values }) => values.some((value) => value.id === filters[id]))
    .map(({ id }) => [id, filters[id]]));
}

export function isCompleteContext(variables: ContextVariables, context: Context) {
  return Object.keys(context).length === variables.length &&
    variables.every(({ id, values }) => values.some((value) => value.id === context[id]));
}

export function markContexts(data: Tables) {
  const contexts = new Map<string, Context>();
  for (const { uca_id, variable_id, value_id } of data.uca_context_conditions) {
    const context = contexts.get(uca_id) ?? {};
    context[variable_id] = value_id;
    contexts.set(uca_id, context);
  }
  return contexts;
}

export function sameContext(first: Context, second: Context) {
  const entries = Object.entries(first);
  return entries.length === Object.keys(second).length && entries.every(([id, value]) => second[id] === value);
}

export function computeMatrix(data: Tables, { controllerId, actionId, filters, page }: MatrixRequest) {
  const controller = data.components.find((item) => item.id === controllerId);
  if (controller?.kind !== 'controller' || controller.is_external ||
      !data.control_actions.some((item) => item.id === actionId && item.controller_id === controllerId)) {
    throw new Error('Choose an internal controller and one of its control actions.');
  }
  const variables = contextVariables(data, controllerId);
  const choices = variables.map(({ id, values }) => {
    const selected = values.find((value) => value.id === filters[id]);
    return selected ? [selected] : values;
  });
  const total = choices.reduce((size, items) => size * BigInt(items.length), 1n);
  const guarded = total > matrixLimit;
  const pageSize = guarded ? 200 : matrixLimit;
  const maxPage = total ? (total - 1n) / BigInt(pageSize) : 0n;
  const requested = BigInt(Math.max(0, Math.min(Number.MAX_SAFE_INTEGER, Math.trunc(page) || 0)));
  const currentPage = requested > maxPage ? maxPage : requested;
  const marked = data.ucas.filter((item) => item.controller_id === controllerId && item.control_action_id === actionId);
  const contexts = markContexts(data);
  const cellsByType = ucaTypes.map((type) => marked.filter((row) => row.uca_type === type)
    .map((row) => ({ ...row, context: contexts.get(row.id) ?? {} }))
    .filter((row) => row.origin === 'rule' || isCompleteContext(variables, row.context))
    .map((row) => ({ ...row, conditions: Object.entries(row.context) })));
  const rows = [];
  for (let offset = 0; offset < pageSize; offset++) {
    let value = currentPage * BigInt(pageSize) + BigInt(offset);
    if (value >= total) break;
    const context: Context = {};
    for (let i = variables.length - 1; i >= 0; i--) {
      const length = BigInt(choices[i].length);
      context[variables[i].id] = choices[i][Number(value % length)].id;
      value /= length;
    }
    const cells = cellsByType.map((records) => {
      const matches = records.filter((row) =>
        row.conditions.every(([id, value]) => context[id] === value));
      return {
        marks: matches.map(({ id, code, is_hazardous }) => ({ id, code, is_hazardous })),
        contradiction: matches.some((row) => row.origin === 'rule' && row.is_hazardous === 1) &&
          matches.some((row) => row.origin === 'cell' && row.is_hazardous === 0)
      };
    });
    rows.push({ context, cells });
  }
  return {
    variables, rows, total: total.toString(), guarded, page: Number(currentPage),
    hasNext: currentPage < maxPage && currentPage < BigInt(Number.MAX_SAFE_INTEGER)
  };
}
