import { toast } from 'svelte-sonner';
import NotifyToast from './components/NotifyToast.svelte';

export type NotifyKind = 'success' | 'error' | 'info';

/**
 * Shows a toast: bottom right on a computer, top centre on a phone (see Toaster.svelte).
 * The same pattern as desk: sonner, unstyled, drawn by NotifyToast.
 * Errors stay until dismissed so they aren't missed.
 */
export function notify(title: string, opts: { body?: string; kind?: NotifyKind } = {}) {
	const kind = opts.kind ?? 'success';
	const id: string = crypto.randomUUID();
	toast.custom(NotifyToast, {
		id,
		duration: kind === 'error' ? Infinity : 6000,
		componentProps: { id, title, body: opts.body ?? null, kind }
	});
	return id;
}

export const notifyError = (title: string, body?: string) => notify(title, { body, kind: 'error' });
