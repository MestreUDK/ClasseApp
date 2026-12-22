from pathlib import Path
import importlib.util
from types import SimpleNamespace
import re

ROOT=Path(__file__).resolve().parents[1]

def test_paginas_compartilhadas_empacotadas(tmp_path):
    spec=importlib.util.spec_from_file_location('render_android',ROOT/'android/tools/render_local_pages.py')
    mod=importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    mod.render(tmp_path)
    java=(ROOT/'android/app/src/main/java/com/mestreudk/classeapp/MainActivity.java').read_text()
    gradle=(ROOT/'android/app/build.gradle').read_text()
    for nome in mod.PAGES:
        html=(tmp_path/(nome+'.html')).read_text()
        assert '{{' not in html and '{%' not in html
        assert '<script>' not in html and 'classeapp-csrf' not in html
        assert 'Dados neste dispositivo' in html and '2.3.4' in html
        assert '/web/'+nome in java
        for asset in re.findall(r'(?:src|href)="(/__classeapp_apk__/static/[^"]+)"',html):
            asset=asset.removeprefix('/__classeapp_apk__/')
            assert (ROOT/asset).is_file()
            assert '"'+('/'+asset)+'"' in java
            assert "'"+asset.removeprefix('static/')+"'" in gradle

def test_login_integrado_sem_token_no_json(monkeypatch):
    from app import app
    import routes.auth as auth
    def login(data):
        assert data['password']=='senha-exemplo'
        return SimpleNamespace(user=SimpleNamespace(id='id-exemplo-123',email='prof@example.invalid'),
              session=SimpleNamespace(access_token='access-exemplo',refresh_token='refresh-exemplo'))
    monkeypatch.setattr(auth,'novo_cliente_supabase',lambda:SimpleNamespace(auth=SimpleNamespace(sign_in_with_password=login)))
    with app.test_client() as client:
        client.get('/login')
        with client.session_transaction() as sess: csrf=sess['_classeapp_csrf']
        r=client.post('/login',data={'email':'prof@example.invalid','password':'senha-exemplo','_classeapp_csrf':csrf},
                      headers={'X-ClasseApp-Login':'1'})
        assert r.status_code==200
        assert r.json=={'ok':True,'usuario_id':'id-exemplo-123','email':'prof@example.invalid','destino':'/'}
        with client.session_transaction() as sess: assert sess['_user_id']=='id-exemplo-123'
        r=client.post('/login',data={'password':'errada'},headers={'X-ClasseApp-Login':'1'})
        assert r.status_code==403
