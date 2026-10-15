#!/usr/bin/env python3
"""Lista nome + link das páginas de bula do BulasMed (só o índice público).

Não baixa o texto das bulas. Respeita o robots.txt (não usa as páginas de busca),
identifica-se no User-Agent e espera entre os pedidos.
Uso: python3 scripts/bulasmed-indice.py saida.json
"""
import gzip, html, json, re, sys, time, urllib.request

BASE = 'https://www.bulas.med.br/p/bulas-de-medicamentos/'
UA = 'Mozilla/5.0 (compatible; projeto-fila-indice/1.0; uso interno, 1 pedido a cada 3 s)'
PAUSA = 3.0
LIMITE = 100


def url_pagina(indice):
    v = f'fFolderID=82&astepFolderView_limit={LIMITE}&astepFolderView_letter=%2A&astepFolderView_index={indice}'
    return f'{BASE}?C=A&V={v.encode().hex().upper()}'


def baixar(url, tentativas=4):
    for i in range(tentativas):
        try:
            req = urllib.request.Request(url, headers={'User-Agent': UA})
            resp = urllib.request.urlopen(req, timeout=60)
            raw = resp.read()
            if raw[:2] == b'\x1f\x8b':
                raw = gzip.decompress(raw)
            try:
                return raw.decode('utf-8')
            except UnicodeDecodeError:
                return raw.decode('cp1252', errors='replace')
        except Exception as e:  # noqa: BLE001
            print('  falhou:', e, file=sys.stderr)
            time.sleep(10 * (i + 1))
    return None


def main(saida):
    itens, indice, total = {}, 0, None
    while total is None or indice < total:
        h = baixar(url_pagina(indice))
        if h is None:
            print('desisti no índice', indice, file=sys.stderr)
            break
        if total is None:
            m = re.search(r'Total:\s*(\d+)', h)
            total = int(m.group(1)) if m else 0
            print('total no site:', total, file=sys.stderr)
        achou = 0
        for u, t in re.findall(r'<a[^>]+href="(https://www\.bulas\.med\.br/p/bulas-de-medicamentos/bula/\d+/[^"]+)"[^>]*>(.*?)</a>', h, re.S):
            nome = html.unescape(re.sub(r'<[^>]+>', ' ', t))
            nome = re.sub(r'\s+', ' ', nome).strip()
            if u not in itens:
                itens[u] = nome
                achou += 1
        print(f'índice {indice}: +{achou} (acumulado {len(itens)})', file=sys.stderr)
        indice += LIMITE
        time.sleep(PAUSA)
    with open(saida, 'w', encoding='utf-8') as f:
        json.dump([{'url': u, 'nome': n} for u, n in itens.items()], f, ensure_ascii=False, indent=0)
    print('salvo', len(itens), 'itens em', saida, file=sys.stderr)


if __name__ == '__main__':
    main(sys.argv[1])
