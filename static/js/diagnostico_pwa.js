// Verificação voluntária, sem consultar dados escolares ou modificar o cofre.
(() => {
    'use strict';
    const painel = document.getElementById('diagnostico-pwa');
    if (!painel) return;
    const botao = document.getElementById('pwa-verificar');
    const servidor = document.getElementById('pwa-servidor');
    const recursos = document.getElementById('pwa-recursos');
    const capacidades = document.getElementById('pwa-capacidades');
    const status = document.getElementById('pwa-diagnostico-status');
    const versao = painel.dataset.version;
    const android = (navigator.userAgent || '').includes('ClasseAppAndroid/');

    function consultarWorker() {
        return new Promise((resolve, reject) => {
            const controller = navigator.serviceWorker?.controller;
            if (!controller) { reject(new Error('Sem controle ativo')); return; }
            const channel = new MessageChannel();
            const limite = setTimeout(() => {
                channel.port1.close();
                reject(new Error('Sem resposta'));
            }, 4000);
            channel.port1.onmessage = event => {
                clearTimeout(limite);
                channel.port1.close();
                resolve(event.data);
            };
            try { controller.postMessage({type:'CLASSEAPP_OFFLINE_STATUS'}, [channel.port2]); }
            catch (erro) { clearTimeout(limite); channel.port1.close(); reject(erro); }
        });
    }

    async function consultarServidor() {
        const controller = new AbortController();
        const limite = setTimeout(() => controller.abort(), 5000);
        try {
            const resposta = await fetch('/health', {cache:'no-store', signal:controller.signal});
            if (!resposta.ok) throw new Error('Servidor indisponível');
            const dados = await resposta.json();
            if (dados.status !== 'online') throw new Error('Estado inesperado');
            servidor.textContent = dados.version === versao ? 'Online · versão atual' :
                'Online · versão diferente da página';
        } catch (_) {
            servidor.textContent = 'Indisponível ou sem conexão';
        } finally { clearTimeout(limite); }
    }

    async function verificar() {
        if (botao.disabled) return;
        botao.disabled = true;
        status.textContent = 'Verificando, aguarde...';
        const faltantes = [];
        if (!window.isSecureContext) faltantes.push('contexto seguro (HTTPS)');
        if (!android && !('serviceWorker' in navigator)) faltantes.push('Service Worker');
        if (!window.indexedDB) faltantes.push('IndexedDB');
        if (!window.crypto?.subtle) faltantes.push('Web Crypto');
        if (!android && !window.caches) faltantes.push('CacheStorage');
        capacidades.textContent = faltantes.length ? 'Indisponíveis: ' + faltantes.join(', ') : 'Compatíveis';
        servidor.textContent = 'Consultando...';
        recursos.textContent = 'Verificando...';
        try {
            await Promise.all([consultarServidor(), (async () => {
                if (faltantes.length) { recursos.textContent = 'Recursos do navegador insuficientes'; return; }
                if (android) { recursos.textContent = 'Recursos empacotados no APK · confirme abrindo Offline'; return; }
                try {
                    const dados = await consultarWorker();
                    if (!dados || !Number.isInteger(dados.total) || dados.total <= 0 ||
                        !Number.isInteger(dados.disponiveis) || dados.disponiveis < 0 ||
                        dados.disponiveis > dados.total) throw new Error('Resposta inválida');
                    if (dados.version !== versao) recursos.textContent = 'Atualização pendente · recarregue online';
                    else recursos.textContent = dados.disponiveis === dados.total
                        ? `Recursos prontos · ${dados.total}/${dados.total}`
                        : `Incompleto · ${dados.disponiveis}/${dados.total}`;
                } catch (_) {
                    recursos.textContent = 'Ainda não confirmado · recarregue online e tente novamente';
                }
            })()]);
            status.textContent = 'Verificação concluída. Confirme também o acesso à sua cópia no Espaço offline; nenhum dado local foi alterado.';
        } finally { botao.disabled = false; }
    }
    botao.addEventListener('click', verificar);
})();
