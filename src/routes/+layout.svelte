<script lang="ts">
	import '@fontsource-variable/inter';
	import 'pebble/fonts.css';
	import 'pebble/pebble.css';
	import '../app.css';
	import Toaster from '#lib/components/Toaster.svelte';

	let { children } = $props();
</script>

{@render children()}
<Toaster />
