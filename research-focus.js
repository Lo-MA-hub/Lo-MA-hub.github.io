const equationTerms = document.querySelectorAll('.equation-term');

for (const term of equationTerms) {
    term.addEventListener('click', () => {
        const shouldExpand = term.getAttribute('aria-expanded') === 'false';

        for (const option of equationTerms) {
            const expanded = option === term && shouldExpand;
            option.setAttribute('aria-expanded', String(expanded));
            document.getElementById(option.getAttribute('aria-controls')).hidden = !expanded;
        }
    });
}
