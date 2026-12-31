import { parseMood } from '#lib/moods.ts';
import type { Entry, Media, Tag } from '#lib/types.ts';
import type { Scope } from './access.ts';
import { db } from './db.ts';
import { dropDraft } from './drafts.ts';
import { dropMedia, purgeFiles } from './media.ts';

const MEDIA = `id, entry_id AS entryId, kind, name, status, width, height, duration`;

const ENTRY = `id, day, body, mood, private, revision`;
type Row = Omit<Entry, 'media' | 'tags' | 'private'> & { private: number };

/** Condición de las notas que se pueden leer. Quien consulta tiene que decir siempre con qué alcance. */
const visible = (scope: Scope, table = 'notes') => (scope === 'all' ? '1' : `${table}.private = 0`);

function complete(rows: Row[]): Entry[] {
	const media = db().prepare(`SELECT ${MEDIA} FROM media WHERE entry_id = ? ORDER BY position`);
	const tags = db().prepare(
		`SELECT t.id, t.name, t.color FROM entry_tags et JOIN tags t ON t.id = et.tag_id
		 WHERE et.entry_id = ? ORDER BY t.key`
	);
	return rows.map((row) => ({
		...row,
		private: !!row.private,
		tags: tags.all(row.id) as Tag[],
		media: media.all(row.id) as Media[]
	}));
}

/** Notas de un mes, «2026-12», o de un año, «2026», de la más nueva a la más antigua. */
export const entriesOfPeriod = (period: string, scope: Scope) =>
	complete(
		db()
			.prepare(`SELECT ${ENTRY} FROM notes WHERE day LIKE ? || '-%' AND ${visible(scope)} ORDER BY day DESC, id DESC`)
			.all(period) as Row[]
	);

/** Notas de un rango de días, los dos incluidos, de la más antigua a la más nueva. */
export const entriesBetween = (from: string, to: string) =>
	complete(
		db().prepare(`SELECT ${ENTRY} FROM notes WHERE day BETWEEN ? AND ? ORDER BY day, id`).all(from, to) as Row[]
	);

export type Filter = { query?: string; tag?: number | null; mood?: number | null };

/** Notas que cumplen todo lo indicado. Las 100 más recientes. */
export const searchEntries = ({ query = '', tag = null, mood = null }: Filter, scope: Scope) =>
	complete(
		db()
			.prepare(
				`SELECT ${ENTRY} FROM notes
				 WHERE ${visible(scope)}
				   AND (@query = '' OR instr(plain(body), plain(@query)) > 0)
				   AND (@tag IS NULL OR id IN (SELECT entry_id FROM entry_tags WHERE tag_id = @tag))
				   AND (@mood IS NULL OR mood = @mood)
				 ORDER BY day DESC, id DESC LIMIT 100`
			)
			.all({ query, tag, mood }) as Row[]
	);

export function getEntry(id: number, scope: Scope) {
	const row = db().prepare(`SELECT ${ENTRY} FROM notes WHERE id = ? AND ${visible(scope)}`).get(id);
	return row ? complete([row as Row])[0] : undefined;
}

/** Los meses con notas más cercanos, saltando los vacíos. */
export function neighbours(month: string, scope: Scope) {
	const { previous, next } = db()
		.prepare(
			`SELECT (SELECT max(day) FROM notes WHERE day < ? || '-01' AND ${visible(scope)}) AS previous,
			        (SELECT min(day) FROM notes WHERE day > ? || '-31' AND ${visible(scope)}) AS next`
		)
		.get(month, month) as { previous: string | null; next: string | null };
	return { previous: previous?.slice(0, 7) ?? null, next: next?.slice(0, 7) ?? null };
}

export const allMedia = (scope: Scope) =>
	db()
		.prepare(
			`SELECT m.id, m.entry_id AS entryId, m.kind, m.name, m.status, m.width, m.height, m.duration, e.day
			 FROM media m JOIN notes e ON e.id = m.entry_id
			 WHERE ${visible(scope, 'e')} ORDER BY e.day DESC, e.id DESC, m.position`
		)
		.all() as (Media & { day: string })[];

type Values = {
	id?: number;
	/** Versión que se estaba editando. Si ya no es la última, no se guarda. */
	base?: number | null;
	/** Versiones del borrador que se convierte en esta nota y que por tanto sobra. */
	draft?: string[];
	day: string;
	body: string;
	mood?: number | null;
	private?: boolean;
	tags?: number[];
	media: string[];
};

export class StaleError extends Error {}

/** Crea o cambia una nota y deja en ella exactamente las etiquetas y los archivos indicados. */
export async function saveEntry(entry: Values) {
	const now = Date.now();
	const { mood = null, tags = [] } = entry;
	const hidden = Number(entry.private ?? true);
	const id = db().transaction(() => {
		let id = entry.id;
		if (id === undefined) {
			id = Number(
				db()
					.prepare('INSERT INTO entries (day, body, mood, private, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)')
					.run(entry.day, entry.body, mood, hidden, now, now).lastInsertRowid
			);
		} else {
			const { base } = entry;
			if (typeof base === 'number' && base !== db().prepare('SELECT revision FROM entries WHERE id = ?').pluck().get(id))
				throw new StaleError();
			db()
				.prepare('UPDATE entries SET day = ?, body = ?, mood = ?, private = ?, updated_at = ?, revision = revision + 1 WHERE id = ?')
				.run(entry.day, entry.body, mood, hidden, now, id);
		}
		db().prepare('DELETE FROM entry_tags WHERE entry_id = ?').run(id);
		// Si la etiqueta se borró mientras se escribía la nota, no se inserta nada.
		const tag = db().prepare('INSERT OR IGNORE INTO entry_tags SELECT ?, id FROM tags WHERE id = ?');
		for (const tagId of tags) tag.run(id, tagId);
		const attach = db().prepare(
			'UPDATE media SET entry_id = ?, position = ? WHERE id = ? AND (entry_id IS NULL OR entry_id = ?)'
		);
		entry.media.forEach((mediaId, position) => attach.run(id, position, mediaId, id));
		const current = db().prepare('SELECT id FROM media WHERE entry_id = ?').all(id) as { id: string }[];
		for (const media of current) if (!entry.media.includes(media.id)) dropMedia(media.id);
		if (entry.draft !== undefined) dropDraft(entry.id ?? 0, entry.draft);
		return id;
	})();
	await purgeFiles();
	return id;
}

/** Cambia varias notas a la vez. Devuelve cuántas han cambiado de verdad. */
export const setPrivate = (ids: number[], hidden: boolean) =>
	db().transaction(() => {
		const update = db().prepare('UPDATE entries SET private = ?, revision = revision + 1 WHERE id = ? AND private <> ? AND deleted_at IS NULL');
		return ids.reduce((sum, id) => sum + update.run(Number(hidden), id, Number(hidden)).changes, 0);
	})();

export type NoteRow = { id: number; day: string; text: string; private: boolean; media: number };

/** Lista ligera para elegir notas: solo el principio del texto. */
export const noteRows = (year: string, tag: number | null) =>
	(
		db()
			.prepare(
				`SELECT id, day, substr(body, 1, 120) AS text, private,
				        (SELECT count(*) FROM media WHERE entry_id = notes.id) AS media
				 FROM notes
				 WHERE day LIKE ? || '-%' AND (? IS NULL OR id IN (SELECT entry_id FROM entry_tags WHERE tag_id = ?))
				 ORDER BY day DESC, id DESC`
			)
			.all(year, tag, tag) as (Omit<NoteRow, 'private'> & { private: number })[]
	).map((row) => ({ ...row, private: !!row.private }) as NoteRow);

/** Las notas de la papelera, de la última borrada a la primera. */
export const trashedEntries = () =>
	complete(
		db().prepare(`SELECT ${ENTRY}, deleted_at AS deletedAt FROM entries WHERE deleted_at IS NOT NULL ORDER BY deleted_at DESC, id DESC`).all() as Row[]
	) as (Entry & { deletedAt: number })[];

export function readForm(form: FormData) {
	return {
		draft: String(form.get('draft') ?? '').split(' '),
		day: String(form.get('day') ?? ''),
		body: String(form.get('body') ?? '').replace(/\r\n/g, '\n').trim(),
		mood: parseMood(form.get('mood')),
		private: form.has('private'),
		tags: form.getAll('tag').map(Number),
		media: form.getAll('media').map(String)
	};
}
