<script lang="ts">
	import { refreshAll } from '$app/navigation';
	import { dayTitle, fullDate } from '#lib/dates.ts';
	import { page } from '$app/state';
	import type { Entry } from '#lib/types.ts';
	import { moodName } from '#lib/moods.ts';
	import MediaGrid from './MediaGrid.svelte';
	import MoodIcon from './MoodIcon.svelte';
	import TagChip from './TagChip.svelte';

	let { entries, showYear = false }: { entries: Entry[]; showYear?: boolean } = $props();

	const admin = $derived(page.data.user?.role === 'admin');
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
				<div class="foot">
					{#if entry.mood}
						<a href="/buscar?animo={entry.mood}"><MoodIcon mood={entry.mood} size={22} />{moodName(entry.mood)}</a>
					{/if}
					{#each entry.tags as tag (tag.id)}
						<a href="/buscar?etiqueta={tag.id}"><TagChip {tag} /></a>
					{/each}
					{#if admin}
						{#if !entry.private}<span class="shared">Compartida con los lectores</span>{/if}
						<a class="edit" href="/nota/{entry.id}">Editar</a>
					{/if}
				</div>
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
	.foot {
		display: flex;
		flex-wrap: wrap;
		gap: 0 1.125rem;
	}
	.foot a,
	.shared {
		display: inline-flex;
		align-items: center;
		gap: 0.375rem;
		min-height: 2.75rem;
		color: var(--fur);
		font-size: 0.9375rem;
		text-decoration: none;
	}
	.foot a:hover,
	.foot .edit {
		text-decoration: underline;
	}
</style>
