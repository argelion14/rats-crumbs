import { startSession, takeAttempt, TOO_MANY } from '#lib/server/auth.ts';
import { accessState, adoptPassword, authenticate, checkName, UserError } from '#lib/server/users.ts';
import { fail, redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = ({ locals }) => {
	const state = accessState();
	if (state === 'setup') redirect(303, '/empezar');
	if (locals.user) redirect(303, '/');
	return { adopt: state === 'adopt' };
};

export const actions: Actions = {
	default: async ({ request, cookies, getClientAddress }) => {
		const form = await request.formData();
		const name = String(form.get('name') ?? '');
		const password = String(form.get('password') ?? '');
		const adopting = accessState() === 'adopt';
		// Al elegir nombre solo cuenta la dirección: si no, cada nombre nuevo daría más intentos.
		const forgive = takeAttempt(getClientAddress(), adopting ? '' : name);
		if (!forgive) return fail(429, { name, message: TOO_MANY });
		try {
			const user = adopting ? await adoptPassword(checkName(name), password) : await authenticate(name, password);
			if (!user)
				return fail(400, { name, message: adopting ? 'Esa no es la contraseña.' : 'El usuario o la contraseña no son correctos.' });
			forgive();
			startSession(user, cookies, request);
		} catch (cause) {
			if (cause instanceof UserError) return fail(400, { name, message: cause.message });
			throw cause;
		}
		redirect(303, '/');
	}
};
