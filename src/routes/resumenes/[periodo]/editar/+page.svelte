<script lang="ts">
	import { fullDate } from '#lib/dates.ts';
	import { periodName } from '#lib/periods.ts';
	import { untrack } from 'svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	let entries = $state(untrack(() => data.picked.entries));
	let media = $state(untrack(() => data.picked.media));
	const photosOf = (list: PageProps['data']['all'][number]['media']) =>
		list.filter((item) => item.kind === 'image' && item.status === 'ready');
	const start = (body: string) => (body.length > 160 ? `${body.slice(0, 160).trimEnd()}…` : body);
</script>

<main class="page">
	<h1>Editar resumen de {periodName(data.period)}</h1>
	<form method="POST">
		<label for="note">Tu texto</label>
		<textarea id="note" class="field" name="note" rows="6" value={data.note} placeholder="¿Cómo fue?"></textarea>

		<h2>Momentos y fotos que destacar</h2>
		<p class="hint" role="status">{entries.length} notas y {media.length} fotos elegidas.</p>
		<ul>
			{#each data.all as entry (entry.id)}
				<li>
					<label class="entry">
						<input type="checkbox" name="entry" value={entry.id} bind:group={entries} />
						<span><strong>{fullDate(entry.day)}</strong><br />{start(entry.body) || 'Sin texto'}</span>
					</label>
					{#if photosOf(entry.media).length}
						<div class="photos">
							{#each photosOf(entry.media) as photo (photo.id)}
								<label>
									<input
										type="checkbox"
										name="media"
										value={photo.id}
										bind:group={media}
										aria-label="Foto {photo.name}"
									/>
									<img src="/media/{photo.id}/mini" alt="" loading="lazy" />
								</label>
							{/each}
						</div>
					{/if}
				</li>
			{/each}
		</ul>
		<div class="actions">
			<button class="button">Guardar resumen</button>
			<a class="button quiet" href="/resumenes/{data.period}">Volver sin guardar</a>
		</div>
	</form>
</main>

<style>
	main {
		max-width: 44rem;
	}
	form > label {
		display: block;
		margin: 1rem 0 0.25rem;
		font-weight: 600;
	}
	textarea {
		font: 1.125rem/1.6 var(--text);
		resize: vertical;
	}
	h2 {
		margin-top: 1.5rem;
		font-size: 1.25rem;
	}
	.hint {
		color: var(--fur);
	}
	ul {
		margin: 0.5rem 0 0;
		padding: 0;
		list-style: none;
	}
	li {
		padding: 0.75rem 0;
		border-bottom: 1.5px solid var(--line);
	}
	input[type='checkbox'] {
		width: 1.25rem;
		height: 1.25rem;
		accent-color: var(--tail);
	}
	.entry {
		display: flex;
		gap: 0.75rem;
		overflow-wrap: anywhere;
	}
	.entry input {
		flex: none;
		margin: 0.125rem 0 0;
	}
	.photos {
		display: flex;
		flex-wrap: wrap;
		gap: 0.375rem;
		margin: 0.5rem 0 0 2rem;
	}
	.photos label {
		position: relative;
	}
	.photos img {
		display: block;
		width: 5rem;
		height: 5rem;
		border-radius: 0.375rem;
		object-fit: cover;
	}
	.photos label:has(:checked) img {
		outline: 3px solid var(--tail);
	}
	.photos input {
		position: absolute;
		top: 0.25rem;
		left: 0.25rem;
		margin: 0;
	}
	/* La lista de un año es larga: guardar queda siempre a mano. */
	.actions {
		position: sticky;
		bottom: 0;
		display: flex;
		flex-wrap: wrap;
		gap: 0.5rem;
		padding: 0.75rem 0;
		background: var(--ground);
	}
</style>
