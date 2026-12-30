<script lang="ts">
	/** A photo enlarged over the page. Closes with Escape, the button, or a click outside the photo. */
	let { src, alt, caption, onclose }: { src: string; alt: string; caption?: string; onclose: () => void } = $props();
	let dialog: HTMLDialogElement;
	$effect(() => {
		dialog.showModal();
	});
</script>

<!-- Keyboard users close with Escape or the button. -->
<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
<dialog bind:this={dialog} {onclose} aria-label={alt} onclick={(e) => !(e.target as HTMLElement).closest('img, button') && dialog.close()}>
	<figure>
		<img {src} {alt} />
		{#if caption}<figcaption>{caption}</figcaption>{/if}
	</figure>
	<button type="button" aria-label="Close" onclick={() => dialog.close()}>
		<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
	</button>
</dialog>

<style>
	dialog {
		/* Viewport lengths are divided by the page zoom, which multiplies them. */
		--vw: calc(100vw / var(--content-zoom));
		--vh: calc(100dvh / var(--content-zoom));
		width: var(--vw);
		height: var(--vh);
		max-width: none;
		max-height: none;
		box-sizing: border-box;
		margin: 0;
		padding: 0;
		border: 0;
		background: rgb(0 0 0 / 0.85);
		color: #fff;
	}
	dialog::backdrop {
		background: none;
	}
	figure {
		margin: 0;
		height: 100%;
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: 12px;
	}
	img {
		display: block;
		max-width: calc(var(--vw) - 32px);
		max-height: calc(var(--vh) - 120px);
		border-radius: var(--radius);
	}
	figcaption {
		font-size: var(--type-label);
		color: #c9c9cc;
	}
	button {
		position: absolute;
		top: 12px;
		right: 12px;
		width: 44px;
		height: 44px;
		display: flex;
		align-items: center;
		justify-content: center;
		border: 0;
		border-radius: 22px;
		background: rgb(255 255 255 / 0.12);
		color: #fff;
		cursor: pointer;
	}
	button:hover {
		background: rgb(255 255 255 / 0.22);
	}
</style>
