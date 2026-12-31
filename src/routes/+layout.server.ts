import { versionInfo } from '#lib/server/updates.ts';
import { THEME_COOKIE, themeOr } from '#lib/themes.ts';
import type { LayoutServerLoad } from './$types';

export const load: LayoutServerLoad = ({ locals, cookies }) => ({
	loggedIn: locals.loggedIn,
	theme: themeOr(cookies.get(THEME_COOKIE)),
	version: locals.loggedIn ? versionInfo() : null
});
