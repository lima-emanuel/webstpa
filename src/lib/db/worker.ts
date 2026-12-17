import sqlite3Init, { type Database, type SAHPoolUtil, type Sqlite3Static } from '@sqlite.org/sqlite-wasm';
import { expose } from 'comlink';
import {
  copyProject, emptyProject, parseProject, projectSchema, type Project, type StpaFile
} from '../domain/stpa-schema';
import { computeMatrix, type MatrixRequest } from '../domain/uca-matrix';
import { getFileLinkGeneration, initializeDatabase } from './migrations';
import { deleteProject, insertProject, listProjects, readProject, saveProject, searchRequirements } from './repositories/projects';
import { readBackupProjects, restoreProjects, validateBackupBytes } from './repositories/backup';

const workspace = '/workspace.db';
const staging = '/restore.db';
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
  fileLinkGeneration: () => getFileLinkGeneration(db()),
  create(input: Project) {
    const record = projectSchema.parse(input);
    db().transaction((connection) => insertProject(connection, emptyProject(record)));
    return record;
  },
  save: (snapshot: StpaFile, expectedUpdatedAt: string) => saveProject(db(), snapshot, expectedUpdatedAt),
  remove: (id: string) => deleteProject(db(), id),
  async importProject(input: unknown, mode: 'new' | 'overwrite' | 'copy', copySuffix = ' (copy)') {
    const incoming = parseProject(input);
    const file = mode === 'copy' ? await copyProject(incoming) : incoming;
    if (mode === 'copy') {
      const suffix = copySuffix.slice(0, 499);
      file.project.name = file.project.name.slice(0, 500 - suffix.length) + suffix;
    }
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
    validateBackupBytes(bytes);
    let imported: Database | undefined;
    let projects: StpaFile[];
    try {
      await pool.importDb(staging, bytes);
      imported = new sqlite.oo1.DB(staging, 'r', 'opfs-sahpool');
      projects = readBackupProjects(active, imported);
    } finally {
      imported?.close();
      pool.unlink(staging);
    }
    return restoreProjects(active, projects);
  }
};
export type WorkerApi = typeof api;
expose(api);
