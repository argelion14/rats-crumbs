<script lang="ts">
	import MediaGrid from '#lib/components/MediaGrid.svelte';
	import { monthTitle } from '#lib/dates.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const months = $derived([...Map.groupBy(data.media, (item) => item.day.slice(0, 7))]);
</script>

<main class="page">
	<h1>Fotos y vídeos</h1>
	{#each months as [month, media] (month)}
		<section>
			<h2>{monthTitle(month)}</h2>
			<MediaGrid {media} linkToEntry />
		</section>
	{:else}
		<p>Aquí aparecerán las fotos y los vídeos que añadas a tus notas. <a href="/">Escribir una nota</a></p>
	{/each}
</main>

<style>
	section {
		margin-top: 2rem;
	}
	h2 {
		margin-bottom: 0.5rem;
		font-size: 1.25rem;
	}
	p {
		margin-top: 1rem;
	}
</style>
