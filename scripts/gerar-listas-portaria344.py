#!/usr/bin/env python3
"""Gera public/src/data/portaria344.js a partir do texto da RDC da Anvisa que atualiza o Anexo I da Portaria SVS/MS 344/98.

Uso:  pdftotext -layout RDC.pdf rdc.txt && python3 scripts/gerar-listas-portaria344.py rdc.txt "RDC 999/2025" "2025-11-24"
Só as listas A1..C5 (receita especial/notificação) são extraídas; D, E e F ficam de fora.
Depois de gerar, rodar: node --test public/src/utils/controlledSubstances.test.mjs
"""
import json, re, sys

src, norma, data = sys.argv[1], sys.argv[2], sys.argv[3]
cur, stop, lists = None, False, {}
for ln in open(src, encoding='utf8').read().split('\n'):
    s = ln.strip()
    m = re.match(r'^LISTA - ([A-F][0-9]?)$', s)
    if m:
        cur = m.group(1) if re.match(r'^[ABC][1-5]$', m.group(1)) else None
        stop = False
        if cur: lists[cur] = []
        continue
    if not cur: continue
    if s.startswith('ADENDO'): stop = True
    if stop: continue
    m = re.match(r'^(\d+)\. (.+)$', s)
    if m: lists[cur].append(m.group(2).strip())

out = "// GERADO por scripts/gerar-listas-portaria344.py — não editar à mão.\n"
out += "// Fonte: Portaria SVS/MS nº 344/98, Anexo I, conforme %s (listas A1 a C5).\n" % norma
out += "// As listas mudam por RDC da Anvisa: regenerar quando sair nova atualização do Anexo I.\n"
out += "export const PORTARIA_344 = %s;\n" % json.dumps({'norma': norma, 'data': data, 'listas': lists}, ensure_ascii=False, indent=1)
open('public/src/data/portaria344.js', 'w', encoding='utf8').write(out)
print({k: len(v) for k, v in lists.items()})
