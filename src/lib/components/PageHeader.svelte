<script lang="ts">
	import type { Snippet } from 'svelte';
	import { page } from '$app/state';
	import { APP_NAME } from '#lib/config.ts';
	/** `scoped` shows the building picker. `note` is only for something people would be caught out by. */
	let { title, scoped = false, note, actions }: { title: string; scoped?: boolean; note?: string; actions?: Snippet } = $props();
</script>

<svelte:head><title>{title} · {APP_NAME}</title></svelte:head>

<header class="page-head">
	<div>
		<h1>{title}</h1>
		{#if note}<p>{note}</p>{/if}
	</div>
	{#if scoped && page.data.buildingOptions?.length}
		<form method="POST" action="/building?back={encodeURIComponent(page.url.pathname + page.url.search)}">
			<select name="building" aria-label="Building" value={page.data.building} onchange={(e) => e.currentTarget.form?.requestSubmit()}>
				{#each page.data.buildingOptions as b (b)}<option value={b}>{b}</option>{/each}
			</select>
			<noscript><button class="btn">Change</button></noscript>
		</form>
	{/if}
	<span class="spacer"></span>
	{#if actions}<div class="acts">{@render actions()}</div>{/if}
</header>

<style>
	.page-head { align-items: center; }
	select { width: auto; max-width: 100%; font-size: var(--type-row); }
	.acts { display: flex; flex-wrap: wrap; gap: 8px; font-size: var(--type-row); }
	@media (max-width: 767px) {
		.page-head { gap: 10px 12px; margin-bottom: 14px; }
		.spacer { display: none; }
	}
</style>
