/* Coletas sequenciais e paginadas. Não persiste nada por conta própria. */
(() => {
    'use strict';
    let ativa = false;
    async function consultar(url, signal) {
        if (signal?.aborted) throw new DOMException('Download cancelado', 'AbortError');
        const controller = new AbortController();
        const cancelar = () => controller.abort();
        signal?.addEventListener('abort', cancelar, {once:true});
        const timer = setTimeout(cancelar, 45000);
        try {
            const resposta = await fetch(url, {credentials:'same-origin', cache:'no-store', signal:controller.signal});
            if (!resposta.ok) throw new Error(`Falha HTTP ${resposta.status}`);
            return await resposta.json();
        } catch (erro) {
            if (controller.signal.aborted && !signal?.aborted) throw new Error('Tempo limite da consulta excedido.');
            throw erro;
        } finally {
            clearTimeout(timer);
            signal?.removeEventListener('abort', cancelar);
        }
    }
    async function frequencias(turmaId, ano, consultarPagina, progresso = () => {}) {
        const registros = [];
        const base = `/api/turma/${encodeURIComponent(turmaId)}/frequencias_ano?ano=${ano}&limite=500`;
        let offset = 0;
        while (true) {
            const dados = await consultarPagina(`${base}&offset=${offset}`);
            if (!dados || !Array.isArray(dados.registros) || dados.registros.length > 500 ||
                !Object.hasOwn(dados, 'proximo_offset')) throw new Error('Página de frequência inválida.');
            registros.push(...dados.registros);
            if (registros.length > 100000) throw new Error('Limite de frequência excedido.');
            progresso(registros.length);
            if (dados.proximo_offset === null) return registros;
            if (dados.registros.length !== 500 || dados.proximo_offset !== offset + 500 ||
                dados.proximo_offset > 100000) throw new Error('Paginação de frequência incompleta.');
            offset = dados.proximo_offset;
        }
    }
    window.ClasseColeta = {
        iniciar() { if (ativa) return false; ativa = true; return true; },
        finalizar() { ativa = false; },
        consultar, frequencias
    };
})();
