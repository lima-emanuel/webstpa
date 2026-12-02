import type { Database } from '@sqlite.org/sqlite-wasm';
import initial from './migrations/001_initial.sql?raw';

const migrations = [initial];
export const databaseVersion = migrations.length;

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
