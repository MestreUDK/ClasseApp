'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const origin = 'https://classe.test';
const source = fs.readFileSync('sw.js','utf8');
assert.equal(source,fs.readFileSync('static/sw.js','utf8'));
const normalizar = input => new URL(typeof input === 'string' ? input : input.url, origin).href;
class RequestFake {
    constructor(url, options = {}) { this.url=normalizar(String(url)); this.method='GET'; Object.assign(this, options); }
}
class ResponseFake {
    constructor(body, {status=200,headers={},type='basic',redirected=false}={}) {
        this.body=body; this.status=status; this.ok=status >= 200 && status < 300;
        this.type=type; this.redirected=redirected; this.headers=new Headers(headers);
    }
    clone(){ return new ResponseFake(this.body,{status:this.status,headers:this.headers,type:this.type,redirected:this.redirected}); }
}
function montar(){
    const events={}, stores=new Map(), pedidos=[];
    let buscar = async req => new ResponseFake(normalizar(req));
    let pulou=false, reivindicou=false;
    const caches={
        async open(name){ if(!stores.has(name)) stores.set(name,new Map()); const store=stores.get(name);
            return {match:async req=>store.get(normalizar(req)),put:async(req,res)=>store.set(normalizar(req),res)}; },
        keys:async()=>[...stores.keys()],delete:async name=>stores.delete(name)
    };
    const ctx={URL,Request:RequestFake,Response:ResponseFake,caches,fetch:async req=>{pedidos.push(req);return buscar(req);},
        self:{location:{origin},addEventListener:(tipo,fn)=>events[tipo]=fn,skipWaiting:async()=>{pulou=true;},clients:{claim:async()=>{reivindicou=true;}}}};
    vm.runInNewContext(source,ctx);
    const version=vm.runInNewContext("APP_VERSION",ctx), cache=vm.runInNewContext("CACHE_NAME",ctx);
    const core=Array.from(vm.runInNewContext("CORE_FILES",ctx));
    function dispatch(tipo,obj={}) {let result;events[tipo]({...obj,waitUntil:p=>{result=p;},respondWith:p=>{result=p;}});return result;}
    const get=(path,mode='navigate',method='GET')=>dispatch('fetch',{request:new RequestFake(origin+path,{mode,method})});
    return {dispatch,get,version,cache,core,stores,caches,pedidos,
        rede:fn=>{buscar=fn;},pulou:()=>pulou,claim:()=>reivindicou};
}
(async()=>{
    const a=montar();
    await a.dispatch('install');
    assert.equal(a.stores.get(a.cache).size,a.core.length);
    assert.equal(a.version,'2.3.3');
    assert.ok(a.pulou());
    assert.ok(a.pedidos.every(r=>r.credentials==='omit'&&r.redirect==='error'&&r.cache==='reload'));
    const n=a.pedidos.length;
    assert.equal((await a.get('/offline')).status,200);
    assert.equal((await a.get('/static/js/db.js','cors')).status,200);
    assert.equal(a.pedidos.length,n);
    // Nunca interceptar APIs, /health, POST, outros domínios ou estáticos não essenciais.
    for(const path of ['/api','/api/turmas','/health','/static/js/home.js','/static/js/db.js?v=2.3.3'])
        assert.equal(a.get(path),undefined,path);
    assert.equal(a.get('/offline','navigate','POST'),undefined);
    assert.equal(a.get('/__classeapp_apk__/offline'),undefined);
    assert.equal(a.get('/__classeapp_apk__/static/js/db.js','cors'),undefined);
    assert.equal(a.dispatch('fetch',{request:new RequestFake('https://outro.test/offline',{mode:'navigate'})}),undefined);
    a.rede(async()=>{throw new Error('sem rede');});
    assert.equal((await a.get('/turma/123')).body,origin+'/offline');
    const dados=[];
    await a.dispatch('message',{data:{type:'CLASSEAPP_OFFLINE_STATUS'},ports:[{postMessage:x=>dados.push(x)}]});
    assert.equal(dados[0].disponiveis,a.core.length);
    assert.equal(dados[0].total,a.core.length);
    assert.equal(dados[0].version,a.version);
    a.stores.get(a.cache).delete(origin+'/static/js/db.js');
    const ausente=await a.get('/static/js/db.js','cors');
    assert.equal(ausente.status,503);
    assert.notEqual(ausente.body,origin+'/offline');
    await a.caches.open('classeapp-static-v2-2-33'); await a.caches.open('outro-app'); await a.caches.open('controle-alunos-v2');
    await a.dispatch('activate');
    assert.deepEqual([...a.stores.keys()].sort(),[a.cache,'outro-app'].sort());
    assert.ok(a.claim());
    const b=montar();
    for (const options of [{headers:{'Cache-Control':'private, no-store'}},{redirected:true},{status:500}]) {
        b.rede(async()=>new ResponseFake('nao armazenar',options));
        await assert.rejects(b.dispatch('install'));
        assert.equal(b.pulou(),false);
        assert.equal(b.stores.get(b.cache).size,0);
    }
    const c=montar();
    c.rede(async()=>{throw new Error('sem rede');});
    assert.equal((await c.get('/turma/123')).status,503);
    console.log('OK: instalação completa, credenciais omitidas, atualização, cache isolado, falhas de rede, API e diagnóstico.');
})().catch(error=>{console.error(error);process.exitCode=1;});
