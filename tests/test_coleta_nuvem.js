const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const window = {};
let chamadas = 0;
const contexto = {window, AbortController, DOMException, setTimeout, clearTimeout,
    fetch: async (_url, options) => {
        chamadas++;
        return new Promise((resolve,reject) => {
            if (options.signal.aborted) return reject(new DOMException('Aborted','AbortError'));
            options.signal.addEventListener('abort',()=>reject(new DOMException('Aborted','AbortError')),{once:true});
        });
    }};
vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../static/js/coleta_nuvem.js'),'utf8'),contexto);
const coleta = window.ClasseColeta;
(async()=>{
    assert.equal(coleta.iniciar(),true);
    assert.equal(coleta.iniciar(),false);
    coleta.finalizar();
    assert.equal(coleta.iniciar(),true);
    coleta.finalizar();
    const dados=Array.from({length:1201},(_,i)=>({i}));
    const offsets=[];
    const progresso=[];
    const resultado=await coleta.frequencias('turma',2026,async url=>{
        const offset=Number(new URL(url,'https://example.test').searchParams.get('offset'));
        offsets.push(offset);
        const pagina=dados.slice(offset,offset+500);
        return {registros:pagina,proximo_offset:offset+500<dados.length?offset+500:null};
    },n=>progresso.push(n));
    assert.deepEqual(offsets,[0,500,1000]);
    assert.deepEqual(progresso,[500,1000,1201]);
    assert.equal(JSON.stringify(resultado),JSON.stringify(dados));
    await assert.rejects(coleta.frequencias('x',2026,async()=>({registros:[],proximo_offset:0})),/incompleta/);
    const abortar=new AbortController();
    const pendente=coleta.consultar('/api/teste',abortar.signal);
    abortar.abort();
    await assert.rejects(pendente,{name:'AbortError'});
    await assert.rejects(coleta.consultar('/api/teste',abortar.signal),{name:'AbortError'});
    assert.equal(chamadas,1);
    console.log('Coleta: exclusão mútua, paginação, progresso, rejeição de página inválida e cancelamento aprovados.');
})().catch(error=>{console.error(error);process.exitCode=1;});
