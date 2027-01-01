import type Database from 'better-sqlite3';
import { rmSync } from 'node:fs';

const START_TAGS = [
	['Viajes', '#3f8fc4'],
	['Comida', '#d9822b'],
	['Amigos', '#8a63c9'],
	['Familia', '#c9476b'],
	['Trabajo', '#6b7785'],
	['Ocio', '#3e9b6e']
];

/**
 * Cambios sobre las tablas de la primera versión, en orden. PRAGMA user_version guarda cuántos se han
 * aplicado. Solo se añaden al final: los publicados ya están en diarios reales y no se tocan.
 */
export const MIGRATIONS: ((db: Database.Database) => unknown)[] = [
	// 1. Etiquetas y estado de ánimo.
	(db) => {
		db.exec(`
			CREATE TABLE tags (
				id INTEGER PRIMARY KEY AUTOINCREMENT,
				name TEXT NOT NULL,
				-- El nombre sin tildes ni mayúsculas, para no repetir etiquetas.
				key TEXT NOT NULL UNIQUE,
				color TEXT NOT NULL
			);
			CREATE TABLE entry_tags (
				entry_id INTEGER NOT NULL REFERENCES entries (id) ON DELETE CASCADE,
				tag_id INTEGER NOT NULL REFERENCES tags (id) ON DELETE CASCADE,
				PRIMARY KEY (entry_id, tag_id)
			) WITHOUT ROWID;
			CREATE INDEX entry_tags_tag ON entry_tags (tag_id);
			ALTER TABLE entries ADD COLUMN mood INTEGER CHECK (mood BETWEEN 1 AND 5);
		`);
		const add = db.prepare('INSERT INTO tags (name, key, color) VALUES (?, plain(?), ?)');
		for (const [name, color] of START_TAGS) add.run(name, name, color);
	},
	// 2. Ubicación y fecha de las fotos.
	(db) =>
		db.exec(`
			ALTER TABLE media ADD COLUMN lat REAL;
			ALTER TABLE media ADD COLUMN lon REAL;
			-- Fecha y hora de la cámara, sin zona horaria.
			ALTER TABLE media ADD COLUMN taken_at TEXT;
			-- 0: faltan por leer los metadatos del original.
			ALTER TABLE media ADD COLUMN info_read INTEGER NOT NULL DEFAULT 0;
			-- 1: la ubicación se puso, corrigió o quitó a mano, y manda sobre la de la cámara.
			ALTER TABLE media ADD COLUMN place_edited INTEGER NOT NULL DEFAULT 0;
		`),
	// 3. Resúmenes de un mes o de un año.
	(db) =>
		db.exec(`
			CREATE TABLE summaries (
				-- «2026» o «2026-12».
				period TEXT PRIMARY KEY,
				note TEXT NOT NULL DEFAULT '',
				-- Lo calculado, en JSON. Se sustituye al volver a generar.
				stats TEXT NOT NULL,
				-- Momentos elegidos a mano, en JSON. NULL: los propuestos.
				picks TEXT,
				generated_at INTEGER NOT NULL
			) WITHOUT ROWID;
		`),
	// 4. Usuarios y notas «Solo para mí».
	(db) =>
		db.exec(`
			CREATE TABLE users (
				id INTEGER PRIMARY KEY AUTOINCREMENT,
				name TEXT NOT NULL,
				-- El nombre sin tildes ni mayúsculas, para no tener dos casi iguales.
				key TEXT NOT NULL UNIQUE,
				role TEXT NOT NULL CHECK (role IN ('admin', 'reader')),
				password TEXT NOT NULL,
				active INTEGER NOT NULL DEFAULT 1,
				created_at INTEGER NOT NULL,
				last_seen INTEGER
			);
			CREATE UNIQUE INDEX users_one_admin ON users (role) WHERE role = 'admin';
			-- Las sesiones abiertas no eran de nadie en concreto: hay que volver a entrar una vez.
			DROP TABLE sessions;
			CREATE TABLE sessions (
				token_hash TEXT PRIMARY KEY,
				user_id INTEGER NOT NULL REFERENCES users (id) ON DELETE CASCADE,
				expires_at INTEGER NOT NULL
			);
			CREATE INDEX sessions_user ON sessions (user_id);
			-- 1: «Solo para mí». Es también el valor de todas las notas que ya existían.
			ALTER TABLE entries ADD COLUMN private INTEGER NOT NULL DEFAULT 1;
		`),
	// 5. Papelera.
	(db) =>
		db.exec(`
			-- Cuándo fue a la papelera. NULL: no está en ella.
			ALTER TABLE entries ADD COLUMN deleted_at INTEGER;
			CREATE INDEX entries_deleted ON entries (deleted_at) WHERE deleted_at IS NOT NULL;
			-- Las notas que no están en la papelera. Toda la app lee de aquí.
			CREATE VIEW notes AS SELECT * FROM entries WHERE deleted_at IS NULL;
			-- Archivos por borrar del disco. La fila se quita cuando ya no queda ninguno: si se corta, se sigue después.
			CREATE TABLE purges (
				id TEXT PRIMARY KEY,
				kind TEXT NOT NULL,
				file TEXT NOT NULL
			) WITHOUT ROWID;
		`),
	// 6. Borradores.
	(db) =>
		db.exec(`
			-- Sube con cada cambio de la nota, para avisar antes de pisar lo hecho en otro dispositivo.
			ALTER TABLE entries ADD COLUMN revision INTEGER NOT NULL DEFAULT 1;
			CREATE TABLE drafts (
				-- La nota, o 0 si es una nueva.
				note INTEGER PRIMARY KEY,
				-- Cambia cada vez que se guarda.
				token TEXT NOT NULL,
				content TEXT NOT NULL,
				-- Versión de la nota sobre la que se escribió.
				base INTEGER,
				saved_at INTEGER NOT NULL
			);
		`)
];

/** Aplica lo que falte, todo o nada. Si ya hay notas, antes deja una copia de la base de datos. */
export function migrate(db: Database.Database, backup: string) {
	const done = db.pragma('user_version', { simple: true }) as number;
	if (done >= MIGRATIONS.length) return;
	if (db.prepare('SELECT 1 FROM entries').get()) {
		rmSync(backup, { force: true });
		db.prepare('VACUUM INTO ?').run(backup);
	}
	db.transaction(() => {
		for (const step of MIGRATIONS.slice(done)) step(db);
		db.pragma(`user_version = ${MIGRATIONS.length}`);
	})();
}
