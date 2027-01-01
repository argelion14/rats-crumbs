const env = (name: string) => process.env[name]?.trim() ?? '';

export const telegramReady = () => !!env('TELEGRAM_BOT_TOKEN') && !!env('TELEGRAM_CHAT_ID');

/** retryAfter: segundos que Telegram pide esperar. */
export type Sent = { ok: true } | { ok: false; message: string; retryAfter?: number };

const fail = (message: string, retryAfter?: number): Sent => ({ ok: false, message, retryAfter });

/**
 * El token va en la dirección, así que ni el error de fetch ni la respuesta de Telegram se
 * muestran o registran: solo salen de aquí los textos de esta función.
 */
export async function sendTelegram(text: string): Promise<Sent> {
	const token = env('TELEGRAM_BOT_TOKEN');
	if (!telegramReady()) return fail('Faltan TELEGRAM_BOT_TOKEN o TELEGRAM_CHAT_ID.');
	if (!/^\d+:[\w-]+$/.test(token)) return fail('TELEGRAM_BOT_TOKEN no tiene la forma de un token de Telegram.');
	try {
		const response = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
			method: 'POST',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify({
				chat_id: env('TELEGRAM_CHAT_ID'),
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
		if (response.status === 401 || response.status === 404) return fail('Telegram no reconoce TELEGRAM_BOT_TOKEN.');
		if (response.status === 400) return fail('Telegram no encuentra el chat. Revisa TELEGRAM_CHAT_ID.');
		if (response.status === 403) return fail('El bot no puede escribirte. Ábrelo en Telegram y pulsa Iniciar.');
		return fail(`Telegram ha respondido con el error ${response.status}.`);
	} catch {
		return fail('No se ha podido conectar con Telegram.');
	}
}
