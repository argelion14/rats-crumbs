<script lang="ts">
	import { fullDate, monthCells, monthTitle } from '#lib/dates.ts';
	import type { Entry } from '#lib/types.ts';

	let {
		month,
		today,
		entries,
		previous,
		next
	}: {
		month: string;
		today: string;
		entries: Entry[];
		previous: string | null;
		next: string | null;
	} = $props();

	const SHAPES = [
		'M9 5 18 3l11 5 6 10-4 12-12 6-11-4-5-11z',
		'M14 3 27 6l8 9-2 13-10 7-13-2-7-11 2-12z',
		'M7 9 17 3l12 3 7 12-3 11-14 7-11-5-5-12z',
		'M12 4 24 3l10 8 2 12-8 11-13 2-10-8-2-14z'
	];

	const cells = $derived.by(() => {
		const amounts = new Map<string, number>();
		for (const { day, body, media } of entries)
			amounts.set(day, (amounts.get(day) ?? 0) + 1 + media.length + body.length / 400);
		return monthCells(month).map((day, i) => {
			const amount = day && amounts.get(day);
			return {
				key: day ?? `hueco-${i}`,
				day,
				number: Number(day?.slice(8)),
				// Cuanto más hay ese día, más grande es la miga.
				size: amount ? Math.min(1.05, 0.62 + amount * 0.07) : 0
			};
		});
	});
</script>

<section aria-label="Días con notas">
	<div class="head">
		<h1>{monthTitle(month)}</h1>
		<div class="move">
			{#if previous}<a href="/?mes={previous}" aria-label="Ir a {monthTitle(previous)}"><svg class="chevron" viewBox="0 0 24 24" aria-hidden="true"><path d="m15 5-7 7 7 7" /></svg></a>{/if}
			{#if next}<a href="/?mes={next}" aria-label="Ir a {monthTitle(next)}"><svg class="chevron" viewBox="0 0 24 24" aria-hidden="true"><path d="m9 5 7 7-7 7" /></svg></a>{/if}
		</div>
	</div>
	<ol>
		{#each cells as { key, day, number, size } (key)}
			{#if !day}
				<li aria-hidden="true"></li>
			{:else}
				<li class={{ today: day === today }}>
					{#if size}
						<a href="#dia-{day}" aria-label={fullDate(day)}>
							<svg viewBox="0 0 38 38" aria-hidden="true" style:transform="rotate({number * 47}deg) scale({size})">
								<path d={SHAPES[number % SHAPES.length]} />
							</svg>
							<span>{number}</span>
						</a>
					{:else}
						<span>{number}</span>
					{/if}
				</li>
			{/if}
		{/each}
	</ol>
	{#if month !== today.slice(0, 7)}<a class="back" href="/">Volver a este mes</a>{/if}
</section>

<style>
	.head {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 0.5rem;
		min-height: 2.75rem;
	}
	h1 {
		font-size: 1.5rem;
	}
	.move {
		display: flex;
	}
	.move a {
		display: grid;
		place-items: center;
		width: 2.75rem;
		height: 2.75rem;
	}
	.chevron {
		width: 1.5rem;
		fill: none;
		stroke: currentColor;
		stroke-width: 2.5;
	}
	ol {
		display: grid;
		grid-template-columns: repeat(7, 1fr);
		margin: 0.5rem 0 1rem;
		padding: 0;
		list-style: none;
	}
	li {
		display: grid;
		place-items: center;
		height: 2.75rem;
		color: var(--fur);
		font-variant-numeric: tabular-nums;
	}
	li a {
		position: relative;
		display: grid;
		place-items: center;
		width: 2.75rem;
		height: 2.75rem;
		color: var(--on-crumb);
		font-weight: 650;
		text-decoration: none;
	}
	li svg {
		position: absolute;
		inset: 0;
		fill: var(--crumb);
	}
	li a span {
		position: relative;
	}
	.today span {
		text-decoration: underline;
		text-decoration-thickness: 3px;
		text-underline-offset: 4px;
		text-decoration-color: currentColor;
	}
</style>
