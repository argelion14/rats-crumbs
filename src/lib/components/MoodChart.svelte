<script lang="ts">
	import { fullDate, monthTitle } from '#lib/dates.ts';
	import { MOODS, moodName } from '#lib/moods.ts';
	import { isYear } from '#lib/periods.ts';

	type Point = { at: number; average: number; count: number };
	let { period, points }: { period: string; points: Point[] } = $props();

	const HEIGHT = 190;
	const LEFT = 68;
	const RIGHT = 12;
	let width = $state(640);
	let near = $state<number>();

	const year = $derived(isYear(period));
	const last = $derived(year ? 12 : new Date(Date.UTC(+period.slice(0, 4), +period.slice(5), 0)).getUTCDate());
	const x = (at: number) => LEFT + ((at - 1) / (last - 1)) * (width - LEFT - RIGHT);
	const y = (mood: number) => 12 + (5 - mood) * 36;
	const ticks = $derived(year ? [1, 3, 5, 7, 9, 11] : [1, 8, 15, 22, 29].filter((day) => day <= last));
	const pad = (at: number) => String(at).padStart(2, '0');
	const name = (at: number) => (year ? monthTitle(`${period}-${pad(at)}`) : fullDate(`${period}-${pad(at)}`));
	const short = (at: number) =>
		year ? monthTitle(`${period}-${pad(at)}`).slice(0, 3).toLowerCase() : String(at);
	/** Con varias notas, la media puede caer entre dos niveles: se nombra el más cercano. */
	const level = (average: number) => moodName(Math.round(average));
	const notes = (count: number) => (count === 1 ? '1 nota' : `${count} notas`);
	const active = $derived(points.find((point) => point.at === near));

	function find(event: PointerEvent & { currentTarget: SVGSVGElement }) {
		const at = event.clientX - event.currentTarget.getBoundingClientRect().left;
		near = points.reduce((a, b) => (Math.abs(x(b.at) - at) < Math.abs(x(a.at) - at) ? b : a)).at;
	}
</script>

<div class="chart" bind:clientWidth={width}>
	<svg {width} height={HEIGHT} aria-hidden="true" onpointermove={find} onpointerdown={find} onpointerleave={() => (near = undefined)}>
		{#each MOODS as mood, i (mood)}
			<line class="grid" x1={LEFT} x2={width - RIGHT} y1={y(i + 1)} y2={y(i + 1)} />
			<text x="0" y={y(i + 1) + 4}>{mood}</text>
		{/each}
		{#each ticks as at (at)}<text x={x(at)} y={HEIGHT - 6} text-anchor="middle">{short(at)}</text>{/each}
		{#if active}<line class="cross" x1={x(active.at)} x2={x(active.at)} y1={y(5)} y2={y(1)} />{/if}
		<polyline points={points.map((point) => `${x(point.at)},${y(point.average)}`).join(' ')} />
		{#each points as point (point.at)}
			<circle cx={x(point.at)} cy={y(point.average)} r={point.at === near ? 6 : 4} />
		{/each}
	</svg>
	{#if active}
		<div class="tip" style:left="{Math.min(Math.max(x(active.at), 90), width - 90)}px">
			<strong>{level(active.average)}</strong><br />{name(active.at)}<br />{notes(active.count)}
		</div>
	{/if}
</div>
<details>
	<summary>Ver como tabla</summary>
	<table>
		<thead><tr><th scope="col">{year ? 'Mes' : 'Día'}</th><th scope="col">Estado de ánimo</th><th scope="col">Notas</th></tr></thead>
		<tbody>
			{#each points as point (point.at)}
				<tr><th scope="row">{name(point.at)}</th><td>{level(point.average)}</td><td>{point.count}</td></tr>
			{/each}
		</tbody>
	</table>
</details>

<style>
	.chart {
		position: relative;
		min-width: 0;
	}
	svg {
		display: block;
		touch-action: pan-y;
	}
	text {
		fill: var(--fur);
		font-size: 0.8125rem;
	}
	.grid {
		stroke: var(--line);
	}
	.cross {
		stroke: var(--fur);
	}
	polyline {
		fill: none;
		stroke: var(--tail);
		stroke-width: 2;
		stroke-linejoin: round;
		stroke-linecap: round;
	}
	circle {
		fill: var(--tail);
		stroke: var(--ground);
		stroke-width: 2;
	}
	.tip {
		position: absolute;
		bottom: 100%;
		width: max-content;
		max-width: 11rem;
		padding: 0.5rem 0.75rem;
		border-radius: 0.5rem;
		background: var(--sheet);
		box-shadow: 0 0 0 1.5px var(--line);
		font-size: 0.875rem;
		transform: translateX(-50%);
		pointer-events: none;
	}
	summary {
		min-height: 2.75rem;
		align-content: center;
		color: var(--fur);
		font-size: 0.9375rem;
		cursor: pointer;
	}
	table {
		border-collapse: collapse;
		font-size: 0.9375rem;
	}
	th,
	td {
		padding: 0.375rem 1.25rem 0.375rem 0;
		border-bottom: 1px solid var(--line);
		font-weight: 400;
		text-align: left;
	}
	thead th {
		font-weight: 600;
	}
</style>
