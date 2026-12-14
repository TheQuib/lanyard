<script lang="ts">
	import PageHeader from '#lib/components/PageHeader.svelte';
	import Empty from '#lib/components/Empty.svelte';

	let { data } = $props();
</script>

<PageHeader title="People" subtitle="{data.total.toLocaleString()} people" />
{#if data.total === 0}
	<Empty>No people yet. Importing from CSV is coming soon.</Empty>
{/if}
