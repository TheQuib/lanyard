<script lang="ts">
	import { notify, notifyError } from '#lib/notify.ts';
	import { enhance } from '$app/forms';
	import PageHeader from '#lib/components/PageHeader.svelte';
	import PersonForm from '#lib/components/PersonForm.svelte';

	let { data, form } = $props();
	const fmt = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });
	$effect(() => {
		if (form && 'photoError' in form) notifyError(String(form.photoError));
	});
</script>

<PageHeader title="Edit {data.name}" />
<PersonForm
	values={(form && 'values' in form ? form.values : null) ?? data.values}
	errors={form && 'errors' in form ? form.errors : undefined}
	buildings={data.buildings}
	fields={data.fields}
	buildingLocked={data.buildingLocked}
	isNew={false}
	cancelHref="/people?q={encodeURIComponent(data.values.externalId)}"
/>

<section class="photos">
	<div class="head">
		<h2>Photos</h2>
		<a class="btn small" href="/photos/capture?id={data.id}">{data.photoId ? 'Retake photo' : 'Take photo'}</a>
	</div>
	{#if data.photos.length === 0}
		<p class="muted">No photos yet.</p>
	{:else}
		<ul>
			{#each data.photos as p (p.id)}
				<li class:current={p.id === data.photoId}>
					<img src="/photos/file/{p.id}?size=thumb" alt="" loading="lazy" />
					<span class="muted small">{fmt.format(new Date(p.createdAt))}</span>
					{#if p.id === data.photoId}
						<span class="tag">Current</span>
					{:else}
						<form method="POST" action="?/usePhoto" use:enhance>
							<input type="hidden" name="photoId" value={p.id} />
							<button class="btn small">Use this</button>
						</form>
					{/if}
				</li>
			{/each}
		</ul>
	{/if}
</section>

<style>
	.photos {
		margin-top: 20px;
		background: var(--surface);
		border-radius: 12px;
		box-shadow: 0 0 0 1px var(--border);
		padding: 20px 24px;
		max-width: 640px;
		box-sizing: border-box;
	}
	.head {
		display: flex;
		justify-content: space-between;
		align-items: center;
	}
	h2 {
		margin: 0;
		font-size: 16px;
	}
	ul {
		list-style: none;
		margin: 14px 0 0;
		padding: 0;
		display: flex;
		flex-wrap: wrap;
		gap: 16px;
	}
	li {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 6px;
		width: 104px;
	}
	img {
		width: 96px;
		height: 120px;
		object-fit: cover;
		border-radius: 8px;
		background: var(--ground-2);
		outline: 1px solid var(--border);
	}
	li.current img {
		outline: 3px solid var(--accent);
	}
	.tag {
		font-size: 12px;
		font-weight: 600;
		color: var(--accent-ink);
		padding: 4px 0;
	}
	.btn.small {
		padding: 5px 10px;
		font-size: 12px;
	}
	.muted {
		color: var(--muted);
		margin: 8px 0 0;
	}
	.small {
		font-size: 11px;
		margin: 0;
		text-align: center;
	}
</style>
