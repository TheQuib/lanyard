<script lang="ts">
	import { page } from '$app/state';
	import PageHeader from '#lib/components/PageHeader.svelte';
	import Empty from '#lib/components/Empty.svelte';
	import BulkPhotoUpload from '#lib/components/BulkPhotoUpload.svelte';

	let { data } = $props();
	let includeAll = $state(false);

	const n = (v: number) => v.toLocaleString();
	const start = (params: Record<string, string>) => {
		const p = new URLSearchParams(params);
		if (includeAll) p.set('all', '1');
		const qs = p.toString();
		return `/photos/capture${qs ? `?${qs}` : ''}`;
	};
	const totalNeeded = $derived(data.needs.grades.reduce((a, g) => a + g.needed, 0) + data.needs.staff.needed);
	const totalPeople = $derived(data.needs.grades.reduce((a, g) => a + g.total, 0) + data.needs.staff.total);
</script>

<PageHeader title="Photos" subtitle={[page.data.building, `${n(totalNeeded)} need photos`].filter(Boolean).join(' · ')} />

{#if data.noBuildings}
	<Empty>You don't have any buildings yet. Ask a Lanyard admin to assign yours.</Empty>
{:else}
	<div class="cols">
		<section class="card">
			<div class="head">
				<h2>Take photos</h2>
				<label class="check"><input type="checkbox" bind:checked={includeAll} /> Include people with photos</label>
			</div>
			<p class="muted">Pick a group. Lanyard works through it in name order.</p>
			<ul>
				{#each data.needs.grades as g (g.grade)}
					<li>
						<span><strong>{g.grade ? `Grade ${g.grade}` : 'No grade'}</strong> <span class="muted">{n(includeAll ? g.total : g.needed)} {includeAll ? 'students' : 'need photos'}</span></span>
						<a class="btn small" href={start(g.grade ? { grade: g.grade, type: 'student' } : { type: 'student' })} class:dim={!includeAll && g.needed === 0}>Start</a>
					</li>
				{/each}
				{#if data.needs.staff.total}
					<li>
						<span><strong>Staff</strong> <span class="muted">{n(includeAll ? data.needs.staff.total : data.needs.staff.needed)} {includeAll ? 'people' : 'need photos'}</span></span>
						<a class="btn small" href={start({ type: 'staff' })} class:dim={!includeAll && data.needs.staff.needed === 0}>Start</a>
					</li>
				{/if}
				<li>
					<span><strong>Everyone</strong> <span class="muted">{n(includeAll ? totalPeople : totalNeeded)} {includeAll ? 'people' : 'need photos'}</span></span>
					<a class="btn small primary" href={start({})}>Start</a>
				</li>
			</ul>
		</section>

		<section class="card">
			<h2>Upload picture-day photos</h2>
			<p class="muted">A zip of photos named by ID, like <code>240318.jpg</code>. Photos are cropped to badge shape and shrunk before upload.</p>
			<BulkPhotoUpload />
		</section>
	</div>
{/if}

<style>
	.cols {
		display: flex;
		flex-wrap: wrap;
		gap: 20px;
		align-items: flex-start;
	}
	.card {
		flex: 1 1 360px;
		max-width: 560px;
		background: #fff;
		border-radius: 12px;
		box-shadow: 0 0 0 1px var(--border);
		padding: 20px;
		display: flex;
		flex-direction: column;
		gap: 10px;
	}
	.head {
		display: flex;
		flex-wrap: wrap;
		justify-content: space-between;
		align-items: center;
		gap: 8px;
	}
	h2 {
		margin: 0;
		font-size: 16px;
	}
	.muted {
		color: var(--muted);
		margin: 0;
	}
	.check {
		display: flex;
		align-items: center;
		gap: 6px;
		font-size: 13px;
	}
	.check input {
		accent-color: var(--accent);
	}
	ul {
		list-style: none;
		margin: 0;
		padding: 0;
	}
	li {
		display: flex;
		justify-content: space-between;
		align-items: center;
		gap: 12px;
		padding: 10px 0;
		border-top: 1px solid var(--border);
	}
	.btn.small {
		padding: 6px 14px;
		font-size: 13px;
	}
	.dim {
		opacity: 0.5;
	}
	code {
		font-size: 12px;
		background: var(--ground);
		padding: 1px 5px;
		border-radius: 4px;
	}
</style>
