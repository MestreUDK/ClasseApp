"""Contratos da gestão de anos letivos sem acesso ao banco real."""
import types
import unittest
from modules.anos_letivos import validar_ano, filtros_turmas, campos_ano
from test_auditoria_http import carregar_funcao


class AnosLetivos(unittest.TestCase):
    def setUp(self):
        self.queries = []
        self.resultado = [{'id': 'turma', 'ano_letivo': 2026, 'arquivada': True}]
        self.dados = {'arquivada': True, 'expected_revision': 4}
        teste = self

        class Query:
            def __getattr__(self, method):
                def call(*args, **kwargs):
                    teste.queries.append((method, args, kwargs))
                    return self
                return call
            def execute(self):
                return types.SimpleNamespace(data=teste.resultado)

        self.query = Query()
        self.contexto = dict(request=types.SimpleNamespace(get_json=lambda **_: self.dados),
            current_user=types.SimpleNamespace(id='professor'), jsonify=lambda x: x,
            supabase=types.SimpleNamespace(table=lambda _: self.query, rpc=self.query.rpc),
            validar_ano=validar_ano, verificar_dono_turma=lambda _: True)

    def test_ano_e_filtros(self):
        self.assertEqual(validar_ano('2027'), 2027)
        self.assertEqual(filtros_turmas({}), (None, 'todas'))
        self.assertEqual(filtros_turmas({'ano_letivo':'2026','situacao':'arquivadas'}), (2026,'arquivadas'))
        for invalido in [None, True, 2026.5, '', '2026x', 1899, 9999]:
            with self.subTest(invalido=invalido), self.assertRaises(ValueError):
                validar_ano(invalido)
        with self.assertRaises(ValueError): filtros_turmas({'situacao':'qualquer'})

    def test_edicao_legada_nao_substitui_ano_ou_arquivo(self):
        self.assertEqual(campos_ano({'nome':'Turma'}), {})
        self.assertEqual(campos_ano({'ano_letivo':2027,'arquivada':True}), {'ano_letivo':2027})
        self.assertIsInstance(campos_ano({}, criar=True)['ano_letivo'], int)

    def test_arquivo_altera_somente_estado_e_confere_dono_revisao(self):
        funcao = carregar_funcao('routes/turmas.py','arquivar_turma',self.contexto)
        self.assertEqual(funcao('turma'), self.resultado[0])
        self.assertEqual(self.queries, [('update', ({'arquivada':True},),{}),
            ('eq', ('id','turma'),{}), ('eq', ('user_id','professor'),{}), ('eq', ('revision',4),{})])
        self.resultado = []
        self.assertEqual(funcao('turma')[1], 409)

    def test_rejeita_situacao_ou_revisao_invalida(self):
        funcao = carregar_funcao('routes/turmas.py','arquivar_turma',self.contexto)
        for dados in [{'arquivada':'false','expected_revision':4}, {'arquivada':True}, {'arquivada':False,'expected_revision':0}]:
            self.dados = dados
            self.assertEqual(funcao('turma')[1],400)
        self.assertEqual(self.queries,[])

    def test_duplicacao_valida_ano_e_copia_opcional(self):
        self.dados = {'nome':' 7º A ', 'ano_letivo':2027,'copiar_alunos':True}
        funcao = carregar_funcao('routes/turmas.py','duplicar_turma',self.contexto)
        self.assertEqual(funcao('turma')[1],201)
        self.assertEqual(self.queries, [('rpc',('classeapp_duplicar_turma',{'p_turma_id':'turma','p_nome':'7º A','p_ano':2027,'p_copiar_alunos':True}),{})])
        self.dados['ano_letivo'] = 'invalido'
        self.assertEqual(funcao('turma')[1],400)

    def test_duplicacao_de_turma_alheia_nao_chama_rpc(self):
        self.dados = {'nome':'Turma', 'ano_letivo':2027}
        self.contexto['verificar_dono_turma'] = lambda _: False
        funcao = carregar_funcao('routes/turmas.py','duplicar_turma',self.contexto)
        self.assertEqual(funcao('turma')[1],404)
        self.assertEqual(self.queries,[])
