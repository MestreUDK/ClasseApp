"""Cliente Supabase isolado por requisição Flask.

O SDK mantém a sessão de Auth no próprio objeto Client. Compartilhar um
Client global entre professores poderia trocar as credenciais entre requisições.
Este módulo preserva a interface ``from utils import supabase`` usada nas
rotas, mas cria um cliente diferente em cada requisição autenticada.
"""

import os
import logging
from functools import lru_cache

import httpx

from dotenv import load_dotenv
from flask import g, has_request_context, session
from supabase import create_client
from supabase.lib.client_options import SyncClientOptions

load_dotenv()

SUPABASE_URL = os.getenv('SUPABASE_URL')
SUPABASE_KEY = os.getenv('SUPABASE_KEY')


class ErroSessaoSupabase(Exception):
    """Falha ao restaurar a identidade da sessão no Supabase."""

    def __init__(self, invalida=False):
        super().__init__('Não foi possível validar a sessão do Supabase.')
        self.invalida = invalida


@lru_cache(maxsize=1)
def contexto_tls():
    """Compartilha somente certificados TLS, nunca cookies, headers ou sessões."""
    return httpx.create_ssl_context()


def novo_cliente_supabase():
    """Cria um cliente de Auth independente, sem sessões de outros usuários."""
    if not has_request_context():
        raise RuntimeError('O cliente Supabase deve ser usado em uma requisição Flask.')
    # Cada cliente possui transporte e credenciais próprios. Não há timer de
    # renovação sobrevivendo à requisição; set_session ainda renova sob demanda.
    transporte = httpx.Client(verify=contexto_tls(),
                               timeout=httpx.Timeout(20.0, connect=5.0),
                               limits=httpx.Limits(max_connections=4, max_keepalive_connections=2))
    recursos = getattr(g, '_classeapp_transportes', None)
    if recursos is None:
        recursos = g._classeapp_transportes = []
    recursos.append(transporte)
    try:
        return create_client(SUPABASE_URL, SUPABASE_KEY, options=SyncClientOptions(
            auto_refresh_token=False, persist_session=False, httpx_client=transporte,
            postgrest_client_timeout=20.0,
        ))
    except Exception:
        # O teardown também cobre falhas depois de criar o cliente.
        recursos.remove(transporte)
        transporte.close()
        raise


def liberar_clientes_supabase(_erro=None):
    """Fecha transportes inclusive os de login, cadastro e reautenticação.

    Não chama sign_out: liberar recursos não significa revogar a sessão.
    """
    recursos = getattr(g, '_classeapp_transportes', [])
    g._classeapp_transportes = []
    if hasattr(g, '_classeapp_supabase'):
        delattr(g, '_classeapp_supabase')
    for transporte in recursos:
        try:
            transporte.close()
        except Exception:
            logging.getLogger('classeapp').warning('supabase_transport_close_failed')



def _erro_autenticacao(exc):
    """Distingue rejeição explícita de token de uma falha temporária de rede."""
    status = getattr(exc, 'status', None)
    if status is None:
        status = getattr(exc, 'status_code', None)
    try:
        return int(status) in (400, 401, 403)
    except (TypeError, ValueError):
        return False


def cliente_supabase_requisicao():
    """Recupera a sessão Supabase da conta desta requisição, uma única vez.

    Apenas a sessão autenticada pelo Supabase no login é reutilizada. Se houver
    divergência entre o identificador retornado pelo Auth e o Flask-Login,
    bloqueamos a requisição. Nunca reutilizamos o token de outro visitante.
    """
    if not has_request_context():
        raise RuntimeError('O cliente Supabase deve ser usado em uma requisição Flask.')

    cliente = getattr(g, '_classeapp_supabase', None)
    if cliente is not None:
        return cliente

    usuario_id = session.get('_user_id')
    if usuario_id:
        access = session.get('supabase_access_token')
        refresh = session.get('supabase_refresh_token')
        if not access or not refresh:
            raise ErroSessaoSupabase(invalida=True)

        try:
            cliente = novo_cliente_supabase()
            resposta = cliente.auth.set_session(access, refresh)
        except Exception as exc:
            # Erros temporários não eliminam as credenciais do professor:
            # o pedido pode ser tentado novamente quando a rede estabilizar.
            raise ErroSessaoSupabase(invalida=_erro_autenticacao(exc)) from exc

        usuario_auth = getattr(resposta, 'user', None)
        sessao_auth = getattr(resposta, 'session', None)
        if (
            not usuario_auth or str(getattr(usuario_auth, 'id', '')) != str(usuario_id)
            or not sessao_auth or not getattr(sessao_auth, 'access_token', None)
            or not getattr(sessao_auth, 'refresh_token', None)
        ):
            raise ErroSessaoSupabase(invalida=True)

        # O Auth pode renovar o JWT e o refresh token ao restaurar a sessão.
        if sessao_auth.access_token != access:
            session['supabase_access_token'] = sessao_auth.access_token
        if sessao_auth.refresh_token != refresh:
            session['supabase_refresh_token'] = sessao_auth.refresh_token

    else:
        cliente = novo_cliente_supabase()

    g._classeapp_supabase = cliente
    return cliente


class _SupabasePorRequisicao:
    """Compatibilidade com rotas que importam ``supabase`` diretamente."""

    def __getattr__(self, atributo):
        return getattr(cliente_supabase_requisicao(), atributo)


supabase = _SupabasePorRequisicao()
