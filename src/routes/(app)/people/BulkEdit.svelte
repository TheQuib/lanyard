<script lang="ts">
	import { enhance, type SubmitFunction } from '$app/forms';

	let {
		count,
		ids,
		filters,
		fields,
		buildings,
		error,
		onclose,
		enhancer
	}: {
		count: number;
		/** Picked ids, or null for everyone matching `filters`. */
		ids: string[] | null;
		filters: string;
		fields: string[];
		buildings: string[];
		error: string | null;
		onclose: () => void;
		enhancer: SubmitFunction;
	} = $props();

	let on = $state<Record<string, boolean>>({});
	let busy = $state(false);
	const ticked = $derived(Object.values(on).filter(Boolean).length);
	let dialog: HTMLDialogElement;
	$effect(() => {
		dialog.showModal();
	});

	const submit: SubmitFunction = (input) => {
		busy = true;
		const after = enhancer(input);
		return async (opts) => {
			busy = false;
			if (typeof after === 'function') await after(opts);
		};
	};
</script>

<dialog class="dialog" bind:this={dialog} onclose={onclose} aria-labelledby="bulk-title">
	<form method="POST" action="?/bulkEdit" use:enhance={submit}>
		<div class="dialog-head">
			<div class="dialog-title"><h2 id="bulk-title">Edit {count.toLocaleString()} {count === 1 ? 'person' : 'people'}</h2></div>
			<button type="button" class="dialog-close" aria-label="Close" onclick={() => dialog.close()}>
				<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
			</button>
		</div>
		<div class="dialog-body">
		<p class="hint">Tick the fields to change. Leave a ticked field blank to clear it.</p>

		{#if ids}{#each ids as id (id)}<input type="hidden" name="id" value={id} />{/each}{:else}<input type="hidden" name="all" value="1" /><input type="hidden" name="filters" value={filters} />{/if}

		<div class="rows">
			{#snippet row(key: string, label: string)}
				<label class="tick"><input type="checkbox" name="change" value={key} bind:checked={on[key]} /> {label}</label>
			{/snippet}

			{@render row('building', 'Building')}
			<select name="building" disabled={!on.building} aria-label="New building">
				<option value="">No building</option>
				{#each buildings as b (b)}<option value={b}>{b}</option>{/each}
			</select>

			{@render row('grade', 'Grade')}
			<input name="grade" disabled={!on.grade} aria-label="New grade" placeholder="e.g. 10, K" />

			{@render row('title', 'Title / department')}
			<input name="title" disabled={!on.title} aria-label="New title" />

			{@render row('type', 'Student or staff')}
			<select name="type" disabled={!on.type} aria-label="New type">
				<option value="student">Student</option>
				<option value="staff">Staff</option>
			</select>

			{#each fields as f (f)}
				{@render row(`custom:${f}`, f)}
				<input name="custom:{f}" disabled={!on[`custom:${f}`]} aria-label="New {f}" />
			{/each}
		</div>

		{#if error}<p class="alert error" role="alert">{error}</p>{/if}
		<div class="dialog-actions">
			<button type="button" class="btn push" onclick={() => dialog.close()}>Cancel</button>
			<button class="btn primary" disabled={busy || ticked === 0}>{busy ? 'Saving…' : `Change ${count.toLocaleString()} ${count === 1 ? 'person' : 'people'}`}</button>
		</div>
		</div>
	</form>
</dialog>

<style>
	@media (min-width: 768px) {
		.dialog {
			width: 560px;
		}
	}
	.hint {
		margin: 0 0 16px;
		font-size: var(--type-label);
	}
	.rows {
		display: grid;
		grid-template-columns: minmax(140px, auto) 1fr;
		gap: 10px 14px;
		align-items: center;
	}
	.tick {
		display: flex;
		gap: 9px;
		align-items: center;
		font-weight: 600;
		font-size: var(--type-row);
	}
	.rows input:not([type='checkbox']),
	.rows select {
		width: 100%;
		padding: 8px 10px;
		border: 1px solid var(--border-control);
		border-radius: var(--radius);
		background: var(--surface);
		font: inherit;
		font-size: var(--type-row);
		color: inherit;
		min-width: 0;
	}
	.rows input:not([type='checkbox']):disabled,
	.rows select:disabled {
		background: var(--bg);
		opacity: 0.6;
	}
	.alert {
		margin: 14px 0 0;
	}
	@media (max-width: 480px) {
		.rows {
			grid-template-columns: 1fr;
			gap: 6px;
		}
	}
</style>
