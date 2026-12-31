import Database from 'better-sqlite3';
import { mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { migrate } from './migrations.ts';

export const dataDir = resolve(process.env.DATA_DIR ?? 'datos');
export const dirs = {
	originals: join(dataDir, 'originales'),
	derived: join(dataDir, 'versiones'),
	uploads: join(dataDir, 'subidas'),
	exports: join(dataDir, 'exportaciones')
};

export const plain = (text: string) =>
	text.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();

let instance: Database.Database | undefined;

/** Se abre al primer uso, para que compilar la app no cree una base de datos. */
export function db() {
	if (instance) return instance;
	for (const dir of [dataDir, ...Object.values(dirs)]) mkdirSync(dir, { recursive: true });

	const database = new Database(join(dataDir, 'diario.db'));
	database.pragma('journal_mode = WAL');
	database.pragma('foreign_keys = ON');
	// Lo borrado se sobrescribe, en vez de quedar legible dentro del archivo.
	database.pragma('secure_delete = ON');
	database.function('plain', { deterministic: true }, (text) => plain(String(text ?? '')));
	database.exec(`
		CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
		CREATE TABLE IF NOT EXISTS sessions (
			token_hash TEXT PRIMARY KEY,
			expires_at INTEGER NOT NULL
		);
		CREATE TABLE IF NOT EXISTS entries (
			id INTEGER PRIMARY KEY AUTOINCREMENT,
			day TEXT NOT NULL,
			body TEXT NOT NULL,
			created_at INTEGER NOT NULL,
			updated_at INTEGER NOT NULL
		);
		CREATE INDEX IF NOT EXISTS entries_day ON entries (day);
		CREATE TABLE IF NOT EXISTS media (
			id TEXT PRIMARY KEY,
			entry_id INTEGER REFERENCES entries (id) ON DELETE SET NULL,
			position INTEGER NOT NULL DEFAULT 0,
			kind TEXT NOT NULL CHECK (kind IN ('image', 'video')),
			name TEXT NOT NULL,
			file TEXT NOT NULL,
			status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'ready', 'error')),
			width INTEGER,
			height INTEGER,
			duration REAL,
			created_at INTEGER NOT NULL
		);
		CREATE INDEX IF NOT EXISTS media_entry ON media (entry_id);
	`);
	migrate(database, join(dataDir, 'diario-antes-de-actualizar.db'));
	instance = database;
	return database;
}
