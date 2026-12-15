<script lang="ts">
	import { COMMIT, VERSION, VERSION_LABEL } from '#lib/version.ts';
	import ThemeSwitch from '#lib/components/ThemeSwitch.svelte';
	import { afterNavigate } from '$app/navigation';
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
			href: '/import',
			label: 'Import',
			role: 'operator',
			icon: '<path d="M12 3v12M7 10l5 5 5-5"/><path d="M4 17v3h16v-3"/>'
		},
		{
			href: '/print',
			label: 'Print',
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
	let menuOpen = $state(false);
	afterNavigate(() => (menuOpen = false));
	const current = $derived(visible.find((i) => isActive(i.href))?.label ?? APP_NAME);

	const isActive = (href: string) =>
		page.url.pathname === href || page.url.pathname.startsWith(href + '/');
</script>

<svelte:window onkeydown={(e) => e.key === 'Escape' && (menuOpen = false)} />

<div class="shell">
	<header class="topbar">
		<button class="menu" aria-label="Menu" aria-expanded={menuOpen} aria-controls="sidebar" onclick={() => (menuOpen = !menuOpen)}>
			<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16" /></svg>
		</button>
		<a class="brand small" href="/people"><Logo /><span>{current}</span></a>
		{#if data.building}<span class="where">{data.building}</span>{/if}
	</header>
	{#if menuOpen}<button class="backdrop" aria-label="Close menu" onclick={() => (menuOpen = false)}></button>{/if}

	<nav class="sidebar" class:open={menuOpen} id="sidebar" aria-label="Main">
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
		<div class="foot">
			<p class="version" title={COMMIT ? `Lanyard ${VERSION}, built from ${COMMIT}` : `Lanyard ${VERSION}`}>Lanyard {VERSION_LABEL}</p>
			<ThemeSwitch theme={data.theme} />
		</div>
	</nav>

	<main class="content">
		{@render children()}
	</main>
</div>

<style>
	.shell {
		min-height: 100dvh;
		display: flex;
	}
	/* Desktop: the sidebar stays put while the page scrolls. */
	.sidebar {
		width: 232px;
		flex-shrink: 0;
		box-sizing: border-box;
		height: 100dvh;
		position: sticky;
		top: 0;
		overflow-y: auto;
		padding: 24px 16px;
		display: flex;
		flex-direction: column;
		gap: 4px;
		border-right: 1px solid var(--border);
		background: var(--sidebar);
	}
	.topbar,
	.backdrop {
		display: none;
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
		background: var(--ground-2);
		color: var(--ink);
	}
	.nav.active {
		background: var(--surface);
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
		background: var(--surface);
		font-size: 14px;
		font-weight: 500;
		color: var(--ink);
	}
	.foot {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 6px 10px;
		margin: 10px 8px 0;
	}
	.foot :global(.seg) {
		width: 96px;
		flex: none;
	}
	.version {
		margin: 0;
		white-space: nowrap;
		font-size: 11px;
		color: var(--muted);
		font-variant-numeric: tabular-nums;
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
		color: var(--surface);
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
		background: var(--ground-2);
		color: var(--ink);
	}
	.content {
		flex: 1;
		min-width: 0;
		box-sizing: border-box;
		padding: 28px 32px;
		zoom: var(--content-zoom);
	}

	/* Tablets and phones: a top bar with a slide-out menu. */
	@media (max-width: 1023px) {
		.shell {
			flex-direction: column;
		}
		.topbar {
			display: flex;
			align-items: center;
			gap: 8px;
			position: sticky;
			top: 0;
			z-index: 20;
			height: 56px;
			padding: 0 12px;
			padding-top: env(safe-area-inset-top);
			background: var(--sidebar);
			border-bottom: 1px solid var(--border);
		}
		.menu {
			border: 0;
			background: none;
			width: 44px;
			height: 44px;
			border-radius: 8px;
			display: flex;
			align-items: center;
			justify-content: center;
			cursor: pointer;
			color: var(--ink);
		}
		.menu:hover {
			background: var(--ground-2);
		}
		.brand.small {
			padding: 0;
			font-size: 17px;
			min-width: 0;
		}
		.brand.small span {
			overflow: hidden;
			text-overflow: ellipsis;
			white-space: nowrap;
		}
		.where {
			margin-left: auto;
			font-size: 13px;
			color: var(--muted);
			white-space: nowrap;
			overflow: hidden;
			text-overflow: ellipsis;
			max-width: 40%;
		}
		.sidebar {
			position: fixed;
			z-index: 40;
			left: 0;
			top: 0;
			width: min(300px, 85vw);
			transform: translateX(-100%);
			transition: transform 0.2s ease;
			box-shadow: none;
			padding-bottom: calc(24px + env(safe-area-inset-bottom));
		}
		.sidebar.open {
			transform: none;
			box-shadow: 0 0 40px rgb(0 0 0 / 0.2);
		}
		.backdrop {
			display: block;
			position: fixed;
			inset: 0;
			z-index: 30;
			border: 0;
			background: rgb(0 0 0 / 0.3);
		}
		.nav {
			padding: 12px;
		}
		.content {
			padding: 20px;
		}
	}
	@media (max-width: 600px) {
		.content {
			padding: 16px 14px;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.sidebar {
			transition: none;
		}
	}
</style>
