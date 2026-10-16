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
    nomes = {}       # chave -> grafia do nome no BulasMed (a que tem minúsculas, se houver)
    variantes = {}   # chave -> {descrição normalizada: (resto, descrição original, profissional?)}
    for it in itens:
        if not it['url'].startswith(PREFIXO):
            continue
        profissional = 'Bula do profissional' in it['nome']
        base = re.sub(r'\(.*?\)', '', it['nome'].split('Bula do')[0])
        chave = norm(base)
        if not chave:
            continue
        resto = it['url'][len(PREFIXO):]
        grafia = re.sub(r'\s+', ' ', base).strip()
        if re.search(r'[a-z]', grafia) and (chave not in nomes or not re.search(r'[a-z]', nomes[chave])):
            nomes[chave] = grafia
        # Apresentação entre parênteses ("Comprimido 10 mg", "Pó para suspensão oral"): distingue bulas do mesmo nome
        m = re.search(r'\((.*?)\)', it['nome'].split('Bula do')[0])
        desc = m.group(1).strip() if m else ''
        porDesc = variantes.setdefault(chave, {})
        ant = porDesc.get(norm(desc))
        if ant is None or (ant[2] and not profissional):
            porDesc[norm(desc)] = (resto, desc, profissional)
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

    # Só nomes com mais de uma apresentação diferente: [[final do endereço, descrição], ...]
    multi = {k: [[r, d] for r, d, _ in sorted(v.values(), key=lambda t: (t[1], t[0]))]
             for k, v in sorted(variantes.items()) if len(v) > 1}
    with open('public/src/data/bulasmedVariantes.js', 'w', encoding='utf-8') as f:
        f.write('// GERADO por scripts/gerar-bulasmed-modulo.py — não editar à mão.\n')
        f.write('// Nomes do BulasMed com mais de uma bula por apresentação: nome normalizado -> [[final do endereço, apresentação], ...].\n')
        f.write('export const BULASMED_VARIANTES = ' + json.dumps(multi, ensure_ascii=False, separators=(',', ':')) + ';\n')
    print(len(multi), 'nomes com mais de uma apresentação')

    # Grafias do BulasMed (só para relatório de maiúsculas/siglas; não vai para o navegador)
    with open('data/bulasmed_nomes.json', 'w', encoding='utf-8') as f:
        json.dump(dict(sorted(nomes.items())), f, ensure_ascii=False, indent=0)
    print(len(nomes), 'grafias em data/bulasmed_nomes.json')


if __name__ == '__main__':
    main(sys.argv[1])
