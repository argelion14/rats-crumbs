<script lang="ts">
	import { enhance } from '$app/forms';
	import { invalidateAll } from '$app/navigation';
	import TagChip from '#lib/components/TagChip.svelte';
	import { periodTitle } from '#lib/periods.ts';
	import type { ExportJob } from '#lib/types.ts';
	import { untrack } from 'svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	let scope = $state(untrack(() => (data.asked ? 'resumen' : 'todo')));
	// Se actualiza al cargar la página y, mientras haya algo en marcha, con cada consulta.
	let jobs = $derived(data.jobs);
	const working = (job: ExportJob) => !['ready', 'failed'].includes(job.status);

	$effect(() => {
		if (!jobs.some(working)) return;
		const timer = setTimeout(async () => {
			const response = await fetch('/api/exportaciones').catch(() => null);
			if (response?.ok) jobs = await response.json();
			// Sin sesión hay que volver a entrar; si solo falló la red, se prueba otra vez.
			else if (response?.status === 401) await invalidateAll();
			else jobs = [...jobs];
		}, 1000);
		return () => clearTimeout(timer);
	});

	const megabytes = (bytes: number) =>
		`${(bytes / 1e6).toLocaleString('es-ES', { maximumFractionDigits: 1, minimumFractionDigits: 1 })} MB`;
	function progress(job: ExportJob) {
		if (job.status === 'waiting') return 'En cola';
		return job.status === 'photos' ? `Preparando fotos: ${job.done} de ${job.total}` : 'Componiendo las páginas';
	}
</script>

{#snippet periods(name: string, label: string, list: string[], chosen: string | null = null)}
	<label>
		{label}
		<select class="field" {name} value={chosen ?? list[0]}>
			{#each list as period (period)}<option value={period}>{periodTitle(period)}</option>{/each}
		</select>
	</label>
{/snippet}

<main class="page">
	<h1>Exportar a PDF</h1>
	{#if data.years.length}
		<form class="new" method="POST" action="?/create" {@attach enhance(() => async ({ update }) => update({ reset: false }))}>
			<label>
				Qué exportar
				<select class="field" name="alcance" bind:value={scope}>
					<option value="todo">Todo el diario</option>
					<option value="mes">Un mes</option>
					<option value="ano">Un año</option>
					<option value="rango">Un rango de fechas</option>
					{#if data.summaries.length}<option value="resumen">Un resumen</option>{/if}
				</select>
			</label>
			{#if scope === 'mes'}
				{@render periods('mes', 'Mes', data.months)}
			{:else if scope === 'ano'}
				{@render periods('ano', 'Año', data.years)}
			{:else if scope === 'resumen'}
				{@render periods('resumen', 'Resumen', data.summaries, data.asked)}
			{:else if scope === 'rango'}
				<div class="range">
					<label>Desde <input class="field" type="date" name="desde" required /></label>
					<label>Hasta <input class="field" type="date" name="hasta" required /></label>
				</div>
			{/if}

			{#if data.tags.length}
				<fieldset>
					<legend>Solo notas con alguna de estas etiquetas</legend>
					<div class="tags">
						{#each data.tags as tag (tag.id)}
							<label class="check"><input type="checkbox" name="etiqueta" value={tag.id} /><TagChip {tag} /></label>
						{/each}
					</div>
					<p class="hint">
						Si no marcas ninguna, salen todas las notas.
						{#if scope === 'resumen'}Se aplica a las notas y fotos destacadas; las cifras son de todo el periodo.{/if}
					</p>
				</fieldset>
			{/if}

			<fieldset>
				<legend>Incluir</legend>
				<label class="check"><input type="checkbox" name="fotos" checked /><span>Fotos y miniaturas de los vídeos</span></label>
				<label class="check"><input type="checkbox" name="animo" checked /><span>Estado de ánimo</span></label>
				<label class="check">
					<input type="checkbox" name="ubicaciones" />
					<span>Ubicaciones<br /><span class="hint">Coordenadas de cada foto. Quien reciba el PDF sabrá dónde se hicieron.</span></span>
				</label>
			</fieldset>
			<div class="actions">
				<button class="button">Crear PDF</button>
				{#if form?.message}<p class="error" role="alert">{form.message}</p>{/if}
			</div>
		</form>
	{:else}
		<p>Cuando tengas notas podrás exportarlas aquí. <a href="/">Escribir una nota</a></p>
	{/if}

	{#if jobs.length}
		<h2>PDF creados</h2>
		<ul>
			{#each jobs as job (job.id)}
				<li>
					<div class="about">
						<strong>{job.title}</strong>
						{#if working(job)}
							<p role="status">{progress(job)}</p>
							<progress
								aria-label="Progreso de {job.title}"
								max={job.total || 1}
								value={job.status === 'composing' ? undefined : job.done}
							></progress>
						{:else if job.status === 'failed'}
							<p class="error" role="alert">No se ha podido crear. Prueba con menos fechas o sin fotos.</p>
						{:else}
							<p role="status">Listo. {megabytes(job.size)}</p>
							{#if job.missing}
								<p>{job.missing === 1 ? 'Falta 1 archivo que no se pudo leer' : `Faltan ${job.missing} archivos que no se pudieron leer`} o aún se estaba preparando.</p>
							{/if}
						{/if}
					</div>
					{#if job.status === 'ready'}<a class="button" href="/api/exportaciones/{job.id}" download>Descargar</a>{/if}
					<form method="POST" action="?/delete" {@attach enhance(() => async ({ update }) => update({ reset: false }))}>
						<input type="hidden" name="id" value={job.id} />
						<button class="button quiet" aria-label="{working(job) ? 'Cancelar' : 'Borrar'} {job.title}">{working(job) ? 'Cancelar' : 'Borrar'}</button>
					</form>
				</li>
			{/each}
		</ul>
		<p class="hint">Puedes cerrar esta página mientras se crean. Se borran a las 24 horas o al reiniciar el diario.</p>
	{/if}
</main>

<style>
	main {
		max-width: 44rem;
	}
	.new {
		display: grid;
		gap: 1.25rem;
		margin-top: 1rem;
	}
	.field {
		display: block;
		margin-top: 0.25rem;
	}
	.range {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(9rem, 1fr));
		gap: 0.75rem;
	}
	.range input {
		min-width: 0;
	}
	fieldset {
		min-width: 0;
		margin: 0;
		padding: 0;
		border: 0;
	}
	legend {
		padding: 0;
		font-weight: 600;
	}
	.check {
		align-items: flex-start;
		padding: 0.625rem 0;
	}
	.tags {
		display: flex;
		flex-wrap: wrap;
		gap: 0 1.5rem;
	}
	.hint {
		color: var(--fur);
		font-size: 0.9375rem;
	}
	.actions {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.5rem 1rem;
	}
	h2 {
		margin-top: 2.5rem;
		font-size: 1.25rem;
	}
	ul {
		margin: 0.5rem 0 1rem;
		padding: 0;
		list-style: none;
	}
	li {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.5rem;
		padding: 0.75rem 0;
		border-bottom: 1.5px solid var(--line);
	}
	.about {
		flex: 1 1 16rem;
		min-width: 0;
	}
	progress {
		width: 100%;
		height: 0.5rem;
		accent-color: var(--tail);
	}
</style>
