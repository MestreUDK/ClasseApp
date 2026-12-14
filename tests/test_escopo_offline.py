from types import SimpleNamespace
from uuid import UUID
from test_auditoria_http import carregar_funcao

ID = '12345678-1234-1234-1234-123456789abc'


def consultar(arquivo, funcao, args):
    chamadas = []
    class Consulta:
        def __getattr__(self, nome):
            def executar(*a, **kw):
                chamadas.append((nome, a, kw))
                return self
            return executar
        def execute(self):
            return SimpleNamespace(data=[{'id': ID}])
    fn = carregar_funcao(arquivo, funcao, dict(request=SimpleNamespace(args=args),
        current_user=SimpleNamespace(id='prof'), jsonify=lambda x:x, UUID=UUID,
        supabase=SimpleNamespace(table=lambda _:Consulta())))
    return fn(), chamadas


def test_alunos_seletivos_continuam_filtrados_por_dono():
    resultado, chamadas = consultar('routes/alunos.py','get_alunos',{'ids': ID})
    assert resultado == [{'id': ID}]
    assert ('eq', ('user_id','prof'), {}) in chamadas
    assert ('in_', ('id',[ID]), {}) in chamadas


def test_alunos_rejeitam_ids_invalidos_e_lotes_grandes():
    for ids in ['', 'invalido', ','.join([ID]*101)]:
        resultado, chamadas = consultar('routes/alunos.py','get_alunos',{'ids':ids})
        assert resultado[1] == 400
        assert not any(c[0]=='in_' for c in chamadas)


def test_diario_filtra_turma_e_dono():
    resultado, chamadas = consultar('routes/diario.py','get_notas',{'turma_id': ID})
    assert resultado == [{'id':ID}]
    assert ('eq', ('user_id','prof'), {}) in chamadas
    assert ('eq', ('turma_id', ID), {}) in chamadas


def test_diario_sem_turma_e_filtros_invalidos():
    resultado, chamadas = consultar('routes/diario.py','get_notas',{'sem_turma':'1'})
    assert ('eq', ('user_id','prof'), {}) in chamadas
    assert ('is_', ('turma_id','null'), {}) in chamadas
    for args in [{'turma_id':'x'}, {'sem_turma':'0'}, {'turma_id':ID,'sem_turma':'1'}]:
        resultado, _ = consultar('routes/diario.py','get_notas',args)
        assert resultado[1] == 400
