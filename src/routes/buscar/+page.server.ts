import { parseMood } from '#lib/moods.ts';
import { searchEntries } from '#lib/server/entries.ts';
import { allTags, sharedTags } from '#lib/server/tags.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = ({ url, locals }) => {
	const query = (url.searchParams.get('q') ?? '').trim();
	const mood = parseMood(url.searchParams.get('animo'));
	const tags = locals.scope === 'all' ? allTags() : sharedTags();
	const tag = tags.find(({ id }) => id === Number(url.searchParams.get('etiqueta'))) ?? null;
	const active = !!(query || mood || tag);
	const entries = active ? searchEntries({ query, mood, tag: tag?.id }, locals.scope) : [];
	return { query, mood, tag, tags, active, entries };
};
