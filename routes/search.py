import logging
# routes/search.py

from flask import Blueprint, jsonify, request
from flask_login import login_required, current_user # <-- Importar
from utils import supabase 

search_bp = Blueprint('search_bp', __name__)

@search_bp.route('/search', methods=['GET'])
@login_required # <-- Bloqueia
def global_search():
    try:
        query = request.args.get('q')
        if not query or not 2 <= len(query) <= 200:
            return jsonify({"error": "Busca inválida."}), 400

        # 1. Busca ALUNOS (Passando o ID do usuário)
        data_alunos, count_alunos = supabase.rpc(
            'search_alunos_com_turmas',
            {
                'p_query': query, 
                'p_user_id': current_user.id # <-- Filtro de Segurança
            }
        ).execute()

        # Busca por dois filtros escalares; não interpolar texto do usuário na
        # gramática de filtros OR do PostgREST. Cada consulta mantém o dono.
        turmas = {}
        for campo in ('nome', 'descricao'):
            resposta = (supabase.table('turmas')
                        .select('id, nome, descricao, ano_letivo, arquivada')
                        .eq('user_id', current_user.id)
                        .ilike(campo, f'%{query}%')
                        .order('id').limit(10).execute())
            for turma in resposta.data or []:
                turmas[turma['id']] = turma

        return jsonify({
            "alunos": data_alunos[1],
            "turmas": list(turmas.values())[:10]
        })
        
    except Exception as e:
        logging.getLogger('classeapp').warning('operation_failed route=%s type=%s', request.endpoint, type(e).__name__)
        return jsonify({"error": "Não foi possível concluir a operação. Tente novamente."}), 500