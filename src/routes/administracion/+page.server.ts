import {
	checkName,
	checkNewPassword,
	createReader,
	deleteReader,
	getReader,
	listReaders,
	MIN_PASSWORD,
	setActive,
	setPassword,
	UserError
} from '#lib/server/users.ts';
import { fail } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';

// Se escribe en el servidor, con su zona horaria, para que coincida con lo que pinta el navegador.
const dateTime = new Intl.DateTimeFormat('es-ES', { dateStyle: 'long', timeStyle: 'short' });

export const load: PageServerLoad = () => ({
	min: MIN_PASSWORD,
	readers: listReaders().map(({ lastSeen, ...reader }) => ({ ...reader, seen: lastSeen && dateTime.format(lastSeen) }))
});

/** Ejecuta el cambio y convierte los fallos previstos en un mensaje junto al usuario. */
async function attempt(id: number, done: string, change: () => unknown) {
	try {
		await change();
	} catch (cause) {
		if (cause instanceof UserError) return fail(400, { id, message: cause.message });
		throw cause;
	}
	return { id, done };
}

const text = (form: FormData, name: string) => String(form.get(name) ?? '');

export const actions: Actions = {
	create: async ({ request }) => {
		const form = await request.formData();
		const name = text(form, 'name').trim();
		return attempt(0, `«${name}» ya puede entrar.`, () =>
			createReader(checkName(name), checkNewPassword(text(form, 'password'), text(form, 'repeat')))
		);
	},
	password: async ({ request }) => {
		const form = await request.formData();
		const id = Number(form.get('id'));
		return attempt(id, 'Contraseña cambiada y sesiones cerradas.', () =>
			setPassword(getReader(id).id, checkNewPassword(text(form, 'password'), text(form, 'repeat')))
		);
	},
	active: async ({ request }) => {
		const form = await request.formData();
		const id = Number(form.get('id'));
		const active = form.get('active') === 'si';
		return attempt(id, active ? 'Ya puede volver a entrar.' : 'Desactivado y sesiones cerradas.', () => setActive(id, active));
	},
	delete: async ({ request }) => {
		const id = Number((await request.formData()).get('id'));
		return attempt(0, 'Usuario borrado.', () => deleteReader(id));
	}
};
