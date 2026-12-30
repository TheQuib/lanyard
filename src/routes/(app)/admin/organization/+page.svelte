<script lang="ts">
	import { notify, notifyError } from '#lib/notify.ts';
	import { enhance } from '$app/forms';
	import PageHeader from '#lib/components/PageHeader.svelte';
	import AdminTabs from '#lib/components/AdminTabs.svelte';

	let { data, form } = $props();
	// Action results show as toasts.
	$effect(() => {
		if (form && 'ok' in form) notify(String(form.ok));
		if (form && 'error' in form) notifyError(String(form.error));
	});
</script>

<PageHeader title="Admin" subtitle="Who the badges are for." />
<AdminTabs />

<section class="card">
	<form method="POST" use:enhance={() => ({ update }) => update({ reset: false })}>
		<label>Name<input name="name" value={data.names.name} maxlength="80" autocomplete="off" required /></label>
		<label>Short name<input name="shortName" value={data.names.shortName} maxlength="40" autocomplete="off" placeholder="Same as name" /></label>
		<div><button class="btn primary">Save</button></div>
	</form>
	<p class="muted">
		The name shows on the sign-in page. Badges use both names wherever a template has the
		<strong>Organization</strong> or <strong>Organization short name</strong> field. Names typed into a template as plain text
		don't change; edit those under <a href="/templates">Templates</a>.
	</p>
</section>

<style>
	.card {
		max-width: 640px;
		box-sizing: border-box;
		background: var(--surface);
		border-radius: 12px;
		box-shadow: 0 0 0 1px var(--border);
		padding: 20px 24px;
		display: flex;
		flex-direction: column;
		gap: 16px;
	}
	form {
		display: flex;
		flex-direction: column;
		gap: 14px;
	}
	label {
		display: flex;
		flex-direction: column;
		gap: 4px;
		font-size: 12px;
		font-weight: 600;
		color: var(--muted);
	}
	input {
		padding: 9px 12px;
		border: 1px solid var(--input-border);
		border-radius: 8px;
		background: var(--surface);
		font-size: 14px;
		font-weight: 400;
		color: var(--ink);
	}
	.muted {
		margin: 0;
		color: var(--muted);
		font-size: 13px;
	}
</style>
