import 'leaflet/dist/leaflet.css';

/** Leaflet necesita el navegador, así que se carga al montar el mapa y no en el servidor. */
export async function createMap(node: HTMLElement, ontileerror: () => void) {
	const L = await import('leaflet');
	const map = new L.Map(node, { zoomControl: false, minZoom: 2, worldCopyJump: true });
	new L.Control.Zoom({ zoomInTitle: 'Acercar', zoomOutTitle: 'Alejar' }).addTo(map);
	map.attributionControl.setPrefix('<a href="https://leafletjs.com" target="_blank" rel="noopener">Leaflet</a>');
	new L.TileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
		maxZoom: 19,
		attribution:
			'© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">Colaboradores de OpenStreetMap</a>',
		// OpenStreetMap rechaza a quien no dice desde qué web pide. El resto de la app no lo envía.
		referrerPolicy: 'strict-origin-when-cross-origin'
	})
		.on('tileerror', ontileerror)
		.addTo(map);
	const icon = (count = 0) =>
		new L.DivIcon({
			className: 'map-crumb',
			html: count ? String(count) : '',
			iconSize: count ? [40, 40] : [26, 26]
		});
	return { L, map, icon };
}

export const SPAIN: [number, number] = [40.2, -3.7];
