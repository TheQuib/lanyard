<script lang="ts">
	import type { Snippet } from 'svelte';
	import { enhance } from '$app/forms';
	import type { PersonFormValues } from '#lib/server/roster/person.ts';

	let {
		values,
		errors = {},
		buildings,
		buildingLocked,
		isNew,
		cancelHref,
		fields,
		children
	}: {
		values: PersonFormValues;
		errors?: Record<string, string>;
		buildings: string[];
		/** Operators must pick one of their buildings; admins can also leave it blank. */
		buildingLocked: boolean;
		isNew: boolean;
		cancelHref: string;
		/** Custom fields, in order (Admin → Fields). */
		fields: string[];
		/** More about this person, shown between the details and the Save button. */
		children?: Snippet;
	} = $props();

	const formId = $props.id();

	let type = $state<'student' | 'staff'>('student');
	let saving = $state(false);
	$effect.pre(() => {
		type = values.type;
	});
</script>

<form
	id={formId}
	method="POST"
	action={isNew ? undefined : '?/save'}
	class="card"
	novalidate
	use:enhance={() => {
		saving = true;
		return async ({ update }) => {
			await update({ reset: false });
			saving = false;
		};
	}}
>
	<fieldset class="type">
		<legend>Type</legend>
		<label><input type="radio" name="type" value="student" bind:group={type} /> Student</label>
		<label><input type="radio" name="type" value="staff" bind:group={type} /> Staff</label>
	</fieldset>

	<div class="fields">
		<label class:invalid={errors.firstName}>
			First name
			<input name="firstName" value={values.firstName} autocomplete="off" required aria-invalid={!!errors.firstName} />
			{#if errors.firstName}<span class="err">{errors.firstName}</span>{/if}
		</label>
		<label class:invalid={errors.lastName}>
			Last name
			<input name="lastName" value={values.lastName} autocomplete="off" required aria-invalid={!!errors.lastName} />
			{#if errors.lastName}<span class="err">{errors.lastName}</span>{/if}
		</label>
		<label class:invalid={errors.externalId}>
			{type === 'student' ? 'Student ID' : 'Staff ID'}
			<input name="externalId" value={values.externalId} autocomplete="off" required aria-invalid={!!errors.externalId} />
			{#if errors.externalId}<span class="err">{errors.externalId}</span>{/if}
		</label>
		<label class:invalid={errors.building}>
			Building
			<select name="building" value={values.building ?? ''} aria-invalid={!!errors.building}>
				<option value="">{buildingLocked ? 'Choose…' : 'No building'}</option>
				{#each buildings as b (b)}<option value={b}>{b}</option>{/each}
				{#if values.building && !buildings.includes(values.building)}<option value={values.building}>{values.building}</option>{/if}
			</select>
			{#if errors.building}<span class="err">{errors.building}</span>{/if}
		</label>
		{#if type === 'student'}
			<label>
				Grade
				<input name="grade" value={values.grade ?? ''} autocomplete="off" inputmode="text" placeholder="e.g. 9 or K" />
			</label>
		{:else}
			<input type="hidden" name="grade" value={values.grade ?? ''} />
		{/if}
		<label>
			Title / department
			<input name="title" value={values.title ?? ''} autocomplete="off" placeholder={type === 'student' ? 'Optional' : 'e.g. Science'} />
		</label>
	</div>

	{#if fields.length}
		<div class="fields">
			{#each fields as f (f)}
				<label>
					{f}
					<input type="hidden" name="customKey" value={f} />
					<input name="customValue" value={values.custom.find((c) => c.key.toLowerCase() === f.toLowerCase())?.value ?? ''} autocomplete="off" />
				</label>
			{/each}
		</div>
	{/if}
	{#if errors.custom}<span class="err">{errors.custom}</span>{/if}

	{#if !isNew}
		<label class="check">
			<input type="checkbox" name="active" checked={values.active} />
			Active <span class="muted">Inactive people are hidden from search and printing.</span>
		</label>
	{/if}
</form>

{@render children?.()}

<!-- Outside the card, and below everything else on the page: it saves the person and goes back to People. -->
<div class="actions">
	<button class="btn primary" form={formId} disabled={saving}>{saving ? 'Saving…' : isNew ? 'Add person' : 'Save and close'}</button>
	<a class="btn" href={cancelHref}>Cancel</a>
</div>

<style>
	.card {
		background: var(--surface);
		border-radius: var(--radius-l);
		border: 1px solid var(--border);
		box-shadow: var(--shadow);
		padding: 24px;
		display: flex;
		flex-direction: column;
		gap: 20px;
		max-width: 640px;
		box-sizing: border-box;
	}
	fieldset {
		border: 0;
		padding: 0;
		margin: 0;
		display: flex;
		flex-wrap: wrap;
		gap: 10px 20px;
	}
	legend {
		font-size: var(--type-small);
		font-weight: 600;
		color: var(--muted);
		margin-bottom: 8px;
		padding: 0;
	}
	.type label {
		display: flex;
		align-items: center;
		gap: 6px;
		font-weight: 500;
	}
	input[type='radio'],
	input[type='checkbox'] {
		accent-color: var(--brand-line);
		width: 16px;
		height: 16px;
	}
	.fields {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
		gap: 16px;
	}
	.fields label {
		display: flex;
		flex-direction: column;
		gap: 6px;
		font-size: var(--type-small);
		font-weight: 600;
		color: var(--muted);
	}
	input:not([type='radio']):not([type='checkbox']),
	select {
		padding: 10px 12px;
		border-radius: var(--radius);
		border: 1px solid var(--border-control);
		background: var(--surface);
		font-size: var(--type-row);
		font-weight: 400;
		color: var(--text);
		min-width: 0;
	}
	.invalid input,
	.invalid select {
		border-color: var(--danger);
	}
	.err {
		color: var(--danger);
		font-size: var(--type-small);
		font-weight: 500;
	}
	.check {
		display: flex;
		align-items: center;
		gap: 8px;
		font-weight: 600;
	}
	.muted {
		color: var(--muted);
		font-weight: 400;
	}
	.actions {
		margin-top: 20px;
		display: flex;
		gap: 10px;
	}
</style>
