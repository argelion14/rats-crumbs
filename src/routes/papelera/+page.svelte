<script lang="ts">
	import { enhance } from '$app/forms';
	import MediaGrid from '#lib/components/MediaGrid.svelte';
	import MoodIcon from '#lib/components/MoodIcon.svelte';
	import TagChip from '#lib/components/TagChip.svelte';
	import { fullDate } from '#lib/dates.ts';
	import { moodName } from '#lib/moods.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	let dialog: HTMLDialogElement;
	/** La nota que se va a borrar, o todas. */
	let target = $state<{ id: number; day: string } | 'all'>('all');
	const total = $derived(data.notes.length);
	const count = (n: number) => (n === 1 ? '1 nota' : `${n} notas`);
	const FILES = 'sus fotos y vídeos, incluidos los originales';
	const term = (days: number) => (days ? `A los ${days} días` : 'Nunca');

	function remaining(left: number | null) {
		if (left === null) return 'No se borra sola';
		if (left <= 1) return 'Se borra en menos de un día';
		return `Quedan ${left} días`;
	}
	function ask(what: typeof target) {
		target = what;
		dialog.showModal();
	}
</script>

<main class="page">
	<h1>Papelera</h1>
	<form class="term" method="POST" action="?/days" {@attach enhance(() => async ({ update }) => update({ reset: false }))}>
		<label>
			Borrar las notas para siempre
			<select class="field" name="dias" value={String(form && 'days' in form ? form.days : data.days)}>
				{#each data.options as days (days)}<option value={String(days)}>{term(days)}</option>{/each}
			</select>
		</label>
		<button class="button quiet">Guardar plazo</button>
		{#if form && 'saved' in form}<p role="status">Guardado</p>{/if}
		{#if form && 'expired' in form}
			<div class="warning" role="alert">
				<p>
					{form.expired === 1 ? 'Hay 1 nota que lleva' : `Hay ${form.expired} notas que llevan`} más de {form.days} días en la papelera. Con este plazo
					se {form.expired === 1 ? 'borrará' : 'borrarán'} ahora para siempre.
				</p>
				<button class="button danger" name="seguro" value="si">Cambiar el plazo y borrar</button>
			</div>
		{/if}
	</form>
	{#if form && 'message' in form}<p class="error" role="alert">{form.message}</p>{/if}

	{#if total}
		<div class="head">
			<p>{count(total)}</p>
			<button class="button quiet" type="button" onclick={() => ask('all')}>Vaciar la papelera</button>
		</div>
		{#each data.notes as note (note.id)}
			<article>
				<h2>{fullDate(note.day)}</h2>
				<p class="left">{remaining(note.left)}</p>
				{#if note.body}<p class="body">{note.body}</p>{/if}
				{#if note.media.length}<MediaGrid media={note.media} placeable={false} />{/if}
				{#if note.mood || note.tags.length}
					<div class="about">
						{#if note.mood}<span><MoodIcon mood={note.mood} size={22} />{moodName(note.mood)}</span>{/if}
						{#each note.tags as tag (tag.id)}<TagChip {tag} />{/each}
					</div>
				{/if}
				<div class="actions">
					<form method="POST" action="?/restore">
						<input type="hidden" name="id" value={note.id} />
						<button class="button" aria-label="Restaurar la nota del {fullDate(note.day)}">Restaurar</button>
					</form>
					<button class="button quiet" type="button" aria-label="Borrar para siempre la nota del {fullDate(note.day)}" onclick={() => ask(note)}>Borrar para siempre</button>
				</div>
			</article>
		{/each}
	{:else}
		<p class="empty">La papelera está vacía.</p>
	{/if}
</main>

<dialog class="ask" bind:this={dialog} aria-labelledby="borrar">
	{#if target === 'all'}
		<h2 id="borrar">¿Vaciar la papelera?</h2>
		<p>{total === 1 ? 'Se borrará 1 nota' : `Se borrarán ${total} notas`} para siempre, con {FILES}. No se puede deshacer.</p>
	{:else}
		<h2 id="borrar">¿Borrar esta nota para siempre?</h2>
		<p>{fullDate(target.day)}. Se borrarán también {FILES}. No se puede deshacer.</p>
	{/if}
	<form method="POST" action={target === 'all' ? '?/empty' : '?/erase'} {@attach enhance()} onsubmit={() => dialog.close()}>
		{#if target !== 'all'}<input type="hidden" name="id" value={target.id} />{/if}
		<button class="button quiet" type="button" onclick={() => dialog.close()}>Cancelar</button>
		<button class="button danger">{target === 'all' ? 'Vaciar' : 'Borrar para siempre'}</button>
	</form>
</dialog>

<style>
	main {
		max-width: 44rem;
	}
	.term {
		display: flex;
		flex-wrap: wrap;
		align-items: end;
		gap: 0.75rem;
		margin-top: 1rem;
	}
	.term label {
		flex: 0 1 16rem;
	}
	.term [role='status'] {
		align-self: center;
	}
	select {
		display: block;
		margin-top: 0.25rem;
	}
	.warning {
		flex-basis: 100%;
		padding: 1rem;
		border-radius: 0.75rem;
		background: var(--sheet);
	}
	.warning .button {
		margin-top: 0.75rem;
	}
	.head {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 0.5rem;
		margin-top: 2rem;
	}
	article {
		padding: 1.25rem 0;
		border-bottom: 1.5px solid var(--line);
	}
	h2 {
		font-size: 1.25rem;
	}
	.left {
		color: var(--fur);
		font-size: 0.9375rem;
	}
	.body {
		max-width: 65ch;
		margin: 0.5rem 0 0.875rem;
		font: 1.125rem/1.65 var(--text);
		white-space: pre-wrap;
		overflow-wrap: anywhere;
	}
	.about,
	.actions {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.5rem 1.125rem;
		margin-top: 0.75rem;
		color: var(--fur);
		font-size: 0.9375rem;
	}
	.about span {
		display: inline-flex;
		align-items: center;
		gap: 0.375rem;
	}
	.actions {
		gap: 0.5rem;
		font-size: 1rem;
	}
	.empty {
		margin-top: 2rem;
		color: var(--fur);
	}
</style>
