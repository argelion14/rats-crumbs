import { getSettings } from '#lib/server/reminder.ts';
import { createTag, deleteTag, TagError, tagsWithCount, updateTag } from '#lib/server/tags.ts';
import { canCheck, checkSettings, CheckSettingsError, saveCheckSettings } from '#lib/server/updates.ts';
import { fail } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = () => ({
	tags: tagsWithCount(),
	reminder: getSettings().enabled,
	checks: checkSettings(),
	canCheck
});

const text = (form: FormData, name: string) => String(form.get(name) ?? '');

/** Ejecuta el cambio y convierte los errores previstos en un mensaje junto a su etiqueta. */
function attempt(id: number, change: () => void) {
	try {
		change();
	} catch (cause) {
		if (cause instanceof TagError) return fail(400, { id, message: cause.message });
		throw cause;
	}
}

export const actions: Actions = {
	updates: async ({ request }) => {
		try {
			saveCheckSettings(await request.formData());
		} catch (cause) {
			if (cause instanceof CheckSettingsError) return fail(400, { checksError: cause.message });
			throw cause;
		}
		return { checksSaved: true };
	},
	create: async ({ request }) => {
		const form = await request.formData();
		return attempt(0, () => createTag(text(form, 'name'), text(form, 'color')));
	},
	update: async ({ request }) => {
		const form = await request.formData();
		const id = Number(form.get('id'));
		return attempt(id, () => updateTag(id, text(form, 'name'), text(form, 'color')));
	},
	delete: async ({ request }) => {
		deleteTag(Number((await request.formData()).get('id')));
	}
};
