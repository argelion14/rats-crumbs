import { db } from './db.ts';

type Credentials = { token: string; chat: string };

const TOKEN = /^\d+:[\w-]+$/;
const env = (name: string) => process.env[name]?.trim() ?? '';

function saved(): Credentials | null {
	const value = db().prepare(`SELECT value FROM settings WHERE key = 'telegram'`).pluck().get() as string | undefined;
	return value ? JSON.parse(value) : null;
}

/** Los dos datos salen siempre del mismo sitio: mezclarlos podría escribir a otro chat. */
function credentials(): (Credentials & { source: 'web' | 'env' }) | null {
	const own = saved();
	if (own) return { ...own, source: 'web' };
	const token = env('TELEGRAM_BOT_TOKEN');
	const chat = env('TELEGRAM_CHAT_ID');
	return token && chat ? { token, chat, source: 'env' } : null;
}

/** De dónde salen el token y el chat. Es lo único que puede llegar al navegador. */
export const telegramSource = () => credentials()?.source ?? null;

export class CredentialsError extends Error {}

/** Un campo vacío conserva lo que ya estaba guardado desde la web. */
export function saveCredentials(form: FormData) {
	const text = (name: string) => String(form.get(name) ?? '').trim();
	const before = saved();
	const token = text('token') || before?.token;
	const chat = text('chat') || before?.chat;
	if (!token || !chat) throw new CredentialsError('Escribe el token del bot y el número de chat.');
	if (!TOKEN.test(token) || token.length > 200)
		throw new CredentialsError('Ese token no es válido. Copia entero el que te dio @BotFather: son números, dos puntos y letras.');
	if (!/^(-?\d{1,20}|@\w{4,32})$/.test(chat)) throw new CredentialsError('El número de chat solo lleva cifras, por ejemplo 123456789.');
	db().prepare(`INSERT OR REPLACE INTO settings (key, value) VALUES ('telegram', ?)`).run(JSON.stringify({ token, chat }));
}

export const removeCredentials = () => db().prepare(`DELETE FROM settings WHERE key = 'telegram'`).run();

/** retryAfter: segundos que Telegram pide esperar. */
export type Sent = { ok: true } | { ok: false; message: string; retryAfter?: number };

const fail = (message: string, retryAfter?: number): Sent => ({ ok: false, message, retryAfter });

/**
 * El token va en la dirección, así que ni el error de fetch ni la respuesta de Telegram se
 * muestran o registran: solo salen de aquí los textos de esta función.
 */
export async function sendTelegram(text: string): Promise<Sent> {
	const access = credentials();
	if (!access) return fail('Faltan el token del bot y el número de chat.');
	const { token, chat } = access;
	if (!TOKEN.test(token)) return fail('El token del bot no tiene la forma de un token de Telegram.');
	try {
		const response = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
			method: 'POST',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify({
				chat_id: chat,
				text,
				link_preview_options: { is_disabled: true }
			}),
			redirect: 'error',
			signal: AbortSignal.timeout(10_000)
		});
		const answer = await response.json().catch(() => null);
		if (response.ok && answer?.ok) return { ok: true };
		if (response.status === 429)
			return fail('Telegram pide esperar antes de enviar más mensajes.', Number(answer?.parameters?.retry_after) || 60);
		if (response.status === 401 || response.status === 404) return fail('Telegram no reconoce el token del bot.');
		if (response.status === 400) return fail('Telegram no encuentra el chat. Revisa el número de chat y que hayas pulsado Iniciar en el bot.');
		if (response.status === 403) return fail('El bot no puede escribirte. Ábrelo en Telegram y pulsa Iniciar.');
		return fail(`Telegram ha respondido con el error ${response.status}.`);
	} catch {
		return fail('No se ha podido conectar con Telegram.');
	}
}
