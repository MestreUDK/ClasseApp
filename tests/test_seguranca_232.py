"""Testes isolados de segurança sem credenciais do banco."""
from pathlib import Path
from types import SimpleNamespace
from hmac import compare_digest
from secrets import token_urlsafe
from test_auditoria_http import carregar_funcao
import ast
import pytest

ROOT = Path(__file__).resolve().parents[1]

@pytest.mark.parametrize('method,path,logged,token,site,status', [
    ('GET','/api/notas',True,'','cross-site',None),
    ('POST','/api/notas',True,'','same-origin',403),
    ('POST','/api/notas',True,'errado','same-origin',403),
    ('PUT','/api/notas',True,'segredo','same-origin',None),
    ('PATCH','/api/notas',True,'segredo','cross-site',403),
    ('DELETE','/api/notas',True,'é','same-origin',403),
    ('POST','/api/notas',False,'','same-origin',None),
    ('POST','/login',False,'','same-origin',403),
    ('POST','/login',False,'segredo','same-origin',None),
    ('POST','/logout',True,'segredo','same-origin',None),
    ('POST','/redefinir-senha',False,'','same-origin',403),
])
def test_csrf(method,path,logged,token,site,status):
    req=SimpleNamespace(method=method,path=path,endpoint='route',is_json=path.startswith('/api/') or path=='/redefinir-senha',headers={'Sec-Fetch-Site':site},form={})
    if path.startswith('/api/') or path=='/redefinir-senha':
        req.headers['X-ClasseApp-CSRF']=token
    else:
        req.form['_classeapp_csrf']=token
    fn=carregar_funcao('modules/seguranca_http.py','verificar_csrf',dict(request=req,session={'_classeapp_csrf':'segredo'},current_user=SimpleNamespace(is_authenticated=logged),compare_digest=compare_digest,jsonify=lambda **kw:kw,render_template_string=lambda *a,**kw:kw))
    result=fn()
    assert (result[1] if result else None)==status


def test_token_independente_por_sessao():
    sess={}
    fn=carregar_funcao('modules/seguranca_http.py','token_csrf',dict(session=sess,token_urlsafe=token_urlsafe))
    token=fn()
    assert fn()==token and len(token)>=32
    sess.clear()
    assert fn()!=token


def test_rotas_api_protegidas_e_logout_post():
    for p in (ROOT/'routes').glob('*.py'):
        if p.stem in ('auth','pages','perfil','__init__'):
            continue
        for f in ast.parse(p.read_text()).body:
            if isinstance(f,ast.FunctionDef) and any(isinstance(d,ast.Call) and isinstance(d.func,ast.Attribute) and d.func.attr=='route' for d in f.decorator_list):
                assert any(isinstance(d,ast.Name) and d.id=='login_required' for d in f.decorator_list), (p.name,f.name)
    assert "@auth_bp.route('/logout', methods=['POST'])" in (ROOT/'routes/auth.py').read_text()
    assert 'id="form-logout" method="POST"' in (ROOT/'templates/perfil.html').read_text()


def test_cache_publico_sem_respostas_privadas():
    for name in ('sw.js','static/sw.js'):
        sw=(ROOT/name).read_text()
        assert 'private|no-store' in sw
        assert "url.pathname.startsWith('/api/')" in sw


def test_log_nao_inclui_url_ou_credenciais():
    config=(ROOT/'gunicorn_conf.py').read_text()
    assert all(atom not in config for atom in ('%(r)s','%(q)s','%(U)s','%(f)s','%(h)s'))
