import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { eq } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { fakeJpeg } from '#lib/photos/test-helpers.ts';
import { openSqlite } from '../db/sqlite.ts';
import { auditLog, people, photos, type User } from '../db/schema.ts';
import { createFilesystemStorage } from '../storage/filesystem.ts';
import type { Platform } from '../platform.ts';
import { findPersonForPhoto, listPhotos, PhotoError, photoKey, savePhoto, setCurrentPhoto } from './service.ts';
import { loadQueue, photoNeedsByGrade, queueDetail } from './queue.ts';

let dir: string;
let platform: Platform;
const admin = { id: 'u1', role: 'admin', buildings: [] } as unknown as User;
const operator = { id: 'u1', role: 'operator', buildings: ['MS'] } as unknown as User;
const jpeg = (w: number, h: number) => new File([fakeJpeg(w, h)], 'p.jpg', { type: 'image/jpeg' });

beforeEach(async () => {
	dir = await mkdtemp(path.join(tmpdir(), 'lanyard-photos-'));
	const h = openSqlite(':memory:', 'drizzle');
	platform = { db: h.db, batch: h.batch, photos: createFilesystemStorage(dir) };
	await h.db.insert((await import('../db/schema.ts')).users).values({ id: 'u1', entraOid: 'o', name: 'U', role: 'admin' });
	await h.db.insert(people).values([
		{ id: 'a', externalId: '240318', type: 'student', firstName: 'Avery', lastName: 'Kowalski', building: 'HS', grade: '9', customFields: { Homeroom: '112' } },
		{ id: 'b', externalId: '240412', type: 'student', firstName: 'Marcus', lastName: 'Bell', building: 'HS', grade: '9' },
		{ id: 'c', externalId: 'S-1', type: 'staff', firstName: 'Dana', lastName: 'Whitmer', building: 'HS', title: 'Science' }
	]);
});
afterEach(() => rm(dir, { recursive: true, force: true }));

describe('savePhoto', () => {
	it('stores both files, records the photo and makes it current', async () => {
		const person = await findPersonForPhoto(platform, admin, { externalId: '240318' });
		const { id } = await savePhoto(platform, admin, person, { photo: jpeg(960, 1200), thumb: jpeg(192, 240) }, 'capture');
		const [p] = await platform.db.select().from(people).where(eq(people.id, 'a'));
		expect(p.photoId).toBe(id);
		const [row] = await platform.db.select().from(photos);
		expect(row).toMatchObject({ personId: 'a', width: 960, height: 1200, filePath: photoKey('a', id) });
		expect(await platform.photos.get(photoKey('a', id, true))).not.toBeNull();
		expect((await platform.db.select().from(auditLog))[0]).toMatchObject({ action: 'photo_save', target: 'a' });
	});

	it('keeps earlier photos and can switch back', async () => {
		const person = await findPersonForPhoto(platform, admin, { personId: 'a' });
		const first = await savePhoto(platform, admin, person, { photo: jpeg(960, 1200), thumb: jpeg(192, 240) }, 'capture');
		const again = await findPersonForPhoto(platform, admin, { personId: 'a' });
		await savePhoto(platform, admin, again, { photo: jpeg(960, 1200), thumb: jpeg(192, 240) }, 'capture');
		expect(await listPhotos(platform, 'a')).toHaveLength(2);
		await setCurrentPhoto(platform, admin, again, first.id);
		expect((await platform.db.select().from(people).where(eq(people.id, 'a')))[0].photoId).toBe(first.id);
	});

	it('rejects non-JPEGs and missing thumbnails', async () => {
		const person = await findPersonForPhoto(platform, admin, { personId: 'a' });
		const png = new File([new Uint8Array([0x89, 0x50, 0x4e, 0x47])], 'p.png');
		await expect(savePhoto(platform, admin, person, { photo: png, thumb: jpeg(1, 1) }, 'upload')).rejects.toThrow("That isn't a JPEG photo.");
		await expect(savePhoto(platform, admin, person, { photo: jpeg(960, 1200), thumb: null }, 'upload')).rejects.toThrow('No thumbnail was sent.');
		expect(await platform.db.select().from(photos)).toHaveLength(0);
	});

	it('finds people by ID ignoring case and enforces buildings', async () => {
		expect((await findPersonForPhoto(platform, admin, { externalId: 's-1' })).id).toBe('c');
		await expect(findPersonForPhoto(platform, admin, { externalId: 'nope' })).rejects.toThrow('No one has that ID.');
		await expect(findPersonForPhoto(platform, operator, { personId: 'a' })).rejects.toBeInstanceOf(PhotoError);
	});
});

describe('queue', () => {
	it('lists people needing photos by name, with a homeroom line', async () => {
		const q = await loadQueue(platform.db, ['HS'], { grade: '9', type: 'student', includeWithPhotos: false });
		expect(q.map((p) => p.lastName)).toEqual(['Bell', 'Kowalski']);
		expect(q[1].detail).toBe('240318 · Grade 9 · Homeroom 112');
		expect(await loadQueue(platform.db, [], { grade: null, type: null, includeWithPhotos: true })).toEqual([]);
	});
	it('counts needs by grade and staff', async () => {
		expect(await photoNeedsByGrade(platform.db, null)).toEqual({ grades: [{ grade: '9', total: 2, needed: 2 }], staff: { total: 1, needed: 1 } });
	});
	it('describes staff by title', () => {
		expect(queueDetail({ externalId: 'S-1', type: 'staff', grade: null, title: 'Science', customFields: {} })).toBe('S-1 · Science');
	});
});
