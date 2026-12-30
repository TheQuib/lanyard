<script lang="ts">
	import type { Snippet } from 'svelte';
	let { children }: { children: Snippet } = $props();
</script>

<div class="empty">{@render children()}</div>

<style>
	.empty { background: var(--surface); border: 1px solid var(--border); border-radius: var(--radius-l); }
</style>
