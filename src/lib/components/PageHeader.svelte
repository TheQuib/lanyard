<script lang="ts">
	import type { Snippet } from 'svelte';
	import { APP_NAME } from '#lib/config.ts';
	let { title, subtitle, actions }: { title: string; subtitle?: string; actions?: Snippet } = $props();
</script>

<svelte:head><title>{title} · {APP_NAME}</title></svelte:head>

<header>
	<div>
		<h1>{title}</h1>
		{#if subtitle}<p>{subtitle}</p>{/if}
	</div>
	{#if actions}<div class="actions">{@render actions()}</div>{/if}
</header>

<style>
	header {
		display: flex;
		flex-wrap: wrap;
		gap: 16px;
		align-items: flex-end;
		justify-content: space-between;
		margin-bottom: 18px;
	}
	p {
		margin: 4px 0 0;
		color: var(--muted);
	}
	.actions {
		display: flex;
		flex-wrap: wrap;
		gap: 10px;
	}
	@media (max-width: 600px) {
		header :global(h1) {
			font-size: 24px;
		}
		.actions :global(.btn) {
			padding: 8px 12px;
			font-size: 13px;
		}
	}
</style>
