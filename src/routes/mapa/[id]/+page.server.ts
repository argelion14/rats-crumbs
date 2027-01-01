import { parseCoords } from '#lib/geo.ts';
import { getPhoto, setPlace } from '#lib/server/places.ts';
import { error, fail, redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';

function find(id: string) {
	const photo = getPhoto(id);
	if (!photo) error(404, 'Esta foto no existe o se ha borrado.');
	return photo;
}

export const load: PageServerLoad = ({ params }) => ({ photo: find(params.id) });

export const actions: Actions = {
	save: async ({ request, params }) => {
		const { id } = find(params.id);
		const coords = parseCoords(String((await request.formData()).get('coords') ?? ''));
		if (!coords)
			return fail(400, { message: 'Pulsa un punto del mapa o escribe las coordenadas así: 40.41680, -3.70380' });
		setPlace(id, coords);
		redirect(303, `/mapa?foto=${id}`);
	},
	remove: ({ params }) => {
		setPlace(find(params.id).id, null);
		redirect(303, '/mapa');
	}
};
