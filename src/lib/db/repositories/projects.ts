import type { Database } from '@sqlite.org/sqlite-wasm';
import {
  appVersion, childScopes, emptyProject, keys, parseProject, rowKey, schemaVersion, tables,
  type Project, type RecordRow, type StpaFile, type Table, type Tables
} from '../../domain/stpa-schema';

export function encodeBytes(bytes: Uint8Array): string {
  let binary = '';
  for (let start = 0; start < bytes.length; start += 8192) {
    binary += String.fromCharCode(...bytes.subarray(start, start + 8192));
  }
  return btoa(binary);
}
export function decodeBytes(value: string): Uint8Array {
  return Uint8Array.from(atob(value), (character) => character.charCodeAt(0));
}

export function listProjects(db: Database): Project[] {
  return db.selectObjects('SELECT * FROM projects ORDER BY updated_at DESC, name') as Project[];
}
function readProjectRecord(db: Database, id: string) {
  return db.selectObject('SELECT * FROM projects WHERE id = ?', [id]) as Project | undefined;
}
export function readProject(db: Database, id: string): StpaFile | undefined {
  const project = readProjectRecord(db, id);
  if (!project) return;
  const data = emptyProject(project).tables;
  for (const table of tables) {
    const scope = childScopes[table];
    const sql = scope
      ? `SELECT a.* FROM "${table}" a JOIN "${scope[1]}" p ON p.id = a."${scope[0]}" WHERE p.project_id = ? ORDER BY a.rowid`
      : `SELECT * FROM "${table}" WHERE project_id = ? ORDER BY rowid`;
    const records = db.selectObjects(sql, [id]);
    if (table === 'project_attachments') {
      for (const record of records) record.data = encodeBytes(record.data as Uint8Array);
    }
    (data[table] as unknown[]) = records;
  }
  return { schemaVersion, appVersion, exportedAt: new Date().toISOString(), project, tables: data };
}

function writeRow(db: Database, table: Table | 'projects', row: RecordRow, update: boolean) {
  const columns = Object.keys(row);
  const primary = table === 'projects' ? ['id'] : keys(table);
  const editable = columns.filter((column) => !primary.includes(column));
  const quoted = columns.map((column) => `"${column}"`).join(', ');
  const values = columns.map((column) =>
    table === 'project_attachments' && column === 'data' ? decodeBytes(String(row[column])) : row[column]
  );
  const conflict = update && editable.length
    ? ` ON CONFLICT(${primary.join(', ')}) DO UPDATE SET ${editable.map((column) => `"${column}" = excluded."${column}"`).join(', ')}`
    : '';
  db.exec({ sql: `INSERT INTO "${table}" (${quoted}) VALUES (${columns.map(() => '?').join(', ')})${conflict}`, bind: values });
}

/** Insert parent components before their children regardless of portable row order. */
function sortedComponents(data: Tables['components']): Tables['components'] {
  const children = new Map<string | null, Tables['components']>();
  for (const component of data) {
    const siblings = children.get(component.parent_id) ?? [];
    siblings.push(component);
    children.set(component.parent_id, siblings);
  }
  const result = [...(children.get(null) ?? [])];
  for (let i = 0; i < result.length; i++) {
    for (const child of children.get(result[i].id) ?? []) result.push(child);
  }
  return result;
}

export function insertProject(db: Database, file: StpaFile) {
  writeRow(db, 'projects', file.project, false);
  for (const table of tables) {
    const rows = table === 'components' ? sortedComponents(file.tables.components) : file.tables[table];
    for (const row of rows) writeRow(db, table, row, false);
  }
}

export function deleteProject(db: Database, id: string) {
  db.exec({ sql: 'DELETE FROM projects WHERE id = ?', bind: [id] });
}

export type ImportMode = 'new' | 'copy' | { overwrite: Project };

export function writeImportedProject(db: Database, file: StpaFile, mode: ImportMode) {
  return db.transaction(() => {
    let project = file.project;
    if (typeof mode === 'object') {
      const expected = mode.overwrite;
      const current = readProjectRecord(db, project.id);
      if (!current || current.id !== expected.id || current.updated_at !== expected.updated_at ||
          current.created_at !== expected.created_at || current.name !== expected.name ||
          current.description !== expected.description) {
        return { status: 'changed', target: current } as const;
      }
      project = {
        ...project,
        updated_at: new Date(Math.max(Date.now(), Date.parse(current.updated_at) + 1)).toISOString()
      };
      deleteProject(db, current.id);
    }
    insertProject(db, { ...file, project });
    return { status: 'imported', project } as const;
  });
}

export function saveProject(db: Database, input: StpaFile, expectedUpdatedAt: string): Project {
  const next = parseProject(input);
  return db.transaction(() => {
    const current = readProject(db, next.project.id);
    if (!current || current.project.updated_at !== expectedUpdatedAt) {
      throw new Error('The project changed in another operation. Reopen it to edit the current version.');
    }
    const updated = Math.max(Date.now(), Date.parse(current.project.updated_at) + 1);
    next.project.created_at = current.project.created_at;
    next.project.updated_at = new Date(updated).toISOString();
    writeRow(db, 'projects', next.project, true);

    const after = new Map(tables.map((table) =>
      [table, new Set((next.tables[table] as RecordRow[]).map((row) => rowKey(table, row)))]));
    for (const table of [...tables].reverse()) {
      const primary = keys(table);
      for (const row of current.tables[table] as RecordRow[]) {
        if (after.get(table)?.has(rowKey(table, row))) continue;
        db.exec({
          sql: `DELETE FROM "${table}" WHERE ${primary.map((column) => `"${column}" = ?`).join(' AND ')}`,
          bind: primary.map((column) => row[column])
        });
      }
    }

    for (const table of tables) {
      const prior = new Map((current.tables[table] as RecordRow[]).map((row) => [rowKey(table, row), row]));
      const rows = table === 'components' ? sortedComponents(next.tables.components) : next.tables[table];
      for (const row of rows as RecordRow[]) {
        const previous = prior.get(rowKey(table, row));
        if (!previous || Object.keys(row).some((column) => row[column] !== previous[column])) {
          writeRow(db, table, row, Boolean(previous));
        }
      }
    }
    return next.project;
  });
}

export type RequirementMatch = {
  id: string;
  domain: 'safety_constraint' | 'safety' | 'security' | 'business' | 'consolidated_resource';
  code: string;
  priority: string;
  requirement_text: string;
};
export function searchRequirements(db: Database, projectId: string, term: string): RequirementMatch[] {
  const query = term.trim().slice(0, 500);
  return db.selectObjects(`
    SELECT id, domain, code, priority, requirement_text
    FROM unified_requirements_view
    WHERE project_id = ? AND instr(lower(code || ' ' || requirement_text || ' ' || mechanism || ' ' || performance_req), lower(?)) > 0
    ORDER BY domain, code
    LIMIT 100
  `, [projectId, query]) as RequirementMatch[];
}
