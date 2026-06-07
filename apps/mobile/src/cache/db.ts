import * as SQLite from 'expo-sqlite';

// lazy single connection, expo-sqlite v14 is sync at startup but queries are async
let _db: SQLite.SQLiteDatabase | null = null;

export function db(): SQLite.SQLiteDatabase {
  if (_db) return _db;
  _db = SQLite.openDatabaseSync('dietary_companion.db');
  _db.execSync(`
    PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS kv (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updated_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS pending_check_ins (
      id TEXT PRIMARY KEY,
      payload TEXT NOT NULL,
      created_at INTEGER NOT NULL,
      last_error TEXT,
      attempts INTEGER NOT NULL DEFAULT 0
    );
  `);
  return _db;
}
