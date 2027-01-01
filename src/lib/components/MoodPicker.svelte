<script lang="ts">
	import { MOODS } from '#lib/moods.ts';
	import MoodIcon from './MoodIcon.svelte';

	let { mood = $bindable(), onchange }: { mood: number | null; onchange?: () => void } = $props();
</script>

<fieldset>
	<legend>Estado de ánimo <span>(opcional)</span></legend>
	<div class="levels">
		{#each MOODS as name, i (name)}
			<label>
				<input type="radio" name="mood" value={i + 1} bind:group={mood} {onchange} />
				<MoodIcon mood={i + 1} size={28} />
				{name}
			</label>
		{/each}
	</div>
	{#if mood}
		<button
			type="button"
			onclick={() => {
				mood = null;
				onchange?.();
			}}>Quitar estado de ánimo</button
		>
	{/if}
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
	legend span {
		color: var(--fur);
		font-weight: 400;
	}
	.levels {
		display: grid;
		grid-template-columns: repeat(5, minmax(0, 5.5rem));
		gap: 0.25rem;
		margin-top: 0.375rem;
	}
	label {
		position: relative;
		display: grid;
		justify-items: center;
		gap: 0.125rem;
		padding: 0.375rem 0.125rem;
		border-radius: 0.5rem;
		font-size: 0.8125rem;
		text-align: center;
		cursor: pointer;
	}
	input {
		position: absolute;
		inset: 0;
		margin: 0;
		opacity: 0;
		cursor: pointer;
	}
	label:has(:checked) {
		background: var(--crumb);
		color: var(--on-crumb);
		font-weight: 600;
	}
	label:has(:focus-visible) {
		outline: 3px solid var(--tail);
		outline-offset: 2px;
	}
	button {
		min-height: 2.75rem;
		padding: 0;
		border: 0;
		background: none;
		color: var(--fur);
		font-size: 0.9375rem;
		text-decoration: underline;
	}
</style>
