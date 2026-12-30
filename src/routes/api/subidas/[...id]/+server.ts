import { dirs } from '#lib/server/db.ts';
import { addMedia, fileType } from '#lib/server/media.ts';
import { FileStore } from '@tus/file-store';
import { Server } from '@tus/server';
import type { RequestHandler } from './$types';

let server: Server | undefined;

/** Subidas por partes con el protocolo tus: si se corta la conexión, siguen donde iban. */
const tus = () =>
	(server ??= new Server({
		path: '/api/subidas',
		datastore: new FileStore({ directory: dirs.uploads }),
		relativeLocation: true,
		onUploadCreate: async (_request, upload) => {
			if (!fileType(upload.metadata?.filename ?? ''))
				throw { status_code: 415, body: 'Solo se admiten fotos y vídeos.' };
		},
		onUploadFinish: async (_request, upload) => {
			await addMedia(upload.id, upload.metadata!.filename!);
		}
	}));

export const fallback: RequestHandler = ({ request }) => tus().handleWeb(request);
