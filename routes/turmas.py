import logging
# routes/turmas.py

from flask import Blueprint, jsonify, request
from flask_login import login_required, current_user
from utils import supabase
from modules.anos_letivos import campos_ano, filtros_turmas, validar_ano

turmas_bp = Blueprint('turmas_bp', __name__)


def verificar_dono_turma(turma_id):
    res, _ = supabase.table('turmas') \
        .select('id') \
        .eq('id', str(turma_id)) \
        .eq('user_id', current_user.id) \
        .execute()

    return len(res[1]) > 0


def verificar_dono_aluno(aluno_id):
    res, _ = supabase.table('alunos') \
        .select('id') \
        .eq('id', str(aluno_id)) \
        .eq('user_id', current_user.id) \
        .execute()

    return len(res[1]) > 0


def verificar_dono_disciplina(disciplina_id):
    if not disciplina_id:
        return True

    res, _ = supabase.table('disciplinas') \
        .select('id') \
        .eq('id', str(disciplina_id)) \
        .eq('user_id', current_user.id) \
        .execute()

    return len(res[1]) > 0


@turmas_bp.route('/turmas', methods=['GET'])
@login_required
def get_turmas():
    try:
        ano, situacao = filtros_turmas(request.args)
        consulta = supabase.table('turmas').select('*, disciplinas(id, nome, cor)').eq('user_id', current_user.id)
        if ano is not None:
            consulta = consulta.eq('ano_letivo', ano)
        if situacao != 'todas':
            consulta = consulta.eq('arquivada', situacao == 'arquivadas')
        data, _ = consulta.order('ano_letivo', desc=True).order('created_at', desc=True).execute()

        return jsonify(data[1])

    except ValueError as e:
        return jsonify({"error": str(e)}), 400
    except Exception as e:
        logging.getLogger('classeapp').warning('operation_failed route=%s type=%s', request.endpoint, type(e).__name__)
        return jsonify({"error": "Não foi possível concluir a operação. Tente novamente."}), 500


@turmas_bp.route('/turmas', methods=['POST'])
@login_required
def create_turma():
    try:
        dados = request.get_json()

        if not isinstance(dados, dict) or not isinstance(dados.get('nome'), str) or not dados['nome'].strip():
            return jsonify({"error": "O campo 'nome' é obrigatório."}), 400

        disciplina_id = dados.get('disciplina_id') or None

        if not verificar_dono_disciplina(disciplina_id):
            return jsonify({"error": "Disciplina inválida ou acesso negado."}), 403

        data, _ = supabase.table('turmas').insert({
            'nome': dados['nome'].strip(),
            'descricao': dados.get('descricao'),
            'disciplina_id': disciplina_id,
            'user_id': current_user.id,
            **campos_ano(dados, criar=True)
        }).execute()

        return jsonify(data[1][0]), 201

    except ValueError as e:
        return jsonify({"error": str(e)}), 400
    except Exception as e:
        logging.getLogger('classeapp').warning('operation_failed route=%s type=%s', request.endpoint, type(e).__name__)
        return jsonify({"error": "Não foi possível concluir a operação. Tente novamente."}), 500


@turmas_bp.route('/turmas/<uuid:turma_id>', methods=['GET'])
@login_required
def get_turma_detalhe(turma_id):
    try:
        # Não use .single(): quando uma turma deixa de existir ou não
        # pertence ao usuário, zero linhas devem resultar em 404, não PGRST116.
        data, _ = supabase.table('turmas') \
            .select('*, disciplinas(id, nome, cor)') \
            .eq('id', str(turma_id)) \
            .eq('user_id', current_user.id) \
            .limit(1) \
            .execute()

        registros = data[1] or []
        if not registros:
            return jsonify({"error": "Turma não encontrada ou acesso negado."}), 404

        return jsonify(registros[0])

    except Exception as e:
        logging.getLogger('classeapp').warning('operation_failed route=%s type=%s', request.endpoint, type(e).__name__)
        return jsonify({"error": "Não foi possível concluir a operação. Tente novamente."}), 500


@turmas_bp.route('/turmas/<uuid:turma_id>', methods=['PUT'])
@login_required
def update_turma(turma_id):
    try:
        dados = request.get_json()

        if not isinstance(dados, dict) or not isinstance(dados.get('nome'), str) or not dados['nome'].strip():
            return jsonify({"error": "O campo 'nome' é obrigatório."}), 400

        disciplina_id = dados.get('disciplina_id') or None

        if not verificar_dono_disciplina(disciplina_id):
            return jsonify({"error": "Disciplina inválida ou acesso negado."}), 403

        # Revisão opcional para clientes legados; obrigatória para futuras edições offline.
        revisao = dados.get('expected_revision')
        if revisao is not None and (type(revisao) is not int or revisao < 1):
            return jsonify({'error': 'Revisão inválida.'}), 400

        consulta = supabase.table('turmas').update({
            'nome': dados['nome'].strip(),
            'descricao': dados.get('descricao'),
            'disciplina_id': disciplina_id,
            **campos_ano(dados)
        }).eq('id', str(turma_id)).eq('user_id', current_user.id)
        if revisao is not None:
            consulta = consulta.eq('revision', revisao)
        data, _ = consulta.execute()

        if not data[1]:
            return jsonify({'error': 'Turma não encontrada ou alterada em outro dispositivo. Atualize os dados antes de salvar.', 'conflict': revisao is not None}), 409 if revisao is not None else 404

        return jsonify(data[1][0]), 200

    except ValueError as e:
        return jsonify({"error": str(e)}), 400
    except Exception as e:
        logging.getLogger('classeapp').warning('operation_failed route=%s type=%s', request.endpoint, type(e).__name__)
        return jsonify({"error": "Não foi possível concluir a operação. Tente novamente."}), 500


@turmas_bp.route('/turmas/<uuid:turma_id>/arquivamento', methods=['PATCH'])
@login_required
def arquivar_turma(turma_id):
    dados = request.get_json(silent=True)
    if not isinstance(dados, dict) or type(dados.get('arquivada')) is not bool:
        return jsonify({'error': 'Informe a situação de arquivamento.'}), 400
    revisao = dados.get('expected_revision')
    if type(revisao) is not int or revisao < 1:
        return jsonify({'error': 'Atualize a turma antes de alterar sua situação.'}), 400
    try:
        registros = (supabase.table('turmas').update({'arquivada': dados['arquivada']})
                     .eq('id', str(turma_id)).eq('user_id', current_user.id)
                     .eq('revision', revisao).execute().data or [])
        if not registros:
            return jsonify({'error': 'Turma indisponível ou alterada. Atualize a lista.', 'conflict': True}), 409
        return jsonify(registros[0])
    except Exception:
        return jsonify({'error': 'Não foi possível alterar a situação da turma.'}), 500


@turmas_bp.route('/turmas/<uuid:turma_id>/duplicar', methods=['POST'])
@login_required
def duplicar_turma(turma_id):
    dados = request.get_json(silent=True)
    if not isinstance(dados, dict) or not isinstance(dados.get('nome'), str) or not dados['nome'].strip():
        return jsonify({'error': 'Informe o nome da nova turma.'}), 400
    copiar = dados.get('copiar_alunos', False)
    if type(copiar) is not bool:
        return jsonify({'error': 'Opção de copiar alunos inválida.'}), 400
    try:
        ano = validar_ano(dados.get('ano_letivo'))
        if not verificar_dono_turma(turma_id):
            return jsonify({'error': 'Turma não encontrada ou acesso negado.'}), 404
        resultado = supabase.rpc('classeapp_duplicar_turma', {
            'p_turma_id': str(turma_id), 'p_nome': dados['nome'].strip(),
            'p_ano': ano, 'p_copiar_alunos': copiar
        }).execute().data
        return jsonify(resultado), 201
    except ValueError as e:
        return jsonify({'error': str(e)}), 400
    except Exception:
        return jsonify({'error': 'Não foi possível duplicar a turma. Confira as permissões e tente novamente.'}), 500


@turmas_bp.route('/turmas/<uuid:turma_id>', methods=['DELETE'])
@login_required
def delete_turma(turma_id):
    try:
        data, _ = supabase.table('turmas') \
            .delete() \
            .eq('id', str(turma_id)) \
            .eq('user_id', current_user.id) \
            .execute()

        if not data[1]:
            return jsonify({"error": "Turma não encontrada ou acesso negado."}), 404

        return jsonify({"message": "Turma excluída com sucesso."}), 200

    except Exception as e:
        logging.getLogger('classeapp').warning('operation_failed route=%s type=%s', request.endpoint, type(e).__name__)
        return jsonify({"error": "Não foi possível concluir a operação. Tente novamente."}), 500


@turmas_bp.route('/turmas/<uuid:turma_id>/alunos_vinculados', methods=['GET'])
@login_required
def get_alunos_da_turma(turma_id):
    try:
        if not verificar_dono_turma(turma_id):
            return jsonify({"error": "Acesso negado."}), 403

        data, _ = supabase.table('turmas_alunos') \
            .select('id, alunos(id, nome_completo, matricula)') \
            .eq('turma_id', str(turma_id)) \
            .execute()

        return jsonify(data[1])

    except Exception as e:
        logging.getLogger('classeapp').warning('operation_failed route=%s type=%s', request.endpoint, type(e).__name__)
        return jsonify({"error": "Não foi possível concluir a operação. Tente novamente."}), 500


@turmas_bp.route('/turmas/vincular_aluno', methods=['POST'])
@login_required
def vincular_aluno_turma():
    try:
        dados = request.get_json()

        turma_id = dados.get('turma_id')
        aluno_id = dados.get('aluno_id')

        if not turma_id or not aluno_id:
            return jsonify({"error": "Turma e aluno são obrigatórios."}), 400

        if not verificar_dono_turma(turma_id):
            return jsonify({"error": "Acesso negado à turma."}), 403

        if not verificar_dono_aluno(aluno_id):
            return jsonify({"error": "Acesso negado ao aluno."}), 403

        data, _ = supabase.table('turmas_alunos').insert({
            'turma_id': turma_id,
            'aluno_id': aluno_id
        }).execute()

        return jsonify(data[1][0]), 201

    except Exception as e:
        if 'violates unique constraint' in str(e):
            return jsonify({"error": "Este aluno já está nesta turma."}), 409

        logging.getLogger('classeapp').warning('operation_failed route=%s type=%s', request.endpoint, type(e).__name__)
        return jsonify({"error": "Não foi possível concluir a operação. Tente novamente."}), 500


@turmas_bp.route('/turmas/remover_aluno/<uuid:vinculo_id>', methods=['DELETE'])
@login_required
def remover_aluno_turma(vinculo_id):
    """Remove vínculo somente de turma pertencente ao professor autenticado."""
    try:
        # .single() gerava PGRST116 quando o vínculo já havia sido removido.
        vinculos = (supabase.table('turmas_alunos')
                    .select('id, turma_id')
                    .eq('id', str(vinculo_id))
                    .limit(1).execute().data or [])
        if not vinculos:
            return jsonify({'error': 'Vínculo não encontrado.'}), 404

        turma_id = vinculos[0]['turma_id']
        if not verificar_dono_turma(turma_id):
            return jsonify({'error': 'Acesso negado.'}), 403

        # Revalida o vínculo à turma na própria operação de exclusão.
        removidos = (supabase.table('turmas_alunos')
                     .delete()
                     .eq('id', str(vinculo_id))
                     .eq('turma_id', turma_id)
                     .execute().data or [])
        if not removidos:
            return jsonify({'error': 'Vínculo não encontrado.'}), 404
        return jsonify({'message': 'Aluno removido.'}), 200
    except Exception:
        return jsonify({'error': 'Não foi possível remover o vínculo.'}), 500
