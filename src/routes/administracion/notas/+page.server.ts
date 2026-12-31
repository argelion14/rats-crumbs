import { noteRows, setPrivate } from '#lib/server/entries.ts';
import { periodsWithEntries } from '#lib/server/summaries.ts';
import { allTags } from '#lib/server/tags.ts';
import { fail } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = ({ url }) => {
	const { years } = periodsWithEntries();
	const asked = url.searchParams.get('ano') ?? '';
	const year = years.includes(asked) ? asked : (years[0] ?? '');
	const tags = allTags();
	const tag = tags.find(({ id }) => id === Number(url.searchParams.get('etiqueta')))?.id ?? null;
	return { years, year, tags, tag, notes: noteRows(year, tag) };
};

export const actions: Actions = {
	default: async ({ request }) => {
		const form = await request.formData();
		const ids = form.getAll('nota').map(Number);
		const to = form.get('ver');
		if (!ids.length) return fail(400, { message: 'Marca antes alguna nota.' });
		if (to !== 'lectores' && to !== 'solo-yo') return fail(400, { message: 'Elige qué hacer con las notas marcadas.' });
		return { changed: setPrivate(ids, to === 'solo-yo'), hidden: to === 'solo-yo' };
	}
};
