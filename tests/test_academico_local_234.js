const assert=require('node:assert/strict');
const vm=require('node:vm');
const {readFileSync}=require('node:fs');
const {webcrypto}=require('node:crypto');
const ac=require('../static/js/local_academico_api');
const engine=require('../static/js/offline_relatorios');
(async()=>{
    const conta='conta-teste-123';
    const snap={ano_letivo:2026,turmas:[{id:'t1',nome:'6º',ano_letivo:2026},{id:'t2',nome:'7º',ano_letivo:2026}],
        alunos:[{id:'a1',nome_completo:'Ana'},{id:'a2',nome_completo:'Bia'},{id:'a3',nome_completo:'Caio'}],
        vinculos:[{turma_id:'t1',aluno_id:'a1'},{turma_id:'t1',aluno_id:'a2'},{turma_id:'t2',aluno_id:'a3'}],
        frequencias:[{turma_id:'t1',aluno_id:'a1',data:'2026-06-01',presente:true,revision:2},
            {turma_id:'t1',aluno_id:'a1',data:'2026-07-01',presente:true,revision:1},
            {turma_id:'t2',aluno_id:'a3',data:'2026-06-01',presente:true,revision:1}],
        avaliacoes:[{id:'v1',turma_id:'t1',nome:'Tarefa 1',periodo_tipo:'avaliacao',periodo_numero:1,nota_maxima:5},
            {id:'v2',turma_id:'t1',nome:'Tarefa 2',periodo_tipo:'avaliacao',periodo_numero:1,nota_maxima:5},
            {id:'b1',turma_id:'t1',nome:'Bimestre 1',periodo_tipo:'bimestre',periodo_numero:1,nota_maxima:10,peso:2},
            {id:'b2',turma_id:'t1',nome:'Bimestre 2',periodo_tipo:'bimestre',periodo_numero:1,nota_maxima:10,peso:1}],
        notas:[{avaliacao_id:'v1',aluno_id:'a1',valor:5},{avaliacao_id:'b1',aluno_id:'a1',valor:8},{avaliacao_id:'b2',aluno_id:'a1',valor:2}],
        diario:[{id:'d1',titulo:'Anotação',conteudo:'Texto',data_referencia:'2026-06-01',turma_id:'t1',revision:3,created_at:'2026-06-01T12:00:00Z'}]};
    let fila=[{usuario_id:'outra',dados:{turma_id:'t1',aluno_id:'a2',data:'2026-06-01',presente:false,revision:0}}],academicas=[], unlocked=true;
    const context={URL,URLSearchParams,Response,console,crypto:webcrypto,location:{pathname:'/__classeapp_apk__/web/frequencia',search:'?id=t1',origin:'https://classeapp.discloud.app',replace(){}},
        sessionStorage:{getItem:()=>conta},document:{documentElement:{dataset:{}},body:{replaceChildren(){}},addEventListener(){}},addEventListener(){},
        ClasseOfflineAccess:{restaurarAcessoLocal:async()=>true,estaDesbloqueado:id=>unlocked&&id===conta},
        ClasseLocalAcademico:ac,ClasseRelatoriosOffline:engine,obterSnapshot:async()=>snap,listarEdicoesOffline:async()=>[],
        listarEdicoesAcademicas:async id=>{assert.equal(id,conta);return academicas;},
        getPendentes:async()=>fila,
        salvarFrequenciaUnica:async op=>{fila.push({...op,id:fila.length+1});},
        salvarEdicaoAcademica:async op=>{academicas=academicas.filter(p=>p.chave!==op.chave);academicas.push(op);},
        restaurarEdicaoAcademicaSeIgual:async (op,anterior)=>{academicas=academicas.filter(p=>p.chave!==op.chave);if(anterior)academicas.push(anterior);return true;}};
    context.window=context;
    vm.runInNewContext(readFileSync('static/js/local_adapter.js','utf8'),context);
    const call=async (url,method='GET',body)=>{const r=await context.fetch(url,{method,body:JSON.stringify(body)});return [r.status,await r.json()];};
    assert.equal((await call('/api/turmas/t1'))[1].id,'t1');
    assert.equal((await call('/api/turmas/outro'))[0],404);
    assert.deepEqual((await call('/api/turmas/t1/alunos_vinculados'))[1].map(v=>v.alunos.id),['a1','a2']);
    const path='/api/frequencia?turma_id=t1&data=2026-06-01';
    assert.equal((await call(path))[1].length,1); // no default absences or other's pending
    const p={turma_id:'t1',aluno_id:'a1',data:'2026-06-01',presente:false,revision:2};
    assert.equal((await call('/api/frequencia','POST',{...p,aluno_id:'a3'}))[0],400);
    assert.equal((await call('/api/frequencia','POST',{...p,data:'2027-06-01'}))[0],400);
    assert.equal((await call('/api/frequencia','POST',{...p,revision:0}))[0],409);
    assert.equal((await call('/api/frequencia','POST',p))[0],200);
    const f=(await call(path))[1][0];assert.equal(f.presente,false);assert.equal(f._pendente,true);assert.equal(f.revision,2);
    assert.deepEqual((await call('/api/turma/t1/datas_chamada'))[1].map(x=>x.data_chamada),['2026-07-01','2026-06-01']);
    assert.equal((await call('/api/frequencia/dia','DELETE',p))[0],409);
    const [status,stats]=await call('/api/turma/t1/stats?inicio=2026-06-01&fim=2026-06-30');
    assert.equal(status,200);assert.equal(stats.frequencia[0].total_faltas,1);assert.equal(stats.frequencia[1].total_registros,0);
    const av=stats.notas.periodos.find(g=>g.periodo_tipo==='avaliacao');assert.equal(av.alunos[0].media_periodo,5);assert.equal(av.alunos[0].total_lancadas,1);assert.equal(av.alunos[0].total_avaliacoes,2);
    assert.equal(stats.notas.periodos.find(g=>g.periodo_tipo==='bimestre').alunos[0].media_periodo,6);
    assert.equal((await call('/api/turma/t1/stats?inicio=2025-01-01'))[0],500);
    const diary={titulo:'Novo',conteudo:'Conteúdo',data_referencia:'2026-06-02',turma_id:'t1',aluno_id:'a1'};
    assert.equal((await call('/api/diario','POST',{...diary,turma_id:'fora'}))[0],400);
    const [created,record]=await call('/api/diario','POST',diary);assert.equal(created,200);
    const url='/api/diario/'+record.id;
    assert.equal((await call(url,'PUT',{...diary,titulo:'Editado',revision:0}))[0],200);
    assert.equal(academicas[0].tipo,'diario_criar');assert.equal(academicas[0].expected_revision,0);
    assert.equal((await call(url,'DELETE',{revision:0}))[0],200);
    assert.equal(academicas[0].tipo,'diario_excluir');assert.equal(academicas[0].origem_local,true);
    assert.equal((await call(url+'/restaurar','POST'))[0],200);assert.equal(academicas[0].tipo,'diario_criar');
    assert.equal((await call('/api/diario/d1','PUT',{...diary,revision:3}))[0],200);
    assert.equal((await call('/api/diario/d1','DELETE',{revision:3}))[0],200);
    assert.equal((await call('/api/diario?turma_id=t1'))[1].find(d=>d.id==='d1')._excluido,true);
    assert.equal((await call('/api/diario/d1/restaurar','POST'))[0],200);
    assert.equal((await call('/api/diario?turma_id=t2'))[1].length,0);
    unlocked=false;assert.equal((await call('/api/diario'))[0],401);
    console.log('OK: escopo, chamada, revisão, estatísticas parciais, média ponderada e diário com desfazer.');
})().catch(e=>{console.error(e);process.exitCode=1;});
