import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, afterEach, beforeEach, expect, test, vi } from 'vitest';

const dir = mkdtempSync(join(tmpdir(), 'migas-'));
const TOKEN = 'secreto-de-prueba';
Object.assign(process.env, {
	DATA_DIR: dir,
	APP_VERSION: '0.9.0',
	APP_REPOSITORY: 'alguien/diario',
	GITHUB_TOKEN: TOKEN
});
const updates = await import('../src/lib/server/updates.ts');
const { db } = await import('../src/lib/server/db.ts');

const github = vi.fn<typeof fetch>();
const HOUR = 3_600_000;
const release = (tag: string) => Response.json({ tag_name: tag }, { headers: { etag: '"uno"' } });
const sentHeaders = () => github.mock.lastCall![1]!.headers as Record<string, string>;

beforeEach(() => {
	vi.useFakeTimers({ toFake: ['Date'], now: Date.UTC(2026, 11, 31) });
	vi.stubGlobal('fetch', github.mockReset());
	db().exec(`DELETE FROM settings`);
});
afterEach(() => vi.useRealTimers());
afterAll(() => {
	db().close();
	rmSync(dir, { recursive: true });
});

test('avisa de la versión nueva, espera 6 horas y repite con ETag', async () => {
	github.mockResolvedValueOnce(release('v0.10.0'));
	await updates.checkIfDue();
	expect(updates.versionInfo()).toEqual({
		current: '0.9.0',
		latest: '0.10.0',
		updateAvailable: true,
		releaseUrl: 'https://github.com/alguien/diario/releases/tag/v0.10.0',
		checkedAt: '2026-12-31T00:00:00.000Z',
		error: null
	});

	vi.setSystemTime(Date.now() + 6 * HOUR - 1);
	await updates.checkIfDue();
	expect(github).toHaveBeenCalledTimes(1);

	vi.setSystemTime(Date.now() + 1);
	github.mockResolvedValueOnce(new Response(null, { status: 304 }));
	await updates.checkIfDue();
	expect(sentHeaders()['if-none-match']).toBe('"uno"');
	expect(updates.versionInfo()).toMatchObject({ latest: '0.10.0', checkedAt: '2026-12-31T06:00:00.000Z' });
});

test('«Comprobar ahora» funciona una vez por minuto', async () => {
	github.mockImplementation(async () => release('v0.9.0'));
	expect(await updates.checkNow()).toBeNull();
	expect(await updates.checkNow()).toBe('Espera 60 s para volver a comprobar.');
	vi.setSystemTime(Date.now() + 60_000);
	expect(await updates.checkNow()).toBeNull();
	expect(github).toHaveBeenCalledTimes(2);
	expect(updates.versionInfo()).toMatchObject({ updateAvailable: false, error: null });
});

test('respeta el límite de GitHub, también a mano', async () => {
	const reset = Date.now() / 1000 + 10 * 3600;
	github.mockResolvedValueOnce(
		new Response('', { status: 403, headers: { 'x-ratelimit-remaining': '0', 'x-ratelimit-reset': String(reset) } })
	);
	await updates.checkIfDue();
	expect(updates.untilNextCheck()).toBe(10 * HOUR);
	expect(await updates.checkNow()).toContain('limitado');
	expect(github).toHaveBeenCalledTimes(1);

	db().exec(`DELETE FROM settings WHERE key = 'updates'`);
	github.mockResolvedValueOnce(new Response('', { status: 429, headers: { 'retry-after': '28800' } }));
	await updates.checkIfDue();
	expect(updates.untilNextCheck()).toBe(8 * HOUR);
});

test('si GitHub falla guarda el error, conserva lo que sabía y no filtra el token', async () => {
	github.mockResolvedValueOnce(release('v0.10.0'));
	await updates.checkIfDue();
	expect(sentHeaders().authorization).toBe(`Bearer ${TOKEN}`);
	expect(github.mock.lastCall![1]!.signal).toBeInstanceOf(AbortSignal);

	const failures: [() => Promise<Response>, string][] = [
		[() => Promise.reject(new TypeError(`cabecera no válida: ${TOKEN}`)), 'No se ha podido conectar'],
		[() => Promise.reject(new DOMException('', 'TimeoutError')), '5 segundos'],
		[async () => new Response('<html>'), 'no se entiende'],
		[async () => new Response('', { status: 401 }), 'GITHUB_TOKEN'],
		[async () => new Response('', { status: 500 }), '500']
	];
	for (const [answer, text] of failures) {
		vi.setSystemTime(Date.now() + 6 * HOUR);
		github.mockImplementationOnce(answer);
		await updates.checkIfDue();
		expect(updates.versionInfo().error).toContain(text);
		expect(updates.versionInfo()).toMatchObject({ latest: '0.10.0', updateAvailable: true });
	}
	const stored = db().prepare('SELECT value FROM settings').all();
	expect(JSON.stringify([stored, updates.versionInfo()])).not.toContain(TOKEN);

	vi.setSystemTime(Date.now() + 6 * HOUR);
	github.mockResolvedValueOnce(new Response('', { status: 404 }));
	await updates.checkIfDue();
	expect(updates.versionInfo()).toMatchObject({ latest: null, updateAvailable: false });
});

test.each([
	['una compilación de desarrollo', { APP_VERSION: '' }, 'dev'],
	['las consultas desactivadas', { UPDATE_CHECK_ENABLED: 'no' }, '0.9.0']
])('no consulta nada con %s', async (_, env, current) => {
	for (const [name, value] of Object.entries(env)) vi.stubEnv(name, value);
	vi.resetModules();
	const fresh = await import('../src/lib/server/updates.ts');
	await fresh.checkIfDue();
	expect(await fresh.checkNow()).toContain('desactivadas');
	expect(fresh.versionInfo()).toMatchObject({ current, latest: null });
	expect(github).not.toHaveBeenCalled();
	// Es otra conexión: abierta, Windows no deja borrar la carpeta.
	(await import('../src/lib/server/db.ts')).db().close();
	vi.unstubAllEnvs();
});

const choice = (hours: string, enabled = true) => {
	const form = new FormData();
	form.set('hours', hours);
	if (enabled) form.set('enabled', 'on');
	return form;
};

test('lo guardado en la web manda sobre .env y vale sin reiniciar', async () => {
	vi.stubEnv('UPDATE_CHECK_ENABLED', 'no');
	vi.stubEnv('UPDATE_CHECK_INTERVAL_HOURS', '12');
	expect(updates.checkSettings()).toEqual({ enabled: false, hours: 12 });
	await updates.checkIfDue();
	expect(github).not.toHaveBeenCalled();

	updates.saveCheckSettings(choice('2'));
	github.mockImplementation(async () => release('v0.10.0'));
	await updates.checkIfDue();
	expect(updates.versionInfo().updateAvailable).toBe(true);
	expect(updates.untilNextCheck()).toBe(2 * HOUR);

	// Apagada no consulta ni sigue anunciando lo que encontró antes.
	updates.saveCheckSettings(choice('2', false));
	vi.setSystemTime(Date.now() + 3 * HOUR);
	await updates.checkIfDue();
	expect(github).toHaveBeenCalledTimes(1);
	expect(updates.versionInfo().updateAvailable).toBe(false);
	vi.unstubAllEnvs();
});

test('solo admite de 1 a 168 horas enteras', () => {
	for (const hours of ['', '0', '169', '1.5', '-3', 'seis'])
		expect(() => updates.saveCheckSettings(choice(hours)), hours).toThrow(updates.CheckSettingsError);
	expect(updates.checkSettings()).toEqual({ enabled: true, hours: 6 });
});
