<script lang="ts">
	import { enhance } from '$app/forms';
	import type { PersonFormValues } from '#lib/server/roster/person.ts';

	let {
		values,
		errors = {},
		buildings,
		buildingLocked,
		isNew,
		cancelHref
	}: {
		values: PersonFormValues;
		errors?: Record<string, string>;
		buildings: string[];
		/** Operators pick from their buildings; admins can type a new one. */
		buildingLocked: boolean;
		isNew: boolean;
		cancelHref: string;
	} = $props();

	let type = $state<'student' | 'staff'>('student');
	let custom = $state<{ key: string; value: string }[]>([]);
	let saving = $state(false);
	$effect.pre(() => {
		type = values.type;
		custom = values.custom.map((c) => ({ ...c }));
	});
</script>

<form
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
			{#if buildingLocked}
				<select name="building" value={values.building ?? ''} aria-invalid={!!errors.building}>
					<option value="">Choose…</option>
					{#each buildings as b (b)}<option value={b}>{b}</option>{/each}
				</select>
			{:else}
				<input name="building" list="person-buildings" value={values.building ?? ''} autocomplete="off" />
				<datalist id="person-buildings">{#each buildings as b (b)}<option value={b}></option>{/each}</datalist>
			{/if}
			{#if errors.building}<span class="err">{errors.building}</span>{/if}
		</label>
		{#if type === 'student'}
			<label>
				Grade
				<input name="grade" value={values.grade ?? ''} autocomplete="off" inputmode="text" placeholder="e.g. 9 or K" />
			</label>
			<input type="hidden" name="title" value={values.title ?? ''} />
		{:else}
			<label>
				Title / department
				<input name="title" value={values.title ?? ''} autocomplete="off" placeholder="e.g. Science" />
			</label>
			<input type="hidden" name="grade" value={values.grade ?? ''} />
		{/if}
	</div>

	<fieldset class="custom">
		<legend>Other fields</legend>
		{#each custom as c, i (i)}
			<div class="pair">
				<input name="customKey" placeholder="Name, e.g. Homeroom" aria-label="Field name" bind:value={c.key} />
				<input name="customValue" placeholder="Value" aria-label="Field value" bind:value={c.value} />
				<button type="button" class="btn icon" aria-label="Remove field" onclick={() => custom.splice(i, 1)}>×</button>
			</div>
		{/each}
		<button type="button" class="btn small" onclick={() => custom.push({ key: '', value: '' })}>Add field</button>
		{#if errors.custom}<span class="err">{errors.custom}</span>{/if}
	</fieldset>

	{#if !isNew}
		<label class="check">
			<input type="checkbox" name="active" checked={values.active} />
			Active <span class="muted">Inactive people are hidden from search and printing.</span>
		</label>
	{/if}

	<div class="actions">
		<button class="btn primary" disabled={saving}>{saving ? 'Saving…' : isNew ? 'Add person' : 'Save'}</button>
		<a class="btn" href={cancelHref}>Cancel</a>
	</div>
</form>

<style>
	.card {
		background: #fff;
		border-radius: 12px;
		box-shadow: 0 0 0 1px var(--border);
		padding: 24px;
		display: flex;
		flex-direction: column;
		gap: 20px;
		max-width: 640px;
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
		font-size: 12px;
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
		accent-color: var(--accent);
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
		font-size: 12px;
		font-weight: 600;
		color: var(--muted);
	}
	input:not([type='radio']):not([type='checkbox']),
	select {
		padding: 10px 12px;
		border-radius: 8px;
		border: 1px solid var(--input-border);
		background: #fff;
		font-size: 14px;
		font-weight: 400;
		color: var(--ink);
		min-width: 0;
	}
	.invalid input,
	.invalid select {
		border-color: #c0392b;
	}
	.err {
		color: #9b1c1c;
		font-size: 12px;
		font-weight: 500;
	}
	.custom {
		flex-direction: column;
		align-items: flex-start;
	}
	.pair {
		display: flex;
		gap: 8px;
		width: 100%;
	}
	.pair input {
		flex: 1 1 0;
	}
	.btn.icon {
		padding: 6px 12px;
		font-size: 18px;
		line-height: 1;
	}
	.btn.small {
		padding: 6px 12px;
		font-size: 13px;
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
		display: flex;
		gap: 10px;
	}
</style>
