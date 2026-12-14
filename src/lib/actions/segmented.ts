/**
 * Slides one shared highlight ("pill") behind the selected button of a segmented control,
 * instead of the highlight jumping from button to button. Use on the container:
 *
 *   <div class="seg" use:segmented>  <button class:on={…}>…</button> … </div>
 *
 * The selected button is the one with class "on". With none selected, the pill hides.
 * Styles live in app.css (.seg-pill); the container gets class "pill" so its own
 * ".on" background can step aside.
 */
export function segmented(node: HTMLElement) {
	const pill = document.createElement('span');
	pill.className = 'seg-pill';
	pill.setAttribute('aria-hidden', 'true');
	node.prepend(pill);
	node.classList.add('pill');
	let placed = false;

	function place() {
		const on = node.querySelector<HTMLElement>(':scope > .on');
		if (!on) {
			pill.style.opacity = '0';
			return;
		}
		// The first placement (and a jump after being hidden) shouldn't animate in from 0.
		if (!placed || pill.style.opacity === '0') pill.classList.add('instant');
		pill.style.opacity = '1';
		pill.style.width = `${on.offsetWidth}px`;
		pill.style.height = `${on.offsetHeight}px`;
		pill.style.transform = `translate(${on.offsetLeft}px, ${on.offsetTop}px)`;
		if (pill.classList.contains('instant')) {
			void pill.offsetWidth; // apply without transition, then re-enable it
			pill.classList.remove('instant');
		}
		placed = true;
	}

	const mo = new MutationObserver(place);
	mo.observe(node, { subtree: true, attributes: true, attributeFilter: ['class'], childList: true });
	const ro = new ResizeObserver(place);
	ro.observe(node);
	place();

	return {
		destroy() {
			mo.disconnect();
			ro.disconnect();
			pill.remove();
			node.classList.remove('pill');
		}
	};
}
