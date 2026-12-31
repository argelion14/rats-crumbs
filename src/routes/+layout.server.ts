import { versionInfo } from '#lib/server/updates.ts';
import type { LayoutServerLoad } from './$types';

export const load: LayoutServerLoad = ({ locals }) => ({
	loggedIn: locals.loggedIn,
	version: locals.loggedIn ? versionInfo() : null
});
