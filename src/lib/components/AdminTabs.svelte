<script lang="ts">
	import { page } from '$app/state';
	const tabs = [
		{ href: '/admin', label: 'Users' },
		{ href: '/admin/organization', label: 'Organization' },
		{ href: '/admin/buildings', label: 'Buildings' },
		{ href: '/admin/fields', label: 'Fields' },
		{ href: '/admin/audit', label: 'Audit log' },
		{ href: '/admin/backup', label: 'Backup' }
	];
</script>

<nav class="tabs" aria-label="Admin sections">
	{#each tabs as t (t.href)}
		<a href={t.href} class:on={page.url.pathname === t.href} aria-current={page.url.pathname === t.href ? 'page' : undefined}>{t.label}</a>
	{/each}
</nav>

<style>
	.tabs {
		display: flex;
		gap: 4px;
		border-bottom: 1px solid var(--border);
		margin-bottom: 20px;
		overflow-x: auto;
	}
	a {
		padding: 10px 14px;
		color: var(--muted);
		text-decoration: none;
		font-weight: 600;
		border-bottom: 2px solid transparent;
		margin-bottom: -1px;
		white-space: nowrap;
	}
	a:hover {
		color: var(--ink);
	}
	a.on {
		color: var(--ink);
		border-bottom-color: var(--accent);
	}
</style>
