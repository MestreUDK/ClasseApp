'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');

function abrir(nome, extras = {}) {
    const c = vm.createContext({
        window: {addEventListener() {}, location: {pathname:'/turma/1'}},
        document: {addEventListener() {}, createElement: () => ({innerHTML:'', textContent:''})},
        ...extras
    });
    vm.runInContext(fs.readFileSync(path.join(__dirname, '../static/js', nome), 'utf8'), c);
    return c;
}
const alunos = [
    {media_periodo:5,media:5,total_lancadas:1,total_avaliacoes:2,nome_completo:'Incompleta'},
    {media_periodo:0,media:0,total_lancadas:1,total_avaliacoes:2,nome_completo:'Zero parcial'},
    {media_periodo:5,media:5,total_lancadas:2,total_avaliacoes:2,nome_completo:'Completa'},
    {media_periodo:null,media:null,total_lancadas:0,total_avaliacoes:2,nome_completo:'Sem notas'}
];
function validar(html, parcial) {
    assert.equal(html.includes('Parcial · 1/2'), parcial);
    assert.equal(html.includes('nota-status-parcial'), parcial);
}
const estat = abrir('estatisticas.js');
for (const [i, aluno] of alunos.entries()) {
    estat.aluno = aluno;
    validar(vm.runInContext('criarLinhaNota(aluno)', estat), i < 2);
}
const compartilhado = abrir('visualizar_compartilhado.js');
for (const [i, aluno] of alunos.entries()) {
    compartilhado.periodos = [{nome_periodo:'4ª Avaliação',avaliacoes:[],alunos:[aluno]}];
    vm.runInContext('els = {secaoNotas:{style:{}},listaNotas:{innerHTML:"",appendChild(el){this.innerHTML += el.innerHTML || ""}}}; renderizarNotas(periodos)', compartilhado);
    validar(vm.runInContext('els.listaNotas.innerHTML', compartilhado), i < 2);
}
(async () => {
    for (const [i, aluno] of alunos.entries()) {
        const p = {efetiva:aluno.media, lancadas:aluno.total_lancadas,total_atividades:2,completo:i===2};
        const completo = {efetiva:10,lancadas:2,total_atividades:2,completo:true};
        const r = {periodos:{1:completo,2:completo,3:completo,4:p},
            recuperacoes:{1:{nota:null},2:{nota:null}},
            media_anual:8,media_parcial:8,completo:i===2};
        const av = abrir('avaliacoes.js',{fetch:async()=>({ok:true,json:async()=>({alunos:[{nome:'Aluno',rendimento:r}]})})});
        await vm.runInContext('els={quadro:{innerHTML:""}}; carregarRendimento()',av);
        const html=vm.runInContext('els.quadro.innerHTML',av);
        assert.equal(html.includes('Parcial · 1/2'), i<2);
        assert.ok(html.includes('Aluno'));
    }
    console.log('OK: avisos de nota parcial nas telas de rendimento, estatísticas e compartilhamento.');
})().catch(err=>{console.error(err); process.exitCode=1;});
