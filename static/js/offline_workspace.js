/* Navegação offline somente para a conta previamente identificada nesta aba.
 * O marcador da sessão não é autenticação: nunca acessar APIs nem armazenar tokens.
 * Os dados são lidos exclusivamente do IndexedDB do navegador.
 */
(() => {
    'use strict';

    const get = id => document.getElementById(id);
    const errorBox = get('offline-erro');
    const root = get('offline-app');
    const list = get('offline-items');
    const search = get('offline-filter');
    const title = get('offline-title');
    const info = get('offline-info');
    const academic = get('offline-academico');
    const attendance = get('offline-frequencia');
    const reports = get('offline-relatorios');
    const forms = {
        turmas: [['nome', 'Nome'], ['descricao', 'Descrição']],
        alunos: [['nome_completo', 'Nome completo'], ['matricula', 'Matrícula'],
            ['telefone', 'Telefone'], ['email', 'E-mail'],
            ['data_nascimento', 'Nascimento (AAAA-MM-DD)'],
            ['aniversario_dia_mes', 'Aniversário sem ano (MM-DD)'], ['detalhes', 'Detalhes']]
    };
    let account = null;
    let snapshot = null;
    let drafts = [];
    let academicDrafts = [];
    let frequenciaDrafts = [];
    let view = 'turmas';
    let classFilter = null;
    let disciplineFilter = null;
    const contexto = window.ClasseOfflineContexto;
    const contextPanel = get('offline-turma-contexto');
    const clearDiscipline = get('offline-clear-disciplina');
    const titles = {turmas:'Turmas',alunos:'Alunos',disciplinas:'Disciplinas',frequencia:'Frequência',
        notas:'Avaliações e notas',diario:'Diário de Bordo',relatorios:'Relatórios e rendimento escolar',pendencias:'Alterações pendentes'};
    function updatePendingCount() {
        const total = drafts.length+academicDrafts.length+frequenciaDrafts.length;
        get('stat-edicoes').textContent=String(total);
        const badge=get('offline-nav-count'); badge.textContent=String(total); badge.hidden=!total;
    }
    function clearContext() {
        contextPanel.hidden=true;
        get('offline-contexto-titulo').textContent='';
        get('offline-contexto-meta').textContent='';
    }
    function paintContext() {
        const turma = classFilter == null ? null : snapshot.turmas.find(t=>contexto.id(t.id)===contexto.id(classFilter));
        if (!turma) {classFilter=null;clearContext();return;}
        const t=effective('turmas',turma);
        contextPanel.hidden=false;
        get('offline-contexto-titulo').textContent=rotuloTurma(t);
        const partes=[t.disciplinas?.nome,t.descricao,
            Array.isArray(snapshot.vinculos)?contexto.alunosDaTurma(snapshot,t.id).length+' aluno(s) na cópia':null].filter(Boolean);
        get('offline-contexto-meta').textContent=partes.join(' · ');
        document.querySelectorAll('[data-class-view]').forEach(btn=>btn.setAttribute('aria-pressed',String(btn.dataset.classView===view)));
    }
    function updateNavigation() {
        document.querySelectorAll('[data-view]').forEach(btn=>btn.setAttribute('aria-pressed',String(btn.dataset.view===(classFilter==null?view:'turmas'))));
        get('offline-resumo').hidden=view!=='turmas'||classFilter!=null;
        get('offline-sync-link').hidden=view!=='pendencias';
        clearDiscipline.hidden=disciplineFilter==null;
        if (disciplineFilter!=null) {
            const d=contexto.disciplinas(snapshot).find(d=>d.id===disciplineFilter);
            clearDiscipline.textContent='Disciplina: '+(d?.nome||'selecionada')+' · Limpar';
        }
    }
    function endModuleViews() {
        window.ClasseAcademicoOffline?.limpar?.();
        window.ClasseFrequenciaOffline?.limpar?.();
        window.ClasseRelatoriosOffline?.limpar?.();
    }
    const anoFiltro=get('offline-filtro-ano'), situacaoFiltro=get('offline-filtro-situacao');
    anoFiltro.addEventListener('change',draw);situacaoFiltro.addEventListener('change',draw);

    function showError(message) {
        root.hidden = true;
        errorBox.textContent = message;
        errorBox.hidden = false;
    }
    function text(tag, value, className) {
        const element = document.createElement(tag);
        element.textContent = value;
        if (className) element.className = className;
        return element;
    }
    function getDraft(tipo, id) {
        return drafts.find(item => item.tipo === tipo && String(item.id) === String(id));
    }
    function effective(tipo, record) {
        const draft = getDraft(tipo, record.id);
        return draft ? {...record, ...draft.dados} : record;
    }
    function rotuloTurma(t) { return `${t.nome}${t.ano_letivo ? ' — '+t.ano_letivo : ''}${t.arquivada ? ' (arquivada)' : ''}`; }
    function classNamesOfStudent(alunoId) {
        if (!Array.isArray(snapshot.vinculos)) return 'Vínculos não disponíveis; baixe uma cópia nova';
        const ids = snapshot.vinculos.filter(item => String(item.aluno_id) === String(alunoId))
            .map(item => String(item.turma_id));
        const names = snapshot.turmas.filter(item => ids.includes(String(item.id)))
            .map(item => rotuloTurma(effective('turmas', item)));
        return names.join(', ') || 'Sem turma vinculada';
    }
    function enterView(next, turmaId = null, disciplinaId = null) {
        if (!snapshot || !account || !Object.hasOwn(titles,next) ||
            !window.ClasseOfflineAccess?.estaDesbloqueado(account)) return;
        endModuleViews();
        view = next;
        classFilter = turmaId;
        disciplineFilter = disciplinaId;
        search.value = '';
        draw();
        window.scrollTo({top:0,behavior:'auto'});
    }
    function makeEditor(tipo, record) {
        const contaDoEditor=account;
        const box = text('div', '', 'editor');
        const form = document.createElement('form');
        const draft = getDraft(tipo, record.id);
        const current = draft ? {...record, ...draft.dados} : record;
        const inputs = new Map();
        for (const [field, label] of forms[tipo]) {
            const container = document.createElement('label');
            container.append(text('span', label));
            const input = document.createElement('input');
            input.name = field;
            input.value = String(current[field] ?? '');
            if (field === 'nome' || field === 'nome_completo') input.required = true;
            container.append(input);
            form.append(container);
            inputs.set(field, input);
        }
        const controls = text('div', '', 'actions');
        const save = text('button', 'Salvar neste dispositivo');
        save.type = 'submit';
        const cancel = text('button', 'Cancelar');
        cancel.type = 'button';
        cancel.addEventListener('click', () => box.remove());
        controls.append(save, cancel);
        form.append(controls);
        form.addEventListener('submit', async event => {
            event.preventDefault();
            if(account!==contaDoEditor||!window.ClasseOfflineAccess?.estaDesbloqueado(contaDoEditor))return;
            if (!Number.isInteger(record.revision) || record.revision < 1) {
                info.textContent = 'Este registro não possui revisão válida. Baixe uma cópia atualizada enquanto estiver online.';
                return;
            }
            const values = Object.fromEntries([...inputs].map(([key, input]) => [key, input.value.trim() || null]));
            if (!(values.nome || values.nome_completo)) return;
            if (tipo === 'turmas') values.disciplina_id = record.disciplina_id || null;
            save.disabled = true;
            try {
                const previous = getDraft(tipo, record.id);
                await salvarEdicaoOffline({
                    chave: `${contaDoEditor}:${tipo}:${record.id}`,
                    usuario_id: contaDoEditor,
                    tipo,
                    id: record.id,
                    expected_revision: previous?.expected_revision ?? record.revision,
                    base_dados: previous?.base_dados || Object.fromEntries(forms[tipo].map(([field]) =>
                        [field, record[field] ?? null])),
                    dados: values,
                    alterado_localmente_em: new Date().toISOString(),
                    estado: previous?.estado === 'conflito' ? 'conflito' : 'pendente'
                });
                const atualizadas=await listarEdicoesOffline(contaDoEditor);
                if(account!==contaDoEditor||!window.ClasseOfflineAccess?.estaDesbloqueado(contaDoEditor))return;
                drafts=atualizadas;
                info.textContent = 'Edição salva somente neste dispositivo. Para enviar, reconecte-se e abra Central de Sincronização.';
                draw();
            } catch (error) {
                console.error(error);
                info.textContent = 'Não foi possível salvar no armazenamento local.';
                save.disabled = false;
            }
        });
        box.append(form);
        return box;
    }
    function card(tipo, record) {
        const value = effective(tipo, record);
        const pending = getDraft(tipo, record.id);
        const element = text('article', '', 'item');
        element.append(text('h3', tipo === 'turmas' ? rotuloTurma(value) : (value.nome_completo || value.nome || '(Sem nome)')));
        if (tipo === 'turmas') {
            const hasLinks = Array.isArray(snapshot.vinculos);
            const pupils = hasLinks ? snapshot.vinculos.filter(link =>
                String(link.turma_id) === String(record.id)).length : null;
            element.append(text('p', `${hasLinks ? pupils + ' aluno(s) na cópia' : 'Vínculos não disponíveis nesta cópia'} • ${value.descricao || 'Sem descrição'}`, 'meta'));
            if (value.disciplinas?.nome) element.append(text('span',value.disciplinas.nome,'item-tag'));
            element.append(text('span',value.arquivada?'Arquivada':'Ativa','item-tag'));
            const actions=text('div','','card-actions');
            const open = text('button','Abrir turma','primary-action');
            open.type = 'button';
            open.addEventListener('click', () => enterView('alunos',record.id));
            actions.append(open);
            const chamada = text('button', 'Frequência');
            chamada.type = 'button';
            chamada.addEventListener('click', () => enterView('frequencia', record.id));
            actions.append(chamada);
            const notas=text('button','Notas');
            notas.type='button';notas.addEventListener('click',()=>enterView('notas',record.id));
            actions.append(notas);
            element.append(actions);
        } else {
            element.append(text('p', `Turmas: ${classNamesOfStudent(record.id)}`, 'meta'));
            if (value.matricula) element.append(text('p', `Matrícula: ${value.matricula}`, 'meta'));
            const details = text('details','');
            details.append(text('summary','Dados do aluno'));
            for(const [key,label] of forms.alunos.filter(([key])=>!['nome_completo','matricula'].includes(key))) {
                if(value[key]) details.append(text('p',label+': '+value[key],'item-description'));
            }
            if(details.children.length===1) details.append(text('p','Nenhum outro dado disponível na cópia.','muted'));
            element.append(details);
        }
        if (pending) element.append(text('p', pending.estado === 'conflito' ?
            '⚠️ Edição com conflito — resolver online' : '● Edição local ainda não enviada', 'pending'));
        const edit = text('button', 'Editar no dispositivo');
        edit.type = 'button';
        edit.addEventListener('click', () => {
            const existing = element.querySelector('.editor');
            if (existing) existing.remove();
            else element.append(makeEditor(tipo, record));
        });
        element.append(edit);
        return element;
    }
    function draw() {
        if(!snapshot||!account||!window.ClasseOfflineAccess?.estaDesbloqueado(account)) return;
        paintContext();updateNavigation();
        list.replaceChildren();
        get('offline-filtros-turmas').hidden=view!=='turmas';
        academic.hidden = true;
        if (attendance) attendance.hidden = true;
        if (reports) reports.hidden = true;
        get('stat-turmas').textContent = String(snapshot.turmas.length);
        get('stat-alunos').textContent = String(snapshot.alunos.length);
        updatePendingCount();
        title.textContent = titles[view];
        search.hidden=(view === 'notas' || view === 'diario' || view === 'relatorios' || view === 'frequencia');
        if (classFilter!=null&&view==='alunos'&&!Array.isArray(snapshot.vinculos)) {
            list.append(text('p','Os vínculos não estão disponíveis nesta cópia. Atualize os dados quando estiver online.','warning'));
            return;
        }
        if (view === 'frequencia') {
            if (attendance) {
                attendance.hidden = false;
                if (window.ClasseFrequenciaOffline?.render) {
                    window.ClasseFrequenciaOffline.render({snapshot, conta: account,
                        turmaId:classFilter}).catch(error => {
                        console.error(error);
                        attendance.textContent = 'Não foi possível abrir a chamada offline. ' + error.message;
                    });
                } else attendance.textContent = 'Atualize o Espaço offline com internet.';
            }
            return;
        }
        if (view === 'relatorios') {
            if (reports) {
                reports.hidden = false;
                if (window.ClasseRelatoriosOffline?.render) {
                    window.ClasseRelatoriosOffline.render({snapshot, conta: account, turmaId:classFilter}).catch(erro => {
                        console.error(erro);
                        reports.textContent = 'Não foi possível calcular os relatórios locais. Nenhum dado foi alterado.';
                    });
                } else {
                    reports.textContent = 'O módulo de relatórios não está disponível neste cache. Reabra o ClasseApp com internet para atualizá-lo.';
                }
            }
            return;
        }
        if (view === 'notas' || view === 'diario') {
            window.ClasseAcademicoOffline?.render(view, {snapshot, conta: account, turmaId:classFilter});
            return;
        }
        const term = search.value;
        if (view === 'disciplinas') {
            for(const d of contexto.disciplinas(snapshot).filter(d=>contexto.buscar(term,d.nome))) {
                const el=text('article','','item');
                el.append(text('h3',d.nome),text('p',d.turmas.length+' turma(s) na cópia','meta'));
                const btn=text('button','Ver turmas da disciplina','primary-action');btn.type='button';
                btn.addEventListener('click',()=>{anoFiltro.value='todos';situacaoFiltro.value='todas';enterView('turmas',null,d.id);});
                el.append(btn);list.append(el);
            }
            if(!list.children.length)list.append(text('p','Nenhuma disciplina encontrada nas turmas baixadas. A gestão das disciplinas continua online.','muted'));
            return;
        }
        if (view === 'pendencias') {
            const visible = drafts.filter(item => {
                const value = item.dados?.nome_completo || item.dados?.nome || '';
                return contexto.buscar(term,value);
            });
            for (const item of visible) {
                const element = text('article', '', 'item');
                element.append(text('h3', item.dados?.nome_completo || item.dados?.nome || String(item.id)));
                element.append(text('p', `${item.tipo === 'turmas' ? 'Turma' : 'Aluno'} • revisão base ${item.expected_revision}`, 'meta'));
                element.append(text('p', item.estado === 'conflito' ? 'Conflito: resolver online' : 'Aguardando envio', 'pending'));
                list.append(element);
            }
            for (const item of frequenciaDrafts) {
                const d=item.dados || {};
                if(!contexto.buscar(term,d.data,d.aluno_id,d.presente?'presença':'falta'))continue;
                const element=text('article','','item');
                element.append(text('h3',`Chamada ${d.data}: ${d.presente?'Presença':'Falta'}`));
                element.append(text('p',`Aluno ${d.aluno_id} · ${item.conflito?'Conflito a resolver':'Pendente de envio na Central de Sincronização'}`,'pending'));
                list.append(element);
            }
            for (const item of academicDrafts) {
                const descricao = item.tipo === 'avaliacao_criar' ?
                    `Nova avaliação · ${item.dados.nome}` : item.tipo === 'avaliacao_excluir' ?
                    `Excluir avaliação · ${item.dados.nome}` : item.tipo === 'nota' ?
                    `Nota · aluno ${item.aluno_id}` : item.tipo === 'nota_excluir' ?
                    `Excluir nota · aluno ${item.aluno_id}` :
                    `${item.tipo === 'diario_criar' ? 'Criar' : item.tipo === 'diario_excluir' ? 'Excluir' : 'Editar'} diário · ${item.dados.titulo}`;
                if (!contexto.buscar(term,descricao)) continue;
                const element = text('article', '', 'item');
                element.append(text('h3', descricao));
                element.append(text('p', `Revisão base ${item.expected_revision}`, 'meta'));
                element.append(text('p', item.estado === 'conflito' ?
                    'Conflito: resolver na Central de Sincronização quando houver conexão' : 'Aguardando envio pela Central de Sincronização', 'pending'));
                list.append(element);
            }
        } else {
            const values = snapshot[view].filter(record =>
                (view!=='turmas'||((anoFiltro.value==='todos'||String(record.ano_letivo??snapshot.ano_letivo)===anoFiltro.value) &&
                    (situacaoFiltro.value==='todas'||!!record.arquivada===(situacaoFiltro.value==='arquivadas')))) &&
                (classFilter==null || view !== 'alunos' ||
                    (Array.isArray(snapshot.vinculos) && snapshot.vinculos.some(link =>
                        String(link.turma_id) === String(classFilter) &&
                        String(link.aluno_id) === String(record.id)))) &&
                (view!=='turmas'||disciplineFilter==null||contexto.id(record.disciplinas?.id)===disciplineFilter) &&
                contexto.buscar(term,effective(view,record).nome_completo,effective(view,record).nome,
                    effective(view,record).matricula,effective(view,record).descricao,record.disciplinas?.nome));
            for (const item of values) list.append(card(view, item));
        }
        if (!list.children.length) list.append(text('p', 'Nenhum registro encontrado nesta seção.', 'empty'));
    }
    async function reload() {
        const contaConsultada = account;
        if (!contaConsultada || !window.ClasseOfflineAccess?.estaDesbloqueado(contaConsultada)) return;
        const [novaCopia, novasEdicoes, novasPendencias, chamadas] = await Promise.all([
            obterSnapshot(contaConsultada),
            listarEdicoesOffline(contaConsultada),
            listarEdicoesAcademicas(contaConsultada),
            getPendentes()
        ]);
        // O bloqueio ou a troca de conta pode ocorrer durante a leitura do IndexedDB.
        if (account !== contaConsultada ||
            !window.ClasseOfflineAccess?.estaDesbloqueado(contaConsultada)) return;
        snapshot = novaCopia;
        drafts = novasEdicoes;
        academicDrafts = novasPendencias;
        frequenciaDrafts = chamadas.filter(x => x.usuario_id === contaConsultada);
        if (!snapshot || !Array.isArray(snapshot.turmas) || !Array.isArray(snapshot.alunos)) {
            showError('Não existe uma cópia local desta conta. Conecte-se, faça login e use Sincronização → Baixar da nuvem antes de utilizar o espaço offline.');
            return;
        }
        const anos=[...new Set(snapshot.turmas.map(t=>String(t.ano_letivo??snapshot.ano_letivo??'')).filter(Boolean))].sort((a,b)=>Number(b)-Number(a));
        const anterior=anoFiltro.value;anoFiltro.replaceChildren(new Option('Todos','todos'),...anos.map(a=>new Option(a,a)));
        anoFiltro.value=anos.includes(anterior)?anterior:'todos';
        root.hidden = false;
        errorBox.hidden = true;
        const date = new Date(snapshot.salvo_em);
        info.textContent = `Cópia baixada em ${Number.isNaN(date.getTime()) ? 'data desconhecida' : date.toLocaleString('pt-BR')}. ` +
            (snapshot.escopo?`Seleção de ${snapshot.escopo.turmas.length} turma(s); anos ${[...new Set(snapshot.escopo.turmas.map(t=>t.ano))].sort().join(', ')}. `:'Cópia anterior ao download seletivo. ') + 'Edições locais não são enviadas automaticamente.';
        draw();
    }
    async function abrirContaOffline(usuarioId) {
        if (!window.ClasseOfflineAccess?.estaDesbloqueado(usuarioId)) {
            showError('Desbloqueie sua conta com a senha do ClasseApp antes de abrir os dados.');
            return;
        }
        if(account!==usuarioId) {
            root.hidden=true;list.replaceChildren();clearContext();info.textContent='';
            snapshot=null;drafts=[];academicDrafts=[];frequenciaDrafts=[];
            endModuleViews();view='turmas';classFilter=null;disciplineFilter=null;
            search.value='';situacaoFiltro.value='todas';
        }
        account = usuarioId;
        try {
            await reload();
            if(!snapshot || !location.pathname.startsWith('/__classeapp_apk__/')) return;
            const localHome=get('offline-interface-site');
            if(localHome) localHome.hidden=window.ClasseOfflineAccess.prazo(usuarioId)===0;
            const params=new URLSearchParams(location.search);
            const next=params.get('view');
            const turma=params.get('turma');
            if(next && Object.hasOwn(titles,next) &&
                (!turma || snapshot.turmas.some(t=>String(t.id)===turma))) enterView(next,turma||null);
            else if(!params.has('workspace') && window.ClasseOfflineAccess.prazo(usuarioId)>0)
                location.replace('/__classeapp_apk__/web/turmas');
        }
        catch (error) {
            console.error(error);
            showError('Não foi possível abrir o banco local neste navegador. Nenhum dado foi alterado.');
        }
    }
    // A identificação da conta na aba não autoriza mais leitura do conteúdo.
    // Cada nova abertura da página requer senha local validada neste dispositivo.
    document.addEventListener('classeapp:offline:desbloqueado', event => {
        if (event.detail?.usuarioId) abrirContaOffline(event.detail.usuarioId);
    });
    document.addEventListener('classeapp:offline:bloqueado', () => {
        account = null;
        snapshot = null;
        drafts = [];
        academicDrafts = [];
        frequenciaDrafts = [];
        root.hidden = true;
        view='turmas';classFilter=null;disciplineFilter=null;
        search.value='';info.textContent='';clearContext();clearDiscipline.textContent='Limpar filtro de disciplina';
        clearDiscipline.hidden=true;get('offline-sync-link').hidden=true;
        get('stat-turmas').textContent='0';get('stat-alunos').textContent='0';updatePendingCount();
        list.replaceChildren();endModuleViews();
        academic.replaceChildren();reports?.replaceChildren();
        errorBox.hidden = true;
    });
    document.querySelectorAll('[data-view]').forEach(button => {
        button.addEventListener('click', () => enterView(button.dataset.view));
    });
    document.querySelectorAll('[data-class-view]').forEach(button=>{
        button.addEventListener('click',()=>enterView(button.dataset.classView,classFilter));
    });
    get('offline-voltar-turmas').addEventListener('click',()=>enterView('turmas'));
    clearDiscipline.addEventListener('click',()=>enterView('turmas'));
    search.addEventListener('input', draw);
    document.addEventListener('classeapp:frequencia:gravada', async () => {
        const conta=account;
        if (!conta || !window.ClasseOfflineAccess?.estaDesbloqueado(conta)) return;
        try {
            const atualizadas = (await getPendentes()).filter(x=>x.usuario_id===conta);
            if (account !== conta || !window.ClasseOfflineAccess?.estaDesbloqueado(conta)) return;
            frequenciaDrafts=atualizadas;
            updatePendingCount();
            if (view === 'pendencias') draw();
        } catch(e) {info.textContent='A marcação foi salva, mas não foi possível atualizar o contador local.';}
    });
    document.addEventListener('academico-offline:gravado', async () => {
        const conta=account;
        if(!conta||!window.ClasseOfflineAccess?.estaDesbloqueado(conta))return;
        try {
            const atualizadas = await listarEdicoesAcademicas(conta);
            if(account!==conta||!window.ClasseOfflineAccess?.estaDesbloqueado(conta))return;
            academicDrafts=atualizadas;updatePendingCount();
            if (view === 'pendencias') draw();
        } catch (_) { info.textContent = 'Edição salva, mas não foi possível atualizar a contagem.'; }
    });
    // Navegação física do Android: volta ao painel local antes de fechar o APK.
    window.ClasseOfflineWorkspace={voltar() {
        if(!snapshot||!account||!window.ClasseOfflineAccess?.estaDesbloqueado(account))return false;
        if(view==='turmas'&&classFilter==null&&disciplineFilter==null)return false;
        enterView('turmas');return true;
    }};
    // Uma restauração de sessão muito rápida pode acontecer antes do listener.
    const contaRestaurada = window.ClasseOfflineAccess?.usuarioDesbloqueado?.();
    if (contaRestaurada) abrirContaOffline(contaRestaurada);
    get('offline-bloquear').addEventListener('click', () => window.ClasseOfflineAccess?.bloquear());
    get('offline-refresh').addEventListener('click', async () => {
        try { await reload(); } catch (_) { info.textContent = 'Falha ao atualizar a visualização local.'; }
    });
})();
