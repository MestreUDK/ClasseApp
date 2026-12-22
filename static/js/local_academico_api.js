/* Contratos de leitura acadêmica da interface compartilhada. Apenas dados da
 * cópia autorizada e suas pendências. Nenhuma chamada de rede. */
(() => {
    'use strict';
    const id=v=>String(v??'');
    const eq=(a,b)=>id(a)===id(b);
    const key=f=>[f.turma_id,f.aluno_id,f.data].map(id).join(':');
    const validDate=d=>typeof d==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(d)&&
        !Number.isNaN(Date.parse(d+'T00:00:00Z'))&&new Date(d+'T00:00:00Z').toISOString().slice(0,10)===d;
    const alunoVinculado=(snap,turma,aluno)=>(snap.vinculos||[]).some(v=>eq(v.turma_id,turma)&&eq(v.aluno_id,aluno));
    function ano(snap,turma) {
        return Number(snap.escopo?.turmas?.find(t=>eq(t.id,turma.id))?.ano??turma.ano_letivo??snap.ano_letivo);
    }
    function chamadas(snap,turma,pendentes,conta) {
        const year=ano(snap,turma), mapa=new Map();
        const ids=new Set((snap.vinculos||[]).filter(v=>eq(v.turma_id,turma.id)).map(v=>id(v.aluno_id)));
        for(const f of [...(snap.frequencias||[])].sort((a,b)=>id(a.updated_at).localeCompare(id(b.updated_at)))) {
            if(eq(f.turma_id,turma.id)&&validDate(f.data)&&Number(f.data.slice(0,4))===year&&
                typeof f.presente==='boolean'&&ids.has(id(f.aluno_id)))mapa.set(key(f),{...f});
        }
        for(const p of [...pendentes].sort((a,b)=>(a.id||0)-(b.id||0))){
            const f=p.dados;
            if(p.usuario_id===conta&&f&&eq(f.turma_id,turma.id)&&validDate(f.data)&&
                Number(f.data.slice(0,4))===year&&typeof f.presente==='boolean'&&ids.has(id(f.aluno_id)))
                mapa.set(key(f),{...f,_pendente:true,_conflito:Boolean(p.conflito)});
        }
        return [...mapa.values()];
    }
    function vinculados(snap,turma,alunos) {
        if(!Array.isArray(snap.vinculos))throw new Error('Baixe novamente a cópia para incluir vínculos.');
        const mapa=new Map(alunos.map(a=>[id(a.id),a]));
        return snap.vinculos.filter(v=>eq(v.turma_id,turma.id)&&mapa.has(id(v.aluno_id)))
            .map(v=>({...v,alunos:mapa.get(id(v.aluno_id))}));
    }
    const arredondar=(v,n=2)=>Math.round((v+Number.EPSILON)*10**n)/10**n;
    const numero=v=>v==null||v===''||typeof v==='boolean'||!Number.isFinite(Number(v))?null:Number(v);
    function stats(snap,turma,alunos,edicoes,academicas,fila,conta,inicio,fim,engine) {
        if(!Array.isArray(snap.frequencias))throw new Error('Cópia sem frequência. Baixe novamente.');
        const year=ano(snap,turma);
        if((inicio&&(!validDate(inicio)||Number(inicio.slice(0,4))!==year))||
            (fim&&(!validDate(fim)||Number(fim.slice(0,4))!==year))||(inicio&&fim&&inicio>fim))
            throw new Error('Selecione um intervalo dentro do ano disponível na cópia ('+year+').');
        const vinculadosLista=vinculados(snap,turma,alunos).map(v=>v.alunos);
        const freq=chamadas(snap,turma,fila,conta).filter(f=>(!inicio||f.data>=inicio)&&(!fim||f.data<=fim));
        const frequencia=vinculadosLista.map(a=>{
            const registros=freq.filter(f=>eq(f.aluno_id,a.id));
            const p=registros.filter(f=>f.presente).length;
            return {aluno_id:a.id,nome_completo:a.nome_completo,matricula:a.matricula,total_presencas:p,
                total_faltas:registros.length-p,total_registros:registros.length,
                porcentagem_presenca:registros.length?arredondar(100*p/registros.length,1):0};
        }).sort((a,b)=>id(a.nome_completo).localeCompare(id(b.nome_completo),'pt-BR'));
        // Mesmo motor de rendimento já aprovado no mapa offline.
        const dados=engine.montarDados(snap,academicas.filter(p=>p.usuario_id===conta),fila.filter(p=>p.usuario_id===conta),edicoes);
        const avs=dados.avaliacoes.filter(a=>eq(a.turma_id,turma.id));
        const grupos=new Map(), nomes={avaliacao:'Avaliação',bimestre:'Bimestre',trimestre:'Trimestre',semestre:'Semestre'};
        for(const av of avs){
            if(av.categoria==='recuperacao')continue;
            const tipo=av.periodo_tipo||'avaliacao',n=Number(av.periodo_numero||1),k=tipo+'_'+n;
            if(!grupos.has(k))grupos.set(k,{chave:k,periodo_tipo:tipo,periodo_numero:n,nome_periodo:n+'ª '+(nomes[tipo]||'Avaliação'),avaliacoes:[],alunos:[],media_turma:null});
            grupos.get(k).avaliacoes.push(av);
        }
        const rendimentos=new Map(vinculadosLista.map(a=>[id(a.id),engine.calcularRendimento(a.id,avs,dados.notas)]));
        for(const g of grupos.values()){
            for(const a of vinculadosLista){
                let soma=0,divisor=0,lancadas=0;
                for(const av of g.avaliacoes){
                    const v=numero(dados.notas.get(id(av.id)+':'+id(a.id))?.valor),max=numero(av.nota_maxima)??10;
                    if(max<=0)continue;
                    if(g.periodo_tipo==='avaliacao'){
                        divisor+=max;if(v!==null){soma+=v;lancadas++;}
                    }else{
                        const peso=numero(av.peso)??1;
                        if(v!==null&&peso>0){soma+=v*10/max*peso;divisor+=peso;lancadas++;}
                    }
                }
                const original=lancadas?arredondar(g.periodo_tipo==='avaliacao'?soma*10/Math.max(10,divisor):soma/divisor):null;
                const periodo=g.periodo_tipo==='avaliacao'?rendimentos.get(id(a.id)).periodos[g.periodo_numero]:null;
                const efetiva=periodo?periodo.efetiva:original;
                g.alunos.push({aluno_id:a.id,nome_completo:a.nome_completo,matricula:a.matricula,
                    media_periodo:efetiva,nota_original:original,recuperada:efetiva!==original,total_lancadas:lancadas,total_avaliacoes:g.avaliacoes.length});
            }
            const medias=g.alunos.map(a=>a.media_periodo).filter(v=>v!==null);
            if(medias.length)g.media_turma=arredondar(medias.reduce((a,b)=>a+b,0)/medias.length);
        }
        return {frequencia,notas:{periodos:[...grupos.values()].sort((a,b)=>a.periodo_tipo.localeCompare(b.periodo_tipo)||a.periodo_numero-b.periodo_numero),
            total_avaliacoes:avs.length,recuperacoes_cadastradas:avs.filter(a=>a.categoria==='recuperacao').length}};
    }
    function diario(snap,pendentes,conta,turmas,alunos) {
        if(!Array.isArray(snap.diario))throw new Error('Cópia sem diário. Baixe novamente.');
        const mapa=new Map(snap.diario.map(d=>[id(d.id),{...d}]));
        for(const op of pendentes.filter(p=>p.usuario_id===conta&&p.tipo.startsWith('diario'))){
            const original=mapa.get(id(op.id));
            const base=original||{id:op.id,revision:0,created_at:op.alterado_localmente_em};
            if(op.tipo==='diario_excluir'){
                mapa.set(id(op.id),{...base,...op.restaurar_pendencia?.dados,...op.dados,
                    _pendente:true,_excluido:true,_conflito:op.estado==='conflito',_criado:Boolean(op.origem_local)});
            }else{
                mapa.set(id(op.id),{...base,...op.dados,_pendente:true,_conflito:op.estado==='conflito',_criado:op.tipo==='diario_criar'});
            }
        }
        return [...mapa.values()].map(d=>({...d,
            turmas:turmas.find(t=>eq(t.id,d.turma_id))||null,alunos:alunos.find(a=>eq(a.id,d.aluno_id))||null}))
            .sort((a,b)=>id(b.created_at||b.data_referencia).localeCompare(id(a.created_at||a.data_referencia)));
    }
    const api={ano,validDate,vinculados,chamadas,stats,diario};
    if(typeof window!=='undefined')window.ClasseLocalAcademico=api;
    if(typeof module!=='undefined')module.exports=api;
})();
