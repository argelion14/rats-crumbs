import { db } from '#lib/server/db.ts';
import { build } from '#lib/server/updates.ts';
import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = () => {
	let ok = true;
	try {
		db().prepare('SELECT 1 FROM settings').get();
	} catch {
		ok = false;
	}
	return json(
		{ status: ok ? 'ok' : 'error', version: build.version },
		{ status: ok ? 200 : 503, headers: { 'cache-control': 'no-store' } }
	);
};
