"""Contrato da navegação e apresentação. Sem API, banco ou credenciais."""
from pathlib import Path
from types import SimpleNamespace
from html.parser import HTMLParser
from jinja2 import Environment, FileSystemLoader, select_autoescape

ROOT = Path(__file__).resolve().parents[1]

class Elementos(HTMLParser):
    def __init__(self):
        super().__init__()
        self.tags = []
    def handle_starttag(self, tag, attrs):
        self.tags.append((tag, dict(attrs)))

def render(nome):
    env = Environment(loader=FileSystemLoader(ROOT/'templates'), autoescape=select_autoescape())
    env.globals.update(url_for=lambda ep, filename=None, **kw: '/static/'+filename if ep=='static' else '/'+ep,
                       classeapp_csrf=lambda: 'teste',get_flashed_messages=lambda **kw: [])
    html = env.get_template(nome+'.html').render(
        current_user=SimpleNamespace(id='teste', is_authenticated=True),
        app_version='2.2.33', current_year=2026, ano_atual=2026,
        turma_id='teste', codigo='abcdefgh', email='teste@example.invalid',
        notification_user_id='teste')
    parser = Elementos()
    parser.feed(html)
    return parser.tags

def test_navegacao_acessivel():
    tags = render('index')
    assert any(tag=='meta' and a.get('name')=='viewport' and 'user-scalable' not in a['content']
               and 'maximum-scale' not in a['content'] for tag,a in tags)
    assert any(tag=='main' and a.get('id')=='conteudo-principal' for tag,a in tags)
    assert any(tag=='a' and a.get('href')=='#conteudo-principal' for tag,a in tags)
    assert any(tag=='input' and a.get('name')=='q' and a.get('aria-label') for tag,a in tags)
    links = [a for tag,a in tags if tag=='a']
    for destino in ('/','/alunos','/disciplinas','/diario','/relatorios','/compartilhado',
                    '/sincronizacao','/configuracoes','/notificacoes','/perfil'):
        assert any(a.get('href')==destino for a in links)
    assert all(a.get('aria-label') for a in links if a.get('class')=='btn-icon')

def test_regioes_de_tabelas():
    for template, alvo in [('estatisticas','Tabela de presença'),('avaliacoes','Quadro de rendimento'),
                           ('lancamento_notas','Tabela de lançamento de notas')]:
        assert any(a.get('role')=='region' and a.get('aria-label')==alvo and a.get('tabindex')=='0'
                   for _,a in render(template)), template

def test_templates_renderizam():
    for nome in ['index','alunos','disciplinas','diario','relatorios','compartilhado','turma_detalhe',
                 'estatisticas','avaliacoes','frequencia','lancamento_notas','configuracoes','perfil',
                 'sincronizacao','compartilhar','visualizar_compartilhado','login','register','offline']:
        assert render(nome), nome


def test_menu_e_contexto_offline():
    tags = render('offline')
    ids = [a['id'] for _, a in tags if 'id' in a]
    assert len(ids) == len(set(ids))
    views = {a['data-view'] for _, a in tags if 'data-view' in a}
    assert views == {'turmas','alunos','disciplinas','diario','frequencia','notas','relatorios','pendencias'}
    contexto = {a['data-class-view'] for _, a in tags if 'data-class-view' in a}
    assert contexto == {'alunos','frequencia','notas','diario','relatorios'}
    assert all(i in ids for i in ('offline-app','offline-turma-contexto','offline-nav-count','offline-sync-link'))
    for tag, a in tags:
        if a.get('id') in ('offline-app','offline-turma-contexto','offline-sync-link'):
            assert 'hidden' in a
