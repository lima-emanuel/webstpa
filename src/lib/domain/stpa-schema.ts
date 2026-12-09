import { z } from 'zod';
import { UUID, uuidv7 } from 'uuidv7';

export const schemaVersion = 1;
export const appVersion = '1.0.0';
export const attachmentLimit = 2 * 1024 * 1024;
export const fileLimit = 32 * 1024 * 1024;
export const ucaTypes = [
  'provided_in_wrong_order', 'provided_too_early', 'provided_too_late',
  'not_provided', 'provided', 'applied_too_long', 'stopped_too_soon'
] as const;
export const componentKinds = [
  'controller', 'controlled_process', 'actuator', 'sensor', 'external_system',
  'algorithm', 'process_model', 'input', 'output', 'environmental_disturbance'
] as const;
export const scenarioCategories = [
  'unsafe_controller_behavior', 'inadequate_feedback', 'control_path', 'controlled_process_factors'
] as const;
export const priorities = ['high', 'medium', 'low'] as const;
export const dfdKinds = ['external_entity', 'process', 'data_store'] as const;
export const loci = ['source', 'link', 'target'] as const;
export const strideCategories = ['S', 'T', 'R', 'I', 'D', 'E'] as const;
export const resources = {
  application: 'Application', interface_io: 'Interface I/O', memory: 'Memory',
  operating_system: 'Operating system', physical_link: 'Physical link', processor: 'Processor', storage: 'Storage'
};
export const resourceIds = ['application', 'interface_io', 'memory', 'operating_system', 'physical_link', 'processor', 'storage'] as const;
const resource = z.enum(resourceIds);
export const requirementTables = {
  safety: 'loss_scenario_requirements', security: 'stride_requirements',
  business: 'business_requirements', consolidated_resource: 'consolidated_resource_requirements'
} as const;
const domain = z.enum(['safety', 'security', 'business', 'consolidated_resource']);
const id = z.uuidv7();
const position = z.number().int().nonnegative();
const flag = z.union([z.literal(0), z.literal(1)]);
const date = z.iso.datetime();
const message = z.string().max(100_000);
const name = z.string().max(500).refine((text) => text.trim().length > 0, 'Name is required');
const code = z.string().min(1).max(80);
const coded = { id, project_id: id, sort_order: position, code, description: message };
const metadata = { mechanism: message, performance_req: message };
const priority = z.enum(priorities);
const json = <T extends z.ZodType>(schema: T) => z.string().max(100_000).superRefine((value, context) => {
  try {
    if (schema.safeParse(JSON.parse(value)).success) return;
  } catch {
    // A malformed value is reported with its row and column.
  }
  context.addIssue({ code: 'custom', message: 'Invalid JSON field' });
});
const coordinate = z.number().min(-1_000_000).max(1_000_000);
const layout = json(z.strictObject({
  x: coordinate.optional(), y: coordinate.optional(),
  width: z.number().positive().max(5_000).optional(), height: z.number().positive().max(5_000).optional(),
  sourceHandle: z.string().max(100).nullable().optional(), targetHandle: z.string().max(100).nullable().optional()
}));
export const projectSchema = z.strictObject({ id, name, description: message, created_at: date, updated_at: date });
export type Project = z.infer<typeof projectSchema>;

const fields = {
  project_goals: z.strictObject(coded),
  project_assumptions: z.strictObject(coded),
  project_attachments: z.strictObject({
    id, project_id: id, slot_order: z.number().int().min(1).max(3), filename: name,
    mime_type: z.enum(['image/png', 'image/jpeg']),
    data: z.base64().min(4).max(Math.ceil(attachmentLimit / 3) * 4).refine((value) =>
      value.length * 0.75 - (value.endsWith('==') ? 2 : Number(value.endsWith('='))) <= attachmentLimit,
      'Attachment is larger than 2 MiB'),
    created_at: date
  }),
  losses: z.strictObject(coded),
  hazards: z.strictObject(coded),
  hazard_losses: z.strictObject({ hazard_id: id, loss_id: id }),
  safety_constraints: z.strictObject(coded),
  safety_constraint_hazards: z.strictObject({ constraint_id: id, hazard_id: id }),
  components: z.strictObject({
    id, project_id: id, parent_id: id.nullable(), name, kind: z.enum(componentKinds),
    is_human: flag, is_external: flag, dfd_kind: z.enum(dfdKinds).nullable(), description: message, ui_json: layout
  }),
  component_links: z.strictObject({
    id, project_id: id, source_id: id, target_id: id, is_trust_boundary: flag,
    dfd_kind: z.literal('data_flow'), label: message, ui_json: layout
  }),
  responsibilities: z.strictObject({ ...coded, controller_id: id }),
  responsibility_constraints: z.strictObject({ responsibility_id: id, constraint_id: id }),
  control_actions: z.strictObject({ id, project_id: id, controller_id: id, name, description: message }),
  link_control_actions: z.strictObject({ link_id: id, control_action_id: id }),
  process_variables: z.strictObject({ id, project_id: id, component_id: id, name }),
  variable_values: z.strictObject({ id, variable_id: id, sort_order: position, value: name }),
  link_variables: z.strictObject({ link_id: id, variable_id: id }),
  ucas: z.strictObject({
    ...coded, controller_id: id, control_action_id: id, origin: z.enum(['rule', 'cell']),
    is_hazardous: flag, uca_type: z.enum(ucaTypes), safety_constraint_override: message.nullable()
  }),
  uca_context_conditions: z.strictObject({ uca_id: id, variable_id: id, value_id: id }),
  uca_hazards: z.strictObject({ uca_id: id, hazard_id: id }),
  loss_scenario_requirements: z.strictObject({
    id, project_id: id, controller_id: id, uca_id: id, causal_component_id: id.nullable(),
    source_component_id: id.nullable(), target_component_id: id.nullable(), code,
    category: z.enum(scenarioCategories), priority, cause: message, recommendation: message, ...metadata
  }),
  stride_requirements: z.strictObject({
    id, project_id: id, link_id: id, locus: z.enum(loci), component_id: id.nullable(),
    dfd_kind: z.enum([...dfdKinds, 'data_flow']), stride_category: z.enum(strideCategories), priority, code,
    title: message, threat_description: message, recommendation: message,
    controls_json: json(z.array(z.string().max(500)).max(100)), ...metadata
  }),
  stride_requirement_imports: z.strictObject({ link_id: id, stride_requirement_id: id }),
  business_requirements: z.strictObject({ id, project_id: id, controller_id: id, code, requirement: message, ...metadata }),
  resource_requirement_allocations: z.strictObject({
    id, project_id: id, controller_id: id, resource_id: resource,
    domain: z.enum(['safety', 'security', 'business']),
    safety_requirement_id: id.nullable(), stride_requirement_id: id.nullable(),
    business_requirement_id: id.nullable(), resource_requirement: message
  }),
  consolidated_resource_requirements: z.strictObject({
    id, project_id: id, controller_id: id, resource_id: resource, code, requirement: message
  }),
  requirement_interactions: z.strictObject({
    id, project_id: id, controller_id: id, resource_id: resource.nullable(),
    kind: z.enum(['conflict', 'reinforcement']), severity: z.enum(['low', 'medium', 'high', 'critical']),
    req_a_domain: domain, req_a_id: id, req_b_domain: domain, req_b_id: id,
    rationale: message, resolution_notes: message
  })
};

export type Table = keyof typeof fields;
export type Row<T extends Table> = z.infer<(typeof fields)[T]>;
export type Tables = { [T in Table]: Row<T>[] };
export const tables = Object.keys(fields) as Table[];
type Arrays = { [T in Table]: z.ZodArray<(typeof fields)[T]> };
const arrays = Object.fromEntries(tables.map((key) => [key, z.array(fields[key]).max(50_000)])) as Arrays;
export type RecordRow = Record<string, string | number | null>;

export const relations: Partial<Record<Table, Record<string, Table>>> = {
  hazard_losses: { hazard_id: 'hazards', loss_id: 'losses' },
  safety_constraint_hazards: { constraint_id: 'safety_constraints', hazard_id: 'hazards' },
  components: { parent_id: 'components' },
  component_links: { source_id: 'components', target_id: 'components' },
  responsibilities: { controller_id: 'components' },
  responsibility_constraints: { responsibility_id: 'responsibilities', constraint_id: 'safety_constraints' },
  control_actions: { controller_id: 'components' },
  link_control_actions: { link_id: 'component_links', control_action_id: 'control_actions' },
  process_variables: { component_id: 'components' },
  variable_values: { variable_id: 'process_variables' },
  link_variables: { link_id: 'component_links', variable_id: 'process_variables' },
  ucas: { controller_id: 'components', control_action_id: 'control_actions' },
  uca_context_conditions: { uca_id: 'ucas', variable_id: 'process_variables', value_id: 'variable_values' },
  uca_hazards: { uca_id: 'ucas', hazard_id: 'hazards' },
  loss_scenario_requirements: {
    controller_id: 'components', uca_id: 'ucas', causal_component_id: 'components',
    source_component_id: 'components', target_component_id: 'components'
  },
  stride_requirements: { link_id: 'component_links', component_id: 'components' },
  stride_requirement_imports: { link_id: 'component_links', stride_requirement_id: 'stride_requirements' },
  business_requirements: { controller_id: 'components' },
  resource_requirement_allocations: {
    controller_id: 'components', safety_requirement_id: 'loss_scenario_requirements',
    stride_requirement_id: 'stride_requirements', business_requirement_id: 'business_requirements'
  },
  consolidated_resource_requirements: { controller_id: 'components' },
  requirement_interactions: { controller_id: 'components' }
};
export const childScopes: Partial<Record<Table, [string, Table]>> = {
  hazard_losses: ['hazard_id', 'hazards'],
  safety_constraint_hazards: ['constraint_id', 'safety_constraints'],
  responsibility_constraints: ['responsibility_id', 'responsibilities'],
  link_control_actions: ['link_id', 'component_links'],
  variable_values: ['variable_id', 'process_variables'],
  link_variables: ['link_id', 'component_links'],
  uca_context_conditions: ['uca_id', 'ucas'],
  uca_hazards: ['uca_id', 'ucas'],
  stride_requirement_imports: ['link_id', 'component_links']
};
const joins: Partial<Record<Table, string[]>> = {
  hazard_losses: ['hazard_id', 'loss_id'],
  safety_constraint_hazards: ['constraint_id', 'hazard_id'],
  responsibility_constraints: ['responsibility_id', 'constraint_id'],
  link_control_actions: ['link_id', 'control_action_id'],
  link_variables: ['link_id', 'variable_id'],
  uca_context_conditions: ['uca_id', 'variable_id'],
  uca_hazards: ['uca_id', 'hazard_id'],
  stride_requirement_imports: ['link_id', 'stride_requirement_id']
};
export const keys = (table: Table) => joins[table] ?? ['id'];
export const rowKey = (table: Table, row: RecordRow) => keys(table).map((column) => row[column]).join(':');

export const stpaSchema = z.strictObject({
  schemaVersion: z.literal(schemaVersion),
  appVersion: z.string().min(1).max(40),
  exportedAt: date,
  project: projectSchema,
  tables: z.strictObject(arrays)
}).superRefine(({ project, tables: data }, context) => {
  const indexes = new Map<Table, Map<string, RecordRow>>();
  const ids = new Set([project.id]);
  const issue = (table: Table, index: number, column: string, message: string) =>
    context.addIssue({ code: 'custom', path: ['tables', table, index, column], message });

  for (const table of tables) {
    const index = new Map<string, RecordRow>();
    data[table].forEach((row, number) => {
      const record = row as RecordRow;
      const key = rowKey(table, record);
      if (index.has(key) || ('id' in row && ids.has(row.id))) issue(table, number, keys(table)[0], 'Duplicate identity');
      index.set(key, record);
      if ('id' in row) ids.add(row.id);
      if ('project_id' in row && row.project_id !== project.id) issue(table, number, 'project_id', 'Wrong project');
    });
    indexes.set(table, index);
  }

  for (const table of tables) {
    data[table].forEach((row, number) => {
      const record = row as RecordRow;
      for (const [column, target] of Object.entries(relations[table] ?? {})) {
        if (record[column] !== null && !indexes.get(target)?.has(String(record[column]))) {
          issue(table, number, column, 'Reference must exist inside this project');
        }
      }
    });
  }

  const parents = indexes.get('components')!;
  const visited = new Set<string>();
  data.components.forEach((row, number) => {
    const path = new Set<string>();
    let current: string | null = row.id;
    while (current && !visited.has(current)) {
      if (path.has(current)) {
        issue('components', number, 'parent_id', 'Component hierarchy contains a cycle');
        break;
      }
      path.add(current);
      current = (parents.get(current)?.parent_id as string | null) ?? null;
    }
    path.forEach((key) => visited.add(key));
  });

  data.uca_context_conditions.forEach((row, number) => {
    if (indexes.get('variable_values')?.get(row.value_id)?.variable_id !== row.variable_id) {
      issue('uca_context_conditions', number, 'value_id', 'Value belongs to a different variable');
    }
  });
  data.ucas.forEach((row, number) => {
    if (indexes.get('control_actions')?.get(row.control_action_id)?.controller_id !== row.controller_id) {
      issue('ucas', number, 'control_action_id', 'Action belongs to a different controller');
    }
    if (row.origin === 'rule' && !row.is_hazardous) issue('ucas', number, 'origin', 'Rules must be hazardous');
  });
  const allocationColumns = ['safety_requirement_id', 'stride_requirement_id', 'business_requirement_id'] as const;
  const domains = ['safety', 'security', 'business'];
  const allocations = new Set<string>();
  data.resource_requirement_allocations.forEach((row, number) => {
    allocationColumns.forEach((column, index) => {
      if ((row[column] !== null) !== (row.domain === domains[index])) {
        issue('resource_requirement_allocations', number, column, 'Allocation must reference exactly one requirement of its domain');
      }
    });
    const column = allocationColumns[domains.indexOf(row.domain)];
    if (!column || row[column] === null) return;
    const key = [row.controller_id, row.resource_id, row[column]].join(':');
    if (allocations.has(key)) {
      issue('resource_requirement_allocations', number, 'resource_id', 'This requirement is already allocated to this resource for this controller');
    }
    allocations.add(key);
  });
  data.requirement_interactions.forEach((row, number) => {
    for (const side of ['a', 'b'] as const) {
      if (!indexes.get(requirementTables[row[`req_${side}_domain`]])?.has(row[`req_${side}_id`])) {
        issue('requirement_interactions', number, `req_${side}_id`, 'Interaction must reference a requirement of the selected domain');
      }
    }
    if (row.req_a_id === row.req_b_id) issue('requirement_interactions', number, 'req_b_id', 'Choose two distinct requirements');
  });
  const linkEndpoints = new Set<string>();
  data.component_links.forEach((row, number) => {
    const key = `${row.source_id}:${row.target_id}`;
    if (linkEndpoints.has(key)) issue('component_links', number, 'target_id', 'A link already connects these components in this direction');
    linkEndpoints.add(key);
  });
  const attachmentSlots = new Set<string>();
  data.project_attachments.forEach((row, number) => {
    const key = `${row.project_id}:${row.slot_order}`;
    if (attachmentSlots.has(key)) issue('project_attachments', number, 'slot_order', `Diagram attachment slot ${row.slot_order} is used more than once`);
    attachmentSlots.add(key);
    const bytes = row.data.slice(0, 12);
    if (!(row.mime_type === 'image/png' ? bytes.startsWith('iVBORw0KGgo') : bytes.startsWith('/9j/'))) {
      issue('project_attachments', number, 'data', 'Image does not match its declared type');
    }
  });
});
export type StpaFile = z.infer<typeof stpaSchema>;

export function emptyProject(project: Project): StpaFile {
  return { schemaVersion, appVersion, exportedAt: project.updated_at, project,
    tables: Object.fromEntries(tables.map((table) => [table, []])) as unknown as Tables };
}

export function parseProject(input: unknown): StpaFile {
  const result = stpaSchema.safeParse(input);
  if (result.success) return result.data;
  const label = (part: PropertyKey | undefined) => String(part ?? '').replaceAll('_', ' ');
  throw new Error(result.error.issues.slice(0, 5).map(({ path, message }) => {
    const [root, field, index, column] = path;
    if (root === 'tables' && typeof index === 'number') {
      return `${label(field)}, row ${index + 1}${column ? ` (${label(column)})` : ''}: ${message}`;
    }
    return `${path.map(label).join(' / ') || 'Project'}: ${message}`;
  }).join('; '));
}

export async function copyProject(source: StpaFile, newProjectId = uuidv7()): Promise<StpaFile> {
  const result = structuredClone(source);
  const remap = new Map([[source.project.id, newProjectId]]);
  const namespace = UUID.parse(newProjectId).bytes;
  const seed = new DataView(namespace.buffer, namespace.byteOffset, namespace.byteLength);
  const timestamp = seed.getUint32(0) * 65_536 + seed.getUint16(4);
  // Use the copy ID as a namespace; the stable ordinal never depends on table or
  // export order, and the hash preserves entropy even for IDs minted together.
  const hash = new DataView(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(newProjectId)));
  const middle = hash.getUint32(0) & 0x3fffffff;
  const tail = hash.getUint32(4);
  const records = tables.flatMap((table) => result.tables[table].flatMap((row) => 'id' in row ? [row.id] : [])).sort();
  records.forEach((key, index) => {
    remap.set(key, UUID.fromFieldsV7(timestamp + Math.floor(index / 4096), index % 4096, middle, tail).toString());
  });

  result.project.id = newProjectId;
  for (const table of tables) {
    for (const row of result.tables[table] as RecordRow[]) {
      for (const column of ['id', 'project_id', 'req_a_id', 'req_b_id', ...Object.keys(relations[table] ?? {})]) {
        const mapped = remap.get(String(row[column]));
        if (mapped) row[column] = mapped;
      }
    }
  }
  return result;
}
