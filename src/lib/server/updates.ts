import { isNewer, parseVersion, type VersionInfo } from '#lib/version.ts';
import { db } from './db.ts';

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const TIMEOUT = 5000;
const env = (name: string) => process.env[name]?.trim() ?? '';

export const build = {
	version: parseVersion(env('APP_VERSION')) ?? 'dev',
	commit: env('APP_COMMIT').slice(0, 8),
	date: env('APP_BUILD_DATE')
};

const repoName = env('APP_REPOSITORY') || 'argelion14/rats-crumbs';
export const repo = /^[a-z\d][a-z\d-]*\/(?!\.{1,2}$)[\w.-]+$/i.test(repoName) ? repoName : null;

/** Una compilación de desarrollo no tiene versión que comparar, así que no consulta nada. */
export const canCheck = build.version !== 'dev' && !!repo;

export type CheckSettings = { enabled: boolean; hours: number };
export class CheckSettingsError extends Error {}

/** Lo guardado en la web manda sobre las variables de entorno. */
export function checkSettings(): CheckSettings {
	const saved = db().prepare(`SELECT value FROM settings WHERE key = 'update-checks'`).pluck().get() as string | undefined;
	if (saved) return JSON.parse(saved);
	const hours = Number(env('UPDATE_CHECK_INTERVAL_HOURS'));
	return {
		enabled: !['false', '0', 'no', 'off'].includes(env('UPDATE_CHECK_ENABLED').toLowerCase()),
		hours: hours >= 1 && hours <= 168 ? hours : 6
	};
}

export function saveCheckSettings(form: FormData) {
	const hours = Number(form.get('hours'));
	if (!Number.isInteger(hours) || hours < 1 || hours > 168) throw new CheckSettingsError('Escribe un número de horas entre 1 y 168.');
	db()
		.prepare(`INSERT OR REPLACE INTO settings (key, value) VALUES ('update-checks', ?)`)
		.run(JSON.stringify({ enabled: form.has('enabled'), hours } satisfies CheckSettings));
}

export const checksActive = () => canCheck && checkSettings().enabled;

type Cache = {
	repo: string | null;
	tag?: string | null;
	etag?: string | null;
	error?: string | null;
	checkedAt?: number;
	/** GitHub ha pedido no volver antes de este momento. */
	retryAt?: number;
	manualAt?: number;
};

function readCache(): Cache {
	const row = db().prepare(`SELECT value FROM settings WHERE key = 'updates'`).get() as
		| { value: string }
		| undefined;
	const cache: Cache | null = row ? JSON.parse(row.value) : null;
	return cache?.repo === repo ? cache : { repo };
}

function saveCache(cache: Cache) {
	db()
		.prepare(`INSERT OR REPLACE INTO settings (key, value) VALUES ('updates', ?)`)
		.run(JSON.stringify(cache));
}

export function versionInfo(): VersionInfo {
	const { tag, error, checkedAt }: Cache = checksActive() ? readCache() : { repo };
	const latest = parseVersion(tag);
	return {
		current: build.version,
		latest,
		updateAvailable: isNewer(build.version, latest),
		releaseUrl: latest ? `https://github.com/${repo}/releases/tag/${tag}` : null,
		checkedAt: checkedAt ? new Date(checkedAt).toISOString() : null,
		error: repo ? (error ?? null) : 'APP_REPOSITORY debe tener la forma propietario/repositorio.'
	};
}

/** Cuándo se puede volver a GitHub, según Retry-After (segundos o fecha) y X-RateLimit-Reset. */
function retryTime(headers: Headers, now: number) {
	const after = headers.get('retry-after') ?? '';
	const afterTime = /^\d+$/.test(after) ? now + Number(after) * 1000 : Date.parse(after);
	const reset =
		headers.get('x-ratelimit-remaining') === '0' ? Number(headers.get('x-ratelimit-reset')) * 1000 : 0;
	// Como mucho un día: una cabecera absurda no debe apagar las consultas para siempre.
	return Math.min(Math.max(now + MINUTE, afterTime || 0, reset || 0), now + 24 * HOUR);
}

async function askGitHub(cache: Cache, now: number): Promise<Partial<Cache>> {
	const headers: Record<string, string> = {
		accept: 'application/vnd.github+json',
		'user-agent': 'rats-crumbs'
	};
	const token = env('GITHUB_TOKEN');
	if (token) headers.authorization = `Bearer ${token}`;
	if (cache.etag && cache.tag) headers['if-none-match'] = cache.etag;

	const response = await fetch(`https://api.github.com/repos/${repo}/releases/latest`, {
		headers,
		redirect: 'manual',
		signal: AbortSignal.timeout(TIMEOUT)
	});
	const { status } = response;
	if (status === 304 && cache.tag) return { error: null };
	if (status === 200) {
		const release = await response.json();
		if (!parseVersion(release?.tag_name))
			return { error: 'La última versión publicada no tiene un número válido.', tag: null, etag: null };
		return { error: null, tag: release.tag_name, etag: response.headers.get('etag') };
	}
	await response.body?.cancel();
	if (
		status === 429 ||
		(status === 403 &&
			(response.headers.has('retry-after') || response.headers.get('x-ratelimit-remaining') === '0'))
	)
		return {
			error: 'GitHub ha limitado las consultas. Se volverá a probar más tarde.',
			retryAt: retryTime(response.headers, now)
		};
	if (status === 401 || status === 403)
		return { error: 'GitHub ha denegado el acceso. Revisa GITHUB_TOKEN.' };
	if (status === 404)
		return { error: 'El repositorio es privado o no tiene versiones publicadas.', tag: null, etag: null };
	return { error: `GitHub ha respondido con el error ${status}.` };
}

/** El error original no se muestra ni se registra: podría incluir la cabecera con el token. */
function explain(cause: unknown) {
	const name = cause instanceof Error ? cause.name : '';
	if (name === 'TimeoutError') return 'GitHub no ha respondido en 5 segundos.';
	if (name === 'SyntaxError') return 'GitHub ha enviado una respuesta que no se entiende.';
	return 'No se ha podido conectar con GitHub.';
}

let running: Promise<void> | undefined;

function refresh(manual: boolean) {
	running ??= (async () => {
		const now = Date.now();
		const cache = readCache();
		if (manual) {
			cache.manualAt = now;
			saveCache(cache);
		}
		const result = await askGitHub(cache, now).catch((cause) => ({ error: explain(cause) }));
		saveCache({ ...cache, retryAt: 0, ...result, checkedAt: now });
	})().finally(() => (running = undefined));
	return running;
}

/** Milisegundos hasta la próxima consulta automática. Una fecha futura (reloj cambiado) no cuenta. */
export function untilNextCheck(now = Date.now()) {
	const { checkedAt = 0, retryAt = 0 } = readCache();
	if (checkedAt > now) return 0;
	return Math.max(0, checkedAt + checkSettings().hours * HOUR - now, retryAt - now);
}

/** Consulta si ya toca. */
export async function checkIfDue() {
	if (checksActive() && untilNextCheck() === 0) await refresh(false);
}

/** «Comprobar ahora». Devuelve el motivo si todavía no se puede. */
export async function checkNow(): Promise<string | null> {
	if (!checksActive()) return 'Las comprobaciones están desactivadas.';
	const now = Date.now();
	const { manualAt = 0, retryAt = 0 } = readCache();
	if (retryAt > now)
		return `GitHub ha limitado las consultas. Prueba dentro de ${Math.ceil((retryAt - now) / MINUTE)} min.`;
	const wait = manualAt + MINUTE - now;
	if (wait > 0 && wait <= MINUTE) return `Espera ${Math.ceil(wait / 1000)} s para volver a comprobar.`;
	await refresh(true);
	return null;
}

/** Consulta en segundo plano. Un fallo aquí nunca llega al diario. */
export function startUpdateChecks() {
	if (!canCheck) return;
	const tick = async () => {
		// Se mira cada minuto si toca, para que un cambio en Ajustes valga sin reiniciar.
		let wait = MINUTE;
		try {
			await checkIfDue();
		} catch {
			// Sin poder guardar la fecha de la consulta, se repetiría cada minuto.
			wait = 5 * MINUTE;
			console.error('No se ha podido guardar la consulta de actualizaciones.');
		}
		setTimeout(tick, wait).unref();
	};
	void tick();
}
