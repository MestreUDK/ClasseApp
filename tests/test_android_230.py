"""Verificações locais do contrato Android; não exigem SDK nem chaves reais."""
from pathlib import Path
import importlib.util
import json
import re
import xml.etree.ElementTree as ET

import pytest

ROOT = Path(__file__).resolve().parents[1]
ANDROID = ROOT / 'android'
PACKAGE = 'com.mestreudk.classeapp'
ORIGIN = 'https://classeapp.discloud.app'
NS = '{http://schemas.android.com/apk/res/android}'


def carregar_gerador():
    spec = importlib.util.spec_from_file_location(
        'assetlinks_android', ANDROID / 'tools/generate_assetlinks.py')
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def test_identidade_app_e_origem_declarada():
    gradle = (ANDROID/'app/build.gradle').read_text()
    assert f"applicationId '{PACKAGE}'" in gradle
    assert "versionName '2.3.3'" in gradle
    manifest = ET.parse(ANDROID/'app/src/main/AndroidManifest.xml').getroot()
    app = manifest.find('application')
    assert app.get(NS+'allowBackup') == 'false'
    permissions = {el.get(NS+'name') for el in manifest.findall('uses-permission')}
    assert permissions == {'android.permission.INTERNET', 'android.permission.ACCESS_NETWORK_STATE'}
    assert app.get(NS+'usesCleartextTraffic') == 'false'
    launcher = app.find('activity')
    assert launcher.get(NS+'name') == '.MainActivity'
    assert launcher.find("./intent-filter/action").get(NS+'name') == 'android.intent.action.MAIN'
    java = (ANDROID/'app/src/main/java/com/mestreudk/classeapp/MainActivity.java').read_text()
    assert 'HOST = "classeapp.discloud.app"' in java
    assert 'setAllowFileAccess(false)' in java and 'setAllowContentAccess(false)' in java
    assert 'MIXED_CONTENT_NEVER_ALLOW' in java
    assert 'setAcceptThirdPartyCookies(web,false)' in java
    assert 'ServiceWorkerController.getInstance()' in java
    assert 'return offline ? unavailable() : null' in java
    assert 'versionCode 20304' in gradle


def test_shell_apk_empacota_todos_os_recursos():
    gradle = (ANDROID/'app/build.gradle').read_text()
    java = (ANDROID/'app/src/main/java/com/mestreudk/classeapp/MainActivity.java').read_text()
    html = (ROOT/'templates/offline.html').read_text()
    recursos = set(re.findall(r'(?:src|href)="(/static/[^"]+)"', html))
    assert recursos
    for recurso in recursos:
        assert (ROOT/recurso.lstrip('/')).is_file()
        assert f"'{recurso.removeprefix('/static/')}'" in gradle
        assert f'"{recurso}"' in java
    assert "/__classeapp_apk__/static/" in gradle
    assert "connect-src 'none'" in java
    assert 'prefer_local' in java


def test_gerar_associacao_do_certificado():
    mod = carregar_gerador()
    dig = '0123456789abcdef'*4
    a = mod.gerar_assetlinks('Signer #1 certificate SHA-256 digest: '+dig+'\n')
    target = a[0]['target']
    assert target['package_name'] == PACKAGE
    fp = target['sha256_cert_fingerprints'][0]
    assert fp.replace(':','') == dig.upper()
    assert re.fullmatch(r'(?:[0-9A-F]{2}:){31}[0-9A-F]{2}', fp)


def test_gerador_recusa_relatorio_invalido_e_multiplas_chaves():
    mod = carregar_gerador()
    with pytest.raises(ValueError):
        mod.gerar_assetlinks('Sem certificado válido')
    dig = 'ab'*32
    with pytest.raises(ValueError):
        mod.gerar_assetlinks(f'Signer #1 certificate SHA-256 digest: {dig}\nSigner #2 certificate SHA-256 digest: {dig}\n')


def test_rota_publica_assetlinks(monkeypatch, tmp_path):
    monkeypatch.setenv('SECRET_KEY','chave-apenas-para-teste')
    from app import app
    monkeypatch.setattr(app, 'static_folder', str(tmp_path))
    mod = carregar_gerador()
    dados = mod.gerar_assetlinks('Signer #1 certificate SHA-256 digest: '+'ab'*32+'\n')
    with app.test_client() as client:
        r = client.get('/.well-known/assetlinks.json')
        assert r.status_code == 404
        (tmp_path/'assetlinks.json').write_text(json.dumps(dados),encoding='utf-8')
        r = client.get('/.well-known/assetlinks.json')
        assert r.status_code == 200 and r.is_json
        assert r.json == dados
        assert 'Set-Cookie' not in r.headers


def test_workflow_assina_so_na_etapa_separada():
    source = (ROOT/'.github/workflows/android-apk.yml').read_text()
    assert 'workflow_dispatch:' in source
    assert 'contents: read' in source and 'persist-credentials: false' in source
    assert 'github.event.repository.default_branch' in source
    compilacao, assinatura = source.split('      - name: Assinar, verificar',1)
    assert 'secrets.' not in compilacao
    for segredo in ('CLASSEAPP_KEYSTORE_BASE64','CLASSEAPP_KEYSTORE_PASSWORD','CLASSEAPP_KEY_ALIAS','CLASSEAPP_KEY_PASSWORD'):
        assert f'secrets.{segredo}' in assinatura
    assert 'apksigner" verify' in assinatura and 'generate_assetlinks.py' in assinatura
    assert 'android-dist/assetlinks.json' in assinatura
