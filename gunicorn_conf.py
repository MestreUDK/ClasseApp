"""Configuração de privacidade dos logs; parâmetros de recursos ficam na Discloud."""
# Apenas método, status e duração. Não registrar URLs, tokens nem códigos.
access_log_format = '%(m)s status=%(s)s duration_us=%(D)s bytes=%(B)s'
