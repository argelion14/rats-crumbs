import { hasPassword, isLoggedIn } from '#lib/server/auth.ts';
import { startExports } from '#lib/server/exports.ts';
import { startMediaWork } from '#lib/server/media.ts';
import { isForeignRequest } from '#lib/server/origin.ts';
import { startReminders } from '#lib/server/reminder.ts';
import { startUpdateChecks } from '#lib/server/updates.ts';
import { THEME_COOKIE, themeOr } from '#lib/themes.ts';
import { redirect } from '@sveltejs/kit';
import type { Handle, ServerInit } from '@sveltejs/kit/hooks';

export const init: ServerInit = async () => {
	startUpdateChecks();
	startReminders();
	startMediaWork();
	await startExports();
};

export const handle: Handle = async ({ event, resolve }) => {
	const { request, url, locals, cookies } = event;
	if (isForeignRequest(request, request.headers.get('host')))
		return new Response('Petición rechazada: viene de otra web.', { status: 403 });

	locals.loggedIn = isLoggedIn(cookies);
	const isPublic = ['/entrar', '/empezar', '/health'].includes(event.route.id ?? '');
	if (!locals.loggedIn && !isPublic) {
		if (/^\/(api|media)\//.test(url.pathname)) return new Response('Hay que entrar.', { status: 401 });
		redirect(303, hasPassword() ? '/entrar' : '/empezar');
	}

	// El tema va ya en el HTML, para que la página no parpadee con otros colores al abrirse.
	const theme = themeOr(cookies.get(THEME_COOKIE));
	const response = await resolve(event, {
		transformPageChunk: ({ html }) => html.replace('%tema%', theme)
	});
	response.headers.set('X-Content-Type-Options', 'nosniff');
	response.headers.set('X-Frame-Options', 'DENY');
	response.headers.set('Referrer-Policy', 'same-origin');
	return response;
};
