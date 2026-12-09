import { expect, test } from 'vitest';
import { uuidv7 } from 'uuidv7';
import { nextNumber, remove, upsert } from '../src/lib/domain/edits';
import { candidates, requirementDetails } from '../src/lib/domain/performance';
import { ucaTypes, type Row } from '../src/lib/domain/stpa-schema';
import { traceability } from '../src/lib/domain/traceability';
import { performanceReport } from '../src/lib/reports/performance-pdf';
import { stpaReport } from '../src/lib/reports/stpa-pdf';
import { strideReport } from '../src/lib/reports/stride-pdf';
import { sampleRequirements } from './test-data';

test('upserts both row and association keys and numbers within the requested prefix', () => {
  const { data, loss, hazard } = sampleRequirements();
  const updated = { ...loss, description: 'Updated loss' };
  upsert(data, 'losses', updated);
  expect(data.losses).toEqual([updated]);
  const second = { ...loss, id: uuidv7(), code: 'L-3' };
  upsert(data, 'losses', second);
  const link = { loss_id: second.id, hazard_id: hazard.id };
  upsert(data, 'hazard_losses', link);
  upsert(data, 'hazard_losses', { ...link });
  expect(data.hazard_losses).toHaveLength(2);
  remove(data, 'hazard_losses', link);
  expect(data.losses).toEqual([updated, second]);
  expect(data.hazards).toEqual([hazard]);
  expect(nextNumber([...data.losses, { code: 'H-100' }, { code: 'L-draft' }], 'L')).toBe(4);
  expect(nextNumber([], 'L')).toBe(1);
});

test('traces complete coverage and requires both the hazard and controller to match', () => {
  const { data, action, hazard, constraint, responsibility, uca, safety } = sampleRequirements();
  const secondary = data.components.find((row) => row.name === 'Secondary')!;
  const wrongHazard = { ...hazard, id: uuidv7(), code: 'H-2' };
  const anotherAction = { ...action, id: uuidv7(), controller_id: secondary.id };
  const other = { ...uca, id: uuidv7(), code: 'UCA_R-2', controller_id: secondary.id, control_action_id: anotherAction.id };
  data.hazards.push(wrongHazard);
  const secondaryResponsibility = { ...responsibility, id: uuidv7(), controller_id: secondary.id, code: 'R-2' };
  data.responsibilities.push(secondaryResponsibility);
  data.responsibility_constraints.push({ constraint_id: constraint.id, responsibility_id: secondaryResponsibility.id });
  data.control_actions.push(anotherAction);
  data.ucas.push(other);
  data.uca_hazards.push({ uca_id: other.id, hazard_id: wrongHazard.id });
  expect(traceability(data)).toEqual([
    { loss: 'L-1', hazard: 'H-1', constraint: 'SSC-1', responsibility: 'R-1', uca: uca.code,
      scenario: safety.code, recommendation: safety.recommendation },
    { loss: 'L-1', hazard: 'H-1', constraint: 'SSC-1', responsibility: 'R-2', uca: '', scenario: '', recommendation: '' },
    { loss: '', hazard: 'H-2', constraint: '', responsibility: '', uca: '', scenario: '', recommendation: '' },
    { loss: '', hazard: 'H-2', constraint: '', responsibility: '', uca: other.code, scenario: '', recommendation: '' }
  ]);
});

test('shows each orphan type and does not treat not-hazardous marks as safety coverage', () => {
  const { data, uca } = sampleRequirements();
  data.hazard_losses = [];
  data.safety_constraint_hazards = [];
  data.responsibility_constraints = [];
  data.uca_hazards = [];
  const nh = { ...uca, id: uuidv7(), code: 'NH-1', origin: 'cell' as const, is_hazardous: 0 as const };
  data.ucas.push(nh);
  data.loss_scenario_requirements[0].uca_id = nh.id;
  const rows = traceability(data).map((row) => Object.values(row).slice(0, 6).filter(Boolean));
  expect(rows).toEqual([['H-1'], ['L-1'], ['SSC-1'], ['R-1'], ['UCA_R-1'], ['R-1']]);
});

test('filters timing hazards, security priority and imported links, and business ownership', () => {
  const { data, controller, uca, safety, security, business, consolidated } = sampleRequirements();
  const secondary = data.components.find((row) => row.name === 'Secondary')!;
  const sensor = data.components.find((row) => row.kind === 'sensor')!;
  const [first, ...remaining] = ucaTypes;
  uca.uca_type = first;
  for (const uca_type of remaining) {
    const id = uuidv7();
    data.ucas.push({ ...uca, id, uca_type });
    data.loss_scenario_requirements.push({ ...safety, id: uuidv7(), uca_id: id });
  }
  const types = (timingOnly: boolean) => candidates(data, 'safety', controller.id, timingOnly, '').map((row) =>
    'uca_id' in row ? data.ucas.find((mark) => mark.id === row.uca_id)?.uca_type : undefined);
  expect(types(true)).toEqual(['provided_too_early', 'not_provided', 'stopped_too_soon']);
  expect(types(false)).toEqual(ucaTypes);
  expect(candidates(data, 'security', secondary.id, false, 'high')).toEqual([security]);
  expect(candidates(data, 'security', secondary.id, false, 'low')).toEqual([]);
  expect(candidates(data, 'security', sensor.id, false, '')).toEqual([]);
  expect(candidates(data, 'business', controller.id, false, '')).toEqual([business]);
  expect(candidates(data, 'business', secondary.id, false, '')).toEqual([]);
  expect(requirementDetails(data, 'security', security.id)).toMatchObject({ text: security.recommendation,
    cause: security.threat_description, mechanism: security.mechanism, performance: security.performance_req });
  expect(requirementDetails(data, 'consolidated_resource', consolidated.id)).toMatchObject({ text: consolidated.requirement, cause: '' });
  expect(requirementDetails(data, 'business', uuidv7())).toBeUndefined();
});

test('builds STPA trace sections, physical links, ordered controller constraints and attachments', () => {
  const { file, data, uca } = sampleRequirements();
  const prior = { ...uca, id: uuidv7(), sort_order: 0, code: 'UCA_C-2', safety_constraint_override: 'Use the override' };
  data.ucas.push(prior);
  const image: Row<'project_attachments'> = { id: uuidv7(), project_id: file.project.id, slot_order: 3,
    filename: 'last.png', mime_type: 'image/png', data: 'iVBORw0KGgo=', created_at: file.project.created_at };
  data.project_attachments.push(image, { ...image, id: uuidv7(), slot_order: 1, filename: 'first.png' });
  const report = stpaReport(file);
  expect(report.attachments?.map((row) => row.slot_order)).toEqual([1, 3]);
  expect(data.project_attachments.map((row) => row.slot_order)).toEqual([3, 1]);
  expect(report.sections.find((section) => section.title.startsWith('1.'))?.records.map((row) => row.title))
    .toEqual(['L-1', 'H-1 [L-1]', 'SSC-1 [H-1]']);
  expect(report.sections.find((section) => section.title === 'Physical / energy links')?.records.map((row) => row.title))
    .toEqual(['Actuator → Process', 'Process → Sensor']);
  const actions = report.sections.find((section) => section.title.startsWith('3.'))?.records;
  expect(actions?.find((row) => row.title === uca.code)?.lines).toContainEqual(expect.stringMatching(/^SC-2: Controller shall provide/));
  expect(actions?.find((row) => row.title === prior.code)?.lines).toContain('SC-1: Use the override');
});

test('outputs each STRIDE link once and distinguishes a reused requirement from its original', () => {
  const { file, data, security, feedback, toActuator } = sampleRequirements();
  toActuator.is_trust_boundary = 1;
  const report = strideReport(file);
  const sharedSections = report.sections.filter((section) => section.title.endsWith('Secondary → Controller'));
  expect(sharedSections).toHaveLength(1);
  expect(sharedSections[0].records.map((row) => row.title)).toContain(`${security.code} [IMPORTED] · ${security.title}`);
  const original = report.sections.find((section) => section.title.endsWith('Controller → Actuator'))!;
  expect(original.records.map((row) => row.title)).toEqual(['Data flow · trust boundary', `${security.code} · ${security.title}`]);
  expect(report.sections.at(-1)?.records).toContainEqual({ title: 'Actuator → Process', lines: ['Physical / energy link'] });
  data.stride_requirement_imports = data.stride_requirement_imports.filter((row) => row.link_id !== feedback[2].id);
  expect(strideReport(file).sections.flatMap((section) => section.records).filter((row) => row.title.includes('[IMPORTED]'))).toEqual([]);
});

test('groups the performance report by owner and resource and renders cross-domain interactions', () => {
  const { file, allocation, business, consolidated, interaction, safety } = sampleRequirements();
  const report = performanceReport(file);
  expect(report.sections.map((section) => section.title)).toEqual(['Controller · Processor', 'Controller · All resources']);
  expect(report.sections[0].records).toEqual([
    { title: `Business · ${business.code}`, lines: ['', `Requirement: ${business.requirement}`,
      `Mechanism: ${business.mechanism}`, `Performance requirement: ${business.performance_req}`,
      `Resource allocation: ${allocation.resource_requirement}`] },
    { title: `Consolidated · ${consolidated.code}`, lines: [consolidated.requirement] }
  ]);
  expect(report.sections[1].records).toEqual([{ title: 'conflict · high', lines: [
    `${business.code} ↔ ${safety.code}`, `Rationale: ${interaction.rationale}`, `Resolution: ${interaction.resolution_notes}`
  ] }]);
});

test('builds all three report models in Brazilian Portuguese without translating project records', () => {
  const { file, uca, security, safety, business, allocation, toActuator } = sampleRequirements();
  toActuator.is_trust_boundary = 1;
  const stpa = stpaReport(file, 'pt-BR');
  expect(stpa.project).toEqual(file.project);
  expect(stpa.name).toBe('Relatório STPA');
  expect(stpa.sections.map((section) => section.title)).toEqual([
    '1. Propósito da análise',
    '2. Estrutura de controle',
    'Conexões físicas ou de energia',
    '3. Ações de controle inseguras e restrições do controlador',
    '4. Cenários de perda e recomendações de segurança operacional'
  ]);
  expect(stpa.sections[3].records.find((record) => record.title === uca.code)?.lines).toContainEqual(
    expect.stringMatching(/^SC-1: Controller deve fornecer Open valve/)
  );
  expect(stpa.sections[4].records[0].lines).toContain(`Recomendação: ${safety.recommendation}`);

  const stride = strideReport(file, 'pt-BR');
  expect(stride.name).toBe('Relatório STRIDE');
  expect(stride.sections.find((section) => section.title.endsWith('Controller → Actuator'))?.records[0].title)
    .toBe('Fluxo de dados · fronteira de confiança');
  expect(stride.sections.flatMap((section) => section.records)).toContainEqual(expect.objectContaining({
    title: `${security.code} [IMPORTADO] · ${security.title}`
  }));
  expect(stride.sections.at(-1)?.title).toBe('Conexões físicas ou sem sinais omitidas');

  const performance = performanceReport(file, 'pt-BR');
  expect(performance.name).toBe('Relatório de desempenho e conflitos');
  expect(performance.sections.map((section) => section.title)).toEqual(['Controller · Processador', 'Controller · Todos os recursos']);
  expect(performance.sections[0].records[0]).toEqual({
    title: `Negócio · ${business.code}`,
    lines: ['', `Requisito: ${business.requirement}`, `Mecanismo: ${business.mechanism}`,
      `Requisito de desempenho: ${business.performance_req}`, `Alocação de recurso: ${allocation.resource_requirement}`]
  });
  expect(performance.sections[1].records[0].title).toBe('conflito · alta');
});
