import { createTag, TagError } from '#lib/server/tags.ts';
import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';

/** Crea una etiqueta desde la nota, sin recargar la página. */
export const POST: RequestHandler = async ({ request }) => {
	const form = await request.formData();
	try {
		return json(createTag(String(form.get('name') ?? '')), { status: 201 });
	} catch (cause) {
		if (cause instanceof TagError) return json({ message: cause.message }, { status: 400 });
		throw cause;
	}
};
