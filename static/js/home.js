// Gestão por ano letivo. A lista completa é mantida para permitir alternar filtros.
let turmasCache = [];
let anoAtual;
let origemDuplicacao = null;
let versaoStats = 0;
const el = id => document.getElementById(id);

document.addEventListener('DOMContentLoaded', () => {
    anoAtual = window.ClasseLocal ? new Date().getFullYear() : Number(el('filtros-ano').dataset.anoAtual);
    if(window.ClasseLocal) {
        el('form-turma').closest('.card-form').style.display='none';
        el('filtro-ano').value='todos';
        el('filtro-situacao').value='todas';
    }
    el('filtro-ano').addEventListener('change', () => {
        const ano = el('filtro-ano').value;
        if (ano !== 'todos') el('ano_letivo').value = ano;
        atualizarSelecao();
    });
    el('filtro-situacao').addEventListener('change', atualizarSelecao);
    el('busca-turma').addEventListener('input', renderizarTurmas);
    el('form-turma').addEventListener('submit', handleCriarTurma);
    el('form-duplicar').addEventListener('submit', duplicarTurma);
    el('cancelar-duplicar').addEventListener('click', fecharDuplicacao);
    carregarDisciplinas();
    carregarTurmas();
});

async function api(url, options) {
    const res = await fetch(url, options);
    const dados = await res.json();
    if (!res.ok) throw new Error(dados.error || 'Não foi possível concluir a operação.');
    return dados;
}
function jsonOp(method, dados) {
    return {method, headers: {'Content-Type': 'application/json'}, body: JSON.stringify(dados)};
}
function filtros() {
    return {ano_letivo: el('filtro-ano').value, situacao: el('filtro-situacao').value};
}
function atualizarSelecao() { renderizarTurmas(); carregarStats(); }
async function carregarStats() {
    const versao = ++versaoStats;
    for (const id of ['total-alunos','total-turmas','media-freq']) el(id).textContent = '…';
    try {
        const stats = await api('/api/dashboard/stats?' + new URLSearchParams(filtros()));
        if (versao !== versaoStats) return;
        el('total-alunos').textContent = stats.total_alunos;
        el('total-turmas').textContent = stats.total_turmas;
        el('media-freq').textContent = stats.media_presenca==='—' ? '—' : `${stats.media_presenca}%`;
    } catch (err) {
        if (versao !== versaoStats) return;
        for (const id of ['total-alunos','total-turmas','media-freq']) el(id).textContent = '—';
        console.error(err);
    }
}
async function carregarDisciplinas() {
    const select = el('disciplina_id');
    try {
        const disciplinas = await api('/api/disciplinas');
        select.replaceChildren(new Option('Sem disciplina específica', ''));
        disciplinas.forEach(d => select.add(new Option(d.nome, d.id)));
    } catch (err) { select.replaceChildren(new Option('Erro ao carregar disciplinas', '')); console.error(err); }
}
function atualizarAnos(preferido) {
    const select = el('filtro-ano');
    const anos = [...new Set([anoAtual, anoAtual+1, ...turmasCache.map(t => Number(t.ano_letivo))])]
        .filter(Number.isInteger).sort((a,b) => b-a);
    select.replaceChildren(...anos.map(a => new Option(String(a), String(a))), new Option('Todos os anos', 'todos'));
    select.value = (preferido === 'todos' || anos.includes(Number(preferido))) ? String(preferido) : String(anoAtual);
}
async function carregarTurmas(preferido = el('filtro-ano').value) {
    try {
        turmasCache = await api('/api/turmas');
        atualizarAnos(preferido);
        atualizarSelecao();
    } catch (err) { el('lista-turmas').textContent = err.message; console.error(err); }
}
function link(text, href, classe) {
    const a = document.createElement('a'); a.href = href; a.className = classe; a.textContent = text; return a;
}
function botao(text, classe, acao) {
    const b = document.createElement('button'); b.type = 'button'; b.className = classe; b.textContent = text;
    b.addEventListener('click', acao); return b;
}
function renderizarTurmas() {
    const {ano_letivo, situacao} = filtros();
    const busca = el('busca-turma').value.trim().toLocaleLowerCase('pt-BR');
    const turmas = turmasCache.filter(t => (ano_letivo === 'todos' || String(t.ano_letivo) === ano_letivo)
        && (situacao === 'todas' || Boolean(t.arquivada) === (situacao === 'arquivadas'))
        && `${t.nome} ${t.descricao || ''} ${t.disciplinas?.nome || ''}`.toLocaleLowerCase('pt-BR').includes(busca));
    const lista = el('lista-turmas'); lista.replaceChildren();
    el('resumo-turmas').textContent = `${turmas.length} turma(s) na seleção.`;
    if (!turmas.length) { lista.textContent = 'Nenhuma turma nesta seleção. Altere os filtros para consultar outros anos.'; return; }
    for (const t of turmas) {
        const card = document.createElement('div'); card.className = 'turma';
        const info = document.createElement('div');
        const h = document.createElement('h3'); h.textContent = `${t.nome} — ${t.ano_letivo}`;
        const p = document.createElement('p'); p.textContent = t.descricao || 'Sem descrição';
        const tag = document.createElement('div'); tag.className = 'tag-disciplina';
        const cor = document.createElement('span'); cor.className = 'bolinha-disciplina'; cor.style.backgroundColor = t.disciplinas?.cor || '#999';
        tag.append(cor, document.createTextNode(`${t.disciplinas?.nome || 'Sem disciplina'} • ${t.arquivada ? 'Arquivada' : 'Ativa'}`));
        info.append(h,p,tag);
        const acoes = document.createElement('div'); acoes.className = 'botoes-acao';
        const id = encodeURIComponent(t.id);
        if(window.ClasseLocal) acoes.append(link('Gerenciar', `/turma/${id}`, 'botao-gerenciar'));
        else acoes.append(link('Gerenciar', `/turma/${id}`, 'botao-gerenciar'), link('Editar', `/turma/editar/${id}`, 'botao-edit'),
            botao(t.arquivada ? 'Reativar' : 'Arquivar', 'botao-edit', () => alterarArquivo(t)),
            botao('Duplicar', 'botao-edit', () => abrirDuplicacao(t)),
            botao('Excluir', 'botao-delete', () => excluirTurma(t)));
        card.append(info,acoes); lista.append(card);
    }
}
async function handleCriarTurma(event) {
    event.preventDefault();
    const nome = el('nome').value.trim(), ano = Number(el('ano_letivo').value);
    if (!nome || !Number.isInteger(ano) || ano < 1900 || ano > 9998) return;
    const botao = event.submitter; if (botao) botao.disabled = true;
    try {
        await api('/api/turmas', jsonOp('POST', {nome, ano_letivo: ano, descricao: el('descricao').value.trim() || null, disciplina_id: el('disciplina_id').value || null}));
        el('form-turma').reset(); el('ano_letivo').value = ano;
        el('filtro-situacao').value = 'ativas'; el('busca-turma').value = '';
        await carregarTurmas(String(ano));
    } catch (err) { alert(err.message); } finally { if (botao) botao.disabled = false; }
}
async function alterarArquivo(t) {
    if (!confirm(t.arquivada ? `Reativar ${t.nome} (${t.ano_letivo})?` : `Arquivar ${t.nome} (${t.ano_letivo})? Os dados serão preservados.`)) return;
    try {
        await api(`/api/turmas/${encodeURIComponent(t.id)}/arquivamento`, jsonOp('PATCH', {arquivada: !t.arquivada, expected_revision: t.revision}));
    } catch (err) { alert(err.message); } finally { await carregarTurmas(); }
}
function abrirDuplicacao(t) {
    origemDuplicacao = t;
    el('origem-duplicacao').textContent = `${t.nome} — ${t.ano_letivo}`;
    el('duplicar-nome').value = t.nome;
    el('duplicar-ano').value = Math.min(9998, Math.max(anoAtual, Number(t.ano_letivo)+1));
    el('duplicar-alunos').checked = false;
    el('painel-duplicar').hidden = false; el('duplicar-nome').focus();
}
function fecharDuplicacao() { origemDuplicacao = null; el('painel-duplicar').hidden = true; }
async function duplicarTurma(event) {
    event.preventDefault(); if (!origemDuplicacao) return;
    const ano = Number(el('duplicar-ano').value), nome = el('duplicar-nome').value.trim();
    if (!nome || !Number.isInteger(ano) || ano < 1900 || ano > 9998) return;
    const botao = event.submitter; if (botao) botao.disabled = true;
    try {
        await api(`/api/turmas/${encodeURIComponent(origemDuplicacao.id)}/duplicar`, jsonOp('POST', {nome, ano_letivo: ano, copiar_alunos: el('duplicar-alunos').checked}));
        fecharDuplicacao(); el('filtro-situacao').value = 'ativas'; el('busca-turma').value = '';
        await carregarTurmas(String(ano));
    } catch (err) { alert(err.message); } finally { if (botao) botao.disabled = false; }
}
async function excluirTurma(t) {
    if (!confirm(`Excluir definitivamente ${t.nome} (${t.ano_letivo})? Isso pode apagar todos os registros vinculados. Para preservar, use Arquivar.`)) return;
    try { await api(`/api/turmas/${encodeURIComponent(t.id)}`, {method:'DELETE'}); await carregarTurmas(); }
    catch (err) { alert(err.message); }
}
