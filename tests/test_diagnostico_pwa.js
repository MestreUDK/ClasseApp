'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const source = fs.readFileSync('static/js/diagnostico_pwa.js','utf8');
async function conferir({version='2.2.34',disponiveis=12,total=12,controller=true,network=true,secure=true}={}){
    let clicar;
    const ids=['diagnostico-pwa','pwa-verificar','pwa-servidor','pwa-recursos','pwa-capacidades','pwa-diagnostico-status'];
    const els=Object.fromEntries(ids.map(id=>[id,{textContent:'',disabled:false}]));
    els['diagnostico-pwa'].dataset={version:'2.2.34'};
    els['pwa-verificar'].addEventListener=(type,fn)=>{assert.equal(type,'click');clicar=fn;};
    class Channel {
        constructor(){
            this.port1={close(){}};
            this.port2={send:data=>this.port1.onmessage({data})};
        }
    }
    const navigator={serviceWorker:{controller:controller ? {postMessage(msg,[port]){
        assert.equal(msg.type,'CLASSEAPP_OFFLINE_STATUS');
        port.send({version,disponiveis,total});
    }} : null}};
    const window={isSecureContext:secure,indexedDB:{},crypto:{subtle:{}},caches:{}};
    const ctx={document:{getElementById:id=>els[id]},navigator,window,MessageChannel:Channel,
        AbortController,setTimeout,clearTimeout,
        fetch: async (url,opts)=>{
            assert.equal(url,'/health');assert.equal(opts.cache,'no-store');
            if(!network) throw new Error('sem rede');
            return {ok:true,json:async()=>({status:'online',version})};
        }};
    vm.runInNewContext(source,ctx);
    await clicar();
    assert.equal(els['pwa-verificar'].disabled,false);
    return els;
}
(async()=>{
    assert.match((await conferir())['pwa-recursos'].textContent,/Recursos prontos · 12\/12/);
    assert.match((await conferir({version:'2.2.33'}))['pwa-recursos'].textContent,/Atualização pendente/);
    assert.match((await conferir({disponiveis:11}))['pwa-recursos'].textContent,/Incompleto · 11\/12/);
    assert.match((await conferir({controller:false}))['pwa-recursos'].textContent,/Ainda não confirmado/);
    const offline=await conferir({network:false});
    assert.match(offline['pwa-servidor'].textContent,/Indisponível/);
    assert.match(offline['pwa-recursos'].textContent,/Recursos prontos/);
    assert.match((await conferir({secure:false}))['pwa-recursos'].textContent,/insuficientes/);
    console.log('OK: diagnóstico local, versão, falta de recurso, controlador ausente e ausência de conexão.');
})().catch(err=>{console.error(err);process.exitCode=1;});
