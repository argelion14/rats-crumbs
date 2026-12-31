<script lang="ts">
	import { fullDate } from '#lib/dates.ts';
	import { parseCoords, writeCoords, type Coords } from '#lib/geo.ts';
	import { createMap, SPAIN } from '#lib/map.ts';
	import type { Map as LeafletMap, Marker } from 'leaflet';
	import { untrack } from 'svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	const photo = $derived(data.photo);
	const placed = $derived(photo.lat !== null && photo.lon !== null);
	let coords = $state(
		untrack(() => (photo.lat !== null && photo.lon !== null ? writeCoords({ lat: photo.lat, lon: photo.lon }) : ''))
	);
	let failed = $state(false);
	let show: (coords: Coords) => void = () => {};

	function draw(node: HTMLElement) {
		let map: LeafletMap | undefined;
		let gone = false;
		const start = parseCoords(untrack(() => coords));
		createMap(node, () => (failed = true)).then(({ L, map: made, icon }) => {
			map = made;
			if (gone) return map.remove();
			let marker: Marker | undefined;
			const put = ({ lat, lon }: Coords) => {
				if (marker) return void marker.setLatLng([lat, lon]);
				marker = new L.Marker([lat, lon], { icon: icon(), draggable: true, alt: 'Ubicación de la foto' }).addTo(made);
				marker.on('dragend', () => write(marker!.getLatLng().wrap()));
			};
			const write = ({ lat, lng }: { lat: number; lng: number }) => (coords = writeCoords({ lat, lon: lng }));
			map.on('click', ({ latlng }) => {
				const point = latlng.wrap();
				put({ lat: point.lat, lon: point.lng });
				write(point);
			});
			map.setView(start ? [start.lat, start.lon] : SPAIN, start ? 15 : 5);
			if (start) put(start);
			show = (point) => {
				put(point);
				made.setView([point.lat, point.lon], Math.max(made.getZoom(), 14));
			};
		});
		return () => {
			gone = true;
			map?.remove();
		};
	}
</script>

<main class="page">
	<h1>{placed ? 'Cambiar ubicación' : 'Poner en el mapa'}</h1>
	<div class="photo">
		<img src="/media/{photo.id}/mini" alt="" />
		<p>{fullDate(photo.takenAt?.slice(0, 10) ?? photo.day)}<br /><a href="/nota/{photo.entryId}">Ver la nota</a></p>
	</div>
	<p>Acércate al sitio y púlsalo. Después puedes arrastrar el marcador.</p>
	<div class="map" role="region" aria-label="Mapa para elegir la ubicación" {@attach draw}></div>
	{#if failed}<p class="error" role="status">No se ha podido cargar parte del mapa.</p>{/if}

	<form method="POST" action="?/save">
		<label>
			Coordenadas
			<input
				class="field"
				name="coords"
				autocomplete="off"
				placeholder="40.41680, -3.70380"
				bind:value={coords}
				onchange={() => {
					const point = parseCoords(coords);
					if (point) show(point);
				}}
			/>
		</label>
		{#if form?.message}<p class="error" role="alert">{form.message}</p>{/if}
		<div class="actions">
			<button class="button" disabled={!coords.trim()}>Guardar ubicación</button>
			{#if placed}<button class="button quiet" formaction="?/remove">Quitar ubicación</button>{/if}
			<a class="button quiet" href="/mapa">Volver sin guardar</a>
		</div>
	</form>
</main>

<style>
	main {
		max-width: 44rem;
	}
	.photo {
		display: flex;
		align-items: center;
		gap: 1rem;
		margin: 1rem 0;
	}
	.photo img {
		width: 7rem;
		height: 7rem;
		border-radius: 0.375rem;
		object-fit: cover;
	}
	.map {
		margin: 0.75rem 0;
	}
	form {
		display: grid;
		gap: 0.75rem;
	}
	label input {
		display: block;
		max-width: 20rem;
		margin-top: 0.25rem;
	}
	.actions {
		display: flex;
		flex-wrap: wrap;
		gap: 0.5rem;
	}
</style>
