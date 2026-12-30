<script lang="ts">
	import { invalidateAll } from '$app/navigation';
	import { cropRect, initialCrop } from '#lib/photos/crop.ts';
	import { decodeImage, makePhotoFiles, uploadPhoto } from '#lib/photos/image.ts';
	import { idFromFileName, isImageName, listZip, ZipError } from '#lib/photos/zip.ts';

	let {
		nameMap = null
	}: {
		/** Photo file name (lowercase, no folders) → person ID, from a vendor's data file. Falls back to ID file names. */
		nameMap?: Record<string, string> | null;
	} = $props();

	type Item = { id: string; name: string; read: () => Promise<Blob> };
	const idFor = (name: string) => nameMap?.[name.split('/').pop()!.toLowerCase()] ?? idFromFileName(name);
	type Match = { name: string; hasPhoto: boolean; allowed: boolean };

	let items = $state<Item[]>([]);
	let matches = $state<Record<string, Match>>({});
	let ignored = $state(0);
	let replace = $state(true);
	let phase = $state<'pick' | 'reading' | 'ready' | 'uploading' | 'done'>('pick');
	let error = $state<string | null>(null);
	let progress = $state({ done: 0, total: 0 });
	let results = $state({ saved: 0, skipped: 0, failed: [] as { id: string; reason: string }[] });
	let controller: AbortController | null = null;

	const n = (v: number) => v.toLocaleString();
	const plural = (v: number, one: string, many: string) => `${n(v)} ${v === 1 ? one : many}`;
	const matched = $derived(items.filter((i) => matches[i.id.toLowerCase()]?.allowed));
	const notFound = $derived(items.filter((i) => !matches[i.id.toLowerCase()]));
	const notAllowed = $derived(items.filter((i) => matches[i.id.toLowerCase()] && !matches[i.id.toLowerCase()].allowed));
	const withPhoto = $derived(matched.filter((i) => matches[i.id.toLowerCase()].hasPhoto).length);
	const toUpload = $derived(replace ? matched.length : matched.length - withPhoto);

	async function onFiles(e: Event) {
		const input = e.currentTarget as HTMLInputElement;
		const files = [...(input.files ?? [])];
		input.value = '';
		if (!files.length) return;
		error = null;
		phase = 'reading';
		try {
			const found: Item[] = [];
			let skippedNames = 0;
			for (const file of files) {
				if (/\.zip$/i.test(file.name) || file.type === 'application/zip') {
					for (const entry of await listZip(file)) {
						if (isImageName(entry.name)) found.push({ id: idFor(entry.name), name: entry.name, read: entry.read });
						else skippedNames++;
					}
				} else if (isImageName(file.name)) {
					found.push({ id: idFor(file.name), name: file.name, read: async () => file });
				} else {
					skippedNames++;
				}
			}
			// One photo per ID: keep the first.
			const seen = new Set<string>();
			items = found.filter((i) => i.id && !seen.has(i.id.toLowerCase()) && seen.add(i.id.toLowerCase()));
			ignored = skippedNames + (found.length - items.length);
			if (!items.length) {
				error = 'No photos found. Photos must be JPEG or PNG files named by ID.';
				phase = 'pick';
				return;
			}
			const res = await fetch('/photos/check', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ ids: items.map((i) => i.id) })
			});
			if (!res.ok) throw new Error('check failed');
			matches = await res.json();
			phase = 'ready';
		} catch (err) {
			error = err instanceof ZipError ? `${err.message}.` : "Couldn't read those files. Try again.";
			phase = 'pick';
		}
	}

	async function processOne(item: Item, signal: AbortSignal) {
		try {
			const bitmap = await decodeImage(await item.read());
			const files = await makePhotoFiles(bitmap, cropRect(initialCrop(bitmap.width, bitmap.height), bitmap.width, bitmap.height));
			if ('close' in bitmap) bitmap.close();
			const result = await uploadPhoto(files, { externalId: item.id }, 'bulk', { skipExisting: !replace, signal });
			if (!result.ok) results.failed.push({ id: item.id, reason: result.error });
			else if (result.skipped) results.skipped++;
			else results.saved++;
		} catch {
			if (!signal.aborted) results.failed.push({ id: item.id, reason: "Couldn't open this photo" });
		} finally {
			progress.done++;
		}
	}

	async function upload() {
		const queue = matched.filter((i) => replace || !matches[i.id.toLowerCase()].hasPhoto);
		controller = new AbortController();
		const { signal } = controller;
		results = { saved: 0, skipped: 0, failed: [] };
		progress = { done: 0, total: queue.length };
		phase = 'uploading';
		let next = 0;
		const worker = async () => {
			while (next < queue.length && !signal.aborted) await processOne(queue[next++], signal);
		};
		await Promise.all([worker(), worker(), worker()]);
		phase = 'done';
		await fetch('/import/photos-log', {
			method: 'POST',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify({ saved: results.saved, skipped: results.skipped, failed: results.failed.length, unmatched: notFound.length + notAllowed.length })
		}).catch(() => {});
		await invalidateAll();
	}

	function reset() {
		controller?.abort();
		items = [];
		matches = {};
		error = null;
		phase = 'pick';
	}
</script>

{#if phase === 'pick' || phase === 'reading'}
	<label class="drop" class:busy={phase === 'reading'}>
		<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M12 16V4M7 9l5-5 5 5M4 20h16" /></svg>
		<strong>{phase === 'reading' ? 'Reading…' : 'Choose a zip or photos'}</strong>
		<input class="sr-only" type="file" accept=".zip,application/zip,image/jpeg,image/png" multiple onchange={onFiles} disabled={phase === 'reading'} />
	</label>
	{#if error}<p class="error" role="alert">{error}</p>{/if}
{:else if phase === 'ready'}
	<div class="summary">
		<p><strong>{plural(items.length, 'photo', 'photos')}</strong> · {n(matched.length)} {matched.length === 1 ? 'matches someone' : 'match people'}{#if withPhoto}, {n(withPhoto)} already {withPhoto === 1 ? 'has' : 'have'} a photo{/if}.</p>
		{#if notFound.length}
			<details>
				<summary>{plural(notFound.length, 'ID', 'IDs')} not found</summary>
				<p class="ids">{notFound.slice(0, 200).map((i) => i.id).join(', ')}{notFound.length > 200 ? '…' : ''}</p>
			</details>
		{/if}
		{#if notAllowed.length}
			<details>
				<summary>{plural(notAllowed.length, 'person', 'people')} outside your buildings</summary>
				<p class="ids">{notAllowed.slice(0, 200).map((i) => i.id).join(', ')}</p>
			</details>
		{/if}
		{#if ignored}<p class="muted">{plural(ignored, 'other file', 'other files')} skipped.</p>{/if}
		{#if withPhoto}
			<label class="check"><input type="checkbox" bind:checked={replace} /> Replace existing photos (old ones are kept)</label>
		{/if}
		<div class="row">
			<button class="btn primary" onclick={upload} disabled={toUpload === 0}>Upload {plural(toUpload, 'photo', 'photos')}</button>
			<button class="btn" onclick={reset}>Cancel</button>
		</div>
	</div>
{:else}
	<div class="summary">
		<div class="bar" role="progressbar" aria-valuemin="0" aria-valuemax={progress.total} aria-valuenow={progress.done}>
			<div style:width="{progress.total ? (progress.done / progress.total) * 100 : 0}%"></div>
		</div>
		{#if phase === 'uploading'}
			<p>Uploading {n(progress.done)} of {n(progress.total)}…</p>
			<div class="row"><button class="btn" onclick={() => controller?.abort()}>Stop</button></div>
		{:else}
			<p role="status"><strong>Saved {plural(results.saved, 'photo', 'photos')}.</strong>{#if results.skipped} {n(results.skipped)} skipped.{/if}{#if progress.done < progress.total} Stopped early.{/if}</p>
			{#if results.failed.length}
				<details open>
					<summary>{n(results.failed.length)} didn't save</summary>
					<ul class="fails">{#each results.failed as f (f.id)}<li><strong>{f.id}</strong> {f.reason}</li>{/each}</ul>
				</details>
			{/if}
			<div class="row"><button class="btn" onclick={reset}>Upload more</button></div>
		{/if}
	</div>
{/if}

<style>
	.drop {
		border: 1.5px dashed var(--border-control);
		border-radius: var(--radius-l);
		padding: 28px 16px;
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 6px;
		cursor: pointer;
		color: var(--text);
	}
	.drop:hover,
	.drop:focus-within {
		border-color: var(--brand-line);
		background: var(--brand-tint);
	}
	.drop.busy {
		cursor: progress;
	}
	.summary {
		display: flex;
		flex-direction: column;
		gap: 10px;
	}
	.summary p {
		margin: 0;
	}
	.muted {
		color: var(--muted);
	}
	.ids {
		font-size: var(--type-small);
		color: var(--muted);
		overflow-wrap: anywhere;
		margin-top: 6px !important;
	}
	summary {
		cursor: pointer;
		font-weight: 600;
		color: var(--brand-ink);
	}
	.check {
		display: flex;
		align-items: center;
		gap: 8px;
	}
	.check input {
		accent-color: var(--brand-line);
	}
	.row {
		display: flex;
		gap: 10px;
	}
	.bar {
		height: 8px;
		border-radius: var(--radius-s);
		background: var(--bg);
		overflow: hidden;
	}
	.bar div {
		height: 100%;
		background: var(--brand);
		transition: width 0.15s;
	}
	.fails {
		list-style: none;
		padding: 0;
		margin: 6px 0 0;
		font-size: var(--type-label);
		max-height: 200px;
		overflow-y: auto;
	}
	.error {
		color: var(--danger);
		margin: 0;
	}
</style>
