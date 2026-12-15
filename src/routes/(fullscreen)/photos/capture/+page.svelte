<script lang="ts">
	import { onDestroy, onMount, tick } from 'svelte';
	import { goto } from '$app/navigation';
	import { takePendingPhoto } from '#lib/photos/pending.ts';
	import { APP_NAME } from '#lib/config.ts';
	import PhotoCropper from '#lib/components/PhotoCropper.svelte';
	import { cropRect, initialCrop, type CropState } from '#lib/photos/crop.ts';
	import { decodeImage, grabFrame, makePhotoFiles, PhotoReadError, sourceSize, uploadPhoto, type Source } from '#lib/photos/image.ts';
	import type { QueuePerson } from '#lib/server/photos/queue.ts';

	let { data } = $props();

	// Queue state. `queue` can grow when someone is found with "Find person".
	let queue = $state<QueuePerson[]>([]);
	let index = $state(0);
	let done = $state(new Set<string>());
	$effect.pre(() => {
		queue = [...data.queue];
	});

	const current = $derived(queue[index] ?? null);
	const upNext = $derived(queue.slice(index + 1).filter((p) => !done.has(p.id)).slice(0, 8));
	const total = $derived(queue.length);
	const left = $derived(queue.filter((p) => !done.has(p.id)).length);
	const finished = $derived(total > 0 && !current);

	// Camera.
	let video = $state<HTMLVideoElement>();
	let stream = $state.raw<MediaStream | null>(null);
	let facing = $state<'user' | 'environment'>('user');
	let cameraCount = $state(0);
	let cameraLabel = $state('');
	let cameraError = $state<string | null>(null);

	// Capture state.
	let mode = $state<'live' | 'crop'>('live');
	let source = $state<Source | null>(null);
	let crop = $state<CropState>({ zoom: 1, cx: 0, cy: 0 });
	let saving = $state(false);
	/** Came here with a file already picked (Upload photo on a person's page). */
	let direct = $state(false);
	let opening = $state(false);
	let message = $state<{ text: string; error?: boolean } | null>(null);
	let fileInput = $state<HTMLInputElement>();

	async function startCamera() {
		stopCamera();
		cameraError = null;
		if (!navigator.mediaDevices?.getUserMedia) {
			cameraError = 'This browser has no camera access here. Use Upload photo.';
			return;
		}
		try {
			stream = await navigator.mediaDevices.getUserMedia({
				video: { facingMode: facing, width: { ideal: 1920 }, height: { ideal: 1440 } },
				audio: false
			});
			const devices = await navigator.mediaDevices.enumerateDevices();
			cameraCount = devices.filter((d) => d.kind === 'videoinput').length;
			const track = stream.getVideoTracks()[0];
			cameraLabel = track?.label.replace(/\s*\(.*\)$/, '') ?? '';
		} catch (err) {
			const name = (err as DOMException).name;
			cameraError =
				name === 'NotAllowedError'
					? 'Camera is blocked. Allow camera access for this site, or use Upload photo.'
					: name === 'NotFoundError'
						? 'No camera found. Use Upload photo.'
						: "Camera didn't start. Try again or use Upload photo.";
		}
	}

	// The <video> is recreated each time we return from cropping; reattach the stream.
	$effect(() => {
		if (video && stream && video.srcObject !== stream) {
			video.srcObject = stream;
			video.play().catch(() => {});
		}
	});

	$effect(() => {
		if (!message || message.error) return;
		const t = setTimeout(() => (message = null), 3000);
		return () => clearTimeout(t);
	});

	function stopCamera() {
		stream?.getTracks().forEach((t) => t.stop());
		stream = null;
	}

	function switchCamera() {
		facing = facing === 'user' ? 'environment' : 'user';
		startCamera();
	}

	function useSource(s: Source) {
		source = s;
		const { width, height } = sourceSize(s);
		crop = initialCrop(width, height);
		mode = 'crop';
		message = null;
	}

	function shoot() {
		if (!video || !video.videoWidth || mode !== 'live' || !current) return;
		useSource(grabFrame(video));
	}

	async function onFile(e: Event) {
		const input = e.currentTarget as HTMLInputElement;
		const file = input.files?.[0];
		input.value = '';
		if (file) await openFile(file);
	}

	async function openFile(file: File) {
		opening = true;
		try {
			useSource(await decodeImage(file));
		} catch (err) {
			console.error('Could not open photo', { type: file.type, size: file.size }, err);
			message = {
				text: err instanceof PhotoReadError ? "Couldn't read that file. Copy it to this computer and try again." : "Couldn't open that photo. Try a JPEG or PNG.",
				error: true
			};
		} finally {
			opening = false;
		}
	}

	function retake() {
		mode = 'live';
		source = null;
		message = null;
	}

	/** Back to the live camera, starting it if an uploaded photo skipped it. */
	function backToCamera() {
		retake();
		direct = false;
		if (!stream) startCamera();
	}

	function advance() {
		let next = index + 1;
		while (next < queue.length && done.has(queue[next].id)) next++;
		index = next;
	}

	async function save() {
		if (!source || !current || saving) return;
		saving = true;
		message = null;
		const person = current;
		try {
			const { width, height } = sourceSize(source);
			const files = await makePhotoFiles(source, cropRect(crop, width, height));
			const result = await uploadPhoto(files, { personId: person.id }, data.single ? 'upload' : 'capture');
			if (!result.ok) {
				message = { text: result.error, error: true };
				return;
			}
			if (direct) {
				await goto(data.back);
				return;
			}
			done = new Set(done).add(person.id);
			retake();
			message = { text: `Saved ${person.firstName} ${person.lastName}` };
			advance();
		} catch {
			message = { text: "Photo didn't save. Try again.", error: true };
		} finally {
			saving = false;
		}
	}

	function skip() {
		retake();
		advance();
	}

	// Find person.
	let finding = $state(false);
	let findQuery = $state('');
	let findResults = $state<QueuePerson[]>([]);
	let findTimer: ReturnType<typeof setTimeout>;
	let findInput = $state<HTMLInputElement>();

	async function openFind() {
		finding = true;
		findQuery = '';
		findResults = [];
		await tick();
		findInput?.focus();
	}

	function onFindInput() {
		clearTimeout(findTimer);
		findTimer = setTimeout(async () => {
			const q = findQuery.trim();
			if (!q) return (findResults = []);
			const res = await fetch(`/photos/capture/find?q=${encodeURIComponent(q)}`);
			if (res.ok && findQuery.trim() === q) findResults = await res.json();
		}, 200);
	}

	function pick(p: QueuePerson) {
		const at = queue.findIndex((q) => q.id === p.id);
		if (at >= 0) {
			index = at;
		} else {
			queue.splice(index, 0, p);
			queue = queue;
		}
		const next = new Set(done);
		next.delete(p.id);
		done = next;
		finding = false;
		retake();
	}

	function onKey(e: KeyboardEvent) {
		if (finding || (e.target as HTMLElement)?.closest('input, select, textarea')) return;
		if (e.key === ' ' && mode === 'live') {
			e.preventDefault();
			shoot();
		} else if (e.key === 'Enter' && mode === 'crop') {
			e.preventDefault();
			save();
		} else if (e.key === 'Escape' && mode === 'crop' && !saving) {
			backToCamera();
		}
	}

	const initials = (p: QueuePerson) => `${p.firstName[0] ?? ''}${p.lastName[0] ?? ''}`.toUpperCase();

	onMount(async () => {
		const file = takePendingPhoto(current?.id);
		if (file) {
			direct = true;
			await openFile(file);
			if (mode === 'crop') return;
			direct = false;
		}
		startCamera();
	});
	onDestroy(stopCamera);
</script>

<svelte:head><title>Photos · {APP_NAME}</title></svelte:head>
<svelte:window onkeydown={onKey} />

<div class="screen">
	<section class="stage">
		<header>
			<a class="back" href={data.back}>
				<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg>
				{data.single ? 'People' : 'Photos'}
			</a>
			<span class="title">{data.title}</span>
			<span class="cam">{cameraLabel}</span>
		</header>
		{#if current && !finished}
			<div class="now-mobile">
				<span class="who-now"><strong>{current.firstName} {current.lastName}</strong><small>{current.detail}{#if !data.single} · {done.size} of {total} done{/if}</small></span>
				{#if !data.single}<button type="button" class="ghost small" onclick={skip} disabled={saving}>Skip</button>{/if}
				<button type="button" class="ghost small" onclick={openFind}>Find</button>
			</div>
		{/if}

		<div class="view">
			{#if finished}
				<div class="finished">
					<h2>All done</h2>
					<p>{done.size} {done.size === 1 ? 'photo' : 'photos'} saved.</p>
					<a class="btn primary" href={data.back}>{data.single ? 'Back to People' : 'Back to Photos'}</a>
				</div>
			{:else if total === 0}
				<div class="finished">
					<h2>No one needs a photo here</h2>
					<p>Pick another grade or building, or include people who have photos.</p>
					<a class="btn primary" href="/photos">Back to Photos</a>
				</div>
			{:else if mode === 'crop' && source}
				<PhotoCropper {source} bind:crop />
			{:else}
				<div class="live">
					<!-- svelte-ignore a11y_media_has_caption -->
					<video bind:this={video} class:mirror={facing === 'user'} playsinline muted autoplay></video>
					{#if opening}
						<p class="cam-error" role="status">Opening photo…</p>
					{:else if cameraError}
						<p class="cam-error" role="alert">{cameraError}</p>
					{:else}
						<svg class="oval" viewBox="0 0 400 500" preserveAspectRatio="none" aria-hidden="true"><ellipse cx="200" cy="205" rx="107" ry="135" fill="none" stroke="#d38229" stroke-width="3" stroke-dasharray="10 8" vector-effect="non-scaling-stroke" /></svg>
						<span class="hint">Center face in the oval</span>
					{/if}
				</div>
			{/if}
		</div>

		{#if !finished && total > 0}
			<div class="controls">
				{#if mode === 'live'}
					{#if cameraCount > 1}
						<button class="ghost" type="button" onclick={switchCamera}>Switch camera</button>
					{:else}
						<button class="ghost" type="button" onclick={startCamera} disabled={!cameraError}>Retry camera</button>
					{/if}
					<button class="shutter" type="button" aria-label="Take photo" onclick={shoot} disabled={!!cameraError}></button>
					<button class="ghost" type="button" onclick={() => fileInput?.click()}>Upload photo</button>
					<input bind:this={fileInput} class="sr-only" type="file" accept="image/*" onchange={onFile} tabindex="-1" />
				{:else}
					<button class="ghost" type="button" onclick={backToCamera} disabled={saving}>{direct ? 'Use camera' : 'Retake'}</button>
					<button class="save" type="button" onclick={save} disabled={saving}>
						{saving ? 'Saving…' : data.single ? 'Save' : 'Save and next'}
					</button>
				{/if}
			</div>
		{/if}
		{#if message}
			<p class="toast" class:error={message.error} role={message.error ? 'alert' : 'status'}>{message.text}</p>
		{/if}
	</section>

	<aside class="queue">
		{#if current}
			<div>
				<span class="label">NOW</span>
				<h1>{current.firstName} {current.lastName}</h1>
				<p class="muted">{current.detail}</p>
				{#if current.photoId}<p class="has">Has a photo. Saving replaces it; the old one is kept.</p>{/if}
			</div>
		{/if}

		{#if !data.single && total > 0}
			<div class="progress">
				<div class="counts"><strong>{done.size} of {total} done</strong><span class="muted">{left} left</span></div>
				<div class="bar"><div style:width="{(done.size / total) * 100}%"></div></div>
			</div>

			<div class="next">
				<span class="label">UP NEXT</span>
				{#each upNext as p (p.id)}
					<button type="button" class="person" onclick={() => pick(p)}>
						<span class="initials">{initials(p)}</span>
						<span class="who"><strong>{p.firstName} {p.lastName}</strong><small>{p.detail}</small></span>
					</button>
				{:else}
					<p class="muted small">No one else in this group.</p>
				{/each}
			</div>
		{/if}

		<div class="spacer"></div>

		{#if finding}
			<div class="find">
				<input bind:this={findInput} type="search" placeholder="Search name or ID" bind:value={findQuery} oninput={onFindInput} onkeydown={(e) => e.key === 'Escape' && (finding = false)} />
				{#each findResults as p (p.id)}
					<button type="button" class="person" onclick={() => pick(p)}>
						<span class="initials">{initials(p)}</span>
						<span class="who"><strong>{p.firstName} {p.lastName}</strong><small>{p.detail}</small></span>
					</button>
				{:else}
					{#if findQuery.trim()}<p class="muted small">No one matches.</p>{/if}
				{/each}
				<button type="button" class="btn" onclick={() => (finding = false)}>Close</button>
			</div>
		{:else if !finished && total > 0}
			<div class="actions">
				{#if !data.single}<button type="button" class="btn" onclick={skip} disabled={saving}>Skip</button>{/if}
				<button type="button" class="btn" onclick={openFind}>Find person</button>
			</div>
		{/if}
	</aside>
</div>

<style>
	.screen {
		height: 100vh;
		height: 100dvh;
		display: flex;
		overflow: hidden;
	}
	.stage {
		flex: 1 1 auto;
		min-width: 0;
		background: #1b1b1d;
		color: #fff;
		display: flex;
		flex-direction: column;
		padding: 16px 24px 24px;
		box-sizing: border-box;
		position: relative;
	}
	header {
		display: grid;
		grid-template-columns: 1fr auto 1fr;
		align-items: center;
		gap: 12px;
		min-height: 40px;
	}
	.back {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		color: #fff;
		text-decoration: none;
		font-weight: 600;
		justify-self: start;
	}
	.back:hover {
		color: #f3d3ad;
	}
	.title {
		font-weight: 600;
		text-align: center;
	}
	.cam {
		justify-self: end;
		font-size: 12px;
		color: #a4a5a5;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		max-width: 100%;
	}
	.view {
		flex: 1 1 auto;
		min-height: 0;
		display: flex;
		align-items: center;
		justify-content: center;
		padding: 20px 0;
	}
	.live {
		position: relative;
		height: 100%;
		max-width: 100%;
		aspect-ratio: 4 / 5;
		border-radius: 12px;
		overflow: hidden;
		background: #2a2a2e;
	}
	video {
		width: 100%;
		height: 100%;
		object-fit: cover;
		display: block;
	}
	video.mirror {
		transform: scaleX(-1);
	}
	.oval {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		pointer-events: none;
	}
	.hint {
		position: absolute;
		top: 14px;
		left: 50%;
		transform: translateX(-50%);
		padding: 6px 12px;
		border-radius: 999px;
		background: rgba(27, 27, 29, 0.75);
		font-size: 13px;
		font-weight: 600;
		white-space: nowrap;
	}
	.cam-error {
		position: absolute;
		inset: 0;
		margin: 0;
		display: flex;
		align-items: center;
		justify-content: center;
		text-align: center;
		padding: 24px;
		color: #e8e8ea;
	}
	.controls {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 40px;
		min-height: 80px;
	}
	.ghost {
		padding: 11px 18px;
		border-radius: 8px;
		border: 1px solid #4a4a50;
		background: transparent;
		color: #fff;
		font-weight: 600;
		cursor: pointer;
		min-width: 116px;
	}
	.ghost:disabled {
		opacity: 0.4;
		cursor: default;
	}
	.shutter {
		width: 68px;
		height: 68px;
		border-radius: 50%;
		border: 4px solid #fff;
		background: var(--accent);
		box-shadow: inset 0 0 0 3px #1b1b1d;
		cursor: pointer;
		flex-shrink: 0;
	}
	.shutter:active {
		transform: scale(0.95);
	}
	.shutter:disabled {
		opacity: 0.4;
	}
	.save {
		padding: 12px 22px;
		border-radius: 8px;
		border: 0;
		background: var(--accent);
		color: var(--on-accent);
		font-weight: 700;
		cursor: pointer;
		min-width: 150px;
	}
	.finished {
		text-align: center;
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 8px;
	}
	.finished h2 {
		margin: 0;
		font-size: 24px;
	}
	.finished p {
		margin: 0 0 12px;
		color: #c9c9cc;
	}
	.toast {
		position: absolute;
		bottom: 112px;
		left: 50%;
		transform: translateX(-50%);
		margin: 0;
		padding: 8px 14px;
		border-radius: 8px;
		background: #fff;
		color: #1b1b1d;
		font-weight: 600;
		white-space: nowrap;
		max-width: calc(100% - 32px);
		overflow: hidden;
		text-overflow: ellipsis;
	}
	.toast.error {
		background: #9b1c1c;
		color: #fff;
	}
	.queue {
		flex: 0 0 300px;
		background: var(--surface);
		color: var(--ink);
		padding: 24px 20px;
		display: flex;
		flex-direction: column;
		gap: 20px;
		overflow-y: auto;
		box-sizing: border-box;
	}
	.label {
		font-size: 12px;
		font-weight: 700;
		letter-spacing: 0.06em;
		color: var(--accent-ink);
	}
	.next .label {
		color: var(--muted);
	}
	h1 {
		font-size: 24px;
		margin: 4px 0 2px;
	}
	.muted {
		color: var(--muted);
		margin: 0;
	}
	.small {
		font-size: 13px;
	}
	.has {
		margin: 8px 0 0;
		font-size: 12px;
		color: var(--accent-ink);
	}
	.counts {
		display: flex;
		justify-content: space-between;
		font-size: 13px;
		margin-bottom: 6px;
	}
	.bar {
		height: 6px;
		border-radius: 3px;
		background: var(--ground-2);
		overflow: hidden;
	}
	.bar div {
		height: 100%;
		background: var(--accent);
		transition: width 0.2s;
	}
	.next,
	.find {
		display: flex;
		flex-direction: column;
	}
	.next .label {
		margin-bottom: 6px;
	}
	.person {
		display: flex;
		align-items: center;
		gap: 12px;
		padding: 10px 0;
		border: 0;
		border-top: 1px solid var(--border);
		background: none;
		text-align: left;
		cursor: pointer;
		width: 100%;
	}
	.person:hover strong {
		color: var(--accent-ink);
	}
	.initials {
		width: 32px;
		height: 32px;
		box-sizing: border-box;
		border-radius: 16px;
		border: 1.5px dashed var(--gray);
		font-size: 11px;
		font-weight: 700;
		color: var(--muted);
		display: flex;
		align-items: center;
		justify-content: center;
		flex-shrink: 0;
	}
	.who {
		display: flex;
		flex-direction: column;
		min-width: 0;
	}
	.who strong {
		font-weight: 600;
		font-size: 14px;
	}
	.who small {
		color: var(--muted);
		font-size: 12px;
	}
	.spacer {
		flex: 1;
	}
	.actions {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: 10px;
	}
	.actions .btn {
		justify-content: center;
	}
	.find {
		gap: 8px;
	}
	.find input {
		padding: 10px 12px;
		border-radius: 8px;
		border: 1px solid var(--input-border);
		background: var(--surface);
	}
	.find .btn {
		justify-content: center;
		margin-top: 4px;
	}
	.now-mobile {
		display: none;
	}
	@media (max-width: 820px) {
		.screen {
			flex-direction: column;
			height: auto;
			min-height: 100vh;
			overflow: visible;
		}
		.stage {
			height: 100dvh;
			padding: calc(10px + env(safe-area-inset-top)) 14px calc(14px + env(safe-area-inset-bottom));
		}
		.view {
			padding: 10px 0;
		}
		.now-mobile {
			display: flex;
			align-items: center;
			gap: 8px;
			margin-top: 8px;
			padding: 10px 12px;
			background: rgb(255 255 255 / 0.08);
			border-radius: 10px;
		}
		.who-now {
			flex: 1;
			min-width: 0;
			display: flex;
			flex-direction: column;
		}
		.who-now strong {
			font-size: 17px;
			white-space: nowrap;
			overflow: hidden;
			text-overflow: ellipsis;
		}
		.who-now small {
			color: #c8c8cb;
			white-space: nowrap;
			overflow: hidden;
			text-overflow: ellipsis;
		}
		.find {
			position: fixed;
			inset: 0;
			z-index: 50;
			background: var(--surface);
			padding: calc(16px + env(safe-area-inset-top)) 16px 16px;
			overflow-y: auto;
		}
		.ghost.small {
			padding: 8px 12px;
			min-width: 0;
			font-size: 13px;
		}
		.controls {
			gap: 16px;
		}
		.ghost {
			min-width: 0;
		}
		.queue {
			flex: none;
		}
		.cam {
			display: none;
		}
		header {
			grid-template-columns: auto 1fr;
		}
	}
</style>
