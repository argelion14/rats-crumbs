import { isDay } from '#lib/dates.ts';
import { parseMood } from '#lib/moods.ts';
import type { Draft, DraftContent, Media } from '#lib/types.ts';
import { randomUUID } from 'node:crypto';
import { db } from './db.ts';
import { dropMedia, purgeFiles } from './media.ts';

type Row = { token: string; content: string; base: number | null; saved_at: number };

const dateTime = new Intl.DateTimeFormat('es-ES', { dateStyle: 'long', timeStyle: 'short' });
const find = (note: number) => db().prepare('SELECT * FROM drafts WHERE note = ?').get(note) as Row | undefined;

/** Lo que manda el navegador, con las formas comprobadas. */
export function readContent(value: unknown): DraftContent {
	const raw = (value ?? {}) as Record<string, unknown>;
	const list = (item: unknown) => (Array.isArray(item) ? item : []);
	return {
		body: String(raw.body ?? ''),
		day: isDay(String(raw.day)) ? String(raw.day) : '',
		mood: raw.mood === null ? null : parseMood(raw.mood),
		private: raw.private !== false,
		tags: list(raw.tags).map(Number).filter(Number.isInteger),
		media: list(raw.media).map(String)
	};
}

/** El borrador de una nota, o el de la nota nueva si es 0. */
export function getDraft(note: number): Draft | null {
	const row = find(note);
	if (!row) return null;
	const content: DraftContent = JSON.parse(row.content);
	const media = db().prepare(
		`SELECT id, entry_id AS entryId, kind, name, status, width, height, duration FROM media
		 WHERE id = ? AND (entry_id IS NULL OR entry_id = ?)`
	);
	return {
		token: row.token,
		base: row.base,
		when: dateTime.format(row.saved_at),
		content,
		media: content.media.map((id) => media.get(id, note) as Media | undefined).filter((item) => !!item)
	};
}

/**
 * Guarda el borrador si el que hay es uno de los que conoce ese navegador. Devuelve null si entretanto lo ha cambiado,
 * guardado o descartado otro dispositivo.
 */
export const writeDraft = (note: number, content: DraftContent, base: number | null, known: string[], token: string = randomUUID(), force = false) =>
	db().transaction(() => {
		if (!force && !known.includes(find(note)?.token ?? '')) return null;
		db()
			.prepare('INSERT OR REPLACE INTO drafts (note, token, content, base, saved_at) VALUES (?, ?, ?, ?, ?)')
			.run(note, token, JSON.stringify(content), base, Date.now());
		return token;
	})();

/**
 * Quita el borrador y los archivos que solo estaban en él. Con `known`, solo si es uno de esos.
 * Hay que llamar después a `purgeFiles`, ya fuera de la transacción.
 */
export const dropDraft = (note: number, known?: string[]) =>
	db().transaction(() => {
		const row = find(note);
		if (!row) return true;
		if (known !== undefined && !known.includes(row.token)) return false;
		db().prepare('DELETE FROM drafts WHERE note = ?').run(note);
		const loose = db().prepare('SELECT 1 FROM media WHERE id = ? AND entry_id IS NULL');
		for (const id of (JSON.parse(row.content) as DraftContent).media) if (loose.get(id)) dropMedia(id);
		return true;
	})();

export async function discardDraft(note: number, known?: string[]) {
	const done = dropDraft(note, known);
	await purgeFiles();
	return done;
}
