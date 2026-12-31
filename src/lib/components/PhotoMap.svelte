<script lang="ts">
	import { goto } from '$app/navigation';
	import { fullDate } from '#lib/dates.ts';
	import type { Place } from '#lib/geo.ts';
	import { createMap, SPAIN } from '#lib/map.ts';
	import type { Layer, Map as LeafletMap } from 'leaflet';

	let { photos, open }: { photos: Place[]; open?: string } = $props();
	let failed = $state(false);

	const when = ({ takenAt, day }: Place) =>
		takenAt ? `${fullDate(takenAt.slice(0, 10))}, ${takenAt.slice(11)}` : fullDate(day);

	function popup(photo: Place) {
		const box = document.createElement('div');
		box.className = 'map-photo';
		const image = Object.assign(new Image(), { src: `/media/${photo.id}/mini`, alt: '' });
		const date = Object.assign(document.createElement('p'), { textContent: when(photo) });
		box.append(image, date);
		for (const [text, href] of [
			['Ver la nota', `/nota/${photo.entryId}`],
			['Cambiar ubicación', `/mapa/${photo.id}`]
		]) {
			const link = Object.assign(document.createElement('a'), { textContent: text, href });
			box.append(link);
		}
		return box;
	}

	function draw(node: HTMLElement) {
		let map: LeafletMap | undefined;
		let gone = false;
		(async () => {
			const [made, { MarkerClusterGroup }] = await Promise.all([
				createMap(node, () => (failed = true)),
				import('leaflet.markercluster')
			]);
			map = made.map;
			if (gone) return map.remove();
			const { L, icon } = made;
			const group = new MarkerClusterGroup({
				showCoverageOnHover: false,
				maxClusterRadius: 50,
				iconCreateFunction: (cluster) => icon(cluster.getChildCount()),
				clusterLabel: (cluster) => `${cluster.getChildCount()} fotos`
			});
			const markers = photos.map((photo) =>
				new L.Marker([photo.lat, photo.lon], { icon: icon(), title: when(photo), alt: `Foto. ${when(photo)}` }).bindPopup(
					() => popup(photo),
					{ minWidth: 200, maxWidth: 200 }
				)
			);
			group.addLayers(markers);
			// Sus tipos no heredan de los de Leaflet 1.9, aunque la clase sí.
			map.addLayer(group as unknown as Layer);
			if (markers.length) map.fitBounds(group.getBounds(), { padding: [40, 40], maxZoom: 14, animate: false });
			else map.setView(SPAIN, 5);
			const chosen = markers[photos.findIndex((photo) => photo.id === open)];
			if (chosen) group.zoomToShowLayer(chosen, () => chosen.openPopup());
		})();
		// Los enlaces de los globos los crea Leaflet, fuera de Svelte: así tampoco recargan la página.
		const click = (event: MouseEvent) => {
			const link = (event.target as Element).closest<HTMLAnchorElement>('.map-photo a');
			if (!link || event.ctrlKey || event.metaKey || event.shiftKey) return;
			event.preventDefault();
			goto(link.href);
		};
		node.addEventListener('click', click);
		return () => {
			gone = true;
			map?.remove();
		};
	}
</script>

{#key photos}
	<div class="map" role="region" aria-label="Mapa de fotos" {@attach draw}></div>
{/key}
{#if failed}<p class="error" role="status">No se ha podido cargar parte del mapa. Los marcadores siguen funcionando.</p>{/if}
