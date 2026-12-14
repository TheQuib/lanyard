<script lang="ts">
	import PageHeader from '#lib/components/PageHeader.svelte';
	import PersonForm from '#lib/components/PersonForm.svelte';

	let { data, form } = $props();
</script>

<PageHeader title="Add person" />
<PersonForm
	values={form?.values ?? data.values}
	errors={form?.errors}
	buildings={data.buildings}
	fields={data.fields}
	buildingLocked={data.buildingLocked}
	isNew
	cancelHref="/people"
/>
