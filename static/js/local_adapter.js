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
        const pages={'/':'turmas','/alunos':'alunos','/disciplinas':'disciplinas'};
        if(Object.hasOwn(pages,u.pathname)){event.preventDefault();location.href=prefix+'/web/'+pages[u.pathname];return;}
        const turma=u.pathname.match(/^\/turma\/(?:editar\/)?([^/]+)$/);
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
