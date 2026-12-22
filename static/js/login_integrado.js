/* Uma única autenticação: a senha permanece somente na memória desta página.
   O servidor responde com a identidade confirmada; o cofre usa a mesma senha
   localmente. Não armazena credencial nem cria um cofre por cima de outro. */
(() => {
    'use strict';
    const form=document.getElementById('classeapp-login-form');
    if(!form || !window.ClasseOfflineAccess?.entrarComLogin || !window.crypto?.subtle) return;
    const status=document.getElementById('login-status');
    const password=document.getElementById('auth-password');
    const opcao=document.getElementById('login-local-opcao');
    const preparar=document.getElementById('login-local-ativar');
    const submit=form.querySelector('button[type="submit"]');
    const android=(navigator.userAgent||'').includes('ClasseAppAndroid/');
    const notice='classeapp:login:aviso-local:v1';
    opcao.hidden=false;
    preparar.checked=android;
    form.addEventListener('submit',async event=>{
        event.preventDefault();
        if(submit.disabled)return;
        submit.disabled=true;
        status.textContent='Entrando na conta...';
        let senha=password.value;
        try {
            const body=new URLSearchParams(new FormData(form));
            password.value='';
            window.ClasseOfflineAccess.bloquear();
            try {sessionStorage.removeItem(notice);} catch (_) {}
            const r=await fetch('/login',{
                method:'POST',credentials:'same-origin',cache:'no-store',redirect:'error',
                headers:{'X-ClasseApp-Login':'1','Accept':'application/json'},body
            });
            body.delete('password');
            const result=await r.json().catch(()=>null);
            if(!r.ok||!result?.ok||typeof result.usuario_id!=='string') {
                throw new Error(result?.error||'Não foi possível entrar. Atualize a página e tente novamente.');
            }
            let mensagem='';
            try {
                status.textContent='Preparando o acesso local...';
                const estado=await window.ClasseOfflineAccess.entrarComLogin(result.usuario_id,result.email,senha,preparar.checked);
                if(estado==='senha_anterior')mensagem='Login concluído. O cofre existente usa uma senha anterior; atualize-o em Configurações para preservar os dados.';
                else if(estado==='prazo_zero')mensagem='Login concluído. O prazo de desbloqueio está configurado para zero; ajuste-o em Configurações para manter o cofre aberto entre páginas.';
            } catch (_) {
                mensagem='Login concluído, mas não foi possível preparar o cofre local. Seus dados existentes não foram apagados. Confira as Configurações.';
            }
            try {
                if(mensagem)sessionStorage.setItem(notice,JSON.stringify({usuario_id:result.usuario_id,mensagem}));
            }catch(_){}
            const destino=new URL(result.destino||'/',location.origin);
            location.replace(destino.origin===location.origin?destino.href:location.origin+'/');
        }catch(error){
            status.textContent=error.message||'Não foi possível entrar.';
            password.focus();
        }finally{
            senha='';password.value='';submit.disabled=false;
        }
    });
})();
