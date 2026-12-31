<script lang="ts">
	import type { Tag } from '#lib/types.ts';
	import { untrack } from 'svelte';
	import TagChip from './TagChip.svelte';

	let {
		tags,
		selected = $bindable(),
		onchange
	}: { tags: Tag[]; selected: number[]; onchange?: () => void } = $props();

	let created = $state<Tag[]>([]);
	const all = $derived([...tags, ...created.filter((tag) => !tags.some((other) => other.id === tag.id))]);
	let name = $state('');
	let message = $state('');
	let creating = $state(false);

	async function create() {
		if (creating || !name.trim()) return;
		creating = true;
		message = '';
		const response = await fetch('/api/etiquetas', {
			method: 'POST',
			body: new URLSearchParams({ name })
		}).catch(() => null);
		creating = false;
		if (response?.status === 201) {
			const tag: Tag = await response.json();
			created.push(tag);
			selected = [...untrack(() => selected), tag.id];
			name = '';
			onchange?.();
		} else {
			message =
				response?.status === 400
					? (await response.json()).message
					: 'No se ha podido crear la etiqueta. Vuelve a probar.';
		}
	}
</script>

<fieldset>
	<legend>Etiquetas</legend>
	<div class="tags">
		{#each all as tag (tag.id)}
			<label>
				<input type="checkbox" name="tag" value={tag.id} bind:group={selected} {onchange} />
				<TagChip {tag} />
			</label>
		{/each}
	</div>
	<div class="new">
		<input
			class="field"
			placeholder="Nueva etiqueta"
			aria-label="Nueva etiqueta"
			maxlength="40"
			bind:value={name}
			onkeydown={(event) => {
				if (event.key !== 'Enter') return;
				// Si no, Intro guardaría la nota.
				event.preventDefault();
				create();
			}}
		/>
		<button class="button quiet" type="button" disabled={creating || !name.trim()} onclick={create}>Crear</button>
	</div>
	{#if message}<p class="error" role="alert">{message}</p>{/if}
</fieldset>

<style>
	fieldset {
		min-width: 0;
		margin: 0;
		padding: 0;
		border: 0;
	}
	legend {
		padding: 0;
		font-size: 0.9375rem;
		font-weight: 600;
	}
	.tags {
		display: flex;
		flex-wrap: wrap;
		gap: 0.375rem;
		margin-top: 0.375rem;
	}
	label {
		position: relative;
		display: inline-flex;
		align-items: center;
		min-height: 2.5rem;
		padding: 0.25rem 0.75rem;
		border-radius: 0.5rem;
		box-shadow: inset 0 0 0 1.5px var(--line);
		font-size: 0.9375rem;
		cursor: pointer;
	}
	label input {
		position: absolute;
		inset: 0;
		margin: 0;
		opacity: 0;
		cursor: pointer;
	}
	label:has(:checked) {
		box-shadow: inset 0 0 0 2.5px var(--ink);
		font-weight: 600;
	}
	label:has(:focus-visible) {
		outline: 3px solid var(--tail);
		outline-offset: 2px;
	}
	.new {
		display: flex;
		gap: 0.375rem;
		max-width: 20rem;
		margin-top: 0.5rem;
	}
	.new .field {
		min-width: 0;
		background: none;
	}
</style>
