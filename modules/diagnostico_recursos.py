"""Métricas leves para diagnóstico de RAM, sem dados de usuários."""
import os
import time
import threading
from pathlib import Path
from flask import g, request


def memoria_atual():
    rss = None
    try:
        for linha in Path('/proc/self/status').read_text().splitlines():
            if linha.startswith('VmRSS:'):
                rss = round(int(linha.split()[1]) / 1024, 1)
                break
    except (OSError, ValueError, IndexError):
        pass
    cgroup = None
    for caminho in ('/sys/fs/cgroup/memory.current',
                    '/sys/fs/cgroup/memory/memory.usage_in_bytes'):
        try:
            cgroup = round(int(Path(caminho).read_text().strip()) / 1048576, 1)
            break
        except (OSError, ValueError):
            continue
    return rss, cgroup


def instalar_diagnostico(app):
    import logging
    app.logger.setLevel(logging.INFO)
    @app.before_request
    def iniciar_medicao():
        g._classeapp_inicio = time.monotonic()

    @app.after_request
    def registrar_medicao(response):
        inicio = getattr(g, '_classeapp_inicio', None)
        if inicio is None:
            return response
        ms = round((time.monotonic() - inicio) * 1000)
        if request.path.startswith('/api/') or ms >= 1000 or response.status_code >= 500:
            rss, cgroup = memoria_atual()
            app.logger.info('classeapp_perf pid=%s endpoint=%s method=%s status=%s ms=%s rss_mb=%s cgroup_mb=%s threads=%s',
                            os.getpid(), request.endpoint or 'unknown', request.method,
                            response.status_code, ms, rss, cgroup, threading.active_count())
        return response
