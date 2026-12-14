<script lang="ts">
	import PageHeader from '#lib/components/PageHeader.svelte';
	import AdminTabs from '#lib/components/AdminTabs.svelte';

	let { data } = $props();
	let started = $state(false);
	const n = (v: number) => v.toLocaleString();
</script>

<PageHeader title="Admin" subtitle="Download everything Lanyard stores, to keep somewhere safe." />
<AdminTabs />

<section class="card">
	<h2>Download a backup</h2>
	<p>A zip of the database and every photo: {n(data.people)} people, {n(data.photos)} photos, {n(data.prints)} printed badges, plus templates, users and the audit log.</p>
	<form method="POST" action="/admin/backup/download" onsubmit={() => (started = true)}>
		<button class="btn primary">Download backup</button>
	</form>
	{#if started}<p class="ok" role="status">Your backup is downloading. Large photo collections can take a few minutes.</p>{/if}
	<p class="muted">The zip contains student names and photos. Store it where only district staff can reach it. To restore, see the admin guide: stop Lanyard, replace the data folder with the zip's contents, and start it again.</p>
	<p class="muted">For nightly backups, back up the server's data volume instead. The admin guide has a command for that.</p>
</section>

<style>
	.card {
		max-width: 640px;
		background: #fff;
		border-radius: 12px;
		box-shadow: 0 0 0 1px var(--border);
		padding: 20px 24px;
		display: flex;
		flex-direction: column;
		gap: 12px;
	}
	h2 {
		margin: 0;
		font-size: 16px;
	}
	p {
		margin: 0;
	}
	.muted {
		color: var(--muted);
		font-size: 13px;
	}
	.ok {
		color: var(--accent-ink);
		font-weight: 600;
	}
</style>
