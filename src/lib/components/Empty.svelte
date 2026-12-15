<script lang="ts">
	import type { Snippet } from 'svelte';
	let { children }: { children: Snippet } = $props();
</script>

<div class="empty">{@render children()}</div>

<style>
	.empty {
		background: var(--surface);
		border-radius: 12px;
		box-shadow: 0 0 0 1px var(--border);
		padding: 48px 24px;
		text-align: center;
		color: var(--muted);
	}
</style>
