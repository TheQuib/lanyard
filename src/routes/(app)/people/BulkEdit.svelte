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

<dialog bind:this={dialog} onclose={onclose} aria-labelledby="bulk-title">
	<form method="POST" action="?/bulkEdit" use:enhance={submit}>
		<h2 id="bulk-title">Edit {count.toLocaleString()} {count === 1 ? 'person' : 'people'}</h2>
		<p class="muted">Tick the fields to change. Everything else stays as it is. Leave a ticked field blank to clear it.</p>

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

		{#if error}<p class="err" role="alert">{error}</p>{/if}
		<div class="buttons">
			<button type="button" class="btn" onclick={() => dialog.close()}>Cancel</button>
			<button class="btn primary" disabled={busy || ticked === 0}>{busy ? 'Saving…' : `Change ${count.toLocaleString()} ${count === 1 ? 'person' : 'people'}`}</button>
		</div>
	</form>
</dialog>

<style>
	dialog {
		border: 0;
		border-radius: 14px;
		padding: 0;
		width: min(560px, calc(100vw - 24px));
		max-height: calc(100dvh / var(--content-zoom) - 40px);
		box-shadow: 0 20px 60px rgb(0 0 0 / 0.25);
	}
	dialog::backdrop {
		background: rgb(20 20 20 / 0.4);
	}
	form {
		padding: 22px 24px;
		display: flex;
		flex-direction: column;
		gap: 14px;
	}
	h2 {
		margin: 0;
		font-size: 18px;
	}
	.muted {
		margin: 0;
		color: var(--muted);
		font-size: 13px;
	}
	.rows {
		display: grid;
		grid-template-columns: minmax(140px, auto) 1fr;
		gap: 10px 14px;
		align-items: center;
	}
	.tick {
		display: flex;
		gap: 8px;
		align-items: center;
		font-weight: 600;
		font-size: 14px;
	}
	.tick input {
		width: 18px;
		height: 18px;
		accent-color: var(--accent);
	}
	.rows input:not([type='checkbox']),
	.rows select {
		padding: 8px 10px;
		border: 1px solid var(--input-border);
		border-radius: 8px;
		min-width: 0;
	}
	.rows :disabled {
		background: var(--ground);
		opacity: 0.6;
	}
	.err {
		color: var(--danger);
		margin: 0;
	}
	.buttons {
		display: flex;
		justify-content: flex-end;
		gap: 10px;
	}
	@media (max-width: 480px) {
		.rows {
			grid-template-columns: 1fr;
			gap: 6px;
		}
	}
</style>
