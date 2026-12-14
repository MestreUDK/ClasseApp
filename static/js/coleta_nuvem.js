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
    const id = v => String(v);
    const anoValido = n => Number.isInteger(n) && n >= 2000 && n <= 2100;
    function anoTurma(copia, turmaId) {
        // Cópias antigas baixavam um único ano para todas as turmas.
        if (!copia.escopo) return anoValido(copia.ano_letivo) ? copia.ano_letivo : null;
        const item = copia.escopo.turmas.find(t => id(t.id) === id(turmaId));
        return anoValido(item?.ano) ? item.ano : null;
    }
    function criarEscopo(turmas, gerais = false) {
        if (!turmas.length || turmas.some(t => !t.id || !anoValido(Number(t.ano_letivo))))
            throw new Error('Selecione turmas com ano letivo entre 2000 e 2100.');
        return {versao:1, turmas:turmas.map(t=>({id:id(t.id), ano:Number(t.ano_letivo)})), gerais:!!gerais};
    }
    function descricao(copia) {
        if (!copia.escopo) return `cópia antiga — frequência de ${copia.ano_letivo ?? 'ano não definido'}`;
        const anos=[...new Set(copia.escopo.turmas.map(t=>t.ano))].sort();
        return `seleção de ${copia.escopo.turmas.length} turma(s) · ${anos.join(', ')}${copia.escopo.gerais?' · alunos e diário gerais incluídos':''}`;
    }
    async function lista(url, consulta) {
        const dados=await consulta(url);
        if (!Array.isArray(dados) || dados.length>=1000) throw new Error('Resposta incompleta ou limite de registros atingido.');
        return dados;
    }
    async function catalogo(consulta) { return lista('/api/turmas',consulta); }
    async function coletar(escopo, consulta, {etapa=()=>{}, progresso=()=>{}, parcial=false, exigirTodas=false}={}) {
        const todas=await catalogo(consulta);
        const ids=new Set(escopo.turmas.map(t=>id(t.id)));
        const turmas=todas.filter(t=>ids.has(id(t.id)));
        if(exigirTodas && (turmas.length!==ids.size || turmas.some(t=>Number(t.ano_letivo)!==escopo.turmas.find(x=>id(x.id)===id(t.id)).ano)))
            throw new Error('A seleção mudou na nuvem. Atualize a lista de turmas.');
        const vinculos=[], avaliacoes=[], notas=[], diario=[], chamadas=[];
        for (const [i,t] of turmas.entries()) {
            const tid=encodeURIComponent(t.id);
            etapa(`Baixando vínculos e diário — turma ${i+1}/${turmas.length}...`);
            const links=await lista(`/api/turmas/${tid}/alunos_vinculados`,consulta);
            for(const link of links) if(link.alunos?.id) vinculos.push({turma_id:t.id,aluno_id:link.alunos.id});
            diario.push(...await lista(`/api/diario?turma_id=${tid}`,consulta));
            if(!parcial) avaliacoes.push(...await lista(`/api/turma/${tid}/avaliacoes`,consulta));
        }
        if(escopo.gerais) diario.push(...await lista('/api/diario?sem_turma=1',consulta));
        const alunosIds=[...new Set([...vinculos.map(v=>id(v.aluno_id)),...diario.filter(d=>d.aluno_id).map(d=>id(d.aluno_id))])];
        const alunos=[];
        if(escopo.gerais) alunos.push(...await lista('/api/alunos',consulta));
        else for(let i=0;i<alunosIds.length;i+=100) {
            const grupo=alunosIds.slice(i,i+100);
            alunos.push(...await lista('/api/alunos?ids='+encodeURIComponent(grupo.join(',')),consulta));
        }
        if(!parcial) {
            const total=avaliacoes.length+turmas.length;
            progresso(0,total);
            for(const [i,av] of avaliacoes.entries()) {
                etapa(`Baixando notas — avaliação ${i+1}/${avaliacoes.length}...`);
                const d=await consulta(`/api/avaliacao/${encodeURIComponent(av.id)}/diario`);
                if(!d?.avaliacao||!Array.isArray(d.alunos)||d.alunos.length>=1000) throw new Error('Notas incompletas.');
                for(const a of d.alunos) notas.push({avaliacao_id:av.id,aluno_id:a.id,nota_id:a.nota_id||null,valor:a.nota,revision:a.revision,recupera_periodo:a.recupera_periodo??null});
                progresso(i+1,total);
            }
            for(const [i,t] of turmas.entries()) {
                const ano=escopo.turmas.find(x=>id(x.id)===id(t.id)).ano;
                const regs=await frequencias(t.id,ano,consulta,n=>etapa(`Baixando frequências — turma ${i+1}/${turmas.length} (${ano}): ${n} registros`));
                if(chamadas.length+regs.length>100000) throw new Error('Limite de frequência excedido.');
                chamadas.push(...regs); progresso(avaliacoes.length+i+1,total);
            }
        }
        return {turmas,alunos,vinculos,avaliacoes,notas,diario,frequencias:chamadas};
    }
    window.ClasseColeta = {
        iniciar() { if (ativa) return false; ativa = true; return true; },
        finalizar() { ativa = false; },
        consultar, frequencias, catalogo, criarEscopo, coletar, anoTurma, descricao
    };
})();
