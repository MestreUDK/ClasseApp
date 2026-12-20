"""Smoke tests da aplicação real e do contrato PWA, sem conexão ao Supabase."""
from pathlib import Path
import json
import re
import pytest

ROOT = Path(__file__).resolve().parents[1]


@pytest.fixture
def client(monkeypatch):
    # Nenhuma chave de produção é necessária. Os endpoints testados não usam o banco.
    monkeypatch.setenv('SECRET_KEY', 'chave-apenas-para-testes-nao-utilizar-em-producao')
    from app import app
    with app.test_client() as client:
        yield client


def test_health_sem_cache_e_sem_promessa_de_banco(client):
    r = client.get('/health')
    assert r.status_code == 200
    assert r.json['status'] == 'online'
    assert r.json['version'] == '2.2.34'
    assert r.json['database_checked'] is False
    assert r.headers['Cache-Control'] == 'no-store'


def test_shell_publico_versionado(client):
    r = client.get('/offline')
    assert r.status_code == 200
    assert 'Espaço offline · 2.2.34' in r.get_data(as_text=True)
    assert 'Set-Cookie' not in r.headers
    assert 'no-store' not in r.headers.get('Cache-Control', '')
    sw = client.get('/sw.js')
    assert sw.status_code == 200
    assert sw.headers['Cache-Control'] == 'no-cache'
    assert sw.data == (ROOT/'sw.js').read_bytes()
    assert sw.data == (ROOT/'static/sw.js').read_bytes()


def test_recursos_do_shell_estao_no_cache_essencial(client):
    sw = (ROOT/'sw.js').read_text()
    core = re.search(r'const CORE_FILES = \[(.*?)\];',sw,re.S).group(1)
    paths = set(re.findall(r"'(/static/[^']+)'",core))
    html = client.get('/offline').get_data(as_text=True)
    recursos = set(re.findall(r'(?:src|href)="(/static/[^"]+)"',html))
    assert recursos <= paths
    for path in paths:
        r = client.get(path)
        assert r.status_code == 200, path
        assert 'Set-Cookie' not in r.headers
        assert 'private' not in r.headers.get('Cache-Control','')


def test_rotas_reais_bloqueiam_visitantes(client):
    for path in ('/api/turmas','/api/alunos','/api/dashboard/stats','/api/notificacoes/resumo'):
        r = client.get(path)
        assert r.status_code == 401, path
        assert r.is_json and r.headers['Cache-Control'] == 'no-store'
    for path in ('/', '/configuracoes','/sincronizacao','/relatorios'):
        assert client.get(path).status_code == 302, path
    assert client.get('/login').headers['Cache-Control'] == 'no-store'


def test_manifesto_e_icones_validos(client):
    r = client.get('/static/manifest.json')
    assert r.status_code == 200
    manifest = json.loads(r.data)
    assert manifest['id'] == manifest['scope'] == manifest['start_url'] == '/'
    assert manifest['display'] == 'standalone'
    for icon in manifest['icons']:
        r = client.get(icon['src'])
        assert r.status_code == 200
        data = r.data
        assert data[:8] == bytes.fromhex('89504e470d0a1a0a')
        largura, altura = (int.from_bytes(data[i:i+4],'big') for i in (16,20))
        assert icon['sizes'] == f'{largura}x{altura}'
