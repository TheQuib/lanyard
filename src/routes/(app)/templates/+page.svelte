<script lang="ts">
	import { notify, notifyError } from '#lib/notify.ts';
	import { enhance } from '$app/forms';
	import PageHeader from '#lib/components/PageHeader.svelte';
	import Badge from '#lib/components/Badge.svelte';

	let { data, form } = $props();
	const fmt = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' });
	const groups = $derived([
		{ type: 'student' as const, label: 'Students', items: data.templates.filter((t) => t.personType === 'student') },
		{ type: 'staff' as const, label: 'Staff', items: data.templates.filter((t) => t.personType === 'staff') }
	]);
	// Action results show as toasts.
	$effect(() => {
		if (form && 'ok' in form) notify(String(form.ok));
		if (form && 'error' in form) notifyError(String(form.error));
	});
</script>

<PageHeader title="Templates" subtitle="Badges print with the default template for students and for staff. Open a template to change who it’s for.">
	{#snippet actions()}
		<form method="POST" action="?/create"><button class="btn primary">New template</button></form>
	{/snippet}
</PageHeader>




{#each groups as g (g.type)}
	<h2>{g.label}</h2>
	<div class="grid">
		{#each g.items as t (t.id)}
			<article class="card tpl">
				<a class="preview" class:landscape={t.template.orientation === 'landscape'} href="/templates/{t.id}" aria-label="Edit {t.name}">
					<Badge template={t.template} data={data.sample[g.type]} idPrefix="t{t.id.slice(0, 6)}" label="Preview of {t.name}" />
				</a>
				<div class="meta">
					<a class="name" href="/templates/{t.id}">{t.name}</a>
					<span class="muted">{t.template.orientation === 'portrait' ? 'Portrait' : 'Landscape'} · {t.template.back ? 'Two-sided' : 'Front only'} · {fmt.format(new Date(t.updatedAt))}</span>
				</div>
				<div class="row">
					<form method="POST" action="?/duplicate"><input type="hidden" name="id" value={t.id} /><button class="btn small">Duplicate</button></form>
					{#if t.isDefault}
						<span class="tag">Default</span>
					{:else}
						<form method="POST" action="?/makeDefault" use:enhance><input type="hidden" name="id" value={t.id} /><button class="btn small">Make default</button></form>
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
		background: var(--surface);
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
		/* Cards in a row share a height; auto margins keep the names and buttons lined up at the bottom. */
		margin: auto 0;
		align-self: center;
		width: 150px;
		border-radius: 8px;
		overflow: hidden;
		box-shadow: 0 0 0 1px var(--border);
	}
	.preview.landscape {
		width: 100%;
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
		flex-wrap: wrap;
		gap: 6px;
		align-items: center;
	}
	.row .btn {
		white-space: nowrap;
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
</style>
