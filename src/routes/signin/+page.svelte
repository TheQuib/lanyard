<script lang="ts">
	import { APP_NAME } from '#lib/config.ts';
	import Logo from '#lib/components/Logo.svelte';

	let { data } = $props();
</script>

<svelte:head><title>Sign in · {APP_NAME}</title></svelte:head>

<main class="auth-page">
	<div class="auth-panel">
	<section class="auth-brand">
		<Logo size={56} />
		<div><h1>{APP_NAME}</h1><p>{data.organization}</p></div>
	</section>
	<section class="auth-form">

		{#if data.error}
			<p class="alert error" role="alert">{data.error}</p>
		{:else if data.signedOut}
			<p class="alert ok">Signed out.</p>
		{/if}

		<a class="btn wide" href="/auth/login?next={encodeURIComponent(data.next)}">
			<svg width="18" height="18" viewBox="0 0 21 21" aria-hidden="true">
				<rect x="1" y="1" width="9" height="9" fill="#f25022" /><rect x="11" y="1" width="9" height="9" fill="#7fba00" />
				<rect x="1" y="11" width="9" height="9" fill="#00a4ef" /><rect x="11" y="11" width="9" height="9" fill="#ffb900" />
			</svg>
			Sign in with Microsoft
		</a>

		{#if data.devSignIn}
			<form method="POST" action="?/dev&next={encodeURIComponent(data.next)}" class="dev">
				<p class="muted small">Development sign-in</p>
				<div class="row">
					<button class="btn" name="role" value="admin">Admin</button>
					<button class="btn" name="role" value="operator">Operator</button>
					<button class="btn" name="role" value="viewer">Viewer</button>
				</div>
			</form>
		{/if}
	</section>
	</div>
</main>

<style>
	.auth-panel { border: 1px solid var(--border); min-height: 440px; }
	.auth-brand :global(.logo) { background: var(--on-brand); color: var(--brand); border-radius: var(--radius-l); }
	.auth-brand :global(.logo svg) { stroke: var(--brand); }
	.alert { margin: 0; }
	.wide { height: 46px; font-weight: 600; }
	.muted { color: var(--muted); font-size: var(--type-label); margin: 0; }
	.dev .row { display: flex; gap: 8px; }
</style>
