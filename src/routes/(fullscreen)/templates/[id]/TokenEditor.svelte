<script lang="ts">
	import { fillTokens, unknownTokens } from '#lib/badge/fields.ts';
	import type { BadgeData } from '#lib/badge/types.ts';

	/**
	 * Text with {placeholders}: inserts at the cursor, shows what the preview person's badge
	 * will say, and flags placeholders that aren't fields.
	 */
	let {
		value,
		onchange,
		fields,
		sample,
		label,
		rows = 2
	}: {
		value: string;
		onchange: (v: string) => void;
		fields: { value: string; label: string }[];
		sample: BadgeData | null;
		label: string;
		rows?: number;
	} = $props();

	let box = $state<HTMLTextAreaElement>();
	const unknown = $derived(unknownTokens(value));
	const result = $derived(sample ? fillTokens(value, sample) : null);

	function insert(text: string) {
		const el = box;
		const start = el?.selectionStart ?? value.length;
		const end = el?.selectionEnd ?? value.length;
		onchange(value.slice(0, start) + text + value.slice(end));
		requestAnimationFrame(() => {
			if (!el) return;
			el.focus();
			const at = start + text.length;
			el.setSelectionRange(at, at);
		});
	}
</script>

<div class="te">
	<label class="f">{label}
		<textarea bind:this={box} {rows} {value} oninput={(e) => onchange(e.currentTarget.value)} spellcheck="false"></textarea>
	</label>
	<div class="insert">
		<select aria-label="Insert a field" onchange={(e) => { const v = e.currentTarget.value; e.currentTarget.value = ''; if (v) insert(`{${v}}`); }}>
			<option value="">Insert a field…</option>
			{#each fields as f (f.value)}<option value={f.value}>{f.label}</option>{/each}
		</select>
		<button type="button" class="mini" title="Optional part: disappears when a field inside is blank" onclick={() => insert('[ ]')}>[ optional ]</button>
	</div>
	{#if unknown.length}
		<p class="warn">Not a field: {unknown.map((u) => `{${u}}`).join(', ')}. It will print as typed.</p>
	{/if}
	{#if result !== null && value.includes('{')}
		<p class="result"><span>Shows</span> {result || '(blank)'}</p>
	{/if}
	<details>
		<summary>How placeholders work</summary>
		<ul>
			<li><code>{'{firstName}'}</code> and the like are replaced by the person's value. Pick them from <em>Insert a field</em>.</li>
			<li>Wrap optional parts in square brackets: <code>{'{lastName}[, Grade {grade}]'}</code> drops “, Grade” for anyone with no grade.</li>
			<li>Extra spaces left by blank fields are removed. Type <code>\[</code> for a real bracket.</li>
		</ul>
	</details>
</div>

<style>
	.te {
		display: flex;
		flex-direction: column;
		gap: 6px;
	}
	.f {
		display: flex;
		flex-direction: column;
		gap: 4px;
		font-size: var(--type-small);
		font-weight: 600;
		color: var(--muted);
	}
	textarea {
		font: 13px/1.45 ui-monospace, 'SF Mono', Menlo, Consolas, monospace;
		padding: 7px 9px;
		border: 1px solid var(--border-control);
		border-radius: var(--radius);
		color: var(--text);
		resize: vertical;
	}
	.insert {
		display: flex;
		gap: 6px;
	}
	.insert select {
		flex: 1;
		min-width: 0;
		padding: 5px 8px;
		border: 1px solid var(--border-control);
		border-radius: var(--radius);
		font-size: var(--type-small);
	}
	.mini {
		border: 1px solid var(--border-control);
		background: var(--surface);
		border-radius: var(--radius);
		font: 12px ui-monospace, 'SF Mono', Menlo, monospace;
		padding: 4px 8px;
		cursor: pointer;
		white-space: nowrap;
	}
	.mini:hover {
		background: var(--bg);
	}
	.warn {
		margin: 0;
		font-size: var(--type-small);
		color: var(--danger);
	}
	.result {
		margin: 0;
		font-size: var(--type-small);
		padding: 6px 8px;
		background: var(--bg);
		border-radius: var(--radius);
		overflow-wrap: anywhere;
	}
	.result span {
		color: var(--muted);
		font-weight: 600;
		margin-right: 4px;
	}
	details {
		font-size: var(--type-small);
		color: var(--muted);
	}
	summary {
		cursor: pointer;
	}
	details ul {
		margin: 6px 0 0;
		padding-left: 16px;
		display: flex;
		flex-direction: column;
		gap: 4px;
	}
	code {
		font-size: var(--type-count);
		background: var(--bg);
		padding: 1px 4px;
		border-radius: var(--radius-s);
		color: var(--text);
	}
</style>
