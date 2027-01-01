<script lang="ts">
	import { enhance } from '$app/forms';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
</script>

<main class="page">
	<h1>Mi cuenta</h1>
	<p>Has entrado como <strong>{data.user?.name}</strong>{data.user?.role === 'admin' ? ', administrador' : ''}.</p>

	<h2>Cambiar la contraseña</h2>
	<form method="POST" {@attach enhance()}>
		<input type="hidden" name="username" value={data.user?.name} autocomplete="username" />
		<label>
			Contraseña actual
			<input class="field" type="password" name="current" autocomplete="current-password" required />
		</label>
		<label>
			Contraseña nueva, de {data.min} caracteres o más
			<input class="field" type="password" name="password" autocomplete="new-password" minlength={data.min} required />
		</label>
		<label>
			Repite la contraseña nueva
			<input class="field" type="password" name="repeat" autocomplete="new-password" required />
		</label>
		{#if form?.message}<p class="error" role="alert">{form.message}</p>{/if}
		{#if form?.saved}<p role="status">Contraseña cambiada. Se ha cerrado la sesión en tus otros navegadores.</p>{/if}
		<button class="button">Cambiar contraseña</button>
	</form>
</main>

<style>
	main {
		max-width: 28rem;
	}
	h2 {
		margin-top: 2rem;
		font-size: 1.25rem;
	}
	form {
		display: grid;
		gap: 1rem;
		margin-top: 0.75rem;
	}
	.field {
		display: block;
		margin-top: 0.25rem;
	}
	.button {
		justify-self: start;
	}
</style>
