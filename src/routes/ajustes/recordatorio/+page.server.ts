import { getSettings, readSettings, reminderError, saveSettings, sendTest, SettingsError } from '#lib/server/reminder.ts';
import { telegramReady } from '#lib/server/telegram.ts';
import { fail } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = () => ({
	settings: getSettings(),
	// Al navegador solo llega si están puestos, nunca el token ni el chat.
	ready: telegramReady(),
	problem: reminderError(),
	timezones: Intl.supportedValuesOf('timeZone')
});

export const actions: Actions = {
	save: async ({ request }) => {
		try {
			saveSettings(readSettings(await request.formData()));
		} catch (cause) {
			if (cause instanceof SettingsError) return fail(400, { saveError: cause.message });
			throw cause;
		}
		return { saved: true };
	},
	test: async () => {
		const message = await sendTest();
		return message ? fail(502, { testError: message }) : { tested: true };
	}
};
