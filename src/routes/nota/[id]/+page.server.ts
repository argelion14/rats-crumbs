import { isDay } from '#lib/dates.ts';
import { deleteEntry, getEntry, readForm, saveEntry } from '#lib/server/entries.ts';
import { allTags } from '#lib/server/tags.ts';
import { error, fail, redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';

function find(id: string) {
	const entry = getEntry(Number(id));
	if (!entry) error(404, 'Esta nota no existe o se ha borrado.');
	return entry;
}

export const load: PageServerLoad = ({ params }) => ({ entry: find(params.id), tags: allTags() });

export const actions: Actions = {
	save: async ({ request, params }) => {
		const { id } = find(params.id);
		const entry = readForm(await request.formData());
		if (!isDay(entry.day)) return fail(400, { message: 'Elige una fecha válida.' });
		if (!entry.body && !entry.media.length)
			return fail(400, { message: 'Escribe algo o añade una foto o un vídeo.' });
		await saveEntry({ id, ...entry });
		redirect(303, `/?mes=${entry.day.slice(0, 7)}#dia-${entry.day}`);
	},
	delete: async ({ params }) => {
		const { id, day } = find(params.id);
		await deleteEntry(id);
		redirect(303, `/?mes=${day.slice(0, 7)}`);
	}
};
