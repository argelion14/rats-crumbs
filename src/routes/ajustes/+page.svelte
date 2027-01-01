<script lang="ts">
	import { enhance } from '$app/forms';
	import type { Tag } from '#lib/types.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	let dialog: HTMLDialogElement;
	let deleting = $state<Tag & { count: number }>();
	let savedId = $state<number>();

	const uses = (count: number) => (count === 1 ? '1 nota' : `${count} notas`);
</script>

<main class="page">
	<h1>Ajustes</h1>
	<section aria-labelledby="cuenta">
		<h2 id="cuenta">Mi cuenta</h2>
		<p><a href="/cuenta">Cambiar mi contraseña</a></p>
	</section>
	<section aria-labelledby="exportar">
		<h2 id="exportar">Exportar a PDF</h2>
		<p>Todo el diario, unas fechas o un resumen, con sus fotos. <a href="/exportar">Crear un PDF</a></p>
	</section>
	<section aria-labelledby="recordatorio">
		<h2 id="recordatorio">Recordatorio por Telegram</h2>
		<p>{data.reminder ? 'Activado.' : 'Desactivado.'} <a href="/ajustes/recordatorio">Cambiar el recordatorio</a></p>
	</section>
	<section aria-labelledby="versiones">
		<h2 id="versiones">Versiones nuevas</h2>
		<p>El diario pregunta a GitHub y te avisa, pero nunca se actualiza solo. <a href="/acerca">Ver la versión instalada</a></p>
		{#if !data.canCheck}
			<p class="note">
				Esta copia está compilada a mano y no tiene número de versión, así que no busca ninguna. Estos ajustes valdrán cuando uses la
				imagen publicada.
			</p>
		{/if}
		<form class="checks" method="POST" action="?/updates" {@attach enhance(() => async ({ update }) => update({ reset: false }))}>
			<label class="check">
				<input type="checkbox" name="enabled" checked={data.checks.enabled} />
				<span>Buscar versiones nuevas</span>
			</label>
			<label>
				Horas entre consultas
				<input class="field" type="number" name="hours" min="1" max="168" step="1" required value={data.checks.hours} />
			</label>
			<div class="save">
				<button class="button quiet">Guardar</button>
				{#if form?.checksSaved}<span role="status">Guardado</span>{/if}
				{#if form?.checksError}<span class="error" role="alert">{form.checksError}</span>{/if}
			</div>
		</form>
	</section>
	<section aria-labelledby="etiquetas">
		<h2 id="etiquetas">Etiquetas</h2>
		<ul>
			{#each data.tags as tag (tag.id)}
				<li>
					<form
						method="POST"
						action="?/update"
						{@attach enhance(() => async ({ result, update }) => {
							await update({ reset: false });
							savedId = result.type === 'success' ? tag.id : undefined;
						})}
					>
						<input type="hidden" name="id" value={tag.id} />
						<input type="color" name="color" value={tag.color} aria-label="Color de {tag.name}" />
						<input class="field" name="name" value={tag.name} maxlength="40" required aria-label="Nombre de {tag.name}" />
						<button class="button quiet">Guardar</button>
					</form>
					<p class="under">
						<a href="/buscar?etiqueta={tag.id}">{uses(tag.count)}</a>
						<button
							class="link"
							type="button"
							onclick={() => {
								deleting = tag;
								dialog.showModal();
							}}
							aria-label="Borrar {tag.name}">Borrar</button
						>
						{#if form?.id === tag.id}<span class="error" role="alert">{form.message}</span>
						{:else if savedId === tag.id}<span role="status">Guardado</span>{/if}
					</p>
				</li>
			{:else}
				<li>No hay etiquetas. Crea la primera aquí abajo.</li>
			{/each}
		</ul>

		<h3>Nueva etiqueta</h3>
		<form method="POST" action="?/create" {@attach enhance()}>
			<input type="color" name="color" value="#3f8fc4" aria-label="Color de la etiqueta nueva" />
			<input class="field" name="name" maxlength="40" required aria-label="Nombre de la etiqueta nueva" />
			<button class="button">Crear etiqueta</button>
		</form>
		{#if form?.id === 0}<p class="error" role="alert">{form.message}</p>{/if}
	</section>
</main>

<dialog class="ask" bind:this={dialog} aria-labelledby="borrar">
	{#if deleting}
		<h2 id="borrar">¿Borrar la etiqueta «{deleting.name}»?</h2>
		<p>{deleting.count ? `Está en ${uses(deleting.count)}. Las notas no se borran, solo pierden la etiqueta.` : 'No está en ninguna nota.'}</p>
		<form method="POST" action="?/delete" {@attach enhance()} onsubmit={() => dialog.close()}>
			<input type="hidden" name="id" value={deleting.id} />
			<button class="button quiet" type="button" onclick={() => dialog.close()}>Cancelar</button>
			<button class="button danger">Borrar etiqueta</button>
		</form>
	{/if}
</dialog>

<style>
	main {
		max-width: 44rem;
	}
	section {
		margin-top: 1.5rem;
	}
	h3 {
		margin: 1.5rem 0 0.5rem;
		font-size: 1rem;
	}
	ul {
		margin: 0.75rem 0;
		padding: 0;
		list-style: none;
	}
	li {
		padding: 0.5rem 0;
	}
	section form {
		display: flex;
		flex-wrap: wrap;
		gap: 0.5rem;
	}
	section .checks {
		display: grid;
		gap: 0.75rem;
		margin-top: 0.75rem;
	}
	.checks .field {
		display: block;
		width: 7rem;
		margin-top: 0.25rem;
	}
	.save {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.5rem 1rem;
	}
	.note {
		margin-top: 0.5rem;
		color: var(--fur);
	}
	.field {
		flex: 1 1 10rem;
		width: auto;
		min-width: 0;
	}
	input[type='color'] {
		width: 2.75rem;
		height: 2.75rem;
		padding: 0.25rem;
		border: 1.5px solid var(--line);
		border-radius: 0.5rem;
		background: var(--sheet);
	}
	.link {
		min-height: 2.75rem;
		padding: 0;
		border: 0;
		background: none;
		text-decoration: underline;
	}
	.under {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0 1rem;
		margin: 0 0 0 3.25rem;
		color: var(--fur);
		font-size: 0.875rem;
	}
</style>
