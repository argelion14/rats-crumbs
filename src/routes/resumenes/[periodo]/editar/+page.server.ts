import { getSummary, saveSummary } from '#lib/server/summaries.ts';
import { error, redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';

function find(period: string) {
	const summary = getSummary(period);
	if (!summary) error(404, 'Este resumen no existe o se ha borrado.');
	return summary;
}

export const load: PageServerLoad = ({ params }) => {
	const { period, note, all, entries, media } = find(params.periodo);
	return {
		period,
		note,
		all,
		picked: { entries: entries.map((entry) => entry.id), media: media.map((item) => item.id) }
	};
};

export const actions: Actions = {
	default: async ({ request, params }) => {
		const { period } = find(params.periodo);
		const form = await request.formData();
		const note = String(form.get('note') ?? '').replace(/\r\n/g, '\n').trim();
		saveSummary(period, note, {
			entries: form.getAll('entry').map(Number),
			media: form.getAll('media').map(String)
		});
		redirect(303, `/resumenes/${period}`);
	}
};
