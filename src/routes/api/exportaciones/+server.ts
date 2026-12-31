import { listExports } from '#lib/server/exports.ts';
import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = () => json(listExports(), { headers: { 'Cache-Control': 'no-store' } });
