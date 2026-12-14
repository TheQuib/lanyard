<script lang="ts">
	import PageHeader from '#lib/components/PageHeader.svelte';
	import { ROLE_LABELS } from '#lib/roles.ts';

	let { data } = $props();
	const fmt = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });
</script>

<PageHeader title="Admin" subtitle="Roles come from Microsoft groups and update at each sign-in." />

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
						<td>{u.role === 'operator' ? u.buildings.join(', ') || 'None' : 'All'}</td>
						<td>{u.lastLogin ? fmt.format(new Date(u.lastLogin)) : 'Never'}</td>
					</tr>
				{/each}
			</tbody>
		</table>
	</div>
</section>

<style>
	.card {
		background: #fff;
		border-radius: 12px;
		box-shadow: 0 0 0 1px var(--border);
		padding: 8px 0;
	}
	h2 {
		font-size: 16px;
		margin: 8px 16px 4px;
	}
	.scroll {
		overflow-x: auto;
	}
	table {
		width: 100%;
		min-width: 640px;
		border-collapse: collapse;
	}
	th {
		text-align: left;
		font-size: 12px;
		font-weight: 600;
		color: var(--muted);
		padding: 12px 16px;
	}
	td {
		padding: 12px 16px;
		border-top: 1px solid var(--border);
	}
	.strong {
		font-weight: 600;
	}
</style>
