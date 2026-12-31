<script lang="ts">
	import { page } from '$app/state';
</script>

<main class="page">
	<h1>{page.status === 404 ? 'Aquí no hay nada' : 'Algo ha fallado'}</h1>
	<p>{page.status === 404 ? 'Esta página o esta nota no existe, o se ha borrado.' : 'Vuelve a cargar la página. Si sigue igual, mira los registros del servidor.'}</p>
	<p style="margin-top: 1.5rem"><a class="button" href="/">Volver al diario</a></p>
</main>
