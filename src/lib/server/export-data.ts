import { clock, dayMonthYear, fullDate, isDay, isMonth, monthTitle } from '#lib/dates.ts';
import { mapLink, writeCoords } from '#lib/geo.ts';
import { MOODS, moodName } from '#lib/moods.ts';
import { isPeriod, isYear, periodName, periodTitle } from '#lib/periods.ts';
import type { Entry, Media } from '#lib/types.ts';
import { entriesBetween } from './entries.ts';
import { placedPhotos } from './places.ts';
import { getSummary, type Stats } from './summaries.ts';
import { allTags } from './tags.ts';

export class ExportError extends Error {}

export type Request = {
	scope: 'todo' | 'mes' | 'ano' | 'rango' | 'resumen';
	from: string;
	to: string;
	/** Mes, año o periodo del resumen. */
	period: string;
	tags: number[];
	photos: boolean;
	mood: boolean;
	places: boolean;
};

export function readRequest(form: FormData): Request {
	const text = (name: string) => String(form.get(name) ?? '');
	const scope = text('alcance') as Request['scope'];
	const period = ['mes', 'ano', 'resumen'].includes(scope) ? text(scope) : '';
	let [from, to] = ['0000-01-01', '9999-12-31'];
	if (scope === 'rango') {
		[from, to] = [text('desde'), text('hasta')];
		if (!isDay(from) || !isDay(to)) throw new ExportError('Escribe las dos fechas del rango.');
		if (from > to) throw new ExportError('La primera fecha tiene que ser anterior a la última.');
	} else if (scope === 'mes' ? !isMonth(period) : scope !== 'todo' && !isPeriod(period)) {
		throw new ExportError('Elige qué quieres exportar.');
	} else if (scope === 'ano' && !isYear(period)) {
		throw new ExportError('Elige un año.');
	}
	return {
		scope,
		from: period ? (isYear(period) ? `${period}-01-01` : `${period}-01`) : from,
		to: period ? (isYear(period) ? `${period}-12-31` : `${period}-31`) : to,
		period,
		tags: form.getAll('etiqueta').map(Number),
		photos: form.has('fotos'),
		mood: form.has('animo'),
		places: form.has('ubicaciones')
	};
}

type Part = string | { emoji: string };

/** Una palabra larguísima, como una dirección web, se saldría de la hoja: el espacio invisible permite partirla. */
const breakable = (text: string) =>
	text.replace(/\S{30,}/gu, (word) =>
		[...new Intl.Segmenter('es').segment(word)].map(({ segment }, i) => (i % 10 === 9 ? `${segment}\u200b` : segment)).join('')
	);

/** Líneas de texto con los emojis aparte, porque llevan su propia fuente. */
export const rich = (text: string): Part[][] =>
	text
		? text.split('\n').map((line) =>
				line
					.split(/(\p{RGI_Emoji})/v)
					.map((part, i) => (i % 2 ? { emoji: part } : breakable(part)))
					.filter(Boolean)
			)
		: [];

const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

function chartOf(period: string, points: Stats['mood']) {
	const year = isYear(period);
	const last = year ? 12 : new Date(Date.UTC(+period.slice(0, 4), +period.slice(5), 0)).getUTCDate();
	const at = (n: number) => (n - 1) / (last - 1);
	const ticks = year ? [1, 3, 5, 7, 9, 11] : [1, 8, 15, 22, 29].filter((day) => day <= last);
	const name = (n: number) =>
		year ? monthTitle(`${period}-${String(n).padStart(2, '0')}`).slice(0, 3).toLowerCase() : String(n);
	return {
		levels: MOODS,
		ticks: ticks.map((n) => [at(n), name(n)]),
		points: points.map((point) => [at(point.at), point.average])
	};
}

/** Reúne todo lo que sale en el PDF. Las fotos quedan solo con su nombre de archivo: se preparan después. */
export function collect(request: Request, now = new Date()) {
	const { scope, period } = request;
	const summary = scope === 'resumen' ? getSummary(period) : undefined;
	if (scope === 'resumen' && !summary) throw new ExportError('Ese resumen ya no existe.');

	const filter = allTags().filter((tag) => request.tags.includes(tag.id));
	if (filter.length < request.tags.length) throw new ExportError('Una de esas etiquetas ya no existe. Vuelve a elegirlas.');
	const chosen = (entry: Entry) => !filter.length || entry.tags.some((tag) => request.tags.includes(tag.id));
	const entries = (summary?.entries ?? entriesBetween(request.from, request.to)).filter(chosen);
	if (!entries.length && !summary) throw new ExportError('No hay notas que cumplan lo que has elegido.');

	const coords = new Map(request.places ? placedPhotos().map((photo) => [photo.id, photo]) : []);
	const place = (id: string) => {
		const spot = coords.get(id);
		return spot ? { name: writeCoords(spot), url: mapLink(spot) } : null;
	};
	const media = new Map<string, Media>();
	let missing = 0;
	const picture = (item: Media, day: string) => {
		media.set(item.id, item);
		return {
			file: `${item.id}.pdf`,
			ratio: item.width! / item.height!,
			video: item.kind === 'video' ? `Vídeo de ${clock(item.duration ?? 0)}, ${dayMonthYear(day)}` : null,
			place: place(item.id)
		};
	};
	const usable = (item: Media) => item.status === 'ready' && !!item.width && !!item.height;
	const content = (entry: Entry) => {
		const shown = request.photos ? entry.media.filter(usable) : [];
		if (request.photos) missing += entry.media.length - shown.length;
		const spots = request.photos ? [] : entry.media.map((item) => place(item.id)).filter((spot) => spot !== null);
		return {
			body: rich(entry.body),
			mood: request.mood && entry.mood ? { level: entry.mood, name: moodName(entry.mood) } : null,
			tags: entry.tags.map(({ name, color }) => ({ name: rich(name), color })),
			places: [...new Map(spots.map((spot) => [spot.name, spot])).values()],
			photos: shown.map((item) => picture(item, entry.day))
		};
	};

	const months = [...Map.groupBy(entries, (entry) => entry.day.slice(0, 7))].map(([month, list]) => ({
		title: monthTitle(month),
		days: [...Map.groupBy(list, (entry) => entry.day)].map(([day, notes]) => ({
			title: fullDate(day),
			entries: notes.map(content)
		}))
	}));

	const kept = new Set(summary?.all.filter(chosen).flatMap((entry) => entry.media.map((item) => item.id)));
	const review = summary && {
		note: rich(summary.note),
		figures: [
			['Días con notas', summary.stats.days],
			['Notas', summary.stats.entries],
			['Fotos', summary.stats.photos],
			['Vídeos', summary.stats.videos],
			...(request.places ? [['Lugares', summary.stats.places]] : [])
		],
		mood: request.mood && summary.stats.mood.length ? chartOf(period, summary.stats.mood) : null,
		tags: summary.stats.tags.map((tag) => ({ ...tag, name: rich(tag.name) })),
		photos: request.photos ? summary.media.filter((item) => usable(item) && kept.has(item.id)).map((item) => picture(item, '')) : []
	};

	const videos = [...media.values()].filter((item) => item.kind === 'video').length;
	const photos = media.size - videos;
	const counts = [
		plural(entries.length, 'nota', 'notas'),
		...(photos ? [plural(photos, 'foto', 'fotos')] : []),
		...(videos ? [plural(videos, 'vídeo', 'vídeos')] : [])
	];
	const [first, last] = [entries.at(0)?.day, entries.at(-1)?.day];
	const title =
		scope === 'todo' ? 'Todo el diario'
		: scope === 'rango' ? 'Diario'
		: scope === 'resumen' ? `Resumen de ${periodName(period)}`
		: periodTitle(period);
	const [from, to] = scope === 'rango' ? [request.from, request.to] : [first, last];
	const dates =
		(scope !== 'todo' && scope !== 'rango') || !from || !to ? null
		: from === to ? dayMonthYear(from)
		: `Del ${dayMonthYear(from)} al ${dayMonthYear(to)}`;

	return {
		media: [...media.values()],
		missing,
		data: {
			title,
			dates,
			// Un resumen ya trae sus cifras, y son de todo el periodo.
			counts: summary ? null : new Intl.ListFormat('es').format(counts),
			filter: filter.map(({ name, color }) => ({ name: rich(name), color })),
			exported: new Intl.DateTimeFormat('es-ES', { dateStyle: 'long' }).format(now),
			summary: review ?? null,
			months
		},
		fileName: `Rat's Crumbs, ${title.toLowerCase()}${scope === 'rango' ? ` ${request.from} a ${request.to}` : ''}.pdf`
	};
}
