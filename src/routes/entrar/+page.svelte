<script lang="ts">
	import Door from '#lib/components/Door.svelte';
	import type { PageProps } from './$types';

	let { form }: PageProps = $props();
</script>

<Door intro="Las migas de cada día." message={form?.message} button="Entrar">
	<label>
		Contraseña
		<input class="field" type="password" name="password" autocomplete="current-password" required />
	</label>
</Door>
