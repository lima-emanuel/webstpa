import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { uuidv7 } from 'uuidv7';
import { generateScenarios } from '../src/lib/domain/causal-scenarios';
import { checkStructure, childName, linkKind } from '../src/lib/domain/control-structure-checker';
import { copyProject, parseProject, stpaSchema, tables, ucaTypes } from '../src/lib/domain/stpa-schema';
import { categoriesByDfd, generateThreats, strideLinks } from '../src/lib/domain/stride-engine';
import { computeMatrix, contextVariables, isCompleteContext, markContexts, ucaText, validContextFilters } from '../src/lib/domain/uca-matrix';
import { sampleProject, sampleRequirements } from './test-data';

test('projects all seven rules and marks only the contradictory Rule/NH cells', () => {
  const { data, file, controller, action, uca, variable, on, off } = sampleProject();
  const rule = uca;
  data.ucas = ucaTypes.map((type, idx) => ({ ...rule, id: uuidv7(), code: `UCA_R-${idx + 1}`, uca_type: type }));
  const nh = { ...rule, id: uuidv7(), origin: 'cell' as const, is_hazardous: 0 as const, code: 'NH-1' };
  const exact = { ...rule, id: uuidv7(), origin: 'cell' as const, code: 'UCA_C-1' };
  data.ucas.push(nh, exact);
  data.uca_context_conditions.push(
    { uca_id: nh.id, variable_id: variable.id, value_id: on.id },
    { uca_id: exact.id, variable_id: variable.id, value_id: off.id }
  );
  const matrix = computeMatrix(data, { controllerId: controller.id, actionId: action.id, filters: {}, page: 0 });
  expect(matrix.rows).toHaveLength(2);
  expect(matrix.rows[0].cells).toHaveLength(7);
  expect(matrix.rows[0].cells.every((cell) => cell.marks.length >= 1)).toBe(true);
  const column = ucaTypes.indexOf('not_provided');
  expect(matrix.rows[0].cells[column]).toMatchObject({ contradiction: true });
  expect(matrix.rows[1].cells[column]).toMatchObject({ contradiction: false });
  expect(matrix.rows[1].cells[column].marks.some((row) => row.code === 'UCA_C-1')).toBe(true);
  expect(ucaText(rule, file.tables, true)).toContain('shall provide Open valve');
  for (const type of ucaTypes) {
    const phrasing = ucaText({ ...rule, uca_type: type }, data, true);
    expect(phrasing).toContain(type === 'not_provided' ? 'shall provide' : 'shall not');
  }
  expect(ucaText({ ...rule, safety_constraint_override: 'Explicit override' }, data, true)).toBe('Explicit override');
});

test('paginates large Cartesian products without materializing them', () => {
  const { data, file, controller, action, variable, on } = sampleProject();
  for (let i = 0; i < 14; i++) {
    const variableId = uuidv7();
    data.process_variables.push({ id: variableId, project_id: file.project.id, component_id: controller.id, name: `Variable ${i}` });
    data.variable_values.push({ id: uuidv7(), variable_id: variableId, sort_order: 1, value: 'a' },
      { id: uuidv7(), variable_id: variableId, sort_order: 2, value: 'b' });
  }
  const request = { controllerId: controller.id, actionId: action.id };
  const matrix = computeMatrix(data, { ...request, filters: {}, page: 1 });
  expect(matrix).toMatchObject({ guarded: true, total: '32768', page: 1, hasNext: true });
  expect(matrix.rows).toHaveLength(200);
  expect(computeMatrix(data, { ...request, page: 0, filters: { [variable.id]: on.id } }).total).toBe('16384');
});

test('ignores removed values and stale variable keys without losing valid matrix filters', () => {
  const { data, controller, action, variable, on, off } = sampleProject();
  const second = { ...variable, id: uuidv7() };
  const selected = { ...on, id: uuidv7(), variable_id: second.id };
  data.process_variables.push(second);
  data.variable_values.push(selected, { ...off, id: uuidv7(), variable_id: second.id });
  const filters = { [variable.id]: on.id, [second.id]: selected.id, [uuidv7()]: on.id };
  data.variable_values = data.variable_values.filter((row) => row.id !== on.id);
  expect(validContextFilters(contextVariables(data, controller.id), filters)).toEqual({ [second.id]: selected.id });
  const matrix = computeMatrix(data, { controllerId: controller.id, actionId: action.id, page: 3, filters });
  expect(matrix).toMatchObject({ total: '1', page: 0 });
  expect(matrix.rows[0].context).toEqual({ [variable.id]: off.id, [second.id]: selected.id });
});

test('detects an old exact cell mark and never widens it into newly valid contexts', () => {
  const { data, controller, action, uca, variable, on } = sampleProject();
  const cell = { ...uca, id: uuidv7(), code: 'NH-1', origin: 'cell' as const, is_hazardous: 0 as const };
  const second = { ...variable, id: uuidv7() };
  data.ucas.push(cell);
  data.uca_context_conditions.push({ uca_id: cell.id, variable_id: variable.id, value_id: on.id });
  data.process_variables.push(second);
  const request = { controllerId: controller.id, actionId: action.id, page: 0, filters: {} };
  const column = ucaTypes.indexOf(uca.uca_type);
  expect(computeMatrix(data, request).rows[0].cells[column].contradiction).toBe(true);
  const value = { ...on, id: uuidv7(), variable_id: second.id };
  data.variable_values.push(value);
  expect(isCompleteContext(contextVariables(data, controller.id), markContexts(data).get(cell.id)!)).toBe(false);
  expect(computeMatrix(data, request).rows[0].cells[column]).toEqual({
    marks: [{ id: uca.id, code: uca.code, is_hazardous: 1 }], contradiction: false
  });
  data.uca_context_conditions.push({ uca_id: cell.id, variable_id: second.id, value_id: value.id });
  expect(computeMatrix(data, request).rows[0].cells[column].contradiction).toBe(true);
});

test('lowers all fourteen structural patterns and fixes the actuator control action branch', () => {
  const { data, uca } = sampleProject();
  const rows = generateScenarios(data, uca);
  expect(new Set(rows.map((row) => row.pattern))).toEqual(new Set([
    'Algorithm', 'Process_model', 'Controller', 'Sensor', 'Feedback_of_CP', 'Feedback_of_controller',
    'External-information-received', 'Actuator', 'Control_action_actuator', 'Control_action_CP',
    'Control_action_HLC_CP', 'Control_action_HLC_controller', 'Environmental_disturbances', 'Input'
  ]));
  expect(new Set(rows.map((row) => row.category)).size).toBe(4);
  expect(rows.filter((row) => row.pattern === 'Control_action_actuator').map((row) => row.variant)).toEqual(['missing', 'inappropriate']);
  expect(rows.every((row) => row.cause && row.recommendation)).toBe(true);
});

test('detects conflicting actions through a subordinate actuator only in the forward direction', () => {
  const { data, controller, toActuator, uca } = sampleProject();
  const secondary = data.components.find((row) => row.name === 'Secondary')!;
  const process = data.components.find((row) => row.kind === 'controlled_process')!;
  const route = data.component_links.find((row) => row.source_id === secondary.id && row.target_id === process.id)!;
  route.target_id = toActuator.target_id;
  const patterns = () => generateScenarios(data, uca).filter((row) => row.pattern === 'Control_action_HLC_CP');
  expect(patterns()).toMatchObject([{ variant: 'conflicting', source_component_id: controller.id, target_component_id: process.id }]);
  [route.source_id, route.target_id] = [route.target_id, route.source_id];
  expect(patterns()).toEqual([]);
});

test('scopes STRIDE to signal-carrying links and generates context for every applicable locus', () => {
  const { data, feedback, toActuator } = sampleProject();
  expect(data.component_links.filter((row) => linkKind(data, row) === 'physical')).toHaveLength(2);
  expect(strideLinks(data)).not.toContain(data.component_links.find((row) => linkKind(data, row) === 'physical'));
  expect(checkStructure(data)).toContain('Secondary: no control action defined.');
  const threats = generateThreats(data, toActuator);
  expect(threats).toHaveLength(15);
  expect(threats.every((row) => row.threat_description.includes('Open valve'))).toBe(true);
  expect(threats.filter((row) => row.locus === 'link').map((row) => row.stride_category)).toEqual(categoriesByDfd.data_flow);
  const external = generateThreats(data, feedback[3]);
  expect(external.filter((row) => row.locus === 'source').map((row) => row.stride_category)).toEqual(categoriesByDfd.external_entity);
});

test('generates all seven unsafe actions and controller constraints in Brazilian Portuguese', () => {
  const { data, uca, action, variable, on } = sampleProject();
  action.name = 'a abertura da válvula';
  data.uca_context_conditions = [{ uca_id: uca.id, variable_id: variable.id, value_id: on.id }];
  const phrases = [
    ['fornece a abertura da válvula na ordem incorreta', 'não deve fornecer a abertura da válvula na ordem incorreta'],
    ['fornece a abertura da válvula cedo demais', 'não deve fornecer a abertura da válvula cedo demais'],
    ['fornece a abertura da válvula tarde demais', 'não deve fornecer a abertura da válvula tarde demais'],
    ['não fornece a abertura da válvula', 'deve fornecer a abertura da válvula'],
    ['fornece a abertura da válvula', 'não deve fornecer a abertura da válvula'],
    ['aplica a abertura da válvula por tempo excessivo', 'não deve aplicar a abertura da válvula por tempo excessivo'],
    ['interrompe a abertura da válvula cedo demais', 'não deve interromper a abertura da válvula cedo demais']
  ];
  ucaTypes.forEach((uca_type, index) => {
    const mark = { ...uca, uca_type };
    expect(ucaText(mark, data, false, 'pt-BR')).toContain(` ${phrases[index][0]} quando `);
    expect(ucaText(mark, data, true, 'pt-BR')).toContain(` ${phrases[index][1]} quando `);
  });
  expect(ucaText({ ...uca, safety_constraint_override: 'Custom text' }, data, true, 'pt-BR')).toBe('Custom text');
});

test('translates the analysis templates without changing pattern identities, endpoints, or user text', () => {
  const { data, uca, toActuator } = sampleProject();
  const scenarios = generateScenarios(data, uca, 'pt-BR');
  const english = generateScenarios(data, uca);
  expect(new Set(scenarios.map((row) => row.pattern)).size).toBe(14);
  scenarios.forEach((row, index) => {
    expect(row).toEqual({ ...english[index], cause: row.cause, recommendation: row.recommendation });
    expect(row.cause).toBeTruthy();
    expect(row.cause).not.toBe(english[index].cause);
    expect(row.recommendation).toMatch(/\.$/);
    expect(row.recommendation).not.toBe(english[index].recommendation);
  });
  const threats = generateThreats(data, toActuator, 'pt-BR');
  expect(new Set(threats.map((row) => row.stride_category)).size).toBe(6);
  expect(threats.every((row) => row.threat_description.includes('Contexto: Open valve'))).toBe(true);
  expect(threats).toContainEqual(expect.objectContaining({ stride_category: 'E', title: expect.stringContaining('Elevação de privilégios') }));
  expect(checkStructure(data, 'pt-BR')).toContain('Secondary: nenhuma ação de controle definida.');
  expect(childName('Controlador', 'algorithm', 'pt-BR')).toBe('Controlador Algoritmo/Lógica');
});

describe('portable project schema', () => {
  test('validates version, fields, enum/UUID and foreign-key closure', () => {
    const { file, data, uca, off } = sampleProject();
    expect(stpaSchema.safeParse(file).success).toBe(true);
    expect(stpaSchema.safeParse({ ...file, schemaVersion: 2 }).success).toBe(false);
    expect(stpaSchema.safeParse({ ...file, extra: 'not part of schema' }).success).toBe(false);
    expect(stpaSchema.safeParse({ ...file, project: { ...file.project, id: '123' } }).success).toBe(false);
    expect(stpaSchema.safeParse({ ...file, tables: { ...data, ucas: [{ ...uca, uca_type: 'timing' }] } }).success).toBe(false);
    data.uca_context_conditions.push({ uca_id: uca.id, variable_id: uuidv7(), value_id: off.id });
    expect(() => parseProject(file)).toThrow(/Reference must exist/);
  });

  test('rejects malformed and oversized attachments', () => {
    const { file, data } = sampleProject();
    const image = { id: uuidv7(), project_id: file.project.id, slot_order: 1, filename: 'diagram.png',
      mime_type: 'image/png' as const, data: 'YXNkZg==', created_at: file.project.created_at };
    data.project_attachments.push(image);
    expect(() => parseProject(file)).toThrow(/Image does not match/);
    image.data = 'iVBORw0KGgoA' + 'AAAA'.repeat(800_000);
    expect(() => parseProject(file)).toThrow();
  });

  test('rejects duplicate attachment slots and link directions with distinct row IDs', () => {
    const { file, data, toActuator } = sampleProject();
    data.component_links.push({ ...toActuator, id: uuidv7() });
    const image = { id: uuidv7(), project_id: file.project.id, slot_order: 1, filename: 'diagram.png',
      mime_type: 'image/png' as const, data: 'iVBORw0KGgo=', created_at: file.project.created_at };
    data.project_attachments.push(image, { ...image, id: uuidv7() });
    expect(() => parseProject(file)).toThrow(/slot 1 is used more than once/);
    expect(() => parseProject(file)).toThrow(/already connects these components in this direction/);
    data.project_attachments[1].slot_order = 2;
    const reverse = data.component_links.at(-1)!;
    [reverse.source_id, reverse.target_id] = [reverse.target_id, reverse.source_id];
    expect(parseProject(file).tables.component_links).toContainEqual(reverse);
  });

  test.each(['safety', 'security', 'business'] as const)('rejects duplicate %s allocations for one controller and resource', (domain) => {
    const { file, data, allocation, business, security, safety } = sampleRequirements();
    const original = { ...allocation, domain, business_requirement_id: domain === 'business' ? business.id : null,
      safety_requirement_id: domain === 'safety' ? safety.id : null,
      stride_requirement_id: domain === 'security' ? security.id : null };
    const duplicate = { ...original, id: uuidv7() };
    data.resource_requirement_allocations = [original, duplicate];
    expect(() => parseProject(file)).toThrow(/already allocated to this resource for this controller/);
    duplicate.resource_id = 'memory';
    expect(parseProject(file).tables.resource_requirement_allocations).toHaveLength(2);
  });

  test.each(['insulin-pump-smartphone', 'small-satellite-system', 'drone-landing-system', 'medical-ventilator'])(
    'validates and deterministically remaps the %s golden fixture', async (name) => {
      const fixture = parseProject(JSON.parse(readFileSync(`static/examples/${name}.stpa`, 'utf8')));
      expect(fixture.tables.ucas.length).toBeGreaterThan(0);
      const newId = uuidv7();
      const one = parseProject(await copyProject(fixture, newId));
      expect(one).toEqual(await copyProject(fixture, newId));
      expect(one.project.id).not.toBe(fixture.project.id);
      for (const table of tables) {
        expect(one.tables[table]).toHaveLength(fixture.tables[table].length);
        const oldIds = new Set(fixture.tables[table].flatMap((row) => 'id' in row ? [row.id] : []));
        expect(one.tables[table].every((row) => !('id' in row) || !oldIds.has(row.id))).toBe(true);
      }
    }
  );
});
