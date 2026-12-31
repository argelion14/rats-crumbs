import { isTheme, THEME_COOKIE } from '#lib/themes.ts';
import { error } from '@sveltejs/kit';
import type { RequestHandler } from './$types';

/** Guarda el tema de este navegador. La cookie sale de aquí porque Safari borra a los 7 días las creadas con JavaScript. */
export const POST: RequestHandler = async ({ request, cookies }) => {
	const theme = (await request.formData()).get('tema');
	if (!isTheme(theme)) error(400, 'Ese tema no existe.');
	cookies.set(THEME_COOKIE, theme, {
		path: '/',
		httpOnly: true,
		sameSite: 'lax',
		// Igual que la sesión: en la red de casa se entra por http.
		secure: request.headers.get('origin')?.startsWith('https://') ?? false,
		maxAge: 365 * 86_400
	});
	return new Response(null, { status: 204 });
};
