<script lang="ts">
	import { notify, notifyError } from '#lib/notify.ts';
	import { enhance } from '$app/forms';
	import PageHeader from '#lib/components/PageHeader.svelte';
	import AdminTabs from '#lib/components/AdminTabs.svelte';

	let { data, form } = $props();
	let editing = $state<string | null>(null);
	let dragId = $state<string | null>(null);
	let order = $derived(data.fields.map((f) => f.id));
	let reorderForm = $state<HTMLFormElement>();
	const n = (v: number) => v.toLocaleString();

	function move(id: string, to: number) {
		const list = order.filter((x) => x !== id);
		list.splice(Math.max(0, Math.min(to, list.length)), 0, id);
		order = list;
		queueMicrotask(() => reorderForm?.requestSubmit());
	}
	const byId = $derived(new Map(data.fields.map((f) => [f.id, f])));
	// Action results show as toasts.
	$effect(() => {
		if (form && 'ok' in form) notify(String(form.ok));
		if (form && 'error' in form) notifyError(String(form.error));
	});
</script>

<PageHeader title="Admin" />
<AdminTabs />


<section class="card">
	<form method="POST" action="?/add" class="add" use:enhance>
		<input name="name" placeholder="New field, e.g. Homeroom, Bus, Locker" maxlength="40" aria-label="New field name" required />
		<button class="btn primary">Add field</button>
	</form>

	{#if order.length === 0}
		<p class="muted">No custom fields yet. Imports add one for each extra column you keep.</p>
	{:else}
		<ul>
			{#each order as id, i (id)}
				{@const f = byId.get(id)!}
				<li
					draggable="true"
					class:dragging={dragId === id}
					ondragstart={(e) => { dragId = id; e.dataTransfer?.setData('text/plain', id); }}
					ondragend={() => (dragId = null)}
					ondragover={(e) => e.preventDefault()}
					ondrop={(e) => { e.preventDefault(); if (dragId && dragId !== id) move(dragId, i); dragId = null; }}
				>
					<span class="grip" aria-hidden="true">⋮⋮</span>
					{#if editing === id}
						<form method="POST" action="?/rename" class="rename" use:enhance={() => async ({ update }) => { await update(); editing = null; }}>
							<input type="hidden" name="id" value={id} />
							<!-- svelte-ignore a11y_autofocus -->
							<input name="name" value={f.name} maxlength="40" aria-label="Field name" autofocus />
							<button class="btn small primary">Save</button>
							<button type="button" class="btn small" onclick={() => (editing = null)}>Cancel</button>
						</form>
					{:else}
						<span class="name">{f.name}</span>
						<span class="muted small">{f.used ? `${n(f.used)} ${f.used === 1 ? 'person' : 'people'}` : 'Not used yet'}</span>
					{/if}
					<form method="POST" action="?/toggleList" use:enhance class="toggle">
						<input type="hidden" name="id" value={id} />
						<label><input type="checkbox" name="show" checked={f.showInList} onchange={(e) => e.currentTarget.form?.requestSubmit()} /> Column in People list</label>
					</form>
					<div class="actions">
						<button class="btn small" aria-label="Move {f.name} up" disabled={i === 0} onclick={() => move(id, i - 1)}>↑</button>
						<button class="btn small" aria-label="Move {f.name} down" disabled={i === order.length - 1} onclick={() => move(id, i + 1)}>↓</button>
						<button class="btn small" onclick={() => (editing = id)}>Rename</button>
						<form method="POST" action="?/remove" use:enhance={({ cancel }) => { if (!confirm(`Delete ${f.name}? ${f.used ? `It will be removed from ${n(f.used)} ${f.used === 1 ? 'person' : 'people'}.` : ''}`)) cancel(); }}>
							<input type="hidden" name="id" value={id} />
							<button class="btn small danger">Delete</button>
						</form>
					</div>
				</li>
			{/each}
		</ul>
		<form method="POST" action="?/reorder" bind:this={reorderForm} use:enhance hidden>
			{#each order as id (id)}<input type="hidden" name="id" value={id} />{/each}
		</form>
	{/if}
	<p class="muted small">Fields show on every person's page and in the person editor, can be filled in from imports and bulk edit, and can be placed on badges in the template designer. Drag to reorder.</p>
</section>

<style>
	.card {
		max-width: 820px;
		background: var(--surface);
		border-radius: var(--radius-l);
		border: 1px solid var(--border);
		box-shadow: var(--shadow);
		padding: 18px 20px;
		display: flex;
		flex-direction: column;
		gap: 12px;
	}
	.add {
		display: flex;
		gap: 10px;
		flex-wrap: wrap;
	}
	.add input,
	.rename input[name='name'] {
		flex: 1 1 220px;
		padding: 9px 12px;
		border: 1px solid var(--border-control);
		border-radius: var(--radius);
	}
	ul {
		list-style: none;
		margin: 0;
		padding: 0;
	}
	li {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 8px 14px;
		padding: 10px 4px;
		border-top: 1px solid var(--border);
		background: var(--surface);
	}
	li.dragging {
		opacity: 0.4;
	}
	.grip {
		cursor: grab;
		color: var(--border-control);
		letter-spacing: -2px;
	}
	.name {
		font-weight: 600;
	}
	.rename {
		display: flex;
		gap: 6px;
		flex: 1 1 260px;
	}
	.toggle {
		margin-left: auto;
	}
	.toggle label {
		display: flex;
		align-items: center;
		gap: 6px;
		font-size: var(--type-label);
	}
	.toggle input {
		accent-color: var(--brand-line);
	}
	.actions {
		margin-top: 0;
		display: flex;
		gap: 6px;
	}
	.btn.small {
		padding: 5px 10px;
		font-size: var(--type-small);
	}
	.danger {
		color: var(--danger);
	}
	.muted {
		color: var(--muted);
		margin: 0;
	}
	.small {
		font-size: var(--type-small);
	}
</style>
