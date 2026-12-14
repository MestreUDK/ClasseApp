"""Validação compartilhada de ano letivo e filtros de turmas."""
from modules.aniversarios import data_hoje_escola


def validar_ano(valor):
    if type(valor) is int:
        ano = valor
    elif isinstance(valor, str) and len(valor) == 4 and valor.isascii() and valor.isdigit():
        ano = int(valor)
    else:
        raise ValueError('Informe um ano letivo válido (1900 a 9998).')
    if not 1900 <= ano <= 9998:
        raise ValueError('Informe um ano letivo válido (1900 a 9998).')
    return ano


def filtros_turmas(args):
    ano = args.get('ano_letivo')
    ano = None if ano in (None, '', 'todos') else validar_ano(ano)
    situacao = args.get('situacao', 'todas')
    if situacao not in ('ativas', 'arquivadas', 'todas'):
        raise ValueError('Situação de turma inválida.')
    return ano, situacao


def campos_ano(dados, criar=False):
    campos = {}
    if 'ano_letivo' in dados:
        campos['ano_letivo'] = validar_ano(dados['ano_letivo'])
    elif criar:
        campos['ano_letivo'] = data_hoje_escola().year
    return campos
