<script lang="ts">
	import { enhance } from '$app/forms';
	import { dayTitle, monthTitle } from '#lib/dates.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	let picked = $state<number[]>([]);
	// Al cambiar de año o de etiqueta no quedan marcadas notas que ya no se ven.
	const chosen = $derived(data.notes.filter((note) => picked.includes(note.id)).map((note) => note.id));
	const months = $derived([...Map.groupBy(data.notes, (note) => note.day.slice(0, 7))]);
	const shared = $derived(data.notes.filter((note) => !note.private).length);
	const count = (n: number) => (n === 1 ? '1 nota' : `${n} notas`);

	const hasAll = (ids: number[]) => ids.every((id) => picked.includes(id));
	const toggle = (ids: number[], on: boolean) =>
		(picked = on ? [...new Set([...picked, ...ids])] : picked.filter((id) => !ids.includes(id)));
	const submit = (event: Event & { currentTarget: HTMLSelectElement }) => event.currentTarget.form?.requestSubmit();
</script>

<main class="page">
	<p><a href="/administracion">Administración</a></p>
	<h1>Notas compartidas</h1>
	{#if data.years.length}
		<form class="filters">
			<label>
				Año
				<select class="field" name="ano" value={data.year} onchange={submit}>
					{#each data.years as year (year)}<option>{year}</option>{/each}
				</select>
			</label>
			<label>
				Etiqueta
				<select class="field" name="etiqueta" value={data.tag ?? ''} onchange={submit}>
					<option value="">Todas</option>
					{#each data.tags as tag (tag.id)}<option value={tag.id}>{tag.name}</option>{/each}
				</select>
			</label>
		</form>

		<form
			method="POST"
			{@attach enhance(() => async ({ result, update }) => {
				await update({ reset: false });
				if (result.type === 'success') picked = [];
			})}
		>
			<p class="total">{count(data.notes.length)}. {shared === 1 ? '1 compartida' : `${shared} compartidas`} con los lectores.</p>
			<label class="check">
				<input
					type="checkbox"
					checked={!!data.notes.length && hasAll(data.notes.map((note) => note.id))}
					onchange={(event) => toggle(data.notes.map((note) => note.id), event.currentTarget.checked)}
				/>
				<span>Marcar todas</span>
			</label>
			{#each months as [month, notes] (month)}
				<fieldset>
					<legend>{monthTitle(month)}</legend>
					<label class="check month">
						<input
							type="checkbox"
							checked={hasAll(notes.map((note) => note.id))}
							onchange={(event) => toggle(notes.map((note) => note.id), event.currentTarget.checked)}
						/>
						<span>Todo el mes</span>
					</label>
					{#each notes as note (note.id)}
						<label class="check note">
							<input type="checkbox" name="nota" value={note.id} bind:group={picked} />
							<span class="what">
								<strong>{dayTitle(note.day)}</strong>
								<span class="text">{note.text || (note.media === 1 ? '1 archivo, sin texto' : `${note.media} archivos, sin texto`)}</span>
							</span>
							<span class={['state', !note.private && 'open']}>{note.private ? 'Solo para mí' : 'Compartida'}</span>
						</label>
					{/each}
				</fieldset>
			{:else}
				<p>Ninguna nota con esa etiqueta.</p>
			{/each}
			<div class="bar">
				<p role="status">
					{#if chosen.length}{count(chosen.length)} {chosen.length === 1 ? 'marcada' : 'marcadas'}
					{:else if form && 'changed' in form && form.changed !== undefined}{count(form.changed)} {form.hidden ? 'solo para ti' : 'con los lectores'}
					{:else}Marca las notas que quieras cambiar{/if}
				</p>
				<button class="button" name="ver" value="lectores" disabled={!chosen.length}>Compartir</button>
				<button class="button quiet" name="ver" value="solo-yo" disabled={!chosen.length}>Solo para mí</button>
				{#if form?.message}<p class="error" role="alert">{form.message}</p>{/if}
			</div>
		</form>
	{:else}
		<p>Cuando tengas notas podrás elegir aquí cuáles se comparten. <a href="/">Escribir una nota</a></p>
	{/if}
</main>

<style>
	main {
		max-width: 44rem;
	}
	h1 {
		margin-top: 0.25rem;
	}
	.filters {
		display: flex;
		flex-wrap: wrap;
		gap: 0.75rem;
		margin-top: 1rem;
	}
	.filters label {
		flex: 1 1 9rem;
	}
	select {
		display: block;
		margin-top: 0.25rem;
	}
	.total {
		margin-top: 1rem;
	}
	fieldset {
		min-width: 0;
		margin: 1.25rem 0 0;
		padding: 0;
		border: 0;
	}
	legend {
		padding: 0;
		font-size: 1.125rem;
		font-weight: 700;
	}
	.check {
		align-items: center;
		min-height: 2.75rem;
		padding: 0.375rem 0;
	}
	.check input {
		margin: 0;
	}
	.month {
		color: var(--fur);
	}
	.note {
		border-top: 1.5px solid var(--line);
	}
	.what {
		flex: 1;
		min-width: 0;
	}
	.what > * {
		display: block;
	}
	.text {
		overflow: hidden;
		color: var(--fur);
		font-size: 0.9375rem;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.state {
		color: var(--fur);
		font-size: 0.875rem;
	}
	.open {
		color: var(--tail);
		font-weight: 600;
	}
	.bar {
		position: sticky;
		bottom: 0;
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.5rem;
		margin-top: 1rem;
		padding: 0.75rem 0;
		border-top: 1.5px solid var(--line);
		background: var(--ground);
	}
	.bar p:first-child {
		flex: 1 1 10rem;
	}
</style>
