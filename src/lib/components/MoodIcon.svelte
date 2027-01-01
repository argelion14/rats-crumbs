<script lang="ts">
	let { mood, size = 24 }: { mood: number; size?: number } = $props();

	// La boca va de la curva hacia abajo a la curva hacia arriba: se distinguen sin color.
	const MOUTHS = [
		'M8 17.500c1.500-3.300 6.500-3.300 8 0',
		'M8.500 16.500c1.500-1.600 5.500-1.600 7 0',
		'M8.500 15.500h7',
		'M8 14.500c1.500 2 6.500 2 8 0',
		'M7.500 13.500h9c-.5 5-8.500 5-9 0z'
	];
</script>

<svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true">
	<circle cx="12" cy="12" r="10" />
	{#if mood === 1}
		<path d="m6.800 8.500 2.700-1.700M17.200 8.500l-2.700-1.700" />
	{/if}
	<path d="M9 10.500v.01M15 10.500v.01" stroke-width="2.500" />
	<path d={MOUTHS[mood - 1]} />
</svg>

<style>
	svg {
		flex: none;
		fill: none;
		stroke: currentColor;
		stroke-width: 1.6;
		stroke-linecap: round;
		stroke-linejoin: round;
	}
</style>
