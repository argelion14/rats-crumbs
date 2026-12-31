<script lang="ts">
	import '../app.css';
	import favicon from '#lib/assets/favicon.svg';
	import ThemePicker from '#lib/components/ThemePicker.svelte';
	import { noticeOf, noticeText } from '#lib/version.ts';
	import { page } from '$app/state';
	import type { LayoutProps } from './$types';

	let { data, children }: LayoutProps = $props();
	const admin = $derived(data.user?.role === 'admin');
	const current = (path: string) => (page.url.pathname === path ? 'page' : undefined);
</script>

<svelte:head>
	<link rel="icon" href={favicon} />
	<title>Rat's Crumbs</title>
</svelte:head>

{#if data.user}
	<header>
		<a class="brand" href="/"><img src={favicon} alt="" width="28" height="28" />Rat's Crumbs</a>
		<nav aria-label="Principal">
			<a href="/" aria-current={current('/')}>Diario</a>
			<a href="/galeria" aria-current={current('/galeria')}>Fotos y vídeos</a>
			{#if admin}
				<a href="/mapa" aria-current={current('/mapa')}>Mapa</a>
				<a href="/resumenes" aria-current={current('/resumenes')}>Resúmenes</a>
				<a href="/administracion" aria-current={current('/administracion')}>Administración</a>
			{/if}
		</nav>
		<form class="search" action="/buscar" role="search">
			<input
				class="field"
				type="search"
				name="q"
				aria-label="Buscar en las notas"
				placeholder="Buscar en las notas"
				value={page.url.pathname === '/buscar' ? page.url.searchParams.get('q') : ''}
			/>
			{#if page.url.pathname === '/buscar'}
				{#each ['etiqueta', 'animo'] as name (name)}
					{#if page.url.searchParams.get(name)}
						<input type="hidden" {name} value={page.url.searchParams.get(name)} />
					{/if}
				{/each}
			{/if}
		</form>
		{#if admin}
			<a class="settings" href="/ajustes" aria-current={current('/ajustes')}>Ajustes</a>
		{:else}
			<a class="settings" href="/cuenta" aria-current={current('/cuenta')}>Mi cuenta</a>
		{/if}
		<form class="out" method="POST" action="/salir"><button>Salir</button></form>
	</header>
{/if}

{@render children()}

{#if data.user}
	<footer>
		{#if data.version}
			<a href="/acerca" aria-current={current('/acerca')}>
				Rat's Crumbs {data.version.current === 'dev' ? 'dev' : `v${data.version.current}`}
			</a>
			{#if noticeOf(data.version) === 'available'}
				<a class="new" href="/acerca">{noticeText(data.version)}</a>
			{/if}
		{/if}
		<div class="theme"><ThemePicker theme={data.theme} /></div>
	</footer>
{/if}

<style>
	header {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.5rem 1.5rem;
		width: min(100% - 2rem, 70rem);
		margin: 0 auto;
		padding-top: 1rem;
	}
	.brand {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		font-size: 1.25rem;
		font-weight: 750;
		letter-spacing: -0.02em;
		text-decoration: none;
	}
	nav {
		display: flex;
		flex-wrap: wrap;
		gap: 0 1.25rem;
	}
	nav a {
		padding: 0.6rem 0;
		color: var(--fur);
		text-decoration: none;
	}
	.settings {
		padding: 0.6rem 0;
		color: var(--fur);
		text-decoration: none;
	}
	.settings[aria-current],
	nav a[aria-current] {
		color: var(--ink);
		font-weight: 600;
		box-shadow: inset 0 -3px var(--crumb);
	}
	.search {
		flex: 1 1 8rem;
		max-width: 16rem;
		margin-left: auto;
	}
	.out button {
		min-height: 2.75rem;
		padding: 0;
		border: 0;
		background: none;
		color: var(--fur);
	}
	footer {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0 1.5rem;
		width: min(100% - 2rem, 70rem);
		margin: 0 auto;
		padding-bottom: 1rem;
		color: var(--fur);
		font-size: 0.875rem;
	}
	footer a {
		padding: 0.6rem 0;
	}
	.theme {
		margin-left: auto;
	}
	footer .new {
		color: var(--tail);
		font-weight: 600;
	}
	@media (max-width: 60rem) {
		.settings,
		.out {
			order: 1;
		}
		.settings {
			margin-left: auto;
		}
		nav {
			order: 2;
			gap: 0 1rem;
			width: 100%;
		}
		.search {
			order: 3;
			flex: none;
			width: 100%;
			max-width: none;
		}
	}
</style>
