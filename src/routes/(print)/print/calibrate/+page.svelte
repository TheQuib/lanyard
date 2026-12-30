<script lang="ts">
	import PrintSheets from '#lib/components/PrintSheets.svelte';
	import { calibrationTemplate } from '#lib/badge/calibration.ts';
	import { schoolYear } from '#lib/config.ts';

	let { data } = $props();
	const jobs = $derived([
		{
			key: 'test',
			template: calibrationTemplate(data.orientation),
			data: { externalId: '', type: 'student' as const, firstName: '', lastName: '', building: null, buildingShort: '', buildingAbbr: '', grade: null, title: null, customFields: {}, organization: '', organizationShort: '', schoolYear: schoolYear(), photoUrl: null }
		}
	]);
</script>

<PrintSheets {jobs} title="Alignment test badge" />
