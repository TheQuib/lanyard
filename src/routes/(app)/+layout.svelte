<script lang="ts">
	import { page } from '$app/state';
	import { APP_NAME } from '#lib/config.ts';
	import { hasRole, ROLE_LABELS, type Role } from '#lib/roles.ts';
	import Logo from '#lib/components/Logo.svelte';

	let { data, children } = $props();

	type NavItem = { href: string; label: string; icon: string; role: Role };
	const nav: NavItem[] = [
		{
			href: '/people',
			label: 'People',
			role: 'viewer',
			icon: '<circle cx="9" cy="8" r="4"/><path d="M2 21c0-4 3-7 7-7s7 3 7 7"/><path d="M16 4a4 4 0 010 8M22 21c0-3-2-6-5-7"/>'
		},
		{
			href: '/photos',
			label: 'Photos',
			role: 'operator',
			icon: '<path d="M3 8h4l2-3h6l2 3h4v12H3z"/><circle cx="12" cy="13" r="4"/>'
		},
		{
			href: '/print',
			label: 'Print queue',
			role: 'operator',
			icon: '<path d="M6 9V3h12v6"/><rect x="3" y="9" width="18" height="8" rx="2"/><path d="M6 14h12v7H6z"/>'
		},
		{
			href: '/templates',
			label: 'Templates',
			role: 'admin',
			icon: '<rect x="5" y="2" width="14" height="20" rx="2"/><path d="M9 7h6M9 17h6"/>'
		},
		{
			href: '/admin',
			label: 'Admin',
			role: 'admin',
			icon: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M5 19l2-2M17 7l2-2"/>'
		}
	];

	const visible = $derived(nav.filter((item) => hasRole(data.user.role, item.role)));
	const initials = $derived(
		data.user.name
			.split(/\s+/)
			.filter(Boolean)
			.slice(0, 2)
			.map((w) => w[0]!.toUpperCase())
			.join('')
	);
	const isActive = (href: string) =>
		page.url.pathname === href || page.url.pathname.startsWith(href + '/');
</script>

<div class="shell">
	<nav class="sidebar" aria-label="Main">
		<a class="brand" href="/people">
			<Logo />
			<span>{APP_NAME}</span>
		</a>

		{#each visible as item (item.href)}
			<a class="nav" class:active={isActive(item.href)} href={item.href} aria-current={isActive(item.href) ? 'page' : undefined}>
				<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">{@html item.icon}</svg>
				{item.label}
			</a>
		{/each}

		<div class="spacer"></div>

		{#if data.buildings.length > 0}
			<form method="POST" action="/building?back={encodeURIComponent(page.url.pathname + page.url.search)}">
				<label class="building">
					Building
					<select name="building" value={data.building} onchange={(e) => e.currentTarget.form?.requestSubmit()}>
						{#each data.buildings as b (b)}
							<option value={b}>{b}</option>
						{/each}
					</select>
				</label>
				<noscript><button class="btn">Change</button></noscript>
			</form>
		{/if}

		<div class="me">
			<div class="avatar" aria-hidden="true">{initials}</div>
			<div class="who">
				<span class="name">{data.user.name}</span>
				<span class="role">{ROLE_LABELS[data.user.role]}</span>
			</div>
			<form method="POST" action="/auth/signout">
				<button class="signout" title="Sign out">
					<span class="sr-only">Sign out</span>
					<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M15 4h4v16h-4M10 8l-4 4 4 4M6 12h10" /></svg>
				</button>
			</form>
		</div>
	</nav>

	<main class="content">
		{@render children()}
	</main>
</div>

<style>
	.shell {
		min-height: 100vh;
		display: flex;
		flex-wrap: wrap;
	}
	.sidebar {
		flex: 1 1 220px;
		max-width: 240px;
		box-sizing: border-box;
		padding: 24px 16px;
		display: flex;
		flex-direction: column;
		gap: 4px;
		border-right: 1px solid var(--border);
		background: var(--sidebar);
	}
	.brand {
		display: flex;
		align-items: center;
		gap: 10px;
		padding: 0 8px 20px;
		font-size: 18px;
		font-weight: 800;
		letter-spacing: -0.02em;
		color: var(--ink);
		text-decoration: none;
	}
	.nav {
		display: flex;
		align-items: center;
		gap: 10px;
		padding: 10px 12px;
		border-radius: 8px;
		color: var(--ink-2);
		text-decoration: none;
	}
	.nav:hover {
		background: #f1efea;
		color: var(--ink);
	}
	.nav.active {
		background: #fff;
		box-shadow: 0 0 0 1px var(--border);
		color: var(--ink);
		font-weight: 600;
	}
	.spacer {
		flex-grow: 1;
		min-height: 24px;
	}
	.building {
		display: flex;
		flex-direction: column;
		gap: 6px;
		padding: 0 8px;
		font-size: 12px;
		font-weight: 600;
		color: var(--muted);
	}
	.building select {
		padding: 9px 10px;
		border-radius: 8px;
		border: 1px solid var(--input-border);
		background: #fff;
		font-size: 14px;
		font-weight: 500;
		color: var(--ink);
	}
	.me {
		display: flex;
		align-items: center;
		gap: 10px;
		padding: 16px 8px 0;
	}
	.avatar {
		width: 32px;
		height: 32px;
		border-radius: 16px;
		background: var(--ink);
		color: #fff;
		font-size: 12px;
		font-weight: 700;
		display: flex;
		align-items: center;
		justify-content: center;
		flex-shrink: 0;
	}
	.who {
		display: flex;
		flex-direction: column;
		min-width: 0;
		flex-grow: 1;
	}
	.name {
		font-size: 13px;
		font-weight: 600;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.role {
		font-size: 12px;
		color: var(--muted);
	}
	.signout {
		border: 0;
		background: none;
		padding: 6px;
		border-radius: 6px;
		color: var(--muted);
		cursor: pointer;
	}
	.signout:hover {
		background: #f1efea;
		color: var(--ink);
	}
	.content {
		flex: 999 1 560px;
		min-width: 0;
		box-sizing: border-box;
		padding: 28px 32px;
	}
	@media (max-width: 700px) {
		.sidebar {
			max-width: none;
			border-right: 0;
			border-bottom: 1px solid var(--border);
		}
		.content {
			padding: 20px 16px;
		}
	}
</style>
