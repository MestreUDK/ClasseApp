from flask import Blueprint, jsonify, request
from flask_login import login_required, current_user
from utils import supabase
from modules.anos_letivos import filtros_turmas

dashboard_bp = Blueprint('dashboard_bp', __name__)

@dashboard_bp.route('/dashboard/stats', methods=['GET'])
@login_required
def get_dashboard_stats():
    try:
        ano, situacao = filtros_turmas(request.args)
        # Mantém o contrato legado para clientes que não enviam filtros.
        if not request.args:
            resultado = supabase.rpc('get_dashboard_stats', {'p_user_id': current_user.id}).execute().data
        else:
            resultado = supabase.rpc('classeapp_dashboard_ano', {'p_ano': ano, 'p_situacao': situacao}).execute().data
        return jsonify(resultado or {'total_alunos': 0, 'total_turmas': 0, 'media_presenca': 0})
    except ValueError as e:
        return jsonify({'error': str(e)}), 400
    except Exception:
        return jsonify({'error': 'Não foi possível carregar os indicadores.'}), 500
