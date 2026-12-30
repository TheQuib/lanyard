<script lang="ts">
	let { size = 32 }: { size?: number } = $props();
</script>

<span class="logo" style:width="{size}px" style:height="{size}px" aria-hidden="true">
	<svg width={size * 0.56} height={size * 0.56} viewBox="0 0 24 24" fill="none" stroke="var(--on-brand)" stroke-width="2" stroke-linecap="round">
		<path d="M8 2l4 7 4-7" /><rect x="6" y="9" width="12" height="13" rx="2" /><circle cx="12" cy="15" r="2" />
	</svg>
</span>

<style>
	.logo {
		border-radius: var(--radius);
		background: var(--brand);
		display: inline-flex;
		align-items: center;
		justify-content: center;
		flex-shrink: 0;
	}
</style>
