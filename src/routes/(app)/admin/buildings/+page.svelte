<script lang="ts">
	import { notify, notifyError } from '#lib/notify.ts';
	import { enhance } from '$app/forms';
	import PageHeader from '#lib/components/PageHeader.svelte';
	import AdminTabs from '#lib/components/AdminTabs.svelte';

	let { data, form } = $props();
	let editing = $state<string | null>(null);
	const n = (v: number) => v.toLocaleString();

	$effect(() => {
		if (form && 'ok' in form) notify(String(form.ok));
		if (form && 'error' in form) notifyError(String(form.error));
	});
</script>

<PageHeader title="Admin" />
<AdminTabs />

<section class="card">
	<form method="POST" action="?/add" class="grid add" use:enhance>
		<label>Name<input name="name" placeholder="Jersey Shore Area High School" maxlength="80" required /></label>
		<label>Short name<input name="shortName" placeholder="Jersey Shore HS" maxlength="40" /></label>
		<label>Abbreviation<input name="abbreviation" placeholder="JSHS" maxlength="12" /></label>
		<button class="btn primary">Add building</button>
	</form>

	{#if data.buildings.length === 0}
		<p class="muted">No buildings yet. Add one above.</p>
	{:else}
		<table>
			<thead><tr><th>Name</th><th>Short name</th><th>Abbreviation</th><th>People</th><th></th></tr></thead>
			<tbody>
				{#each data.buildings as b (b.id)}
					{#if editing === b.id}
						<tr class="editing">
							<td colspan="5">
								<form method="POST" action="?/update" class="grid" use:enhance={() => async ({ result, update }) => { await update({ reset: false }); if (result.type === 'success') editing = null; }}>
									<input type="hidden" name="id" value={b.id} />
									<!-- svelte-ignore a11y_autofocus -->
									<label>Name<input name="name" value={b.name} maxlength="80" required autofocus /></label>
									<label>Short name<input name="shortName" value={b.shortName ?? ''} maxlength="40" placeholder={b.name} /></label>
									<label>Abbreviation<input name="abbreviation" value={b.abbreviation ?? ''} maxlength="12" placeholder={b.shortName ?? b.name} /></label>
									<div class="row">
										<button class="btn small primary">Save</button>
										<button type="button" class="btn small" onclick={() => (editing = null)}>Cancel</button>
									</div>
								</form>
								{#if b.people}<p class="muted small">Renaming moves its {n(b.people)} {b.people === 1 ? 'person' : 'people'}, operators and saved import choices to the new name.</p>{/if}
							</td>
						</tr>
					{:else}
						<tr>
							<td class="name">{b.name}</td>
							<td>{#if b.shortName}{b.shortName}{:else}<span class="muted">Same as name</span>{/if}</td>
							<td>{#if b.abbreviation}<code>{b.abbreviation}</code>{:else}<span class="muted">Same as short name</span>{/if}</td>
							<td class="num">{n(b.people)}</td>
							<td class="actions">
								<button class="btn small" onclick={() => (editing = b.id)}>Edit</button>
								<form method="POST" action="?/remove" use:enhance={({ cancel }) => { if (!confirm(`Delete ${b.name}?`)) cancel(); }}>
									<input type="hidden" name="id" value={b.id} />
									<button class="btn small danger" disabled={b.people > 0} title={b.people ? 'Move its people to another building first' : undefined}>Delete</button>
								</form>
							</td>
						</tr>
					{/if}
				{/each}
			</tbody>
		</table>
	{/if}
	<p class="muted small">
		Imports match a building by its name, short name or abbreviation, ignoring case, so a file that says “JSHS” lands in the right place.
		A file with a building that isn't here stops before importing so a typo can't create a new one. Badges can show any of the three names;
		a blank short name or abbreviation falls back to the longer one.
	</p>
</section>

<style>
	.card {
		max-width: 920px;
		background: var(--surface);
		border-radius: var(--radius-l);
		border: 1px solid var(--border);
		box-shadow: var(--shadow);
		padding: 18px 20px;
		display: flex;
		flex-direction: column;
		gap: 14px;
	}
	.grid {
		display: grid;
		grid-template-columns: 2fr 1.4fr 1fr auto;
		gap: 10px;
		align-items: end;
	}
	label {
		display: flex;
		flex-direction: column;
		gap: 4px;
		font-size: var(--type-small);
		font-weight: 600;
		color: var(--muted);
		min-width: 0;
	}
	label input {
		padding: 8px 11px;
		border: 1px solid var(--border-control);
		border-radius: var(--radius);
		font: inherit;
		font-size: var(--type-row);
		font-weight: 400;
		color: var(--text);
	}
	@media (max-width: 720px) {
		td:nth-child(2),
		th:nth-child(2),
		td:nth-child(3):not(:only-child),
		th:nth-child(3) {
			display: none;
		}
		.grid {
			grid-template-columns: 1fr;
		}
	}
	table {
		width: 100%;
		border-collapse: collapse;
		font-size: var(--type-row);
	}
	th {
		text-align: left;
		font-size: var(--type-small);
		color: var(--muted);
		font-weight: 600;
		padding: 6px 8px;
	}
	td {
		padding: 10px 8px;
		border-top: 1px solid var(--border);
		vertical-align: middle;
	}
	tr.editing td {
		background: var(--bg);
	}
	.name {
		font-weight: 600;
	}
	.num {
		font-variant-numeric: tabular-nums;
	}
	.actions {
		display: table-cell;
		text-align: right;
		white-space: nowrap;
	}
	.actions form {
		display: inline-block;
		margin-left: 4px;
	}
	.row {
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
	code {
		font-size: var(--type-label);
	}
</style>
