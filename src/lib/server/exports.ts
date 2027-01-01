import type { ExportJob } from '#lib/types.ts';
import { randomUUID } from 'node:crypto';
import { mkdir, readdir, rename, rm, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import sharp from 'sharp';
import { dirs } from './db.ts';
import { collect, ExportError, type Request } from './export-data.ts';
import { photoSource } from './media.ts';
import { compile, jpegPdf } from './pdf.ts';

const KEEP = 24 * 3_600_000;
const MAX_ACTIVE = 3;
/** A partir de aquí las fotos se reducen más, para que el PDF y la memoria no crezcan sin límite. */
const MANY_PHOTOS = 1000;

type Job = { view: ExportJob; stop: AbortController; endedAt?: number };
const jobs = new Map<string, Job>();
let queue = Promise.resolve();

const work = (id: string) => join(dirs.exports, id);
const output = (id: string) => join(dirs.exports, `${id}.pdf`);
const isActive = ({ view }: Job) => !['ready', 'failed'].includes(view.status);

export const listExports = () => [...jobs.values()].reverse().map((job) => job.view);

export function exportFile(id: string) {
	const job = jobs.get(id)?.view;
	if (job?.status === 'ready') return { path: output(id), name: job.name };
}

/** Pone el PDF en la cola y vuelve enseguida. De uno en uno, para no agotar un servidor pequeño. */
export function createExport(request: Request) {
	if ([...jobs.values()].filter(isActive).length >= MAX_ACTIVE)
		throw new ExportError('Ya hay varios PDF en marcha. Espera a que termine alguno.');
	const { data, media, missing, fileName } = collect(request);
	const view: ExportJob = {
		id: randomUUID(),
		title: [data.title, data.dates].filter(Boolean).join('. '),
		name: fileName,
		status: 'waiting',
		done: 0,
		total: media.length,
		missing,
		size: 0
	};
	const job: Job = { view, stop: new AbortController() };
	jobs.set(view.id, job);
	queue = queue.then(() => run(job, data, media));
	return view.id;
}

async function run(job: Job, data: unknown, media: { id: string; kind: 'image' | 'video' }[]) {
	const { view } = job;
	const { signal } = job.stop;
	if (signal.aborted) return;
	const dir = work(view.id);
	try {
		await mkdir(dir, { recursive: true });
		view.status = 'photos';
		const [side, quality] = media.length > MANY_PHOTOS ? [800, 68] : [1100, 74];
		for (const item of media) {
			signal.throwIfAborted();
			await writeFile(join(dir, `${item.id}.pdf`), await photoPdf(view, item, side, quality));
			view.done++;
		}
		view.status = 'composing';
		await rename(await compile(dir, data, signal), output(view.id));
		view.size = (await stat(output(view.id))).size;
		view.status = 'ready';
	} catch (error) {
		// El mensaje original puede citar textos del diario: al registro solo va el tipo de fallo.
		if (!signal.aborted) console.error('No se pudo crear el PDF:', (error as { code?: unknown }).code ?? (error as Error).name);
		view.status = 'failed';
	} finally {
		job.endedAt = Date.now();
		await rm(dir, { recursive: true, force: true });
		// Se borró justo al terminar.
		if (signal.aborted) await rm(output(view.id), { force: true });
	}
}

/** Si una foto falla, deja un hueco gris en su sitio y el resto del PDF sale igual. */
async function photoPdf(view: ExportJob, item: { id: string; kind: 'image' | 'video' }, side: number, quality: number) {
	const { data, info } = await sharp(photoSource(item.id, item.kind))
		.resize({ width: side, height: side, fit: 'inside', withoutEnlargement: true })
		.flatten({ background: 'white' })
		.jpeg({ quality })
		.toBuffer({ resolveWithObject: true })
		.catch(() => {
			view.missing++;
			return sharp({ create: { width: 8, height: 8, channels: 3, background: '#dddddd' } })
				.jpeg()
				.toBuffer({ resolveWithObject: true });
		});
	return jpegPdf(data, info.width, info.height, info.channels);
}

/** Borra el PDF o, si aún se está creando, lo cancela. */
export async function deleteExport(id: string) {
	const job = jobs.get(id);
	if (!job) return;
	job.stop.abort();
	jobs.delete(id);
	await rm(output(id), { force: true });
}

export async function deleteOldExports(now = Date.now()) {
	for (const { view, endedAt } of jobs.values())
		if (endedAt && now - endedAt >= KEEP) await deleteExport(view.id);
}

export async function startExports() {
	// La lista vive en memoria: lo que haya en la carpeta es de antes de reiniciar.
	for (const name of await readdir(dirs.exports))
		if (/^[\da-f]{8}(-[\da-f]{4}){3}-[\da-f]{12}(\.pdf)?$/.test(name))
			await rm(join(dirs.exports, name), { recursive: true, force: true });
	setInterval(() => {
		deleteOldExports().catch((error) => console.error('No se pudieron borrar los PDF antiguos:', error));
	}, 10 * 60_000).unref();
}
