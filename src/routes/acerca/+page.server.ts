import { build, checkNow, checksActive, repo, versionInfo } from '#lib/server/updates.ts';
import { fail } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';

// Se escribe en el servidor, con su zona horaria, para que coincida con lo que pinta el navegador.
const dateTime = new Intl.DateTimeFormat('es-ES', { dateStyle: 'long', timeStyle: 'short' });
const written = (iso: string | null) =>
	iso && !Number.isNaN(Date.parse(iso)) ? { iso, text: dateTime.format(new Date(iso)) } : null;

export const load: PageServerLoad = () => {
	const info = versionInfo();
	return { info, commit: build.commit, repo, checksActive: checksActive(), built: written(build.date), checked: written(info.checkedAt) };
};

export const actions: Actions = {
	default: async () => {
		const message = await checkNow();
		return message ? fail(429, { message }) : { message: null };
	}
};
