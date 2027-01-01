<script lang="ts">
	import { enhance } from '$app/forms';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	let dialog: HTMLDialogElement;
	let deleting = $state<{ id: number; name: string }>();
</script>

{#snippet passwords()}
	<label>
		Contraseña, de {data.min} caracteres o más
		<input class="field" type="password" name="password" autocomplete="new-password" minlength={data.min} required />
	</label>
	<label>
		Repite la contraseña
		<input class="field" type="password" name="repeat" autocomplete="new-password" required />
	</label>
{/snippet}

{#snippet outcome(id: number)}
	{#if form?.id === id}
		{#if 'message' in form && form.message}<p class="error" role="alert">{form.message}</p>
		{:else if 'done' in form && form.done}<p role="status">{form.done}</p>{/if}
	{/if}
{/snippet}

<main class="page">
	<h1>Administración</h1>

	<section aria-labelledby="notas">
		<h2 id="notas">Notas compartidas</h2>
		<p>Los lectores solo ven las notas que no son «Solo para mí». <a href="/administracion/notas">Elegir qué notas se comparten</a></p>
	</section>

	<section aria-labelledby="lectores">
		<h2 id="lectores">Lectores</h2>
		{#if data.readers.length}
			<ul>
				{#each data.readers as reader (reader.id)}
					<li>
						<div class="who">
							<strong>{reader.name}</strong>{#if !reader.active}<span class="off">Desactivado</span>{/if}
							<p class="hint">{reader.seen ? `Último acceso: ${reader.seen}` : 'Todavía no ha entrado'}</p>
						</div>
						<div class="actions">
							<form method="POST" action="?/active" {@attach enhance()}>
								<input type="hidden" name="id" value={reader.id} />
								<input type="hidden" name="active" value={reader.active ? 'no' : 'si'} />
								<button class="button quiet" aria-label="{reader.active ? 'Desactivar' : 'Activar'} a {reader.name}">{reader.active ? 'Desactivar' : 'Activar'}</button>
							</form>
							<button
								class="button quiet"
								type="button"
								aria-label="Borrar a {reader.name}"
								onclick={() => {
									deleting = reader;
									dialog.showModal();
								}}>Borrar</button
							>
						</div>
						<details>
							<summary>Cambiar su contraseña</summary>
							<form class="stack" method="POST" action="?/password" {@attach enhance()}>
								<input type="hidden" name="id" value={reader.id} />
								{@render passwords()}
								<button class="button">Cambiar contraseña</button>
							</form>
						</details>
						{@render outcome(reader.id)}
					</li>
				{/each}
			</ul>
		{:else}
			<p>Todavía no hay ninguno. Un lector puede ver y buscar las notas compartidas, pero no cambiar nada.</p>
		{/if}
	</section>

	<section aria-labelledby="nuevo">
		<h2 id="nuevo">Crear un lector</h2>
		<form class="stack" method="POST" action="?/create" {@attach enhance()}>
			<label>
				Nombre de usuario
				<input class="field" name="name" autocomplete="off" autocapitalize="none" spellcheck="false" maxlength="30" required />
			</label>
			{@render passwords()}
			<button class="button">Crear lector</button>
		</form>
		{@render outcome(0)}
	</section>
</main>

<dialog class="ask" bind:this={dialog} aria-labelledby="borrar">
	{#if deleting}
		<h2 id="borrar">¿Borrar a «{deleting.name}»?</h2>
		<p>Dejará de poder entrar y se cerrarán sus sesiones. Tus notas no cambian.</p>
		<form method="POST" action="?/delete" {@attach enhance()} onsubmit={() => dialog.close()}>
			<input type="hidden" name="id" value={deleting.id} />
			<button class="button quiet" type="button" onclick={() => dialog.close()}>Cancelar</button>
			<button class="button danger">Borrar usuario</button>
		</form>
	{/if}
</dialog>

<style>
	main {
		max-width: 44rem;
	}
	section {
		margin-top: 1.75rem;
	}
	h2 {
		margin-bottom: 0.25rem;
		font-size: 1.25rem;
	}
	ul {
		margin: 0;
		padding: 0;
		list-style: none;
	}
	li {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0 1rem;
		padding: 0.75rem 0;
		border-bottom: 1.5px solid var(--line);
	}
	.who {
		flex: 1 1 14rem;
		min-width: 0;
		overflow-wrap: anywhere;
	}
	.off {
		margin-left: 0.5rem;
		color: var(--tail);
		font-size: 0.875rem;
		font-weight: 600;
	}
	.hint {
		color: var(--fur);
		font-size: 0.9375rem;
	}
	.actions {
		display: flex;
		gap: 0.5rem;
	}
	details {
		flex-basis: 100%;
	}
	summary {
		min-height: 2.75rem;
		align-content: center;
		color: var(--fur);
		font-size: 0.9375rem;
		cursor: pointer;
	}
	.stack {
		display: grid;
		gap: 0.75rem;
		max-width: 24rem;
		padding: 0.25rem 0 0.5rem;
	}
	.field {
		display: block;
		margin-top: 0.25rem;
	}
	.stack .button {
		justify-self: start;
	}
</style>
