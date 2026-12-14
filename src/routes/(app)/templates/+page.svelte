<script lang="ts">
	import { enhance } from '$app/forms';
	import PageHeader from '#lib/components/PageHeader.svelte';
	import Badge from '#lib/components/Badge.svelte';

	let { data, form } = $props();
	let creating = $state(false);
	let newType = $state<'student' | 'staff'>('student');
	const fmt = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' });
	const groups = $derived([
		{ type: 'student' as const, label: 'Students', items: data.templates.filter((t) => t.personType === 'student') },
		{ type: 'staff' as const, label: 'Staff', items: data.templates.filter((t) => t.personType === 'staff') }
	]);
</script>

<PageHeader title="Templates" subtitle="Badges print with the default template for each person type.">
	{#snippet actions()}
		<button class="btn primary" onclick={() => (creating = !creating)}>New template</button>
	{/snippet}
</PageHeader>

{#if form && 'error' in form}<p class="error" role="alert">{form.error}</p>{/if}
{#if form && 'ok' in form}<p class="ok" role="status">{form.ok}</p>{/if}

{#if creating}
	<form method="POST" action="?/create" class="card create">
		<label>Name <input name="name" required maxlength="80" placeholder="Student badge 2027–28" /></label>
		<label>For
			<select name="personType" bind:value={newType}><option value="student">Students</option><option value="staff">Staff</option></select>
		</label>
		<label>Start from
			<select name="copyFrom">
				<option value="blank" selected>Blank badge</option>
				{#each data.templates.filter((t) => t.personType === newType) as t (t.id)}
					<option value={t.id}>Copy of {t.name}</option>
				{/each}
			</select>
		</label>
		<div class="row"><button class="btn primary">Create</button><button type="button" class="btn" onclick={() => (creating = false)}>Cancel</button></div>
	</form>
{/if}

{#each groups as g (g.type)}
	<h2>{g.label}</h2>
	<div class="grid">
		{#each g.items as t (t.id)}
			<article class="card tpl">
				<a class="preview" href="/templates/{t.id}" aria-label="Edit {t.name}">
					<Badge template={t.template} data={data.sample[g.type]} idPrefix="t{t.id.slice(0, 6)}" label="Preview of {t.name}" />
				</a>
				<div class="meta">
					<a class="name" href="/templates/{t.id}">{t.name}</a>
					<span class="muted">{t.template.orientation === 'portrait' ? 'Portrait' : 'Landscape'} · {t.template.back ? 'Two-sided' : 'Front only'} · {fmt.format(new Date(t.updatedAt))}</span>
				</div>
				<div class="row">
					{#if t.isDefault}
						<span class="tag">Default</span>
					{:else}
						<form method="POST" action="?/makeDefault" use:enhance><input type="hidden" name="id" value={t.id} /><button class="btn small">Make default</button></form>
						<form method="POST" action="?/delete" use:enhance={({ cancel }) => { if (!confirm(`Delete ${t.name}?`)) cancel(); }}><input type="hidden" name="id" value={t.id} /><button class="btn small danger">Delete</button></form>
					{/if}
				</div>
			</article>
		{/each}
	</div>
{/each}

<style>
	h2 {
		font-size: 15px;
		margin: 24px 0 12px;
	}
	.grid {
		display: flex;
		flex-wrap: wrap;
		gap: 16px;
	}
	.card {
		background: #fff;
		border-radius: 12px;
		box-shadow: 0 0 0 1px var(--border);
		padding: 16px;
	}
	.tpl {
		width: 236px;
		display: flex;
		flex-direction: column;
		gap: 10px;
	}
	.preview {
		display: block;
		align-self: center;
		width: 150px;
		border-radius: 8px;
		overflow: hidden;
		box-shadow: 0 0 0 1px var(--border);
	}
	.preview:hover {
		box-shadow: 0 0 0 2px var(--accent);
	}
	.meta {
		display: flex;
		flex-direction: column;
		gap: 2px;
	}
	.name {
		font-weight: 700;
		color: var(--ink);
		text-decoration: none;
	}
	.muted {
		color: var(--muted);
		font-size: 12px;
	}
	.row {
		display: flex;
		gap: 8px;
		align-items: center;
	}
	.tag {
		font-size: 12px;
		font-weight: 700;
		color: var(--accent-ink);
	}
	.btn.small {
		padding: 5px 10px;
		font-size: 12px;
	}
	.danger {
		color: #9b1c1c;
	}
	.create {
		display: flex;
		flex-wrap: wrap;
		gap: 12px;
		align-items: flex-end;
		max-width: 760px;
	}
	.create label {
		display: flex;
		flex-direction: column;
		gap: 4px;
		font-weight: 600;
		font-size: 13px;
	}
	.create input,
	.create select {
		padding: 7px 10px;
		border: 1px solid var(--border);
		border-radius: 8px;
		font-weight: 400;
	}
	.error {
		color: #9b1c1c;
	}
	.ok {
		color: var(--accent-ink);
		font-weight: 600;
	}
</style>
