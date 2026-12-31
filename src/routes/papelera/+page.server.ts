import { trashedEntries } from '#lib/server/entries.ts';
import {
	countExpired,
	daysLeft,
	emptyTrash,
	eraseEntry,
	eraseExpired,
	getTrashDays,
	restoreEntry,
	setTrashDays,
	TRASH_DAYS
} from '#lib/server/trash.ts';
import { fail, redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = () => {
	const days = getTrashDays();
	return {
		days,
		options: TRASH_DAYS,
		notes: trashedEntries().map((entry) => ({ ...entry, left: daysLeft(entry.deletedAt, days) }))
	};
};

const idOf = async (request: Request) => Number((await request.formData()).get('id'));

export const actions: Actions = {
	restore: async ({ request }) => {
		const day = restoreEntry(await idOf(request));
		if (!day) return fail(400, { message: 'Esa nota ya no está en la papelera.' });
		redirect(303, `/?mes=${day.slice(0, 7)}#dia-${day}`);
	},
	erase: async ({ request }) => {
		if (!(await eraseEntry(await idOf(request)))) return fail(400, { message: 'Esa nota ya no está en la papelera.' });
	},
	empty: async () => {
		await emptyTrash();
	},
	days: async ({ request }) => {
		const form = await request.formData();
		const days = Number(form.get('dias') || NaN);
		if (!TRASH_DAYS.includes(days)) return fail(400, { message: 'Elige uno de los plazos.' });
		// Al acortar el plazo, algunas notas podrían desaparecer en ese momento: se pregunta antes.
		const expired = countExpired(days);
		if (expired && !form.has('seguro')) return fail(400, { days, expired });
		setTrashDays(days);
		await eraseExpired();
		return { saved: true };
	}
};
