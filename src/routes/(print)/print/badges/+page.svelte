<script lang="ts">
	import PrintSheets from '#lib/components/PrintSheets.svelte';
	import { toBadgeData } from '#lib/badge/data.ts';

	let { data, form } = $props();

	const batch = $derived(form && 'people' in form ? form : data);
	const people = $derived(batch.people);
	const jobs = $derived(people.map((p) => ({ key: p.id, template: p.template, data: toBadgeData(p) })));
	const reprints = $derived(people.filter((p) => p.printedBefore));
	const title = $derived(batch.test ? 'Template test print' : people.length === 1 ? `Badge for ${people[0].firstName} ${people[0].lastName}` : `${people.length.toLocaleString()} badges`);

	let reason = $state<'replacement' | 'reprint' | null>(null);
	let stage = $state<'ready' | 'confirm' | 'pick' | 'saving' | 'done'>('ready');
	let failed = $state<Record<string, boolean>>({});
	let result = $state<string | null>(null);
	let error = $state<string | null>(null);

	const blocked = $derived(!batch.test && reprints.length && !reason ? 'Pick why these are being reprinted' : null);
	const plural = (n: number, one: string, many: string) => `${n.toLocaleString()} ${n === 1 ? one : many}`;

	function afterPrint() {
		if (!batch.test && stage === 'ready') stage = 'confirm';
	}

	async function log(which: typeof people) {
		if (!which.length) {
			stage = 'done';
			result = 'Nothing was logged.';
			return;
		}
		stage = 'saving';
		error = null;
		try {
			const res = await fetch('/print/log', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ items: which.map((p) => ({ personId: p.id, templateId: p.templateId })), reason })
			});
			const body = await res.json().catch(() => ({}));
			if (!res.ok || !body.ok) throw new Error(body.error ?? body.message ?? "Couldn't log the print.");
			result = `Printed ${plural(body.count, 'badge', 'badges')}`;
			stage = 'done';
			window.opener?.postMessage({ type: 'lanyard:printed' }, location.origin);
		} catch (err) {
			error = err instanceof Error ? err.message : "Couldn't log the print.";
			stage = 'confirm';
		}
	}
</script>

<PrintSheets {jobs} {title} {blocked} autoPrint={!reprints.length || !!batch.test} onafterprint={afterPrint}>
	{#snippet panel()}
		{#if batch.test}
			<p class="muted">Test prints aren't logged.</p>
		{:else if stage === 'ready'}
			{#if reprints.length}
				<div class="reason" role="radiogroup" aria-label="Reprint reason">
					<span><strong>{reprints.length === people.length ? (people.length === 1 ? 'This badge was printed before.' : 'All of these were printed before.') : `${plural(reprints.length, 'badge was', 'badges were')} printed before.`}</strong> Why reprint?</span>
					<button class:on={reason === 'replacement'} role="radio" aria-checked={reason === 'replacement'} onclick={() => (reason = 'replacement')}>Replacement (lost or damaged)</button>
					<button class:on={reason === 'reprint'} role="radio" aria-checked={reason === 'reprint'} onclick={() => (reason = 'reprint')}>Reprint (misprint or new details)</button>
				</div>
			{:else}
				<p class="muted">After printing, you'll confirm which badges came out so the print log is right.</p>
			{/if}
		{:else if stage === 'confirm' || stage === 'saving'}
			<div class="confirm">
				<strong>Did {people.length === 1 ? 'the badge' : `all ${plural(people.length, 'badge', 'badges')}`} print?</strong>
				<button class="btn primary" disabled={stage === 'saving'} onclick={() => log(people)}>Yes, log {people.length === 1 ? 'it' : 'them'}</button>
				{#if people.length > 1}<button class="btn" disabled={stage === 'saving'} onclick={() => ((failed = {}), (stage = 'pick'))}>Some didn't</button>{/if}
				<button class="btn" disabled={stage === 'saving'} onclick={() => ((stage = 'ready'), (result = null))}>No, don't log</button>
				{#if error}<span class="error" role="alert">{error}</span>{/if}
			</div>
		{:else if stage === 'pick'}
			<div class="pick">
				<strong>Tick the badges that didn't print.</strong>
				<ul>
					{#each people as p (p.id)}
						<li><label><input type="checkbox" bind:checked={failed[p.id]} /> {p.firstName} {p.lastName} <span class="muted">{p.externalId}</span></label></li>
					{/each}
				</ul>
				<div class="row">
					<button class="btn primary" onclick={() => log(people.filter((p) => !failed[p.id]))}>Log {plural(people.filter((p) => !failed[p.id]).length, 'badge', 'badges')}</button>
					<button class="btn" onclick={() => (stage = 'confirm')}>Back</button>
				</div>
			</div>
		{:else}
			<div class="confirm" role="status">
				<strong>{result}</strong>
				<button class="btn" onclick={() => window.close()}>Close</button>
			</div>
		{/if}
	{/snippet}
</PrintSheets>

<style>
	.muted {
		color: var(--muted);
		margin: 0;
		font-size: 13px;
	}
	.reason,
	.confirm {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 10px;
	}
	.reason button {
		border: 1px solid var(--border);
		background: #fff;
		border-radius: 999px;
		padding: 6px 14px;
		font-weight: 600;
		cursor: pointer;
	}
	.reason button.on {
		background: #fbeedd;
		border-color: var(--accent);
		color: var(--accent-ink);
	}
	.pick ul {
		list-style: none;
		padding: 0;
		margin: 8px 0;
		max-height: 220px;
		overflow-y: auto;
		columns: 3 200px;
	}
	.pick label {
		display: flex;
		gap: 6px;
		align-items: center;
		padding: 2px 0;
	}
	.row {
		display: flex;
		gap: 8px;
	}
	.error {
		color: #9b1c1c;
		font-weight: 600;
	}
</style>
