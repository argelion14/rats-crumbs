import { attachment } from '#lib/server/download.ts';
import { exportFile } from '#lib/server/exports.ts';
import { error } from '@sveltejs/kit';
import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { Readable } from 'node:stream';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async ({ params }) => {
	const file = exportFile(params.id);
	const info = file && (await stat(file.path).catch(() => null));
	if (!file || !info) error(404, 'Este PDF ya se ha borrado. Vuelve a crearlo.');
	return new Response(Readable.toWeb(createReadStream(file.path)) as ReadableStream, {
		headers: {
			'Content-Type': 'application/pdf',
			'Content-Length': String(info.size),
			'Content-Disposition': attachment(file.name),
			'Cache-Control': 'private, no-store'
		}
	});
};
