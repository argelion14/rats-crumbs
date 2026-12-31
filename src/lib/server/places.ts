import type { Coords, Place } from '#lib/geo.ts';
import { db } from './db.ts';

const PHOTO = `SELECT m.id, m.entry_id AS entryId, m.name, m.lat, m.lon, m.taken_at AS takenAt, e.day
	FROM media m JOIN entries e ON e.id = m.entry_id
	WHERE m.kind = 'image' AND m.status = 'ready'`;

export type Photo = Omit<Place, 'lat' | 'lon'> & { name: string; lat: number | null; lon: number | null };

export const placedPhotos = () =>
	db().prepare(`${PHOTO} AND m.lat IS NOT NULL ORDER BY e.day DESC, m.position`).all() as (Photo & Coords)[];

export const unplacedPhotos = () =>
	db().prepare(`${PHOTO} AND m.lat IS NULL ORDER BY e.day DESC, m.position`).all() as Photo[];

export const getPhoto = (id: string) => db().prepare(`${PHOTO} AND m.id = ?`).get(id) as Photo | undefined;

/** Pone, corrige o quita la ubicación a mano. Desde ese momento ya no se usa la de la cámara. */
export const setPlace = (id: string, coords: Coords | null) =>
	db()
		.prepare('UPDATE media SET lat = ?, lon = ?, place_edited = 1 WHERE id = ?')
		.run(coords?.lat ?? null, coords?.lon ?? null, id);
