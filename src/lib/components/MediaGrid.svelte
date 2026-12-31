<script lang="ts">
	import { clock } from '#lib/dates.ts';
	import { page } from '$app/state';
	import type { Media } from '#lib/types.ts';

	let {
		media,
		linkToEntry = false,
		placeable = true
	}: { media: Media[]; linkToEntry?: boolean; placeable?: boolean } = $props();

	// A un lector el servidor no le da ni los originales ni las ubicaciones.
	const admin = $derived(page.data.user?.role === 'admin');
	let dialog: HTMLDialogElement;
	let openId = $state<string>();
	const ready = $derived(media.filter((item) => item.status === 'ready'));
	const index = $derived(ready.findIndex((item) => item.id === openId));
	const open = $derived(ready[index]);

	const noun = (item: Media) => (item.kind === 'image' ? 'foto' : 'vídeo');

	function show(id: string) {
		openId = id;
		dialog.showModal();
	}
	function step(by: number) {
		openId = ready[index + by]?.id ?? openId;
	}
	function onkeydown(event: KeyboardEvent) {
		// En un vídeo las flechas sirven para avanzar y retroceder dentro de él.
		if (event.target instanceof HTMLVideoElement) return;
		if (event.key === 'ArrowRight') step(1);
		if (event.key === 'ArrowLeft') step(-1);
	}
</script>

<ul class={{ single: media.length === 1 && !linkToEntry }}>
	{#each media as item (item.id)}
		<li>
			{#if item.status === 'ready'}
				<button type="button" onclick={() => show(item.id)} aria-label="Ver {noun(item)}: {item.name}">
					<img
						src="/media/{item.id}/mini"
						alt=""
						width={item.width}
						height={item.height}
						loading="lazy"
					/>
					{#if item.kind === 'video'}
						<span class="time">
							<svg viewBox="0 0 10 12" width="9" height="11" aria-hidden="true"><path d="M0 0v12l10-6z" fill="currentColor" /></svg>
							{clock(item.duration ?? 0)}
						</span>
					{/if}
				</button>
			{:else}
				<div class="waiting">
					{#if item.status === 'pending'}
						<p>Preparando {noun(item)}</p>
					{:else}
						<p>No se puede mostrar este {item.kind === 'image' ? 'archivo de foto' : 'vídeo'}</p>
						{#if admin}<a href="/media/{item.id}/original" download>Descargar original</a>{/if}
					{/if}
				</div>
			{/if}
		</li>
	{/each}
</ul>

<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
<dialog bind:this={dialog} {onkeydown} onclose={() => (openId = undefined)} aria-label="Visor">
	{#if open}
		<div class="bar">
			<button type="button" onclick={() => dialog.close()}>Cerrar</button>
			{#if linkToEntry}<a href="/nota/{open.entryId}">Ver la nota</a>{/if}
			{#if admin}
				{#if open.kind === 'image' && placeable}<a href="/mapa/{open.id}">Ubicación</a>{/if}
				<a href="/media/{open.id}/original" download>Descargar original</a>
			{/if}
		</div>
		{#key open.id}
			{#if open.kind === 'image'}
				<img src="/media/{open.id}/ver" alt={open.name} />
			{:else}
				<!-- svelte-ignore a11y_media_has_caption, a11y_autoplay -->
				<video src="/media/{open.id}/ver" poster="/media/{open.id}/mini" controls autoplay playsinline></video>
			{/if}
		{/key}
		<div class="bar steps">
			<button type="button" onclick={() => step(-1)} disabled={index === 0}>Anterior</button>
			<span>{index + 1} de {ready.length}</span>
			<button type="button" onclick={() => step(1)} disabled={index === ready.length - 1}>Siguiente</button>
		</div>
	{/if}
</dialog>

<style>
	ul {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(min(9.5rem, 45%), 1fr));
		gap: 0.375rem;
		margin: 0;
		padding: 0;
		list-style: none;
	}
	li button,
	.waiting {
		position: relative;
		display: block;
		width: 100%;
		aspect-ratio: 1;
		padding: 0;
		border: 0;
		border-radius: 0.375rem;
		background: var(--line);
		overflow: hidden;
	}
	li img {
		display: block;
		width: 100%;
		height: 100%;
		object-fit: cover;
	}
	.single {
		display: block;
	}
	.single button {
		width: fit-content;
		max-width: 100%;
		aspect-ratio: auto;
	}
	.single img {
		width: auto;
		max-width: 100%;
		height: auto;
		max-height: 30rem;
	}
	.single .waiting {
		aspect-ratio: 16 / 9;
	}
	.waiting {
		display: grid;
		place-content: center;
		gap: 0.25rem;
		padding: 0.75rem;
		color: var(--fur);
		font-size: 0.875rem;
		text-align: center;
	}
	.time {
		position: absolute;
		right: 0.375rem;
		bottom: 0.375rem;
		display: flex;
		align-items: center;
		gap: 0.3rem;
		padding: 0.1rem 0.45rem;
		border-radius: 0.25rem;
		background: #201d28d9;
		color: #fff;
		font-size: 0.8125rem;
		font-variant-numeric: tabular-nums;
	}
	dialog {
		width: 100vw;
		max-width: none;
		height: 100dvh;
		max-height: none;
		padding: 0;
		border: 0;
		background: #17141d;
		color: #ece9f1;
	}
	dialog[open] {
		display: grid;
		grid-template-rows: auto minmax(0, 1fr) auto;
	}
	dialog > img,
	dialog > video {
		width: 100%;
		height: 100%;
		object-fit: contain;
	}
	.bar {
		display: flex;
		align-items: center;
		flex-wrap: wrap;
		justify-content: space-between;
		gap: 0 1rem;
		padding: 0.25rem 1rem;
	}
	.steps {
		justify-content: center;
		font-variant-numeric: tabular-nums;
	}
	.bar button,
	.bar a {
		display: inline-flex;
		align-items: center;
		min-height: 2.75rem;
		padding: 0;
		border: 0;
		background: none;
		color: inherit;
	}
	.bar button:disabled {
		opacity: 0.4;
		cursor: default;
	}
</style>
