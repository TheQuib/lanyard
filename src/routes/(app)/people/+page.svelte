<script lang="ts">
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import PageHeader from '#lib/components/PageHeader.svelte';
	import Empty from '#lib/components/Empty.svelte';
	import Badge from '#lib/components/Badge.svelte';
	import { toBadgeData } from '#lib/badge/data.ts';
	import { fullName, gradeOrDept, initials, lastPrintedLabel, typeLabel } from '#lib/people.ts';

	let { data } = $props();

	const f = $derived(data.filters);
	const n = (v: number) => v.toLocaleString();
	let side = $state<'front' | 'back'>('front');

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
	const anyFilter = $derived(!!(f.q || f.type || f.grade || f.needsPhoto || f.notPrinted || f.inactive));
	const selectedId = $derived(data.selected?.person.id);
</script>

<PageHeader title="People" {subtitle}>
	{#snippet actions()}
		{#if data.canImport}<a class="btn" href="/people/import">Import CSV</a>{/if}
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
		{#if data.canImport}<a href="/people/import">Import a CSV</a> to get started.{/if}
	</Empty>
{:else}
	<div class="layout">
		<section class="list" data-sveltekit-reset="false" data-sveltekit-replacestate>
			<form class="filters" method="GET" onsubmit={(e) => { e.preventDefault(); nav(href({ q: query.trim() })); }}>
				<label class="search">
					<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#5d5e60" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="M20 20l-4-4" /></svg>
					<span class="sr-only">Search</span>
					<input type="search" name="q" placeholder="Search name or ID" autocomplete="off" bind:value={query} oninput={onSearch} />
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
				<a class="chip" class:on={f.notPrinted} href={href({ printed: f.notPrinted ? null : 'no' })}>
					Not printed · {n(data.counts.notPrinted)}
				</a>
				<a class="chip" class:on={f.inactive} href={href({ status: f.inactive ? null : 'inactive' })}>
					Inactive
				</a>
			</form>

			<div class="table">
				<div class="inner">
					<div class="grid head">
						<span>Name</span><span>ID</span><span>Grade / dept.</span><span>Photo</span><span>Last printed</span>
					</div>
					{#each data.results.rows as p (p.id)}
						<a
							class="grid row"
							class:selected={p.id === selectedId}
							href={href({ id: p.id }, true)}
							aria-current={p.id === selectedId ? 'true' : undefined}
						>
							<span class="name">
								{#if p.hasPhoto}
									<img class="avatar" src="/photos/file/{p.photoId}?size=thumb" alt="" loading="lazy" />
								{:else}
									<span class="avatar missing" aria-hidden="true">{initials(p)}</span>
								{/if}
								<span class="who"><strong>{fullName(p)}</strong><small>{typeLabel(p.type)}</small></span>
							</span>
							<span class="num">{p.externalId}</span>
							<span>{gradeOrDept(p)}</span>
							<span>
								{#if p.hasPhoto}
									<span class="ok"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" aria-hidden="true"><path d="M5 12l5 5L20 7" /></svg>On file</span>
								{:else}
									<span class="needed">Needed</span>
								{/if}
							</span>
							<span>{lastPrintedLabel(p.lastPrintedAt, p.lastReason)}</span>
						</a>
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
			<aside class="panel" aria-label="Selected person">
				<div>
					<h2>{fullName(s.person)}</h2>
					<p class="muted">{s.person.externalId} · {typeLabel(s.person.type)}{#if !s.person.active} · Inactive{/if}</p>
				</div>
				<div class="badge-preview">
					<Badge template={s.template} data={toBadgeData(s.person)} {side} />
				</div>
				<div class="sides" role="group" aria-label="Badge side">
					<button class:on={side === 'front'} aria-pressed={side === 'front'} onclick={() => (side = 'front')}>Front</button>
					<button class:on={side === 'back'} aria-pressed={side === 'back'} onclick={() => (side = 'back')}>Back</button>
				</div>
				{#if s.canEdit}
					<a class="btn primary" href="/print/badges?ids={s.person.id}" target="_blank" rel="noopener">Print badge</a>
					<div class="panel-actions">
						<a class="btn" href="/photos/capture?id={s.person.id}">{s.person.photoId ? 'Retake photo' : 'Take photo'}</a>
						<a class="btn" href="/people/{s.person.id}/edit">Edit</a>
					</div>
				{/if}
				<dl>
					<dt>Building</dt><dd>{s.person.building ?? '—'}</dd>
					<dt>{s.person.type === 'student' ? 'Grade' : 'Title / dept.'}</dt><dd>{s.person.type === 'student' ? (s.person.grade ?? '—') : (s.person.title ?? '—')}</dd>
					<dt>Last printed</dt><dd>{lastPrintedLabel(s.lastPrint?.printedAt ?? null, s.lastPrint?.reason ?? null)}</dd>
					{#each Object.entries(s.person.customFields) as [k, v] (k)}
						<dt>{k}</dt><dd>{v}</dd>
					{/each}
				</dl>
			</aside>
		{/if}
	</div>
{/if}

<style>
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
		background: #fff;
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
		background: #fff;
	}
	.chip {
		padding: 9px 14px;
		border-radius: 999px;
		border: 1px solid var(--input-border);
		background: #fff;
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
		background: #fff;
		border-radius: 12px;
		box-shadow: 0 0 0 1px var(--border);
		overflow: hidden;
	}
	.inner {
		overflow-x: auto;
	}
	.grid {
		display: grid;
		grid-template-columns: minmax(0, 2.2fr) minmax(0, 1fr) minmax(0, 1fr) minmax(0, 1fr) minmax(0, 1fr);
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
		background: #faf9f7;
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
		background: #e9e5dd;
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
		background: #fff;
		border-radius: 12px;
		box-shadow: 0 0 0 1px var(--border);
		padding: 20px;
		display: flex;
		flex-direction: column;
		gap: 16px;
		position: sticky;
		top: 20px;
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
		background: #fff;
		color: var(--ink);
		box-shadow: 0 1px 2px rgb(0 0 0 / 0.1);
	}
	.panel-actions {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: 10px;
	}
	.panel .btn {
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
	@media (max-width: 900px) {
		.panel {
			position: static;
			max-width: none;
		}
	}
</style>
