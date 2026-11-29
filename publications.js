let bibliography;

function loadBibliography() {
    if (!bibliography) {
        bibliography = fetch('publications.bib')
            .then(response => {
                if (!response.ok) throw new Error('Bibliography unavailable');
                return response.text();
            })
            .then(text => {
                const entries = text.trim().split(/\n\s*\n(?=@)/);
                return new Map(entries.map(entry => [entry.slice(entry.indexOf('{') + 1, entry.indexOf(',')).trim(), entry.trim()]));
            })
            .catch(error => {
                bibliography = undefined;
                throw error;
            });
    }
    return bibliography;
}

for (const button of document.querySelectorAll('.bib-toggle')) {
    button.hidden = false;
    button.addEventListener('click', async () => {
        const panel = document.getElementById(button.getAttribute('aria-controls'));
        panel.hidden = !panel.hidden;
        button.setAttribute('aria-expanded', String(!panel.hidden));
        if (panel.hidden || panel.querySelector('pre')) return;

        panel.textContent = 'Loading BibTeX…';
        try {
            const entries = await loadBibliography();
            const entry = entries.get(button.dataset.key);
            if (!entry) throw new Error('Citation not found');
            const citation = document.createElement('pre');
            citation.textContent = entry;
            panel.replaceChildren(citation);
        } catch {
            const link = document.createElement('a');
            link.href = 'publications.bib';
            link.download = '';
            link.textContent = 'Download the bibliography';
            panel.replaceChildren('Could not load this citation. ', link);
        }
    });
}
