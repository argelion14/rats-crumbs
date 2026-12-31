import { versionInfo } from '#lib/server/updates.ts';
import { THEME_COOKIE, themeOr } from '#lib/themes.ts';
import type { LayoutServerLoad } from './$types';

export const load: LayoutServerLoad = ({ locals, cookies }) => ({
	user: locals.user && { name: locals.user.name, role: locals.user.role },
	theme: themeOr(cookies.get(THEME_COOKIE)),
	version: locals.user?.role === 'admin' ? versionInfo() : null
});
