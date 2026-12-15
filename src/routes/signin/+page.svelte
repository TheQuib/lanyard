<script lang="ts">
	import { APP_NAME, DISTRICT } from '#lib/config.ts';
	import Logo from '#lib/components/Logo.svelte';

	let { data } = $props();
</script>

<svelte:head><title>Sign in · {APP_NAME}</title></svelte:head>

<main class="wrap">
	<section class="card">
		<div class="brand">
			<Logo size={40} />
			<span>{APP_NAME}</span>
		</div>
		<p class="muted">{DISTRICT.name}</p>

		{#if data.error}
			<p class="notice error" role="alert">{data.error}</p>
		{:else if data.signedOut}
			<p class="notice">Signed out.</p>
		{/if}

		<a class="btn primary wide" href="/auth/login?next={encodeURIComponent(data.next)}">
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
</main>

<style>
	.wrap {
		min-height: 100vh;
		display: grid;
		place-items: center;
		padding: 24px 16px;
		box-sizing: border-box;
	}
	.card {
		width: 100%;
		max-width: 360px;
		background: var(--surface);
		border-radius: 12px;
		box-shadow: 0 0 0 1px var(--border);
		padding: 32px 28px;
		display: flex;
		flex-direction: column;
		gap: 16px;
	}
	.brand {
		display: flex;
		align-items: center;
		gap: 12px;
		font-size: 24px;
		font-weight: 800;
		letter-spacing: -0.02em;
	}
	.muted {
		margin: -8px 0 4px;
		color: var(--muted);
	}
	.notice {
		margin: 0;
		padding: 10px 12px;
		border-radius: 8px;
		background: var(--accent-soft);
		color: var(--accent-ink);
		font-weight: 500;
	}
	.notice.error {
		background: var(--danger-soft);
		color: var(--danger);
	}
	.wide {
		justify-content: center;
	}
	.dev {
		border-top: 1px solid var(--border);
		padding-top: 16px;
	}
	.small {
		font-size: 12px;
		margin: 0 0 8px;
	}
	.row {
		display: flex;
		gap: 8px;
	}
</style>
