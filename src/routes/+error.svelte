<script lang="ts">
	import { page } from '$app/state';
	import { APP_NAME } from '#lib/config.ts';
	import Logo from '#lib/components/Logo.svelte';

	const message = $derived(
		page.status === 404 ? "This page doesn't exist." : (page.error?.message ?? 'Something went wrong. Try again.')
	);
</script>

<svelte:head><title>{APP_NAME}</title></svelte:head>

<main>
	<Logo size={40} />
	<h1>{message}</h1>
	<a class="btn" href="/people">Go to People</a>
</main>

<style>
	main {
		min-height: 100vh;
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: 20px;
		padding: 24px 16px;
		box-sizing: border-box;
		text-align: center;
	}
	h1 {
		font-size: var(--type-title);
	}
</style>
