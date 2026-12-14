/* Download versionado da cópia acadêmica local, incluindo chamadas anuais. */
(() => {
    'use strict';
    const painel = document.getElementById('dados-offline');
    if (!painel || painel.dataset.offlineInicializado === '1') return;
    painel.dataset.offlineInicializado = '1';
    const usuario = painel.dataset.userId;
    const el = id => document.getElementById(id);
    const estado = el('offline-estado');
    const resumo = el('offline-resumo');
    const pendenciasResumo = el('offline-pendencias-resumo');
    const pendenciasLista = el('offline-pendencias-lista');
    const area = el('offline-dados');
    const botoes = ['offline-baixar', 'offline-consultar', 'offline-exportar', 'offline-apagar', 'offline-comparar', 'offline-versoes'].map(el);
    const selecao = el('offline-selecao');
    const filtroAno = el('offline-ano');
    const filtroSituacao = el('offline-situacao');
    const selecionadas = new Set();
    let catalogo = [];
    function visiveis() {
        return catalogo.filter(t=>(filtroAno.value==='todos'||String(t.ano_letivo)===filtroAno.value) &&
            (filtroSituacao.value==='todas'||!!t.arquivada===(filtroSituacao.value==='arquivadas')));
    }
    function desenharSelecao() {
        const lista=el('offline-turmas-lista'); lista.replaceChildren();
        for(const t of visiveis()) {
            const label=document.createElement('label');
            const check=document.createElement('input');check.type='checkbox';check.checked=selecionadas.has(String(t.id));
            check.addEventListener('change',()=>{if(check.checked)selecionadas.add(String(t.id));else selecionadas.delete(String(t.id));desenharSelecao();});
            label.append(check,document.createTextNode(` ${t.nome} — ${t.ano_letivo}${t.arquivada?' (arquivada)':''}`));lista.append(label);
        }
        el('offline-selecao-resumo').textContent=`${selecionadas.size} turma(s) selecionada(s), inclusive fora do filtro atual.`;
        if(!lista.children.length)lista.textContent='Nenhuma turma neste filtro.';
        el('offline-baixar').disabled=ocupado||!selecionadas.size;
    }
    filtroAno.addEventListener('change',desenharSelecao);
    filtroSituacao.addEventListener('change',desenharSelecao);
    el('offline-marcar').addEventListener('click',()=>{visiveis().forEach(t=>selecionadas.add(String(t.id)));desenharSelecao();});
    el('offline-desmarcar').addEventListener('click',()=>{selecionadas.clear();desenharSelecao();});
    el('offline-catalogo').addEventListener('click',async()=>{
        if(ocupado||!window.ClasseColeta.iniciar())return;
        bloquear(true);
        try {
            const nova=await window.ClasseColeta.catalogo(url=>window.ClasseColeta.consultar(url));
            catalogo=nova;selecionadas.clear();
            const anos=[...new Set(nova.map(t=>String(t.ano_letivo)))].sort((a,b)=>Number(b)-Number(a));
            filtroAno.replaceChildren(new Option('Todos os anos','todos'),...anos.map(a=>new Option(a,a)));
            filtroAno.value=anos.includes(filtroAno.dataset.atual)?filtroAno.dataset.atual:(anos[0]||'todos');
            filtroSituacao.value='ativas';
            let copia=null;try{copia=await obterSnapshot(usuario);}catch(_){}
            if(copia?.escopo){
                const ids=new Set(copia.escopo.turmas.map(t=>String(t.id)));
                nova.filter(t=>ids.has(String(t.id))).forEach(t=>selecionadas.add(String(t.id)));
                el('offline-gerais').checked=!!copia.escopo.gerais;
            }else visiveis().forEach(t=>selecionadas.add(String(t.id)));
            estado.textContent='Lista atualizada. Escolha as turmas antes de baixar.';
        }catch(e){estado.textContent='Não foi possível carregar a lista: '+e.message;}
        finally{window.ClasseColeta.finalizar();bloquear(false);desenharSelecao();}
    });
    let ocupado = false;
    let download = null;
    const cancelar = el('offline-cancelar');
    const progresso = el('offline-progresso');
    cancelar.addEventListener('click', () => download?.abort());

    function bloquear(valor) {
        ocupado = valor;
        botoes.forEach(botao => { botao.disabled = valor; });
        selecao.disabled = valor;
        el('offline-baixar').disabled = valor || !selecionadas.size;
    }

    async function atualizar() {
        const copia = await obterSnapshot(usuario);
        resumo.textContent = copia
            ? `Cópia de ${new Date(copia.salvo_em).toLocaleString('pt-BR')}: ${copia.turmas.length} turma(s), ${copia.alunos.length} aluno(s), ${copia.avaliacoes?.length ?? 0} avaliação(ões), ${copia.diario?.length ?? 0} registro(s) de diário e ${copia.frequencias?.length ?? 0} chamada(s). ${window.ClasseColeta.descricao(copia)}.`
            : 'Nenhuma cópia local desta conta neste navegador.';
        return copia;
    }


    async function atualizarResumoPendencias() {
        if (!pendenciasResumo) return;
        try {
            const pendentes = await listarEdicoesOffline(usuario);
            const conflitos = pendentes.filter(item => item.estado === 'conflito').length;
            pendenciasLista.replaceChildren();
            if (pendentes.length) {
                const lista = document.createElement('ul');
                for (const item of pendentes) {
                    const linha = document.createElement('li');
                    const nome = item.dados?.nome_completo || item.dados?.nome || String(item.id);
                    linha.textContent = `${item.tipo === 'turmas' ? 'Turma' : 'Aluno'}: ${nome} — ` +
                        (item.estado === 'conflito' ? 'conflito a resolver' : 'alteração ainda não enviada');
                    lista.append(linha);
                }
                pendenciasLista.append(lista);
            }
            pendenciasResumo.textContent = pendentes.length
                ? `${pendentes.length} edição(ões) aguardando envio neste dispositivo` +
                    (conflitos ? `, incluindo ${conflitos} conflito(s).` : '.')
                : 'Não há edições de turmas ou alunos aguardando envio neste dispositivo.';
        } catch (_) {
            pendenciasResumo.textContent = 'Não foi possível consultar as edições locais.';
        }
    }
    document.addEventListener('classeapp:edicoes-atualizadas', () => {
        atualizarResumoPendencias();
        const resultado = el('offline-comparacao');
        if (resultado && !resultado.hidden) {
            resultado.hidden = true;
            estado.textContent = 'As edições locais mudaram. Clique em “Ver diferenças e edições pendentes” para atualizar.';
        }
    });
    async function carregarApi(caminho) {
        const dados = await window.ClasseColeta.consultar(caminho, download?.signal);
        if (!Array.isArray(dados)) throw new Error('Resposta inesperada da API');
        return dados;
    }

    el('offline-baixar').addEventListener('click', async () => {
        if (ocupado) return;
        if (!navigator.onLine) { estado.textContent = 'Conecte-se à internet para baixar os dados.'; return; }
        if (!window.ClasseColeta.iniciar()) { estado.textContent = 'Outra coleta da nuvem está em andamento nesta página.'; return; }
        bloquear(true);
        try {
            if (!await obterAcessoOffline(usuario)) {
                estado.textContent = 'Ative a senha e a criptografia local nas Configurações antes de baixar os dados.';
                return;
            }
            const escopo=window.ClasseColeta.criarEscopo(catalogo.filter(t=>selecionadas.has(String(t.id))),el('offline-gerais').checked);
            if (!confirm(`Baixar ${escopo.turmas.length} turma(s)? A cópia atual será substituída e guardada no histórico. Pendências não serão apagadas.`)) return;
            download=new AbortController();cancelar.hidden=false;progresso.hidden=false;progresso.removeAttribute('value');
            const etapa=texto=>{estado.textContent=texto;};
            const dados=await window.ClasseColeta.coletar(escopo,url=>window.ClasseColeta.consultar(url,download.signal),{
                exigirTodas:true,etapa,progresso:(n,total)=>{progresso.max=Math.max(1,total);progresso.value=n;}
            });
            if (download.signal.aborted) throw new DOMException('Download cancelado', 'AbortError');
            // A gravação é atômica; não oferecemos cancelamento durante o commit.
            cancelar.hidden = true;
            etapa('Criptografando e salvando a cópia selecionada...');
            await salvarSnapshotVersionado({usuario_id:usuario, salvo_em:new Date().toISOString(), escopo, ...dados});
            etapa(`Cópia selecionada salva: ${window.ClasseColeta.descricao({escopo})}.`);
            try { await atualizar(); } catch (_) { /* cópia já salva */ }
        } catch (erro) {
            estado.textContent = download?.signal.aborted ? 'Download cancelado. Cópia anterior preservada.' :
                `Não foi possível baixar todos os dados: ${erro.message}. Cópia anterior preservada.`;
        } finally {
            download = null;
            cancelar.hidden = true;
            progresso.hidden = true;
            window.ClasseColeta.finalizar();
            bloquear(false);
        }
    });

    el('offline-consultar').addEventListener('click', async () => {
        if (ocupado) return;
        bloquear(true);
        try {
            const copia = await atualizar();
            area.replaceChildren();
            if (!copia) { estado.textContent = 'Baixe os dados primeiro.'; return; }
            for (const [titulo, itens, campo] of [
                ['Turmas', copia.turmas, 'nome'], ['Alunos', copia.alunos, 'nome_completo'],
                ['Avaliações', copia.avaliacoes || [], 'nome'], ['Diário', copia.diario || [], 'titulo']
            ]) {
                const cabecalho = document.createElement('h4');
                cabecalho.textContent = `${titulo} (${itens.length})`;
                area.append(cabecalho);
                const lista = document.createElement('ul');
                for (const item of itens) {
                    const linha = document.createElement('li');
                    linha.textContent = item[campo] || '(Sem nome)';
                    lista.append(linha);
                }
                area.append(lista);
            }
            area.hidden = false;
            estado.textContent = 'Exibindo cópia local somente para consulta.';
        } catch (erro) { estado.textContent = 'Falha ao consultar a cópia local.'; }
        finally { bloquear(false); }
    });

    el('offline-exportar').addEventListener('click', async () => {
        if (ocupado) return;
        bloquear(true);
        try {
            const copia = await obterSnapshot(usuario);
            if (!copia) { estado.textContent = 'Nenhuma cópia disponível para exportar.'; return; }
            if (!confirm('Exportar arquivo JSON com dados pessoais, notas e diário escolar? Guarde-o em local seguro.')) return;
            const blob = new Blob([JSON.stringify(copia, null, 2)], {type: 'application/json'});
            const url = URL.createObjectURL(blob);
            const link = document.createElement('a');
            link.href = url;
            link.download = `classeapp-consulta-${new Date().toISOString().slice(0, 10)}.json`;
            document.body.append(link);
            link.click();
            link.remove();
            setTimeout(() => URL.revokeObjectURL(url), 30000);
            estado.textContent = 'Arquivo de consulta exportado.';
        } catch (erro) { estado.textContent = 'Não foi possível exportar a cópia.'; }
        finally { bloquear(false); }
    });

    // Comparação somente leitura. Não sincroniza nem altera dados remotos ou locais.
    function normalizar(valor) {
        if (Array.isArray(valor)) return valor.map(normalizar);
        if (valor && typeof valor === 'object') {
            const saida = {};
            Object.keys(valor).sort().forEach(chave => {
                if (!['created_at', 'updated_at', 'revision'].includes(chave)) {
                    saida[chave] = normalizar(valor[chave]);
                }
            });
            return saida;
        }
        return valor === undefined ? null : valor;
    }

    function compararColecao(locais, remotos) {
        const indexar = registros => new Map(registros.filter(item => item && item.id != null)
            .map(item => [String(item.id), item]));
        const local = indexar(locais);
        const remoto = indexar(remotos);
        const apenasLocal = [], apenasNuvem = [], diferentes = [];
        for (const [id, item] of local) {
            if (!remoto.has(id)) apenasLocal.push(item);
            else if (JSON.stringify(normalizar(item)) !== JSON.stringify(normalizar(remoto.get(id)))) {
                diferentes.push(item);
            }
        }
        for (const [id, item] of remoto) {
            if (!local.has(id)) apenasNuvem.push(item);
        }
        return { apenasLocal, apenasNuvem, diferentes };
    }

    // Uma única visão: diferenças entre a cópia baixada e a nuvem, além das
    // alterações que estão aguardando envio e NÃO fazem parte da cópia base.
    el('offline-comparar').addEventListener('click', async () => {
        if (ocupado) return;
        const resultado = el('offline-comparacao');
        resultado.hidden = true;
        resultado.replaceChildren();
        if (!navigator.onLine) {
            estado.textContent = 'Para comparar com a nuvem, conecte-se. As edições locais seguem salvas.';
            return;
        }
        if (!window.ClasseColeta.iniciar()) { estado.textContent = 'Outra coleta da nuvem está em andamento nesta página.'; return; }
        bloquear(true);
        estado.textContent = 'Consultando cópia base, edições locais e nuvem...';
        try {
            const [copia, pendentes] = await Promise.all([
                obterSnapshot(usuario), listarEdicoesOffline(usuario)
            ]);
            if (!copia) {
                estado.textContent = 'Baixe uma cópia local antes de comparar.';
                return;
            }
            const remoto=copia.escopo?await window.ClasseColeta.coletar(copia.escopo,carregarApi,{parcial:true}):
                {turmas:await carregarApi('/api/turmas'),alunos:await carregarApi('/api/alunos')};
            const {turmas,alunos}=remoto;
            const conjuntos = [
                ['Turmas', 'turmas', copia.turmas, turmas],
                ['Alunos', 'alunos', copia.alunos, alunos]
            ];
            const cabecalho = document.createElement('h4');
            cabecalho.textContent = 'Comparação em duas camadas';
            resultado.append(cabecalho);
            const orientacao = document.createElement('p');
            orientacao.textContent = '1) A cópia baixada é uma referência antiga e não inclui automaticamente suas edições. ' +
                '2) As edições pendentes são comparadas separadamente com a versão atual da nuvem. ' +
                'Nenhum dado será enviado nesta tela. A comparação respeita a seleção da cópia; ausência no recorte não significa exclusão da nuvem.';
            resultado.append(orientacao);
            let totalBase = 0;
            let totalPendencias = 0;
            for (const [nome, tipo, locais, remotos] of conjuntos) {
                const diferencas = compararColecao(locais, remotos);
                const titulo = document.createElement('h4');
                titulo.textContent = `${nome} — cópia baixada × nuvem`;
                resultado.append(titulo);
                const lista = document.createElement('ul');
                for (const [rotulo, itens] of [
                    ['Somente na cópia baixada', diferencas.apenasLocal],
                    ['Somente na nuvem', diferencas.apenasNuvem],
                    ['Alterados desde o último download', diferencas.diferentes]
                ]) {
                    totalBase += itens.length;
                    const linha = document.createElement('li');
                    linha.textContent = `${rotulo}: ${itens.length}`;
                    lista.append(linha);
                    if (itens.length) {
                        const detalhes = document.createElement('details');
                        const sumario = document.createElement('summary');
                        sumario.textContent = `Ver registros — ${rotulo.toLowerCase()}`;
                        detalhes.append(sumario);
                        const nomes = document.createElement('ul');
                        itens.forEach(item => {
                            const registro = document.createElement('li');
                            registro.textContent = item.nome_completo || item.nome || String(item.id);
                            nomes.append(registro);
                        });
                        detalhes.append(nomes);
                        lista.append(detalhes);
                    }
                }
                resultado.append(lista);
                const indiceRemoto = new Map(remotos.map(item => [String(item.id), item]));
                const idsEscopo=new Set([...locais,...remotos].map(x=>String(x.id)));
                const edicoes = pendentes.filter(item => item.tipo === tipo && (!copia.escopo || idsEscopo.has(String(item.id))));
                totalPendencias += edicoes.length;
                const sub = document.createElement('h4');
                sub.textContent = `${nome} — minhas edições ainda não enviadas (${edicoes.length})`;
                resultado.append(sub);
                if (!edicoes.length) {
                    const nenhum = document.createElement('p');
                    nenhum.textContent = 'Nenhuma edição pendente.';
                    resultado.append(nenhum);
                }
                for (const edicao of edicoes) {
                    const remoto = indiceRemoto.get(String(edicao.id));
                    const detalhe = document.createElement('details');
                    const tituloEdicao = document.createElement('summary');
                    tituloEdicao.textContent = (edicao.dados?.nome_completo || edicao.dados?.nome || String(edicao.id)) +
                        (edicao.estado === 'conflito' ? ' — ⚠ Conflito identificado' : ' — Aguardando envio');
                    detalhe.append(tituloEdicao);
                    const resumoRev = document.createElement('p');
                    resumoRev.textContent = !remoto ? 'Registro não encontrado na nuvem. A edição local será preservada.' :
                        `Base da edição: revisão ${edicao.expected_revision}; nuvem: revisão ${remoto.revision ?? '?'}${remoto.revision !== edicao.expected_revision ? ' — revisões diferentes' : ''}.`;
                    detalhe.append(resumoRev);
                    const comparacoes = document.createElement('ul');
                    for (const [campo, valorLocal] of Object.entries(edicao.dados || {})) {
                        if (campo === 'disciplina_id') continue;
                        const valorRemoto = remoto?.[campo];
                        if (JSON.stringify(valorLocal ?? null) === JSON.stringify(valorRemoto ?? null)) continue;
                        const linha = document.createElement('li');
                        const formato = valor => valor == null || valor === '' ? '(vazio)' : String(valor);
                        linha.textContent = `${campo}: dispositivo “${formato(valorLocal)}” / nuvem “${formato(valorRemoto)}”`;
                        comparacoes.append(linha);
                    }
                    if (!comparacoes.children.length) {
                        const igual = document.createElement('li');
                        igual.textContent = 'Os campos editáveis possuem os mesmos valores na nuvem.';
                        comparacoes.append(igual);
                    }
                    detalhe.append(comparacoes);
                    resultado.append(detalhe);
                }
            }
            const rodape = document.createElement('p');
            rodape.textContent = `Diferenças da cópia original: ${totalBase}. Edições pendentes separadas: ${totalPendencias}. ` +
                'Pendências fora da seleção permanecem na central. Para resolver conflitos ou enviar, use “Editar dados locais” e “Enviar edições pendentes” abaixo.';
            resultado.append(rodape);
            resultado.hidden = false;
            estado.textContent = 'Comparação concluída sem alterar os dados.';
            await atualizarResumoPendencias();
        } catch (erro) {
            console.error(erro);
            estado.textContent = 'Falha ao comparar. Confirme sua conexão e sessão; nenhuma edição foi apagada.';
        } finally { window.ClasseColeta.finalizar(); bloquear(false); }
    });

    el('offline-versoes').addEventListener('click', async () => {
        if (ocupado) return;
        bloquear(true);
        const historico = el('offline-historico');
        historico.replaceChildren();
        try {
            const versoes = await listarVersoesSnapshot(usuario);
            if (!versoes.length) {
                estado.textContent = 'Nenhuma versão anterior. Baixe novamente para criar histórico.';
                return;
            }
            const titulo = document.createElement('h4');
            titulo.textContent = 'Versões anteriores neste dispositivo';
            historico.append(titulo);
            versoes.forEach((versao, indice) => {
                const linha = document.createElement('div');
                linha.style.marginBottom = '10px';
                const rotulo = document.createElement('span');
                const data = new Date(versao.salvo_em);
                rotulo.textContent = `${Number.isNaN(data.getTime()) ? 'Data desconhecida' : data.toLocaleString('pt-BR')} — ${versao.turmas.length} turma(s), ${versao.alunos.length} aluno(s) — ${window.ClasseColeta.descricao(versao)}. `;
                const botao = document.createElement('button');
                botao.type = 'button';
                botao.textContent = 'Restaurar cópia local';
                botao.className = 'notificacoes-atualizar';
                botao.addEventListener('click', async () => {
                    if (ocupado) return;
                    if (!confirm('Restaurar esta versão SOMENTE neste dispositivo? A cópia atual ficará no histórico. Nada será enviado à nuvem.')) return;
                    bloquear(true);
                    try {
                        await restaurarVersaoSnapshot(usuario, indice);
                        await atualizar();
                        area.hidden = true;
                        el('offline-comparacao').hidden = true;
                        historico.hidden = true;
                        estado.textContent = 'Versão local restaurada. Nenhum dado da nuvem foi modificado.';
                    } catch (erro) {
                        console.error(erro);
                        estado.textContent = 'Não foi possível restaurar a versão.';
                    } finally { bloquear(false); }
                });
                linha.append(rotulo, botao);
                historico.append(linha);
            });
            historico.hidden = false;
            estado.textContent = `${versoes.length} versão(ões) anterior(es) encontrada(s).`;
        } catch (erro) {
            console.error(erro);
            estado.textContent = 'Falha ao consultar histórico local.';
        } finally { bloquear(false); }
    });

    el('offline-apagar').addEventListener('click', async () => {
        if (ocupado) return;
        bloquear(true);
        try {
            if (!confirm('Apagar a cópia de consulta desta conta neste navegador? Isso não remove dados da nuvem nem frequências pendentes.')) return;
            await apagarSnapshotComHistorico(usuario);
            el('offline-historico').replaceChildren();
            el('offline-historico').hidden = true;
            area.replaceChildren();
            area.hidden = true;
            await atualizar();
            estado.textContent = 'Cópia local apagada.';
        } catch (erro) { estado.textContent = 'Falha ao apagar cópia local.'; }
        finally { bloquear(false); }
    });

    desenharSelecao();
    atualizar().catch(() => { estado.textContent = 'Dados locais protegidos. Clique em “Desbloquear dados locais” acima para consultá-los; o login online continua funcionando.'; });
    atualizarResumoPendencias();
})();
