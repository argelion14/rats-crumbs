import { startSession, takeAttempt, TOO_MANY } from '#lib/server/auth.ts';
import { accessState, checkName, checkNewPassword, createAdmin, MIN_PASSWORD, UserError } from '#lib/server/users.ts';
import { fail, redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = () => {
	if (accessState() !== 'setup') redirect(303, '/entrar');
	return { min: MIN_PASSWORD };
};

export const actions: Actions = {
	default: async ({ request, cookies, getClientAddress }) => {
		if (accessState() !== 'setup') redirect(303, '/entrar');
		const form = await request.formData();
		const text = (field: string) => String(form.get(field) ?? '');
		const name = text('name');
		try {
			const clean = checkName(name);
			const password = checkNewPassword(text('password'), text('repeat'));
			const forgive = takeAttempt(getClientAddress(), '');
			if (!forgive) return fail(429, { name, message: TOO_MANY });
			const admin = await createAdmin(text('code'), clean, password);
			forgive();
			startSession(admin, cookies, request);
		} catch (cause) {
			if (cause instanceof UserError) return fail(400, { name, message: cause.message });
			throw cause;
		}
		redirect(303, '/');
	}
};
