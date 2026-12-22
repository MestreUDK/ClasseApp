'use strict';
const assert=require('node:assert/strict');
const c=require('../static/js/offline_contexto.js');
const dados={turmas:[
    {id:'t1',nome:'6º',disciplinas:{id:'mat',nome:'Matemática'}},
    {id:'t2',nome:'7º',disciplinas:{id:'mat',nome:'Matemática'}},
    {id:'t3',nome:'8º',disciplinas:{id:'geo',nome:'Geografia'}},
    {id:'t4',nome:'9º',disciplina_id:'sem-dados'}
],alunos:[{id:1,nome_completo:'João'},{id:2,nome_completo:'Maria'},{id:3,nome_completo:'José'}],
vinculos:[{turma_id:'t1',aluno_id:'1'},{turma_id:'t2',aluno_id:2},{turma_id:'t2',aluno_id:1}]};
assert.deepEqual(c.disciplinas(dados).map(d=>[d.nome,d.turmas.length]),[['Geografia',1],['Matemática',2]]);
assert.deepEqual(c.alunosDaTurma(dados,'t1').map(a=>a.id),[1]);
assert.deepEqual(c.alunosDaTurma(dados,'t2').map(a=>a.id),[1,2]);
assert.equal(c.alunosDaTurma(dados,null).length,3);
assert.deepEqual(c.alunosDaTurma({alunos:dados.alunos},'t1'),[]);
assert.equal(c.turmaSelecionada(null,'t2'),true);
assert.equal(c.turmaSelecionada('t1','t2'),false);
assert.equal(c.turmaSelecionada(1,'1'),true);
assert.ok(c.buscar('joao','João','123'));
assert.ok(c.buscar('MATEMATICA','6º','Matemática'));
assert.ok(c.buscar('123','Maria','123'));
assert.equal(c.buscar('xyz',null,undefined),false);
console.log('OK: disciplinas da cópia, escopo por turma, busca sem acentos e dados legados.');
