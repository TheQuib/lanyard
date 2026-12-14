import type { Person } from '../db/schema.ts';

export interface QueuePerson {
	id: string;
	externalId: string;
	firstName: string;
	lastName: string;
	detail: string;
	photoId: string | null;
}

/** "240412 · Grade 9 · Homeroom 112" */
export function queueDetail(p: Pick<Person, 'externalId' | 'type' | 'grade' | 'title' | 'customFields'>): string {
	const homeroomKey = Object.keys(p.customFields).find((k) => /home\s*room/i.test(k));
	const room = homeroomKey ? p.customFields[homeroomKey] : null;
	return [
		p.externalId,
		p.type === 'student' ? (p.grade ? `Grade ${p.grade}` : null) : p.title,
		room ? (/^\d/.test(room) ? `Homeroom ${room}` : room) : null
	]
		.filter(Boolean)
		.join(' · ');
}

export function toQueuePerson(p: Person): QueuePerson {
	return { id: p.id, externalId: p.externalId, firstName: p.firstName, lastName: p.lastName, detail: queueDetail(p), photoId: p.photoId };
}
