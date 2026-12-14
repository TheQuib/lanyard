import { json } from '@sveltejs/kit';
import { requireRole } from '#lib/server/guard.ts';
import { getPlatform } from '#lib/server/platform.ts';
import { findPersonForPhoto, PhotoError, savePhoto } from '#lib/server/photos/service.ts';
import type { RequestHandler } from './$types';

/**
 * Saves a photo the browser already cropped and resized.
 * Form fields: photo, thumb (JPEG files), personId or externalId, source,
 * and skipExisting=1 to leave people who already have a photo alone.
 */
export const POST: RequestHandler = async ({ locals, request }) => {
	const user = requireRole(locals, 'operator');
	const platform = getPlatform();
	const form = await request.formData();
	const source = String(form.get('source'));
	try {
		const person = await findPersonForPhoto(platform, user, {
			personId: form.get('personId') as string | null,
			externalId: form.get('externalId') as string | null
		});
		if (form.get('skipExisting') === '1' && person.photoId) {
			return json({ ok: true, skipped: true, personId: person.id });
		}
		const { id } = await savePhoto(
			platform,
			user,
			person,
			{ photo: form.get('photo') as File | null, thumb: form.get('thumb') as File | null },
			source === 'bulk' ? 'bulk' : source === 'upload' ? 'upload' : 'capture'
		);
		return json({ ok: true, photoId: id, personId: person.id });
	} catch (err) {
		if (err instanceof PhotoError) return json({ ok: false, error: err.message }, { status: err.status });
		console.error('Photo save failed', err);
		return json({ ok: false, error: "Photo didn't save. Try again." }, { status: 500 });
	}
};
