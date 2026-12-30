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
		<a href={t.href} aria-current={page.url.pathname === t.href ? 'page' : undefined}>{t.label}</a>
	{/each}
</nav>
