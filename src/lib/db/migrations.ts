import type { Database } from '@sqlite.org/sqlite-wasm';
import initial from './migrations/001_initial.sql?raw';
import fileLinkGeneration from './migrations/002_file_link_generation.sql?raw';

const migrations = [initial, fileLinkGeneration];
export const databaseVersion = migrations.length;

export function getFileLinkGeneration(db: Database) {
  const generation = db.selectValue('SELECT generation FROM workspace_file_links WHERE singleton = 1');
  return typeof generation === 'string' && /^[a-f0-9]{32}$/.test(generation) ? generation : undefined;
}

export function initializeDatabase(db: Database) {
  db.exec('PRAGMA foreign_keys = ON; PRAGMA trusted_schema = OFF; PRAGMA temp_store = MEMORY;');
  const version = Number(db.selectValue('PRAGMA user_version'));
  if (!Number.isSafeInteger(version) || version < 0 || version > databaseVersion) {
    throw new Error('This workspace was created by an unsupported WebSTPA version.');
  }
  for (let i = version; i < databaseVersion; i++) {
    db.transaction(() => {
      db.exec(migrations[i]);
      db.exec(`PRAGMA user_version = ${i + 1}`);
    });
  }
}
