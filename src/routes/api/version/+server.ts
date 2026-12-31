import { versionInfo } from '#lib/server/updates.ts';
import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = () =>
	json(versionInfo(), { headers: { 'cache-control': 'no-store' } });
