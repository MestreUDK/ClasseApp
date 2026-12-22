/* API local exclusiva das páginas empacotadas. Nunca usa fetch de rede.
   O snapshot permanece criptografado e as edições conservam a revisão original. */
(() => {
    'use strict';
    const prefix='/__classeapp_apk__';
    if(!location.pathname.startsWith(prefix+'/web/')) return;
    let conta;
    try {conta=sessionStorage.getItem('classeapp:offline:conta-aba');} catch(_){}
    const access=window.ClasseOfflineAccess;
    const gate=()=>location.replace(prefix+'/offline?workspace=1');
    if(conta)document.documentElement.dataset.appearanceUser=conta;
    const ready=conta?access.restaurarAcessoLocal(conta).catch(()=>false):Promise.resolve(false);
    let locked=false;
    function lock(){if(locked)return;locked=true;document.body?.replaceChildren();gate();}
    document.addEventListener('classeapp:offline:bloqueado',lock);
    ready.then(ok=>{if(!ok)lock();});
    window.addEventListener('pageshow',()=>ready.then(ok=>{if(!ok||!access.estaDesbloqueado(conta))lock();}));
    window.ClasseLocal=true;
    window.ClasseLocalId=new URLSearchParams(location.search).get('id')||'';
    window.CLASSE_USUARIO_ID=conta;
    const response=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json'}});
    const eq=(a,b)=>String(a)===String(b);
    const fields=['nome_completo','matricula','telefone','email','data_nascimento','aniversario_dia_mes','detalhes'];
    window.fetch=async (input,options={})=>{
        try {
            if(!await ready||!access.estaDesbloqueado(conta)){lock();return response({error:'Cofre bloqueado.'},401);}
            const url=new URL(typeof input==='string'?input:input.url,location.origin);
            if(url.origin!==location.origin)return response({error:'Recurso indisponível localmente.'},403);
            const method=(options.method||'GET').toUpperCase();
            const [snap,edicoes]=await Promise.all([obterSnapshot(conta),listarEdicoesOffline(conta)]);
            if(!access.estaDesbloqueado(conta)){lock();return response({error:'Cofre bloqueado.'},401);}
            if(!snap)return response({error:'Baixe uma cópia na Sincronização.'},404);
            const draft=(tipo,id)=>edicoes.find(d=>d.tipo===tipo&&eq(d.id,id));
            const rows=tipo=>(snap[tipo]||[]).map(r=>({...r,...draft(tipo,r.id)?.dados}));
            const turmas=rows('turmas').map(t=>({...t,ano_letivo:t.ano_letivo??snap.ano_letivo}));
            const alunos=rows('alunos');
            const ac=window.ClasseLocalAcademico;
            const scoped=url.pathname.match(/^\/api\/turmas?\/([^/]+)(?:\/(alunos_vinculados|datas_chamada|stats))?$/);
            if(scoped&&method==='GET'){
                const turma=turmas.find(t=>eq(t.id,decodeURIComponent(scoped[1])));
                if(!turma)return response({error:'Turma fora da cópia local.'},404);
                const op=scoped[2];
                if(!op)return response(turma);
                if(op==='alunos_vinculados')return response(ac.vinculados(snap,turma,alunos));
                if(!Array.isArray(snap.frequencias)||!Array.isArray(snap.vinculos))return response({error:'Baixe uma cópia atualizada com frequência e vínculos.'},409);
                const fila=(await getPendentes()).filter(p=>p.usuario_id===conta);
                if(!access.estaDesbloqueado(conta)){lock();return response({error:'Cofre bloqueado.'},401);}
                if(op==='datas_chamada')return response([...new Set(ac.chamadas(snap,turma,fila,conta).map(f=>f.data))].sort().reverse().map(data_chamada=>({data_chamada})));
                if(op==='stats'){
                    const academicas=await listarEdicoesAcademicas(conta);
                    if(!access.estaDesbloqueado(conta)){lock();return response({error:'Cofre bloqueado.'},401);}
                    return response(ac.stats(snap,turma,alunos,edicoes,academicas,fila,conta,url.searchParams.get('inicio'),url.searchParams.get('fim'),window.ClasseRelatoriosOffline));
                }
            }
            if(url.pathname==='/api/frequencia'&&['GET','POST'].includes(method)){
                const dados=method==='POST'?JSON.parse(options.body||'{}'):Object.fromEntries(url.searchParams);
                const turma=turmas.find(t=>eq(t.id,dados.turma_id));
                if(!turma)return response({error:'Turma fora da cópia local.'},404);
                if(!Array.isArray(snap.vinculos)||!Array.isArray(snap.frequencias))return response({error:'Cópia sem frequência ou vínculos.'},409);
                if(!ac.validDate(dados.data)||Number(dados.data.slice(0,4))!==ac.ano(snap,turma))return response({error:'Data fora do ano letivo da cópia.'},400);
                const fila=(await getPendentes()).filter(p=>p.usuario_id===conta);
                if(!access.estaDesbloqueado(conta)){lock();return response({error:'Cofre bloqueado.'},401);}
                const registros=ac.chamadas(snap,turma,fila,conta).filter(f=>f.data===dados.data);
                if(method==='GET')return response(registros);
                const aluno=ac.vinculados(snap,turma,alunos).find(v=>eq(v.aluno_id,dados.aluno_id));
                if(!aluno||typeof dados.presente!=='boolean')return response({error:'Aluno não vinculado ou marcação inválida.'},400);
                const anterior=registros.find(f=>eq(f.aluno_id,aluno.aluno_id));
                const revision=anterior?.revision??0;
                if(!Number.isInteger(revision)||revision<0||dados.revision!==revision)return response({error:'Revisão inválida. Recarregue a chamada.'},409);
                if(anterior?._conflito)return response({error:'Resolva o conflito na Central de Sincronização.'},409);
                const payload={turma_id:turma.id,aluno_id:aluno.aluno_id,data:dados.data,presente:dados.presente,revision};
                await salvarFrequenciaUnica({usuario_id:conta,dados:payload});
                return response({...payload,_pendente:true});
            }
            const diary=url.pathname.match(/^\/api\/diario(?:\/([^/]+))?(?:\/(restaurar))?$/);
            if(diary){
                const fila=(await listarEdicoesAcademicas(conta)).filter(p=>p.usuario_id===conta);
                if(!access.estaDesbloqueado(conta)){lock();return response({error:'Cofre bloqueado.'},401);}
                const registros=ac.diario(snap,fila,conta,turmas,alunos);
                const turmaFiltro=url.searchParams.get('turma_id');
                if(turmaFiltro&&!turmas.some(t=>eq(t.id,turmaFiltro)))return response({error:'Turma fora da cópia local.'},404);
                if(method==='GET'&&!diary[1])return response(registros.filter(r=>!turmaFiltro||eq(r.turma_id,turmaFiltro)));
                const target=diary[1]?decodeURIComponent(diary[1]):null;
                const atual=registros.find(d=>eq(d.id,target));
                const anterior=fila.find(p=>p.chave===conta+':diario:'+target);
                if(method==='POST'&&diary[2]==='restaurar'){
                    if(!anterior||anterior.tipo!=='diario_excluir')return response({error:'Exclusão não encontrada.'},404);
                    if(!await restaurarEdicaoAcademicaSeIgual(anterior,anterior.restaurar_pendencia||null))
                        return response({error:'Pendência alterada. Recarregue o diário.'},409);
                    return response({ok:true});
                }
                const criando=method==='POST'&&!target, editando=method==='PUT'&&target, excluindo=method==='DELETE'&&target;
                if(!criando&&!editando&&!excluindo)return response({error:'Operação indisponível.'},409);
                if(!criando&&(!atual||atual._excluido))return response({error:'Anotação não disponível.'},404);
                const body=JSON.parse(options.body||'{}');
                if(!criando&&(!Number.isInteger(atual.revision)||atual.revision<0||(!atual._criado&&atual.revision===0)||body.revision!==atual.revision))
                    return response({error:'Revisão inválida. Recarregue o diário.'},409);
                const id=criando?crypto.randomUUID():atual.id;
                let dados;
                if(excluindo)dados={titulo:atual.titulo};
                else{
                    if(typeof body.titulo!=='string'||!body.titulo.trim()||!ac.validDate(body.data_referencia)||
                        (body.conteudo!=null&&typeof body.conteudo!=='string'))return response({error:'Título, data ou conteúdo inválido.'},400);
                    if((body.turma_id&&!turmas.some(t=>eq(t.id,body.turma_id)))||(body.aluno_id&&!alunos.some(a=>eq(a.id,body.aluno_id))))
                        return response({error:'Turma ou aluno fora da cópia local.'},400);
                    dados={titulo:body.titulo.trim(),conteudo:body.conteudo||'',data_referencia:body.data_referencia,
                        turma_id:body.turma_id||null,aluno_id:body.aluno_id||null};
                }
                const local=criando||atual?._criado===true;
                await salvarEdicaoAcademica({chave:conta+':diario:'+id,usuario_id:conta,
                    tipo:excluindo?'diario_excluir':local?'diario_criar':'diario',id,
                    expected_revision:excluindo&&local?1:local?0:anterior?.expected_revision??atual.revision,
                    ...(excluindo?{origem_local:Boolean(local),restaurar_pendencia:anterior||null}:{}),
                    dados,edicao_id:crypto.randomUUID(),alterado_localmente_em:new Date().toISOString(),
                    estado:anterior?.estado==='conflito'?'conflito':'pendente'});
                return response({id,ok:true});
            }
            if(method==='GET'){
                if(url.pathname==='/api/turmas')return response(turmas);
                if(url.pathname==='/api/alunos')return response(alunos);
                if(url.pathname==='/api/disciplinas')return response([...new Map(turmas.filter(t=>t.disciplinas?.id&&t.disciplinas?.nome).map(t=>[String(t.disciplinas.id),t.disciplinas])).values()]);
                if(url.pathname==='/api/dashboard/stats'){
                    const ano=url.searchParams.get('ano_letivo'),situacao=url.searchParams.get('situacao');
                    const ids=new Set(turmas.filter(t=>(ano==='todos'||eq(t.ano_letivo,ano))&&(situacao==='todas'||Boolean(t.arquivada)===(situacao==='arquivadas'))).map(t=>String(t.id)));
                    const pupils=new Set((snap.vinculos||[]).filter(v=>ids.has(String(v.turma_id))).map(v=>String(v.aluno_id)));
                    const freq=new Map(), key=f=>[f.turma_id,f.aluno_id,f.data].join(':');
                    for(const f of snap.frequencias||[])if(ids.has(String(f.turma_id))&&typeof f.presente==='boolean')freq.set(key(f),f.presente);
                    for(const item of await getPendentes()){const f=item.dados;if(item.usuario_id===conta&&f&&ids.has(String(f.turma_id))&&typeof f.presente==='boolean')freq.set(key(f),f.presente);}
                    if(!access.estaDesbloqueado(conta)){lock();return response({error:'Cofre bloqueado.'},401);}
                    return response({total_turmas:ids.size,total_alunos:Array.isArray(snap.vinculos)?pupils.size:'—',media_presenca:freq.size?Math.round(1000*[...freq.values()].filter(Boolean).length/freq.size)/10:'—'});
                }
            }
            const match=url.pathname.match(/^\/api\/alunos\/([^/]+)$/);
            if(method==='PUT'&&match){
                const id=decodeURIComponent(match[1]), original=(snap.alunos||[]).find(a=>eq(a.id,id));
                const dados=JSON.parse(options.body||'{}'), anterior=draft('alunos',id);
                if(!original||!Number.isInteger(original.revision)||original.revision<1||dados.expected_revision!==original.revision)
                    return response({error:'Revisão inválida. Atualize a cópia.'},409);
                if(typeof dados.nome_completo!=='string'||!dados.nome_completo.trim())return response({error:'Informe o nome.'},400);
                const values=Object.fromEntries(fields.map(f=>[f,dados[f]??null]));
                await salvarEdicaoOffline({chave:conta+':alunos:'+original.id,usuario_id:conta,tipo:'alunos',id:original.id,
                    expected_revision:anterior?.expected_revision??original.revision,
                    base_dados:anterior?.base_dados||Object.fromEntries(fields.map(f=>[f,original[f]??null])),
                    dados:values,alterado_localmente_em:new Date().toISOString(),
                    estado:anterior?.estado==='conflito'?'conflito':'pendente'});
                return response({ok:true});
            }
            return response({error:'Esta operação ainda requer o modo online.'},409);
        }catch(error){return response({error:error.message||'Falha no banco local.'},500);}
    };
    document.addEventListener('click',event=>{
        const a=event.target.closest('a[href]');if(!a)return;
        const u=new URL(a.href,location.origin);if(u.origin!==location.origin||u.hash||u.pathname.startsWith(prefix))return;
        const pages={'/':'turmas','/alunos':'alunos','/disciplinas':'disciplinas','/diario':'diario'};
        if(/^\/aluno\/editar\/[^/]+$/.test(u.pathname)){event.preventDefault();location.href=prefix+'/web/alunos?id='+encodeURIComponent(decodeURIComponent(u.pathname.split('/').pop()));return;}
        if(Object.hasOwn(pages,u.pathname)){event.preventDefault();location.href=prefix+'/web/'+pages[u.pathname];return;}
        const detalhes=u.pathname.match(/^\/turma\/([^/]+)(?:\/(frequencia|estatisticas|avaliacoes))?$/);
        if(detalhes&&detalhes[1]!=='editar'){
            event.preventDefault();
            const id=encodeURIComponent(decodeURIComponent(detalhes[1]));
            const tela=detalhes[2]||'turma';
            location.href=tela==='avaliacoes'?prefix+'/offline?workspace=1&view=notas&turma='+id:prefix+'/web/'+tela+'?id='+id;
            return;
        }
        const turma=u.pathname.match(/^\/turma\/editar\/([^/]+)$/);
        if(turma||['/diario','/relatorios'].includes(u.pathname)){
            event.preventDefault();
            location.href=prefix+'/offline?workspace=1&view='+(turma?'alunos':u.pathname.slice(1))+(turma?'&turma='+encodeURIComponent(decodeURIComponent(turma[1])):'');
        } else if(!confirm('Esta seção requer conexão e abrirá o modo online. Continuar?')) event.preventDefault();
    });
    document.addEventListener('DOMContentLoaded',()=>{
        document.getElementById('local-lock')?.addEventListener('click',()=>access.bloquear());
        if(locked)document.body.replaceChildren();
    });
})();
