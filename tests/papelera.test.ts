import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeEach, expect, test, vi } from 'vitest';

const dir = mkdtempSync(join(tmpdir(), 'migas-'));
process.env.DATA_DIR = dir;
const { db, dirs } = await import('../src/lib/server/db.ts');
const entries = await import('../src/lib/server/entries.ts');
const media = await import('../src/lib/server/media.ts');
const places = await import('../src/lib/server/places.ts');
const summaries = await import('../src/lib/server/summaries.ts');
const tags = await import('../src/lib/server/tags.ts');
const trash = await import('../src/lib/server/trash.ts');

afterAll(() => {
	db().close();
	rmSync(dir, { recursive: true });
});

const DAY = 86_400_000;
const [amigos] = tags.allTags().map((tag) => tag.id);
let count = 0;

function file(name = `f${++count}`) {
	db()
		.prepare(`INSERT INTO media (id, kind, name, file, status, width, height, lat, lon, created_at)
		          VALUES (?, 'image', 'a.jpg', ?, 'ready', 8, 8, 40.4, -3.7, 0)`)
		.run(name, `${name}.jpg`);
	for (const path of filesOf(name)) writeFileSync(path, 'x');
	return name;
}
const filesOf = (id: string) => [
	join(dirs.originals, `${id}.jpg`),
	join(dirs.derived, `${id}.webp`),
	join(dirs.derived, `${id}-mini.webp`),
	join(dirs.uploads, `${id}.json`)
];
const onDisk = (id: string) => filesOf(id).filter((path) => existsSync(path)).length;
const save = (body: string, list: string[] = [], day = '2026-12-06') =>
	entries.saveEntry({ day, body, mood: 4, private: false, tags: [amigos], media: list });

beforeEach(async () => {
	db().exec('UPDATE entries SET deleted_at = 1');
	await trash.emptyTrash();
	trash.setTrashDays(30);
});

test('una nota en la papelera desaparece del resto de la app y vuelve completa', async () => {
	const id = await save('Cena', [file('b'), file('a')]);
	const before = entries.getEntry(id, 'all');
	const everywhere = () => [
		entries.getEntry(id, 'all'),
		entries.entriesOfPeriod('2026-12', 'all').length,
		entries.entriesBetween('2026-01-01', '2026-12-31').length,
		entries.searchEntries({ query: 'cena' }, 'shared').length,
		entries.allMedia('all').length,
		entries.neighbours('2027-01', 'all').previous,
		entries.noteRows('2026', null).length,
		places.placedPhotos().length,
		summaries.periodsWithEntries().months.length,
		tags.sharedTags().length,
		tags.tagsWithCount().find((tag) => tag.id === amigos)!.count,
		media.mediaFile('a', 'mini', 'shared')
	];
	const visible = everywhere();
	expect(visible.every(Boolean)).toBe(true);

	expect(trash.trashEntry(id)).toBe(true);
	expect(everywhere().some(Boolean)).toBe(false);
	expect(entries.setPrivate([id], true)).toBe(0);
	expect(entries.trashedEntries()).toMatchObject([{ id, body: 'Cena', tags: [{ id: amigos }], media: [{ id: 'b' }, { id: 'a' }] }]);
	// En la papelera el administrador sigue viendo sus fotos.
	expect(media.mediaFile('a', 'mini', 'all')).toBeDefined();

	expect(trash.restoreEntry(id)).toBe('2026-12-06');
	expect(entries.getEntry(id, 'all')).toEqual(before);
	expect(everywhere()).toEqual(visible);
	expect(trash.restoreEntry(id)).toBeUndefined();
});

test('el borrado definitivo quita todas las versiones y no toca otras notas ni lo que no está en la papelera', async () => {
	const [mine, other] = [file(), file()];
	const id = await save('Una', [mine]);
	const kept = await save('Otra', [other]);
	expect(await trash.eraseEntry(id)).toBe(0);
	expect(onDisk(mine)).toBe(4);

	trash.trashEntry(id);
	expect(await trash.eraseEntry(id)).toBe(1);
	expect([onDisk(mine), onDisk(other)]).toEqual([0, 4]);
	expect(db().prepare('SELECT count(*) FROM media WHERE id = ?').pluck().get(mine)).toBe(0);
	expect(db().prepare('SELECT count(*) FROM entry_tags WHERE entry_id = ?').pluck().get(id)).toBe(0);
	expect(db().prepare('SELECT count(*) FROM purges').pluck().get()).toBe(0);
	await trash.emptyTrash();
	expect(entries.getEntry(kept, 'all')).toBeDefined();
});

test('un archivo que usa otra nota se queda', async () => {
	const shared = file();
	const id = await save('Una', [shared]);
	db().prepare(`INSERT INTO media (id, entry_id, kind, name, file, status, created_at) VALUES ('copia', NULL, 'image', 'a', ?, 'ready', 0)`).run(`${shared}.jpg`);
	const kept = await save('Otra', ['copia']);
	trash.trashEntry(id);
	await trash.emptyTrash();
	expect(existsSync(join(dirs.originals, `${shared}.jpg`))).toBe(true);
	expect(entries.getEntry(kept, 'all')!.media).toHaveLength(1);
});

test('si se interrumpe, sigue después sin dejar nada a medias', async () => {
	const log = vi.spyOn(console, 'error').mockImplementation(() => {});
	const [stuck, fine] = [file(), file()];
	const id = await save('Una', [stuck, fine]);
	// Una carpeta con algo dentro donde debería estar el original: el disco no deja borrarla.
	const original = join(dirs.originals, `${stuck}.jpg`);
	rmSync(original);
	mkdirSync(join(original, 'x'), { recursive: true });

	trash.trashEntry(id);
	expect(await trash.eraseEntry(id)).toBe(1);
	expect(entries.trashedEntries()).toEqual([]);
	expect(onDisk(fine)).toBe(0);
	expect(db().prepare('SELECT id FROM purges').pluck().all()).toEqual([stuck]);

	rmdirSync(join(original, 'x'));
	rmdirSync(original);
	writeFileSync(original, 'x');
	await media.purgeFiles();
	expect(onDisk(stuck)).toBe(0);
	expect(db().prepare('SELECT count(*) FROM purges').pluck().get()).toBe(0);
	log.mockRestore();
});

test('si falla la base de datos, la nota sigue entera en la papelera', async () => {
	const mine = file();
	const id = await save('Una', [mine]);
	trash.trashEntry(id);
	db().exec(`CREATE TRIGGER falla BEFORE DELETE ON entries BEGIN SELECT RAISE(ABORT, 'corte'); END`);
	await expect(trash.eraseEntry(id)).rejects.toThrow('corte');
	db().exec('DROP TRIGGER falla');
	expect(entries.trashedEntries()[0].media).toHaveLength(1);
	expect(onDisk(mine)).toBe(4);
});

test('solo caducan las notas que llevan el plazo en la papelera', async () => {
	const now = Date.now();
	const [old, recent, live] = [await save('Vieja'), await save('Reciente'), await save('Viva', [], '2001-01-01')];
	trash.trashEntry(old, now - 30 * DAY);
	trash.trashEntry(recent, now - 29 * DAY);
	expect(trash.daysLeft(now - 29 * DAY, 30, now)).toBe(1);
	expect(trash.daysLeft(now, 30, now)).toBe(30);
	expect(trash.daysLeft(now, 0, now)).toBeNull();

	trash.setTrashDays(0);
	expect(await trash.eraseExpired(now + 999 * DAY)).toBe(0);
	expect([trash.countExpired(7, now), trash.countExpired(30, now), trash.countExpired(90, now), trash.countExpired(0, now)]).toEqual([2, 1, 0, 0]);
	trash.setTrashDays(30);
	expect(await trash.eraseExpired(now)).toBe(1);
	expect(entries.trashedEntries().map((entry) => entry.id)).toEqual([recent]);
	expect(entries.getEntry(live, 'all')).toBeDefined();
});

test('un plazo guardado que no se entiende vuelve a 30 días', () => {
	for (const bad of ['', '1', 'abc']) {
		db().prepare(`UPDATE settings SET value = ? WHERE key = 'trash-days'`).run(bad);
		expect(trash.getTrashDays()).toBe(30);
	}
});

test('al quitar una foto de una nota tampoco quedan restos', async () => {
	const [one, two] = [file(), file()];
	const id = await save('Una', [one, two]);
	await entries.saveEntry({ id, day: '2026-12-06', body: 'Una', media: [two] });
	expect([onDisk(one), onDisk(two)]).toEqual([0, 4]);
	expect(readdirSync(dirs.originals)).toContain(`${two}.jpg`);
});
