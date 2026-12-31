import { attachment } from '#lib/server/download.ts';
import { mediaFile } from '#lib/server/media.ts';
import { parseRange } from '#lib/server/range.ts';
import { error } from '@sveltejs/kit';
import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { Readable } from 'node:stream';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async ({ params, request, locals }) => {
	const file = mediaFile(params.id, params.version, locals.scope);
	const info = file && (await stat(file.path).catch(() => null));
	if (!file || !info) error(404, 'Este archivo no existe o aún se está preparando.');

	const headers = new Headers({
		'Content-Type': file.mime,
		'Accept-Ranges': 'bytes',
		// El navegador guarda el archivo, pero pregunta cada vez si aún se puede ver.
		'Cache-Control': 'private, no-cache',
		ETag: `"${params.id}-${params.version}"`
	});
	if (request.headers.get('if-none-match') === headers.get('etag')) return new Response(null, { status: 304, headers });
	if (file.download)
		headers.set('Content-Disposition', attachment(file.download));

	// Los navegadores piden los vídeos a trozos para poder avanzar y retroceder.
	const range = parseRange(request.headers.get('range'), info.size);
	if (range === 'invalid')
		return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${info.size}` } });
	if (range) headers.set('Content-Range', `bytes ${range.start}-${range.end}/${info.size}`);
	headers.set('Content-Length', String(range ? range.end - range.start + 1 : info.size));

	const stream = createReadStream(file.path, range ?? {});
	return new Response(Readable.toWeb(stream) as ReadableStream, { status: range ? 206 : 200, headers });
};
