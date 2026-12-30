import type { Entry, Media } from '#lib/types.ts';
import { db } from './db.ts';
import { removeMedia } from './media.ts';

const MEDIA = `id, entry_id AS entryId, kind, name, status, width, height, duration`;

function withMedia(rows: Omit<Entry, 'media'>[]): Entry[] {
	const media = db().prepare(`SELECT ${MEDIA} FROM media WHERE entry_id = ? ORDER BY position`);
	return rows.map((row) => ({ ...row, media: media.all(row.id) as Media[] }));
}

export const entriesOfMonth = (month: string) =>
	withMedia(
		db()
			.prepare(`SELECT id, day, body FROM entries WHERE day LIKE ? || '-%' ORDER BY day DESC, id DESC`)
			.all(month) as Omit<Entry, 'media'>[]
	);

export const searchEntries = (query: string) =>
	withMedia(
		db()
			.prepare(
				`SELECT id, day, body FROM entries WHERE instr(plain(body), plain(?)) > 0
				 ORDER BY day DESC, id DESC LIMIT 100`
			)
			.all(query) as Omit<Entry, 'media'>[]
	);

export function getEntry(id: number) {
	const row = db().prepare('SELECT id, day, body FROM entries WHERE id = ?').get(id);
	return row ? withMedia([row as Omit<Entry, 'media'>])[0] : undefined;
}

/** Los meses con notas más cercanos, saltando los vacíos. */
export function neighbours(month: string) {
	const { previous, next } = db()
		.prepare(
			`SELECT (SELECT max(day) FROM entries WHERE day < ? || '-01') AS previous,
			        (SELECT min(day) FROM entries WHERE day > ? || '-31') AS next`
		)
		.get(month, month) as { previous: string | null; next: string | null };
	return { previous: previous?.slice(0, 7) ?? null, next: next?.slice(0, 7) ?? null };
}

export const allMedia = () =>
	db()
		.prepare(
			`SELECT m.id, m.entry_id AS entryId, m.kind, m.name, m.status, m.width, m.height, m.duration, e.day
			 FROM media m JOIN entries e ON e.id = m.entry_id ORDER BY e.day DESC, e.id DESC, m.position`
		)
		.all() as (Media & { day: string })[];

/** Crea o cambia una nota y deja en ella exactamente los archivos indicados. */
export async function saveEntry(entry: { id?: number; day: string; body: string; media: string[] }) {
	const now = Date.now();
	const { id, dropped } = db().transaction(() => {
		let id = entry.id;
		if (id === undefined) {
			id = Number(
				db()
					.prepare('INSERT INTO entries (day, body, created_at, updated_at) VALUES (?, ?, ?, ?)')
					.run(entry.day, entry.body, now, now).lastInsertRowid
			);
		} else {
			db()
				.prepare('UPDATE entries SET day = ?, body = ?, updated_at = ? WHERE id = ?')
				.run(entry.day, entry.body, now, id);
		}
		const attach = db().prepare(
			'UPDATE media SET entry_id = ?, position = ? WHERE id = ? AND (entry_id IS NULL OR entry_id = ?)'
		);
		entry.media.forEach((mediaId, position) => attach.run(id, position, mediaId, id));
		const current = db().prepare('SELECT id FROM media WHERE entry_id = ?').all(id) as { id: string }[];
		return { id, dropped: current.filter((m) => !entry.media.includes(m.id)) };
	})();
	for (const media of dropped) await removeMedia(media.id);
	return id;
}

export async function deleteEntry(id: number) {
	const media = db().prepare('SELECT id FROM media WHERE entry_id = ?').all(id) as { id: string }[];
	db().prepare('DELETE FROM entries WHERE id = ?').run(id);
	for (const item of media) await removeMedia(item.id);
}

export function readForm(form: FormData) {
	return {
		day: String(form.get('day') ?? ''),
		body: String(form.get('body') ?? '').replace(/\r\n/g, '\n').trim(),
		media: form.getAll('media').map(String)
	};
}
