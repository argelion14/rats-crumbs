<script lang="ts">
	import PhotoMap from '#lib/components/PhotoMap.svelte';
	import { fullDate } from '#lib/dates.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const count = (n: number) => (n === 1 ? '1 foto' : `${n} fotos`);
</script>

<main class="page">
	<h1>Mapa</h1>
	<p class="intro">
		{data.photos.length ? `${count(data.photos.length)} con ubicación.` : 'Todavía no hay fotos con ubicación.'}
	</p>
	<PhotoMap photos={data.photos} open={data.open} />

	{#if data.unplaced.length}
		<section>
			<h2>{count(data.unplaced.length)} sin ubicación</h2>
			<p>Pulsa una para ponerla en el mapa.</p>
			<ul>
				{#each data.unplaced as photo (photo.id)}
					<li>
						<a href="/mapa/{photo.id}" aria-label="Poner en el mapa: {photo.name}, {fullDate(photo.day)}">
							<img src="/media/{photo.id}/mini" alt="" loading="lazy" />
						</a>
					</li>
				{/each}
			</ul>
		</section>
	{/if}
</main>

<style>
	.intro {
		margin: 0.25rem 0 1rem;
		color: var(--fur);
	}
	section {
		margin-top: 2rem;
	}
	h2 {
		font-size: 1.25rem;
	}
	ul {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(6rem, 1fr));
		gap: 0.375rem;
		margin: 0.75rem 0 0;
		padding: 0;
		list-style: none;
	}
	li a {
		display: block;
	}
	img {
		display: block;
		width: 100%;
		aspect-ratio: 1;
		border-radius: 0.375rem;
		background: var(--line);
		object-fit: cover;
	}
</style>
