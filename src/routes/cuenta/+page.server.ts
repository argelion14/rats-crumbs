import { startSession, takeAttempt, TOO_MANY } from '#lib/server/auth.ts';
import { authenticate, checkNewPassword, MIN_PASSWORD, setPassword, UserError } from '#lib/server/users.ts';
import { fail } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = () => ({ min: MIN_PASSWORD });

export const actions: Actions = {
	default: async ({ request, cookies, locals, getClientAddress }) => {
		const form = await request.formData();
		const text = (field: string) => String(form.get(field) ?? '');
		const user = locals.user!;
		try {
			const password = checkNewPassword(text('password'), text('repeat'));
			const forgive = takeAttempt(getClientAddress(), user.name);
			if (!forgive) return fail(429, { message: TOO_MANY });
			if (!(await authenticate(user.name, text('current')))) return fail(400, { message: 'La contraseña actual no es esa.' });
			forgive();
			await setPassword(user.id, password);
		} catch (cause) {
			if (cause instanceof UserError) return fail(400, { message: cause.message });
			throw cause;
		}
		// Se han cerrado todas las sesiones, también esta: aquí se abre una nueva.
		startSession(user, cookies, request);
		return { saved: true };
	}
};
