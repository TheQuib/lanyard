<script lang="ts">
	import PageHeader from '#lib/components/PageHeader.svelte';
	import PersonForm from '#lib/components/PersonForm.svelte';

	let { data, form } = $props();
</script>

<PageHeader title="Edit {data.name}" />
<PersonForm
	values={form?.values ?? data.values}
	errors={form?.errors}
	buildings={data.buildings}
	buildingLocked={data.buildingLocked}
	isNew={false}
	cancelHref="/people?q={encodeURIComponent(data.values.externalId)}"
/>
