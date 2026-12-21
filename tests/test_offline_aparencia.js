'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const events = {}, mediaEvents = {}, reads = [];
const root = {dataset:{}};
const media = {matches:false,addEventListener:(name,fn)=>mediaEvents[name]=fn};
const prefs = {
  'classeapp:appearance:v1:conta-a': JSON.stringify({mode:'dark',layout:'studio',accent:'purple'}),
  'classeapp:appearance:v1:conta-b': JSON.stringify({mode:'light',layout:'classic',accent:'green'}),
  'classeapp:appearance:v1:conta-c': JSON.stringify({mode:'invalid', layout:'invalid',accent:'invalid'})
};
const ctx = {document:{documentElement:root, addEventListener:(name,fn)=>events[name]=fn},
    window:{matchMedia:()=>media}, localStorage:{getItem:key=>{reads.push(key);return prefs[key]||null;}}};
vm.runInNewContext(fs.readFileSync('static/js/offline_aparencia.js','utf8'),ctx);
assert.equal(root.dataset.theme,'light');
assert.equal(reads.length,0);
events['classeapp:offline:desbloqueado']({detail:{usuarioId:'conta-a'}});
assert.deepEqual(root.dataset,{theme:'dark',layout:'studio',accent:'purple'});
events['classeapp:offline:bloqueado']();
assert.deepEqual(root.dataset,{theme:'light',layout:'classic',accent:'blue'});
events['classeapp:offline:desbloqueado']({detail:{usuarioId:'conta-b'}});
assert.deepEqual(root.dataset,{theme:'light',layout:'classic',accent:'green'});
events['classeapp:offline:desbloqueado']({detail:{usuarioId:'conta-c'}});
media.matches=true; mediaEvents.change();
assert.deepEqual(root.dataset,{theme:'dark',layout:'classic',accent:'blue'});
console.log('OK: aparência por conta desbloqueada, isolamento, preferências inválidas e tema do sistema.');
