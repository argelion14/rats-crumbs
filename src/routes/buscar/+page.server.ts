import { searchEntries } from '#lib/server/entries.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = ({ url }) => {
	const query = (url.searchParams.get('q') ?? '').trim();
	return { query, entries: query ? searchEntries(query) : [] };
};
