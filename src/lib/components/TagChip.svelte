<script lang="ts">
	import type { Tag } from '#lib/types.ts';

	let { tag }: { tag: Pick<Tag, 'name' | 'color'> } = $props();
</script>

<!-- El color va en un punto y el nombre en el color del texto: así se lee en todos los temas. -->
<span class="tag"><span class="dot" style:background={tag.color}></span>{tag.name}</span>

<style>
	.tag {
		display: inline-flex;
		align-items: center;
		gap: 0.4rem;
		overflow-wrap: anywhere;
	}
	.dot {
		flex: none;
		width: 0.7rem;
		height: 0.7rem;
		border-radius: 50%;
		box-shadow: 0 0 0 1px var(--fur);
	}
</style>
