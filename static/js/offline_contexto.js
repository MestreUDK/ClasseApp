/* Consultas locais de navegação; não alteram a cópia ou suas pendências. */
(() => {
    'use strict';
    const id = v => String(v ?? '');
    const normalizar = v => String(v ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase('pt-BR');
    const buscar = (termo,...campos) => campos.some(c=>normalizar(c).includes(normalizar(termo).trim()));
    const turmaSelecionada = (turmaId, registroId) => turmaId == null || id(turmaId) === id(registroId);
    function alunosDaTurma(snapshot,turmaId) {
        if (turmaId == null) return snapshot.alunos || [];
        const ids = new Set((snapshot.vinculos || []).filter(v=>id(v.turma_id)===id(turmaId)).map(v=>id(v.aluno_id)));
        return (snapshot.alunos||[]).filter(a=>ids.has(id(a.id)));
    }
    function disciplinas(snapshot) {
        const mapa = new Map();
        for (const turma of snapshot.turmas || []) {
            const d = turma.disciplinas;
            // Não inventar disciplina quando uma cópia antiga não trouxe seu nome.
            if (!d || !d.id || !d.nome) continue;
            const chave = id(d.id);
            if (!mapa.has(chave)) mapa.set(chave,{id:chave,nome:String(d.nome),turmas:[]});
            mapa.get(chave).turmas.push(turma);
        }
        return [...mapa.values()].sort((a,b)=>a.nome.localeCompare(b.nome,'pt-BR'));
    }
    const api={id,normalizar,buscar,turmaSelecionada,alunosDaTurma,disciplinas};
    if(typeof window !== 'undefined') window.ClasseOfflineContexto=api;
    if(typeof module !== 'undefined' && module.exports) module.exports=api;
})();
