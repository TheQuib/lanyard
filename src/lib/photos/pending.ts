/** A file picked on another page, handed to the photo page so it opens straight in the cropper. */
let pending: { personId: string; file: File } | null = null;

export function setPendingPhoto(personId: string, file: File) {
	pending = { personId, file };
}

/** The file waiting for this person, if any. Reading it clears it. */
export function takePendingPhoto(personId: string | undefined): File | null {
	const file = pending && pending.personId === personId ? pending.file : null;
	pending = null;
	return file;
}
