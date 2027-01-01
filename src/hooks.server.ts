import errorPage from './error.html?raw';
import { access } from '#lib/server/access.ts';
import { currentUser } from '#lib/server/auth.ts';
import { startExports } from '#lib/server/exports.ts';
import { startMediaWork } from '#lib/server/media.ts';
import { isForeignRequest } from '#lib/server/origin.ts';
import { startReminders } from '#lib/server/reminder.ts';
import { startTrash } from '#lib/server/trash.ts';
import { startUpdateChecks } from '#lib/server/updates.ts';
import { accessState, startSetup } from '#lib/server/users.ts';
import { schemeOf, THEME_COOKIE, themeOr } from '#lib/themes.ts';
import { error, redirect } from '@sveltejs/kit';
import type { Handle, ServerInit } from '@sveltejs/kit/hooks';

export const init: ServerInit = async () => {
	startSetup();
	startUpdateChecks();
	startReminders();
	startMediaWork();
	startTrash();
	await startExports();
};

export const handle: Handle = async ({ event, resolve }) => {
	const { request, url, locals, cookies } = event;
	if (isForeignRequest(request, request.headers.get('host')))
		return new Response('Petición rechazada: viene de otra web.', { status: 403 });

	locals.user = currentUser(cookies);
	locals.scope = locals.user?.role === 'admin' ? 'all' : 'shared';
	const theme = themeOr(cookies.get(THEME_COOKIE));
	const allowed = access(locals.user, event.route.id, request.method);
	const isFile = /^\/(api|media)\//.test(url.pathname);
	if (allowed === 'login') {
		if (isFile) return new Response('Hay que entrar.', { status: 401 });
		redirect(303, accessState() === 'setup' ? '/empezar' : '/entrar');
	}
	if (allowed === 'forbidden') {
		if (isFile) return new Response('No tienes permiso.', { status: 403 });
		const message = 'Esta página solo la puede abrir el administrador.';
		if (event.isDataRequest || !request.headers.get('accept')?.includes('text/html')) error(403, message);
		// SvelteKit mostraría la misma página, pero sin el tema elegido.
		return new Response(errorPage.replace('%tema%', theme).replace('%sveltekit.error.message%', message), {
			status: 403,
			headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'private, no-cache' }
		});
	}

	// El tema va ya en el HTML, para que la página no parpadee con otros colores al abrirse.
	const response = await resolve(event, {
		transformPageChunk: ({ html }) => html.replace('%tema%', theme).replace('%esquema%', schemeOf(theme))
	});
	// Que al salir, o al ocultar una nota, no quede una copia en el navegador.
	if (!response.headers.has('Cache-Control')) response.headers.set('Cache-Control', 'private, no-cache');
	response.headers.set('X-Content-Type-Options', 'nosniff');
	response.headers.set('X-Frame-Options', 'DENY');
	response.headers.set('Referrer-Policy', 'same-origin');
	return response;
};
