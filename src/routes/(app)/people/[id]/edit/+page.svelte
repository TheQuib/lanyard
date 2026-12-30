<script lang="ts">
	import { notify, notifyError } from '#lib/notify.ts';
	import { enhance } from '$app/forms';
	import PageHeader from '#lib/components/PageHeader.svelte';
	import PersonForm from '#lib/components/PersonForm.svelte';
	import PhotoViewer from '#lib/components/PhotoViewer.svelte';
	import UploadPhotoButton from '#lib/components/UploadPhotoButton.svelte';

	let { data, form } = $props();
	const fmt = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });
	let viewing = $state<{ id: string; createdAt: number } | null>(null);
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
>
	<section class="photos">
		<div class="head">
			<h2>Photos</h2>
			<div class="head-actions">
				<UploadPhotoButton personId={data.id} small />
				<a class="btn small" href="/photos/capture?id={data.id}">{data.photoId ? 'Retake photo' : 'Take photo'}</a>
			</div>
		</div>
		{#if data.photos.length === 0}
			<p class="muted">No photos yet.</p>
		{:else}
			<ul>
				{#each data.photos as p (p.id)}
					<li class:current={p.id === data.photoId}>
						<button type="button" class="view" aria-label="View photo from {fmt.format(new Date(p.createdAt))}" onclick={() => (viewing = p)}>
							<img src="/photos/file/{p.id}?size=thumb" alt="" loading="lazy" />
						</button>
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
</PersonForm>

{#if viewing}
	<PhotoViewer src="/photos/file/{viewing.id}" alt="Photo of {data.name}" caption={fmt.format(new Date(viewing.createdAt))} onclose={() => (viewing = null)} />
{/if}

<style>
	.photos {
		margin-top: 20px;
		background: var(--surface);
		border-radius: var(--radius-l);
		border: 1px solid var(--border);
		box-shadow: var(--shadow);
		padding: 20px 24px;
		max-width: 640px;
		box-sizing: border-box;
	}
	.head {
		display: flex;
		justify-content: space-between;
		align-items: center;
	}
	.head-actions {
		display: flex;
		gap: 8px;
	}
	h2 {
		margin: 0;
		font-size: var(--type-lead);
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
	.view {
		padding: 0;
		border: 0;
		border-radius: var(--radius);
		background: none;
		line-height: 0;
		cursor: zoom-in;
	}
	.view:focus-visible {
		outline-offset: 5px;
	}
	img {
		width: 96px;
		height: 120px;
		object-fit: cover;
		border-radius: var(--radius);
		background: var(--bg);
		outline: 1px solid var(--border);
	}
	li.current img {
		outline: 3px solid var(--brand-line);
	}
	.tag {
		font-size: var(--type-small);
		font-weight: 600;
		color: var(--brand-ink);
		padding: 4px 0;
	}
	.btn.small {
		padding: 5px 10px;
		font-size: var(--type-small);
	}
	.muted {
		color: var(--muted);
		margin: 8px 0 0;
	}
	.small {
		font-size: var(--type-count);
		margin: 0;
		text-align: center;
	}
</style>
