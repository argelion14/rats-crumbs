<script lang="ts">
	import Door from '#lib/components/Door.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
</script>

<Door
	intro="Crea la contraseña de tu diario. La pedirá en cada navegador nuevo."
	message={form?.message}
	button="Crear contraseña"
>
	<label>
		Contraseña, de {data.min} caracteres o más
		<input class="field" type="password" name="password" autocomplete="new-password" minlength={data.min} required />
	</label>
	<label>
		Repite la contraseña
		<input class="field" type="password" name="repeat" autocomplete="new-password" required />
	</label>
</Door>
