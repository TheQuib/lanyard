import { cardSize, type BadgeElement, type BadgeTemplate, type Orientation, type TextStyle } from './types.ts';

const text = (over: Partial<TextStyle> = {}): TextStyle => ({
	font: 'Arial', size: 6, weight: 400, color: '#000000', align: 'center', letterSpacing: 0, uppercase: false, shrink: true, ...over
});

/**
 * A test badge for checking alignment: a hairline at the card edge, a border 1/16 in inside,
 * a centre crosshair and ruler ticks every 1/16 in along the top and left edges.
 */
export function calibrationTemplate(orientation: Orientation): BadgeTemplate {
	const { width: w, height: h } = cardSize(orientation);
	const inset = 1 / 16;
	const els: BadgeElement[] = [
		{ id: 'edge', type: 'rect', x: 0, y: 0, w, h, fill: null, stroke: '#000000', strokeWidth: 0.5, radius: 0 },
		{ id: 'inset', type: 'rect', x: inset, y: inset, w: w - 2 * inset, h: h - 2 * inset, fill: null, stroke: '#d38229', strokeWidth: 1, radius: 0 },
		{ id: 'cross-h', type: 'line', x: w / 2 - 0.25, y: h / 2, w: 0.5, h: 0, stroke: '#000000', strokeWidth: 0.75 },
		{ id: 'cross-v', type: 'line', x: w / 2, y: h / 2 - 0.25, w: 0, h: 0.5, stroke: '#000000', strokeWidth: 0.75 },
		{ id: 'circle', type: 'rect', x: w / 2 - 0.125, y: h / 2 - 0.125, w: 0.25, h: 0.25, fill: null, stroke: '#000000', strokeWidth: 0.5, radius: 0.125 },
		{ id: 'title', type: 'text', x: 0.2, y: h / 2 - 0.62, w: w - 0.4, h: 0.16, text: 'Lanyard alignment test', style: text({ size: 9, weight: 700 }) },
		{ id: 'help1', type: 'text', x: 0.2, y: h / 2 + 0.34, w: w - 0.4, h: 0.12, text: 'Orange border should be an even 1/16 in from every edge.', style: text() },
		{ id: 'help2', type: 'text', x: 0.2, y: h / 2 + 0.47, w: w - 0.4, h: 0.12, text: 'Ticks are 1/16 in apart. Adjust offsets in print settings.', style: text() }
	];
	for (let i = 1; i * inset < w - 0.01; i++) {
		const long = i % 4 === 0;
		els.push({ id: `tx${i}`, type: 'line', x: i * inset, y: 0, w: 0, h: long ? 0.22 : 0.12, stroke: '#000000', strokeWidth: 0.4 });
	}
	for (let i = 1; i * inset < h - 0.01; i++) {
		const long = i % 4 === 0;
		els.push({ id: `ty${i}`, type: 'line', x: 0, y: i * inset, w: long ? 0.22 : 0.12, h: 0, stroke: '#000000', strokeWidth: 0.4 });
	}
	const label = (name: string) => els.map((e) => (e.id === 'title' && e.type === 'text' ? { ...e, text: `Lanyard alignment test · ${name}` } : e));
	return { orientation, front: { background: '#ffffff', elements: label('front') }, back: { background: '#ffffff', elements: label('back') } };
}
