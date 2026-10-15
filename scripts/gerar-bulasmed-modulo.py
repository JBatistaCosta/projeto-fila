#!/usr/bin/env python3
"""Gera public/src/data/bulasmedIndex.js a partir do JSON de scripts/bulasmed-indice.py.

Guarda, para cada nome normalizado, só o final do endereço da bula do paciente
(preferida) ou, na falta dela, da primeira bula encontrada.
Uso: python3 scripts/gerar-bulasmed-modulo.py scripts-saida.json
"""
import json, re, sys, unicodedata

PREFIXO = 'https://www.bulas.med.br/p/bulas-de-medicamentos/bula/'


def norm(s):
    s = unicodedata.normalize('NFD', s.lower())
    s = ''.join(c for c in s if unicodedata.category(c) != 'Mn')
    return re.sub(r'[^a-z0-9]+', ' ', s).strip()


def main(entrada):
    itens = json.load(open(entrada, encoding='utf-8'))
    mapa = {}
    for it in itens:
        if not it['url'].startswith(PREFIXO):
            continue
        profissional = 'Bula do profissional' in it['nome']
        base = re.sub(r'\(.*?\)', '', it['nome'].split('Bula do')[0])
        chave = norm(base)
        if not chave:
            continue
        resto = it['url'][len(PREFIXO):]
        atual = mapa.get(chave)
        if atual is None or (atual[1] and not profissional):
            mapa[chave] = (resto, profissional)
    saida = {k: v[0] for k, v in sorted(mapa.items())}
    with open('public/src/data/bulasmedIndex.js', 'w', encoding='utf-8') as f:
        f.write('// GERADO por scripts/gerar-bulasmed-modulo.py — não editar à mão.\n')
        f.write('// Índice público do BulasMed (nome normalizado -> final do endereço da bula). Referência secundária.\n')
        f.write(f"export const BULASMED_PREFIXO = '{PREFIXO}';\n")
        f.write('export const BULASMED_INDEX = ' + json.dumps(saida, ensure_ascii=False, separators=(',', ':')) + ';\n')
    print(len(saida), 'nomes')


if __name__ == '__main__':
    main(sys.argv[1])
