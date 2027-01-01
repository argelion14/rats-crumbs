<script lang="ts">
	import Door from '#lib/components/Door.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
</script>

<Door intro="Crea tu usuario de administrador." message={form?.message} button="Crear administrador">
	<label>
		Código
		<input class="field" name="code" autocomplete="one-time-code" autocapitalize="characters" spellcheck="false" placeholder="ABCD-1234" required />
	</label>
	<p class="hint">Está en los registros del contenedor. En el servidor, ejecuta <code>docker compose logs diario</code></p>
	<label>
		Nombre de usuario
		<input class="field" name="name" value={form?.name ?? ''} autocomplete="username" autocapitalize="none" spellcheck="false" maxlength="30" required />
	</label>
	<label>
		Contraseña, de {data.min} caracteres o más
		<input class="field" type="password" name="password" autocomplete="new-password" minlength={data.min} required />
	</label>
	<label>
		Repite la contraseña
		<input class="field" type="password" name="repeat" autocomplete="new-password" required />
	</label>
</Door>
