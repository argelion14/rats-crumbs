import { ExportError, readRequest } from '#lib/server/export-data.ts';
import { createExport, deleteExport, listExports } from '#lib/server/exports.ts';
import { listSummaries, periodsWithEntries } from '#lib/server/summaries.ts';
import { allTags } from '#lib/server/tags.ts';
import { fail } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = ({ url }) => {
	const summaries = listSummaries();
	const asked = url.searchParams.get('resumen') ?? '';
	return {
		...periodsWithEntries(),
		summaries,
		asked: summaries.includes(asked) ? asked : null,
		tags: allTags(),
		jobs: listExports()
	};
};

export const actions: Actions = {
	create: async ({ request }) => {
		try {
			createExport(readRequest(await request.formData()));
		} catch (cause) {
			if (cause instanceof ExportError) return fail(400, { message: cause.message });
			throw cause;
		}
	},
	delete: async ({ request }) => {
		await deleteExport(String((await request.formData()).get('id')));
	}
};
