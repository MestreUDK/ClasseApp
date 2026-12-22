const {readFileSync}=require('node:fs');
const vm=require('node:vm');
const assert=require('node:assert/strict');
(async()=>{
    let unlocked=true, edits=[], redirected='', writes=0;
    const conta='conta-teste-123';
    const snapshot={turmas:[{id:1,nome:'6º',ano_letivo:2026,disciplinas:{id:9,nome:'Matemática'},revision:1}],
        alunos:[{id:2,nome_completo:'Aluno A',revision:4}],vinculos:[{turma_id:1,aluno_id:2}],
        frequencias:[{turma_id:1,aluno_id:2,data:'2026-12-01',presente:true}]};
    const context={URL,URLSearchParams,Response,console,location:{pathname:'/__classeapp_apk__/web/turmas',origin:'https://classeapp.discloud.app',replace:p=>redirected=p},
        sessionStorage:{getItem:()=>conta},document:{documentElement:{dataset:{}},body:{replaceChildren(){}},addEventListener(){}},
        addEventListener(){},ClasseOfflineAccess:{restaurarAcessoLocal:async id=>id===conta,estaDesbloqueado:id=>unlocked&&id===conta},
        obterSnapshot:async id=>{assert.equal(id,conta);return snapshot;},
        listarEdicoesOffline:async id=>{assert.equal(id,conta);return edits;},
        getPendentes:async()=>[],
        salvarEdicaoOffline:async item=>{writes++;edits=[item];}};
    context.window=context;
    vm.runInNewContext(readFileSync('static/js/local_adapter.js','utf8'),context);
    let r=await context.fetch('/api/turmas');assert.equal((await r.json())[0].nome,'6º');
    r=await context.fetch('/api/disciplinas');assert.equal((await r.json())[0].nome,'Matemática');
    r=await context.fetch('/api/dashboard/stats?ano_letivo=2026&situacao=ativas');
    assert.deepEqual(await r.json(),{total_turmas:1,total_alunos:1,media_presenca:100});
    r=await context.fetch('/api/alunos/2',{method:'PUT',body:JSON.stringify({nome_completo:'Novo nome',expected_revision:4})});
    assert.equal(r.status,200);assert.equal(writes,1);assert.equal(edits[0].base_dados.nome_completo,'Aluno A');
    r=await context.fetch('/api/alunos');assert.equal((await r.json())[0].nome_completo,'Novo nome');
    r=await context.fetch('/api/alunos/2',{method:'PUT',body:JSON.stringify({nome_completo:'X',expected_revision:5})});assert.equal(r.status,409);
    r=await context.fetch('/api/alunos/2',{method:'DELETE'});assert.equal(r.status,409);assert.equal(writes,1);
    r=await context.fetch('https://example.invalid/api/alunos');assert.equal(r.status,403);
    unlocked=false;r=await context.fetch('/api/alunos');assert.equal(r.status,401);assert.match(redirected,/offline/);
    console.log('OK: páginas locais, revisão, operações pendentes, isolamento e bloqueio.');
})().catch(e=>{console.error(e);process.exitCode=1;});
