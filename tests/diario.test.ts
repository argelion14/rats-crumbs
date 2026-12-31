import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, test } from 'vitest';

const dir = mkdtempSync(join(tmpdir(), 'migas-'));
process.env.DATA_DIR = dir;
const { isDay, isMonth, monthCells } = await import('../src/lib/dates.ts');
const { isForeignRequest } = await import('../src/lib/server/origin.ts');
const { parseRange } = await import('../src/lib/server/range.ts');
const auth = await import('../src/lib/server/auth.ts');
const entries = await import('../src/lib/server/entries.ts');
const { db } = await import('../src/lib/server/db.ts');

afterAll(() => {
	db().close();
	rmSync(dir, { recursive: true });
});

const addMedia = (id: string) =>
	db()
		.prepare(`INSERT INTO media (id, kind, name, file, status, created_at) VALUES (?, 'image', 'a.jpg', ?, 'ready', 0)`)
		.run(id, `${id}.jpg`);

test('fechas', () => {
	expect(isDay('2024-02-29')).toBe(true);
	expect(isDay('2026-02-29')).toBe(false);
	expect(isDay('ayer')).toBe(false);
	expect(isMonth('2026-13')).toBe(false);
	// Diciembre de 2026 empieza en martes.
	expect(monthCells('2026-12').slice(0, 2)).toEqual([null, '2026-12-01']);
	expect(monthCells('2026-12')).toHaveLength(32);
});

test('trozos de vídeo', () => {
	expect(parseRange(null, 100)).toBeNull();
	expect(parseRange('bytes=0-', 100)).toEqual({ start: 0, end: 99 });
	expect(parseRange('bytes=10-500', 100)).toEqual({ start: 10, end: 99 });
	expect(parseRange('bytes=-20', 100)).toEqual({ start: 80, end: 99 });
	expect(parseRange('bytes=100-', 100)).toBe('invalid');
});

test('rechaza lo que envía otra web', () => {
	const post = (origin?: string) =>
		new Request('http://casa:8420/', { method: 'POST', headers: origin ? { origin } : {} });
	expect(isForeignRequest(post('http://casa:8420'), 'casa:8420')).toBe(false);
	expect(isForeignRequest(post('https://casa.example'), 'casa.example')).toBe(false);
	expect(isForeignRequest(post('https://otra.example'), 'casa:8420')).toBe(true);
	expect(isForeignRequest(post('null'), 'casa:8420')).toBe(true);
	expect(isForeignRequest(post(), 'casa:8420')).toBe(true);
	expect(isForeignRequest(new Request('http://casa:8420/'), 'casa:8420')).toBe(false);
});

test('la contraseña solo se crea una vez', async () => {
	expect(auth.hasPassword()).toBe(false);
	expect(await auth.checkPassword('')).toBe(false);
	expect(await auth.createPassword('queso curado')).toBe(true);
	expect(await auth.createPassword('otra distinta')).toBe(false);
	expect(await auth.checkPassword('queso curado')).toBe(true);
	expect(await auth.checkPassword('otra distinta')).toBe(false);
});

test('frena los intentos de entrada y los permite pasado un rato', () => {
	for (let i = 0; i < 10; i++) expect(auth.allowAttempt('ip', 1000)).toBe(true);
	expect(auth.allowAttempt('ip', 1000)).toBe(false);
	expect(auth.allowAttempt('otra', 1000)).toBe(true);
	expect(auth.allowAttempt('ip', 1000 + 16 * 60_000)).toBe(true);
});

describe('notas', () => {
	test('busca sin distinguir tildes ni mayúsculas, y trata % como texto', async () => {
		await entries.saveEntry({ day: '2026-10-05', body: 'Un CAFÉ en la terraza', media: [] });
		expect(entries.searchEntries({ query: 'cafe' })).toHaveLength(1);
		expect(entries.searchEntries({ query: '%' })).toHaveLength(0);
	});

	test('salta los meses vacíos', async () => {
		await entries.saveEntry({ day: '2026-12-31', body: 'Fin de año', media: [] });
		expect(entries.neighbours('2026-12')).toEqual({ previous: '2026-10', next: null });
		expect(entries.neighbours('2026-11')).toEqual({ previous: '2026-10', next: '2026-12' });
	});

	test('al editar conserva el orden, borra lo quitado y no roba archivos de otra nota', async () => {
		for (const id of ['a', 'b', 'c']) addMedia(id);
		const id = await entries.saveEntry({ day: '2026-12-01', body: '', media: ['b', 'a'] });
		expect(entries.getEntry(id)!.media.map((m) => m.id)).toEqual(['b', 'a']);

		await entries.saveEntry({ id, day: '2026-12-02', body: 'x', media: ['a'] });
		expect(entries.getEntry(id)).toMatchObject({ day: '2026-12-02', media: [{ id: 'a' }] });
		expect(db().prepare(`SELECT 1 FROM media WHERE id = 'b'`).get()).toBeUndefined();

		const other = await entries.saveEntry({ day: '2026-12-03', body: 'y', media: ['a', 'c'] });
		expect(entries.getEntry(other)!.media.map((m) => m.id)).toEqual(['c']);

		await entries.deleteEntry(id);
		expect(entries.allMedia().map((m) => m.id)).toEqual(['c']);
	});
});
