import {
	connectTelegram,
	disconnectTelegram,
	getSettings,
	readSettings,
	reminderError,
	saveSettings,
	sendTest,
	SettingsError
} from '#lib/server/reminder.ts';
import { CredentialsError, telegramSource } from '#lib/server/telegram.ts';
import { canCheck, checksActive } from '#lib/server/updates.ts';
import { fail } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = () => ({
	settings: getSettings(),
	// Al navegador solo llega dónde están puestos, nunca el token ni el chat.
	source: telegramSource(),
	problem: reminderError(),
	checksActive: checksActive(),
	canCheck,
	timezones: Intl.supportedValuesOf('timeZone')
});

export const actions: Actions = {
	connect: async ({ request }) => {
		try {
			connectTelegram(await request.formData());
		} catch (cause) {
			// Solo vuelve el motivo: lo que se ha escrito no se devuelve.
			if (cause instanceof CredentialsError) return fail(400, { connectError: cause.message });
			throw cause;
		}
		return { connected: true };
	},
	disconnect: () => {
		disconnectTelegram();
		return { disconnected: true };
	},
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
