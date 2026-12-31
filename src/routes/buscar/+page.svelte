<script lang="ts">
	import EntryList from '#lib/components/EntryList.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const count = $derived(data.entries.length);
</script>

<main class="page">
	{#if !data.query}
		<h1>Buscar en las notas</h1>
		<p>Escribe una palabra en el buscador de arriba.</p>
	{:else if count}
		<h1>{count === 1 ? '1 nota' : `${count} notas`} con «{data.query}»</h1>
		{#if count === 100}<p>Se muestran las 100 más recientes.</p>{/if}
		<EntryList entries={data.entries} showYear />
	{:else}
		<h1>Ninguna nota con «{data.query}»</h1>
		<p>Prueba con otra palabra o con solo una parte.</p>
	{/if}
</main>

<style>
	main {
		max-width: 44rem;
	}
	p {
		margin-top: 0.75rem;
	}
</style>
