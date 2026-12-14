"""Contrato da paginação de frequência, sem dependência do banco remoto."""
import types
import unittest
from test_auditoria_http import carregar_funcao


class PaginaFrequencia(unittest.TestCase):
    def setUp(self):
        self.dados = [{'id_teste': i} for i in range(1201)]
        self.faixas = []
        self.autorizado = True
        self.request = types.SimpleNamespace(args={'ano': '2026', 'offset': '0', 'limite': '500'})
        teste = self

        class Consulta:
            def select(self, *_): return self
            def eq(self, *_): return self
            def gte(self, *_): return self
            def lte(self, *_): return self
            def order(self, *_, **__): return self
            def range(self, inicio, fim):
                teste.faixas.append((inicio, fim))
                return types.SimpleNamespace(execute=lambda: types.SimpleNamespace(data=teste.dados[inicio:fim+1]))

        self.funcao = carregar_funcao('routes/frequencia.py', 'get_frequencias_ano', {
            'request': self.request, 'jsonify': lambda x: x,
            'verificar_dono_turma': lambda _: self.autorizado,
            'supabase': types.SimpleNamespace(table=lambda _: Consulta()),
        })

    def test_tres_paginas_sem_duplicacao(self):
        registros = []
        for offset in (0, 500, 1000):
            self.request.args['offset'] = str(offset)
            pagina = self.funcao('turma')
            registros.extend(pagina['registros'])
            self.assertEqual(pagina['proximo_offset'], offset+500 if offset < 1000 else None)
        self.assertEqual(registros, self.dados)
        self.assertEqual(self.faixas, [(0,500),(500,1000),(1000,1500)])

    def test_limite_exato(self):
        self.dados = self.dados[:500]
        pagina = self.funcao('turma')
        self.assertEqual(len(pagina['registros']), 500)
        self.assertIsNone(pagina['proximo_offset'])

    def test_acesso_negado(self):
        self.autorizado = False
        self.assertEqual(self.funcao('turma')[1], 403)
        self.assertEqual(self.faixas, [])

    def test_offset_e_limite_invalidos(self):
        for chave, valor in [('offset','-1'), ('limite','501'), ('limite','0')]:
            with self.subTest(chave=chave,valor=valor):
                self.request.args.update(offset='0',limite='500')
                self.request.args[chave] = valor
                self.assertEqual(self.funcao('turma')[1],400)
        self.assertEqual(self.faixas, [])

    def test_resposta_legada(self):
        self.request.args = {'ano':'2026'}
        self.assertEqual(self.funcao('turma'), self.dados)

    def test_turma_vazia(self):
        self.dados = []
        self.assertEqual(self.funcao('turma'), {'registros': [], 'proximo_offset': None})
