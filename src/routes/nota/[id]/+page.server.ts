import { isDay } from '#lib/dates.ts';
import type { Scope } from '#lib/server/access.ts';
import { getDraft } from '#lib/server/drafts.ts';
import { getEntry, readForm, saveEntry, StaleError } from '#lib/server/entries.ts';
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
	draft: locals.scope === 'all' ? getDraft(Number(params.id)) : null,
	trashDays: locals.scope === 'all' ? getTrashDays() : 0
});

export const actions: Actions = {
	save: async ({ request, params, locals }) => {
		const id = Number(params.id);
		// Con un 404 se perdería de vista lo que se acaba de escribir.
		if (!getEntry(id, locals.scope))
			return fail(410, { message: 'Esta nota ya no está en el diario. Si está en la papelera, restáurala y vuelve a guardar.' });
		const form = await request.formData();
		const entry = readForm(form);
		// Al sobrescribir se indica la versión que se ha visto, por si hubiera cambiado otra vez.
		const base = Number(form.get('overwrite') ?? form.get('base'));
		if (!isDay(entry.day)) return fail(400, { message: 'Elige una fecha válida.' });
		if (!entry.body && !entry.media.length)
			return fail(400, { message: 'Escribe algo o añade una foto o un vídeo.' });
		try {
			await saveEntry({ id, ...entry, base: base || null });
		} catch (cause) {
			if (!(cause instanceof StaleError)) throw cause;
			return fail(409, { current: getEntry(id, locals.scope) });
		}
		redirect(303, `/?mes=${entry.day.slice(0, 7)}#dia-${entry.day}`);
	},
	delete: ({ params, locals }) => {
		const { id, day } = find(params.id, locals.scope);
		trashEntry(id);
		redirect(303, `/?mes=${day.slice(0, 7)}`);
	}
};
