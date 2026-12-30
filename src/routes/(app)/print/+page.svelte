<script lang="ts">
	import { notify, notifyError } from '#lib/notify.ts';
	import { onMount } from 'svelte';
	import { goto, invalidateAll } from '$app/navigation';
	import { page } from '$app/state';
	import PageHeader from '#lib/components/PageHeader.svelte';
	import Empty from '#lib/components/Empty.svelte';
	import Badge from '#lib/components/Badge.svelte';
	import PrintSettingsCard from '#lib/components/PrintSettingsCard.svelte';
	import { toBadgeData } from '#lib/badge/data.ts';
	import { fullName, gradeOrDept } from '#lib/people.ts';

	let { data } = $props();

	const PREVIEWS = 24;
	const f = $derived(data.filters);
	const rows = $derived(data.results.rows);
	let unselected = $state<Record<string, boolean>>({});
	const selected = $derived(rows.filter((r) => !unselected[r.id]));
	const allOn = $derived(selected.length === rows.length && rows.length > 0);
	const n = (v: number) => v.toLocaleString();
	const plural = (v: number, one: string, many: string) => `${n(v)} ${v === 1 ? one : many}`;
	const fmt = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });

	function href(changes: Record<string, string | null>) {
		const p = new URLSearchParams(page.url.search);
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
				notify('Print logged');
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
		{ label: 'Everyone', params: {}, count: data.counts.total },
		...data.counts.grades.map((g) => ({ label: `Grade ${g}`, params: { grade: g, type: 'student' }, count: null })),
		{ label: 'Staff', params: { type: 'staff' }, count: null }
	]);
	const isBatch = (p: Record<string, string>) => {
		const cur = new URLSearchParams(page.url.search);
		const keys = [...cur.keys()].filter((k) => k !== 'q' && k !== 'all');
		return keys.length === Object.keys(p).length && Object.entries(p).every(([k, v]) => cur.get(k) === v);
	};
</script>

<PageHeader title="Print" scoped />

{#if data.noBuildings}
	<Empty>You don't have any buildings yet. Ask a Lanyard admin to assign yours.</Empty>
{:else}
	<div class="layout">
		<section class="main">
			<div class="batches" role="group" aria-label="Quick lists">
				{#each batches as b (b.label)}
					<a class="chip" class:on={isBatch(b.params)} href={`/print?${new URLSearchParams(b.params)}`} data-sveltekit-replacestate>{b.label}{#if b.count !== null} <span>{n(b.count)}</span>{/if}</a>
				{/each}
			</div>
			<form class="filters" onsubmit={(e) => { e.preventDefault(); const q = new FormData(e.currentTarget).get('q'); goto(href({ q: String(q ?? '') || null }), { replace: true, reset: false }); }}>
				<input name="q" type="search" placeholder="Narrow by name or ID" value={f.q} aria-label="Narrow by name or ID" />
				<label class="check"><input type="checkbox" checked={f.needsPhoto} onchange={(e) => goto(href({ photo: e.currentTarget.checked ? 'missing' : null, all: '1' }), { replace: true })} /> Needs photo</label>
			</form>

			{#if rows.length === 0}
				<Empty>No one matches.</Empty>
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
									<Badge template={data.templates[r.type]} data={toBadgeData(r, data.organization)} idPrefix="q{r.id.slice(0, 6)}" />
								</div>
								<span class="tname"><input type="checkbox" checked={!unselected[r.id]} onchange={(e) => (unselected[r.id] = !e.currentTarget.checked)} /> {fullName(r)}</span>
								{#if !r.photoId}<span class="warn">No photo</span>{/if}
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
										<td>{#if !r.photoId}<span class="warn">No photo</span>{/if}</td>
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
						<thead><tr><th>When</th><th>By</th><th>Badges</th></tr></thead>
						<tbody>
							{#each data.batches as b (b.batchId)}
								<tr>
									<td>{fmt.format(new Date(b.printedAt))}</td>
									<td>{b.printedBy}</td>
									<td>{b.count === 1 ? b.names[0] : `${n(b.count)} badges`}{#if b.count > 1 && b.count <= 3}<span class="muted"> ({b.names.join(', ')})</span>{/if}</td>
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
				<p class="muted small">Opens a print page with the print dialog.</p>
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
		background: var(--surface);
		border-radius: var(--radius-l);
		border: 1px solid var(--border);
		box-shadow: var(--shadow);
		padding: 16px 20px;
	}
	.card + :global(.card) {
		margin-top: 0;
	}
	.listhead .muted {
		font-size: var(--type-label);
	}
	.batches {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
	}
	.chip {
		padding: 6px 14px;
		border-radius: var(--radius-full);
		background: var(--surface);
		box-shadow: 0 0 0 1px var(--border);
		text-decoration: none;
		color: var(--text);
		font-weight: 600;
		font-size: var(--type-label);
	}
	.chip span {
		margin-left: 5px;
		color: var(--muted);
		font-weight: 500;
	}
	.chip.on {
		background: var(--brand-tint);
		box-shadow: 0 0 0 1px var(--brand-line);
		color: var(--brand-ink);
	}
	.filters {
		display: flex;
		flex-wrap: wrap;
		gap: 16px;
		align-items: center;
	}
	.filters input[type='search'] {
		padding: 8px 12px;
		border: 1px solid var(--border-control);
		border-radius: var(--radius);
		width: 280px;
		font-size: var(--type-row);
	}
	.check {
		margin: 0;
		display: flex;
		align-items: center;
		gap: 6px;
		font-size: var(--type-label);
	}
	input[type='checkbox'] {
		accent-color: var(--brand-line);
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
		border-radius: var(--radius-s);
		overflow: hidden;
		box-shadow: 0 0 0 1px var(--border);
	}
	.tile:not(.off) .preview {
		box-shadow: 0 0 0 2px var(--brand-line);
	}
	.off {
		opacity: 0.45;
	}
	.tname {
		display: flex;
		gap: 6px;
		align-items: center;
		font-size: var(--type-label);
		font-weight: 600;
	}
	table {
		width: 100%;
		border-collapse: collapse;
		margin-top: 12px;
		font-size: var(--type-label);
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
		font-size: var(--type-body);
		margin: 0;
	}
	.muted {
		color: var(--muted);
	}
	.small {
		font-size: var(--type-small);
		margin: 0;
	}
	.warn {
		color: var(--warn);
		font-size: var(--type-small);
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
		font-size: var(--type-body);
	}
	/* Narrow screens: the print button stays pinned to the bottom. */
	@media (max-width: 1023px) {
		aside {
			position: static;
			max-width: none;
			flex-basis: 100%;
		}
		.main {
			padding-bottom: 80px;
		}
		.go {
			position: fixed;
			z-index: 15;
			left: var(--go-left, 0px);
			right: 0;
			bottom: var(--bottom-bar);
			flex-direction: row;
			flex-wrap: wrap;
			align-items: center;
			border-radius: 0;
			padding: 12px 16px calc(12px + env(safe-area-inset-bottom));
			box-shadow: 0 -1px 0 var(--border), var(--shadow-lg);
		}
		.go .sum {
			flex: 1;
			flex-direction: column;
		}
		.go .big {
			padding: 11px 18px;
		}
		.go p.small {
			display: none;
		}
	}
	@media (min-width: 768px) and (max-width: 1023px) {
		.go { --go-left: var(--rail); }
	}
	@media (max-width: 600px) {
		.grid {
			grid-template-columns: repeat(auto-fill, minmax(100px, 1fr));
		}
		.filters input[type='search'] {
			width: 100%;
		}
	}
</style>
