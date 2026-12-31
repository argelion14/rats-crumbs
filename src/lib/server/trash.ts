import { db } from './db.ts';
import { dropDraft } from './drafts.ts';
import { dropMedia, purgeFiles } from './media.ts';

const DAY = 86_400_000;
/** 0: no se borra nada solo. */
export const TRASH_DAYS = [7, 30, 90, 0];
const DEFAULT_DAYS = 30;

export function getTrashDays() {
	const value = db().prepare(`SELECT value FROM settings WHERE key = 'trash-days'`).pluck().get();
	const days = Number(value || NaN);
	// Un valor ilegible no debe acortar ni alargar el plazo.
	return TRASH_DAYS.includes(days) ? days : DEFAULT_DAYS;
}

export const setTrashDays = (days: number) =>
	db().prepare(`INSERT OR REPLACE INTO settings (key, value) VALUES ('trash-days', ?)`).run(String(days));

/** Días que le quedan, contando el de hoy. Con el plazo desactivado, null. */
export const daysLeft = (deletedAt: number, days: number, now = Date.now()) =>
	days ? Math.max(0, Math.ceil((deletedAt + days * DAY - now) / DAY)) : null;

export const trashEntry = (id: number, now = Date.now()) =>
	db().prepare('UPDATE entries SET deleted_at = ? WHERE id = ? AND deleted_at IS NULL').run(now, id).changes === 1;

/** Vuelve tal como estaba: sus etiquetas, sus archivos y si es «Solo para mí» no se han tocado. */
export function restoreEntry(id: number) {
	const day = db().prepare('SELECT day FROM entries WHERE id = ? AND deleted_at IS NOT NULL').pluck().get(id) as string | undefined;
	if (day) db().prepare('UPDATE entries SET deleted_at = NULL WHERE id = ?').run(id);
	return day;
}

/** Borra para siempre notas de la papelera, y solo de ahí. Primero, de una vez, en la base de datos; después, los archivos. */
async function erase(where: string, ...values: number[]) {
	const ids = db().transaction(() => {
		const ids = db().prepare(`SELECT id FROM entries WHERE deleted_at IS NOT NULL AND ${where}`).pluck().all(...values) as number[];
		for (const id of ids) {
			for (const media of db().prepare('SELECT id FROM media WHERE entry_id = ?').pluck().all(id) as string[]) dropMedia(media);
			dropDraft(id);
			db().prepare('DELETE FROM entries WHERE id = ?').run(id);
		}
		return ids;
	})();
	await purgeFiles();
	return ids.length;
}

export const eraseEntry = (id: number) => erase('id = ?', id);
export const emptyTrash = () => erase('1');

const cutoff = (days: number, now: number) => now - days * DAY;

export const countExpired = (days: number, now = Date.now()) =>
	days ? (db().prepare('SELECT count(*) FROM entries WHERE deleted_at <= ?').pluck().get(cutoff(days, now)) as number) : 0;

export async function eraseExpired(now = Date.now()) {
	const days = getTrashDays();
	return days ? erase('deleted_at <= ?', cutoff(days, now)) : 0;
}

export function startTrash() {
	// También termina lo que se quedara a medias la última vez.
	const work = () => purgeFiles().then(() => eraseExpired()).catch((error) => console.error('No se pudo vaciar la papelera:', error));
	void work();
	setInterval(work, 3_600_000).unref();
}
