<script lang="ts">
	import { onMount } from 'svelte';
	import { goto, invalidateAll } from '$app/navigation';
	import { page } from '$app/state';
	import PageHeader from '#lib/components/PageHeader.svelte';
	import Empty from '#lib/components/Empty.svelte';
	import Badge from '#lib/components/Badge.svelte';
	import PrintSettingsCard from '#lib/components/PrintSettingsCard.svelte';
	import { toBadgeData } from '#lib/badge/data.ts';
	import { fullName, gradeOrDept, lastPrintedLabel } from '#lib/people.ts';

	let { data } = $props();

	const PREVIEWS = 24;
	const f = $derived(data.filters);
	const rows = $derived(data.results.rows);
	let unselected = $state<Record<string, boolean>>({});
	let status = $state<string | null>(null);
	const selected = $derived(rows.filter((r) => !unselected[r.id]));
	const allOn = $derived(selected.length === rows.length && rows.length > 0);
	const n = (v: number) => v.toLocaleString();
	const plural = (v: number, one: string, many: string) => `${n(v)} ${v === 1 ? one : many}`;
	const fmt = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
	const REASON: Record<string, string> = { new: 'New', replacement: 'Replacement', reprint: 'Reprint' };

	function href(changes: Record<string, string | null>) {
		const p = new URLSearchParams(page.url.search);
		if (![...p.keys()].length) p.set('printed', 'no');
		for (const [k, v] of Object.entries(changes)) v ? p.set(k, v) : p.delete(k);
		const qs = p.toString();
		return `/print${qs ? `?${qs}` : '?all=1'}`;
	}

	// Reset the selection whenever the list changes.
	$effect(() => {
		void data.results;
		unselected = {};
	});

	onMount(() => {
		const onMessage = (e: MessageEvent) => {
			if (e.origin === location.origin && e.data?.type === 'lanyard:printed') {
				status = 'Print logged';
				invalidateAll();
			}
		};
		window.addEventListener('message', onMessage);
		return () => window.removeEventListener('message', onMessage);
	});

	function setAll(on: boolean) {
		unselected = on ? {} : Object.fromEntries(rows.map((r) => [r.id, true]));
	}

	const batches = $derived<{ label: string; params: Record<string, string>; count: number | null }[]>([
		{ label: 'Not printed', params: { printed: 'no' }, count: data.counts.notPrinted },
		...data.counts.grades.map((g) => ({ label: `Grade ${g}`, params: { grade: g, type: 'student' }, count: null })),
		{ label: 'Staff', params: { type: 'staff' }, count: null }
	]);
	const isBatch = (p: Record<string, string>) => {
		const cur = new URLSearchParams(page.url.search);
		if (![...cur.keys()].length) cur.set('printed', 'no');
		const keys = [...cur.keys()].filter((k) => k !== 'q' && k !== 'all');
		return keys.length === Object.keys(p).length && Object.entries(p).every(([k, v]) => cur.get(k) === v);
	};
</script>

<PageHeader title="Print queue" subtitle={[page.data.building ? `Badges to print at ${page.data.building}` : 'Badges to print', `${plural(data.results.total, 'person', 'people')}`].join(' · ')} />

{#if data.noBuildings}
	<Empty>You don't have any buildings yet. Ask a Lanyard admin to assign yours.</Empty>
{:else}
	<div class="layout">
		<section class="main">
			<div class="batches" role="group" aria-label="Quick lists">
				{#each batches as b (b.label)}
					<a class="chip" class:on={isBatch(b.params)} href={`/print?${new URLSearchParams(b.params)}`} data-sveltekit-replacestate>{b.label}{#if b.count !== null} <span>· {n(b.count)}</span>{/if}</a>
				{/each}
			</div>
			<form class="filters" onsubmit={(e) => { e.preventDefault(); const q = new FormData(e.currentTarget).get('q'); goto(href({ q: String(q ?? '') || null }), { replace: true, reset: false }); }}>
				<input name="q" type="search" placeholder="Narrow by name or ID" value={f.q} aria-label="Narrow by name or ID" />
				<label class="check"><input type="checkbox" checked={f.notPrinted} onchange={(e) => goto(href({ printed: e.currentTarget.checked ? 'no' : null, all: '1' }), { replace: true })} /> Not printed yet</label>
				<label class="check"><input type="checkbox" checked={f.needsPhoto} onchange={(e) => goto(href({ photo: e.currentTarget.checked ? 'missing' : null, all: '1' }), { replace: true })} /> Needs photo</label>
			</form>

			{#if rows.length === 0}
				<Empty>No one matches. {#if f.notPrinted}Everyone here has a badge.{/if}</Empty>
			{:else}
				<div class="card list">
					<div class="listhead">
						<label class="check"><input type="checkbox" checked={allOn} indeterminate={!allOn && selected.length > 0} onchange={(e) => setAll(e.currentTarget.checked)} /> Select all {n(rows.length)}</label>
						<span class="muted">{data.results.total > rows.length ? `First ${n(rows.length)} of ${n(data.results.total)}. Narrow the list to print the rest.` : `Showing ${n(Math.min(PREVIEWS, rows.length))} of ${n(rows.length)}`}</span>
					</div>
					<div class="grid">
						{#each rows.slice(0, PREVIEWS) as r (r.id)}
							<label class="tile" class:off={unselected[r.id]}>
								<div class="preview">
									<Badge template={data.templates[r.type]} data={toBadgeData({ ...r, customFields: {} })} idPrefix="q{r.id.slice(0, 6)}" />
								</div>
								<span class="tname"><input type="checkbox" checked={!unselected[r.id]} onchange={(e) => (unselected[r.id] = !e.currentTarget.checked)} /> {fullName(r)}</span>
								{#if !r.photoId}<span class="warn">No photo</span>{:else if r.lastPrintedAt}<span class="muted small">Printed {lastPrintedLabel(r.lastPrintedAt, r.lastReason)}</span>{/if}
							</label>
						{/each}
					</div>
					{#if rows.length > PREVIEWS}
						<table>
							<tbody>
								{#each rows.slice(PREVIEWS) as r (r.id)}
									<tr class:off={unselected[r.id]}>
										<td><label class="check"><input type="checkbox" checked={!unselected[r.id]} onchange={(e) => (unselected[r.id] = !e.currentTarget.checked)} /> {fullName(r)}</label></td>
										<td class="muted">{r.externalId}</td>
										<td class="muted">{gradeOrDept(r)}</td>
										<td>{#if !r.photoId}<span class="warn">No photo</span>{:else}<span class="muted">{lastPrintedLabel(r.lastPrintedAt, r.lastReason)}</span>{/if}</td>
									</tr>
								{/each}
							</tbody>
						</table>
					{/if}
				</div>
			{/if}

			<div class="card log">
				<h2>Recent prints</h2>
				{#if data.batches.length === 0}
					<p class="muted">Nothing printed yet.</p>
				{:else}
					<table>
						<thead><tr><th>When</th><th>By</th><th>Badges</th><th>Reason</th></tr></thead>
						<tbody>
							{#each data.batches as b (b.batchId)}
								<tr>
									<td>{fmt.format(new Date(b.printedAt))}</td>
									<td>{b.printedBy}</td>
									<td>{b.count === 1 ? b.names[0] : `${n(b.count)} badges`}{#if b.count > 1 && b.count <= 3}<span class="muted"> ({b.names.join(', ')})</span>{/if}</td>
									<td>{b.reasons.map((r) => REASON[r]).join(', ')}</td>
								</tr>
							{/each}
						</tbody>
					</table>
				{/if}
			</div>
		</section>

		<aside>
			<form class="card go" method="POST" action="/print/badges?/batch" target="_blank">
				{#each selected as r (r.id)}<input type="hidden" name="id" value={r.id} />{/each}
				<div class="sum"><span>{plural(selected.length, 'badge', 'badges')}</span>{#if selected.some((r) => !r.photoId)}<span class="warn">{n(selected.filter((r) => !r.photoId).length)} without a photo</span>{/if}</div>
				<button class="btn primary big" disabled={selected.length === 0}>Print {plural(selected.length, 'badge', 'badges')}</button>
				<p class="muted small">Opens a print page. You'll pick a reason there for anyone printed before, then confirm what came out of the printer.</p>
				{#if status}<p class="ok" role="status">{status}</p>{/if}
			</form>
			<PrintSettingsCard />
		</aside>
	</div>
{/if}

<style>
	.layout {
		display: flex;
		flex-wrap: wrap;
		gap: 24px;
		align-items: flex-start;
	}
	.main {
		flex: 999 1 560px;
		min-width: 0;
		display: flex;
		flex-direction: column;
		gap: 16px;
	}
	aside {
		flex: 1 1 280px;
		max-width: 340px;
		display: flex;
		flex-direction: column;
		gap: 16px;
		position: sticky;
		top: 20px;
	}
	.card {
		background: #fff;
		border-radius: 12px;
		box-shadow: 0 0 0 1px var(--border);
		padding: 16px 20px;
	}
	.batches {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
	}
	.chip {
		padding: 6px 14px;
		border-radius: 999px;
		background: #fff;
		box-shadow: 0 0 0 1px var(--border);
		text-decoration: none;
		color: var(--ink);
		font-weight: 600;
		font-size: 13px;
	}
	.chip span {
		color: var(--muted);
		font-weight: 500;
	}
	.chip.on {
		background: #fbeedd;
		box-shadow: 0 0 0 1.5px var(--accent);
		color: var(--accent-ink);
	}
	.filters {
		display: flex;
		flex-wrap: wrap;
		gap: 16px;
		align-items: center;
	}
	.filters input[type='search'] {
		padding: 8px 12px;
		border: 1px solid var(--border);
		border-radius: 8px;
		min-width: 240px;
	}
	.check {
		display: flex;
		align-items: center;
		gap: 6px;
		font-size: 13px;
	}
	input[type='checkbox'] {
		accent-color: var(--accent);
	}
	.listhead {
		display: flex;
		flex-wrap: wrap;
		justify-content: space-between;
		gap: 8px;
		margin-bottom: 14px;
	}
	.grid {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(124px, 1fr));
		gap: 18px 14px;
	}
	.tile {
		display: flex;
		flex-direction: column;
		gap: 6px;
		cursor: pointer;
	}
	.tile .preview {
		border-radius: 7px;
		overflow: hidden;
		box-shadow: 0 0 0 1px var(--border);
	}
	.tile:not(.off) .preview {
		box-shadow: 0 0 0 2px var(--accent);
	}
	.off {
		opacity: 0.45;
	}
	.tname {
		display: flex;
		gap: 6px;
		align-items: center;
		font-size: 13px;
		font-weight: 600;
	}
	table {
		width: 100%;
		border-collapse: collapse;
		margin-top: 12px;
		font-size: 13px;
	}
	th {
		text-align: left;
		color: var(--muted);
		font-weight: 600;
		padding: 6px 8px;
		border-bottom: 1px solid var(--border);
	}
	td {
		padding: 7px 8px;
		border-bottom: 1px solid var(--border);
	}
	h2 {
		font-size: 15px;
		margin: 0;
	}
	.muted {
		color: var(--muted);
	}
	.small {
		font-size: 12px;
		margin: 0;
	}
	.warn {
		color: #9b1c1c;
		font-size: 12px;
		font-weight: 600;
	}
	.go {
		display: flex;
		flex-direction: column;
		gap: 12px;
	}
	.sum {
		display: flex;
		justify-content: space-between;
		font-weight: 600;
	}
	.big {
		justify-content: center;
		padding: 12px;
		font-size: 15px;
	}
	.ok {
		color: var(--accent-ink);
		font-weight: 700;
		margin: 0;
	}
</style>
