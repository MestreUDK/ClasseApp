import logging
# routes/alunos.py

from flask import Blueprint, jsonify, request
from flask_login import login_required, current_user # <-- IMPORTAR
from utils import supabase
from uuid import UUID
from modules.aniversarios import validar_campos_aniversario

alunos_bp = Blueprint('alunos_bp', __name__)

# --- GET (Listar SEUS Alunos) ---
@alunos_bp.route('/alunos', methods=['GET'])
@login_required
def get_alunos():
    try:
        consulta = supabase.table('alunos').select('*').eq('user_id', current_user.id)
        ids = request.args.get('ids')
        if ids is not None:
            try:
                itens = ids.split(',')
                if not 1 <= len(itens) <= 100:
                    raise ValueError()
                itens = [str(UUID(item)) for item in itens]
            except (ValueError, TypeError):
                return jsonify({'error': 'Seleção de alunos inválida.'}), 400
            consulta = consulta.in_('id', itens)
        return jsonify(consulta.order('nome_completo', desc=False).execute().data or [])
    except Exception as e:
        logging.getLogger('classeapp').warning('operation_failed route=%s type=%s', request.endpoint, type(e).__name__)
        return jsonify({"error": "Não foi possível concluir a operação. Tente novamente."}), 500

# --- POST (Criar Aluno para VOCÊ) ---
@alunos_bp.route('/alunos', methods=['POST'])
@login_required
def create_aluno():
    try:
        dados = request.get_json()
        if not dados or 'nome_completo' not in dados:
            return jsonify({"error": "O campo 'nome_completo' é obrigatório."}), 400

        try:
            nascimento = validar_campos_aniversario(dados)
        except ValueError as exc:
            return jsonify({'error': str(exc)}), 400

        # Insere vinculando ao seu usuário
        data, count = supabase.table('alunos').insert({
            'nome_completo': dados.get('nome_completo'),
            'matricula': dados.get('matricula'),
            'telefone': dados.get('telefone'),
            'email': dados.get('email'),
            **nascimento,
            'detalhes': dados.get('detalhes'),               # <-- ADICIONADO
            'user_id': current_user.id # <-- VÍNCULO DE PROPRIEDADE
        }).execute()

        return jsonify(data[1][0]), 201

    except Exception as e:
        # Esse erro de constraint pode acontecer se você tentar cadastrar
        # a mesma matrícula que OUTRO professor já usou (se a matrícula for única globalmente).
        # Idealmente, a constraint no banco deveria ser (matricula, user_id), mas vamos manter simples.
        if 'violates unique constraint' in str(e):
             return jsonify({"error": "Esta matrícula já está cadastrada."}), 409
        logging.getLogger('classeapp').warning('operation_failed route=%s type=%s', request.endpoint, type(e).__name__)
        return jsonify({"error": "Não foi possível concluir a operação. Tente novamente."}), 500

# --- GET (Buscar UM aluno SEU) ---
@alunos_bp.route('/alunos/<uuid:aluno_id>', methods=['GET'])
@login_required
def get_aluno_by_id(aluno_id):
    try:
        # Uma cópia offline pode referenciar um registro que já foi excluído
        # ou que não pertence à sessão atual. .single() geraria PGRST116
        # quando a consulta retornasse zero linhas; tratamos isso como 404.
        data, _ = supabase.table('alunos')\
            .select('*')\
            .eq('id', str(aluno_id))\
            .eq('user_id', current_user.id)\
            .limit(1).execute()

        registros = data[1] or []
        if not registros:
            return jsonify({"error": "Aluno não encontrado ou acesso negado."}), 404

        return jsonify(registros[0])
    except Exception as e:
        logging.getLogger('classeapp').warning('operation_failed route=%s type=%s', request.endpoint, type(e).__name__)
        return jsonify({"error": "Não foi possível concluir a operação. Tente novamente."}), 500

# --- PUT (Atualizar UM aluno SEU) ---
@alunos_bp.route('/alunos/<uuid:aluno_id>', methods=['PUT'])
@login_required
def update_aluno(aluno_id):
    try:
        dados = request.get_json()
        if not dados or 'nome_completo' not in dados:
            return jsonify({"error": "O campo 'nome_completo' é obrigatório."}), 400

        # Clientes antigos podem não enviar o novo campo. Em uma edição
        # comum, preservar o aniversário parcial em vez de apagá-lo.
        nascimento = {}
        if 'aniversario_dia_mes' in dados or 'data_nascimento' in dados:
            try:
                nascimento = validar_campos_aniversario(dados)
                if 'aniversario_dia_mes' not in dados and not dados.get('data_nascimento'):
                    nascimento.pop('aniversario_dia_mes', None)
            except ValueError as exc:
                return jsonify({'error': str(exc)}), 400

        revisao = dados.get('expected_revision')
        if revisao is not None and (type(revisao) is not int or revisao < 1):
            return jsonify({'error': 'Revisão inválida.'}), 400

        consulta = supabase.table('alunos').update({
            'nome_completo': dados.get('nome_completo'),
            'matricula': dados.get('matricula'),
            'telefone': dados.get('telefone'),
            'email': dados.get('email'),
            **nascimento,
            'detalhes': dados.get('detalhes')                # <-- ADICIONADO
        }).eq('id', str(aluno_id)).eq('user_id', current_user.id)
        if revisao is not None:
            consulta = consulta.eq('revision', revisao)
        data, count = consulta.execute()

        if not data[1]:
            return jsonify({'error': 'Aluno não encontrado ou alterado em outro dispositivo. Atualize os dados antes de salvar.', 'conflict': revisao is not None}), 409 if revisao is not None else 404

        return jsonify(data[1][0]), 200

    except Exception as e:
        if 'violates unique constraint' in str(e):
             return jsonify({"error": "Esta matrícula já está cadastrada."}), 409
        logging.getLogger('classeapp').warning('operation_failed route=%s type=%s', request.endpoint, type(e).__name__)
        return jsonify({"error": "Não foi possível concluir a operação. Tente novamente."}), 500

# --- DELETE (Excluir UM aluno SEU) ---
@alunos_bp.route('/alunos/<uuid:aluno_id>', methods=['DELETE'])
@login_required
def delete_aluno(aluno_id):
    try:
        data, count = supabase.table('alunos')\
            .delete()\
            .eq('id', aluno_id)\
            .eq('user_id', current_user.id)\
            .execute()

        if count and count[1] == 0:
             return jsonify({"error": "Aluno não encontrado ou acesso negado."}), 404

        return jsonify({"message": "Aluno excluído com sucesso."}), 200

    except Exception as e:
        logging.getLogger('classeapp').warning('operation_failed route=%s type=%s', request.endpoint, type(e).__name__)
        return jsonify({"error": "Não foi possível concluir a operação. Tente novamente."}), 500