<script lang="ts">
	import { notify, notifyError } from '#lib/notify.ts';
	import { goto, invalidateAll } from '$app/navigation';
	import { enhance, type SubmitFunction } from '$app/forms';
	import BulkEdit from './BulkEdit.svelte';
	import { page } from '$app/state';
	import PageHeader from '#lib/components/PageHeader.svelte';
	import Empty from '#lib/components/Empty.svelte';
	import Badge from '#lib/components/Badge.svelte';
	import UploadPhotoButton from '#lib/components/UploadPhotoButton.svelte';
	import { toBadgeData } from '#lib/badge/data.ts';
	import { fullName, gradeOrDept, initials, lastPrintedLabel, typeLabel } from '#lib/people.ts';

	let { data, form } = $props();

	// Selection: ids picked on this page, or everyone matching the filters.
	let picked = $state<Set<string>>(new Set());
	let allMatching = $state(false);
	let editing = $state(false);
	$effect.pre(() => {
		void data.filters;
		picked = new Set();
		allMatching = false;
	});
	const listCols = $derived(data.fields.filter((fl) => fl.showInList));
	/** Checkbox, name, ID, grade, any custom columns, photo. */
	const columns = $derived(['var(--pick)', 'minmax(0, 2.2fr)', 'minmax(0, 1fr)', 'minmax(0, 1fr)', ...listCols.map(() => 'minmax(0, 1fr)'), 'minmax(0, 1fr)'].join(' '));
	const pageIds = $derived(data.results.rows.map((r) => r.id));
	const allOnPage = $derived(pageIds.length > 0 && pageIds.every((id) => picked.has(id)));
	const pickedCount = $derived(allMatching ? data.results.total : picked.size);
	const filterQs = $derived(new URLSearchParams([...page.url.searchParams].filter(([k]) => !['id', 'page'].includes(k))).toString());
	function toggle(id: string) {
		const next = new Set(picked);
		if (next.has(id)) next.delete(id);
		else next.add(id);
		picked = next;
		allMatching = false;
	}
	function togglePage() {
		picked = allOnPage ? new Set() : new Set(pageIds);
		allMatching = false;
	}
	function clearPick() {
		picked = new Set();
		allMatching = false;
	}
	const afterBulk: SubmitFunction = () => async ({ result, update }) => {
		if (result.type === 'success') {
			notify(String(result.data?.bulkDone ?? 'Done.'));
			editing = false;
			clearPick();
			await invalidateAll();
		} else await update({ reset: false });
	};
	$effect(() => {
		if (form?.bulkError) notifyError(String(form.bulkError));
	});

	const f = $derived(data.filters);
	const n = (v: number) => v.toLocaleString();
	let side = $state<'front' | 'back'>('front');
	const twoSided = $derived(!!data.selected?.template.back);
	const shownSide = $derived(twoSided ? side : 'front');

	/** Current URL with some params changed. `null` removes a param. Filters reset paging and selection. */
	function href(changes: Record<string, string | null>, keepPage = false): string {
		const params = new URLSearchParams(page.url.search);
		for (const [k, v] of Object.entries(changes)) {
			if (v === null || v === '') params.delete(k);
			else params.set(k, v);
		}
		if (!keepPage && !('page' in changes)) params.delete('page');
		if (!('id' in changes)) params.delete('id');
		const qs = params.toString();
		return qs ? `?${qs}` : page.url.pathname;
	}

	const nav = (url: string) => goto(url, { reset: false, replace: true });

	let query = $state('');
	$effect.pre(() => {
		query = data.filters.q;
	});
	let timer: ReturnType<typeof setTimeout>;
	function onSearch() {
		clearTimeout(timer);
		timer = setTimeout(() => nav(href({ q: query.trim() })), 250);
	}

	const subtitle = $derived(
		data.noBuildings ? undefined : [page.data.building, `${n(data.counts.total)} people`, data.counts.needsPhoto ? `${n(data.counts.needsPhoto)} need photos` : null]
			.filter(Boolean)
			.join(' · ')
	);
	const first = $derived((f.page - 1) * data.pageSize + 1);
	const last = $derived(Math.min(f.page * data.pageSize, data.results.total));
	const anyFilter = $derived(!!(f.q || f.type || f.grade || f.needsPhoto || f.inactive));
	const selectedId = $derived(data.selected?.person.id);
</script>

<PageHeader title="People" {subtitle}>
	{#snippet actions()}
		{#if data.canImport}<a class="btn" href="/import">Import</a>{/if}
		{#if data.canAdd && data.results.total > 0}
			{@const qs = new URLSearchParams([...page.url.searchParams].filter(([k]) => !['id', 'page'].includes(k)))}
			<a class="btn" href="/print?{qs.size ? qs : 'all=1'}">Print {data.results.total === 1 ? '1 badge' : `${n(data.results.total)} badges`}</a>
		{/if}
		{#if data.canAdd}<a class="btn primary" href="/people/new">Add person</a>{/if}
	{/snippet}
</PageHeader>

{#if data.noBuildings}
	<Empty>You don't have any buildings yet. Ask a Lanyard admin to assign yours.</Empty>
{:else if data.counts.total === 0 && !f.inactive}
	<Empty>
		No people yet.
		{#if data.canImport}<a href="/import">Import people and photos</a> to get started.{/if}
	</Empty>
{:else}
	<div class="layout" style:--pick={data.canBulk ? '22px' : '0px'}>
		<section class="list" data-sveltekit-reset="false" data-sveltekit-replacestate>
			<form class="filters" method="GET" onsubmit={(e) => { e.preventDefault(); nav(href({ q: query.trim() })); }}>
				<label class="search">
					<svg width="16" height="16" viewBox="0 0 24 24" fill="none" style="stroke: var(--muted)" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="M20 20l-4-4" /></svg>
					<span class="sr-only">Search</span>
					<input type="search" name="q" placeholder="Search name, ID or any field" autocomplete="off" bind:value={query} oninput={onSearch} />
				</label>
				<select aria-label="Type" value={f.type ?? ''} onchange={(e) => nav(href({ type: e.currentTarget.value }))}>
					<option value="">All types</option>
					<option value="student">Students</option>
					<option value="staff">Staff</option>
				</select>
				{#if data.counts.grades.length}
					<select aria-label="Grade" value={f.grade ?? ''} onchange={(e) => nav(href({ grade: e.currentTarget.value }))}>
						<option value="">All grades</option>
						{#each data.counts.grades as g (g)}<option value={g}>Grade {g}</option>{/each}
					</select>
				{/if}
				<a class="chip" class:on={f.needsPhoto} href={href({ photo: f.needsPhoto ? null : 'missing' })}>
					Needs photo · {n(data.counts.needsPhoto)}
				</a>
				<a class="chip" class:on={f.inactive} href={href({ status: f.inactive ? null : 'inactive' })}>
					Inactive
				</a>
			</form>


			{#if data.canBulk && pickedCount > 0}
				<div class="bulkbar" role="region" aria-label="Selected people">
					<strong>{n(pickedCount)} selected</strong>
					{#if allOnPage && !allMatching && data.results.total > pageIds.length}
						<button class="link" onclick={() => (allMatching = true)}>Select all {n(data.results.total)} matching</button>
					{/if}
					<span class="spacer"></span>
					<button class="btn small" onclick={() => (editing = true)}>Edit fields</button>
					{#if allMatching}
						<a class="btn small" href="/print?{filterQs || 'all=1'}">Print badges</a>
					{:else}
						<form method="POST" action="/print/badges?/batch" target="_blank">
							{#each [...picked] as id (id)}<input type="hidden" name="id" value={id} />{/each}
							<button class="btn small">Print badges</button>
						</form>
					{/if}
					<form method="POST" action="?/bulkActive" use:enhance={afterBulk}>
						{#if allMatching}<input type="hidden" name="all" value="1" /><input type="hidden" name="filters" value={filterQs} />{:else}{#each [...picked] as id (id)}<input type="hidden" name="id" value={id} />{/each}{/if}
						<input type="hidden" name="active" value={f.inactive ? '1' : '0'} />
						<button class="btn small">{f.inactive ? 'Mark active' : 'Mark inactive'}</button>
					</form>
					<button class="btn small ghost" onclick={clearPick}>Clear</button>
				</div>
			{/if}

			<div class="table">
				<div class="inner">
					<div class="grid head" style:--cols={columns}>
						<span class="pick">{#if data.canBulk}<input type="checkbox" aria-label="Select everyone on this page" checked={allOnPage} onchange={togglePage} />{/if}</span>
						<span>Name</span><span class="col-id">ID</span><span class="col-grade">Grade / dept.</span>
						{#each listCols as c (c.id)}<span class="col-extra">{c.name}</span>{/each}
						<span class="col-photo">Photo</span>
					</div>
					{#each data.results.rows as p (p.id)}
						<div
							class="grid row"
							class:selected={p.id === selectedId}
							class:checked={allMatching || picked.has(p.id)}
							style:--cols={columns}
						>
							<span class="pick">{#if data.canBulk}<input type="checkbox" aria-label="Select {fullName(p)}" checked={allMatching || picked.has(p.id)} disabled={allMatching} onchange={() => toggle(p.id)} />{/if}</span>
							<a class="name" href={href({ id: p.id }, true)} aria-current={p.id === selectedId ? 'true' : undefined}>
								{#if p.hasPhoto}
									<img class="avatar" src="/photos/file/{p.photoId}?size=thumb" alt="" loading="lazy" />
								{:else}
									<span class="avatar missing" aria-hidden="true">{initials(p)}</span>
								{/if}
								<span class="who"><strong>{fullName(p)}</strong><small class="wide">{typeLabel(p.type)}</small><small class="narrow">{[p.externalId, gradeOrDept(p)].filter((v) => v && v !== '—').join(' · ')}</small></span>
							</a>
							<span class="num col-id">{p.externalId}</span>
							<span class="col-grade">{gradeOrDept(p)}</span>
							{#each listCols as c (c.id)}<span class="col-extra">{p.customFields[c.name] ?? ''}</span>{/each}
							<span class="col-photo">
								{#if p.hasPhoto}
									<span class="ok"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" aria-hidden="true"><path d="M5 12l5 5L20 7" /></svg>On file</span>
								{:else}
									<span class="needed">Needed</span>
								{/if}
							</span>
						</div>
					{:else}
						<div class="none">
							No one matches.
							{#if anyFilter}<a href="/people">Clear filters</a>{/if}
						</div>
					{/each}
				</div>
				{#if data.results.total > 0}
					<div class="pager">
						<span class="muted">Showing {n(first)}–{n(last)} of {n(data.results.total)}</span>
						<span class="pages">
							{#if f.page > 1}
								<a class="btn small" href={href({ page: String(f.page - 1) })}>Previous</a>
							{:else}<span class="btn small disabled" aria-disabled="true">Previous</span>{/if}
							{#if last < data.results.total}
								<a class="btn small" href={href({ page: String(f.page + 1) })}>Next</a>
							{:else}<span class="btn small disabled" aria-disabled="true">Next</span>{/if}
						</span>
					</div>
				{/if}
			</div>
		</section>

		{#if data.selected}
			{@const s = data.selected}
			<aside class="panel" class:picked={page.url.searchParams.has('id')} aria-label="Selected person">
				<a class="close" href={href({ id: null }, true)} aria-label="Close">
					<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
				</a>
				<div>
					<h2>{fullName(s.person)}</h2>
					<p class="muted">{s.person.externalId} · {typeLabel(s.person.type)}{#if !s.person.active} · Inactive{/if}</p>
				</div>
				<div class="badge-preview" class:landscape={s.template.orientation === 'landscape'}>
					<Badge template={s.template} data={toBadgeData(s.person, data.organization)} side={shownSide} />
				</div>
				{#if twoSided}
					<div class="sides" role="group" aria-label="Badge side">
						<button class:on={side === 'front'} aria-pressed={side === 'front'} onclick={() => (side = 'front')}>Front</button>
						<button class:on={side === 'back'} aria-pressed={side === 'back'} onclick={() => (side = 'back')}>Back</button>
					</div>
				{/if}
				{#if s.canEdit}
					<a class="btn primary" href="/print/badges?ids={s.person.id}" target="_blank" rel="noopener">Print badge</a>
					<div class="panel-actions">
						<a class="btn" href="/photos/capture?id={s.person.id}">{s.person.photoId ? 'Retake photo' : 'Take photo'}</a>
						<UploadPhotoButton personId={s.person.id} />
						<a class="btn edit" href="/people/{s.person.id}/edit">Edit</a>
					</div>
				{/if}
				<dl>
					<dt>Building</dt><dd>{s.person.building ?? '—'}</dd>
					{#if s.person.type === 'student'}<dt>Grade</dt><dd>{s.person.grade ?? '—'}</dd>{/if}
					{#if s.person.type === 'staff' || s.person.title}<dt>Title / dept.</dt><dd>{s.person.title ?? '—'}</dd>{/if}
					{#each data.fields as fl (fl.id)}
						<dt>{fl.name}</dt><dd>{s.person.customFields[fl.name] || '—'}</dd>
					{/each}
					{#if s.lastPrint}<dt>Last printed</dt><dd>{lastPrintedLabel(s.lastPrint.printedAt, null)}</dd>{/if}
				</dl>
			</aside>
		{/if}
	</div>
{/if}

{#if editing}
	<BulkEdit
		count={pickedCount}
		ids={allMatching ? null : [...picked]}
		filters={filterQs}
		fields={data.fields.map((fl) => fl.name)}
		buildings={data.buildings}
		error={form?.bulkError ?? null}
		onclose={() => (editing = false)}
		enhancer={afterBulk}
	/>
{/if}

<style>
	.bulkbar {
		position: sticky;
		top: 0;
		z-index: 5;
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 8px 10px;
		padding: 10px 14px;
		border-radius: 12px;
		background: var(--ink);
		color: var(--surface);
	}
	.bulkbar .btn {
		background: var(--surface);
	}
	.bulkbar .ghost {
		background: transparent;
		color: var(--surface);
		border-color: color-mix(in srgb, var(--surface) 40%, transparent);
	}
	.bulkbar form {
		display: contents;
	}
	.bulkbar .link {
		background: none;
		border: 0;
		color: var(--surface);
		text-decoration: underline;
		cursor: pointer;
		font: inherit;
	}
	.spacer {
		flex: 1;
	}
	.pick {
		display: flex;
		align-items: center;
	}
	.pick input {
		width: 18px;
		height: 18px;
		accent-color: var(--accent);
		margin: 0;
	}
	.row.checked {
		background: var(--ground-2);
	}
	.name {
		color: inherit;
		text-decoration: none;
	}
	.col-extra {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.layout {
		display: flex;
		flex-wrap: wrap;
		gap: 24px;
		align-items: flex-start;
	}
	.list {
		flex: 999 1 560px;
		min-width: 0;
		display: flex;
		flex-direction: column;
		gap: 18px;
	}
	.filters {
		display: flex;
		flex-wrap: wrap;
		gap: 10px;
		align-items: center;
	}
	.search {
		flex: 1 1 260px;
		display: flex;
		align-items: center;
		gap: 8px;
		padding: 0 12px;
		border-radius: 8px;
		border: 1px solid var(--input-border);
		background: var(--surface);
	}
	.search:focus-within {
		outline: 2px solid var(--accent);
		outline-offset: 1px;
	}
	.search input {
		border: 0;
		outline: 0;
		padding: 10px 0;
		flex-grow: 1;
		background: transparent;
		min-width: 0;
	}
	select {
		padding: 10px;
		border-radius: 8px;
		border: 1px solid var(--input-border);
		background: var(--surface);
	}
	.chip {
		padding: 9px 14px;
		border-radius: 999px;
		border: 1px solid var(--input-border);
		background: var(--surface);
		font-weight: 600;
		color: var(--ink);
		text-decoration: none;
		white-space: nowrap;
	}
	.chip.on {
		border-color: var(--accent-edge);
		background: var(--accent-soft);
		color: var(--accent-ink);
	}
	.table {
		background: var(--surface);
		border-radius: 12px;
		box-shadow: 0 0 0 1px var(--border);
		overflow: hidden;
	}
	.inner {
		overflow-x: auto;
	}
	.grid {
		display: grid;
		grid-template-columns: var(--cols);
		gap: 12px;
		padding: 12px 16px;
		min-width: 640px;
		align-items: center;
	}
	.head {
		font-size: 12px;
		font-weight: 600;
		color: var(--muted);
	}
	.row {
		border-top: 1px solid var(--border);
		color: var(--ink);
		text-decoration: none;
		font-size: 13px;
	}
	.row:hover {
		background: var(--surface-hover);
		color: var(--ink);
	}
	.row.selected {
		background: var(--accent-soft);
	}
	.name {
		display: flex;
		align-items: center;
		gap: 12px;
		min-width: 0;
	}
	.avatar {
		width: 34px;
		height: 34px;
		border-radius: 17px;
		background: var(--ground-2);
		overflow: hidden;
		display: flex;
		align-items: flex-end;
		justify-content: center;
		flex-shrink: 0;
	}
	img.avatar {
		object-fit: cover;
	}
	.avatar.missing {
		box-sizing: border-box;
		background: none;
		border: 1.5px dashed var(--gray);
		font-size: 12px;
		font-weight: 700;
		color: var(--muted);
		align-items: center;
	}
	.who {
		display: flex;
		flex-direction: column;
		min-width: 0;
	}
	.who strong {
		font-weight: 600;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.who small {
		font-size: 12px;
		color: var(--muted);
	}
	.num {
		font-variant-numeric: tabular-nums;
	}
	.ok {
		display: inline-flex;
		align-items: center;
		gap: 5px;
		color: var(--ink-2);
	}
	.needed {
		padding: 3px 9px;
		border-radius: 999px;
		background: var(--accent-soft);
		color: var(--accent-ink);
		font-size: 12px;
		font-weight: 600;
	}
	.none {
		border-top: 1px solid var(--border);
		padding: 32px 16px;
		text-align: center;
		color: var(--muted);
	}
	.pager {
		display: flex;
		flex-wrap: wrap;
		gap: 10px;
		justify-content: space-between;
		align-items: center;
		padding: 12px 16px;
		border-top: 1px solid var(--border);
		font-size: 12px;
	}
	.pages {
		display: flex;
		gap: 8px;
	}
	.btn.small {
		padding: 6px 12px;
		font-size: 12px;
		font-weight: 500;
	}
	.btn.disabled {
		opacity: 0.5;
		cursor: default;
	}
	.muted {
		color: var(--muted);
	}
	.panel {
		flex: 1 1 260px;
		max-width: 360px;
		box-sizing: border-box;
		background: var(--surface);
		border-radius: 12px;
		box-shadow: 0 0 0 1px var(--border);
		padding: 20px;
		display: flex;
		flex-direction: column;
		gap: 16px;
		position: sticky;
		top: 20px;
		/* Taller than the window? Scroll inside the panel instead of waiting for the list to end. */
		max-height: calc(100vh / var(--content-zoom) - 40px);
		max-height: calc(100dvh / var(--content-zoom) - 40px);
		overflow-y: auto;
		overscroll-behavior: contain;
	}
	.panel > :global(*) {
		flex-shrink: 0;
	}
	.panel h2 {
		margin: 0;
		font-size: 18px;
		font-weight: 800;
		letter-spacing: -0.01em;
	}
	.panel p {
		margin: 2px 0 0;
		font-size: 13px;
	}
	.badge-preview {
		align-self: center;
		width: 204px;
		border-radius: 10px;
		overflow: hidden;
		box-shadow: 0 0 0 1px var(--border), 0 4px 14px rgb(0 0 0 / 0.08);
	}
	.badge-preview.landscape {
		width: 100%;
		max-width: 420px;
	}
	.sides {
		align-self: center;
		display: flex;
		background: var(--ground);
		border-radius: 8px;
		padding: 3px;
	}
	.sides button {
		border: 0;
		background: none;
		padding: 4px 14px;
		border-radius: 6px;
		font-size: 13px;
		font-weight: 600;
		color: var(--muted);
		cursor: pointer;
	}
	.sides button.on {
		background: var(--surface);
		color: var(--ink);
		box-shadow: 0 1px 2px rgb(0 0 0 / 0.1);
	}
	.panel-actions {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: 10px;
	}
	.panel-actions .edit {
		grid-column: 1 / -1;
	}
	.panel :global(.btn) {
		text-align: center;
		justify-content: center;
	}
	dl {
		margin: 0;
		display: grid;
		grid-template-columns: auto 1fr;
		gap: 8px 16px;
		font-size: 13px;
	}
	dt {
		color: var(--muted);
	}
	dd {
		margin: 0;
		overflow-wrap: anywhere;
	}
	.close,
	.narrow {
		display: none;
	}
	/* Roomy windows: a wider panel with a bigger badge. */
	@media (min-width: 1600px) {
		.panel {
			flex-basis: 360px;
		}
		.badge-preview:not(.landscape) {
			width: 240px;
		}
	}
	@media (min-width: 2200px) {
		.panel {
			flex-basis: 440px;
			max-width: 440px;
		}
		.badge-preview:not(.landscape) {
			width: 280px;
		}
	}
	/* List and panel no longer fit side by side: the panel opens as a sheet when someone is picked. */
	@media (max-width: 1099px) {
		.panel {
			display: none;
		}
		.panel.picked {
			display: flex;
			position: fixed;
			z-index: 25;
			inset: auto 0 0 0;
			top: max(56px, 8vh);
			max-width: none;
			border-radius: 16px 16px 0 0;
			overflow-y: auto;
			padding-bottom: calc(24px + env(safe-area-inset-bottom));
			box-shadow: 0 -10px 40px rgb(0 0 0 / 0.2);
		}
		@media (min-width: 700px) {
			.panel.picked {
				inset: 0 0 0 auto;
				width: 380px;
				border-radius: 0;
			}
		}
		.close {
			display: flex;
			position: absolute;
			right: 12px;
			top: 12px;
			width: 40px;
			height: 40px;
			border-radius: 20px;
			align-items: center;
			justify-content: center;
			color: var(--ink);
			background: var(--ground);
		}
		.panel h2 {
			padding-right: 44px;
		}
	}
	/* Phones: just name, details and photo status. */
	@media (max-width: 699px) {
		.grid {
			grid-template-columns: var(--pick) minmax(0, 1fr) auto;
			min-width: 0;
		}
		.col-id,
		.col-grade,
		.col-extra,
		.wide {
			display: none;
		}
		.narrow {
			display: block;
		}
	}
</style>
