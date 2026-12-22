"""Render the shared public page templates without importing Flask or any secret."""
import argparse
from datetime import date
from pathlib import Path
from types import SimpleNamespace
from jinja2 import Environment, FileSystemLoader, select_autoescape

ROOT = Path(__file__).resolve().parents[2]
PAGES = {"turmas": "index.html", "alunos": "alunos.html", "disciplinas": "disciplinas.html",
         "turma": "turma_detalhe.html", "frequencia": "frequencia.html", "estatisticas": "estatisticas.html", "diario": "diario.html"}

def render(output):
    env = Environment(loader=FileSystemLoader(ROOT / "templates"), autoescape=select_autoescape(["html"]))
    def url_for(endpoint, filename, **kwargs):
        if endpoint != "static":
            raise ValueError(endpoint)
        return "/__classeapp_apk__/static/" + filename
    output.mkdir(parents=True, exist_ok=True)
    for name, template in PAGES.items():
        html = env.get_template(template).render(
            apk_local=True, url_for=url_for, current_user=SimpleNamespace(is_authenticated=False),
            app_version="2.3.4", current_year=date.today().year, ano_atual=date.today().year,
        )
        (output / (name + ".html")).write_text(html, encoding="utf-8")

if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("output", type=Path)
    render(parser.parse_args().output)
