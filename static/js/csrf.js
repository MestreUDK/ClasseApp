// Acrescenta o token apenas a operações de escrita no próprio ClasseApp.
(() => {
    const token = document.querySelector('meta[name="classeapp-csrf"]')?.content;
    if (!token) return;
    const original = window.fetch.bind(window);
    window.fetch = function(input, init) {
        const url = new URL(input instanceof Request ? input.url : input, location.href);
        const method = String(init?.method || (input instanceof Request ? input.method : 'GET')).toUpperCase();
        if (url.origin !== location.origin || !['POST', 'PUT', 'PATCH', 'DELETE'].includes(method)) {
            return original(input, init);
        }
        const headers = new Headers(init?.headers ?? (input instanceof Request ? input.headers : undefined));
        headers.set('X-ClasseApp-CSRF', token);
        // Não permitir que um redirecionamento encaminhe o token a outro domínio.
        return original(input, {...init, headers, redirect: 'error'});
    };
})();
