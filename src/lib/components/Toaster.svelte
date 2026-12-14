<script lang="ts">
	import { Toaster } from 'svelte-sonner';
	import { MediaQuery } from 'svelte/reactivity';

	// Same placement as desk: bottom right on a computer, top centre (under the top bar) on a phone.
	const phone = new MediaQuery('(max-width: 767px)');
</script>

<Toaster
	position={phone.current ? 'top-center' : 'bottom-right'}
	visibleToasts={3}
	duration={6000}
	offset={phone.current ? { top: 68, left: 12, right: 12 } : 16}
	mobileOffset={{ top: 64, left: 12, right: 12 }}
	toastOptions={{ unstyled: true }}
/>
