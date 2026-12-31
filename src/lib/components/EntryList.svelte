<script lang="ts">
	import { refreshAll } from '$app/navigation';
	import { dayTitle, fullDate } from '#lib/dates.ts';
	import type { Entry } from '#lib/types.ts';
	import MediaGrid from './MediaGrid.svelte';

	let { entries, showYear = false }: { entries: Entry[]; showYear?: boolean } = $props();

	const days = $derived([...Map.groupBy(entries, (entry) => entry.day)]);
	const waiting = $derived(entries.some((entry) => entry.media.some((m) => m.status === 'pending')));

	// Mientras se preparan fotos o vídeos, la página se actualiza sola.
	$effect(() => {
		if (!waiting) return;
		const timer = setInterval(() => refreshAll(), 3000);
		return () => clearInterval(timer);
	});
</script>

{#each days as [day, list] (day)}
	<section id="dia-{day}">
		<h2>{showYear ? fullDate(day) : dayTitle(day)}</h2>
		{#each list as entry (entry.id)}
			<article>
				{#if entry.body}<p class="body">{entry.body}</p>{/if}
				{#if entry.media.length}<MediaGrid media={entry.media} />{/if}
				<a class="edit" href="/nota/{entry.id}">Editar</a>
			</article>
		{/each}
	</section>
{/each}

<style>
	section {
		margin-top: 2.5rem;
		scroll-margin-top: 1rem;
	}
	h2 {
		font-size: 1.625rem;
		font-weight: 700;
		line-height: 1.2;
		letter-spacing: -0.015em;
	}
	article {
		padding: 0.75rem 0 0.5rem;
	}
	article + article {
		border-top: 1.5px solid var(--line);
	}
	.body {
		max-width: 65ch;
		margin-bottom: 0.875rem;
		font: 1.125rem/1.65 var(--text);
		white-space: pre-wrap;
		overflow-wrap: anywhere;
	}
	.edit {
		display: inline-flex;
		align-items: center;
		min-height: 2.75rem;
		color: var(--fur);
		font-size: 0.9375rem;
	}
</style>
