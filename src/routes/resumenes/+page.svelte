<script lang="ts">
	import { periodTitle } from '#lib/periods.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	const done = $derived(new Set(data.summaries));
</script>

<main class="page">
	<h1>Resúmenes</h1>
	{#if data.years.length}
		<form method="POST">
			<label>
				Mes o año
				<select class="field" name="periodo" required>
					<optgroup label="Meses">
						{#each data.months as month (month)}
							<option value={month}>{periodTitle(month)}{done.has(month) ? ' (ya creado)' : ''}</option>
						{/each}
					</optgroup>
					<optgroup label="Años">
						{#each data.years as year (year)}
							<option value={year}>{periodTitle(year)}{done.has(year) ? ' (ya creado)' : ''}</option>
						{/each}
					</optgroup>
				</select>
			</label>
			<button class="button">Crear resumen</button>
		</form>
		<p class="hint">Si ya existe, se actualizan sus datos y se conservan tu texto y tu selección.</p>
	{:else}
		<p>Cuando tengas notas podrás crear aquí el resumen de un mes o de un año. <a href="/">Escribir una nota</a></p>
	{/if}
	{#if form?.message}<p class="error" role="alert">{form.message}</p>{/if}

	{#if data.summaries.length}
		<h2>Guardados</h2>
		<ul>
			{#each data.summaries as period (period)}
				<li><a href="/resumenes/{period}">{periodTitle(period)}</a></li>
			{/each}
		</ul>
	{/if}
</main>

<style>
	main {
		max-width: 44rem;
	}
	form {
		display: flex;
		flex-wrap: wrap;
		align-items: end;
		gap: 0.75rem;
		margin-top: 1rem;
	}
	label {
		flex: 1 1 14rem;
	}
	select {
		display: block;
		margin-top: 0.25rem;
	}
	.hint {
		margin-top: 0.5rem;
		color: var(--fur);
		font-size: 0.9375rem;
	}
	h2 {
		margin-top: 2rem;
		font-size: 1.25rem;
	}
	ul {
		margin: 0.5rem 0 0;
		padding: 0;
		list-style: none;
	}
	li a {
		display: flex;
		align-items: center;
		min-height: 2.75rem;
		border-bottom: 1.5px solid var(--line);
	}
</style>
