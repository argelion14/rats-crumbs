<script lang="ts">
	import { enhance } from '$app/forms';
	import { noticeOf, noticeText } from '#lib/version.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	const info = $derived(data.info);
	const notice = $derived(noticeOf(info));
	const command = 'docker compose pull && docker compose up -d';

	let checking = $state(false);
	let commandField = $state<HTMLInputElement>();
	let copyLabel = $state('Copiar');

	async function copy() {
		commandField?.select();
		let copied: boolean;
		try {
			await navigator.clipboard.writeText(command);
			copied = true;
		} catch {
			// En la red de casa se entra por http, y ahí el navegador no ofrece navigator.clipboard.
			copied = document.execCommand('copy');
		}
		copyLabel = copied ? 'Copiado' : 'Cópialo a mano';
		setTimeout(() => (copyLabel = 'Copiar'), 2500);
	}
</script>

<main class="page">
	<h1>Acerca de</h1>
	<p class={['notice', { new: notice === 'available' }]} role="status">
		{#if notice === 'available'}
			<a href={info.releaseUrl} target="_blank" rel="noreferrer">{noticeText(info)}</a>
		{:else}
			{noticeText(info)}
		{/if}
	</p>
	{#if info.error && notice !== 'dev'}<p class="detail">{info.error}</p>{/if}

	{#if notice === 'available'}
		<section>
			<label for="command">Para actualizar, ejecuta esto en el servidor, en la carpeta del diario:</label>
			<div class="command">
				<input id="command" class="field" readonly value={command} bind:this={commandField} />
				<button class="button" type="button" onclick={copy} aria-live="polite">{copyLabel}</button>
			</div>
			<p class="detail">
				Si fijaste una versión con <code>VERSION_DIARIO</code>, cámbiala antes en <code>.env</code>.
			</p>
		</section>
	{/if}

	<dl>
		<dt>Versión</dt>
		<dd>{info.current === 'dev' ? 'dev' : `v${info.current}`}</dd>
		<dt>Commit</dt>
		<dd>{data.commit || 'Desconocido'}</dd>
		<dt>Compilación</dt>
		<dd>
			{#if data.built}<time datetime={data.built.iso}>{data.built.text}</time>{:else}Fecha desconocida{/if}
		</dd>
		<dt>Última consulta</dt>
		<dd>
			{#if data.checked}<time datetime={data.checked.iso}>{data.checked.text}</time>
			{:else}{data.checksActive ? 'Todavía ninguna' : 'Desactivada'}{/if}
		</dd>
		{#if data.repo}
			<dt>Código</dt>
			<dd><a href="https://github.com/{data.repo}" target="_blank" rel="noreferrer">{data.repo}</a></dd>
		{/if}
	</dl>

	{#if data.checksActive}
		<form
			method="POST"
			{@attach enhance(() => {
				checking = true;
				return async ({ update }) => {
					await update();
					checking = false;
				};
			})}
		>
			<button class="button quiet" disabled={checking}>{checking ? 'Comprobando…' : 'Comprobar ahora'}</button>
			{#if form?.message}<p class="error" role="alert">{form.message}</p>{/if}
		</form>
	{/if}
</main>

<style>
	main {
		max-width: 44rem;
	}
	.notice {
		margin-top: 0.75rem;
		font-size: 1.125rem;
	}
	.new {
		color: var(--tail);
		font-weight: 600;
	}
	.detail {
		margin-top: 0.5rem;
		color: var(--fur);
	}
	section {
		margin-top: 1.5rem;
	}
	.command {
		display: flex;
		flex-wrap: wrap;
		gap: 0.5rem;
		margin-top: 0.5rem;
	}
	.command input {
		flex: 1 1 18rem;
		width: auto;
		font-family: ui-monospace, monospace;
		font-size: 0.875rem;
	}
	dl {
		display: grid;
		grid-template-columns: auto 1fr;
		gap: 0.5rem 1.5rem;
		margin: 2rem 0;
	}
	dt {
		color: var(--fur);
	}
	dd {
		margin: 0;
		overflow-wrap: anywhere;
	}
	form {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.75rem 1rem;
	}
</style>
