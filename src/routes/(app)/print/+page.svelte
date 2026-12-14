<script lang="ts">
	import { onMount } from 'svelte';
	import PageHeader from '#lib/components/PageHeader.svelte';
	import { DEFAULT_PRINT_SETTINGS, readPrintSettings, savePrintSettings, type PrintSettings } from '#lib/badge/print-settings.ts';

	let settings = $state<PrintSettings>({ ...DEFAULT_PRINT_SETTINGS });
	let loaded = $state(false);
	let saved = $state(false);
	let timer: ReturnType<typeof setTimeout>;

	onMount(() => {
		settings = readPrintSettings();
		loaded = true;
	});

	$effect(() => {
		const snapshot = $state.snapshot(settings);
		if (!loaded) return;
		savePrintSettings(snapshot);
		saved = true;
		clearTimeout(timer);
		timer = setTimeout(() => (saved = false), 1500);
	});
</script>

<PageHeader title="Print queue" subtitle="Batch printing is coming soon. Print one badge from a person's page." />

<section class="card">
	<div class="head">
		<h2>Print settings for this computer</h2>
		<span class="saved" aria-live="polite">{saved ? 'Saved' : ''}</span>
	</div>
	<p class="muted">Each computer keeps its own settings, to suit the printer next to it.</p>

	<fieldset>
		<legend>Page shape the printer expects</legend>
		<label><input type="radio" bind:group={settings.page} value="landscape" /> Landscape (most card printers)</label>
		<label><input type="radio" bind:group={settings.page} value="portrait" /> Portrait</label>
		<label><input type="radio" bind:group={settings.page} value="match" /> Same as the badge</label>
	</fieldset>

	<fieldset>
		<legend>Sides</legend>
		<label><input type="radio" bind:group={settings.sides} value="both" /> Front and back</label>
		<label><input type="radio" bind:group={settings.sides} value="front" /> Front only</label>
		<label class="check"><input type="checkbox" bind:checked={settings.flipBack} disabled={settings.sides === 'front'} /> Back prints upside down: turn it over</label>
	</fieldset>

	<fieldset>
		<legend>Nudge (millimetres)</legend>
		<div class="nudge">
			<label>Right <input type="number" step="0.1" min="-5" max="5" bind:value={settings.offsetX} /></label>
			<label>Down <input type="number" step="0.1" min="-5" max="5" bind:value={settings.offsetY} /></label>
		</div>
		<p class="muted small">Use negative numbers to move left or up.</p>
	</fieldset>

	<div class="row">
		<a class="btn primary" href="/print/calibrate" target="_blank" rel="noopener">Print alignment test badge</a>
		<button class="btn" onclick={() => (settings = { ...DEFAULT_PRINT_SETTINGS })}>Reset</button>
	</div>
	<p class="muted small">In the print dialog, pick the card printer, set margins to None and scale to 100%. Turn off headers and footers.</p>
</section>

<style>
	.card {
		max-width: 560px;
		background: #fff;
		border-radius: 12px;
		box-shadow: 0 0 0 1px var(--border);
		padding: 20px 24px;
		display: flex;
		flex-direction: column;
		gap: 14px;
	}
	.head {
		display: flex;
		justify-content: space-between;
		align-items: baseline;
	}
	h2 {
		margin: 0;
		font-size: 16px;
	}
	.saved {
		color: var(--accent-ink);
		font-size: 13px;
		font-weight: 600;
	}
	.muted {
		color: var(--muted);
		margin: 0;
	}
	.small {
		font-size: 12px;
	}
	fieldset {
		border: 0;
		padding: 0;
		margin: 0;
		display: flex;
		flex-direction: column;
		gap: 6px;
	}
	legend {
		font-weight: 600;
		margin-bottom: 6px;
	}
	label {
		display: flex;
		align-items: center;
		gap: 8px;
	}
	input[type='radio'],
	input[type='checkbox'] {
		accent-color: var(--accent);
	}
	.nudge {
		display: flex;
		gap: 16px;
	}
	.nudge input {
		width: 72px;
		padding: 6px 8px;
		border: 1px solid var(--border);
		border-radius: 6px;
	}
	.row {
		display: flex;
		gap: 10px;
	}
</style>
