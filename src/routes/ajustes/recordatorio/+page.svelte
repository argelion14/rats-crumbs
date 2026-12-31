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

	{#if !data.ready}
		<div class="setup">
			<h2>Falta conectar Telegram</h2>
			<ol>
				<li>En Telegram, abre <strong>@BotFather</strong>, envía <code>/newbot</code> y copia el token que te da.</li>
				<li>Abre tu bot nuevo y pulsa <strong>Iniciar</strong>.</li>
				<li>Averigua tu número de chat, por ejemplo con <strong>@userinfobot</strong>.</li>
				<li>
					En el servidor, pon <code>TELEGRAM_BOT_TOKEN</code> y <code>TELEGRAM_CHAT_ID</code> en <code>.env</code> y ejecuta
					<code>docker compose up -d</code>.
				</li>
			</ol>
			<p>Mientras tanto puedes guardar estos ajustes.</p>
		</div>
	{:else if data.problem}
		<p class="error" role="alert">El último aviso ha fallado. {data.problem}</p>
	{/if}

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
		<div class="actions">
			<button class="button">Guardar ajustes</button>
			{#if form?.saved}<p role="status">Guardado</p>{/if}
			{#if form?.saveError}<p class="error" role="alert">{form.saveError}</p>{/if}
		</div>
	</form>

	<form
		class="actions test"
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
		<button class="button quiet" disabled={!data.ready || testing}>{testing ? 'Enviando…' : 'Enviar mensaje de prueba'}</button>
		{#if form?.tested}<p role="status">Enviado. Míralo en Telegram.</p>{/if}
		{#if form?.testError}<p class="error" role="alert">{form.testError}</p>{/if}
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
	form {
		display: grid;
		gap: 1rem;
		margin-top: 1.5rem;
	}
	.check {
		display: flex;
		gap: 0.75rem;
	}
	.check input {
		flex: none;
		width: 1.25rem;
		height: 1.25rem;
		margin: 0.125rem 0 0;
		accent-color: var(--tail);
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
	.test {
		padding-top: 1.5rem;
		border-top: 1.5px solid var(--line);
	}
</style>
