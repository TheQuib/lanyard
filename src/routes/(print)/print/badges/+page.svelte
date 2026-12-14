<script lang="ts">
	import PrintSheets from '#lib/components/PrintSheets.svelte';
	import { toBadgeData } from '#lib/badge/data.ts';
	import { defaultTemplateFor } from '#lib/badge/defaults.ts';

	let { data } = $props();
	const jobs = $derived(data.people.map((p) => ({ key: p.id, template: defaultTemplateFor(p.type), data: toBadgeData(p) })));
	const title = $derived(data.people.length === 1 ? `Badge for ${data.people[0].firstName} ${data.people[0].lastName}` : `${data.people.length} badges`);
</script>

<PrintSheets {jobs} {title} />
