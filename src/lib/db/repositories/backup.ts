import type { Database } from '@sqlite.org/sqlite-wasm';
import { parseProject } from '../../domain/stpa-schema';
import { databaseVersion } from '../migrations';
import { insertProject, listProjects, readProject } from './projects';

export const backupLimit = 128 * 1024 * 1024;

export function validateBackupBytes(bytes: Uint8Array) {
  if (bytes.byteLength < 100 || bytes.byteLength > backupLimit) throw new Error('Invalid SQLite backup size.');
  if (new TextDecoder().decode(bytes.subarray(0, 16)) !== 'SQLite format 3\0') {
    throw new Error('This file is not a SQLite workspace backup.');
  }
}

function databaseSchema(connection: Database) {
  return JSON.stringify(connection.selectObjects(
    "SELECT type, name, tbl_name, sql FROM sqlite_schema WHERE name NOT LIKE 'sqlite_stat%' ORDER BY name"
  ));
}

export function restoreProjects(active: Database, imported: Database) {
  imported.exec('PRAGMA trusted_schema = OFF');
  if (imported.selectValue('PRAGMA user_version') !== databaseVersion ||
      databaseSchema(imported) !== databaseSchema(active) ||
      imported.selectValue('PRAGMA integrity_check') !== 'ok' ||
      imported.selectObjects('PRAGMA foreign_key_check').length) {
    throw new Error('This is not a compatible WebSTPA workspace backup.');
  }
  const projects = listProjects(imported).map(({ id }) => parseProject(readProject(imported, id)));
  active.transaction(() => {
    active.exec('DELETE FROM projects');
    for (const snapshot of projects) insertProject(active, snapshot);
  });
}
