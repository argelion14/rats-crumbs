import { db } from '#lib/server/db.ts';
import { removeMedia } from '#lib/server/media.ts';
import { error } from '@sveltejs/kit';
import type { RequestHandler } from './$types';

/** Descarta un archivo subido que todavía no está en ninguna nota. */
export const DELETE: RequestHandler = async ({ params }) => {
	const row = db().prepare('SELECT entry_id FROM media WHERE id = ?').get(params.id) as
		| { entry_id: number | null }
		| undefined;
	if (row?.entry_id) error(409, 'Este archivo ya está en una nota.');
	await removeMedia(params.id);
	return new Response(null, { status: 204 });
};
