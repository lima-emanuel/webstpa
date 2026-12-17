import { readFileSync } from 'node:fs';
import init, { type Database, type Sqlite3Static } from '@sqlite.org/sqlite-wasm';
import { afterEach, beforeAll, beforeEach, expect, test } from 'vitest';
import { uuidv7 } from 'uuidv7';
import { databaseVersion, getFileLinkGeneration, initializeDatabase } from '../src/lib/db/migrations';
import initial from '../src/lib/db/migrations/001_initial.sql?raw';
import { backupLimit, readBackupProjects, restoreProjects, validateBackupBytes } from '../src/lib/db/repositories/backup';
import { deleteProject, insertProject, readProject, saveProject, searchRequirements, writeImportedProject } from '../src/lib/db/repositories/projects';
import { remove } from '../src/lib/domain/edits';
import { parseProject, requirementTables, rowKey, tables, type RecordRow, type Table } from '../src/lib/domain/stpa-schema';
import { sampleProject, sampleRequirements } from './test-data';

let sqlite: Sqlite3Static;
let db: Database;
beforeAll(async () => { sqlite = await init(); });
beforeEach(() => { db = new sqlite.oo1.DB(':memory:'); initializeDatabase(db); });
afterEach(() => db.close());

test('applies migration once and seeds seven fixed resources', () => {
  expect(db.selectValue('pragma user_version')).toBe(databaseVersion);
  expect(db.selectValue('pragma foreign_keys')).toBe(1);
  expect(db.selectValue('select count(*) from performance_resources')).toBe(7);
  const generation = getFileLinkGeneration(db);
  expect(generation).toMatch(/^[a-f0-9]{32}$/);
  initializeDatabase(db);
  expect(getFileLinkGeneration(db)).toBe(generation);
  expect(db.selectValue('select count(*) from performance_resources')).toBe(7);
  db.exec('pragma user_version = 999');
  expect(() => initializeDatabase(db)).toThrow(/unsupported/);
});

test('cascades projects, associations, and interactions; rejects foreign keys', () => {
  const { file, data, controller, loss } = sampleProject();
  const requirement = { id: uuidv7(), project_id: file.project.id, controller_id: controller.id,
    code: 'R_Bus-1', requirement: 'Use safe default', mechanism: '', performance_req: '' };
  const other = { ...requirement, id: uuidv7(), code: 'R_Bus-2' };
  data.business_requirements.push(requirement, other);
  data.requirement_interactions.push({
    id: uuidv7(), project_id: file.project.id, controller_id: controller.id, resource_id: 'processor',
    kind: 'reinforcement', severity: 'medium', req_a_domain: 'business', req_a_id: requirement.id,
    req_b_domain: 'business', req_b_id: other.id, rationale: '', resolution_notes: ''
  });
  db.transaction(() => insertProject(db, file));
  expect(db.selectValue("select count(*) from unified_requirements_view where domain = 'business'")).toBe(2);
  expect(() => db.exec({ sql: 'insert into hazard_losses values (?, ?)', bind: [uuidv7(), loss.id] })).toThrow(/FOREIGN KEY/i);
  db.exec({ sql: 'delete from business_requirements where id = ?', bind: [requirement.id] });
  expect(db.selectValue('select count(*) from requirement_interactions')).toBe(0);
  deleteProject(db, file.project.id);
  expect(db.selectValue('select count(*) from components')).toBe(0);
  expect(db.selectValue('select count(*) from uca_hazards')).toBe(0);
  expect(db.selectObjects('pragma foreign_key_check')).toHaveLength(0);
});

test('updates saved projects with revision checks and atomic rollback', () => {
  const { file, data, hazard } = sampleProject();
  db.transaction(() => insertProject(db, file));
  file.project.name = 'Saved revision';
  hazard.description = 'Updated hazard';
  const revision = saveProject(db, file, file.project.updated_at);
  expect(readProject(db, file.project.id)?.tables.hazards[0].description).toBe('Updated hazard');
  expect(() => saveProject(db, file, file.project.updated_at)).toThrow(/changed in another operation/);
  const other = sampleProject();
  db.transaction(() => insertProject(db, other.file));
  data.losses.push({ ...other.loss, project_id: file.project.id });
  file.project.name = 'Invalid revision';
  expect(() => saveProject(db, file, revision.updated_at)).toThrow(/UNIQUE/);
  expect(readProject(db, file.project.id)?.project.name).toBe('Saved revision');
});

test('searches all five domains, isolates projects, treats punctuation literally, and caps results', () => {
  const { file, data, business, security, safety, constraint, consolidated } = sampleRequirements();
  const other = sampleRequirements();
  db.transaction(() => { insertProject(db, file); insertProject(db, other.file); });
  const search = (query: string) => searchRequirements(db, file.project.id, query);
  expect(search('').map(({ domain, id }) => [domain, id])).toEqual([
    ['business', business.id], ['consolidated_resource', consolidated.id], ['safety', safety.id],
    ['safety_constraint', constraint.id], ['security', security.id]
  ]);
  expect(search(" % of o'brien's _quota_ ").map(({ id }) => id)).toEqual([business.id]);
  expect(search('shared mechanism').map(({ id }) => id)).toEqual([business.id, safety.id, security.id]);
  expect(search('Within 10 ms')).toHaveLength(3);
  expect(search("x' OR 1=1")).toEqual([]);
  for (let index = 0; index < 100; index++) {
    data.business_requirements.push({ ...business, id: uuidv7(), code: `R_Bus-${index + 2}` });
  }
  saveProject(db, file, file.project.updated_at);
  expect(search('%')).toHaveLength(100);
});

test.each([
  ['controller and children', 'components', 'controller'],
  ['actuator and nullable scenario references', 'components', 'actuator'],
  ['context variable', 'process_variables', 'variable'],
  ['context value', 'variable_values', 'on'],
  ['hazard associations', 'hazards', 'hazard'],
  ['loss associations', 'losses', 'loss'],
  ['system constraint associations', 'safety_constraints', 'constraint'],
  ['responsibility associations', 'responsibilities', 'responsibility'],
  ['action and carried signals', 'control_actions', 'action'],
  ['unsafe action and its scenarios', 'ucas', 'uca'],
  ['importing link', 'component_links', 'importingLink'],
  ['original link and reused security requirements', 'component_links', 'toActuator'],
  ['safety interaction', 'loss_scenario_requirements', 'safety'],
  ['security interaction', 'stride_requirements', 'security'],
  ['business interaction', 'business_requirements', 'business'],
  ['consolidated interaction', 'consolidated_resource_requirements', 'consolidated']
] as const)('mirrors SQLite deletion of %s in the editable snapshot', (_, table, key) => {
  const sample = sampleRequirements();
  const { file, data, uca, variable, on, toActuator, interaction, safety, consolidated, security, business } = sample;
  data.uca_context_conditions.push({ uca_id: uca.id, variable_id: variable.id, value_id: on.id });
  data.requirement_interactions.push(
    { ...interaction, id: uuidv7(), req_a_domain: 'security', req_a_id: security.id, req_b_id: safety.id },
    { ...interaction, id: uuidv7(), req_a_domain: 'consolidated_resource', req_a_id: consolidated.id,
      req_b_domain: 'business', req_b_id: business.id }
  );
  const owners = { ...sample, actuator: data.components.find((row) => row.id === toActuator.target_id)!,
    importingLink: sample.feedback[2] };
  const row = owners[key];
  db.transaction(() => insertProject(db, file));
  const snapshot = parseProject(readProject(db, file.project.id));
  remove(snapshot.tables, table, row);
  db.exec({ sql: `DELETE FROM "${table}" WHERE id = ?`, bind: [row.id] });
  const stored = parseProject(readProject(db, file.project.id));
  const sort = (rows: RecordRow[], table: Table) =>
    [...rows].sort((first, second) => rowKey(table, first).localeCompare(rowKey(table, second)));
  for (const name of tables) {
    expect(sort(snapshot.tables[name], name), name).toEqual(sort(stored.tables[name], name));
  }
});

test('rejects corrupted, undersized, and oversized backup data before staging', () => {
  expect(() => validateBackupBytes(new Uint8Array(100))).toThrow(/not a SQLite workspace backup/);
  expect(() => validateBackupBytes(new Uint8Array(99))).toThrow(/size/);
  expect(() => validateBackupBytes(new Uint8Array(backupLimit + 1))).toThrow(/size/);
  expect(() => validateBackupBytes(sqlite.capi.sqlite3_js_db_export(db))).not.toThrow();
});

test.each([
  ['version', 'PRAGMA user_version = 0', /not a compatible/],
  ['schema', 'CREATE TABLE extra (id TEXT)', /not a compatible/],
  ['foreign keys', 'PRAGMA foreign_keys = OFF; DELETE FROM losses', /not a compatible/],
  ['portable records', "UPDATE projects SET name = '   '", /Name is required/]
] as const)('preserves the active workspace if a backup has invalid %s', (_, invalid, message) => {
  const active = sampleRequirements();
  const incoming = sampleRequirements();
  db.transaction(() => insertProject(db, active.file));
  const original = readProject(db, active.file.project.id);
  const generation = getFileLinkGeneration(db);
  const source = new sqlite.oo1.DB(':memory:');
  try {
    initializeDatabase(source);
    source.transaction(() => insertProject(source, incoming.file));
    source.exec(invalid);
    expect(() => readBackupProjects(db, source)).toThrow(message);
    expect(getFileLinkGeneration(db)).toBe(generation);
    expect(readProject(db, active.file.project.id)).toMatchObject({ project: original!.project, tables: original!.tables });
    expect(readProject(db, incoming.file.project.id)).toBeUndefined();
  } finally {
    source.close();
  }
});

test.each([1, 2])('restores version %i backups with a fresh local link generation', (version) => {
  const { file } = sampleProject();
  insertProject(db, file);
  const generation = getFileLinkGeneration(db);
  const source = new sqlite.oo1.DB(':memory:');
  try {
    source.exec(`${initial}; PRAGMA user_version = 1;`);
    insertProject(source, file);
    if (version === 2) {
      initializeDatabase(source);
      expect(getFileLinkGeneration(source)).toMatch(/^[a-f0-9]{32}$/);
    }
    const imported = readBackupProjects(db, source);
    expect(restoreProjects(db, imported)).toEqual([file.project]);
    const restoredGeneration = getFileLinkGeneration(db);
    expect(restoredGeneration).toMatch(/^[a-f0-9]{32}$/);
    expect(restoredGeneration).not.toBe(generation);
    if (version === 2) expect(restoredGeneration).not.toBe(getFileLinkGeneration(source));
  } finally {
    source.close();
  }
});

test('rolls back both projects and link generation if replacement cannot commit', () => {
  const { file } = sampleProject();
  insertProject(db, file);
  const generation = getFileLinkGeneration(db);
  db.exec(`CREATE TRIGGER block_generation BEFORE UPDATE ON workspace_file_links
    BEGIN SELECT RAISE(ABORT, 'Cannot update generation'); END`);
  const incoming = sampleProject().file;
  expect(() => restoreProjects(db, [incoming])).toThrow(/Cannot update generation/);
  expect(readProject(db, file.project.id)?.project).toEqual(file.project);
  expect(readProject(db, incoming.project.id)).toBeUndefined();
  expect(getFileLinkGeneration(db)).toBe(generation);
});

test('only overwrites the exact confirmed local project and revision', () => {
  const { file } = sampleProject();
  const other = sampleProject().file;
  insertProject(db, file);
  insertProject(db, other);
  const incoming = structuredClone(file);
  incoming.project.name = 'Incoming project name';
  const edited = structuredClone(file);
  edited.project.name = 'New local name';
  const current = saveProject(db, edited, file.project.updated_at);

  expect(writeImportedProject(db, incoming, { overwrite: file.project })).toEqual({ status: 'changed', target: current });
  expect(writeImportedProject(db, incoming, { overwrite: other.project })).toEqual({ status: 'changed', target: current });
  expect(readProject(db, file.project.id)?.project).toEqual(current);

  const confirmed = writeImportedProject(db, incoming, { overwrite: current });
  expect(confirmed).toMatchObject({ status: 'imported', project: { name: 'Incoming project name', id: current.id } });
  expect(readProject(db, current.id)?.project.updated_at).not.toBe(current.updated_at);
  expect(readProject(db, other.project.id)?.project).toEqual(other.project);

  deleteProject(db, current.id);
  expect(writeImportedProject(db, incoming, { overwrite: current })).toEqual({ status: 'changed', target: undefined });
  expect(readProject(db, current.id)).toBeUndefined();
});

test.each(['insulin-pump-smartphone', 'small-satellite-system', 'drone-landing-system', 'medical-ventilator'])(
  'round-trips every row of the %s legacy example through actual SQLite WASM', (name) => {
    const fixture = parseProject(JSON.parse(readFileSync(`static/examples/${name}.stpa`, 'utf8')));
    db.transaction(() => insertProject(db, fixture));
    const written = parseProject(readProject(db, fixture.project.id));
    expect(written.project).toEqual(fixture.project);
    for (const table of tables) {
      const sort = (rows: RecordRow[]) => [...rows].sort((a, b) =>
        JSON.stringify(Object.values(a)).localeCompare(JSON.stringify(Object.values(b))));
      // Zod normalizes key order to the portable schema before comparing rowsets.
      expect(sort(written.tables[table])).toEqual(sort(fixture.tables[table]));
    }
    expect(db.selectObjects('PRAGMA foreign_key_check')).toHaveLength(0);
  }
);

test('deleting a context value removes dependent marks instead of widening a rule', () => {
  const { file, data, uca, on, variable } = sampleProject();
  data.uca_context_conditions.push({ uca_id: uca.id, variable_id: variable.id, value_id: on.id });
  db.transaction(() => insertProject(db, file));
  db.exec({ sql: 'delete from variable_values where id = ?', bind: [on.id] });
  expect(db.selectValue('select count(*) from ucas')).toBe(0);
  expect(db.selectValue('select count(*) from uca_context_conditions')).toBe(0);
});
