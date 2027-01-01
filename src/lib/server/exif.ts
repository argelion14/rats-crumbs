import { isDay } from '#lib/dates.ts';
import { isCoords } from '#lib/geo.ts';
import ExifReader from 'exifreader';
import { readFile } from 'node:fs/promises';

export type PhotoInfo = { lat: number | null; lon: number | null; takenAt: string | null };

/** Ubicación y fecha que guardó la cámara. Una foto sin metadatos, o con ellos dañados, da null. */
export async function readPhotoInfo(path: string): Promise<PhotoInfo> {
	const info: PhotoInfo = { lat: null, lon: null, takenAt: null };
	const file = await readFile(path);
	try {
		const { gps, exif } = ExifReader.load(file, { expanded: true });
		const [lat, lon] = [Number(gps?.Latitude ?? NaN), Number(gps?.Longitude ?? NaN)];
		if (isCoords(lat, lon)) Object.assign(info, { lat, lon });
		const taken = String(exif?.DateTimeOriginal?.description ?? '').match(
			/^(\d{4})[:-](\d\d)[:-](\d\d)[ T](\d\d:\d\d)/
		);
		if (taken) {
			const day = taken.slice(1, 4).join('-');
			if (isDay(day)) info.takenAt = `${day}T${taken[4]}`;
		}
	} catch {
		// La librería lanza un error si el archivo no lleva metadatos.
	}
	return info;
}
