import { periodName } from '#lib/periods.ts';
import { QUESTIONS } from '#lib/questions.ts';
import { isNewer, UPDATE_COMMAND } from '#lib/version.ts';
import { db } from './db.ts';
import { removeCredentials, saveCredentials, sendTelegram, telegramSource } from './telegram.ts';
import { versionInfo } from './updates.ts';

const MINUTE = 60_000;

export type Settings = {
	enabled: boolean;
	/** «21:00», en la zona horaria elegida. */
	time: string;
	timezone: string;
	skipIfWritten: boolean;
	summaries: boolean;
	/** Avisar de versiones nuevas del diario. No depende de `enabled`. */
	newVersions: boolean;
	/** Dirección del diario para los enlaces, sin barra final. Vacía: sin enlaces. */
	url: string;
	questions: string[];
};
type State = {
	/** Último día resuelto, se enviara o no. Es lo que evita repetir el aviso al reiniciar. */
	day?: string;
	/** Último mes y último año de los que ya se avisó. */
	month?: string;
	year?: string;
	/** Última versión del diario de la que ya se avisó. */
	version?: string;
	next?: number;
	lastQuestion?: string;
	error?: string | null;
};

const DEFAULTS: Settings = {
	enabled: false,
	time: '21:00',
	timezone: 'Europe/Madrid',
	skipIfWritten: true,
	summaries: true,
	newVersions: true,
	url: '',
	questions: QUESTIONS
};

function read<T>(key: string): Partial<T> {
	const value = db().prepare('SELECT value FROM settings WHERE key = ?').pluck().get(key) as string | undefined;
	return value ? JSON.parse(value) : {};
}
const write = (key: string, value: unknown) =>
	db().prepare('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)').run(key, JSON.stringify(value));

export const getSettings = (): Settings => ({ ...DEFAULTS, ...read<Settings>('reminder') });
const getState = () => read<State>('reminder-state') as State;
const updateState = (change: State) => write('reminder-state', { ...getState(), ...change });

export const reminderError = () => getState().error ?? null;

/** Día y hora que marca un reloj de esa zona. Con el cambio de hora, el que marca de verdad. */
export function localClock(now: number, timeZone: string) {
	const parts = new Intl.DateTimeFormat('en-CA', {
		timeZone,
		hourCycle: 'h23',
		year: 'numeric',
		month: '2-digit',
		day: '2-digit',
		hour: '2-digit',
		minute: '2-digit'
	}).formatToParts(now);
	const get = (type: string) => parts.find((part) => part.type === type)!.value;
	return { day: `${get('year')}-${get('month')}-${get('day')}`, time: `${get('hour')}:${get('minute')}` };
}

function previousPeriods(day: string) {
	const [year, month] = day.split('-').map(Number);
	return {
		month: month === 1 ? `${year - 1}-12` : `${year}-${String(month - 1).padStart(2, '0')}`,
		year: String(year - 1)
	};
}

export class SettingsError extends Error {}

export function readSettings(form: FormData): Settings {
	const text = (name: string) => String(form.get(name) ?? '').trim();
	const time = text('time');
	if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) throw new SettingsError('Elige una hora válida.');
	const timezone = text('timezone');
	if (!Intl.supportedValuesOf('timeZone').includes(timezone)) throw new SettingsError('Elige una zona horaria de la lista.');
	let url = text('url');
	if (url) {
		const parsed = URL.canParse(url) ? new URL(url) : null;
		if (!parsed || !/^https?:$/.test(parsed.protocol) || parsed.username)
			throw new SettingsError('La dirección debe empezar por http:// o https://.');
		url = (parsed.origin + parsed.pathname).replace(/\/+$/, '');
	}
	const questions = [...new Set(text('questions').split(/\r?\n/).map((line) => line.trim()).filter(Boolean))];
	if (!questions.length) throw new SettingsError('Escribe al menos una pregunta.');
	if (questions.length > 500 || questions.some((question) => question.length > 300))
		throw new SettingsError('Caben 500 preguntas de 300 caracteres como mucho.');
	return {
		enabled: form.has('enabled'),
		time,
		timezone,
		skipIfWritten: form.has('skipIfWritten'),
		summaries: form.has('summaries'),
		newVersions: form.has('newVersions'),
		url,
		questions
	};
}

export function saveSettings(next: Settings, now = Date.now()) {
	const before = getSettings();
	const clock = localClock(now, next.timezone);
	const starting = next.enabled && !before.enabled;
	const moved = next.time !== before.time || next.timezone !== before.timezone;
	// Si la hora de hoy ya ha pasado, se empieza mañana en vez de avisar nada más guardar.
	if ((starting || moved) && clock.time >= next.time) updateState({ day: clock.day });
	// Al activarlo no se avisa de meses anteriores.
	if (starting) updateState({ ...previousPeriods(clock.day), error: null });
	failures = 0;
	retryAt = 0;
	write('reminder', next);
}

/** Hoy ya hay una nota: con fecha de hoy, o escrita hoy sobre otro día. */
function wroteToday(day: string, timezone: string, now: number) {
	if (db().prepare('SELECT 1 FROM notes WHERE day = ?').get(day)) return true;
	const recent = db().prepare('SELECT created_at FROM notes WHERE created_at > ?').pluck().all(now - 26 * 60 * MINUTE);
	return (recent as number[]).some((at) => localClock(at, timezone).day === day);
}

const canSummarise = (period: string) =>
	!!db().prepare(`SELECT 1 FROM notes WHERE day LIKE ? || '-%'`).get(period) &&
	!db().prepare('SELECT 1 FROM summaries WHERE period = ?').get(period);

let failures = 0;
let retryAt = 0;
const WAITS = [1, 2, 5, 10, 20, 30, 60];

/** Envía y, si falla, deja apuntado cuándo volver a intentarlo. */
async function deliver(text: string, now: number) {
	const sent = await sendTelegram(text);
	if (sent.ok) {
		failures = 0;
		return true;
	}
	const wait = WAITS[Math.min(failures++, WAITS.length - 1)] * MINUTE;
	retryAt = now + Math.max(wait, (sent.retryAfter ?? 0) * 1000);
	if (getState().error !== sent.message) console.error(`Recordatorio: ${sent.message}`);
	updateState({ error: sent.message });
	return false;
}

/** Revisa si hay algo que avisar. */
export async function remind(now = Date.now()) {
	if (!telegramSource() || now < retryAt) return;
	const settings = getSettings();
	if (settings.enabled) await remindToWrite(settings, now);
	// Si el recordatorio acaba de fallar, este mensaje también espera.
	if (settings.newVersions && now >= retryAt) await announceVersion(settings, now);
}

/** Avisa una sola vez de cada versión. La consulta a GitHub la hace updates.ts. */
async function announceVersion({ timezone }: Settings, now: number) {
	const { current, latest, updateAvailable, releaseUrl } = versionInfo();
	if (!latest || !updateAvailable) return;
	const { version } = getState();
	// Si se retira una versión, la anterior vuelve a ser la última, pero de esa ya se avisó.
	if (version && !isNewer(version, latest)) return;
	// La consulta puede caer de madrugada, y no es tan urgente como para despertar a nadie.
	const { time } = localClock(now, timezone);
	if (time < '09:00' || time >= '22:00') return;
	const text = `Hay una versión nueva de Rat's Crumbs: v${latest}. Tienes la v${current}.

Qué cambia: ${releaseUrl}

Para actualizar, ejecuta en la carpeta del diario:
${UPDATE_COMMAND}`;
	if (await deliver(text, now)) updateState({ version: latest, error: null });
}

/** Si el servidor estaba apagado a la hora elegida, avisa más tarde ese mismo día. */
async function remindToWrite(settings: Settings, now: number) {
	const { day, time } = localClock(now, settings.timezone);
	if (time < settings.time) return;

	let state = getState();
	if (state.day !== day) {
		if (settings.skipIfWritten && wroteToday(day, settings.timezone, now)) {
			updateState({ day });
		} else {
			const { questions, url } = settings;
			let next = (state.next ?? 0) % questions.length;
			// Si se ha editado la lista, la siguiente podría ser la misma de ayer.
			if (questions[next] === state.lastQuestion) next = (next + 1) % questions.length;
			const text = `${questions[next]}${url ? `\n\nEscribirlo en el diario: ${url}` : ''}`;
			if (!(await deliver(text, now))) return;
			updateState({ day, next: next + 1, lastQuestion: questions[next], error: null });
		}
	}

	if (!settings.summaries) return;
	state = getState();
	const previous = previousPeriods(day);
	if (state.month === previous.month && state.year === previous.year) return;
	const ready = [
		...(state.month === previous.month ? [] : [previous.month]),
		...(state.year === previous.year ? [] : [previous.year])
	].filter(canSummarise);
	if (ready.length) {
		const names = ready.map((period) => `el resumen de ${periodName(period)}`).join(' y ');
		const link = settings.url && `\n\nCrearlo: ${settings.url}/resumenes`;
		if (!(await deliver(`Ya puedes crear ${names}.${link}`, now))) return;
	}
	updateState({ ...previous, error: null });
}

let lastTest = 0;

/** Mensaje de prueba. Devuelve el motivo si no se ha podido enviar. */
export async function sendTest(now = Date.now()) {
	if (now - lastTest < 10_000) return 'Espera unos segundos antes de enviar otra prueba.';
	lastTest = now;
	const { url } = getSettings();
	const sent = await sendTelegram(`Prueba de Rat's Crumbs: los recordatorios llegarán aquí.${url ? `\n\n${url}` : ''}`);
	return sent.ok ? null : sent.message;
}

/** Los fallos y las esperas eran del bot anterior: con otro se prueba enseguida. */
function startAfresh() {
	failures = 0;
	retryAt = 0;
	lastTest = 0;
	updateState({ error: null });
}

export function connectTelegram(form: FormData) {
	saveCredentials(form);
	startAfresh();
}

export function disconnectTelegram() {
	removeCredentials();
	startAfresh();
}

export function startReminders() {
	let busy = false;
	const tick = async () => {
		if (busy) return;
		busy = true;
		try {
			await remind();
		} catch {
			console.error('No se ha podido revisar el recordatorio.');
		} finally {
			busy = false;
		}
	};
	void tick();
	setInterval(tick, MINUTE / 2).unref();
}
