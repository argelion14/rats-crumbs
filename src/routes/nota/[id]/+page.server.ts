import { isDay } from '#lib/dates.ts';
import type { Scope } from '#lib/server/access.ts';
import { getEntry, readForm, saveEntry } from '#lib/server/entries.ts';
import { allTags } from '#lib/server/tags.ts';
import { getTrashDays, trashEntry } from '#lib/server/trash.ts';
import { error, fail, redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';

function find(id: string, scope: Scope) {
	const entry = getEntry(Number(id), scope);
	if (!entry) error(404, 'Esta nota no existe o se ha borrado.');
	return entry;
}

export const load: PageServerLoad = ({ params, locals }) => ({
	entry: find(params.id, locals.scope),
	tags: locals.scope === 'all' ? allTags() : [],
	trashDays: locals.scope === 'all' ? getTrashDays() : 0
});

export const actions: Actions = {
	save: async ({ request, params, locals }) => {
		const { id } = find(params.id, locals.scope);
		const entry = readForm(await request.formData());
		if (!isDay(entry.day)) return fail(400, { message: 'Elige una fecha válida.' });
		if (!entry.body && !entry.media.length)
			return fail(400, { message: 'Escribe algo o añade una foto o un vídeo.' });
		await saveEntry({ id, ...entry });
		redirect(303, `/?mes=${entry.day.slice(0, 7)}#dia-${entry.day}`);
	},
	delete: ({ params, locals }) => {
		const { id, day } = find(params.id, locals.scope);
		trashEntry(id);
		redirect(303, `/?mes=${day.slice(0, 7)}`);
	}
};
