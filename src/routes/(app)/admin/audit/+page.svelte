<script lang="ts">
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import PageHeader from '#lib/components/PageHeader.svelte';
	import AdminTabs from '#lib/components/AdminTabs.svelte';

	let { data } = $props();
	const fmt = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });

	function href(changes: Record<string, string | null>) {
		const p = new URLSearchParams(page.url.search);
		for (const [k, v] of Object.entries(changes)) v ? p.set(k, v) : p.delete(k);
		if (!('before' in changes)) p.delete('before');
		const qs = p.toString();
		return `/admin/audit${qs ? `?${qs}` : ''}`;
	}
	const exportHref = $derived(`/admin/audit/export.csv${page.url.search.replace(/([?&])before=[^&]*&?/, '$1')}`);
	const oldest = $derived(data.entries.at(-1)?.at);
</script>

<PageHeader title="Admin" />
<AdminTabs />

<div class="filters">
	<select aria-label="What" value={data.filters.group ?? ''} onchange={(e) => goto(href({ group: e.currentTarget.value }), { replace: true })}>
		<option value="">Everything</option>
		{#each data.groups as g (g.value)}<option value={g.value}>{g.label}</option>{/each}
	</select>
	<select aria-label="Who" value={data.filters.userId ?? ''} onchange={(e) => goto(href({ user: e.currentTarget.value }), { replace: true })}>
		<option value="">Anyone</option>
		{#each data.users as u (u.id)}<option value={u.id}>{u.name}</option>{/each}
	</select>
	<a class="btn small" href={exportHref} download>Download CSV</a>
</div>

<section class="card">
	{#if data.entries.length === 0}
		<p class="muted">Nothing recorded{data.filters.group || data.filters.userId ? ' for these filters' : ''}.</p>
	{:else}
		<ul>
			{#each data.entries as e (e.id)}
				<li>
					<time datetime={new Date(e.at).toISOString()}>{fmt.format(new Date(e.at))}</time>
					<span class="who">{e.who}</span>
					<span class="what">{#if e.personId}<a href="/people?id={e.personId}&q=">{e.what}</a>{:else}{e.what}{/if}</span>
				</li>
			{/each}
		</ul>
	{/if}
	<div class="pager">
		{#if data.filters.before}<a class="btn small" href={href({ before: null })}>Newest</a>{/if}
		{#if data.more && oldest}<a class="btn small" href={href({ before: String(oldest) })}>Older</a>{/if}
	</div>
</section>

<style>
	.filters {
		display: flex;
		flex-wrap: wrap;
		gap: 10px;
		margin-bottom: 14px;
	}
	select {
		width: auto;
		font-size: var(--type-row);
		padding: 8px 10px;
		border: 1px solid var(--border-control);
		border-radius: var(--radius);
		background: var(--surface);
	}
	.card {
		background: var(--surface);
		border-radius: var(--radius-l);
		border: 1px solid var(--border);
		box-shadow: var(--shadow);
		padding: 6px 20px 14px;
	}
	ul {
		list-style: none;
		margin: 0;
		padding: 0;
	}
	li:last-child {
		border-bottom: 0;
	}
	li {
		display: grid;
		grid-template-columns: 170px 160px 1fr;
		gap: 4px 16px;
		padding: 10px 0;
		border-bottom: 1px solid var(--border);
		font-size: var(--type-label);
	}
	time {
		color: var(--muted);
	}
	.who {
		font-weight: 600;
		overflow-wrap: anywhere;
	}
	.what a {
		color: inherit;
	}
	.pager {
		display: flex;
		gap: 8px;
		justify-content: flex-end;
		padding-top: 12px;
	}
	.btn.small {
		padding: 7px 12px;
		font-size: var(--type-label);
	}
	.muted {
		color: var(--muted);
	}
	@media (max-width: 700px) {
		li:last-child {
		border-bottom: 0;
	}
	li {
			grid-template-columns: 1fr auto;
		}
		.what {
			grid-column: 1 / -1;
		}
		time {
			order: 2;
			text-align: right;
		}
	}
</style>
