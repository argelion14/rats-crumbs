import { isPeriod, periodName } from '#lib/periods.ts';
import { generateSummary, listSummaries, periodsWithEntries } from '#lib/server/summaries.ts';
import { fail, redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = () => ({ summaries: listSummaries(), ...periodsWithEntries() });

export const actions: Actions = {
	default: async ({ request }) => {
		const period = String((await request.formData()).get('periodo') ?? '');
		if (!isPeriod(period)) return fail(400, { message: 'Elige un mes o un año.' });
		if (!generateSummary(period)) return fail(400, { message: `No hay notas en ${periodName(period)}.` });
		redirect(303, `/resumenes/${period}`);
	}
};
