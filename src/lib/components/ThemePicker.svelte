<script lang="ts">
	import { schemeOf, THEMES, themeOr, type Theme } from '#lib/themes.ts';

	let { theme }: { theme: Theme } = $props();
	let failed = $state(false);

	async function choose(event: Event & { currentTarget: HTMLSelectElement }) {
		const select = event.currentTarget;
		const root = document.documentElement;
		const before = themeOr(root.dataset.theme);
		const paint = (theme: Theme) => {
			root.dataset.theme = theme;
			document.querySelector('meta[name=color-scheme]')?.setAttribute('content', schemeOf(theme));
		};
		paint(themeOr(select.value));
		// Sin recargar la página: podría haber una nota a medio escribir.
		const response = await fetch('/api/tema', {
			method: 'POST',
			body: new URLSearchParams({ tema: select.value })
		}).catch(() => null);
		failed = !response?.ok;
		if (failed) paint((select.value = before));
	}
</script>

<div>
	<label for="theme">Tema</label>
	<select id="theme" class="field" autocomplete="off" value={theme} onchange={choose}>
		{#each Object.entries(THEMES) as [value, name] (value)}
			<option {value}>{name}</option>
		{/each}
	</select>
	{#if failed}<span class="error" role="alert">No se ha podido guardar.</span>{/if}
</div>

<style>
	div {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.5rem;
	}
	select {
		width: auto;
		color: var(--ink);
	}
</style>
