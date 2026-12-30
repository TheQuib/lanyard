<script lang="ts">
	import { untrack } from 'svelte';
	import { segmented } from '#lib/actions/segmented.ts';
	import { setTheme, type Theme } from '#lib/theme.ts';

	let { theme: initial }: { theme: Theme } = $props();
	let theme = $state<Theme>(untrack(() => initial));
	const OPTIONS: { value: Theme; label: string; icon: string }[] = [
		{ value: 'system', label: 'Match computer', icon: 'M4 5h16v11H4zM9 20h6M12 16v4' },
		{ value: 'light', label: 'Light', icon: 'M12 4V2M12 22v-2M4 12H2M22 12h-2M5.6 5.6 4.2 4.2M19.8 19.8l-1.4-1.4M5.6 18.4l-1.4 1.4M19.8 4.2l-1.4 1.4M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8z' },
		{ value: 'dark', label: 'Dark', icon: 'M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z' }
	];
	function pick(t: Theme) {
		theme = t;
		setTheme(t);
	}
</script>

<div class="seg" role="group" aria-label="Appearance" use:segmented>
	{#each OPTIONS as o (o.value)}
		<button type="button" class:on={theme === o.value} aria-pressed={theme === o.value} title={o.label} onclick={() => pick(o.value)}>
			<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d={o.icon} /></svg>
			<span class="sr-only">{o.label}</span>
		</button>
	{/each}
</div>

<style>
	.seg {
		display: flex;
		background: var(--bg);
		border-radius: var(--radius);
		padding: 2px;
	}
	button {
		flex: 1;
		display: inline-flex;
		align-items: center;
		justify-content: center;
		border: 0;
		background: none;
		padding: 6px 0;
		min-height: 0;
		width: auto;
		border-radius: var(--radius);
		color: var(--muted);
		cursor: pointer;
	}
	button.on {
		color: var(--text);
	}
</style>
