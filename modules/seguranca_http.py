"""Proteção CSRF por sessão, inclusive para formulários de autenticação."""
from hmac import compare_digest
from secrets import token_urlsafe
from flask import jsonify, request, session, render_template_string
from flask_login import current_user


def token_csrf():
    token = session.get('_classeapp_csrf')
    if not token:
        token = session['_classeapp_csrf'] = token_urlsafe(32)
    return token


def verificar_csrf():
    if request.method in ('GET', 'HEAD', 'OPTIONS') or not request.endpoint:
        return None
    # APIs sem autenticação continuam devolvendo 401 pelo Flask-Login.
    if request.path.startswith('/api/') and not current_user.is_authenticated:
        return None
    esperado = session.get('_classeapp_csrf')
    recebido = request.headers.get('X-ClasseApp-CSRF') or request.form.get('_classeapp_csrf', '')
    if (esperado and recebido and recebido.isascii()
            and compare_digest(esperado, recebido)
            and request.headers.get('Sec-Fetch-Site') != 'cross-site'):
        return None
    mensagem = 'Verificação de segurança inválida. Atualize a página e tente novamente.'
    if request.path.startswith('/api/') or request.is_json:
        return jsonify(error=mensagem, code='csrf_invalid'), 403
    return render_template_string('<!doctype html><html lang="pt-BR"><meta charset="utf-8"><title>Solicitação inválida</title><p>{{ mensagem }}</p><a href="/">Voltar ao ClasseApp</a></html>', mensagem=mensagem), 403


def instalar_csrf(app):
    app.jinja_env.globals['classeapp_csrf'] = token_csrf
    app.before_request(verificar_csrf)
