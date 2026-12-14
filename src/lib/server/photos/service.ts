import { and, desc, eq, sql } from 'drizzle-orm';
import type { BatchItem } from 'drizzle-orm/batch';
import { jpegSize } from '#lib/photos/jpeg.ts';
import { audit } from '../audit.ts';
import { people, photos, type Person, type User } from '../db/schema.ts';
import { canEditBuilding } from '../guard.ts';
import type { Platform } from '../platform.ts';

export const MAX_PHOTO_BYTES = 5 * 1024 * 1024;
const MAX_SIDE = 4000;

export class PhotoError extends Error {
	constructor(
		message: string,
		readonly status: number
	) {
		super(message);
	}
}

export const photoKey = (personId: string, photoId: string, thumb = false) =>
	`people/${personId}/${photoId}${thumb ? '-thumb' : ''}.jpg`;

async function checkJpeg(file: File | null, label: string): Promise<{ bytes: Uint8Array; width: number; height: number }> {
	if (!file || file.size === 0) throw new PhotoError(`No ${label} was sent.`, 400);
	if (file.size > MAX_PHOTO_BYTES) throw new PhotoError('Photo is too large.', 413);
	const bytes = new Uint8Array(await file.arrayBuffer());
	const size = jpegSize(bytes);
	if (!size) throw new PhotoError("That isn't a JPEG photo.", 415);
	if (size.width > MAX_SIDE || size.height > MAX_SIDE) throw new PhotoError('Photo is too large.', 413);
	return { bytes, ...size };
}

/** Finds the person by internal id or external ID and checks the user may change them. */
export async function findPersonForPhoto(
	platform: Platform,
	user: User,
	by: { personId?: string | null; externalId?: string | null }
): Promise<Person> {
	const { db } = platform;
	const where = by.personId
		? eq(people.id, by.personId)
		: by.externalId
			? sql`lower(${people.externalId}) = lower(${by.externalId})`
			: undefined;
	if (!where) throw new PhotoError('Say who the photo is for.', 400);
	const [person] = await db.select().from(people).where(where).limit(1);
	if (!person) throw new PhotoError('No one has that ID.', 404);
	if (!canEditBuilding(user, person.building)) throw new PhotoError('That person is not in your buildings.', 403);
	return person;
}

/** Stores a new photo and makes it current. Earlier photos are kept. */
export async function savePhoto(
	platform: Platform,
	user: User,
	person: Person,
	files: { photo: File | null; thumb: File | null },
	source: 'capture' | 'upload' | 'bulk'
): Promise<{ id: string }> {
	const photo = await checkJpeg(files.photo, 'photo');
	const thumb = await checkJpeg(files.thumb, 'thumbnail');
	const id = crypto.randomUUID();
	const key = photoKey(person.id, id);
	const thumbKey = photoKey(person.id, id, true);

	await platform.photos.put(key, photo.bytes, 'image/jpeg');
	await platform.photos.put(thumbKey, thumb.bytes, 'image/jpeg');
	try {
		const { db } = platform;
		await platform.batch([
			db.insert(photos).values({ id, personId: person.id, filePath: key, width: photo.width, height: photo.height, createdBy: user.id }) as unknown as BatchItem<'sqlite'>,
			db.update(people).set({ photoId: id, updatedAt: new Date() }).where(eq(people.id, person.id)) as unknown as BatchItem<'sqlite'>
		]);
	} catch (err) {
		await platform.photos.delete(key).catch(() => {});
		await platform.photos.delete(thumbKey).catch(() => {});
		throw err;
	}
	await audit(platform.db, { userId: user.id, action: 'photo_save', target: person.id, details: { photoId: id, source, replaced: person.photoId } });
	return { id };
}

/** Makes an earlier photo current again. */
export async function setCurrentPhoto(platform: Platform, user: User, person: Person, photoId: string): Promise<void> {
	const { db } = platform;
	const [photo] = await db.select({ id: photos.id }).from(photos).where(and(eq(photos.id, photoId), eq(photos.personId, person.id))).limit(1);
	if (!photo) throw new PhotoError('That photo is gone.', 404);
	await db.update(people).set({ photoId, updatedAt: new Date() }).where(eq(people.id, person.id));
	await audit(db, { userId: user.id, action: 'photo_set_current', target: person.id, details: { photoId, replaced: person.photoId } });
}

export async function listPhotos(platform: Platform, personId: string) {
	return platform.db
		.select({ id: photos.id, createdAt: photos.createdAt })
		.from(photos)
		.where(eq(photos.personId, personId))
		.orderBy(desc(photos.createdAt));
}
