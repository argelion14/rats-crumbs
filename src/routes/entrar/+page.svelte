<script lang="ts">
	import Door from '#lib/components/Door.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
</script>

<Door
	intro={data.adopt
		? 'Ahora se entra con usuario y contraseña. Elige tu nombre de usuario y escribe la contraseña de siempre.'
		: 'Las migas de cada día.'}
	message={form?.message}
	button="Entrar"
>
	<label>
		{data.adopt ? 'Tu nombre de usuario nuevo' : 'Usuario'}
		<input class="field" name="name" value={form?.name ?? ''} autocomplete="username" autocapitalize="none" spellcheck="false" maxlength="30" required />
	</label>
	<label>
		Contraseña
		<input class="field" type="password" name="password" autocomplete="current-password" required />
	</label>
</Door>
