<script lang="ts">
	import Composer from '#lib/components/Composer.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	let dialog: HTMLDialogElement;
</script>

<main class="page">
	<h1>Editar nota</h1>
	{#key data.entry.id}
		<Composer entry={data.entry} action="?/save" message={form?.message} />
	{/key}
	<div class="below">
		<a class="button quiet" href="/?mes={data.entry.day.slice(0, 7)}#dia-{data.entry.day}">Volver sin guardar</a>
		<button class="button quiet" type="button" onclick={() => dialog.showModal()}>Borrar nota</button>
	</div>
</main>

<dialog bind:this={dialog} aria-labelledby="borrar">
	<h2 id="borrar">¿Borrar esta nota?</h2>
	<p>Se borrarán también sus fotos y vídeos, incluidos los originales. No se puede deshacer.</p>
	<form method="POST" action="?/delete">
		<button class="button quiet" type="button" onclick={() => dialog.close()}>Cancelar</button>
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
	dialog {
		width: min(100% - 2rem, 26rem);
		padding: 1.5rem;
		border: 0;
		border-radius: 0.75rem;
		background: var(--sheet);
		color: var(--ink);
	}
	dialog::backdrop {
		background: #17141dbf;
	}
	dialog p {
		margin: 0.5rem 0 1.25rem;
	}
	dialog form {
		display: flex;
		justify-content: flex-end;
		gap: 0.5rem;
	}
</style>
