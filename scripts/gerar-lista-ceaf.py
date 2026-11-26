#!/usr/bin/env python3
"""Gera public/src/data/ceafLista.js a partir do PDF do Ministério da Saúde
"Medicamentos e insumos do elenco do CEAF, por grupo de financiamento e CIDs preconizados nos PCDT" (baixado à mão pelo João).

Uso:  python3 -I scripts/gerar-lista-ceaf.py <arquivo.pdf> [saida.js]
Requer: pdfplumber. Regras de tabela, sem IA. O PDF tem os espaços dos nomes comidos, por isso guardamos também `chave`
(nome até o primeiro número, sem espaços nem acentos) para casar com o selo LME. Tudo "a_conferir"; só informa.
"""
import json, re, sys, unicodedata
import pdfplumber

def sem_acento(t):
    t = unicodedata.normalize('NFD', t)
    return ''.join(c for c in t if not unicodedata.combining(c))

def chave(nome):
    base = re.split(r"\d", nome, maxsplit=1)[0]
    return re.sub(r'[^A-Z+]', '', sem_acento(base).upper())

def main():
    pdf = sys.argv[1]
    saida = sys.argv[2] if len(sys.argv) > 2 else 'public/src/data/ceafLista.js'
    linhas, avisos = [], []
    with pdfplumber.open(pdf) as p:
        for pg in p.pages:
            for t in pg.extract_tables():
                for r in t:
                    if not r or len(r) < 3 or (r[0] or '').startswith('MEDICAMENTO'):
                        continue
                    nome = re.sub(r'-\n', '', r[0] or '').replace('\n', ' ').strip()
                    grupo = re.sub(r'\s', '', r[1] or '')
                    cids = sorted(set(re.findall(r'[A-Z]\d{2}(?:\.\d{1,2})?', (r[2] or '').replace(' ', ''))))
                    if grupo not in ('1A', '1B', '2', '3') or not nome:
                        avisos.append(r); continue
                    linhas.append({'nome': nome, 'chave': chave(nome), 'grupo': grupo, 'cids': cids})
    for a in avisos:
        print('AVISO linha ignorada:', a, file=sys.stderr)
    cab = ('// GERADO por scripts/gerar-lista-ceaf.py — não editar à mão.\n'
           '// Fonte: Ministério da Saúde, "Medicamentos e insumos do elenco do CEAF, por grupo de financiamento e CIDs preconizados nos PCDT" (arquivo de 2022, baixado à mão). A CONFERIR; só informa.\n')
    with open(saida, 'w', encoding='utf-8') as f:
        f.write(cab + 'export const CEAF_LISTA = ' + json.dumps(linhas, ensure_ascii=False, indent=1) + ';\n')
    print(len(linhas), 'linhas;', len(avisos), 'avisos')

main()
