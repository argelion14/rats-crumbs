import type { Draft, DraftContent } from './types.ts';

/** Lo que hay escrito y aún no ha llegado al servidor. Solo está en este navegador mientras tanto. */
export type LocalDraft = { content: DraftContent; known: string[]; base: number | null; at: number };

export type SaveState =
	| { kind: 'idle' | 'saved' }
	/** No ha llegado al servidor. `stored`: hay copia en este navegador. */
	| { kind: 'offline' | 'session'; stored: boolean }
	/** El borrador del servidor lo ha cambiado otro dispositivo. null: allí ya se guardó o se descartó. */
	| { kind: 'conflict'; other: Draft | null };

const DELAY = 1000;
const RETRY = 5000;

/** Sin crypto.randomUUID, que no existe al entrar por HTTP. */
const newToken = () => Array.from(crypto.getRandomValues(new Uint32Array(4)), (part) => part.toString(36)).join('-');

type Options = {
	/** 0 para la nota nueva. */
	note: number;
	/** Versión de la nota publicada sobre la que se escribe. */
	base: number | null;
	storage: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> | null;
	onstate: (state: SaveState) => void;
};

/**
 * Guarda el borrador poco después de dejar de escribir. Mientras el servidor no lo confirme queda una copia en el
 * navegador, así que cerrar la página o quedarse sin conexión no pierde nada.
 */
export class Autosave {
	/**
	 * Versiones del borrador que son de aquí: la última confirmada y las enviadas después. Si se pierde una respuesta,
	 * lo que haya en el servidor es una de ellas. '' significa que no hay borrador.
	 */
	known = [''];
	base: number | null;
	readonly #options: Options;
	/** null: ya no hay nada que guardar y sobra el borrador. undefined: todo enviado. */
	#pending: DraftContent | null | undefined;
	#timer: ReturnType<typeof setTimeout> | undefined;
	#sending: Promise<void> | undefined;
	#paused = false;
	#failed: { content: DraftContent; token: string } | undefined;

	constructor(options: Options) {
		this.#options = options;
		this.base = options.base;
	}

	get #key() {
		return `borrador-${this.#options.note}`;
	}

	readLocal(): LocalDraft | null {
		try {
			return JSON.parse(this.#options.storage?.getItem(this.#key) ?? 'null');
		} catch {
			return null;
		}
	}
	#keepLocal(content: DraftContent) {
		const copy: LocalDraft = { content, known: this.known, base: this.base, at: Date.now() };
		try {
			this.#options.storage?.setItem(this.#key, JSON.stringify(copy));
			return !!this.#options.storage;
		} catch {
			// Sin sitio, o navegación privada.
			return false;
		}
	}
	clearLocal() {
		try {
			this.#options.storage?.removeItem(this.#key);
		} catch {
			// Tampoco se pudo escribir.
		}
	}

	/** Apunta el contenido nuevo, o null si se ha quedado como al principio. */
	update(content: DraftContent | null) {
		// Nunca hubo borrador, así que no hay nada que quitar.
		if (!content && !this.known.some(Boolean) && this.#pending === undefined && !this.#sending) return;
		this.#pending = content;
		if (content) this.#keepLocal(content);
		else this.clearLocal();
		this.#schedule(DELAY);
	}

	/** Si al irse ahora se perdería algo. */
	get atRisk() {
		return !!this.#pending && !this.#keepLocal(this.#pending);
	}

	#schedule(delay: number) {
		clearTimeout(this.#timer);
		if (!this.#paused) this.#timer = setTimeout(() => void this.flush(), delay);
	}

	/** Envía ya lo pendiente. */
	flush(leaving = false, force = false): Promise<void> {
		clearTimeout(this.#timer);
		if (this.#sending) return this.#sending;
		if (this.#paused || this.#pending === undefined) return Promise.resolve();
		return (this.#sending = this.#send(leaving, force).finally(() => {
			this.#sending = undefined;
		}));
	}

	async #send(leaving: boolean, force: boolean) {
		const content = this.#pending;
		this.#pending = undefined;
		// Al reintentar lo mismo se repite la versión, para no alargar la lista sin conexión.
		const retry = !!content && content === this.#failed?.content;
		const token = retry ? this.#failed!.token : content ? newToken() : '';
		if (!this.known.includes(token)) this.known.push(token);
		// Tras mucho rato sin conexión sobran las de en medio: la que llegó suele ser de las primeras o de las últimas.
		if (this.known.length > 200) this.known.splice(100, 1);
		if (content) this.#keepLocal(content);
		const body = JSON.stringify({ known: this.known, token, base: this.base, content, force });
		const { onstate } = this.#options;
		const response = await fetch(`/api/borradores/${this.#options.note}`, {
			method: content ? 'PUT' : 'DELETE',
			headers: { 'content-type': 'application/json' },
			body,
			// Permite terminar el envío con la página ya cerrada, pero el navegador solo lo acepta si es pequeño.
			keepalive: leaving && body.length < 20_000
		}).catch(() => null);

		if (response?.ok) {
			this.known = [token];
			if (this.#pending === undefined) this.clearLocal();
			else this.#schedule(DELAY);
			onstate({ kind: content ? 'saved' : 'idle' });
			return;
		}
		if (this.#pending === undefined) this.#pending = content;
		if (response?.status === 409) {
			this.#paused = true;
			onstate({ kind: 'conflict', other: (await response.json()).draft });
		} else {
			if (content) this.#failed = { content, token };
			onstate({ kind: response?.status === 401 ? 'session' : 'offline', stored: !this.atRisk });
			this.#schedule(RETRY);
		}
	}

	/** Se queda con lo escrito aquí y sustituye lo del otro dispositivo. */
	async keepMine() {
		this.#paused = false;
		await this.flush(false, true);
	}

	/** Sigue a partir del borrador que ya hay en el servidor, sin enviar lo pendiente. */
	adopt(known: string[], base: number | null) {
		this.known = [...known];
		this.base = base;
		this.#pending = undefined;
		this.#paused = false;
		this.clearLocal();
		this.#options.onstate({ kind: 'idle' });
	}

	/** Deja de enviar mientras se guarda la nota. Espera al envío en marcha para conocer la última versión. */
	async pause() {
		this.#paused = true;
		clearTimeout(this.#timer);
		await this.#sending;
	}
	resume() {
		this.#paused = false;
		if (this.#pending !== undefined) this.#schedule(DELAY);
	}
	stop() {
		clearTimeout(this.#timer);
		this.#paused = true;
	}
}
