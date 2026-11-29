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
    const dialog = document.getElementById('figure-gallery');
    const triggers = [...document.querySelectorAll('#main [aria-controls="figure-gallery"]')];
    if (typeof dialog.showModal !== 'function') {
        for (const trigger of triggers) {
            if (trigger instanceof HTMLButtonElement) trigger.disabled = true;
        }
        return;
    }

    const image = dialog.querySelector('img');
    const caption = dialog.querySelector('.figure-gallery-caption');
    const count = dialog.querySelector('.figure-gallery-count');
    const message = dialog.querySelector('.figure-gallery-error');
    const media = dialog.querySelector('.figure-gallery-media');
    const previous = dialog.querySelector('.figure-gallery-previous');
    const next = dialog.querySelector('.figure-gallery-next');
    let opener;
    let items = [];
    let index = 0;
    let pressedBackdrop = false;

    function finishImage() {
        if (!dialog.open) return;

        const loaded = image.naturalWidth > 0;
        media.removeAttribute('aria-busy');
        image.hidden = !loaded;
        message.hidden = loaded;
    }

    function showImage() {
        const trigger = items[index];
        const figure = trigger.closest('figure');
        const thumbnail = trigger.querySelector('img') || figure.querySelector('img');
        const label = figure.querySelector('figcaption');
        const description = trigger.dataset.previewCaption || label?.querySelector('strong')?.textContent
            || label?.textContent || thumbnail.alt;
        caption.textContent = description.replace(/\s+/g, ' ').trim();
        count.textContent = (index + 1) + ' / ' + items.length;
        image.alt = thumbnail.alt;
        media.setAttribute('aria-busy', 'true');
        image.hidden = true;
        message.hidden = true;

        const source = trigger instanceof HTMLAnchorElement ? trigger.href : (thumbnail.currentSrc || thumbnail.src);
        if (image.src !== source) image.src = source;
        if (image.complete) finishImage();
    }

    function move(direction) {
        if (items.length < 2) return;
        index = (index + direction + items.length) % items.length;
        showImage();
    }

    function isBackdrop(event) {
        if (event.target !== dialog) return false;
        const bounds = dialog.getBoundingClientRect();
        return event.clientX < bounds.left || event.clientX >= bounds.right
            || event.clientY < bounds.top || event.clientY >= bounds.bottom;
    }

    for (const trigger of triggers) {
        trigger.addEventListener('click', event => {
            if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
            event.preventDefault();
            if (dialog.open) return;
            opener = trigger;
            items = triggers.filter(item => !item.closest('[hidden]'));
            index = items.indexOf(opener);
            previous.disabled = next.disabled = items.length < 2;

            dialog.showModal();
            showImage();
        });
    }

    previous.addEventListener('click', () => move(-1));
    next.addEventListener('click', () => move(1));
    dialog.querySelector('.figure-gallery-close').addEventListener('click', () => dialog.close());
    image.addEventListener('load', finishImage);
    image.addEventListener('error', finishImage);

    dialog.addEventListener('keydown', event => {
        if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
        event.preventDefault();
        move(event.key === 'ArrowLeft' ? -1 : 1);
    });
    dialog.addEventListener('pointerdown', event => { pressedBackdrop = isBackdrop(event); });
    dialog.addEventListener('click', event => {
        if (pressedBackdrop && isBackdrop(event)) dialog.close();
        pressedBackdrop = false;
    });
    dialog.addEventListener('close', () => {
        if (dialog.open) return;
        image.hidden = true;
        image.removeAttribute('src');
        media.removeAttribute('aria-busy');
        pressedBackdrop = false;
        opener?.focus({ preventScroll: true });
        opener = undefined;
    });
})();
