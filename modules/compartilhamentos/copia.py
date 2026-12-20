"""Uma chamada por cópia, inclusive para turmas com mais de mil frequências."""

from utils import supabase

CAMPOS = ('compartilhar_alunos', 'compartilhar_frequencia',
          'compartilhar_notas', 'compartilhar_diario')


def copiar_compartilhamento_turma(codigo, selecao):
    if not isinstance(selecao, dict) or any(
        chave not in CAMPOS or not isinstance(valor, bool)
        for chave, valor in selecao.items()
    ):
        return {'erro': 'selecao'}
    # Apenas o banco determina a origem e o destinatário. {} copia só a turma.
    return supabase.rpc('classeapp_copiar_codigo', {
        'p_codigo': codigo, 'p_selecao': selecao
    }).execute().data
