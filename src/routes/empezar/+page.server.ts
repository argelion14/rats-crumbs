import { createPassword, hasPassword, MIN_PASSWORD, startSession } from '#lib/server/auth.ts';
import { fail, redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = () => {
	if (hasPassword()) redirect(303, '/entrar');
	return { min: MIN_PASSWORD };
};

export const actions: Actions = {
	default: async ({ request, cookies }) => {
		const form = await request.formData();
		const password = String(form.get('password') ?? '');
		if (password.length < MIN_PASSWORD)
			return fail(400, { message: `Usa al menos ${MIN_PASSWORD} caracteres.` });
		if (password !== form.get('repeat')) return fail(400, { message: 'Las contraseñas no coinciden.' });
		if (!(await createPassword(password))) redirect(303, '/entrar');
		startSession(cookies, request);
		redirect(303, '/');
	}
};
