import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, expect, test } from 'vitest';

const dir = mkdtempSync(join(tmpdir(), 'migas-'));
process.env.DATA_DIR = dir;
const { isPeriod, periodName, periodTitle } = await import('../src/lib/periods.ts');
const { db } = await import('../src/lib/server/db.ts');
const entries = await import('../src/lib/server/entries.ts');
const tags = await import('../src/lib/server/tags.ts');
const summaries = await import('../src/lib/server/summaries.ts');

afterAll(() => {
	db().close();
	rmSync(dir, { recursive: true });
});

const [amigos, comida] = tags.allTags().map((tag) => tag.id);
let count = 0;
function photo(place: [number, number] | null = null, kind = 'image') {
	const id = `m${++count}`;
	db()
		.prepare(`INSERT INTO media (id, kind, name, file, status, lat, lon, created_at) VALUES (?, ?, 'a', 'a', 'ready', ?, ?, 0)`)
		.run(id, kind, place?.[0] ?? null, place?.[1] ?? null);
	return id;
}
const note = (day: string, body: string, mood: number | null = null, list: number[] = [], media: string[] = []) =>
	entries.saveEntry({ day, body, mood, tags: list, media });

test('periodos', () => {
	expect(['2026', '2026-12'].every(isPeriod)).toBe(true);
	expect(['', '26', '2026-13', '2026-1', '2026-12-01', 'abcd'].some(isPeriod)).toBe(false);
	expect(periodTitle('2026')).toBe('Año 2026');
	expect(periodName('2026-12')).toBe('diciembre de 2026');
});

test('reparte la selección entre los grupos', () => {
	const items = ['a9', 'a8', 'a7', 'b1', 'c5'];
	expect(summaries.spread(items, (i) => i[0], (i) => +i[1], 4)).toEqual(['a9', 'c5', 'b1', 'a8']);
	expect(summaries.spread(items, (i) => i[0], (i) => +i[1], 99)).toHaveLength(5);
	expect(summaries.spread([], String, Number, 3)).toEqual([]);
});

test('calcula los datos del mes y del año', async () => {
	const vigo = photo([42.24, -8.72]);
	const near = photo([42.25, -8.73]);
	const madrid = photo([40.41, -3.7]);
	await note('2026-12-06', 'Una', 5, [amigos, comida], [vigo, near, photo(null, 'video')]);
	await note('2026-12-06', 'Dos', 2, [amigos]);
	await note('2026-12-09', 'Tres', null, [], [madrid]);
	await note('2026-11-01', 'Otro mes', 3);
	await note('2025-12-06', 'Otro año', 1);

	expect(summaries.computeStats('2026-12')).toMatchObject({
		days: 2,
		entries: 3,
		photos: 3,
		videos: 1,
		places: 2,
		tags: [
			{ name: 'Amigos', count: 2 },
			{ name: 'Comida', count: 1 }
		],
		mood: [{ at: 6, average: 3.5, count: 2 }]
	});
	expect(summaries.computeStats('2026')).toMatchObject({
		entries: 4,
		mood: [
			{ at: 11, average: 3 },
			{ at: 12, average: 3.5 }
		]
	});
	expect(summaries.periodsWithEntries()).toEqual({
		years: ['2026', '2025'],
		months: ['2026-12', '2026-11', '2025-12']
	});
});

test('volver a generar conserva el texto y la selección propia', async () => {
	expect(summaries.generateSummary('2024')).toBe(false);
	expect(summaries.generateSummary('2026-12')).toBe(true);
	const first = summaries.getSummary('2026-12')!;
	expect(first.entries).toHaveLength(3);
	const chosen = first.entries[0].id;
	summaries.saveSummary('2026-12', 'Un gran mes', { entries: [chosen], media: ['m3'] });

	await note('2026-12-20', 'Nueva', 4);
	summaries.generateSummary('2026-12');
	const second = summaries.getSummary('2026-12')!;
	expect(second).toMatchObject({ note: 'Un gran mes', stats: { entries: 4 } });
	expect(second.entries.map((entry) => entry.id)).toEqual([chosen]);
	expect(second.media.map((item) => item.id)).toEqual(['m3']);

	// Lo borrado deja de salir y no rompe el resumen.
	db().prepare('UPDATE entries SET deleted_at = 1 WHERE id = ?').run(chosen);
	expect(summaries.getSummary('2026-12')!.entries).toEqual([]);

	// Si se acepta la propuesta, las notas nuevas pueden entrar en ella.
	const offered = summaries.getSummary('2026-12')!.stats.suggested;
	summaries.saveSummary('2026-12', 'x', {
		entries: offered.entries.filter((id) => id !== chosen),
		media: offered.media.filter((id) => id === 'm3')
	});
	await note('2026-12-25', 'Navidad', 5);
	summaries.generateSummary('2026-12');
	expect(summaries.getSummary('2026-12')!.entries.map((entry) => entry.body)).toEqual(['Dos', 'Tres', 'Nueva', 'Navidad']);

	expect(summaries.listSummaries()).toEqual(['2026-12']);
	summaries.deleteSummary('2026-12');
	expect(summaries.getSummary('2026-12')).toBeUndefined();
	expect(entries.entriesOfPeriod('2026-12', 'all')).toHaveLength(4);
});
