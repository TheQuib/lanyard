<script lang="ts">
	import { enhance } from '$app/forms';
	import PageHeader from '#lib/components/PageHeader.svelte';
	import AdminTabs from '#lib/components/AdminTabs.svelte';
	import { ROLE_LABELS } from '#lib/roles.ts';

	let { data, form } = $props();
	const fmt = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });
	let open = $state<string | null>(null);
</script>

<PageHeader title="Admin" note="Roles come from Microsoft groups and update at each sign-in." />
<AdminTabs />

<section class="card">
	<h2>Users</h2>
	<div class="scroll">
		<table>
			<thead>
				<tr><th>Name</th><th>Email</th><th>Role</th><th>Buildings</th><th>Last sign-in</th></tr>
			</thead>
			<tbody>
				{#each data.users as u (u.id)}
					<tr>
						<td class="strong">{u.name}</td>
						<td>{u.email ?? '—'}</td>
						<td>{ROLE_LABELS[u.role]}</td>
						<td>
							{#if u.role !== 'operator'}
								All
							{:else if open === u.id}
								<form
									method="POST"
									action="?/buildings"
									class="pick"
									use:enhance={() => async ({ update }) => {
										await update({ reset: false });
										open = null;
									}}
								>
									<input type="hidden" name="userId" value={u.id} />
									{#each [...new Set([...data.buildings, ...u.buildings])] as b (b)}
										<label><input type="checkbox" name="building" value={b} checked={u.buildings.includes(b)} /> {b}</label>
									{:else}
										<span class="muted">Import people first. Buildings come from the roster.</span>
									{/each}
									<div class="row">
										<button class="btn primary small">Save</button>
										<button type="button" class="btn small" onclick={() => (open = null)}>Cancel</button>
									</div>
								</form>
							{:else}
								<button class="link" onclick={() => (open = u.id)}>
									{u.buildings.join(', ') || 'None – assign'}
								</button>
								{#if form?.saved === u.id}<span class="saved">Saved</span>{/if}
							{/if}
						</td>
						<td>{u.lastLogin ? fmt.format(new Date(u.lastLogin)) : 'Never'}</td>
					</tr>
				{/each}
			</tbody>
		</table>
	</div>
</section>

<style>
	.card {
		background: var(--surface);
		border-radius: var(--radius-l);
		border: 1px solid var(--border);
		box-shadow: var(--shadow);
		padding: 8px 0;
	}
	h2 {
		font-size: var(--type-lead);
		margin: 8px 16px 4px;
	}
	.scroll {
		overflow-x: auto;
	}
	table {
		width: 100%;
		min-width: 720px;
		border-collapse: collapse;
	}
	th {
		text-align: left;
		font-size: var(--type-small);
		font-weight: 600;
		color: var(--muted);
		padding: 12px 16px;
	}
	td {
		padding: 12px 16px;
		border-top: 1px solid var(--border);
		vertical-align: top;
	}
	.strong {
		font-weight: 600;
	}
	.muted {
		color: var(--muted);
	}
	.link {
		border: 0;
		background: none;
		padding: 0;
		color: var(--brand-ink);
		text-decoration: underline;
		cursor: pointer;
		text-align: left;
	}
	.saved {
		margin-left: 8px;
		color: var(--muted);
		font-size: var(--type-small);
	}
	.pick {
		display: flex;
		flex-direction: column;
		gap: 6px;
	}
	.pick label {
		display: flex;
		gap: 6px;
		align-items: center;
	}
	.pick input {
		accent-color: var(--brand-line);
	}
	.row {
		display: flex;
		gap: 8px;
		margin-top: 4px;
	}
	.btn.small {
		padding: 6px 12px;
		font-size: var(--type-label);
	}
</style>
