<script lang="ts">
	import Composer from '#lib/components/Composer.svelte';
	import EntryList from '#lib/components/EntryList.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	let dialog = $state<HTMLDialogElement>();
</script>

<main class="page">
	{#if data.user?.role !== 'admin'}
		<EntryList entries={[data.entry]} showYear />
		<p class="below"><a href="/?mes={data.entry.day.slice(0, 7)}#dia-{data.entry.day}">Ver en el diario</a></p>
	{:else}
		<h1>Editar nota</h1>
		{#key data.entry.id}
			<Composer entry={data.entry} tags={data.tags} action="?/save" message={form?.message} />
		{/key}
		<div class="below">
			<a class="button quiet" href="/?mes={data.entry.day.slice(0, 7)}#dia-{data.entry.day}">Volver sin guardar</a>
			<button class="button quiet" type="button" onclick={() => dialog?.showModal()}>Borrar nota</button>
		</div>
	{/if}
</main>

<dialog class="ask" bind:this={dialog} aria-labelledby="borrar">
	<h2 id="borrar">¿Borrar esta nota?</h2>
	<p>Se borrarán también sus fotos y vídeos, incluidos los originales. No se puede deshacer.</p>
	<form method="POST" action="?/delete">
		<button class="button quiet" type="button" onclick={() => dialog?.close()}>Cancelar</button>
		<button class="button danger">Borrar nota</button>
	</form>
</dialog>

<style>
	main {
		max-width: 44rem;
	}
	h1 {
		margin-bottom: 1rem;
	}
	.below {
		display: flex;
		flex-wrap: wrap;
		justify-content: space-between;
		gap: 0.5rem;
		margin-top: 1rem;
	}
</style>
