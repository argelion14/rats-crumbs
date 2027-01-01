import { placedPhotos, unplacedPhotos } from '#lib/server/places.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = ({ url }) => ({
	photos: placedPhotos(),
	unplaced: unplacedPhotos(),
	open: url.searchParams.get('foto') ?? undefined
});
