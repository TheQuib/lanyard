<script lang="ts">
	import { notify, notifyError } from '#lib/notify.ts';
	import { enhance } from '$app/forms';
	import { invalidateAll } from '$app/navigation';
	import PageHeader from '#lib/components/PageHeader.svelte';
	import BulkPhotoUpload from '#lib/components/BulkPhotoUpload.svelte';
	import { decodeCsvBytes, parseCsv } from '#lib/roster/csv.ts';
	import {
		applySavedMapping,
		mappingProblems,
		PERSON_FIELDS,
		suggestMapping,
		type ColumnTarget,
		type ImportMapping
	} from '#lib/roster/mapping.ts';
	import { TEMPLATE_COLUMNS } from '#lib/roster/template.ts';
	import type { ImportPreview } from '#lib/server/roster/service.ts';
	import type { SubmitFunction } from '$app/forms';

	let { data } = $props();

	type LoadedFile = { name: string; text: string; headers: string[]; samples: string[][]; rows: number };

	let file = $state<LoadedFile | null>(null);
	let mapping = $state<ImportMapping | null>(null);
	let full = $state(false);
	let addBuildings = $state(false);
	let savedId = $state('');
	let saveName = $state('');
	let fileError = $state<string | null>(null);
	let busy = $state<'preview' | 'apply' | null>(null);
	let preview = $state<{ key: string; result: ImportPreview } | null>(null);
	let imported = $state<{ added: number; updated: number; deactivated: number; skipped: number; buildingsAdded?: string[] } | null>(null);

	const mappingJson = $derived(mapping ? JSON.stringify(mapping) : '');
	const inputKey = $derived(`${file?.name}|${file?.text.length}|${mappingJson}|${full}`);
	const currentPreview = $derived(preview && preview.key === inputKey ? preview.result : null);
	const problems = $derived(mapping ? mappingProblems(mapping) : []);
	const targets = $derived(mapping ? Object.values(mapping.columns) : []);
	const hasTypeColumn = $derived(targets.includes('type'));
	const hasBuildingColumn = $derived(targets.includes('building'));

	const TARGET_OPTIONS: { value: ColumnTarget; label: string }[] = [
		{ value: 'ignore', label: "Don't import" },
		...Object.entries(PERSON_FIELDS).map(([value, label]) => ({ value: value as ColumnTarget, label })),
		{ value: 'photo', label: 'Photo file name' },
		{ value: 'custom', label: 'Custom field' }
	];

	async function onFile(event: Event) {
		const input = event.currentTarget as HTMLInputElement;
		const picked = input.files?.[0];
		fileError = null;
		imported = null;
		if (!picked) return;
		try {
			const text = decodeCsvBytes(await picked.arrayBuffer());
			const [headerRow, ...allRows] = parseCsv(text);
			const rows = allRows.filter((r) => r.some((c) => c.trim()));
			if (!headerRow) {
				fileError = 'That file is empty. Choose a CSV with column headers in the first row and one person per row below.';
				return;
			}
			if (rows.length === 0) {
				fileError = 'That file has no people in it. Add one person per row below the column headers, save it as CSV and choose it again.';
				return;
			}
			const headers = headerRow.map((h) => h.trim());
			if (new Set(headers).size !== headers.length || headers.some((h) => !h)) {
				fileError = 'Every column needs a different, non-empty header. Fix the first row and try again.';
				return;
			}
			file = { name: picked.name, text, headers, samples: rows.slice(0, 3), rows: rows.length };
			const saved = data.mappings.find((m) => m.id === savedId);
			mapping = saved ? applySavedMapping(saved.mapping, headers) : suggestMapping(headers, data.customFields);
		} catch {
			fileError = "Couldn't read that file. Save it as CSV and try again.";
		} finally {
			input.value = '';
		}
	}

	function useSaved() {
		const saved = data.mappings.find((m) => m.id === savedId);
		if (saved && file) {
			mapping = applySavedMapping(saved.mapping, file.headers);
			saveName = saved.name;
		}
	}

	function reset() {
		file = mapping = preview = imported = null;
		full = false;
	}

	const submitImport: SubmitFunction = ({ submitter }) => {
		const action = submitter?.getAttribute('formaction')?.includes('apply') ? 'apply' : 'preview';
		const key = inputKey;
		busy = action;
		return async ({ result }) => {
			busy = null;
			if (result.type === 'failure') {
				notifyError(String(result.data?.error ?? "That didn't work. Try again."));
			} else if (result.type === 'error') {
				notifyError("That didn't work. Try again.");
			} else if (result.type === 'success') {
				if (result.data?.preview) preview = { key, result: result.data.preview as ImportPreview };
				if (result.data?.imported) {
					photoMap = buildPhotoMap();
					imported = result.data.imported as typeof imported;
					file = mapping = preview = null;
					await invalidateAll();
				}
			}
		};
	};

	const submitMapping: SubmitFunction = () => {
		return async ({ result }) => {
			if (result.type === 'failure') notifyError(String(result.data?.mappingError ?? "Couldn't save. Try again."));
			if (result.type === 'success') {
				if (result.data?.mappingSaved) {
					notify(`Saved “${result.data.mappingSaved}”`);
					savedId = String(result.data.mappingId);
				}
				if (result.data?.mappingDeleted) {
					notify('Mapping deleted');
					savedId = '';
				}
				await invalidateAll();
			}
		};
	};


	/** Photo file name → ID, from the data file's photo column, so photos named anything still match. */
	let photoMap = $state<Record<string, string> | null>(null);
	function buildPhotoMap(): Record<string, string> | null {
		if (!file || !mapping) return null;
		const photoCol = file.headers.findIndex((h) => mapping!.columns[h] === 'photo');
		const idCol = file.headers.findIndex((h) => mapping!.columns[h] === 'externalId');
		if (photoCol < 0 || idCol < 0) return null;
		const map: Record<string, string> = {};
		for (const row of parseCsv(file.text).slice(1)) {
			const name = (row[photoCol] ?? '').trim().split(/[\\/]/).pop()!.toLowerCase();
			const id = (row[idCol] ?? '').trim();
			if (name && id) map[name] = id;
		}
		return Object.keys(map).length ? map : null;
	}
	const hasPhotoColumn = $derived(targets.includes('photo'));

	const when = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
	const n = (v: number) => v.toLocaleString();
	const doneSummary = (r: NonNullable<typeof imported>) =>
		[
			`${plural(r.added, 'person', 'people')} added`,
			`${n(r.updated)} updated`,
			`${n(r.deactivated)} marked inactive`,
			r.skipped ? `${plural(r.skipped, 'row')} skipped` : null,
			r.buildingsAdded?.length ? `new buildings: ${r.buildingsAdded.join(', ')}` : null
		]
			.filter(Boolean)
			.join(' · ');
	const plural = (v: number, one: string, many = one + 's') => `${n(v)} ${v === 1 ? one : many}`;
</script>

<PageHeader title="Import" />

{#if !data.canImportPeople}
	<!-- Operators: photos only. -->
{:else if imported}
	<section class="card done" role="status">
		<h2>Import finished</h2>
		<p>{doneSummary(imported)}</p>
		<div class="row">
			<a class="btn primary" href="/people">Go to People</a>
			<button class="btn" type="button" onclick={reset}>Import another file</button>
		</div>
		{#if photoMap}<p class="muted">Photos below will be matched using the file's photo column ({n(Object.keys(photoMap).length)} names).</p>{/if}
	</section>
{:else}
	<section class="card">
		<h2><span class="num">1</span> People data <span class="muted light">CSV from the photographer, your student information system or HR</span></h2>
		{#if file}
			<div class="file">
				<div>
					<strong>{file.name}</strong>
					<span class="muted">{plural(file.rows, 'row')} · {plural(file.headers.length, 'column')}</span>
				</div>
				<label class="btn">
					Choose another file
					<input class="sr-only" type="file" accept=".csv,text/csv" onchange={onFile} />
				</label>
			</div>
		{:else}
			<label class="drop">
				<svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M12 16V4M7 9l5-5 5 5M4 20h16" /></svg>
				<span><strong>Choose a CSV file</strong></span>
				<span class="muted">First row must be column headers. New IDs are added, existing IDs are updated. Extra columns can become custom fields.</span>
				<input class="sr-only" type="file" accept=".csv,text/csv" onchange={onFile} />
			</label>
		{/if}
		{#if fileError}<p class="error" role="alert">{fileError}</p>{/if}
		{#if !file}
			<div class="template">
				<a class="btn" href="/import/template.csv" download>Download template</a>
				<span class="muted">A blank CSV with the right columns. Fill in one person per row.</span>
			</div>
			<details>
				<summary>What goes in each column</summary>
				<div class="scroll">
					<table>
						<thead><tr><th>Column</th><th>Example</th><th>Notes</th></tr></thead>
						<tbody>
							{#each TEMPLATE_COLUMNS as c (c.header)}
								<tr>
									<td class="strong">{c.header}</td>
									<td>{c.example || '—'}</td>
									<td class="muted">{[c.required ? 'Required' : null, c.note].filter(Boolean).join(' · ')}</td>
								</tr>
							{/each}
							{#each data.customFields as name (name)}
								<tr><td class="strong">{name}</td><td>—</td><td class="muted">Custom field</td></tr>
							{/each}
						</tbody>
					</table>
				</div>
				<p class="muted note">For people already in Lanyard, a blank cell clears what's saved. Delete any optional columns you aren't filling in.</p>
			</details>
		{/if}
	</section>

	{#if file && mapping}
		<section class="card">
			<div class="title-row">
				<h2><span class="num">2</span> Match columns</h2>
				{#if data.mappings.length}
					<label class="inline">
						Saved
						<select bind:value={savedId} onchange={useSaved}>
							<option value="">Choose…</option>
							{#each data.mappings as m (m.id)}<option value={m.id}>{m.name}</option>{/each}
						</select>
					</label>
				{/if}
			</div>

			<div class="scroll">
				<table class="map">
					<thead><tr><th>Column in file</th><th>Example</th><th>Goes to</th></tr></thead>
					<tbody>
						{#each file.headers as header (header)}
							<tr class:ignored={mapping.columns[header] === 'ignore'}>
								<td class="strong">{header}</td>
								<td class="muted sample">{file.samples.map((r) => r[file!.headers.indexOf(header)] ?? '').filter(Boolean).slice(0, 2).join('  ·  ') || '—'}</td>
								<td>
									<select aria-label="Where {header} goes" bind:value={mapping.columns[header]}>
										{#each TARGET_OPTIONS as o (o.value)}<option value={o.value}>{o.label}</option>{/each}
									</select>
								</td>
							</tr>
						{/each}
					</tbody>
				</table>
			</div>

			<div class="fixed">
				{#if !hasTypeColumn}
					<label>
						Everyone in this file is
						<select bind:value={mapping.fixedType}>
							<option value={null}>Choose…</option>
							<option value="student">Students</option>
							<option value="staff">Staff</option>
						</select>
					</label>
				{/if}
				<label>
					{hasBuildingColumn ? 'Building when blank' : 'Building for everyone'}
					<select bind:value={mapping.fixedBuilding}>
						<option value={null}>{hasBuildingColumn ? 'Leave blank' : 'None'}</option>
						{#each data.buildings as b (b)}<option value={b}>{b}</option>{/each}
					</select>
				</label>
			</div>

			<label class="check">
				<input type="checkbox" bind:checked={full} />
				<span>
					<strong>This file lists everyone</strong>
					<span class="muted">People not in the file are marked inactive. Only people of the same type and building as the file are checked. No one is deleted.</span>
				</span>
			</label>

			<form method="POST" action="?/saveMapping" class="save" use:enhance={submitMapping}>
				<input type="hidden" name="mapping" value={mappingJson} />
				<input name="name" placeholder="Name these choices, e.g. PowerSchool students" bind:value={saveName} aria-label="Name for saved column choices" />
				<button class="btn">Save choices</button>
				{#if savedId}
					<button class="btn" formaction="?/deleteMapping" name="id" value={savedId}>Delete saved</button>
				{/if}
			</form>
		</section>

		<section class="card">
			<h2><span class="num">3</span> Check and import</h2>
			{#if problems.length}
				<ul class="problems">{#each problems as p (p)}<li>{p}</li>{/each}</ul>
			{/if}

			<form method="POST" action="?/preview" use:enhance={submitImport}>
				<input type="hidden" name="csv" value={file.text} />
				<input type="hidden" name="mapping" value={mappingJson} />
				<input type="hidden" name="fileName" value={file.name} />
				{#if full}<input type="hidden" name="full" value="on" />{/if}

				{#if currentPreview}
					{@const p = currentPreview}
					<div class="stats">
						<div class="stat"><span class="big">{n(p.add.count)}</span>to add</div>
						<div class="stat"><span class="big">{n(p.update.count)}</span>to update</div>
						<div class="stat" class:warn={p.deactivate.count > 0}><span class="big">{n(p.deactivate.count)}</span>to mark inactive</div>
						<div class="stat" class:warn={p.skipped.count > 0}><span class="big">{n(p.skipped.count)}</span>rows skipped</div>
						<div class="stat"><span class="big">{n(p.unchanged)}</span>unchanged</div>
					</div>

					{#if p.unknownBuildings.length}
						<div class="unknown" role="alert">
							<strong>{p.unknownBuildings.length === 1 ? "1 building isn't" : `${p.unknownBuildings.length} buildings aren't`} on the list</strong>
							<ul>{#each p.unknownBuildings as b (b.name)}<li><span class="mono">{b.name}</span> <span class="muted">{plural(b.count, 'row')}</span></li>{/each}</ul>
							<p class="muted small">A typo? Fix the file and choose it again. Otherwise give the building's name, short name or abbreviation under <a href="/admin/buildings" target="_blank">Admin → Buildings</a> so it matches, then preview again.</p>
							<label class="check"><input type="checkbox" name="addBuildings" bind:checked={addBuildings} /> <span>Add {p.unknownBuildings.length === 1 ? 'it' : 'them'} as new buildings</span></label>
						</div>
					{/if}
					{#each p.mismatches as m (m.field)}
						<div class="mismatch" role="alert">
							<strong>{plural(m.count, m.type === 'student' ? 'student has' : 'staff member has', m.type === 'student' ? 'students have' : 'staff have')} a {PERSON_FIELDS[m.field]} value</strong>
							<p>Column <span class="mono">{m.column}</span> (for example “{m.example}”) goes to {PERSON_FIELDS[m.field]}, which is normally only for {m.type === 'student' ? 'staff' : 'students'}. If it holds something else, change where it goes in step 2. You can still import it as is.</p>
						</div>
					{/each}
					{#if p.newFields.length}
						<p class="muted small">New custom fields: {p.newFields.join(', ')}</p>
					{/if}
					{#if p.deactivateScope}
						<p class="muted small">
							Checked for inactive: {p.deactivateScope.types.map((t) => (t === 'student' ? 'students' : 'staff')).join(' and ')}
							{#if p.deactivateScope.buildings.length}in {p.deactivateScope.buildings.map((b) => b ?? 'no building').join(', ')}{/if}
						</p>
					{/if}

					{#if p.skipped.count}
						<details open>
							<summary>Skipped rows</summary>
							<ul class="list">{#each p.skipped.sample as s (s.line)}<li><span class="mono">Line {s.line}</span> {s.reason}</li>{/each}</ul>
							{#if p.skipped.count > p.skipped.sample.length}<p class="muted small">and {n(p.skipped.count - p.skipped.sample.length)} more</p>{/if}
						</details>
					{/if}
					{#if p.deactivate.count}
						<details open>
							<summary>To mark inactive</summary>
							<ul class="list">{#each p.deactivate.sample as d (d.externalId)}<li><span class="mono">{d.externalId}</span> {d.name}</li>{/each}</ul>
							{#if p.deactivate.count > p.deactivate.sample.length}<p class="muted small">and {n(p.deactivate.count - p.deactivate.sample.length)} more</p>{/if}
						</details>
					{/if}
					{#if p.add.count}
						<details>
							<summary>To add</summary>
							<ul class="list">{#each p.add.sample as a (a.externalId)}<li><span class="mono">{a.externalId}</span> {a.name} <span class="muted">{a.detail}</span></li>{/each}</ul>
							{#if p.add.count > p.add.sample.length}<p class="muted small">and {n(p.add.count - p.add.sample.length)} more</p>{/if}
						</details>
					{/if}
					{#if p.update.count}
						<details>
							<summary>To update</summary>
							<ul class="list">{#each p.update.sample as u (u.externalId)}<li><span class="mono">{u.externalId}</span> {u.name} <span class="muted">{u.fields.join(', ')}</span></li>{/each}</ul>
							{#if p.update.count > p.update.sample.length}<p class="muted small">and {n(p.update.count - p.update.sample.length)} more</p>{/if}
						</details>
					{/if}

					<div class="row">
						<button class="btn primary" formaction="?/apply" disabled={busy !== null || p.add.count + p.update.count + p.deactivate.count === 0 || (p.unknownBuildings.length > 0 && !addBuildings)}>
							{busy === 'apply' ? 'Importing…' : 'Import'}
						</button>
						<span class="muted small">Changes save all at once. If anything fails, nothing changes.</span>
					</div>
				{:else}
					<button class="btn primary" disabled={problems.length > 0 || busy !== null}>
						{busy === 'preview' ? 'Checking…' : 'Preview changes'}
					</button>
				{/if}
			</form>
		</section>
	{/if}
{/if}


<section class="card">
	<h2><span class="num">{data.canImportPeople ? 4 : 1}</span> Photos</h2>
	<p class="muted">
		A zip or a folder's worth of photos.
		{#if photoMap || hasPhotoColumn}Matched by the data file's photo column, then by ID file name.{:else}Name them by ID, like <code>240318.jpg</code>, or import the photographer's data file first if it has a photo file name column.{/if}
		Photos are cropped to badge shape and shrunk before upload. Earlier photos are kept.
	</p>
	{#key photoMap}
		<BulkPhotoUpload nameMap={photoMap ?? (hasPhotoColumn ? buildPhotoMap() : null)} />
	{/key}
</section>

<section class="card history">
	<div class="title-row">
		<h2>Recent imports</h2>
		{#if data.canImportPeople}<a class="small" href="/admin/audit?group=imports">Full history</a>{/if}
	</div>
	{#if data.history.length === 0}
		<p class="muted">Nothing imported yet.</p>
	{:else}
		<ul class="hist">
			{#each data.history as h (h.id)}
				<li><span class="muted when">{when.format(new Date(h.at))}</span><span class="who">{h.who}</span><span>{h.what}</span></li>
			{/each}
		</ul>
	{/if}
</section>

<style>
	.hist {
		list-style: none;
		margin: 0;
		padding: 0;
		font-size: var(--type-label);
	}
	.hist li {
		display: grid;
		grid-template-columns: 130px 120px 1fr;
		gap: 4px 12px;
		padding: 8px 0;
		border-top: 1px solid var(--border);
	}
	.hist .who {
		font-weight: 600;
	}
	@media (max-width: 600px) {
		.hist li {
			grid-template-columns: 1fr;
		}
	}
	@media (max-width: 600px) {
		h2 .light {
			display: none;
		}
	}
	.light {
		font-weight: 400;
		font-size: var(--type-label);
	}
	code {
		font-size: var(--type-small);
		background: var(--bg);
		padding: 1px 5px;
		border-radius: var(--radius-s);
	}
	.card + :global(.card) {
		margin-top: 0;
	}
	.card :global(p) {
		margin: 0;
	}
	.card {
		background: var(--surface);
		border-radius: var(--radius-l);
		border: 1px solid var(--border);
		box-shadow: var(--shadow);
		padding: 20px;
		margin-bottom: 16px;
		display: flex;
		flex-direction: column;
		gap: 14px;
		max-width: 860px;
	}
	h2 {
		margin: 0;
		font-size: var(--type-lead);
		display: flex;
		align-items: center;
		gap: 10px;
	}
	.num {
		width: 24px;
		height: 24px;
		border-radius: var(--radius-l);
		background: var(--brand-tint);
		color: var(--brand-ink);
		font-size: var(--type-small);
		display: inline-flex;
		align-items: center;
		justify-content: center;
	}
	.title-row {
		display: flex;
		flex-wrap: wrap;
		justify-content: space-between;
		align-items: center;
		gap: 10px;
	}
	.muted {
		color: var(--muted);
	}
	.small {
		font-size: var(--type-small);
		margin: 0;
	}
	.strong {
		font-weight: 600;
	}
	.mono {
		font-variant-numeric: tabular-nums;
		color: var(--muted);
		margin-right: 6px;
	}
	.drop {
		border: 1.5px dashed var(--border-control);
		border-radius: var(--radius-l);
		padding: 32px 16px;
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 6px;
		text-align: center;
		cursor: pointer;
		color: var(--text);
	}
	.drop:hover,
	.drop:focus-within {
		border-color: var(--brand-line);
		background: var(--brand-tint);
	}
	.template {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 8px 12px;
	}
	.note {
		margin: 10px 0 0;
	}
	.file {
		display: flex;
		flex-wrap: wrap;
		gap: 12px;
		justify-content: space-between;
		align-items: center;
	}
	.file div {
		display: flex;
		flex-direction: column;
	}
	.scroll {
		overflow-x: auto;
	}
	table {
		width: 100%;
		min-width: 520px;
		border-collapse: collapse;
	}
	th {
		text-align: left;
		font-size: var(--type-small);
		font-weight: 600;
		color: var(--muted);
		padding: 6px 8px;
	}
	td {
		padding: 8px;
		border-top: 1px solid var(--border);
	}
	.sample {
		max-width: 220px;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	tr.ignored .strong {
		color: var(--muted);
		font-weight: 500;
	}
	select,
	input:not([type='checkbox']):not([type='file']) {
		padding: 8px 10px;
		border-radius: var(--radius);
		border: 1px solid var(--border-control);
		background: var(--surface);
	}
	.map select {
		width: 100%;
	}
	.inline,
	.fixed label {
		display: flex;
		flex-direction: column;
		gap: 6px;
		font-size: var(--type-small);
		font-weight: 600;
		color: var(--muted);
	}
	.inline {
		flex-direction: row;
		align-items: center;
	}
	.fixed {
		display: flex;
		flex-wrap: wrap;
		gap: 16px;
	}
	.fixed select {
		font-size: var(--type-row);
		font-weight: 500;
		color: var(--text);
		min-width: 200px;
	}
	.check {
		display: flex;
		gap: 10px;
		align-items: flex-start;
		padding: 12px;
		border-radius: var(--radius);
		background: var(--bg);
	}
	.check input {
		margin-top: 3px;
		accent-color: var(--brand-line);
	}
	.check span {
		display: flex;
		flex-direction: column;
		gap: 2px;
	}
	.save {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
		border-top: 1px solid var(--border);
		padding-top: 14px;
	}
	.save input {
		flex: 1 1 240px;
	}
	.problems {
		margin: 0;
		padding-left: 18px;
		color: var(--brand-ink);
	}
	.stats {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(120px, 1fr));
		gap: 10px;
		margin-bottom: 12px;
	}
	.stat {
		border-radius: var(--radius);
		box-shadow: 0 0 0 1px var(--border);
		padding: 12px;
		display: flex;
		flex-direction: column;
		color: var(--muted);
		font-size: var(--type-label);
	}
	.unknown {
		display: flex;
		flex-direction: column;
		gap: 6px;
		padding: 12px 14px;
		border-radius: var(--radius);
		background: var(--danger-bg);
		box-shadow: 0 0 0 1px color-mix(in srgb, var(--danger) 35%, var(--border));
		color: var(--danger);
	}
	.mismatch {
		padding: 12px 14px;
		border-radius: var(--radius);
		background: var(--brand-tint);
		box-shadow: 0 0 0 1px var(--brand-line);
		color: var(--brand-ink);
	}
	.mismatch + .mismatch {
		margin-top: 10px;
	}
	.mismatch p {
		margin: 6px 0 0;
		font-size: var(--type-label);
		color: var(--text);
	}
	.unknown ul {
		margin: 0;
		padding-left: 18px;
	}
	.unknown .check {
		color: var(--text);
	}
	.stat.warn {
		background: var(--brand-tint);
		box-shadow: 0 0 0 1px var(--brand-line);
		color: var(--brand-ink);
	}
	.big {
		font-size: var(--type-title);
		font-weight: 600;
		color: var(--text);
	}
	details {
		border-top: 1px solid var(--border);
		padding: 10px 0;
	}
	summary {
		font-weight: 600;
		cursor: pointer;
	}
	.list {
		list-style: none;
		padding: 0;
		margin: 8px 0 0;
		max-height: 260px;
		overflow-y: auto;
		display: flex;
		flex-direction: column;
		gap: 4px;
	}
	.row {
		display: flex;
		flex-wrap: wrap;
		gap: 12px;
		align-items: center;
		margin-top: 8px;
	}
	.done p {
		margin: 0;
	}
	.error {
		color: var(--danger);
		margin: 0;
	}
</style>
