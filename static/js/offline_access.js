/* Acesso local protegido por senha. A chave AES permanece em memória e, quando
 * o professor autoriza, seu material derivado é conservado TEMPORARIAMENTE na
 * sessionStorage desta aba (nunca no localStorage/IndexedDB). É um equilíbrio
 * explícito de conveniência: scripts da mesma origem podem ler a sessão.
 * A senha de login não é armazenada aqui nem recuperável do Supabase.
 */
(() => {
    'use strict';

    const MARCADOR = 'ClasseApp:acesso-local:v1:';
    const ITERACOES = 310000;
    const SESSAO_CHAVE = 'classeapp:cofre:temporario:v1';
    const ULTIMA_CONTA = 'classeapp:offline:ultima-conta:v1';
    const PRAZO_CHAVE = 'classeapp:cofre:prazo:v1:';
    const PRAZOS = [0, 5, 15, 30, 60];
    const PRAZO_PADRAO = 30;
    const encoder = new TextEncoder();
    let desbloqueado = null;
    const chaves = new Map(); // Chaves não extraíveis em memória + vencimento
    const desbloqueiosEmCurso = new Map();
    function prazo(usuarioId) {
        try {
            const salvo = localStorage.getItem(PRAZO_CHAVE + usuarioId);
            if (salvo === null) return PRAZO_PADRAO;
            const numero = Number(salvo);
            return PRAZOS.includes(numero) ? numero : PRAZO_PADRAO;
        } catch (_) { return PRAZO_PADRAO; }
    }
    function definirPrazo(usuarioId, minutos) {
        if (!valido(usuarioId) || !PRAZOS.includes(Number(minutos))) {
            throw new Error('Prazo de desbloqueio inválido.');
        }
        localStorage.setItem(PRAZO_CHAVE + usuarioId, String(minutos));
        const sessao = lerSessao();
        if (sessao?.usuario_id === usuarioId) {
            // Alterações de prazo nunca prorrogam um desbloqueio anterior.
            if (!minutos) apagarSessao();
            else {
                sessao.expira_em = Math.min(sessao.expira_em,
                    sessao.criado_em + Number(minutos) * 60000);
                if (sessao.expira_em <= Date.now()) apagarSessao();
                else sessionStorage.setItem(SESSAO_CHAVE, JSON.stringify(sessao));
            }
        }
        const entrada = chaves.get(usuarioId);
        if (entrada && entrada.expira_em !== Infinity) {
            entrada.expira_em = minutos ? Math.min(entrada.expira_em,
                entrada.criado_em + Number(minutos) * 60000) : Date.now();
        }
    }
    function lerSessao() {
        try { return JSON.parse(sessionStorage.getItem(SESSAO_CHAVE) || 'null'); }
        catch (_) { apagarSessao(); return null; }
    }
    function apagarSessao() {
        try { sessionStorage.removeItem(SESSAO_CHAVE); } catch (_) { /* fechado */ }
    }
    function gravarSessao(usuarioId, material, perfil) {
        const minutos = prazo(usuarioId);
        apagarSessao();
        const agora = Date.now();
        const expira = minutos ? agora + minutos * 60000 : Infinity;
        chaves.set(usuarioId, {chave: material.chave, criado_em: agora,
            expira_em: expira});
        if (minutos) {
            try {
                sessionStorage.setItem(SESSAO_CHAVE, JSON.stringify({
                    usuario_id: usuarioId, material: base64(material.bytes),
                    sal: perfil.sal, criado_em: agora, expira_em: expira
                }));
            } catch (_) { /* Mantém somente a chave em memória nesta página. */ }
        }
    }
    async function restaurarSessao(usuarioId) {
        const sessao = lerSessao();
        if (!sessao) return null;
        if (!valido(sessao.usuario_id) || !Number.isFinite(sessao.expira_em) ||
            !Number.isFinite(sessao.criado_em) || sessao.expira_em <= Date.now() ||
            sessao.expira_em - sessao.criado_em > 3600000 ||
            !PRAZOS.includes(prazo(sessao.usuario_id)) || !prazo(sessao.usuario_id)) {
            apagarSessao(); return null;
        }
        if (sessao.usuario_id !== usuarioId) return null;
        try {
            const perfil = await obterAcessoOffline(usuarioId);
            if (!perfil || sessao.sal !== perfil.sal) { apagarSessao(); return null; }
            const bytes = bytes64(sessao.material);
            if (bytes.length !== 32) { apagarSessao(); return null; }
            const chave = await crypto.subtle.importKey('raw', bytes,
                {name:'AES-GCM'}, false, ['encrypt','decrypt']);
            const check = await crypto.subtle.decrypt({name:'AES-GCM',
                iv:bytes64(perfil.iv)}, chave, bytes64(perfil.verificador));
            if (new TextDecoder().decode(check) !== MARCADOR + usuarioId) {
                apagarSessao(); return null;
            }
            chaves.set(usuarioId, {chave, criado_em:sessao.criado_em,
                expira_em:sessao.expira_em});
            return chave;
        } catch (_) { apagarSessao(); return null; }
    }
    function chaveNaMemoria(usuarioId) {
        const entrada = chaves.get(usuarioId);
        if (!entrada) return null;
        if (Date.now() >= entrada.expira_em) {
            chaves.delete(usuarioId);
            if (lerSessao()?.usuario_id === usuarioId) apagarSessao();
            if (desbloqueado === usuarioId) bloquear();
            return null;
        }
        return entrada.chave;
    }
    // A troca de senha invalida a chave antiga nas demais abas abertas.
    const canal = typeof BroadcastChannel === 'function' ?
        new BroadcastChannel('classeapp-cofre-local') : null;
    if (canal) canal.onmessage = event => {
        const dado = event.data || {};
        if (dado.tipo !== 'senha-alterada' || !valido(dado.usuario_id)) return;
        chaves.delete(dado.usuario_id);
        if (lerSessao()?.usuario_id === dado.usuario_id) apagarSessao();
        if (desbloqueado === dado.usuario_id) bloquear();
    };

    function base64(bytes) {
        return btoa(Array.from(bytes, byte => String.fromCharCode(byte)).join(''));
    }
    function bytes64(value) {
        const raw = atob(value);
        return Uint8Array.from(raw, c => c.charCodeAt(0));
    }
    function valido(usuarioId) {
        return typeof usuarioId === 'string' && usuarioId.length >= 8 && usuarioId.length < 200;
    }
    async function derivar(senha, sal, iteracoes) {
        const material = await crypto.subtle.importKey('raw', encoder.encode(senha),
            'PBKDF2', false, ['deriveBits']);
        const bytes = new Uint8Array(await crypto.subtle.deriveBits(
            {name:'PBKDF2', salt: sal, iterations:iteracoes, hash:'SHA-256'},
            material, 256));
        const chave = await crypto.subtle.importKey('raw', bytes,
            {name:'AES-GCM'}, false, ['encrypt','decrypt']);
        return {chave, bytes};
    }
    function exigirCriptografia() {
        if (!window.isSecureContext || !crypto?.subtle || !crypto.getRandomValues) {
            throw new Error('A configuração exige HTTPS e um navegador com Web Crypto.');
        }
    }
    async function chaveValidada(usuarioId, senha, perfil) {
        if (!perfil || !Number.isInteger(perfil.iteracoes) || perfil.iteracoes < 200000 ||
            perfil.iteracoes > 1000000) return null;
        try {
            const material = await derivar(senha, bytes64(perfil.sal), perfil.iteracoes);
            const decifrado = await crypto.subtle.decrypt({name:'AES-GCM',iv:bytes64(perfil.iv)},
                material.chave,bytes64(perfil.verificador));
            return new TextDecoder().decode(decifrado) === MARCADOR + usuarioId ? material : null;
        } catch (_) {return null;}
    }
    async function configurar(usuarioId, identificacao, senha, senhaAntiga = '') {
        exigirCriptografia();
        if (!valido(usuarioId) || typeof senha !== 'string' || senha.length < 8 ||
            senha.length > 256) throw new Error('Use sua senha de login (entre 8 e 256 caracteres).');
        const anterior = await obterAcessoOffline(usuarioId);
        let chaveAntiga = null;
        if (anterior) {
            const anteriorValidado = await chaveValidada(usuarioId,senhaAntiga || senha,anterior);
            if (!anteriorValidado) throw new Error(anterior.modo_senha === 'login' ?
                'A senha de login foi confirmada, mas o cofre ainda usa uma senha anterior. Informe a senha de login anterior para preservar seus dados offline.' :
                'Não foi possível abrir os dados antigos. Informe a senha local anterior para migrar as cópias com segurança.');
            chaveAntiga = anteriorValidado.chave;
            await window.ClasseVault.migrarLegado(usuarioId,chaveAntiga);
            chaves.set(usuarioId, {chave:chaveAntiga, criado_em:Date.now(), expira_em:Infinity});
        }
        // Pode ser configurada ANTES do primeiro download, evitando que dados
        // sensíveis novos sejam gravados sem criptografia.
        const sal = crypto.getRandomValues(new Uint8Array(16));
        const iv = crypto.getRandomValues(new Uint8Array(12));
        const novoMaterial = await derivar(senha, sal, ITERACOES);
        const novaChave = novoMaterial.chave;
        const check = await crypto.subtle.encrypt({name:'AES-GCM',iv},novaChave,
            encoder.encode(MARCADOR+usuarioId));
        const perfil = {
            usuario_id:usuarioId, identificacao:String(identificacao || 'Conta offline').slice(0,150),
            sal:base64(sal),iv:base64(iv),verificador:base64(new Uint8Array(check)),
            iteracoes:ITERACOES,modo_senha:'login',criado_em:new Date().toISOString()
        };
        // Cifra todas as cópias, versões e operações em uma única transação.
        // Só grava o novo verificador se toda a migração tiver sucesso.
        await window.ClasseVault.trocarSenha(usuarioId,chaveAntiga,novaChave,perfil);
        chaves.clear();
        gravarSessao(usuarioId, novoMaterial, perfil);
        canal?.postMessage({tipo:'senha-alterada',usuario_id:usuarioId});
    }
    async function verificar(usuarioId, senha) {
        exigirCriptografia();
        if (!valido(usuarioId) || typeof senha !== 'string' || senha.length > 256) return false;
        const perfil = await obterAcessoOffline(usuarioId);
        const material = await chaveValidada(usuarioId,senha,perfil);
        if (!material) return false;
        // A migração não apaga os registros caso falhe.
        await window.ClasseVault.migrarLegado(usuarioId,material.chave);
        chaves.clear();
        gravarSessao(usuarioId, material, perfil);
        return true;
    }
    // Chamado somente depois de uma autenticação online confirmada.
    // Não troca o segredo de um cofre existente nem apaga dados se a senha divergir.
    async function entrarComLogin(usuarioId, identificacao, senha, preparar) {
        exigirCriptografia();
        if(!valido(usuarioId))throw new Error('Identificação da conta inválida.');
        const perfil=await obterAcessoOffline(usuarioId);
        if(perfil) {
            if(!await verificar(usuarioId,senha)) return 'senha_anterior';
            return prazo(usuarioId)===0?'prazo_zero':'liberado';
        }
        if(!preparar)return 'nao_configurado';
        await configurar(usuarioId,identificacao,senha);
        return prazo(usuarioId)===0?'prazo_zero':'liberado';
    }
    function obterChave(usuarioId) { return chaveNaMemoria(usuarioId); }
    async function solicitarDesbloqueio(usuarioId) {
        const memorizada = obterChave(usuarioId);
        if (memorizada) return memorizada;
        if (desbloqueiosEmCurso.has(usuarioId)) return desbloqueiosEmCurso.get(usuarioId);
        const promessa = (async()=>{
            const restaurada = await restaurarSessao(usuarioId);
            if (restaurada) return restaurada;
            // Não interromper páginas online com prompts ao carregar os painéis.
            // A chave é necessária para ler o cofre: o usuário pode desbloquear
            // explicitamente nas Configurações. Já no modo offline, o portão pede a senha.
            // Nas Configurações, só o botão explícito pode pedir a senha. Evita que
            // leituras simultâneas de cópias/filas abram um segundo prompt.
            if (document.getElementById('offline-acesso') || navigator.onLine) {
                throw new Error(
                    'Cofre local bloqueado. Use “Desbloquear dados locais” nas Configurações.');
            }
            // Use o formulário existente, com campo protegido e botão de olho.
            // Prompts nativos não ocultam a senha nem oferecem esse controle.
            const porta = document.getElementById('offline-desbloqueio');
            if (porta) {
                porta.hidden = false;
                document.getElementById('offline-desbloqueio-senha')?.focus();
                throw new Error('Informe a senha no formulário de desbloqueio do Espaço offline.');
            }
            throw new Error('Abra o Espaço offline para desbloquear os dados locais.');
        })();
        desbloqueiosEmCurso.set(usuarioId,promessa);
        try {return await promessa;} finally {desbloqueiosEmCurso.delete(usuarioId);}
    }
    async function restaurarAcessoLocal(usuarioId) {
        if(!valido(usuarioId)) return false;
        if(!obterChave(usuarioId) && !await restaurarSessao(usuarioId)) return false;
        desbloqueado=usuarioId;
        return estaDesbloqueado(usuarioId);
    }
    function usuarioDesbloqueado(){return desbloqueado && obterChave(desbloqueado) ? desbloqueado : null;}
    function estaDesbloqueado(usuarioId) {
        return Boolean(desbloqueado && desbloqueado === usuarioId && obterChave(usuarioId));
    }
    function bloquear() {
        desbloqueado = null;
        chaves.clear();
        apagarSessao();
        document.dispatchEvent(new Event('classeapp:offline:bloqueado'));
        const gate = document.getElementById('offline-desbloqueio');
        if (gate) {
            gate.hidden = false;
            const senha = document.getElementById('offline-desbloqueio-senha');
            if (senha) senha.value = '';
            document.getElementById('offline-desbloqueio-status').textContent = 'Acesso bloqueado.';
        }
    }
    window.ClasseOfflineAccess = {configurar, verificar, entrarComLogin, restaurarAcessoLocal, estaDesbloqueado, bloquear,
        obterChave, solicitarDesbloqueio, usuarioDesbloqueado, definirPrazo, prazo};
    // Bloqueio por tempo absoluto, mesmo que o usuário deixe a aba aberta.
    setInterval(() => {
        for (const usuarioId of chaves.keys()) obterChave(usuarioId);
    }, 15000);
    document.addEventListener('visibilitychange', () => {
        if (!document.hidden) for (const usuarioId of chaves.keys()) obterChave(usuarioId);
    });

    async function validarSenhaOnline(senha, csrfToken) {
        if (!navigator.onLine) throw new Error('Conecte-se para confirmar sua senha de login antes de configurar o cofre.');
        const response = await fetch('/api/offline/validar-senha', {
            method:'POST', credentials:'same-origin', cache:'no-store',
            headers:{'Content-Type':'application/json','X-CSRF-Token':csrfToken},
            body:JSON.stringify({senha})
        });
        if (!response.ok) {
            const dados = await response.json().catch(()=>({}));
            throw new Error(dados.error || `Falha ao verificar a senha (HTTP ${response.status}).`);
        }
    }

    function iniciarPerfil() {
        const painel = document.getElementById('offline-acesso');
        if (!painel) return;
        const usuario = painel.dataset.userId;
        const csrfToken = painel.dataset.csrfToken || '';
        const email = painel.dataset.userEmail;
        const form = document.getElementById('offline-acesso-form');
        const senha = document.getElementById('offline-acesso-senha');
        const confirmar = document.getElementById('offline-acesso-confirmar');
        const estado = document.getElementById('offline-acesso-estado');
        const atualSenha = document.getElementById('offline-acesso-atual');
        const atualBox = document.getElementById('offline-acesso-atual-box');
        const atualTitulo = document.getElementById('offline-acesso-atual-titulo');
        const atualAjuda = document.getElementById('offline-acesso-atual-ajuda');
        const trocaSenha = document.getElementById('offline-acesso-troca-senha');
        const botao = document.getElementById('offline-acesso-salvar');
        const botaoDesbloquear = document.getElementById('offline-acesso-desbloquear');
        const senhaDesbloqueio = document.getElementById('offline-acesso-desbloqueio-senha');
        const botaoBloquear = document.getElementById('offline-acesso-bloquear');
        let desbloqueioEmAndamento = false;
        let perfilAtual = null;
        let trocarSenhaLogin = false;
        // Cofres anteriores à v2.2.27 não têm modo_senha: 'login'.
        // Só esses usuários veem de imediato o campo de migração.
        function mostrarSenhaAnterior(perfil) {
            const legado = Boolean(perfil && perfil.modo_senha !== 'login');
            const mostrar = legado || (Boolean(perfil) && trocarSenhaLogin);
            if (atualBox) {
                atualBox.hidden = !mostrar;
                atualBox.style.setProperty('display', mostrar ? 'grid' : 'none', 'important');
            }
            if (atualSenha) {
                atualSenha.required = Boolean(perfil && !legado && trocarSenhaLogin);
                if (!mostrar) atualSenha.value = '';
            }
            if (atualTitulo) atualTitulo.textContent = legado ?
                'Senha local antiga (somente para migrar o cofre)' :
                'Senha de login anterior (antes de alterar a senha da conta)';
            if (atualAjuda) atualAjuda.textContent = legado ?
                'Informe a senha local que você usava antes desta atualização. Ela será necessária apenas nesta migração, caso seja diferente da senha de login.' :
                'Informe a senha que protegia os dados locais antes de alterar a senha do ClasseApp. A senha não ficará armazenada.';
            if (trocaSenha) {
                trocaSenha.hidden = !perfil || legado;
                trocaSenha.style.setProperty('display', perfil && !legado ? 'inline-block' : 'none', 'important');
                trocaSenha.textContent = trocarSenhaLogin ?
                    'Cancelar uso da senha anterior' : 'Alterei minha senha de login';
                trocaSenha.setAttribute('aria-expanded', String(trocarSenhaLogin));
            }
        }
        trocaSenha?.addEventListener('click', () => {
            trocarSenhaLogin = !trocarSenhaLogin;
            mostrarSenhaAnterior(perfilAtual);
            if (trocarSenhaLogin) atualSenha?.focus();
        });
        const prazoSelect = document.getElementById('offline-acesso-prazo');
        const estadoSessao = document.getElementById('offline-acesso-sessao');
        if (prazoSelect) {
            prazoSelect.value = String(prazo(usuario));
            prazoSelect.addEventListener('change', () => {
                try { definirPrazo(usuario, Number(prazoSelect.value)); estadoDaSessao(); }
                catch (erro) { estadoSessao.textContent = erro.message; }
            });
        }
        function estadoDaSessao() {
            const disponivel = Boolean(obterChave(usuario));
            if (estadoSessao) estadoSessao.textContent = disponivel ?
                'Dados locais desbloqueados nesta aba por tempo limitado.' :
                'Dados locais bloqueados. Isso não interfere no seu login online.';
            if (botaoBloquear) botaoBloquear.disabled = !disponivel;
            if (botaoDesbloquear) botaoDesbloquear.disabled = disponivel || desbloqueioEmAndamento;
            if (senhaDesbloqueio) {
                if (disponivel) senhaDesbloqueio.value = '';
                senhaDesbloqueio.disabled = disponivel || desbloqueioEmAndamento;
            }
        }
        botaoDesbloquear?.addEventListener('click', async () => {
            // Uma única solicitação explícita por clique; leituras de outras
            // seções não devem abrir janelas de senha nas Configurações.
            if (desbloqueioEmAndamento) return;
            desbloqueioEmAndamento = true;
            estadoDaSessao();
            try {
                if (obterChave(usuario) || await restaurarSessao(usuario)) {
                    estado.textContent = 'Os dados locais já estão desbloqueados nesta aba.';
                    return;
                }
                const tentativa = senhaDesbloqueio?.value || '';
                if (!tentativa) {
                    estado.textContent = 'Digite sua senha da conta no campo e clique em Desbloquear dados locais.';
                    senhaDesbloqueio?.focus();
                    return;
                }
                // Limpa o campo imediatamente; não armazenar a senha digitada.
                senhaDesbloqueio.value = '';
                if (!await verificar(usuario, tentativa)) throw new Error('Senha incorreta para este cofre. Se alterou sua senha da conta, atualize a proteção nas Configurações.');
                estado.textContent = 'Cofre desbloqueado. Você pode utilizar os dados locais até vencer o prazo escolhido.';
                document.dispatchEvent(new Event('classeapp:cofre:liberado'));
                // Atualiza os painéis que iniciaram bloqueados sem abrir prompts.
                window.location.reload();
            } catch (erro) {
                estado.textContent = erro?.message || 'Não foi possível desbloquear os dados locais.';
            } finally {
                desbloqueioEmAndamento = false;
                estadoDaSessao();
            }
        });
        botaoBloquear?.addEventListener('click', () => { bloquear(); estadoDaSessao(); });
        async function atualizar() {
            try {
                const perfil = await obterAcessoOffline(usuario);
                perfilAtual = perfil;
                if (perfil && !obterChave(usuario)) await restaurarSessao(usuario);
                const fechado = Boolean(perfil && !obterChave(usuario));
                const copia = fechado ? null : await obterSnapshot(usuario);
                botao.disabled = false;
                botao.textContent = perfil ? 'Atualizar proteção com a senha de login' : 'Ativar proteção com a senha de login';
                mostrarSenhaAnterior(perfil);
                estadoDaSessao();
                estado.textContent = (perfil ? 'Proteção offline já configurada para esta conta. ' :
                    'Proteção offline ainda não configurada. ') +
                    (fechado ? 'Os dados locais estão criptografados. Clique em “Desbloquear dados locais” somente quando precisar usá-los.' :
                        copia ? 'Sua cópia está pronta para uso neste dispositivo.' :
                            'Após ativar a proteção, baixe seus dados na Central de Sincronização.');
            } catch (_) {
                estado.textContent = 'Não foi possível consultar o acesso local neste navegador.';
            }
        }
        form.addEventListener('submit', async event => {
            event.preventDefault();
            if (botao.disabled) return;
            if (senha.value !== confirmar.value) {
                estado.textContent = 'As duas digitações da senha de login não coincidem.';
                return;
            }
            botao.disabled = true;
            estado.textContent = 'Conferindo senha de login e recriptografando dados locais...';
            try {
                await validarSenhaOnline(senha.value, csrfToken);
                await configurar(usuario, email, senha.value, atualSenha?.value || '');
                senha.value = '';
                confirmar.value = '';
                if (atualSenha) atualSenha.value = '';
                trocarSenhaLogin = false;
                await atualizar(); // Após a migração, esconder definitivamente o campo legado.
                estado.textContent = 'Dados criptografados. O cofre já está desbloqueado temporariamente nesta aba.';
                estadoDaSessao();
            } catch (error) {
                if (perfilAtual?.modo_senha === 'login' &&
                    error?.message?.includes('o cofre ainda usa uma senha anterior')) {
                    trocarSenhaLogin = true;
                    mostrarSenhaAnterior(perfilAtual);
                }
                estado.textContent = error?.message || 'Falha ao configurar proteção offline.';
            } finally { senha.value = ''; confirmar.value = ''; botao.disabled = false; }
        });
        document.addEventListener('classeapp:snapshot:atualizado', atualizar);
        atualizar();
    }
    async function iniciarPorta() {
        const gate = document.getElementById('offline-desbloqueio');
        if (!gate) return;
        const select = document.getElementById('offline-desbloqueio-conta');
        const senha = document.getElementById('offline-desbloqueio-senha');
        const status = document.getElementById('offline-desbloqueio-status');
        const form = document.getElementById('offline-desbloqueio-form');
        const botao = document.getElementById('offline-desbloqueio-botao');
        let falhas = 0;
        let bloqueadoAte = 0;
        async function abrirConta(usuarioId) {
            const copia = await obterSnapshot(usuarioId);
            if (!copia) {
                status.textContent = 'A cópia desta conta não existe. Baixe os dados pela Central de Sincronização quando estiver online.';
                return false;
            }
            desbloqueado = usuarioId;
            // Identificador local, não uma credencial; só gravar após desbloqueio válido.
            try { localStorage.setItem(ULTIMA_CONTA, usuarioId); sessionStorage.setItem("classeapp:offline:conta-aba",usuarioId); } catch (_) {}
            gate.hidden = true;
            document.dispatchEvent(new CustomEvent('classeapp:offline:desbloqueado',
                {detail: {usuarioId}}));
            return true;
        }
        try {
            exigirCriptografia();
            const contas = await listarAcessosOffline();
            select.replaceChildren();
            for (const perfil of contas) {
                const option = document.createElement('option');
                option.value = perfil.usuario_id;
                option.textContent = perfil.identificacao || `Conta ${perfil.usuario_id.slice(0, 8)}`;
                select.append(option);
            }
            if (!contas.length) {
                botao.disabled = true;
                status.textContent = 'Nenhuma conta configurada. Conecte-se e ative a proteção usando sua senha de login em Configurações.';
            } else {
                status.textContent = 'A senha da conta desbloqueia apenas o cofre neste dispositivo quando está offline; não inicia sessão no Supabase.';
                try {
                    const ultima = localStorage.getItem(ULTIMA_CONTA);
                    if (contas.some(conta => conta.usuario_id === ultima)) select.value = ultima;
                } catch (_) {}
                const sessao = lerSessao();
                const correspondente = contas.some(conta => conta.usuario_id === sessao?.usuario_id);
                if (correspondente) {
                    select.value = sessao.usuario_id;
                    if (await restaurarSessao(sessao.usuario_id)) {
                        await abrirConta(sessao.usuario_id);
                    }
                }
            }
        } catch (error) {
            botao.disabled = true;
            status.textContent = error.message || 'Não foi possível consultar as contas deste dispositivo.';
        }
        form.addEventListener('submit', async event => {
            event.preventDefault();
            if (botao.disabled) return;
            if (Date.now() < bloqueadoAte) {
                status.textContent = 'Muitas tentativas. Aguarde um pouco e tente novamente.';
                return;
            }
            const usuarioId = select.value;
            const tentativa = senha.value;
            senha.value = '';
            botao.disabled = true;
            status.textContent = 'Desbloqueando dados criptografados...';
            try {
                const liberado = await verificar(usuarioId, tentativa);
                if (!liberado) {
                    falhas += 1;
                    if (falhas >= 5) bloqueadoAte = Date.now() + 30000;
                    status.textContent = falhas >= 5 ?
                        'Muitas tentativas incorretas. Aguarde 30 segundos.' : 'Senha incorreta para este cofre. Se alterou sua senha da conta, atualize a proteção nas Configurações.';
                    return;
                }
                falhas = 0;
                await abrirConta(usuarioId);
            } catch (error) {
                status.textContent = 'Não foi possível desbloquear neste navegador. ' +
                    (error?.message || '');
            } finally { botao.disabled = !select.options.length; }
        });
        // Mudanças de página preservam a sessão somente até o prazo escolhido.
        // Ao retornar do cache do navegador, verificar a validade imediatamente.
        window.addEventListener('pageshow', () => {
            if (desbloqueado && !obterChave(desbloqueado)) bloquear();
        });
    }

    iniciarPerfil();
    iniciarPorta();
})();
