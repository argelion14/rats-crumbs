import { deleteSummary, generateSummary, getSummary, placesOf } from '#lib/server/summaries.ts';
import { error, fail, redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = ({ params }) => {
	const summary = getSummary(params.periodo);
	if (!summary) error(404, 'Este resumen no existe o se ha borrado.');
	const { period, note, stats, entries, media } = summary;
	const generated = new Intl.DateTimeFormat('es-ES', { dateStyle: 'long', timeStyle: 'short' }).format(
		summary.generatedAt
	);
	return { period, note, stats, entries, media, generated, places: placesOf(period) };
};

export const actions: Actions = {
	generate: ({ params }) => {
		if (!generateSummary(params.periodo)) return fail(400, { message: 'Ya no quedan notas de estas fechas.' });
	},
	delete: ({ params }) => {
		deleteSummary(params.periodo);
		redirect(303, '/resumenes');
	}
};
