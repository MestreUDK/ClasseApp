# routes/pages.py

from flask import Blueprint, render_template, request, send_from_directory, jsonify, make_response, current_app
from flask_login import login_required # <-- IMPORTAR
import os
from modules.aniversarios import data_hoje_escola

pages_bp = Blueprint('pages_bp', __name__)

@pages_bp.route('/')
@login_required # <-- BLOQUEIA A HOME
def home():
    return render_template('index.html', ano_atual=data_hoje_escola().year)

@pages_bp.route('/alunos')
@login_required
def page_alunos():
    return render_template('alunos.html')

@pages_bp.route('/turma/<uuid:turma_id>')
@login_required
def page_turma_detalhe(turma_id):
    return render_template('turma_detalhe.html', turma_id=turma_id)

@pages_bp.route('/turma/<uuid:turma_id>/frequencia')
@login_required
def page_frequencia(turma_id):
    return render_template('frequencia.html')

@pages_bp.route('/aluno/editar/<uuid:aluno_id>')
@login_required
def page_editar_aluno(aluno_id):
    return render_template('editar_aluno.html')

@pages_bp.route('/turma/editar/<uuid:turma_id>')
@login_required
def page_editar_turma(turma_id):
    return render_template('editar_turma.html')

@pages_bp.route('/search')
@login_required
def page_search_results():
    query = request.args.get('q', '')
    return render_template('search.html', query=query)

@pages_bp.route('/disciplinas')
@login_required
def page_disciplinas():
    return render_template('disciplinas.html')

@pages_bp.route('/turma/<uuid:turma_id>/compartilhar')
@login_required
def page_compartilhar_turma(turma_id):
    return render_template('compartilhar.html')

@pages_bp.route('/compartilhado')
@login_required
def page_compartilhado():
    return render_template('compartilhado.html')

@pages_bp.route('/compartilhado/<codigo>')
@login_required
def page_visualizar_compartilhado(codigo):
    return render_template('visualizar_compartilhado.html', codigo=codigo)

# --- ROTAS PÚBLICAS ---

@pages_bp.route('/demonstracao')
def page_demonstracao():
    """Apresenta um ambiente público isolado com dados inteiramente fictícios."""
    response = make_response(render_template('demonstracao.html'))
    response.headers['Cache-Control'] = 'no-store, private'
    response.headers['X-Robots-Tag'] = 'noindex, nofollow'
    return response


@pages_bp.route('/offline')
def page_offline():
    return render_template('offline.html')

@pages_bp.route('/sw.js')
def serve_sw():
    static_dir = os.path.join(pages_bp.root_path, '..', 'static')
    response = send_from_directory(static_dir, 'sw.js', max_age=0)
    response.headers['Cache-Control'] = 'no-cache'
    return response

@pages_bp.route('/.well-known/assetlinks.json')
def android_assetlinks():
    """Associação pública Android: arquivo gerado do APK realmente assinado."""
    return send_from_directory(current_app.static_folder, 'assetlinks.json',
                               mimetype='application/json', max_age=0)


@pages_bp.route('/health')
def health_check():
    response = jsonify({"status": "online", "message": "ClasseApp is running",
                        "version": current_app.config["VERSION"],
                        "database_checked": False})
    response.headers["Cache-Control"] = "no-store"
    return response

# --- ESTATÍSTICA, DIÁRIO E RELATÓRIOS (PROTEGIDAS) ---

@pages_bp.route('/turma/<uuid:turma_id>/estatisticas')
@login_required
def page_estatisticas(turma_id):
    return render_template('estatisticas.html')

@pages_bp.route('/diario')
@login_required
def page_diario():
    return render_template('diario.html')

@pages_bp.route('/relatorios')
@login_required
def page_relatorios():
    return render_template('relatorios.html')

# --- NOTAS ---
@pages_bp.route('/turma/<uuid:turma_id>/avaliacoes')
@login_required
def page_avaliacoes(turma_id):
    return render_template('avaliacoes.html')

@pages_bp.route('/avaliacao/<uuid:avaliacao_id>/lancamento')
@login_required
def page_lancamento_notas(avaliacao_id):
    return render_template('lancamento_notas.html')
