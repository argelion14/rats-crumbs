<script lang="ts">
	import { enhance } from '$app/forms';
	import EntryList from '#lib/components/EntryList.svelte';
	import MediaGrid from '#lib/components/MediaGrid.svelte';
	import MoodChart from '#lib/components/MoodChart.svelte';
	import PhotoMap from '#lib/components/PhotoMap.svelte';
	import TagChip from '#lib/components/TagChip.svelte';
	import { isYear, periodName, periodTitle } from '#lib/periods.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	let dialog: HTMLDialogElement;
	const stats = $derived(data.stats);
	const figures = $derived([
		['Días con notas', stats.days],
		['Notas', stats.entries],
		['Fotos', stats.photos],
		['Vídeos', stats.videos],
		['Lugares', stats.places]
	]);
	const most = $derived(Math.max(...stats.tags.map((tag) => tag.count)));
</script>

<main class="page">
	<h1>{periodTitle(data.period)}</h1>
	{#if data.note}<p class="note">{data.note}</p>{/if}

	<dl class="figures">
		{#each figures as [name, value] (name)}
			<div><dt>{name}</dt><dd>{value}</dd></div>
		{/each}
	</dl>

	{#if stats.mood.length}
		<section>
			<h2>Estado de ánimo</h2>
			<MoodChart period={data.period} points={stats.mood} />
		</section>
	{/if}

	{#if stats.tags.length}
		<section>
			<h2>Etiquetas más usadas</h2>
			<ul class="tags">
				{#each stats.tags as tag (tag.name)}
					<li>
						<TagChip {tag} />
						<span class="bar"><span style:width="{(tag.count / most) * 100}%"></span></span>
						<span class="count">{tag.count}</span>
					</li>
				{/each}
			</ul>
		</section>
	{/if}

	{#if data.media.length}
		<section>
			<h2>Fotos destacadas</h2>
			<MediaGrid media={data.media} linkToEntry />
		</section>
	{/if}

	{#if data.entries.length}
		<section class="entries">
			<h2>Momentos destacados</h2>
			<EntryList entries={data.entries} showYear={isYear(data.period)} />
		</section>
	{/if}

	{#if data.places.length}
		<section>
			<h2>Lugares</h2>
			<PhotoMap photos={data.places} />
		</section>
	{/if}

	<div class="below">
		<a class="button" href="/resumenes/{data.period}/editar">Editar texto y momentos</a>
		<a class="button quiet" href="/exportar?resumen={data.period}">Exportar a PDF</a>
		<form method="POST" action="?/generate" {@attach enhance()}><button class="button quiet">Volver a generar</button></form>
		<button class="button quiet" type="button" onclick={() => dialog.showModal()}>Borrar resumen</button>
	</div>
	{#if form?.message}<p class="error" role="alert">{form.message}</p>{/if}
	<p class="when" role="status">Datos del {data.generated}. Volver a generar no cambia tu texto ni los momentos que hayas elegido.</p>
</main>

<dialog class="ask" bind:this={dialog} aria-labelledby="borrar">
	<h2 id="borrar">¿Borrar el resumen de {periodName(data.period)}?</h2>
	<p>Se pierden su texto y su selección. Las notas y las fotos se quedan.</p>
	<form method="POST" action="?/delete">
		<button class="button quiet" type="button" onclick={() => dialog.close()}>Cancelar</button>
		<button class="button danger">Borrar resumen</button>
	</form>
</dialog>

<style>
	main {
		max-width: 50rem;
	}
	.note {
		max-width: 65ch;
		margin-top: 0.75rem;
		font: 1.125rem/1.65 var(--text);
		white-space: pre-wrap;
		overflow-wrap: anywhere;
	}
	.figures {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(7rem, 1fr));
		gap: 1rem;
		margin: 1.5rem 0 0;
		padding: 1rem;
		border-radius: 0.75rem;
		background: var(--sheet);
	}
	.figures div {
		display: flex;
		flex-direction: column-reverse;
		justify-content: flex-end;
	}
	dt {
		color: var(--fur);
		font-size: 0.875rem;
	}
	dd {
		margin: 0;
		font-size: 1.75rem;
		font-weight: 700;
		line-height: 1.2;
	}
	section {
		margin-top: 2.5rem;
	}
	h2 {
		margin-bottom: 0.75rem;
		font-size: 1.25rem;
	}
	/* Cada día ya trae su propio hueco. */
	.entries h2 {
		margin-bottom: -1.5rem;
	}
	.tags {
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.tags li {
		display: grid;
		grid-template-columns: minmax(6rem, 10rem) 1fr 2rem;
		align-items: center;
		gap: 0.75rem;
		min-height: 2.25rem;
	}
	.bar span {
		display: block;
		height: 0.75rem;
		border-radius: 0 0.25rem 0.25rem 0;
		background: var(--crumb);
	}
	.count {
		font-variant-numeric: tabular-nums;
	}
	.below {
		display: flex;
		flex-wrap: wrap;
		gap: 0.5rem;
		margin-top: 2.5rem;
	}
	.when {
		margin-top: 0.75rem;
		color: var(--fur);
		font-size: 0.875rem;
	}
</style>
