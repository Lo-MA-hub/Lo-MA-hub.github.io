const backdrop = document.querySelector('.architectural-background');
const mask = document.getElementById('architecture-clearance');
const feather = document.getElementById('architecture-feather');
const blur = document.getElementById('architecture-blur');
const regions = document.getElementById('architecture-regions');
const motionPreference = window.matchMedia('(prefers-reduced-motion: reduce)');
const svgNamespace = 'http://www.w3.org/2000/svg';
const contentRoots = document.querySelectorAll('#main, .site-footer');
const scrollableContent = document.querySelectorAll('.scene-equation-scroll, .horama-figures');

// The plan stays fixed. Cache content coordinates in document space and translate the mask on scroll.
let contentRects = [];
let geometryDirty = true;
let visibleBand;
let frameId = 0;
let viewportWidth;
let viewportHeight;
let padding;

function measureContent() {
    viewportWidth = backdrop.clientWidth;
    viewportHeight = backdrop.clientHeight;
    const narrowViewport = viewportWidth <= 768;
    const deviation = narrowViewport ? 8 : 11;
    padding = narrowViewport ? 26 : 36;
    const bleed = padding + deviation * 3;

    for (const element of [mask, feather]) {
        element.setAttribute('x', -bleed);
        element.setAttribute('y', -bleed);
        element.setAttribute('width', viewportWidth + bleed * 2);
        element.setAttribute('height', viewportHeight + bleed * 2);
    }
    blur.setAttribute('stdDeviation', deviation);

    contentRects = [];
    const clips = new Map([...scrollableContent].map(element => [element, element.getBoundingClientRect()]));
    const range = document.createRange();
    const mediaSelector = 'img, video, iframe, .viewer-frame, .scene-equation, .context-figure svg';

    function addRect(rect, element) {
        const clip = clips.get(element.closest('.scene-equation-scroll, .horama-figures'));
        const left = Math.max(rect.left, clip?.left ?? -Infinity);
        const right = Math.min(rect.right, clip?.right ?? Infinity);
        if (right <= left || rect.height <= 0) return;

        contentRects.push({
            left: left + window.scrollX,
            top: rect.top + window.scrollY,
            width: right - left,
            height: rect.height,
        });
    }

    for (const root of contentRoots) {
        for (const element of root.querySelectorAll(mediaSelector)) {
            if (!element.closest('[hidden], .viewer-frame img')) addRect(element.getBoundingClientRect(), element);
        }

        // Text ranges protect the ink on each line without masking the empty half of a short line.
        const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
        while (walker.nextNode()) {
            const node = walker.currentNode;
            const firstCharacter = node.data.search(/\S/);
            if (firstCharacter === -1 || node.parentElement.closest('svg, math, script, style, [hidden], .scene-equation')) continue;

            range.setStart(node, firstCharacter);
            range.setEnd(node, node.data.trimEnd().length);
            for (const rect of range.getClientRects()) addRect(rect, node.parentElement);
        }
    }

    visibleBand = undefined;
    geometryDirty = false;
}

function updateVisibleBand(scrollTop) {
    const buffer = 240;
    if (visibleBand && scrollTop >= visibleBand.top + padding && scrollTop + viewportHeight <= visibleBand.bottom - padding) return;

    visibleBand = { top: scrollTop - buffer, bottom: scrollTop + viewportHeight + buffer };
    const batch = document.createDocumentFragment();

    for (const rect of contentRects) {
        if (rect.top > visibleBand.bottom || rect.top + rect.height < visibleBand.top) continue;

        const shape = document.createElementNS(svgNamespace, 'rect');
        shape.setAttribute('x', rect.left - padding);
        shape.setAttribute('y', rect.top - padding);
        shape.setAttribute('width', rect.width + padding * 2);
        shape.setAttribute('height', rect.height + padding * 2);
        shape.setAttribute('rx', padding / 2);
        batch.appendChild(shape);
    }

    regions.replaceChildren(batch);
}

function drawFrame() {
    frameId = 0;
    if (motionPreference.matches) return;
    if (geometryDirty) measureContent();

    updateVisibleBand(window.scrollY);
    regions.setAttribute('transform', `translate(${-window.scrollX} ${-window.scrollY})`);
    backdrop.setAttribute('data-adaptive', '');
}

function requestFrame() {
    if (!motionPreference.matches && !frameId) frameId = window.requestAnimationFrame(drawFrame);
}

function invalidateGeometry() {
    geometryDirty = true;
    requestFrame();
}

window.addEventListener('scroll', requestFrame, { passive: true });
window.addEventListener('resize', invalidateGeometry, { passive: true });
for (const element of scrollableContent) element.addEventListener('scroll', invalidateGeometry, { passive: true });

const observer = new ResizeObserver(invalidateGeometry);
for (const element of document.querySelectorAll('#main > section, .site-footer')) observer.observe(element);
document.fonts?.ready.then(invalidateGeometry);

motionPreference.addEventListener('change', () => {
    if (motionPreference.matches) {
        window.cancelAnimationFrame(frameId);
        frameId = 0;
        backdrop.removeAttribute('data-adaptive');
    }
    invalidateGeometry();
});

requestFrame();
