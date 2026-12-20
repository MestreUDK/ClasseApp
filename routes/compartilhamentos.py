import logging
# routes/compartilhamentos.py

from datetime import datetime
from zoneinfo import ZoneInfo

from flask import Blueprint, jsonify, request
from flask_login import login_required, current_user

from utils import supabase

from modules.compartilhamentos.helpers import (
    codigo_valido,
    compartilhamento_expirado,
    gerar_codigo_compartilhamento,
    verificar_dono_turma
)

from modules.compartilhamentos.consultas import consultar_codigo
from modules.compartilhamentos.copia import CAMPOS, copiar_compartilhamento_turma

compartilhamentos_bp = Blueprint("compartilhamentos_bp", __name__)


def tratar_expiracao(expira_em):
    if not expira_em:
        return None

    data_local = datetime.strptime(
        expira_em,
        "%Y-%m-%dT%H:%M"
    )

    data_local = data_local.replace(
        tzinfo=ZoneInfo("America/Belem")
    )

    return data_local.isoformat()


def adicionar_estatisticas_copias(compartilhamentos):
    if not compartilhamentos:
        return []

    ids = [item["id"] for item in compartilhamentos]

    res, _ = supabase.table("compartilhamento_copias") \
        .select("compartilhamento_id, created_at") \
        .in_("compartilhamento_id", ids) \
        .execute()

    copias = res[1] or []

    mapa = {}

    for copia in copias:
        comp_id = copia.get("compartilhamento_id")

        if comp_id not in mapa:
            mapa[comp_id] = {
                "total_copias": 0,
                "ultima_copia_em": None
            }

        mapa[comp_id]["total_copias"] += 1

        created_at = copia.get("created_at")

        if created_at:
            atual = mapa[comp_id]["ultima_copia_em"]

            if not atual or created_at > atual:
                mapa[comp_id]["ultima_copia_em"] = created_at

    for item in compartilhamentos:
        stats = mapa.get(item["id"], {
            "total_copias": 0,
            "ultima_copia_em": None
        })

        item["total_copias"] = stats["total_copias"]
        item["ultima_copia_em"] = stats["ultima_copia_em"]

    return compartilhamentos


def opcoes_do_dono(dados):
    if not isinstance(dados, dict) or any(
        not isinstance(dados.get(campo), bool) for campo in (*CAMPOS, 'permite_copia')
    ) or 'expira_em' not in dados:
        raise ValueError
    prazo = dados['expira_em']
    if prazo is not None and not isinstance(prazo, str):
        raise ValueError
    return {**{campo: dados[campo] for campo in (*CAMPOS, 'permite_copia')},
            'expira_em': tratar_expiracao(prazo)}


@compartilhamentos_bp.route("/compartilhamentos/turma/<uuid:turma_id>", methods=["POST"])
@login_required
def criar_compartilhamento_turma(turma_id):
    try:
        if not verificar_dono_turma(turma_id, current_user.id):
            return jsonify({"error": "Acesso negado."}), 403

        try:
            opcoes = opcoes_do_dono(request.get_json(silent=True))
        except ValueError:
            return jsonify(error="Confira as permissões e a validade do código."), 400

        codigo = gerar_codigo_compartilhamento()
        compartilhamento = {
            **opcoes,
            "codigo": codigo,
            "dono_id": current_user.id,
            "tipo": "turma",
            "recurso_id": str(turma_id),
            "permissao": "visualizar",
            "ativo": True
        }

        res, _ = supabase.table("compartilhamentos") \
            .insert(compartilhamento) \
            .execute()

        return jsonify({
            "message": "Compartilhamento criado.",
            "codigo": codigo,
            "dados": res[1][0]
        }), 201

    except Exception as e:
        logging.getLogger('classeapp').warning('operation_failed route=%s type=%s', request.endpoint, type(e).__name__)
        return jsonify({"error": "Não foi possível concluir a operação. Tente novamente."}), 500


@compartilhamentos_bp.route("/compartilhamentos", methods=["GET"])
@login_required
def listar_compartilhamentos():
    try:
        res, _ = supabase.table("compartilhamentos") \
            .select("*") \
            .eq("dono_id", current_user.id) \
            .order("created_at", desc=True) \
            .execute()

        compartilhamentos = res[1] or []

        # Mantém os registros expirados para o proprietário poder renová-los.
        for item in compartilhamentos:
            item["expirado"] = compartilhamento_expirado(item)

        compartilhamentos_com_stats = adicionar_estatisticas_copias(
            compartilhamentos
        )

        return jsonify(compartilhamentos_com_stats)

    except Exception as e:
        logging.getLogger('classeapp').warning('operation_failed route=%s type=%s', request.endpoint, type(e).__name__)
        return jsonify({"error": "Não foi possível concluir a operação. Tente novamente."}), 500


@compartilhamentos_bp.route("/compartilhamentos/<uuid:comp_id>", methods=["PUT"])
@login_required
def editar_compartilhamento(comp_id):
    try:
        try:
            atualizacao = opcoes_do_dono(request.get_json(silent=True))
        except ValueError:
            return jsonify(error="Confira as permissões e a validade do código."), 400

        res, _ = supabase.table("compartilhamentos") \
            .update(atualizacao) \
            .eq("id", str(comp_id)) \
            .eq("dono_id", current_user.id) \
            .eq("ativo", True) \
            .execute()

        if not res[1]:
            return jsonify({"error": "Compartilhamento não encontrado ou acesso negado."}), 404

        return jsonify({
            "message": "Compartilhamento atualizado.",
            "dados": res[1][0]
        })

    except Exception as e:
        logging.getLogger('classeapp').warning('operation_failed route=%s type=%s', request.endpoint, type(e).__name__)
        return jsonify({"error": "Não foi possível concluir a operação. Tente novamente."}), 500


@compartilhamentos_bp.route("/compartilhamentos/<uuid:comp_id>/reativar", methods=["POST"])
@login_required
def reativar_compartilhamento(comp_id):
    try:
        dados = request.get_json(silent=True) or {}
        if "expira_em" not in dados:
            return jsonify({"error": "Informe uma nova validade ou envie null para não expirar."}), 400

        expira_em = tratar_expiracao(dados.get("expira_em") or None)
        if expira_em and datetime.fromisoformat(expira_em) <= datetime.now(ZoneInfo("America/Belem")):
            return jsonify({"error": "A nova validade deve ser futura."}), 400

        consulta, _ = supabase.table("compartilhamentos") \
            .select("id, recurso_id, tipo, ativo") \
            .eq("id", str(comp_id)) \
            .eq("dono_id", current_user.id) \
            .eq("ativo", True) \
            .execute()
        if not consulta[1]:
            return jsonify({"error": "Compartilhamento não encontrado ou desativado."}), 404

        registro = consulta[1][0]
        if registro.get("tipo") != "turma" or not verificar_dono_turma(registro["recurso_id"], current_user.id):
            return jsonify({"error": "Acesso à turma não autorizado."}), 403

        res, _ = supabase.table("compartilhamentos") \
            .update({"expira_em": expira_em}) \
            .eq("id", str(comp_id)) \
            .eq("dono_id", current_user.id) \
            .eq("ativo", True) \
            .execute()
        if not res[1]:
            return jsonify({"error": "Não foi possível reativar."}), 404
        return jsonify({"message": "Compartilhamento reativado.", "dados": res[1][0]})
    except ValueError:
        return jsonify({"error": "Formato de data inválido."}), 400
    except Exception as e:
        logging.getLogger('classeapp').warning('operation_failed route=%s type=%s', request.endpoint, type(e).__name__)
        return jsonify({"error": "Não foi possível concluir a operação. Tente novamente."}), 500


@compartilhamentos_bp.route("/compartilhamentos/<uuid:comp_id>/desativar", methods=["POST"])
@login_required
def desativar_compartilhamento(comp_id):
    try:
        res, _ = supabase.table("compartilhamentos") \
            .update({"ativo": False}) \
            .eq("id", str(comp_id)) \
            .eq("dono_id", current_user.id) \
            .execute()

        if not res[1]:
            return jsonify({"error": "Compartilhamento não encontrado."}), 404

        return jsonify({"message": "Compartilhamento desativado."})

    except Exception as e:
        logging.getLogger('classeapp').warning('operation_failed route=%s type=%s', request.endpoint, type(e).__name__)
        return jsonify({"error": "Não foi possível concluir a operação. Tente novamente."}), 500


@compartilhamentos_bp.route("/compartilhamentos/<uuid:comp_id>", methods=["DELETE"])
@login_required
def excluir_compartilhamento_definitivamente(comp_id):
    """Exclui o link e seu histórico, sem apagar turmas copiadas."""
    try:
        # A limpeza do histórico ocorre no mesmo DELETE por trigger.
        resultado = (supabase.table("compartilhamentos").delete()
                     .eq("id", str(comp_id)).eq("dono_id", current_user.id).execute())
        if not resultado.data:
            return jsonify(error="Compartilhamento não encontrado ou acesso negado."), 404
        return jsonify(message="Compartilhamento e histórico excluídos definitivamente.")
    except Exception as e:
        logging.getLogger('classeapp').warning('operation_failed route=%s type=%s', request.endpoint, type(e).__name__)
        return jsonify({"error": "Não foi possível concluir a operação. Tente novamente."}), 500


ERROS_CODIGO = {
    'indisponivel': ('Código inválido, inativo ou expirado.', 404),
    'copia_negada': ('Este compartilhamento não permite cópia para sua conta.', 403),
    'selecao': ('Seleção inválida. Atualize a página e escolha os dados novamente.', 400),
    'sem_permissao': ('Dados sem autorização. Atualize a página para conferir as permissões.', 403),
    'dependencia': ('Para copiar notas ou frequência, selecione também os alunos.', 400),
    'historico': ('Não foi possível localizar a cópia anterior. Solicite um novo código.', 409),
}


def erro_codigo(chave):
    mensagem, status = ERROS_CODIGO[chave]
    return jsonify(error=mensagem), status


def falha_compartilhamento(exc):
    logging.getLogger('classeapp').warning('operation_failed route=%s type=%s',
                                           request.endpoint, type(exc).__name__)
    return jsonify(error='Compartilhamento indisponível no momento. Tente novamente.'), 503


@compartilhamentos_bp.route("/compartilhamentos/codigo/<codigo>", methods=["GET"])
@login_required
def visualizar_compartilhamento(codigo):
    if not codigo_valido(codigo):
        return erro_codigo('indisponivel')
    try:
        dados = consultar_codigo(codigo.upper())
        if 'erro' in dados:
            return erro_codigo(dados['erro'])
        return jsonify(dados)
    except Exception as exc:
        return falha_compartilhamento(exc)


@compartilhamentos_bp.route("/compartilhamentos/codigo/<codigo>/copiar", methods=["POST"])
@login_required
def copiar_compartilhamento_para_minha_conta(codigo):
    if not codigo_valido(codigo):
        return erro_codigo('indisponivel')
    dados = request.get_json(silent=True)
    if not isinstance(dados, dict) or set(dados) != {'selecionar'}:
        return erro_codigo('selecao')
    try:
        copia = copiar_compartilhamento_turma(codigo.upper(), dados['selecionar'])
        if 'erro' in copia:
            return erro_codigo(copia['erro'])
        existente = copia['ja_existia']
        mensagem = ('Você já copiou esta turma anteriormente.' if existente
                    else 'Turma copiada com sucesso.')
        return jsonify(message=mensagem, turma_id=copia['turma_id'],
                       ja_existia=existente), 200 if existente else 201
    except Exception as exc:
        return falha_compartilhamento(exc)


@compartilhamentos_bp.route("/compartilhamentos/<uuid:comp_id>/copias", methods=["GET"])
@login_required
def listar_copias_compartilhamento(comp_id):
    try:
        res, _ = supabase.table("compartilhamento_copias") \
            .select("created_at") \
            .eq("compartilhamento_id", str(comp_id)) \
            .eq("dono_id", current_user.id) \
            .order("created_at", desc=True) \
            .execute()

        return jsonify(res[1] or [])

    except Exception as e:
        logging.getLogger('classeapp').warning('operation_failed route=%s type=%s', request.endpoint, type(e).__name__)
        return jsonify({"error": "Não foi possível concluir a operação. Tente novamente."}), 500
