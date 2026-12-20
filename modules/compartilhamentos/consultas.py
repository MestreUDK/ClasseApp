"""Consulta com o JWT da requisição. O banco resolve o código e os vínculos."""

from utils import supabase


def buscar_alunos_compartilhados(registros):
    campos = ('nome_completo', 'matricula', 'data_nascimento', 'aniversario_dia_mes')
    return [{chave: aluno.get(chave) for chave in campos} for aluno in registros]


def nome_periodo_compartilhado(periodo_tipo, periodo_numero):
    mapa = {
        "avaliacao": "Avaliação",
        "recuperacao": "Recuperação",
        "bimestre": "Bimestre",
        "trimestre": "Trimestre",
        "semestre": "Semestre"
    }
    return f"{periodo_numero}ª {mapa.get(periodo_tipo, 'Avaliação')}"


def consultar_codigo(codigo):
    dados = supabase.rpc('classeapp_consultar_codigo', {'p_codigo': codigo}).execute().data
    if 'erro' in dados:
        return dados
    permissoes = dados['compartilhamento']
    resultado = {'turma': dados['turma'], 'compartilhamento': permissoes}
    if permissoes['compartilhar_alunos']:
        resultado['alunos'] = buscar_alunos_compartilhados(dados['alunos'])
    if permissoes['compartilhar_frequencia']:
        for item in dados['frequencia_resumo']:
            total = item['total']
            item['porcentagem'] = round(item['presencas'] / total * 100, 1) if total else 0
        resultado['frequencia_resumo'] = dados['frequencia_resumo']
    if permissoes['compartilhar_notas']:
        for grupo in dados['notas_resumo']:
            grupo['nome_periodo'] = nome_periodo_compartilhado(grupo.pop('tipo'), grupo.pop('numero'))
            for aluno in grupo['alunos']:
                if aluno['media'] is not None:
                    aluno['media'] = round(aluno['media'], 2)
        resultado['notas_resumo'] = dados['notas_resumo']
    if permissoes['compartilhar_diario']:
        resultado['diario'] = dados['diario']
    return resultado
