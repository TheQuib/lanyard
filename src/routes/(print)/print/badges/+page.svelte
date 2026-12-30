<script lang="ts">
	import PrintSheets from '#lib/components/PrintSheets.svelte';
	import { toBadgeData } from '#lib/badge/data.ts';

	let { data, form } = $props();

	const batch = $derived(form && 'people' in form ? form : data);
	const people = $derived(batch.people);
	const jobs = $derived(people.map((p) => ({ key: p.id, template: p.template, data: toBadgeData(p, batch.organization) })));
	const title = $derived(batch.test ? 'Template test print' : people.length === 1 ? `Badge for ${people[0].firstName} ${people[0].lastName}` : `${people.length.toLocaleString()} badges`);

	let logged = $state(false);
	let result = $state<string | null>(null);
	let error = $state<string | null>(null);

	const plural = (n: number, one: string, many: string) => `${n.toLocaleString()} ${n === 1 ? one : many}`;

	/** Each print run is noted in the print log quietly, once, after the print dialog closes. */
	function afterPrint() {
		if (!batch.test && !logged && people.length) log(people);
	}

	async function log(which: typeof people) {
		logged = true;
		error = null;
		try {
			const res = await fetch('/print/log', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ items: which.map((p) => ({ personId: p.id, templateId: p.templateId })) })
			});
			const body = await res.json().catch(() => ({}));
			if (!res.ok || !body.ok) throw new Error(body.error ?? body.message ?? "Couldn't log the print.");
			result = `Sent ${plural(body.count, 'badge', 'badges')} to the printer.`;
			window.opener?.postMessage({ type: 'lanyard:printed' }, location.origin);
		} catch (err) {
			error = err instanceof Error ? err.message : "Couldn't log the print.";
			logged = false;
		}
	}
</script>

<PrintSheets {jobs} {title} blocked={null} autoPrint onafterprint={afterPrint}>
	{#snippet panel()}
		{#if batch.test}
			<p class="muted">Test prints aren't logged.</p>
		{:else if result}
			<div class="confirm" role="status">
				<strong>{result}</strong>
				<button class="btn" onclick={() => window.close()}>Close</button>
			</div>
		{:else if error}
			<div class="confirm"><span class="error" role="alert">{error}</span><button class="btn" onclick={() => log(people)}>Try again</button></div>
		{:else}
			<p class="muted">{plural(people.length, 'badge', 'badges')} ready.</p>
		{/if}
	{/snippet}
</PrintSheets>

<style>
	.muted {
		color: var(--muted);
		margin: 0;
		font-size: var(--type-label);
	}
	.confirm {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 10px;
	}
	.error {
		color: var(--danger);
		font-weight: 600;
	}
</style>
