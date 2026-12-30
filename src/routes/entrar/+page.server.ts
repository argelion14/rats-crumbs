import { allowAttempt, checkPassword, clearAttempts, hasPassword, startSession } from '#lib/server/auth.ts';
import { fail, redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = ({ locals }) => {
	if (!hasPassword()) redirect(303, '/empezar');
	if (locals.loggedIn) redirect(303, '/');
};

export const actions: Actions = {
	default: async ({ request, cookies, getClientAddress }) => {
		const ip = getClientAddress();
		if (!allowAttempt(ip))
			return fail(429, { message: 'Demasiados intentos. Espera 15 minutos y vuelve a probar.' });
		const form = await request.formData();
		if (!(await checkPassword(String(form.get('password') ?? ''))))
			return fail(400, { message: 'Esa no es la contraseña.' });
		clearAttempts(ip);
		startSession(cookies, request);
		redirect(303, '/');
	}
};
