import { isYear } from '#lib/periods.ts';
import type { Entry, Media } from '#lib/types.ts';
import { db } from './db.ts';
import { entriesOfPeriod } from './entries.ts';
import { placedPhotos } from './places.ts';

export type Picks = { entries: number[]; media: string[] };
export type Stats = {
	days: number;
	entries: number;
	photos: number;
	videos: number;
	places: number;
	tags: { name: string; color: string; count: number }[];
	/** Media de cada día del mes o de cada mes del año. Solo los que tienen estado de ánimo. */
	mood: { at: number; average: number; count: number }[];
	suggested: Picks;
};
type Row = { period: string; note: string; stats: string; picks: string | null; generated_at: number };

const NEAR_KM = 5;

function distanceKm(a: { lat: number; lon: number }, b: { lat: number; lon: number }) {
	const rad = Math.PI / 180;
	const x = (b.lon - a.lon) * rad * Math.cos(((a.lat + b.lat) / 2) * rad);
	return Math.hypot(x, (b.lat - a.lat) * rad) * 6371;
}

/** Cuenta como un solo lugar las fotos hechas a menos de 5 km. */
export function countPlaces(photos: { lat: number; lon: number }[]) {
	const places: typeof photos = [];
	for (const photo of photos) if (!places.some((place) => distanceKm(place, photo) < NEAR_KM)) places.push(photo);
	return places.length;
}

/** Elige por rondas, una de cada grupo, para que un solo día o mes no se lleve toda la selección. */
export function spread<T>(items: T[], groupOf: (item: T) => string, score: (item: T) => number, max: number) {
	const groups = [...Map.groupBy(items, groupOf).values()].map((group) =>
		group.toSorted((a, b) => score(b) - score(a))
	);
	groups.sort((a, b) => score(b[0]) - score(a[0]));
	const chosen: T[] = [];
	for (let round = 0; chosen.length < max && groups.some((group) => group[round]); round++)
		for (const group of groups) if (group[round] && chosen.length < max) chosen.push(group[round]);
	return chosen;
}

/** Más texto, más fotos y un ánimo poco corriente hacen más probable que el día se quiera recordar. */
const interest = (entry: Entry) =>
	Math.min(entry.body.length, 600) / 300 +
	Math.min(entry.media.length, 4) / 2 +
	(entry.mood ? Math.abs(entry.mood - 3) / 2 : 0);

function suggest(period: string, entries: Entry[]): Picks {
	const groupOf = (entry: Entry) => (isYear(period) ? entry.day.slice(0, 7) : entry.day);
	const photos = entries.flatMap((entry) =>
		entry.media.filter(isShownPhoto).map((photo, i) => ({ id: photo.id, entry, score: interest(entry) - i }))
	);
	return {
		entries: spread(entries.filter((entry) => entry.body), groupOf, interest, isYear(period) ? 12 : 5).map((e) => e.id),
		media: spread(photos, (p) => groupOf(p.entry), (p) => p.score, isYear(period) ? 12 : 8).map((p) => p.id)
	};
}

const isShownPhoto = (media: Media) => media.kind === 'image' && media.status === 'ready';

export function computeStats(period: string): Stats {
	const entries = entriesOfPeriod(period, 'all');
	const media = entries.flatMap((entry) => entry.media);
	const tags = new Map<number, Stats['tags'][number]>();
	for (const { id, name, color } of entries.flatMap((entry) => entry.tags))
		tags.set(id, { name, color, count: (tags.get(id)?.count ?? 0) + 1 });
	const moods = Map.groupBy(
		entries.filter((entry) => entry.mood),
		(entry) => Number(isYear(period) ? entry.day.slice(5, 7) : entry.day.slice(8))
	);
	return {
		days: new Set(entries.map((entry) => entry.day)).size,
		entries: entries.length,
		photos: media.filter((item) => item.kind === 'image').length,
		videos: media.filter((item) => item.kind === 'video').length,
		places: countPlaces(placesOf(period)),
		tags: [...tags.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, 'es')).slice(0, 8),
		mood: [...moods]
			.map(([at, list]) => ({
				at,
				average: list.reduce((sum, entry) => sum + entry.mood!, 0) / list.length,
				count: list.length
			}))
			.sort((a, b) => a.at - b.at),
		suggested: suggest(period, entries)
	};
}

export const placesOf = (period: string) => placedPhotos().filter((photo) => photo.day.startsWith(`${period}-`));

/** Crea el resumen o actualiza sus datos. El texto y los momentos elegidos no se tocan. */
export function generateSummary(period: string) {
	const stats = computeStats(period);
	if (!stats.entries) return false;
	db()
		.prepare(
			`INSERT INTO summaries (period, stats, generated_at) VALUES (?, ?, ?)
			 ON CONFLICT (period) DO UPDATE SET stats = excluded.stats, generated_at = excluded.generated_at`
		)
		.run(period, JSON.stringify(stats), Date.now());
	return true;
}

export const listSummaries = () =>
	db().prepare('SELECT period FROM summaries ORDER BY period DESC').pluck().all() as string[];

/** Años y meses con notas: los únicos de los que se puede hacer un resumen. */
export function periodsWithEntries() {
	const list = (length: number) =>
		db().prepare('SELECT DISTINCT substr(day, 1, ?) AS period FROM entries ORDER BY period DESC').pluck().all(length) as string[];
	return { years: list(4), months: list(7) };
}

const sameSet = <T>(a: T[], b: T[]) => a.length === b.length && a.every((item) => b.includes(item));

export function getSummary(period: string) {
	const row = db().prepare('SELECT * FROM summaries WHERE period = ?').get(period) as Row | undefined;
	if (!row) return;
	const stats: Stats = JSON.parse(row.stats);
	const picks: Picks = row.picks ? JSON.parse(row.picks) : stats.suggested;
	const all = entriesOfPeriod(period, 'all').reverse();
	return {
		period,
		note: row.note,
		stats,
		generatedAt: row.generated_at,
		// Lo que se haya borrado o cambiado de fecha desde entonces deja de salir.
		all,
		entries: all.filter((entry) => picks.entries.includes(entry.id)),
		media: all.flatMap((entry) => entry.media).filter((item) => isShownPhoto(item) && picks.media.includes(item.id))
	};
}

/** Si la selección es la propuesta, no se guarda: así una nueva generación puede mejorarla. */
export function saveSummary(period: string, note: string, picks: Picks) {
	const { all, stats } = getSummary(period)!;
	const media = all.flatMap((entry) => entry.media);
	// Lo propuesto que ya no existe no aparece en el formulario, así que no cuenta como un cambio.
	const offered = {
		entries: stats.suggested.entries.filter((id) => all.some((entry) => entry.id === id)),
		media: stats.suggested.media.filter((id) => media.some((item) => item.id === id))
	};
	const own = !sameSet(picks.entries, offered.entries) || !sameSet(picks.media, offered.media);
	db()
		.prepare('UPDATE summaries SET note = ?, picks = ? WHERE period = ?')
		.run(note, own ? JSON.stringify(picks) : null, period);
}

export const deleteSummary = (period: string) => db().prepare('DELETE FROM summaries WHERE period = ?').run(period);
