"""Contratos das rotas de compartilhamento, sem conexão com o Supabase."""

from types import SimpleNamespace
from unittest.mock import Mock

import pytest
from flask import Flask
from flask_login import LoginManager

from modules.compartilhamentos import consultas, copia, helpers
from routes.compartilhamentos import compartilhamentos_bp, opcoes_do_dono

URL = '/api/compartilhamentos/codigo/abcd1234'


@pytest.fixture
def api(monkeypatch):
    app = Flask(__name__)
    app.config.update(TESTING=True, LOGIN_DISABLED=True)
    LoginManager(app)
    app.register_blueprint(compartilhamentos_bp, url_prefix='/api')
    cliente = Mock(spec=['rpc'])
    for modulo in (consultas, copia):
        monkeypatch.setattr(modulo, 'supabase', cliente)
    return app.test_client(), cliente.rpc


def test_formato():
    assert len(helpers.gerar_codigo_compartilhamento()) == 16
    assert helpers.codigo_valido('abcd1234')
    for valor in ['1', 'áBC12345', '../123456', 'Z' * 65, None]:
        assert not helpers.codigo_valido(valor)


def test_validar_opcoes():
    campos = dict.fromkeys(copia.CAMPOS, False)
    campos.update(permite_copia=False, expira_em='2027-02-01T12:30')
    assert opcoes_do_dono(campos)['expira_em'] == '2027-02-01T12:30:00-03:00'
    with pytest.raises(ValueError):
        opcoes_do_dono({**campos, 'permite_copia': 'false'})
    with pytest.raises(ValueError):
        opcoes_do_dono({})


def test_consulta_restrita(api):
    http, rpc = api
    rpc.return_value.execute.return_value = SimpleNamespace(data={
        'compartilhamento': dict.fromkeys(copia.CAMPOS, False),
        'turma': {'nome': 'Turma'}, 'alunos': [{'nome_completo': 'Privado'}],
        'diario': [{'titulo': 'Privado'}], 'dono_id': 'interno'
    })
    r = http.get(URL)
    assert r.status_code == 200 and set(r.json) == {'turma', 'compartilhamento'}
    rpc.assert_called_once_with('classeapp_consultar_codigo', {'p_codigo': 'ABCD1234'})


@pytest.mark.parametrize('dados', [
    {}, {'selecionar': None}, {'selecionar': ['alunos']}, {'selecionar': {'dono_id': True}},
    {'selecionar': {'compartilhar_alunos': 'true'}}, {'selecionar': {}, 'copiado_por': 'outro'}
])
def test_copia_invalida(api, dados):
    http, rpc = api
    assert http.post(URL + '/copiar', json=dados).status_code == 400
    rpc.assert_not_called()


@pytest.mark.parametrize('erro,status', [
    ('indisponivel',404), ('copia_negada',403), ('sem_permissao',403),
    ('selecao',400), ('dependencia',400), ('historico',409)
])
def test_negativas(api, erro, status):
    http,rpc = api
    rpc.return_value.execute.return_value = SimpleNamespace(data={'erro': erro})
    assert http.post(URL+'/copiar', json={'selecionar': {}}).status_code == status


@pytest.mark.parametrize('existia,status', [(True,200),(False,201)])
def test_copia_unica(api, existia, status):
    http,rpc = api
    rpc.return_value.execute.return_value = SimpleNamespace(
        data={'turma_id': 'nova', 'ja_existia': existia})
    selecao = {'compartilhar_alunos': True}
    r = http.post(URL + '/copiar', json={'selecionar': selecao})
    assert r.status_code == status and r.json['turma_id'] == 'nova'
    rpc.assert_called_once_with('classeapp_copiar_codigo',
                                {'p_codigo':'ABCD1234', 'p_selecao':selecao})


def test_falha_banco_sem_expor_detalhes(api):
    http, rpc = api
    rpc.side_effect = RuntimeError('detalhe privado')
    r = http.get(URL)
    assert r.status_code == 503 and 'privado' not in r.json['error']
