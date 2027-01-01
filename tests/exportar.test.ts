import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import sharp from 'sharp';
import { afterAll, beforeEach, expect, test, vi } from 'vitest';

const dir = mkdtempSync(join(tmpdir(), 'migas-'));
process.env.DATA_DIR = dir;
// En Windows, un archivo que sharp tiene en su caché no se puede borrar.
sharp.cache(false);

type Data = ReturnType<typeof import('../src/lib/server/export-data.ts').collect>['data'];
const compile = vi.hoisted(() => vi.fn());
vi.mock('../src/lib/server/pdf.ts', async (original) => ({
	...(await original<typeof import('../src/lib/server/pdf.ts')>()),
	compile
}));
const { db, dirs } = await import('../src/lib/server/db.ts');
const entries = await import('../src/lib/server/entries.ts');
const tags = await import('../src/lib/server/tags.ts');
const summaries = await import('../src/lib/server/summaries.ts');
const { collect, readRequest, rich } = await import('../src/lib/server/export-data.ts');
const { attachment } = await import('../src/lib/server/download.ts');
const exports = await import('../src/lib/server/exports.ts');

afterAll(() => {
	db().close();
	rmSync(dir, { recursive: true });
});

const [amigos, comida] = tags.allTags().map((tag) => tag.id);
const image = await sharp({ create: { width: 1600, height: 1200, channels: 3, background: '#c58' } }).webp().toBuffer();

function media(id: string, kind = 'image', place = true) {
	db()
		.prepare(
			`INSERT INTO media (id, kind, name, file, status, width, height, duration, lat, lon, created_at)
			 VALUES (?, ?, 'a', 'a', 'ready', 1600, 1200, 32.4, ?, ?, 0)`
		)
		.run(id, kind, place ? 40.4168 : null, place ? -3.7038 : null);
	writeFileSync(join(dirs.derived, kind === 'image' ? `${id}.webp` : `${id}-mini.webp`), image);
	return id;
}
const foto = media('foto');
const video = media('video', 'video', false);
await entries.saveEntry({ day: '2026-12-06', body: 'Comida 🎉\ncon todos', mood: 5, tags: [amigos], media: [foto, video] });
await entries.saveEntry({ day: '2026-12-09', body: 'Otra', mood: 2, tags: [comida], media: [] });
await entries.saveEntry({ day: '2025-01-31', body: 'Vieja', tags: [amigos], media: [] });

const ask = (values: Record<string, string | string[]>) => {
	const form = new FormData();
	for (const [name, value] of Object.entries(values)) for (const item of [value].flat()) form.append(name, item);
	return readRequest(form);
};
const days = (data: Data) => data.months.flatMap((month) => month.days.map((day) => day.title));
const notes = (data: Data) => data.months.flatMap((month) => month.days.flatMap((day) => day.entries));
const all = { alcance: 'todo', fotos: 'on', animo: 'on' };

beforeEach(async () => {
	for (const { id } of exports.listExports()) await exports.deleteExport(id);
	compile.mockReset().mockImplementation(async (folder: string) => {
		writeFileSync(join(folder, 'salida.pdf'), '%PDF-prueba');
		return join(folder, 'salida.pdf');
	});
});
const settled = () =>
	vi.waitFor(() => expect(exports.listExports().every((job) => ['ready', 'failed'].includes(job.status))).toBe(true));

test('elige las notas del alcance pedido, de la más antigua a la más nueva', () => {
	expect(days(collect(ask(all)).data)).toEqual([
		'Viernes, 31 de enero de 2025',
		'Domingo, 6 de diciembre de 2026',
		'Miércoles, 9 de diciembre de 2026'
	]);
	expect(days(collect(ask({ alcance: 'mes', mes: '2025-01' })).data)).toHaveLength(1);
	expect(days(collect(ask({ alcance: 'ano', ano: '2026' })).data)).toHaveLength(2);
	expect(days(collect(ask({ alcance: 'rango', desde: '2025-01-31', hasta: '2026-12-06' })).data)).toHaveLength(2);
	const { data } = collect(ask({ alcance: 'todo', etiqueta: [String(amigos)] }));
	expect(days(data)).toHaveLength(2);
	expect(data.filter).toHaveLength(1);
});

test('explica lo que falta en el formulario', () => {
	expect(() => ask({ alcance: 'rango', desde: '2026-12-09', hasta: '2026-12-01' })).toThrow('anterior');
	expect(() => ask({ alcance: 'rango', desde: '', hasta: '' })).toThrow('fechas');
	expect(() => ask({ alcance: 'mes', mes: '../etc' })).toThrow('Elige');
	expect(() => ask({ alcance: 'mes', mes: '2026' })).toThrow('Elige');
	expect(() => ask({ alcance: 'ano', ano: '2026-12' })).toThrow('Elige');
	expect(() => ask({})).toThrow('Elige');
	expect(() => collect(ask({ alcance: 'ano', ano: '1999' }))).toThrow('No hay notas');
	expect(() => collect(ask({ alcance: 'todo', etiqueta: '9999' }))).toThrow('etiquetas');
	expect(() => collect(ask({ alcance: 'resumen', resumen: '2024' }))).toThrow('ya no existe');
});

test('las ubicaciones solo salen si se piden', () => {
	expect(JSON.stringify(collect(ask(all)).data)).not.toMatch(/40[.,]41|openstreetmap/);
	const [, note] = notes(collect(ask({ ...all, ubicaciones: 'on' })).data);
	expect(note.photos.map((photo) => photo.place?.name)).toEqual(['40.41680, -3.70380', undefined]);
	const [, bare] = notes(collect(ask({ alcance: 'todo', ubicaciones: 'on' })).data);
	expect(bare).toMatchObject({ photos: [], mood: null, places: [{ name: '40.41680, -3.70380' }] });
});

test('de los vídeos da la fecha y la duración', () => {
	const [, note] = notes(collect(ask(all)).data);
	expect(note.mood).toEqual({ level: 5, name: 'Muy bien' });
	expect(note.photos.map((photo) => photo.video)).toEqual([null, 'Vídeo de 0:32, 6 de diciembre de 2026']);
	expect(collect(ask(all)).data.counts).toBe('3 notas, 1 foto y 1 vídeo');
});

test('separa los emojis enteros y permite partir palabras muy largas', () => {
	expect(rich('Año 👩‍👩‍👧‍👦🇪🇸 1\n\n❤️')).toEqual([['Año ', { emoji: '👩‍👩‍👧‍👦' }, { emoji: '🇪🇸' }, ' 1'], [], [{ emoji: '❤️' }]]);
	expect(rich('')).toEqual([]);
	expect(rich('a'.repeat(35))[0][0]).toContain('\u200b');
});

test('el nombre del archivo llega entero al navegador', () => {
	expect(attachment("Rat's Crumbs, año (1).pdf")).toBe("attachment; filename*=UTF-8''Rat%27s%20Crumbs%2C%20a%C3%B1o%20%281%29.pdf");
});

test('un resumen lleva su texto, sus cifras y sus momentos', () => {
	summaries.generateSummary('2026-12');
	summaries.saveSummary('2026-12', 'Buen mes', { entries: [], media: ['foto'] });
	const { data } = collect(ask({ alcance: 'resumen', resumen: '2026-12', fotos: 'on', animo: 'on' }));
	expect(data).toMatchObject({ title: 'Resumen de diciembre de 2026', counts: null, months: [], summary: { note: [['Buen mes']] } });
	expect(data.summary!.photos).toHaveLength(1);
	expect(data.summary!.mood!.points).toEqual([[5 / 30, 5], [8 / 30, 2]]);
	expect(data.summary!.figures.flat()).not.toContain('Lugares');
	const other = collect(ask({ alcance: 'resumen', resumen: '2026-12', fotos: 'on', etiqueta: String(comida) })).data;
	expect(other.summary).toMatchObject({ photos: [], mood: null });
});

test('crea el PDF con fotos reducidas y borra lo intermedio', async () => {
	compile.mockImplementationOnce(async (folder: string) => {
		expect(readFileSync(join(folder, 'foto.pdf'), 'latin1')).toContain('/Width 1100/Height 825/ColorSpace/DeviceRGB');
		writeFileSync(join(folder, 'salida.pdf'), '%PDF-prueba');
		return join(folder, 'salida.pdf');
	});
	const id = exports.createExport(ask(all));
	expect(exports.exportFile(id)).toBeUndefined();
	await settled();
	expect(exports.listExports()).toMatchObject([{ id, status: 'ready', done: 2, total: 2, size: 11, missing: 0 }]);
	await vi.waitFor(() => expect(readdirSync(dirs.exports)).toEqual([`${id}.pdf`]));
	expect(exports.exportFile(id)?.name).toBe("Rat's Crumbs, todo el diario.pdf");

	await exports.deleteOldExports(Date.now() + 23 * 3_600_000);
	expect(existsSync(join(dirs.exports, `${id}.pdf`))).toBe(true);
	await exports.deleteOldExports(Date.now() + 25 * 3_600_000);
	expect(readdirSync(dirs.exports)).toEqual([]);
	expect(exports.listExports()).toEqual([]);
});

test('si falta una foto, el PDF sale y lo cuenta', async () => {
	rmSync(join(dirs.derived, 'foto.webp'));
	exports.createExport(ask(all));
	await settled();
	expect(exports.listExports()).toMatchObject([{ status: 'ready', missing: 1 }]);
	writeFileSync(join(dirs.derived, 'foto.webp'), image);
});

test('un fallo no detiene la cola ni deja textos en el registro', async () => {
	const log = vi.spyOn(console, 'error').mockImplementation(() => {});
	compile.mockRejectedValueOnce(Object.assign(new Error('Comida con todos'), { code: 1 }));
	exports.createExport(ask(all));
	exports.createExport(ask(all));
	await settled();
	expect(exports.listExports().map((job) => job.status)).toEqual(['ready', 'failed']);
	expect(log.mock.calls).toEqual([['No se pudo crear el PDF:', 1]]);
	log.mockRestore();
});

test('se puede cancelar y hay un máximo en marcha', async () => {
	compile.mockImplementation(
		(_: string, __: unknown, signal: AbortSignal) =>
			new Promise((_, reject) => signal.addEventListener('abort', () => reject(signal.reason)))
	);
	const ids = [1, 2, 3].map(() => exports.createExport(ask(all)));
	expect(() => exports.createExport(ask(all))).toThrow('en marcha');
	await vi.waitFor(() => expect(compile).toHaveBeenCalledTimes(1));
	for (const id of ids) await exports.deleteExport(id);
	await vi.waitFor(() => expect(readdirSync(dirs.exports)).toEqual([]));
	expect(exports.listExports()).toEqual([]);
	expect(compile).toHaveBeenCalledTimes(1);
});

test('al arrancar borra los PDF de antes y nada más', async () => {
	const old = crypto.randomUUID();
	writeFileSync(join(dirs.exports, `${old}.pdf`), 'x');
	mkdirSync(join(dirs.exports, old));
	writeFileSync(join(dirs.exports, 'mi copia.pdf'), 'x');
	await exports.startExports();
	expect(readdirSync(dirs.exports)).toEqual(['mi copia.pdf']);
});
