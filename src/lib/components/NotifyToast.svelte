<script lang="ts">
	import { toast } from 'svelte-sonner';
	import type { NotifyKind } from '#lib/notify.ts';

	let { id, title, body, kind }: { id: string; title: string; body: string | null; kind: NotifyKind } = $props();
</script>

<!-- A toast: icon, title and optional detail, with its own dismiss. Matches desk's notif-toast. -->
<div class="toast {kind}" role={kind === 'error' ? 'alert' : 'status'}>
	<span class="icon" aria-hidden="true">
		{#if kind === 'success'}
			<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12l5 5L20 7" /></svg>
		{:else if kind === 'error'}
			<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><path d="M12 7v6M12 17h.01" /></svg>
		{:else}
			<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><path d="M12 11v6M12 7h.01" /></svg>
		{/if}
	</span>
	<span class="text">
		<span class="title">{title}</span>
		{#if body}<span class="body">{body}</span>{/if}
	</span>
	<button type="button" class="close" aria-label="Dismiss" onclick={() => toast.dismiss(id)}>
		<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
	</button>
</div>

<style>
	.toast {
		display: flex;
		align-items: flex-start;
		gap: 10px;
		width: 356px;
		max-width: 100%;
		box-sizing: border-box;
		padding: 12px 8px 12px 12px;
		background: var(--surface);
		color: var(--ink);
		border: 1px solid var(--border);
		border-radius: 12px;
		box-shadow: 0 10px 30px rgb(0 0 0 / 0.12), 0 2px 6px rgb(0 0 0 / 0.06), 0 0 0 1px var(--border);
		font: 14px/1.4 Inter, system-ui, sans-serif;
	}
	.icon {
		flex: none;
		display: inline-flex;
		align-items: center;
		justify-content: center;
		width: 30px;
		height: 30px;
		border-radius: 50%;
		background: var(--accent-soft);
		color: var(--accent-ink);
	}
	.error .icon {
		background: var(--danger-soft);
		color: var(--danger);
	}
	.icon svg {
		width: 16px;
		height: 16px;
	}
	.text {
		flex: 1;
		min-width: 0;
		display: flex;
		flex-direction: column;
		gap: 2px;
		padding-top: 5px;
	}
	.title {
		font-weight: 600;
	}
	.body {
		color: var(--muted);
		font-size: 13px;
	}
	.close {
		flex: none;
		width: 26px;
		height: 26px;
		padding: 0;
		border: 0;
		border-radius: 6px;
		background: none;
		color: var(--muted);
		display: inline-flex;
		align-items: center;
		justify-content: center;
		cursor: pointer;
	}
	.close:hover {
		background: var(--ground);
		color: var(--ink);
	}
	@media (max-width: 767px) {
		.toast {
			width: 100%;
		}
	}
</style>
