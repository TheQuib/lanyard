/** Display helpers shared by people screens. */

export function fullName(p: { firstName: string; lastName: string }): string {
	return `${p.firstName} ${p.lastName}`;
}

export function initials(p: { firstName: string; lastName: string }): string {
	return `${p.firstName[0] ?? ''}${p.lastName[0] ?? ''}`.toUpperCase();
}

export function gradeOrDept(p: { type: string; grade: string | null; title: string | null }): string {
	if (p.type === 'student') return p.grade ? `Grade ${p.grade}` : '—';
	return p.title || '—';
}

export const typeLabel = (type: string) => (type === 'student' ? 'Student' : 'Staff');

const REASONS: Record<string, string> = { new: 'New', replacement: 'Replacement', reprint: 'Reprint' };

export function lastPrintedLabel(at: number | null, reason: string | null): string {
	if (!at) return 'Never';
	const d = new Date(at);
	const sameYear = d.getFullYear() === new Date().getFullYear();
	const date = d.toLocaleDateString(undefined, sameYear ? { month: 'short', day: 'numeric' } : { month: 'short', day: 'numeric', year: 'numeric' });
	return reason && reason !== 'new' ? `${date} · ${REASONS[reason]}` : date;
}
