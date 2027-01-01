import type { Media } from '#lib/types.ts';
import { execFile } from 'node:child_process';

import { link, readdir, rename, rm, stat } from 'node:fs/promises';
import { extname, join } from 'node:path';
import { promisify } from 'node:util';
import sharp from 'sharp';
import type { Scope } from './access.ts';
import { db, dirs } from './db.ts';
import { readPhotoInfo } from './exif.ts';

const exec = promisify(execFile);

const TYPES: Record<string, [kind: Media['kind'], mime: string]> = {
	'.jpg': ['image', 'image/jpeg'],
	'.jpeg': ['image', 'image/jpeg'],
	'.png': ['image', 'image/png'],
	'.webp': ['image', 'image/webp'],
	'.gif': ['image', 'image/gif'],
	'.avif': ['image', 'image/avif'],
	'.heic': ['image', 'image/heic'],
	'.heif': ['image', 'image/heif'],
	'.mp4': ['video', 'video/mp4'],
	'.m4v': ['video', 'video/mp4'],
	'.mov': ['video', 'video/quicktime'],
	'.webm': ['video', 'video/webm'],
	'.mkv': ['video', 'video/x-matroska'],
	'.avi': ['video', 'video/x-msvideo'],
	'.3gp': ['video', 'video/3gpp']
};

export const fileType = (name: string) => TYPES[extname(name).toLowerCase()];

type Row = { id: string; kind: Media['kind']; name: string; file: string; status: Media['status'] };

const paths = (id: string, kind: Media['kind']) => ({
	mini: join(dirs.derived, `${id}-mini.webp`),
	ver: join(dirs.derived, kind === 'image' ? `${id}.webp` : `${id}.mp4`)
});

/** La imagen de la que sale la foto de un PDF: de los vídeos, su miniatura. Ninguna lleva dentro la ubicación. */
export const photoSource = (id: string, kind: Media['kind']) => paths(id, kind)[kind === 'image' ? 'ver' : 'mini'];

/**
 * Un lector solo abre los archivos de notas compartidas, y no los originales: llevan dentro la ubicación.
 */
export function mediaFile(id: string, version: string, scope: Scope) {
	if (scope !== 'all' && version === 'original') return;
	const row = db()
		.prepare(
			`SELECT * FROM media WHERE id = ?
			 ${scope === 'all' ? '' : 'AND entry_id IN (SELECT id FROM notes WHERE private = 0)'}`
		)
		.get(id) as Row | undefined;
	if (!row) return;
	if (version === 'original')
		return { path: join(dirs.originals, row.file), mime: fileType(row.file)[1], download: row.name };
	if (row.status !== 'ready') return;
	if (version === 'mini') return { path: paths(id, row.kind).mini, mime: 'image/webp' };
	if (version === 'ver')
		return { path: paths(id, row.kind).ver, mime: row.kind === 'image' ? 'image/webp' : 'video/mp4' };
}

/** Registra un archivo que acaba de terminar de subir y lo pone en la cola. */
export async function addMedia(id: string, name: string) {
	const [kind] = fileType(name);
	const file = id + extname(name).toLowerCase();
	const source = join(dirs.uploads, id);
	const target = join(dirs.originals, file);
	// Con un enlace, si se pierde la última respuesta el navegador aún puede preguntar por la
	// subida y no repetirla. Algunos discos (exFAT) no admiten enlaces: ahí se mueve.
	await link(source, target).catch(() => rename(source, target));
	db()
		.prepare('INSERT INTO media (id, kind, name, file, created_at) VALUES (?, ?, ?, ?, ?)')
		.run(id, kind, name, file, Date.now());
	enqueue(id);
}

/** Quita el archivo de la base de datos y apunta lo que hay que borrar del disco. Va dentro de una transacción. */
export function dropMedia(id: string) {
	db().prepare('INSERT OR IGNORE INTO purges (id, kind, file) SELECT id, kind, file FROM media WHERE id = ?').run(id);
	db().prepare('DELETE FROM media WHERE id = ?').run(id);
}

/** Borra del disco lo apuntado. Lo que falle, o quede a medias si se apaga el servidor, se repite después. */
export async function purgeFiles() {
	const inUse = db().prepare('SELECT 1 FROM media WHERE id = ? OR file = ?');
	for (const row of db().prepare('SELECT * FROM purges').all() as Pick<Row, 'id' | 'kind' | 'file'>[]) {
		const { mini, ver } = paths(row.id, row.kind);
		const files = [join(dirs.originals, row.file), join(dirs.uploads, row.id), join(dirs.uploads, `${row.id}.json`), mini, ver];
		try {
			if (!inUse.get(row.id, row.file)) await Promise.all(files.map((file) => rm(file, { force: true })));
			db().prepare('DELETE FROM purges WHERE id = ?').run(row.id);
		} catch (error) {
			console.error(`No se pudo borrar ${row.file}, se repetirá más tarde:`, (error as NodeJS.ErrnoException).code);
		}
	}
}

export async function removeMedia(id: string) {
	db().transaction(() => dropMedia(id))();
	await purgeFiles();
}

let queue = Promise.resolve();

/** De uno en uno: convertir vídeo ya ocupa todo el procesador de un servidor pequeño. */
function enqueue(id: string) {
	queue = queue.then(async () => {
		const row = db().prepare('SELECT * FROM media WHERE id = ?').get(id) as Row | undefined;
		if (!row) return;
		try {
			const info = await (row.kind === 'image' ? processImage(row) : processVideo(row));
			const { changes } = db()
				.prepare(`UPDATE media SET status = 'ready', width = ?, height = ?, duration = ? WHERE id = ?`)
				.run(info.width, info.height, info.duration, id);
			// Se borró mientras se convertía: fuera también lo recién creado.
			if (!changes) await Promise.all(Object.values(paths(id, row.kind)).map((f) => rm(f, { force: true })));
		} catch (error) {
			console.error(`No se pudo preparar ${row.file}:`, error);
			db().prepare(`UPDATE media SET status = 'error' WHERE id = ?`).run(id);
		}
	});
}

/** Lee del original dónde y cuándo se hizo la foto: las versiones ligeras ya no llevan esos datos. */
async function savePhotoInfo({ id, file }: Pick<Row, 'id' | 'file'>) {
	const { lat, lon, takenAt } = await readPhotoInfo(join(dirs.originals, file));
	db().prepare('UPDATE media SET taken_at = ?, info_read = 1 WHERE id = ?').run(takenAt, id);
	db().prepare('UPDATE media SET lat = ?, lon = ? WHERE id = ? AND place_edited = 0').run(lat, lon, id);
}

/** Fotos subidas antes de que existiera el mapa. Si se interrumpe, sigue al volver a arrancar. */
export async function readMissingInfo() {
	const rows = db().prepare(`SELECT id, file FROM media WHERE kind = 'image' AND info_read = 0`).all();
	for (const row of rows as Pick<Row, 'id' | 'file'>[])
		await savePhotoInfo(row).catch((error) => console.error(`No se pudo leer ${row.file}:`, error));
}

async function processImage(row: Row) {
	const original = join(dirs.originals, row.file);
	await savePhotoInfo(row);
	const { mini, ver } = paths(row.id, row.kind);
	const convert = async (input: string) => {
		const full = await sharp(input, { animated: true })
			.autoOrient()
			.resize({ width: 2048, height: 2048, fit: 'inside', withoutEnlargement: true })
			.webp({ quality: 82 })
			.toFile(ver);
		await sharp(input)
			.autoOrient()
			.resize({ width: 720, height: 720, fit: 'inside', withoutEnlargement: true })
			.webp({ quality: 74 })
			.toFile(mini);
		return { width: full.width, height: full.pageHeight ?? full.height, duration: null };
	};
	if (!/\.hei[cf]$/.test(row.file)) return convert(original);

	// sharp no lee el HEIC de los iPhone; heif-convert lo pasa antes a JPEG.
	const jpeg = join(dirs.derived, `${row.id}.tmp.jpg`);
	try {
		await exec('heif-convert', ['-q', '95', original, jpeg]);
		return await convert(jpeg);
	} finally {
		await rm(jpeg, { force: true });
	}
}

async function processVideo(row: Row) {
	const original = join(dirs.originals, row.file);
	const { mini, ver } = paths(row.id, row.kind);
	const partial = join(dirs.derived, `${row.id}.tmp.mp4`);
	const frame = join(dirs.derived, `${row.id}.tmp.png`);
	// El lado corto queda en 720 píxeles como mucho, tanto en vertical como en horizontal.
	const scale = `scale=w='if(gt(iw,ih),-2,trunc(min(720,iw)/2)*2)':h='if(gt(iw,ih),trunc(min(720,ih)/2)*2,-2)'`;
	try {
		await exec('nice', [
			'-n', '10', 'ffmpeg', '-v', 'error', '-y', '-i', original,
			'-map', '0:v:0', '-map', '0:a:0?', '-map_metadata', '-1',
			'-vf', scale, '-fpsmax', '30',
			'-c:v', 'libx264', '-preset', 'veryfast', '-crf', '25', '-pix_fmt', 'yuv420p',
			'-c:a', 'aac', '-b:a', '128k', '-ac', '2', '-movflags', '+faststart', partial
		], { maxBuffer: 16 * 1024 * 1024 });
		const { stdout } = await exec('ffprobe', [
			'-v', 'error', '-select_streams', 'v:0',
			'-show_entries', 'stream=width,height:format=duration', '-of', 'json', partial
		]);
		const probe = JSON.parse(stdout);
		const duration = Number(probe.format.duration) || 0;
		await exec('ffmpeg', [
			'-v', 'error', '-y', '-ss', String(Math.min(1, duration / 2)), '-i', partial,
			'-frames:v', '1', frame
		]);
		await sharp(frame).webp({ quality: 74 }).toFile(mini);
		await rename(partial, ver);
		return { width: probe.streams[0].width, height: probe.streams[0].height, duration };
	} finally {
		await Promise.all([partial, frame].map((file) => rm(file, { force: true })));
	}
}

const STALE = 48 * 3_600_000;

/** Borra subidas a medias y archivos que nunca se guardaron en una nota. */
export async function cleanUp(now = Date.now()) {
	for (const file of await readdir(dirs.uploads)) {
		const path = join(dirs.uploads, file);
		const info = await stat(path).catch(() => null);
		if (info && now - info.mtimeMs > STALE) await rm(path, { force: true });
	}
	// Los que esperan en un borrador se quedan.
	const orphans = db()
		.prepare(
			`SELECT id FROM media WHERE entry_id IS NULL AND created_at < ?
			 AND id NOT IN (SELECT value FROM drafts, json_each(drafts.content, '$.media'))`
		)
		.all(now - STALE) as { id: string }[];
	for (const { id } of orphans) await removeMedia(id);
}

export function startMediaWork() {
	const pending = db().prepare(`SELECT id FROM media WHERE status = 'pending' ORDER BY created_at`).all();
	for (const { id } of pending as { id: string }[]) enqueue(id);
	queue = queue.then(readMissingInfo).catch((error) => console.error('No se pudieron leer las fotos:', error));
	const clean = () => cleanUp().catch((error) => console.error('No se pudo limpiar:', error));
	clean();
	setInterval(clean, 6 * 3_600_000).unref();
}

