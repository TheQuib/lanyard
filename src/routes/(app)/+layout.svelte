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
	let shown = $state<string | null>(null);
	let timer: ReturnType<typeof setTimeout>;
	const over = (e: PointerEvent, k: string | null) => {
		if (e.pointerType !== 'mouse') return;
		clearTimeout(timer);
		timer = setTimeout(() => (shown = k), k ? 80 : 120);
	};
	function onKey(e: KeyboardEvent) {
		if (e.key !== 'Escape') return;
		// Back to the button, if the focus was in the account menu.
		if (menuOpen) document.activeElement?.closest('.account')?.querySelector<HTMLElement>(':scope > button')?.focus();
		menuOpen = false;
		shown = null;
	}
	const main = $derived(visible.filter((i) => i.href !== '/admin'));
	const foot = $derived(visible.filter((i) => i.href === '/admin'));

	afterNavigate(() => ((menuOpen = false), (shown = null)));

	const isActive = (href: string) =>
		page.url.pathname === href || page.url.pathname.startsWith(href + '/');
</script>

<svelte:window onkeydown={onKey} onclick={(e) => !(e.target as Element).closest('.account') && (menuOpen = false)} />

{#snippet place(item: NavItem)}
	<!-- svelte-ignore a11y_no_static_element_interactions -->
	<div class="rail-item" onpointerenter={(e) => over(e, item.href)} onpointerleave={(e) => over(e, null)}>
		<a class="rail-icon" href={item.href} aria-current={isActive(item.href) ? 'page' : undefined} onfocus={(e) => e.currentTarget.matches(':focus-visible') && (shown = item.href)} onblur={() => (shown = null)}>
			<svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">{@html item.icon}</svg>
			<span class="rail-label">{item.label}</span>
		</a>
		<a class="rail-panel rail-name" hidden={shown !== item.href || menuOpen} href={item.href} tabindex="-1" aria-hidden="true">{item.label}</a>
	</div>
{/snippet}
{#snippet account()}
	<div class="rail-person"><strong>{data.user.name}</strong>{ROLE_LABELS[data.user.role]}</div>
	<div class="rail-group theme"><span>Theme</span><ThemeSwitch theme={data.theme} /></div>
	<div class="rail-group">
		<form method="POST" action="/auth/signout"><button>Sign out</button></form>
	</div>
	<div class="version" title={COMMIT ? `built from ${COMMIT}` : undefined}>Lanyard {VERSION_LABEL}</div>
{/snippet}

<div class="shell">
	<header class="topbar">
		<a class="home" href="/people"><Logo size={28} /><span>{APP_NAME}</span></a>
		<div class="account">
			<button class="who" aria-label="Account" aria-expanded={menuOpen} onclick={() => (menuOpen = !menuOpen)}><span class="avatar">{initials}</span></button>
			{#if menuOpen}<div class="menu rail-list drop">{@render account()}</div>{/if}
		</div>
	</header>

	<div class="rail">
		<a class="rail-brand" href="/people" aria-label={APP_NAME}><Logo size={34} /></a>
		<nav aria-label="Main">{#each main as item (item.href)}{@render place(item)}{/each}</nav>
		<nav class="rail-foot" aria-label="Admin and account">
			{#each foot as item (item.href)}{@render place(item)}{/each}
			<div class="rail-item account">
				<button class="rail-icon" aria-expanded={menuOpen} onclick={() => (menuOpen = !menuOpen)}><span class="avatar">{initials}</span><span class="rail-label">Account</span></button>
				<div class="rail-panel rail-list" hidden={!menuOpen}>{@render account()}</div>
			</div>
		</nav>
	</div>

	<main class="content">
		{@render children()}
	</main>

	<nav class="bottom-bar" aria-label="Main">
		{#each visible as item (item.href)}
			<a href={item.href} aria-current={isActive(item.href) ? 'page' : undefined}>
				<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">{@html item.icon}</svg>
				<span>{item.label}</span>
			</a>
		{/each}
	</nav>
</div>

<style>
	.content { min-width: 0; padding: 24px 28px 40px; zoom: var(--content-zoom); }
	.topbar { display: none; }
	.theme { display: flex; align-items: center; justify-content: space-between; padding-inline: 10px; font-weight: 550; }
	.theme :global(.seg) { width: 108px; }
	.version { padding: 6px 10px 0; color: var(--muted); font-size: var(--type-small); }
	@media (max-width: 767px), (max-width: 1000px) and (max-height: 500px) and (pointer: coarse) {
		.topbar { display: flex; align-items: center; justify-content: space-between; height: 52px; padding: 0 8px 0 16px; background: var(--surface); border-bottom: 1px solid var(--border); position: sticky; top: 0; z-index: 20; }
		.home { display: flex; align-items: center; gap: 10px; color: var(--text); font-weight: 600; text-decoration: none; }
		.account { position: relative; }
		.who { border: 0; background: none; width: 44px; height: 44px; padding: 0; }
		.drop { width: 236px; min-width: 0; }
		.content { padding: 16px 14px 24px; }
	}
</style>
