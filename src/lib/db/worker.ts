import sqlite3Init, { type Database, type SAHPoolUtil, type Sqlite3Static } from '@sqlite.org/sqlite-wasm';
import { expose } from 'comlink';
import {
  copyProject, emptyProject, parseProject, projectSchema, type Project, type StpaFile
} from '../domain/stpa-schema';
import { computeMatrix, type MatrixRequest } from '../domain/uca-matrix';
import { databaseVersion, initializeDatabase } from './migrations';
import { deleteProject, insertProject, listProjects, readProject, saveProject, searchRequirements } from './repositories/projects';

const workspace = '/workspace.db';
const staging = '/restore.db';
const backupLimit = 128 * 1024 * 1024;
let sqlite: Sqlite3Static;
let pool: SAHPoolUtil;
let database: Database | undefined;

function db() {
  if (!database) throw new Error('The local workspace is closed.');
  return database;
}
function project(id: string) {
  const result = readProject(db(), id);
  if (!result) throw new Error('Project not found.');
  return result;
}
function databaseSchema(connection: Database) {
  return JSON.stringify(connection.selectObjects(
    "SELECT type, name, tbl_name, sql FROM sqlite_schema WHERE name NOT LIKE 'sqlite_stat%' ORDER BY name"
  ));
}

const api = {
  async open(directory: string) {
    sqlite = await sqlite3Init();
    pool = await sqlite.installOpfsSAHPoolVfs({
      name: 'opfs-sahpool',
      directory,
      preserveOnInitFailure: true
    });
    pool.unlink(staging);
    database = new pool.OpfsSAHPoolDb(workspace);
    try {
      initializeDatabase(database);
    } catch (error) {
      database.close();
      database = undefined;
      throw error;
    }
  },
  close() {
    database?.close();
    database = undefined;
    pool.pauseVfs();
  },
  list: () => listProjects(db()),
  get: (id: string) => readProject(db(), id),
  create(input: Project) {
    const record = projectSchema.parse(input);
    db().transaction((connection) => insertProject(connection, emptyProject(record)));
    return record;
  },
  save: (snapshot: StpaFile, expectedUpdatedAt: string) => saveProject(db(), snapshot, expectedUpdatedAt),
  remove: (id: string) => deleteProject(db(), id),
  async importProject(input: unknown, mode: 'new' | 'overwrite' | 'copy') {
    const incoming = parseProject(input);
    const file = mode === 'copy' ? await copyProject(incoming) : incoming;
    if (mode === 'copy') file.project.name = `${file.project.name.slice(0, 493)} (copy)`;
    return db().transaction((connection) => {
      if (mode === 'overwrite') {
        const previous = connection.selectValue('SELECT updated_at FROM projects WHERE id = ?', [file.project.id]);
        if (typeof previous === 'string') {
          file.project.updated_at = new Date(Math.max(Date.now(), Date.parse(previous) + 1)).toISOString();
        }
        deleteProject(connection, file.project.id);
      }
      insertProject(connection, file);
      return file.project;
    });
  },
  search: (id: string, term: string) => searchRequirements(db(), id, term),
  matrix: (id: string, request: MatrixRequest) => computeMatrix(project(id).tables, request),
  backup() {
    db();
    return pool.exportFile(workspace);
  },
  async restore(bytes: Uint8Array) {
    const active = db();
    if (bytes.byteLength < 100 || bytes.byteLength > backupLimit) throw new Error('Invalid SQLite backup size.');
    let imported: Database | undefined;
    try {
      await pool.importDb(staging, bytes);
      imported = new sqlite.oo1.DB(staging, 'r', 'opfs-sahpool');
      imported.exec('PRAGMA trusted_schema = OFF');
      if (imported.selectValue('PRAGMA user_version') !== databaseVersion ||
          databaseSchema(imported) !== databaseSchema(active) ||
          imported.selectValue('PRAGMA integrity_check') !== 'ok' ||
          imported.selectObjects('PRAGMA foreign_key_check').length) {
        throw new Error('This is not a compatible WebSTPA workspace backup.');
      }
      const source = imported;
      const projects = listProjects(source).map(({ id }) => parseProject(readProject(source, id)));
      active.transaction(() => {
        active.exec('DELETE FROM projects');
        for (const snapshot of projects) insertProject(active, snapshot);
      });
    } finally {
      imported?.close();
      pool.unlink(staging);
    }
  }
};
export type WorkerApi = typeof api;
expose(api);
