(() => {
    const preview = document.createElement('dialog');
    if (typeof preview.showModal !== 'function') return;

    preview.className = 'image-preview';
    preview.setAttribute('aria-labelledby', 'image-preview-caption');
    preview.innerHTML = `
        <div class="image-preview-bar">
            <h2 id="image-preview-caption"></h2>
            <button type="button" autofocus>Close <span aria-hidden="true">×</span></button>
        </div>
        <div class="image-preview-media">
            <img alt="">
            <p role="status" hidden>Unable to load this image.</p>
        </div>`;
    document.body.appendChild(preview);

    const image = preview.querySelector('img');
    const caption = preview.querySelector('h2');
    const closeButton = preview.querySelector('button');
    const message = preview.querySelector('[role="status"]');
    let trigger;
    let pressedBackdrop = false;

    closeButton.addEventListener('click', () => preview.close());
    preview.addEventListener('pointerdown', event => {
        pressedBackdrop = event.target === preview;
    });
    preview.addEventListener('click', event => {
        if (pressedBackdrop && event.target === preview) preview.close();
        pressedBackdrop = false;
    });
    preview.addEventListener('close', () => {
        document.documentElement.classList.remove('image-preview-open');
        image.removeAttribute('src');
        trigger?.focus({ preventScroll: true });
        trigger = undefined;
        pressedBackdrop = false;
    });
    image.addEventListener('error', () => {
        if (preview.open) {
            image.hidden = true;
            message.hidden = false;
        }
    });

    document.addEventListener('click', event => {
        if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        const link = event.target.closest('a[data-image-preview]');
        if (!link || preview.open) return;

        const thumbnail = link.querySelector('img');
        event.preventDefault();
        trigger = link;
        caption.textContent = link.dataset.imagePreview || link.closest('figure').querySelector('figcaption')?.textContent.trim() || thumbnail.alt;
        image.alt = thumbnail.alt;
        image.hidden = false;
        message.hidden = true;
        image.src = link.href;
        preview.showModal();
        document.documentElement.classList.add('image-preview-open');
    });
})();
