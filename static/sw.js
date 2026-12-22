// Somente o shell público offline e seus recursos estáticos essenciais.
// As páginas autenticadas e as APIs não passam pelo cache.
const APP_VERSION = '2.3.2';
const CACHE_NAME = 'classeapp-static-v2-3-2';
const OFFLINE_PAGE = '/offline';
const CORE_FILES = [
    OFFLINE_PAGE,
    '/static/styles.css',
    '/static/password_visibility.css',
    '/static/js/password_visibility.js',
    '/static/js/db.js',
    '/static/js/vault.js',
    '/static/js/offline_frequencia.js',
    '/static/js/offline_access.js',
    '/static/js/frequencia.js',
    '/static/js/offline_workspace.js',
    '/static/js/offline_contexto.js',
    '/static/js/offline_academico.js',
    '/static/js/offline_relatorios.js',
    '/static/offline_aparencia.css',
    '/static/js/offline_aparencia.js'
];

function publico(response) {
    return response.ok && response.type === 'basic' && !response.redirected &&
        !response.headers.has('Set-Cookie') &&
        !/(?:private|no-store)/i.test(response.headers.get('Cache-Control') || '');
}

function pedidoPublico(path) {
    return new Request(new URL(path, self.location.origin), {
        credentials: 'omit', cache: 'reload', redirect: 'error'
    });
}

self.addEventListener('install', event => {
    event.waitUntil((async () => {
        const cache = await caches.open(CACHE_NAME);
        // Baixa sem cookies, valida antes de armazenar e só ativa após
        // completar a versão inteira. Um erro mantém o worker anterior.
        for (const path of CORE_FILES) {
            const request = pedidoPublico(path);
            const response = await fetch(request);
            if (!publico(response)) throw new Error('Recurso público indisponível.');
            await cache.put(request, response);
        }
        await self.skipWaiting();
    })());
});

self.addEventListener('activate', event => {
    event.waitUntil(
        caches.keys().then(keys => Promise.all(keys
            .filter(key => key === 'controle-alunos-v2' ||
                (key.startsWith('classeapp-static-') && key !== CACHE_NAME))
            .map(key => caches.delete(key))
        )).then(() => self.clients.claim())
    );
});

async function shellOffline() {
    try {
        const cache = await caches.open(CACHE_NAME);
        const response = await cache.match(OFFLINE_PAGE);
        if (response && publico(response)) return response;
    } catch (_) {}
    return new Response('Espaço offline indisponível. Conecte-se e abra o ClasseApp novamente.', {
        status: 503, headers: {'Content-Type': 'text/plain; charset=utf-8'}
    });
}

async function recursoEssencial(path) {
    let cache;
    try {
        cache = await caches.open(CACHE_NAME);
        const salvo = await cache.match(path);
        if (salvo && publico(salvo)) return salvo;
    } catch (_) { /* Uma restrição de armazenamento não impede a consulta online. */ }
    try {
        const request = pedidoPublico(path);
        const response = await fetch(request);
        if (cache && publico(response)) {
            try { await cache.put(request, response.clone()); } catch (_) {}
        }
        return response;
    } catch (_) {
        if (path === OFFLINE_PAGE) return shellOffline();
        return new Response('Recurso indisponível offline.', {status: 503});
    }
}

self.addEventListener('fetch', event => {
    const request = event.request;
    if (request.method !== 'GET') return;
    const url = new URL(request.url);
    if (url.origin !== self.location.origin) return;
    if (url.pathname.startsWith('/__classeapp_apk__/')) return;
    // Nunca interceptar endpoints API, nem se a URL for aberta na barra de endereços.
    if (url.pathname.startsWith('/api/') || url.pathname === '/health' || url.pathname === '/api') return;

    // O shell utiliza URLs fixas, sem parâmetros. Mantém HTML e JS da mesma
    // versão até que o novo worker termine a instalação.
    if (!url.search && CORE_FILES.includes(url.pathname)) {
        event.respondWith(recursoEssencial(url.pathname));
        return;
    }
    // Outros arquivos estáticos seguem o navegador (sem CacheStorage).
    if (url.pathname.startsWith('/static/')) return;
    if (request.mode === 'navigate') {
        event.respondWith(fetch(request).catch(shellOffline));
    }
});

// Diagnóstico local: apenas versão e contagem dos recursos públicos disponíveis.
self.addEventListener('message', event => {
    if (event.data?.type !== 'CLASSEAPP_OFFLINE_STATUS' || !event.ports?.[0]) return;
    const port = event.ports[0];
    event.waitUntil((async () => {
        let disponiveis = 0;
        try {
            const cache = await caches.open(CACHE_NAME);
            for (const path of CORE_FILES) {
                const response = await cache.match(path);
                if (response && publico(response)) disponiveis++;
            }
        } catch (_) {}
        port.postMessage({version: APP_VERSION, disponiveis, total: CORE_FILES.length});
    })());
});
