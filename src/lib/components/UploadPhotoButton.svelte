<script lang="ts">
	import { goto } from '$app/navigation';
	import { setPendingPhoto } from '#lib/photos/pending.ts';

	let { personId, small = false }: { personId: string; small?: boolean } = $props();
	let input: HTMLInputElement;

	/** The photo page does the cropping and saving. */
	function onFile() {
		const file = input.files?.[0];
		input.value = '';
		if (!file) return;
		setPendingPhoto(personId, file);
		goto(`/photos/capture?id=${encodeURIComponent(personId)}`);
	}
</script>

<button type="button" class="btn" class:small onclick={() => input.click()}>Upload photo</button>
<input bind:this={input} type="file" accept="image/*" hidden aria-label="Photo file" onchange={onFile} />

<style>
	.btn.small {
		padding: 5px 10px;
		font-size: var(--type-small);
	}
</style>
