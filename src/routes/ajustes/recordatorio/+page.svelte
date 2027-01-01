<script lang="ts">
	import { enhance } from '$app/forms';
	import { QUESTIONS } from '#lib/questions.ts';
	import { untrack } from 'svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	const settings = $derived(data.settings);
	let questions = $state(untrack(() => data.settings.questions.join('\n')));
	let testing = $state(false);
	const count = $derived(questions.split('\n').filter((line) => line.trim()).length);
</script>

<main class="page">
	<p><a href="/ajustes">Ajustes</a></p>
	<h1>Recordatorio por Telegram</h1>

	<section class="setup" aria-labelledby="conexion">
		<h2 id="conexion">{data.source ? 'Telegram está configurado' : 'Falta conectar Telegram'}</h2>
		{#if data.source}
			{#if data.source === 'env'}
				<p>Usa el token y el chat del archivo <code>.env</code> del servidor. Si guardas otros aquí, se usarán los de aquí.</p>
			{/if}
			{#if data.problem}<p class="error" role="alert">El último aviso ha fallado. {data.problem}</p>{/if}
			<div class="actions">
				<form
					method="POST"
					action="?/test"
					{@attach enhance(() => {
						testing = true;
						return async ({ update }) => {
							await update({ reset: false });
							testing = false;
						};
					})}
				>
					<button class="button" disabled={testing}>{testing ? 'Enviando…' : 'Enviar mensaje de prueba'}</button>
				</form>
				{#if data.source === 'web'}
					<form
						method="POST"
						action="?/disconnect"
						{@attach enhance(({ cancel }) => {
							if (!confirm('¿Quitar el token y el chat guardados? Para volver a ponerlos tendrás que copiarlos otra vez.')) cancel();
						})}
					>
						<button class="button quiet">Quitar</button>
					</form>
				{/if}
			</div>
			{#if form?.connected}<p role="status">Guardado. Envía un mensaje de prueba para comprobarlo.</p>{/if}
			{#if form?.tested}<p role="status">Enviado. Míralo en Telegram.</p>{/if}
			{#if form?.testError}<p class="error" role="alert">{form.testError}</p>{/if}
			<details open={!!form?.connectError}>
				<summary>Cambiar el bot o el chat</summary>
				{@render connect()}
			</details>
		{:else}
			<ol>
				<li>En Telegram, abre <strong>@BotFather</strong>, envía <code>/newbot</code> y copia el token que te da.</li>
				<li>Abre tu bot nuevo y pulsa <strong>Iniciar</strong>.</li>
				<li>Averigua tu número de chat, por ejemplo con <strong>@userinfobot</strong>.</li>
				<li>Pega aquí los dos datos.</li>
			</ol>
			{@render connect()}
		{/if}
		{#if form?.disconnected}<p role="status">Quitados el token y el chat que había guardados aquí.</p>{/if}
	</section>

	{#snippet connect()}
		<form class="connect" method="POST" action="?/connect" {@attach enhance()}>
			<label>
				Token del bot
				<input class="field" type="password" name="token" autocomplete="off" required={data.source !== 'web'} />
			</label>
			<label>
				Número de chat
				<input class="field" name="chat" autocomplete="off" required={data.source !== 'web'} />
			</label>
			<p class="hint">
				{#if data.source === 'web'}Deja vacío lo que no quieras cambiar.{/if}
				Se guardan en el servidor y no se vuelven a mostrar.
			</p>
			<div class="actions">
				<button class="button">{data.source ? 'Guardar cambios' : 'Conectar'}</button>
				{#if form?.connectError}<p class="error" role="alert">{form.connectError}</p>{/if}
			</div>
		</form>
	{/snippet}

	<form method="POST" action="?/save" {@attach enhance(() => async ({ update }) => update({ reset: false }))}>
		<label class="check">
			<input type="checkbox" name="enabled" checked={settings.enabled} />
			<span><strong>Recordarme escribir cada día</strong><br />Una pregunta distinta para ayudarte a recordar algo. Nunca incluye tus notas.</span>
		</label>
		<div class="when">
			<label>Hora <input class="field" type="time" name="time" value={settings.time} required /></label>
			<label>
				Zona horaria
				<select class="field" name="timezone" value={settings.timezone}>
					{#each data.timezones as zone (zone)}<option>{zone}</option>{/each}
				</select>
			</label>
		</div>
		<label class="check">
			<input type="checkbox" name="skipIfWritten" checked={settings.skipIfWritten} />
			<span>No avisar si ese día ya he escrito una nota</span>
		</label>
		<label class="check">
			<input type="checkbox" name="summaries" checked={settings.summaries} />
			<span>Avisar también cuando pueda crear el resumen del mes o del año</span>
		</label>
		<label>
			Dirección del diario <span class="hint">(opcional, para incluir un enlace)</span>
			<input class="field" type="url" name="url" value={settings.url} placeholder="http://192.168.1.20:8420" />
		</label>
		<div>
			<label for="questions">Preguntas, una por línea</label>
			<textarea id="questions" class="field" name="questions" rows="10" required bind:value={questions}></textarea>
			<p class="hint">
				{count === 1 ? '1 pregunta' : `${count} preguntas`}. Van en orden y al terminar vuelven a empezar.
				<button type="button" onclick={() => (questions = QUESTIONS.join('\n'))}>Recuperar las iniciales</button>
			</p>
		</div>
		<label class="check">
			<input type="checkbox" name="newVersions" checked={settings.newVersions} />
			<span>
				<strong>Avisar cuando salga una versión nueva del diario</strong><br />Un mensaje por versión, de 9:00 a 22:00, aunque el
				recordatorio esté apagado.
				{#if !data.canCheck}
					<br />Ahora no llegará ninguno: esta copia está compilada a mano, no tiene número de versión y no puede saber si hay otra más nueva.
				{:else if !data.checksActive}
					<br />Ahora no llegará ninguno: la búsqueda de versiones está apagada en <a href="/ajustes">Ajustes</a>.
				{/if}
			</span>
		</label>
		<div class="actions">
			<button class="button">Guardar ajustes</button>
			{#if form?.saved}<p role="status">Guardado</p>{/if}
			{#if form?.saveError}<p class="error" role="alert">{form.saveError}</p>{/if}
		</div>
	</form>
</main>

<style>
	main {
		max-width: 44rem;
	}
	h1 {
		margin-top: 0.25rem;
	}
	.setup {
		margin-top: 1rem;
		padding: 1rem;
		border-radius: 0.75rem;
		background: var(--sheet);
	}
	.setup h2 {
		font-size: 1.125rem;
	}
	ol {
		margin: 0.5rem 0;
		padding-left: 1.25rem;
	}
	form[action='?/save'],
	.connect {
		display: grid;
		gap: 1rem;
		margin-top: 1.5rem;
	}
	.connect {
		margin-top: 0.75rem;
	}
	.setup p {
		margin-top: 0.5rem;
	}
	.setup > .actions {
		margin-top: 0.75rem;
	}
	summary {
		margin-top: 0.5rem;
		padding-block: 0.625rem;
		cursor: pointer;
	}
	.when {
		display: grid;
		grid-template-columns: 9rem minmax(0, 1fr);
		gap: 0.75rem;
	}
	.field {
		display: block;
		margin-top: 0.25rem;
	}
	textarea {
		line-height: 1.6;
		resize: vertical;
	}
	.hint {
		color: var(--fur);
		font-size: 0.9375rem;
	}
	.hint button {
		min-height: 2.75rem;
		padding: 0;
		border: 0;
		background: none;
		text-decoration: underline;
	}
	.actions {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.5rem 1rem;
	}
</style>
