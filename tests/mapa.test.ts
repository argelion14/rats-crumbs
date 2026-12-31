import { copyFileSync, existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { afterAll, expect, test, vi } from 'vitest';

const dir = mkdtempSync(join(tmpdir(), 'migas-'));
process.env.DATA_DIR = dir;
const { parseCoords, writeCoords } = await import('../src/lib/geo.ts');
const { readPhotoInfo } = await import('../src/lib/server/exif.ts');
const { db, dirs } = await import('../src/lib/server/db.ts');
const media = await import('../src/lib/server/media.ts');
const places = await import('../src/lib/server/places.ts');
db();

afterAll(() => {
	db().close();
	rmSync(dir, { recursive: true });
});

type Format = 'jpeg' | 'webp' | 'png';
/** Foto pequeña con la ubicación de Vigo: 42.2406 N, 8.7207 O. */
const photo = (path: string, gps = true, format: Format = 'jpeg') =>
	sharp({ create: { width: 40, height: 30, channels: 3, background: '#dda04e' } })
		.withExif({
			IFD0: { Model: 'Prueba' },
			IFD2: { DateTimeOriginal: '2026:12:06 18:20:33' },
			...(gps && {
				IFD3: {
					GPSLatitudeRef: 'N',
					GPSLatitude: '42/1 14/1 2616/100',
					GPSLongitudeRef: 'W',
					GPSLongitude: '8/1 43/1 1452/100'
				}
			})
		})
		.toFormat(format)
		.toFile(path);

test('lee y escribe coordenadas', () => {
	expect(parseCoords('40.4168, -3.7038')).toEqual({ lat: 40.4168, lon: -3.7038 });
	expect(parseCoords(' 40.4168 -3.7038 ')).toEqual({ lat: 40.4168, lon: -3.7038 });
	for (const bad of ['', 'Madrid', '91, 0', '0, 181', '0, 0', '40.4', '1,2,3']) expect(parseCoords(bad)).toBeNull();
	expect(writeCoords({ lat: 40.41681234, lon: -3.7 })).toBe('40.41681, -3.70000');
});

test.each(['jpeg', 'webp', 'png'] as const)('lee ubicación y fecha de un %s', async (format) => {
	const path = join(dir, `foto.${format}`);
	await photo(path, true, format);
	const info = await readPhotoInfo(path);
	expect(info.takenAt).toBe('2026-12-06T18:20');
	expect(info.lat).toBeCloseTo(42.2406, 4);
	expect(info.lon).toBeCloseTo(-8.7207, 4);
});

test('lee ubicación y fecha de un HEIC', async () => {
	const info = await readPhotoInfo(fileURLToPath(new URL('fotos/vigo.heic', import.meta.url)));
	expect(info.takenAt).toBe('2026-12-06T18:20');
	expect(info.lat).toBeCloseTo(42.2406, 4);
	expect(info.lon).toBeCloseTo(-8.7207, 4);
});

test('una foto sin metadatos o dañada no da error', async () => {
	const empty = { lat: null, lon: null, takenAt: null };
	const plain = join(dir, 'plana.jpg');
	await sharp({ create: { width: 4, height: 4, channels: 3, background: 'red' } }).jpeg().toFile(plain);
	expect(await readPhotoInfo(plain)).toEqual(empty);
	writeFileSync(plain, 'esto no es una foto');
	expect(await readPhotoInfo(plain)).toEqual(empty);
});

const status = (id: string) =>
	(db().prepare('SELECT status FROM media WHERE id = ?').get(id) as { status: string }).status;

test('al subir una foto guarda su ubicación, y lo puesto a mano manda', async () => {
	db().prepare(`INSERT INTO entries (id, day, body, created_at, updated_at) VALUES (1, '2026-12-07', '', 0, 0)`).run();
	const upload = join(dirs.uploads, 'nueva');
	await photo(upload);
	await media.addMedia('nueva', 'IMG_1.JPG');
	await vi.waitFor(() => expect(status('nueva')).toBe('ready'), 5000);
	expect(places.placedPhotos()).toEqual([]);
	db().prepare(`UPDATE media SET entry_id = 1 WHERE id = 'nueva'`).run();
	expect(places.placedPhotos()).toMatchObject([
		{ id: 'nueva', entryId: 1, day: '2026-12-07', takenAt: '2026-12-06T18:20', lat: expect.closeTo(42.2406, 4) }
	]);
	// La versión que ve el navegador no lleva la ubicación.
	expect(await readPhotoInfo(join(dirs.derived, 'nueva.webp'))).toMatchObject({ lat: null });
	expect(existsSync(join(dirs.originals, 'nueva.jpg'))).toBe(true);

	places.setPlace('nueva', null);
	db().prepare('UPDATE media SET info_read = 0').run();
	await media.readMissingInfo();
	expect(places.unplacedPhotos()).toMatchObject([{ id: 'nueva' }]);
	places.setPlace('nueva', { lat: 1, lon: 2 });
	expect(places.getPhoto('nueva')).toMatchObject({ lat: 1, lon: 2 });
});

test('completa las fotos que ya estaban, y un original perdido no para el resto', async () => {
	const add = db().prepare(
		`INSERT INTO media (id, entry_id, kind, name, file, status, created_at) VALUES (?, 1, 'image', 'a.jpg', ?, 'ready', 0)`
	);
	add.run('perdida', 'perdida.jpg');
	add.run('antigua', 'antigua.heic');
	copyFileSync(new URL('fotos/vigo.heic', import.meta.url), join(dirs.originals, 'antigua.heic'));
	const log = vi.spyOn(console, 'error').mockImplementation(() => {});
	await media.readMissingInfo();
	expect(log).toHaveBeenCalledTimes(1);
	expect(places.getPhoto('antigua')).toMatchObject({ lat: expect.closeTo(42.2406, 4) });
	expect(places.getPhoto('perdida')).toMatchObject({ lat: null });
});
