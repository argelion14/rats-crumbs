import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeEach, expect, test, vi } from 'vitest';

const dir = mkdtempSync(join(tmpdir(), 'migas-'));
const TOKEN = '123:secreto-de-prueba';
Object.assign(process.env, { DATA_DIR: dir, TELEGRAM_BOT_TOKEN: TOKEN, TELEGRAM_CHAT_ID: '42', APP_VERSION: '0.9.0', APP_REPOSITORY: 'alguien/diario' });
const { db } = await import('../src/lib/server/db.ts');
const { saveEntry } = await import('../src/lib/server/entries.ts');
const { generateSummary } = await import('../src/lib/server/summaries.ts');
const reminder = await import('../src/lib/server/reminder.ts');
const { telegramSource } = await import('../src/lib/server/telegram.ts');

const telegram = vi.fn<typeof fetch>();
const log = vi.spyOn(console, 'error').mockImplementation(() => {});
const MINUTE = 60_000;
const at = (iso: string) => Date.parse(iso);
const texts = () => telegram.mock.calls.map(([, init]) => JSON.parse(String(init!.body)).text as string);
const settings = (change = {}) => ({
	enabled: true,
	time: '21:00',
	timezone: 'Europe/Madrid',
	skipIfWritten: true,
	summaries: false,
	newVersions: true,
	url: '',
	questions: ['¿Uno?', '¿Dos?', '¿Tres?'],
	...change
});

beforeEach(() => {
	// Las notas guardan cuándo se crean: con el reloj real, el test fallaría al llegar a las fechas que simula.
	vi.useFakeTimers({ toFake: ['Date'], now: at('2026-11-20T10:00Z') });
	vi.stubGlobal('fetch', telegram.mockReset().mockImplementation(async () => Response.json({ ok: true })));
	db().exec(`DELETE FROM settings; DELETE FROM entries; DELETE FROM summaries`);
	log.mockClear();
});
afterAll(() => {
	vi.useRealTimers();
	db().close();
	rmSync(dir, { recursive: true, force: true });
});

test('avisa una vez al día, a su hora y con una pregunta distinta', async () => {
	reminder.saveSettings(settings({ url: 'http://casa:8420' }), at('2026-12-01T10:00Z'));
	await reminder.remind(at('2026-12-01T19:59Z'));
	expect(telegram).not.toHaveBeenCalled();
	for (const time of ['2026-12-01T20:00Z', '2026-12-01T20:01Z', '2026-12-01T22:59Z', '2026-12-02T20:00Z', '2026-12-03T20:30Z', '2026-12-04T20:00Z'])
		await reminder.remind(at(time));
	expect(texts().map((text) => text.split('\n')[0])).toEqual(['¿Uno?', '¿Dos?', '¿Tres?', '¿Uno?']);
	expect(texts()[0]).toContain('http://casa:8420');
	expect(telegram.mock.calls[0][0]).toBe(`https://api.telegram.org/bot${TOKEN}/sendMessage`);
});

test('no repite el aviso al reiniciar', async () => {
	reminder.saveSettings(settings(), at('2026-12-01T10:00Z'));
	await reminder.remind(at('2026-12-01T20:00Z'));
	// Se pierde la memoria y queda la base de datos.
	vi.resetModules();
	const restarted = await import('../src/lib/server/reminder.ts');
	const again = await import('../src/lib/server/db.ts');
	await restarted.remind(at('2026-12-01T20:05Z'));
	expect(telegram).toHaveBeenCalledTimes(1);
	await restarted.remind(at('2026-12-02T20:05Z'));
	expect(texts()).toEqual(['¿Uno?', '¿Dos?']);
	again.db().close();
});

test('al activarlo con la hora ya pasada empieza al día siguiente', async () => {
	reminder.saveSettings(settings(), at('2026-12-01T21:00Z'));
	await reminder.remind(at('2026-12-01T21:01Z'));
	expect(telegram).not.toHaveBeenCalled();
	await reminder.remind(at('2026-12-02T20:00Z'));
	expect(telegram).toHaveBeenCalledTimes(1);
});

test('respeta el cambio de hora', async () => {
	// En verano, las 21:00 de Madrid son las 19:00 UTC; en invierno, las 20:00.
	reminder.saveSettings(settings(), at('2026-10-24T08:00Z'));
	await reminder.remind(at('2026-10-24T18:59Z'));
	expect(telegram).toHaveBeenCalledTimes(0);
	await reminder.remind(at('2026-10-24T19:00Z'));
	expect(telegram).toHaveBeenCalledTimes(1);
	await reminder.remind(at('2026-10-25T19:30Z'));
	expect(telegram).toHaveBeenCalledTimes(1);
	await reminder.remind(at('2026-10-25T20:00Z'));
	expect(telegram).toHaveBeenCalledTimes(2);

	// 28 de marzo de 2027: las 02:30 no existen, y el 31 de octubre pasan dos veces.
	reminder.saveSettings(settings({ time: '02:30' }), at('2027-03-27T00:00Z'));
	telegram.mockClear();
	await reminder.remind(at('2027-03-28T00:59Z'));
	expect(telegram).toHaveBeenCalledTimes(0);
	await reminder.remind(at('2027-03-28T01:00Z'));
	expect(telegram).toHaveBeenCalledTimes(1);
	await reminder.remind(at('2027-10-31T00:30Z'));
	await reminder.remind(at('2027-10-31T01:30Z'));
	expect(telegram).toHaveBeenCalledTimes(2);
});

test('no avisa si hoy ya hay una nota, salvo que se pida', async () => {
	vi.useFakeTimers({ toFake: ['Date'], now: at('2026-12-01T09:00Z') });
	// Escrita hoy, aunque sea sobre otro día.
	await saveEntry({ day: '2026-11-20', body: 'Tarde pero segura', media: [] });
	vi.useRealTimers();
	reminder.saveSettings(settings(), at('2026-12-01T10:00Z'));
	await reminder.remind(at('2026-12-01T20:00Z'));
	expect(telegram).not.toHaveBeenCalled();
	await saveEntry({ day: '2026-12-02', body: 'De hoy', media: [] });
	await reminder.remind(at('2026-12-02T20:00Z'));
	expect(telegram).not.toHaveBeenCalled();
	reminder.saveSettings(settings({ skipIfWritten: false }), at('2026-12-02T10:00Z'));
	await saveEntry({ day: '2026-12-03', body: 'De hoy', media: [] });
	await reminder.remind(at('2026-12-03T20:00Z'));
	expect(telegram).toHaveBeenCalledTimes(1);
});

test('reintenta si falla, espera lo que pide Telegram y no enseña el token', async () => {
	reminder.saveSettings(settings(), at('2026-12-01T10:00Z'));
	const start = at('2026-12-01T20:00Z');
	telegram.mockRejectedValueOnce(new TypeError(`fallo en https://api.telegram.org/bot${TOKEN}`));
	await reminder.remind(start);
	expect(reminder.reminderError()).toBe('No se ha podido conectar con Telegram.');
	await reminder.remind(start + MINUTE / 2);
	expect(telegram).toHaveBeenCalledTimes(1);

	telegram.mockResolvedValueOnce(Response.json({ ok: false, parameters: { retry_after: 600 } }, { status: 429 }));
	await reminder.remind(start + MINUTE);
	await reminder.remind(start + 10 * MINUTE);
	expect(telegram).toHaveBeenCalledTimes(2);
	await reminder.remind(start + 11 * MINUTE);
	expect(telegram).toHaveBeenCalledTimes(3);
	expect(new Set(texts())).toEqual(new Set(['¿Uno?']));
	expect(reminder.reminderError()).toBeNull();

	const stored = db().prepare('SELECT value FROM settings').all();
	expect(JSON.stringify([log.mock.calls, stored])).not.toContain('secreto');
});

test('avisa del resumen del mes y del año una sola vez, sin contenido de las notas', async () => {
	await saveEntry({ day: '2026-11-10', body: 'SECRETO', media: [] });
	await saveEntry({ day: '2026-12-10', body: 'SECRETO', media: [] });
	reminder.saveSettings(settings({ summaries: true, url: 'http://casa' }), at('2026-12-15T10:00Z'));
	await reminder.remind(at('2026-12-15T20:00Z'));
	expect(telegram).toHaveBeenCalledTimes(1);
	telegram.mockClear();
	await reminder.remind(at('2027-01-01T20:00Z'));
	await reminder.remind(at('2027-01-01T20:01Z'));
	expect(texts()[1]).toBe(
		'Ya puedes crear el resumen de diciembre de 2026 y el resumen de 2026.\n\nCrearlo: http://casa/resumenes'
	);
	expect(telegram).toHaveBeenCalledTimes(2);

	// Enero no tiene notas y no avisa; el de febrero ya estaba creado.
	await saveEntry({ day: '2027-02-10', body: 'SECRETO', media: [] });
	generateSummary('2027-02');
	telegram.mockClear();
	await reminder.remind(at('2027-02-01T20:00Z'));
	await reminder.remind(at('2027-03-01T20:00Z'));
	expect(texts().filter((text) => text.includes('resumen'))).toEqual([]);
	expect(texts().join()).not.toContain('SECRETO');
});

test('valida los ajustes', () => {
	const form = (change = {}) => {
		const data = new FormData();
		const values = { enabled: 'on', time: '08:05', timezone: 'Atlantic/Canary', url: 'http://casa:8420/ ', questions: ' ¿A?\r\n\r\n¿B?\n¿A?', ...change };
		for (const [name, value] of Object.entries(values)) data.set(name, value);
		return data;
	};
	expect(reminder.readSettings(form())).toEqual({
		enabled: true,
		time: '08:05',
		timezone: 'Atlantic/Canary',
		skipIfWritten: false,
		summaries: false,
		newVersions: false,
		url: 'http://casa:8420',
		questions: ['¿A?', '¿B?']
	});
	for (const bad of [{ time: '24:00' }, { timezone: 'Marte/Cráter' }, { url: 'javascript:alert(1)' }, { questions: ' ' }])
		expect(() => reminder.readSettings(form(bad))).toThrow(reminder.SettingsError);
});

test('el mensaje de prueba dice qué falla', async () => {
	telegram.mockResolvedValueOnce(Response.json({ ok: false, description: 'chat not found' }, { status: 400 }));
	expect(await reminder.sendTest(1e12)).toContain('número de chat');
	expect(await reminder.sendTest(1e12 + 5000)).toContain('Espera');
	expect(await reminder.sendTest(1e12 + 10_000)).toBeNull();
});

const access = (token: string, chat: string) => {
	const form = new FormData();
	form.set('token', token);
	form.set('chat', chat);
	return form;
};
const target = () => {
	const [address, init] = telegram.mock.lastCall!;
	return [String(address).match(/bot(.*)\/sendMessage/)![1], JSON.parse(String(init!.body)).chat_id];
};

test('lo guardado en la web manda sobre .env, y al quitarlo vuelve .env', async () => {
	expect(telegramSource()).toBe('env');
	reminder.connectTelegram(access(' 7:web_A ', ' -100 '));
	expect(telegramSource()).toBe('web');
	expect(await reminder.sendTest()).toBeNull();
	expect(target()).toEqual(['7:web_A', '-100']);

	// Un campo vacío no cambia. Tampoco hay que esperar para probar el bot nuevo.
	reminder.connectTelegram(access('8:web_B', ''));
	expect(await reminder.sendTest()).toBeNull();
	expect(target()).toEqual(['8:web_B', '-100']);

	reminder.disconnectTelegram();
	expect(telegramSource()).toBe('env');
	expect(await reminder.sendTest()).toBeNull();
	expect(target()).toEqual([TOKEN, '42']);
});

test('no guarda datos incompletos o con otra forma, ni los repite en el error', () => {
	// Con los de .env puestos también hacen falta los dos: no se mezclan.
	for (const [token, chat] of [['', ''], ['7:web', ''], ['', '5'], ['7:web/../x', '5'], ['sinpuntos', '5'], ['7:web', 'cinco']]) {
		let message = '';
		try {
			reminder.connectTelegram(access(token, chat));
		} catch (cause) {
			message = (cause as Error).message;
		}
		expect(message).not.toBe('');
		for (const typed of ['7:web', 'sinpuntos', 'cinco']) expect(message).not.toContain(typed);
	}
	expect(telegramSource()).toBe('env');
});

test('al cambiar de bot se olvida el fallo anterior y se reintenta enseguida', async () => {
	reminder.saveSettings(settings(), at('2026-12-01T10:00Z'));
	telegram.mockResolvedValueOnce(Response.json({ ok: false }, { status: 401 }));
	await reminder.remind(at('2026-12-01T20:00Z'));
	expect(reminder.reminderError()).toContain('token');
	reminder.connectTelegram(access('7:web_A', '5'));
	expect(reminder.reminderError()).toBeNull();
	await reminder.remind(at('2026-12-01T20:00:01Z'));
	expect(target()).toEqual(['7:web_A', '5']);
	expect(JSON.stringify(log.mock.calls)).not.toMatch(/web_A|secreto/);
});

const publish = (tag: string) =>
	db()
		.prepare(`INSERT OR REPLACE INTO settings (key, value) VALUES ('updates', ?)`)
		.run(JSON.stringify({ repo: 'alguien/diario', tag }));

test('avisa una vez de cada versión nueva, aunque el recordatorio esté apagado', async () => {
	publish('v0.9.0');
	await reminder.remind(at('2026-12-01T12:00Z'));
	expect(telegram).not.toHaveBeenCalled();

	publish('v0.10.0');
	// De noche espera: son las 22:00 y las 8:59 en Madrid.
	for (const time of ['2026-12-01T21:00Z', '2026-12-02T07:59Z']) await reminder.remind(at(time));
	expect(telegram).not.toHaveBeenCalled();
	await reminder.remind(at('2026-12-02T08:00Z'));
	expect(texts()).toHaveLength(1);
	for (const part of ['v0.10.0', 'v0.9.0', 'https://github.com/alguien/diario/releases/tag/v0.10.0', 'docker compose pull'])
		expect(texts()[0]).toContain(part);

	// Ni al reiniciar ni si se retira esa versión y queda como última una anterior.
	vi.resetModules();
	const restarted = await import('../src/lib/server/reminder.ts');
	const again = await import('../src/lib/server/db.ts');
	await restarted.remind(at('2026-12-02T09:00Z'));
	again.db().close();
	publish('v0.9.5');
	await reminder.remind(at('2026-12-02T10:00Z'));
	expect(telegram).toHaveBeenCalledTimes(1);
	publish('v0.11.0');
	await reminder.remind(at('2026-12-02T11:00Z'));
	expect(texts()[1]).toContain('v0.11.0');
});

test('el aviso de versión se puede apagar, y si falla se reintenta', async () => {
	publish('v0.10.0');
	reminder.saveSettings(settings({ enabled: false, newVersions: false }));
	await reminder.remind(at('2026-12-01T12:00Z'));
	expect(telegram).not.toHaveBeenCalled();

	reminder.saveSettings(settings({ enabled: false }));
	telegram.mockRejectedValueOnce(new TypeError('sin red'));
	await reminder.remind(at('2026-12-01T12:00Z'));
	expect(reminder.reminderError()).toContain('conectar');
	await reminder.remind(at('2026-12-01T12:00:30Z'));
	expect(telegram).toHaveBeenCalledTimes(1);
	await reminder.remind(at('2026-12-01T12:01Z'));
	expect(telegram).toHaveBeenCalledTimes(2);
	expect(reminder.reminderError()).toBeNull();
});

test('si falla la pregunta del día, el aviso de versión espera con ella', async () => {
	publish('v0.10.0');
	reminder.saveSettings(settings({ time: '12:00' }), at('2026-12-01T10:00Z'));
	telegram.mockRejectedValueOnce(new TypeError('sin red'));
	await reminder.remind(at('2026-12-01T11:00Z'));
	expect(telegram).toHaveBeenCalledTimes(1);
	await reminder.remind(at('2026-12-01T11:01Z'));
	expect(texts().slice(1).map((text) => text.split('\n')[0])).toEqual(['¿Uno?', expect.stringContaining('v0.10.0')]);
});
