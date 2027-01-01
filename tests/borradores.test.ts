import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, afterEach, beforeEach, expect, test, vi } from 'vitest';
import { Autosave, type SaveState } from '../src/lib/autosave.ts';
import type { DraftContent } from '../src/lib/types.ts';

const dir = mkdtempSync(join(tmpdir(), 'migas-'));
process.env.DATA_DIR = dir;
const { db, dirs } = await import('../src/lib/server/db.ts');
const drafts = await import('../src/lib/server/drafts.ts');
const entries = await import('../src/lib/server/entries.ts');
const media = await import('../src/lib/server/media.ts');
const trash = await import('../src/lib/server/trash.ts');

afterAll(() => {
	db().close();
	rmSync(dir, { recursive: true });
});

const write = (body: string, list: string[] = []): DraftContent => ({
	body,
	day: '2026-12-06',
	mood: 3,
	private: true,
	tags: [],
	media: list
});
const path = (id: string) => join(dirs.originals, `${id}.jpg`);
function file(id: string) {
	db().prepare(`INSERT INTO media (id, kind, name, file, status, created_at) VALUES (?, 'image', 'a.jpg', ?, 'ready', 0)`).run(id, `${id}.jpg`);
	writeFileSync(path(id), 'x');
	return id;
}
const save = (body: string, list: string[] = [], more = {}) => entries.saveEntry({ ...write(body, list), ...more });

beforeEach(() => {
	db().exec('DELETE FROM drafts; DELETE FROM entries; DELETE FROM media;');
});

test('un borrador no cambia la nota publicada y desaparece al guardarla', async () => {
	const id = await save('Publicada', [file('a')]);
	const before = entries.getEntry(id, 'all')!;
	const token = drafts.writeDraft(id, write('A medias', [file('b')]), before.revision, [''])!;
	// La foto quitada en el borrador sigue en la nota.
	expect(entries.getEntry(id, 'all')).toEqual(before);
	expect(existsSync(path('a'))).toBe(true);
	expect(entries.searchEntries({ query: 'medias' }, 'all')).toEqual([]);
	expect(drafts.getDraft(id)).toMatchObject({ token, base: before.revision, content: { body: 'A medias' }, media: [{ id: 'b' }] });

	await save('A medias', ['b'], { id, base: before.revision, draft: [token] });
	expect(entries.getEntry(id, 'all')).toMatchObject({ body: 'A medias', media: [{ id: 'b' }] });
	expect(drafts.getDraft(id)).toBeNull();
	expect([existsSync(path('a')), existsSync(path('b'))]).toEqual([false, true]);
});

test('no pisa el borrador de otro dispositivo salvo que se pida', () => {
	const first = drafts.writeDraft(0, write('PC'), null, [''])!;
	expect(drafts.writeDraft(0, write('Móvil'), null, [''])).toBeNull();
	expect(drafts.getDraft(0)!.content.body).toBe('PC');
	expect(drafts.writeDraft(0, write('PC, sigue'), null, [first])).toBeTruthy();
	expect(drafts.dropDraft(0, [first])).toBe(false);
	expect(drafts.writeDraft(0, write('Móvil'), null, [first], 'mio', true)).toBe('mio');
	expect(drafts.getDraft(0)!.content.body).toBe('Móvil');
});

test('no guarda una nota que ha cambiado en otro dispositivo', async () => {
	const id = await save('Uno');
	const { revision } = entries.getEntry(id, 'all')!;
	const token = drafts.writeDraft(id, write('Desde el móvil'), revision, [''])!;
	await save('Desde el PC', [], { id, base: revision });
	await expect(save('Desde el móvil', [], { id, base: revision, draft: [token] })).rejects.toThrow(entries.StaleError);
	expect(entries.getEntry(id, 'all')!.body).toBe('Desde el PC');
	expect(drafts.getDraft(id)).not.toBeNull();
	// Cambiar quién la ve también cuenta.
	const { revision: next } = entries.getEntry(id, 'all')!;
	entries.setPrivate([id], false);
	await expect(save('x', [], { id, base: next })).rejects.toThrow(entries.StaleError);
	await save('Desde el móvil', [], { id, base: next + 1, draft: [token] });
	expect(entries.getEntry(id, 'all')!.body).toBe('Desde el móvil');
});

test('los archivos de un borrador se conservan hasta descartarlo', async () => {
	const id = await save('Con foto', [file('fija')]);
	file('suelta');
	file('olvidada');
	const token = drafts.writeDraft(id, write('x', ['fija', 'suelta']), 1, [''])!;
	await media.cleanUp();
	expect([existsSync(path('suelta')), existsSync(path('olvidada'))]).toEqual([true, false]);
	expect(await drafts.discardDraft(id, [token])).toBe(true);
	expect([existsSync(path('suelta')), existsSync(path('fija'))]).toEqual([false, true]);
});

test('borrar la nota para siempre se lleva su borrador', async () => {
	const id = await save('Nota');
	drafts.writeDraft(id, write('x', [file('c')]), 1, ['']);
	trash.trashEntry(id);
	expect(drafts.getDraft(id)).not.toBeNull();
	await trash.eraseEntry(id);
	expect(drafts.getDraft(id)).toBeNull();
	expect(existsSync(path('c'))).toBe(false);
});

test('comprueba lo que manda el navegador', () => {
	expect(drafts.readContent({ body: 1, day: 'x', mood: 99, private: 'no', tags: ['2', 'x'], media: 'a' })).toEqual({
		body: '1',
		day: '',
		mood: null,
		private: true,
		tags: [2],
		media: []
	});
	expect(drafts.readContent(null).body).toBe('');
});

// El guardado automático, con un servidor de mentira que usa las funciones de verdad.
let network: 'ok' | 'down' | 'lost' | 'session' = 'ok';
const states: SaveState[] = [];
function memory() {
	const map = new Map<string, string>();
	return { map, getItem: (key: string) => map.get(key) ?? null, setItem: (key: string, value: string) => void map.set(key, value), removeItem: (key: string) => void map.delete(key) };
}
function device(storage: ReturnType<typeof memory> | null = memory()) {
	return new Autosave({ note: 0, base: null, storage, onstate: (state) => states.push(state) });
}
beforeEach(() => {
	network = 'ok';
	states.length = 0;
	vi.useFakeTimers();
	vi.stubGlobal('fetch', async (_url: string, { method, body }: { method: string; body: string }) => {
		if (network === 'down') throw new TypeError('sin red');
		if (network === 'session') return new Response(null, { status: 401 });
		const { content, base, known, token, force } = JSON.parse(body);
		const done =
			method === 'PUT' ? drafts.writeDraft(0, content, base, known, token, force) : drafts.dropDraft(0, force ? undefined : known);
		if (network === 'lost') throw new TypeError('se cortó');
		return done ? Response.json({}) : Response.json({ draft: drafts.getDraft(0) }, { status: 409 });
	});
});
afterEach(() => {
	vi.useRealTimers();
	vi.unstubAllGlobals();
});
const wait = (ms = 1000) => vi.advanceTimersByTimeAsync(ms);
const stored = () => drafts.getDraft(0)?.content.body;

test('guarda solo al dejar de escribir', async () => {
	const storage = memory();
	const pc = device(storage);
	pc.update(write('H'));
	await wait(500);
	pc.update(write('Hola'));
	await wait(900);
	expect(stored()).toBeUndefined();
	expect(pc.readLocal()!.content.body).toBe('Hola');
	await wait(100);
	expect(stored()).toBe('Hola');
	expect(states).toEqual([{ kind: 'saved' }]);
	expect(storage.map.size).toBe(0);
	pc.update(null);
	await wait();
	expect(stored()).toBeUndefined();
});

test('sin conexión guarda en el navegador y lo envía al volver', async () => {
	const storage = memory();
	const pc = device(storage);
	network = 'down';
	pc.update(write('En el tren'));
	await wait();
	expect(states.at(-1)).toEqual({ kind: 'offline', stored: true });
	// Se cierra el navegador y se vuelve a abrir.
	pc.stop();
	expect(device(storage).readLocal()!.content.body).toBe('En el tren');
	pc.resume();
	network = 'ok';
	await wait(5000);
	expect(stored()).toBe('En el tren');

	network = 'session';
	pc.update(write('Más'));
	await wait();
	expect(states.at(-1)).toEqual({ kind: 'session', stored: true });
	const blocked = device(null);
	blocked.update(write('Sin sitio'));
	await wait();
	expect(states.at(-1)).toEqual({ kind: 'session', stored: false });
	expect(blocked.atRisk).toBe(true);
});

test('una respuesta perdida no se confunde con otro dispositivo', async () => {
	const storage = memory();
	const pc = device(storage);
	network = 'lost';
	pc.update(write('Uno'));
	await wait();
	// Se pierden dos seguidas: el segundo envío ya no coincide con lo que conoce este navegador.
	await wait(5000);
	network = 'ok';
	pc.update(write('Uno y dos'));
	await wait(6000);
	expect(stored()).toBe('Uno y dos');
	expect(states.some((state) => state.kind === 'conflict')).toBe(false);

	// Lo mismo, cerrando la página antes de recibir la respuesta.
	network = 'lost';
	pc.update(write('Tres'));
	await wait();
	pc.stop();
	network = 'ok';
	const again = device(storage);
	const local = again.readLocal()!;
	again.adopt(local.known, null);
	again.update(local.content);
	await wait();
	await wait();
	expect(stored()).toBe('Tres');
	expect(states.some((state) => state.kind === 'conflict')).toBe(false);
});

test('avisa si otro dispositivo cambia el borrador y deja elegir', async () => {
	const pc = device();
	const mobile = device();
	pc.update(write('PC'));
	await wait();
	mobile.update(write('Móvil'));
	await wait();
	expect(states.at(-1)).toMatchObject({ kind: 'conflict', other: { content: { body: 'PC' } } });
	mobile.update(write('Móvil, sigue'));
	await wait(20_000);
	expect(stored()).toBe('PC');
	await mobile.keepMine();
	expect(stored()).toBe('Móvil, sigue');

	pc.update(write('PC otra vez'));
	await wait();
	const { other } = states.at(-1) as Extract<SaveState, { kind: 'conflict' }>;
	pc.adopt([other!.token], other!.base);
	pc.update(write('Juntos'));
	await wait();
	expect(stored()).toBe('Juntos');

	// Guardado como nota en el PC: el móvil no lo resucita por su cuenta.
	drafts.dropDraft(0);
	mobile.update(write('Tarde'));
	await wait();
	expect(states.at(-1)).toEqual({ kind: 'conflict', other: null });
	expect(stored()).toBeUndefined();
});
