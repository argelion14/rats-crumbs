import Database from 'better-sqlite3';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, expect, test } from 'vitest';

const dir = mkdtempSync(join(tmpdir(), 'migas-'));
process.env.DATA_DIR = dir;

// Una base de datos tal como la deja la versión 0.1.0, con datos.
const old = new Database(join(dir, 'diario.db'));
old.exec(`
	CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
	CREATE TABLE sessions (token_hash TEXT PRIMARY KEY, expires_at INTEGER NOT NULL);
	CREATE TABLE entries (
		id INTEGER PRIMARY KEY AUTOINCREMENT, day TEXT NOT NULL, body TEXT NOT NULL,
		created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL
	);
	CREATE TABLE media (
		id TEXT PRIMARY KEY, entry_id INTEGER REFERENCES entries (id) ON DELETE SET NULL,
		position INTEGER NOT NULL DEFAULT 0, kind TEXT NOT NULL CHECK (kind IN ('image', 'video')),
		name TEXT NOT NULL, file TEXT NOT NULL,
		status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'ready', 'error')),
		width INTEGER, height INTEGER, duration REAL, created_at INTEGER NOT NULL
	);
	INSERT INTO settings VALUES ('password', 'x:y');
	INSERT INTO entries VALUES (7, '2026-10-05', 'Nota antigua', 1, 2);
	INSERT INTO media VALUES ('foto', 7, 0, 'image', 'a.jpg', 'foto.jpg', 'ready', 10, 20, NULL, 3);
`);
old.close();

const { db } = await import('../src/lib/server/db.ts');
const { MIGRATIONS } = await import('../src/lib/server/migrations.ts');
const entries = await import('../src/lib/server/entries.ts');
const tags = await import('../src/lib/server/tags.ts');
const { parseMood } = await import('../src/lib/moods.ts');

afterAll(() => {
	db().close();
	rmSync(dir, { recursive: true });
});

const idOf = (name: string) => tags.allTags().find((tag) => tag.name === name)!.id;

test('la migración conserva los datos de la versión 0.1.0 y deja una copia', () => {
	expect(entries.getEntry(7, 'all')).toMatchObject({
		day: '2026-10-05',
		body: 'Nota antigua',
		mood: null,
		tags: [],
		media: [{ id: 'foto', name: 'a.jpg', width: 10 }]
	});
	expect(db().pragma('user_version', { simple: true })).toBe(MIGRATIONS.length);
	expect(db().prepare(`SELECT value FROM settings WHERE key = 'password'`).get()).toEqual({ value: 'x:y' });

	const backup = join(dir, 'diario-antes-de-actualizar.db');
	expect(existsSync(backup)).toBe(true);
	const copy = new Database(backup, { readonly: true });
	expect(copy.prepare('SELECT body FROM entries').all()).toEqual([{ body: 'Nota antigua' }]);
	expect(copy.pragma('user_version', { simple: true })).toBe(0);
	copy.close();
});

test('trae seis etiquetas, que se pueden crear, cambiar y borrar', () => {
	expect(tags.allTags().map((tag) => tag.name)).toEqual(['Amigos', 'Comida', 'Familia', 'Ocio', 'Trabajo', 'Viajes']);
	const { id } = tags.createTag('  Música   en directo ');
	expect(tags.allTags()).toContainEqual({ id, name: 'Música en directo', color: expect.stringMatching(/^#\w{6}$/) });
	expect(() => tags.createTag('MUSICA en directo')).toThrow('Ya hay');
	expect(() => tags.createTag(' ')).toThrow('Escribe');
	tags.updateTag(id, 'música en directo', '#AABBCC');
	expect(tags.allTags()).toContainEqual({ id, name: 'música en directo', color: '#aabbcc' });
	expect(() => tags.updateTag(id, 'viajes', '#aabbcc')).toThrow('Ya hay');
	expect(() => tags.updateTag(id, 'a', 'red;}')).toThrow('color');
	tags.deleteTag(id);
	expect(() => tags.updateTag(id, 'a', '#aabbcc')).toThrow('ya no existe');
});

test('una nota guarda varias etiquetas y borrar una no borra la nota', async () => {
	const [viajes, comida] = [idOf('Viajes'), idOf('Comida')];
	const id = await entries.saveEntry({
		day: '2026-12-01',
		body: 'Pulpo en Vigo',
		mood: 5,
		tags: [viajes, comida, comida, 9999],
		media: []
	});
	expect(entries.getEntry(id, 'all')).toMatchObject({ mood: 5, tags: [{ name: 'Comida' }, { name: 'Viajes' }] });
	expect(tags.tagsWithCount().find((tag) => tag.id === viajes)!.count).toBe(1);

	tags.deleteTag(comida);
	expect(entries.getEntry(id, 'all')).toMatchObject({ body: 'Pulpo en Vigo', tags: [{ name: 'Viajes' }] });

	await entries.saveEntry({ id, day: '2026-12-01', body: 'Pulpo', mood: null, tags: [], media: [] });
	expect(entries.getEntry(id, 'all')).toMatchObject({ mood: null, tags: [] });
});

test('filtra por texto, etiqueta y estado de ánimo a la vez', async () => {
	const amigos = idOf('Amigos');
	const save = (body: string, mood: number | null, list: number[]) =>
		entries.saveEntry({ day: '2026-12-02', body, mood, tags: list, media: [] });
	const a = await save('Cena larga', 4, [amigos]);
	const b = await save('Cena corta', 2, [amigos]);
	const c = await save('Cena sola', 4, []);
	const ids = (filter: Parameters<typeof entries.searchEntries>[0]) =>
		entries.searchEntries(filter, 'all').map((entry) => entry.id).sort((x, y) => x - y);
	expect(ids({ query: 'cena' })).toEqual([a, b, c]);
	expect(ids({ tag: amigos })).toEqual([a, b]);
	expect(ids({ mood: 4 })).toEqual([a, c]);
	expect(ids({ query: 'CENA', tag: amigos, mood: 4 })).toEqual([a]);
	expect(ids({ query: 'corta', mood: 4 })).toEqual([]);
});

test('solo admite los cinco niveles', () => {
	expect(['1', '5', 3].map(parseMood)).toEqual([1, 5, 3]);
	expect(['0', '6', '2.5', '', null, 'bien'].map(parseMood)).toEqual(Array(6).fill(null));
});
