import { readFileSync } from 'node:fs';
import init, { type Database, type Sqlite3Static } from '@sqlite.org/sqlite-wasm';
import { afterEach, beforeAll, beforeEach, expect, test } from 'vitest';
import { uuidv7 } from 'uuidv7';
import { initializeDatabase } from '../src/lib/db/migrations';
import { deleteProject, insertProject, readProject, saveProject } from '../src/lib/db/repositories/projects';
import { parseProject, tables, type RecordRow } from '../src/lib/domain/stpa-schema';
import { sampleProject } from './test-data';

let sqlite: Sqlite3Static;
let db: Database;
beforeAll(async () => { sqlite = await init(); });
beforeEach(() => { db = new sqlite.oo1.DB(':memory:'); initializeDatabase(db); });
afterEach(() => db.close());

test('applies migration once and seeds seven fixed resources', () => {
  expect(db.selectValue('pragma user_version')).toBe(1);
  expect(db.selectValue('pragma foreign_keys')).toBe(1);
  expect(db.selectValue('select count(*) from performance_resources')).toBe(7);
  initializeDatabase(db);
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
  data.component_links.push({ ...data.component_links[0], id: uuidv7() });
  file.project.name = 'Invalid revision';
  expect(() => saveProject(db, file, revision.updated_at)).toThrow(/UNIQUE/);
  expect(readProject(db, file.project.id)?.project.name).toBe('Saved revision');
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
