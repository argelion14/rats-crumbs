import { discardDraft, getDraft, readContent, writeDraft } from '#lib/server/drafts.ts';
import { getEntry } from '#lib/server/entries.ts';
import { error, json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';

function noteOf(param: string) {
	const note = Number(param);
	if (param !== '0' && !getEntry(note, 'all')) error(404, 'Esta nota no existe o está en la papelera.');
	return note;
}

const versions = (known: unknown) => (Array.isArray(known) ? known.map(String) : ['']);

/** El otro borrador, para poder elegir entre los dos. */
const conflict = (note: number) => json({ draft: getDraft(note) }, { status: 409 });

const read = (request: Request) => request.json().catch(() => error(400, 'Petición no válida.'));

export const PUT: RequestHandler = async ({ params, request }) => {
	const note = noteOf(params.nota);
	const { content, base, known, token: wanted, force } = await read(request);
	const token = writeDraft(
		note,
		readContent(content),
		typeof base === 'number' ? base : null,
		versions(known),
		typeof wanted === 'string' && wanted ? wanted : undefined,
		force === true
	);
	return token ? json({ token }) : conflict(note);
};

export const DELETE: RequestHandler = async ({ params, request }) => {
	const note = noteOf(params.nota);
	const { known, force } = await read(request);
	return (await discardDraft(note, force === true ? undefined : versions(known))) ? json({ token: '' }) : conflict(note);
};
