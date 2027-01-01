<script lang="ts">
	import Composer from '#lib/components/Composer.svelte';
	import EntryList from '#lib/components/EntryList.svelte';
	import Trail from '#lib/components/Trail.svelte';
	import { monthTitle } from '#lib/dates.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	const admin = $derived(data.user?.role === 'admin');
</script>

<main class="page">
	{#if admin}<div class="write"><Composer tags={data.tags} draft={data.draft} message={form?.message} /></div>{/if}
	<aside>
		<Trail {...data} />
		<a class="filter" href="/buscar">Filtrar por etiqueta o estado de ánimo</a>
		{#if admin}<a class="filter" href="/papelera">Papelera</a>{/if}
	</aside>
	<div class="diary">
		{#if data.entries.length}
			<EntryList entries={data.entries} />
		{:else}
			<p class="empty">
				{#if data.previous}
					Todavía no hay notas en {monthTitle(data.month).toLowerCase()}.
					<a href="/?mes={data.previous}">Ver {monthTitle(data.previous).toLowerCase()}</a>
				{:else if !admin}
					Todavía no hay notas compartidas contigo.
				{:else}
					Escribe tu primera nota. Vale cualquier cosa: lo que has comido, un paseo, algo que te ha hecho gracia.
				{/if}
			</p>
		{/if}
	</div>
</main>

<style>
	main {
		display: grid;
		gap: 1.5rem;
	}
	.empty {
		max-width: 50ch;
		margin-top: 2rem;
		color: var(--fur);
	}
	.filter {
		display: flex;
		align-items: center;
		width: fit-content;
		min-height: 2.75rem;
		color: var(--fur);
		font-size: 0.9375rem;
	}
	.write,
	.diary {
		min-width: 0;
	}
	/* El primer día ya queda separado por el hueco de la rejilla. */
	.diary {
		margin-top: -1.5rem;
	}
	aside {
		max-width: 24rem;
	}
	@media (min-width: 56rem) {
		main {
			grid-template: auto 1fr / 19.25rem minmax(0, 42rem);
			column-gap: 4rem;
			margin-top: 2.5rem;
		}
		.write,
		.diary {
			grid-column: 2;
		}
		aside {
			grid-area: 1 / 1 / 3 / 2;
			position: sticky;
			top: 1.5rem;
			align-self: start;
		}
	}
</style>
