# modules/compartilhamentos/helpers.py

import secrets
import string
from datetime import datetime, timezone

from utils import supabase


def gerar_codigo_compartilhamento():
    caracteres = string.ascii_uppercase + string.digits
    return "".join(secrets.choice(caracteres) for _ in range(16))


def codigo_valido(codigo):
    return (isinstance(codigo, str) and 8 <= len(codigo) <= 64
            and codigo.isascii() and codigo.isalnum())


def verificar_dono_turma(turma_id, user_id):
    res, _ = supabase.table("turmas") \
        .select("id") \
        .eq("id", str(turma_id)) \
        .eq("user_id", user_id) \
        .execute()

    return len(res[1]) > 0


def compartilhamento_expirado(compartilhamento):
    expira_em = compartilhamento.get("expira_em")

    if not expira_em:
        return False

    try:
        expira_em_limpo = expira_em.replace("Z", "+00:00")
        data_expiracao = datetime.fromisoformat(expira_em_limpo)

        if data_expiracao.tzinfo is None:
            data_expiracao = data_expiracao.replace(tzinfo=timezone.utc)

        return data_expiracao <= datetime.now(timezone.utc)

    except Exception:
        return True
