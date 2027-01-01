<script lang="ts">
	import EntryList from '#lib/components/EntryList.svelte';
	import { MOODS, moodName } from '#lib/moods.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const count = $derived(data.entries.length);
	const wanted = $derived(
		[
			data.query && `con «${data.query}»`,
			data.tag && `en ${data.tag.name}`,
			data.mood && `con ánimo «${moodName(data.mood).toLowerCase()}»`
		]
			.filter(Boolean)
			.join(', ')
	);
	const submit = (event: Event & { currentTarget: HTMLSelectElement }) =>
		event.currentTarget.form?.requestSubmit();
</script>

<main class="page">
	{#if !data.active}
		<h1>Buscar en las notas</h1>
	{:else if count}
		<h1>{count === 1 ? '1 nota' : `${count} notas`} {wanted}</h1>
		{#if count === 100}<p>Se muestran las 100 más recientes.</p>{/if}
	{:else}
		<h1>Ninguna nota {wanted}</h1>
	{/if}

	<form>
		{#if data.query}<input type="hidden" name="q" value={data.query} />{/if}
		<label>
			Etiqueta
			<select class="field" name="etiqueta" value={data.tag?.id ?? ''} onchange={submit}>
				<option value="">Todas</option>
				{#each data.tags as tag (tag.id)}<option value={tag.id}>{tag.name}</option>{/each}
			</select>
		</label>
		<label>
			Estado de ánimo
			<select class="field" name="animo" value={data.mood ?? ''} onchange={submit}>
				<option value="">Todos</option>
				{#each MOODS as name, i (name)}<option value={i + 1}>{name}</option>{/each}
			</select>
		</label>
		{#if data.active}<a class="button quiet" href="/buscar">Quitar filtros</a>{/if}
	</form>

	{#if !data.active}
		<p>Escribe una palabra en el buscador de arriba o elige una etiqueta o un estado de ánimo.</p>
	{:else if count}
		<EntryList entries={data.entries} showYear />
	{:else}
		<p>Prueba con otra palabra o quita algún filtro.</p>
	{/if}
</main>

<style>
	main {
		max-width: 44rem;
	}
	p {
		margin-top: 0.75rem;
	}
	form {
		display: flex;
		flex-wrap: wrap;
		align-items: end;
		gap: 0.75rem;
		margin-top: 1rem;
	}
	label {
		flex: 1 1 9rem;
		font-size: 0.9375rem;
	}
	select {
		display: block;
		margin-top: 0.25rem;
	}
</style>
