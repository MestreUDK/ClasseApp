/* Reutiliza exclusivamente preferências de aparência, nunca credenciais. */
(() => {
    'use strict';
    const root = document.documentElement;
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    let account = null;
    function apply() {
        let prefs = {};
        try {
            if (account) prefs = JSON.parse(localStorage.getItem('classeapp:appearance:v1:' + account) || '{}') || {};
        } catch (_) {}
        root.dataset.theme = ['light','dark'].includes(prefs.mode) ? prefs.mode : (media.matches ? 'dark' : 'light');
        root.dataset.layout = prefs.layout === 'studio' ? 'studio' : 'classic';
        root.dataset.accent = ['blue','green','purple','orange','teal','rose'].includes(prefs.accent) ? prefs.accent : 'blue';
    }
    document.addEventListener('classeapp:offline:desbloqueado', event => {
        account = event.detail?.usuarioId || null;
        apply();
    });
    document.addEventListener('classeapp:offline:bloqueado', () => { account = null; apply(); });
    if (media.addEventListener) media.addEventListener('change', apply);
    else if (media.addListener) media.addListener(apply);
    apply();
})();
