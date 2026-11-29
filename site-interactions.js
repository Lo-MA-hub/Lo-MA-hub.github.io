(() => {
    const nav = document.querySelector('.site-header nav');
    const dropdowns = [...nav.querySelectorAll('.nav-dropdown')];
    const destinations = [...nav.querySelectorAll('a[href^="#"]')];
    const hoverPointer = window.matchMedia('(hover: hover) and (pointer: fine)');
    let openTimer;
    const closeTimers = new Map();

    function cancelHover() {
        window.clearTimeout(openTimer);
        for (const timer of closeTimers.values()) window.clearTimeout(timer);
        closeTimers.clear();
    }

    function closeMenus(except) {
        for (const dropdown of dropdowns) {
            if (dropdown !== except) dropdown.open = false;
        }
    }

    function updateCurrentLocation() {
        for (const link of destinations) {
            if (link.hash === window.location.hash) link.setAttribute('aria-current', 'location');
            else link.removeAttribute('aria-current');
        }
    }

    for (const dropdown of dropdowns) {
        const trigger = dropdown.querySelector('summary');

        dropdown.addEventListener('toggle', () => {
            if (dropdown.open) closeMenus(dropdown);
        });

        dropdown.addEventListener('pointerenter', event => {
            if (!hoverPointer.matches || event.pointerType === 'touch') return;
            window.clearTimeout(openTimer);
            window.clearTimeout(closeTimers.get(dropdown));
            closeTimers.delete(dropdown);
            if (dropdown.open) return;

            openTimer = window.setTimeout(() => {
                if (nav.querySelector('.nav-panel :focus-visible')) return;
                dropdown.setAttribute('data-hover-open', '');
                closeMenus(dropdown);
                dropdown.open = true;
            }, 90);
        });

        dropdown.addEventListener('pointerleave', event => {
            if (!hoverPointer.matches || event.pointerType === 'touch') return;
            window.clearTimeout(openTimer);
            if (!dropdown.hasAttribute('data-hover-open')) return;

            closeTimers.set(dropdown, window.setTimeout(() => {
                closeTimers.delete(dropdown);
                if (!dropdown.matches(':focus-within')) dropdown.open = false;
            }, 140));
        });

        trigger.addEventListener('click', event => {
            cancelHover();
            const pinHoverMenu = dropdown.open && dropdown.hasAttribute('data-hover-open')
                && hoverPointer.matches && event.detail > 0 && event.pointerType !== 'touch';
            dropdown.removeAttribute('data-hover-open');
            if (pinHoverMenu) event.preventDefault();
            else if (!dropdown.open) closeMenus(dropdown);
        });

        dropdown.addEventListener('focusout', event => {
            if (event.relatedTarget && !dropdown.contains(event.relatedTarget)
                    && !dropdown.matches(':hover')) dropdown.open = false;
        });
    }

    document.addEventListener('pointerdown', event => {
        if (event.target.closest('.nav-dropdown')) return;
        cancelHover();
        closeMenus();
    });

    document.addEventListener('keydown', event => {
        if (event.key !== 'Escape') return;
        cancelHover();
        const open = dropdowns.find(dropdown => dropdown.open);
        if (!open) return;
        event.preventDefault();
        open.removeAttribute('data-hover-open');
        if (open.contains(document.activeElement)) open.querySelector('summary').focus();
        open.open = false;
    });

    nav.addEventListener('keydown', event => {
        if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
        const dropdown = event.target.closest('.nav-dropdown');
        if (!dropdown) return;
        event.preventDefault();
        cancelHover();
        dropdown.removeAttribute('data-hover-open');
        closeMenus(dropdown);
        dropdown.open = true;

        const links = [...dropdown.querySelectorAll('.nav-panel a')];
        const current = links.indexOf(document.activeElement);
        const direction = event.key === 'ArrowDown' ? 1 : -1;
        const next = current === -1
            ? (direction === 1 ? 0 : links.length - 1)
            : (current + direction + links.length) % links.length;
        links[next].focus();
    });

    nav.addEventListener('click', event => {
        const link = event.target.closest('a[href^="#"]');
        if (!link || event.defaultPrevented || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        const destination = document.getElementById(link.hash.slice(1));
        if (!destination) return;

        event.preventDefault();
        cancelHover();
        if (window.location.hash !== link.hash) {
            window.history.pushState(null, '', link.hash);
            updateCurrentLocation();
        }
        const heading = document.getElementById(destination.getAttribute('aria-labelledby')) || destination;
        if (!heading.hasAttribute('tabindex')) heading.setAttribute('tabindex', '-1');
        heading.focus({ preventScroll: true });
        closeMenus();
        destination.scrollIntoView({ block: 'start', inline: 'nearest' });
    });

    window.addEventListener('hashchange', updateCurrentLocation);
    updateCurrentLocation();
})();

(() => {
    const header = document.querySelector('.site-header');
    const preview = document.createElement('figure');
    const image = document.createElement('img');
    const caption = document.createElement('figcaption');
    preview.className = 'hover-image-preview';
    preview.setAttribute('aria-hidden', 'true');
    image.alt = '';
    preview.append(image, caption);
    header.before(preview);
    const wideScreen = window.matchMedia('(min-width: 42rem)');
    const precisePointer = window.matchMedia('(hover: hover) and (pointer: fine)');
    const hoverDelay = 55;
    const leaveDelay = 200;
    let activeLink;
    let suppressedLink;
    let pointerX;
    let pointerY;
    let showTimer;
    let hideTimer;

    function hidePreview() {
        window.clearTimeout(hideTimer);
        activeLink?.removeAttribute('data-preview-active');
        activeLink = undefined;
        preview.classList.remove('is-visible');
    }

    function pointerIsWithin(link) {
        const bounds = link.getBoundingClientRect();
        return pointerX >= bounds.left && pointerX < bounds.right
            && pointerY >= bounds.top && pointerY < bounds.bottom;
    }

    function dismissPreview() {
        // Removing the preview can reveal the same thumbnail underneath the pointer.
        if (activeLink && pointerIsWithin(activeLink)) suppressedLink = activeLink;
        window.clearTimeout(showTimer);
        hidePreview();
    }

    function scheduleHide() {
        window.clearTimeout(hideTimer);
        hideTimer = window.setTimeout(() => {
            if (!activeLink?.matches(':hover, :focus-visible') && !preview.matches(':hover')) hidePreview();
        }, leaveDelay);
    }

    function previewPlacement(anchor, ratio, pointerY) {
        const gap = 12;
        const margin = 16;
        const topEdge = Math.max(margin, Math.ceil(header.getBoundingClientRect().bottom) + gap);
        const rightEdge = document.documentElement.clientWidth - margin;
        const bottomEdge = document.documentElement.clientHeight - margin;
        const captionHeight = caption.offsetHeight;
        const edges = preview.offsetWidth - preview.clientWidth;
        const widthForHeight = height => (height - captionHeight - edges) * ratio + edges;
        const fit = (value, min, max) => Math.max(min, Math.min(value, max));
        const preferredWidth = Math.floor(Math.min(800, Math.max(432, anchor.width * 1.8),
            rightEdge - margin, widthForHeight(bottomEdge - topEdge)));
        const minWidth = Math.ceil(anchor.width * 1.05 + edges);
        if (preferredWidth < minWidth) return;

        const rightSpace = rightEdge - anchor.right - gap;
        const leftSpace = anchor.left - gap - margin;
        const aboveSpace = anchor.top - gap - topEdge;
        const belowSpace = bottomEdge - anchor.bottom - gap;
        const rightSide = rightSpace >= leftSpace;
        const aboveSide = aboveSpace >= belowSpace;
        const sideWidth = Math.floor(Math.min(preferredWidth, Math.max(rightSpace, leftSpace)));
        const verticalWidth = Math.floor(Math.min(preferredWidth, widthForHeight(Math.max(aboveSpace, belowSpace))));
        const fitsBeside = sideWidth >= minWidth;
        const fitsVertically = !fitsBeside && verticalWidth >= minWidth;
        const width = fitsBeside ? sideWidth : fitsVertically ? verticalWidth : preferredWidth;
        const height = (width - edges) / ratio + captionHeight + edges;
        const centerX = anchor.left + anchor.width / 2;
        const centerY = anchor.top + anchor.height / 2;
        const previewBottom = Math.max((pointerY ?? centerY) + 32, anchor.top + Math.min(96, anchor.height * .36));
        let x;
        let y;

        if (fitsBeside) {
            x = rightSide ? anchor.right + gap : anchor.left - gap - width;
            y = previewBottom - height;
        } else if (fitsVertically) {
            x = centerX - width / 2;
            y = aboveSide ? anchor.top - gap - height : anchor.bottom + gap;
        } else {
            x = rightSide ? rightEdge - width : margin;
            y = aboveSide ? anchor.top - gap - height : anchor.bottom + gap;
        }

        const left = Math.round(fit(x, margin, rightEdge - width));
        const top = Math.round(fit(y, topEdge, bottomEdge - height));
        const origin = fit(centerX - left, 0, width) + 'px ' + fit(centerY - top, 0, height) + 'px';
        return { width, left, top, origin };
    }

    function showPreview(link, keyboard, pointerY) {
        if (!wideScreen.matches) return;
        const thumbnail = link.querySelector('img');
        if (!thumbnail.naturalWidth || !thumbnail.naturalHeight) return;

        const label = link.closest('figure')?.querySelector('figcaption');
        caption.textContent = (link.dataset.previewCaption || label?.querySelector('strong')?.textContent || label?.textContent || thumbnail.alt).trim();
        const anchor = thumbnail.getBoundingClientRect();
        const placement = previewPlacement(anchor, thumbnail.naturalWidth / thumbnail.naturalHeight, pointerY);
        if (!placement) {
            hidePreview();
            return;
        }

        if (activeLink !== link) activeLink?.removeAttribute('data-preview-active');
        window.clearTimeout(hideTimer);
        activeLink = link;
        link.setAttribute('data-preview-active', '');
        image.width = thumbnail.naturalWidth;
        image.height = thumbnail.naturalHeight;
        const source = thumbnail.currentSrc || thumbnail.src;
        if (image.src !== source) image.src = source;
        preview.style.width = placement.width + 'px';
        preview.style.left = placement.left + 'px';
        preview.style.top = placement.top + 'px';
        preview.style.transformOrigin = placement.origin;
        preview.classList.toggle('is-keyboard', keyboard);
        preview.classList.add('is-visible');
    }


    for (const link of document.querySelectorAll('.figure-zoom')) {
        link.addEventListener('pointerenter', event => {
            if (!wideScreen.matches || !precisePointer.matches || event.pointerType === 'touch') return;
            if (link === suppressedLink) return;

            window.clearTimeout(showTimer);
            if (link === activeLink) {
                window.clearTimeout(hideTimer);
                return;
            }
            showTimer = window.setTimeout(() => showPreview(link, false, event.clientY), hoverDelay);
        });
        link.addEventListener('pointerleave', event => {
            if (event.pointerType === 'touch') return;
            window.clearTimeout(showTimer);
            if (link === activeLink) scheduleHide();
        });
        link.addEventListener('focus', () => {
            if (!link.matches(':focus-visible')) return;
            window.clearTimeout(showTimer);
            showPreview(link, true);
        });
        link.addEventListener('blur', () => {
            if (link === activeLink) scheduleHide();
        });
    }

    document.addEventListener('pointermove', event => {
        if (event.pointerType === 'touch') return;
        pointerX = event.clientX;
        pointerY = event.clientY;
        if (suppressedLink && !pointerIsWithin(suppressedLink)) suppressedLink = undefined;
    }, { passive: true });

    preview.addEventListener('pointerenter', () => {
        window.clearTimeout(hideTimer);
        window.clearTimeout(showTimer);
    });
    preview.addEventListener('pointerleave', scheduleHide);
    document.addEventListener('keydown', event => {
        if (event.key === 'Escape') dismissPreview();
    });
    window.addEventListener('scroll', dismissPreview, { passive: true, capture: true });
    window.addEventListener('resize', dismissPreview, { passive: true });
})();
