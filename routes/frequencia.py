import logging
# routes/frequencia.py

from flask import Blueprint, jsonify, request
from flask_login import login_required, current_user # <-- Importar
from utils import supabase
from modules.revisoes import salvar_versionado 

frequencia_bp = Blueprint('frequencia_bp', __name__)

# Função auxiliar para verificar dono da turma
def verificar_dono_turma(turma_id):
    res, _ = supabase.table('turmas').select('id').eq('id', turma_id).eq('user_id', current_user.id).execute()
    return len(res[1]) > 0

@frequencia_bp.route('/frequencia', methods=['GET'])
@login_required
def get_frequencia():
    try:
        turma_id = request.args.get('turma_id')
        data = request.args.get('data')

        if not turma_id or not data: return jsonify({"error": "Faltam dados."}), 400

        # Verifica segurança
        if not verificar_dono_turma(turma_id): return jsonify({"error": "Acesso negado."}), 403

        data, count = supabase.table('frequencia') \
            .select('aluno_id, presente, revision, updated_at') \
            .eq('turma_id', turma_id) \
            .eq('data', data) \
            .execute()

        return jsonify(data[1])
    except Exception as e:
        logging.getLogger('classeapp').warning('operation_failed route=%s type=%s', request.endpoint, type(e).__name__)
        return jsonify({"error": "Não foi possível concluir a operação. Tente novamente."}), 500

@frequencia_bp.route('/frequencia', methods=['POST'])
@login_required
def set_frequencia():
    try:
        dados = request.get_json()
        turma_id = dados.get('turma_id')

        # Verifica segurança antes de salvar
        if not verificar_dono_turma(turma_id): return jsonify({"error": "Acesso negado."}), 403

        aluno_id = dados.get('aluno_id')
        if not aluno_id or not dados.get('data') or not isinstance(dados.get('presente'), bool):
            return jsonify({"error": "Dados de frequência inválidos."}), 400
        vinculo = (supabase.table('turmas_alunos').select('aluno_id')
                   .eq('turma_id', turma_id).eq('aluno_id', aluno_id)
                   .limit(1).execute().data or [])
        if not vinculo:
            return jsonify({"error": "Aluno não pertence à turma."}), 403
        resultado, status = salvar_versionado('frequencia',
            {'turma_id': turma_id, 'aluno_id': aluno_id, 'data': dados['data']},
            {'presente': dados['presente']}, dados.get('revision'))
        return jsonify(resultado), status
    except Exception as e:
        logging.getLogger('classeapp').warning('operation_failed route=%s type=%s', request.endpoint, type(e).__name__)
        return jsonify({"error": "Não foi possível concluir a operação. Tente novamente."}), 500

@frequencia_bp.route('/turma/<uuid:turma_id>/datas_chamada', methods=['GET'])
@login_required
def get_datas_chamada(turma_id):
    try:
        # Verifica segurança
        if not verificar_dono_turma(turma_id): return jsonify({"error": "Acesso negado."}), 403

        data, count = supabase.rpc('get_datas_unicas', {'p_turma_id': str(turma_id)}).execute()
        return jsonify(data[1])
    except Exception as e:
        logging.getLogger('classeapp').warning('operation_failed route=%s type=%s', request.endpoint, type(e).__name__)
        return jsonify({"error": "Não foi possível concluir a operação. Tente novamente."}), 500

# ==========================================
# --- NOVO: APAGAR FREQUÊNCIA DO DIA ---
# ==========================================
@frequencia_bp.route('/frequencia/dia', methods=['DELETE'])
@login_required
def delete_frequencia_dia():
    try:
        dados = request.get_json()
        turma_id = dados.get('turma_id')
        data = dados.get('data')
        
        if not verificar_dono_turma(turma_id): 
            return jsonify({"error": "Acesso negado."}), 403

        # Apaga todos os registros daquela turma naquela data
        res, count = supabase.table('frequencia') \
            .delete() \
            .eq('turma_id', turma_id) \
            .eq('data', data) \
            .execute()

        return jsonify({"message": "Frequência apagada com sucesso."}), 200
    except Exception as e:
        logging.getLogger('classeapp').warning('operation_failed route=%s type=%s', request.endpoint, type(e).__name__)
        return jsonify({"error": "Não foi possível concluir a operação. Tente novamente."}), 500

@frequencia_bp.route('/turma/<uuid:turma_id>/frequencias_ano', methods=['GET'])
@login_required
def get_frequencias_ano(turma_id):
    """Exporta chamadas do ano para consulta offline, somente ao dono da turma.

    Paginamos para não perder registros quando o ano ultrapassar 1.000 chamadas.
    A resposta nunca é armazenada em cache pelo Service Worker.
    """
    try:
        ano = int(request.args.get('ano', '0'))
        if not 2000 <= ano <= 2100:
            return jsonify({'error': 'Ano letivo inválido.'}), 400
        if not verificar_dono_turma(turma_id):
            return jsonify({'error': 'Acesso negado.'}), 403
        consulta = (supabase.table('frequencia')
                    .select('turma_id, aluno_id, data, presente, revision, updated_at')
                    .eq('turma_id', str(turma_id))
                    .gte('data', f'{ano}-01-01')
                    .lte('data', f'{ano}-12-31')
                    .order('data', desc=False)
                    .order('aluno_id', desc=False))
        # Novo formato paginado: mantém o endpoint legado para clientes antigos.
        if 'offset' in request.args or 'limite' in request.args:
            offset = int(request.args.get('offset', '0'))
            limite = int(request.args.get('limite', '500'))
            if not 0 <= offset <= 100000 or not 1 <= limite <= 500:
                return jsonify({'error': 'Paginação inválida.'}), 400
            parte = consulta.range(offset, offset + limite).execute().data or []
            if len(parte) > limite and offset + limite >= 100000:
                return jsonify({'error': 'Número de chamadas excedeu o limite de exportação.'}), 413
            return jsonify({'registros': parte[:limite],
                            'proximo_offset': offset + limite if len(parte) > limite else None})
        registros = []
        pagina = 1000
        for inicio in range(0, 100001, pagina):
            parte = consulta.range(inicio, inicio + pagina - 1).execute().data or []
            registros.extend(parte)
            if len(parte) < pagina:
                return jsonify(registros)
        return jsonify({'error': 'Número de chamadas excedeu o limite de exportação.'}), 413
    except (TypeError, ValueError):
        return jsonify({'error': 'Ano letivo inválido.'}), 400
    except Exception:
        return jsonify({'error': 'Não foi possível carregar a frequência anual.'}), 500
