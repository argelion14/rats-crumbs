import { isDay, isMonth, today } from '#lib/dates.ts';
import { getDraft } from '#lib/server/drafts.ts';
import { entriesOfPeriod, neighbours, readForm, saveEntry } from '#lib/server/entries.ts';
import { allTags } from '#lib/server/tags.ts';
import { fail, redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = ({ url, locals }) => {
	const asked = url.searchParams.get('mes') ?? '';
	const month = isMonth(asked) ? asked : today().slice(0, 7);
	return {
		tags: locals.scope === 'all' ? allTags() : [],
		draft: locals.scope === 'all' ? getDraft(0) : null,
		month,
		today: today(),
		entries: entriesOfPeriod(month, locals.scope),
		...neighbours(month, locals.scope)
	};
};

export const actions: Actions = {
	default: async ({ request }) => {
		const entry = readForm(await request.formData());
		if (!isDay(entry.day)) return fail(400, { message: 'Elige una fecha válida.' });
		if (!entry.body && !entry.media.length)
			return fail(400, { message: 'Escribe algo o añade una foto o un vídeo.' });
		await saveEntry(entry);
		redirect(303, `/?mes=${entry.day.slice(0, 7)}#dia-${entry.day}`);
	}
};
