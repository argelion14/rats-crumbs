<script lang="ts">
	import favicon from '#lib/assets/favicon.svg';
	import type { Snippet } from 'svelte';

	let { intro, message, button, children }: { intro: string; message?: string; button: string; children: Snippet } =
		$props();
</script>

<main>
	<img src={favicon} alt="" width="72" height="72" />
	<h1>Rat's Crumbs</h1>
	<p>{intro}</p>
	<form method="POST">
		{@render children()}
		{#if message}<p class="error" role="alert">{message}</p>{/if}
		<button class="button">{button}</button>
	</form>
</main>

<style>
	main {
		width: min(100% - 2rem, 22rem);
		margin: 0 auto;
		padding: max(3rem, 16vh) 0 3rem;
	}
	h1 {
		margin: 0.5rem 0;
	}
	form {
		display: grid;
		gap: 1rem;
		margin-top: 1.5rem;
	}
</style>
