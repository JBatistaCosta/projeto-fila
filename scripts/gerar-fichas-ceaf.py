#!/usr/bin/env python3
"""Gera public/src/data/ceafFichas.js a partir das fichas em PDF da SES-SP
("Coordenadoria de Assistência Farmacêutica – Componente Especializado": uma ficha por medicamento + condição clínica).

Uso:  python3 scripts/gerar-fichas-ceaf.py <pasta_com_os_pdfs> [saida.js]
Requer: poppler-utils (pdftotext). Regras de texto, sem IA. Os PDFs são baixados à mão pelo João (nada é acessado por robô).
Tudo sai com status "a_conferir". Se a ficha não tiver o formato esperado, o arquivo vai para a lista de avisos (não é inventado nada).
"""
import json, os, re, subprocess, sys, unicodedata

CAB = re.compile(r'^\s*(COORDENADORIA DE ASSIST|Componente Especializado da Assist)', re.I)
TITULO = re.compile(r'^\s*(.+?)\s*[–-]?\s*\([Aa]tualizad[oa] em (\d{2}/\d{2}/\d{4})\)\s*$')
LIMPA = lambda s: re.sub(r'\s+', ' ', s or '').strip()
# várias linhas: mantém as quebras, só tira o excesso de espaços e vazios
LIMPA_ML = lambda s: '\n'.join(LIMPA(x) for x in (s or '').split('\n') if LIMPA(x))


def texto_pdf(caminho):
    return subprocess.run(['pdftotext', '-layout', caminho, '-'], capture_output=True, text=True, check=True).stdout


def slug(t):
    t = unicodedata.normalize('NFD', t.lower())
    t = ''.join(c for c in t if not unicodedata.combining(c))
    return re.sub(r'[^a-z0-9]+', '_', t).strip('_')


def info(cab_linhas):
    """Bloco antes de 'Documentos necessários': dosagem, CIDs, quantidade, grupo, idade, observações, PCDT."""
    t = '\n'.join(cab_linhas)
    r = {}
    m = re.search(r'Grupo de financiamento:\s*(1\s?A|1\s?B|2|3)\b\s*[–-]?\s*([^\n]*)', t)
    if m:
        r['grupo'] = {'codigo': m.group(1).replace(' ', ''), 'texto': LIMPA(m.group(2)).rstrip('.')}
    m = re.search(r'Dosagem\s*/\s*Apresenta[çc][ãa]o:\s*(.+?)(?:\n\s*\n|\n\s*CIDs)', t, re.S)
    if m:
        r['apresentacao'] = LIMPA(m.group(1))
    m = re.search(r'CIDs?\s+contemplados?:?\s*(.+?)(?:\n\s*\n|\n\s*(?:Quantidade|Grupo|Observa))', t, re.S)
    if m:
        r['cids'] = sorted(set(re.findall(r'\b[A-Z]\d{2}(?:\.\d{1,2})?\b', m.group(1))), key=lambda c: (c[0], c))
    m = re.search(r'Quantidade m[áa]xima (mensal|anual):\s*(.+?)(?=\n\s*(?:Grupo de financ|Observa|Idade m|Documentos nec|Informa)|\Z)', t, re.S)
    if m:
        corpo = m.group(2)
        d = re.search(r'Para dispensa[çc][ãa]o:\s*(.+?)(?=\n\s*-?\s*Para faturamento|\Z)', corpo, re.S)
        f = re.search(r'Para faturamento \(SIGTAP\):\s*(.+)$', corpo, re.S)
        r['quantidade'] = {'periodo': m.group(1), 'dispensacao': LIMPA_ML(d.group(1)).rstrip('.') if d else '', 'sigtap': ('' if not f or LIMPA(f.group(1)) in ('-', '—') else LIMPA(f.group(1)).rstrip('.'))}
    m = re.search(r'Idade m[íi]nima:\s*([^\n]+)', t)
    if m:
        r['idadeMinima'] = LIMPA(m.group(1)).rstrip('.')
    m = re.search(r'Observa[çc][õo]es:\s*(.*?)(?=\n\s*\n\s*\n|\n\s*(?:CIDs?\s|Quantidade|Grupo|Documentos|Informa)|\Z)', t, re.S)
    if m:
        o = LIMPA_ML(re.sub(r'^\s*Idade m[íi]nima:[^\n]*\n?', '', m.group(1), flags=re.M))
        r['observacoes'] = '' if o in ('', '—', '-') else o
    m = re.search(r'^(.*(?:PORTARIA|Portaria)[^\n]*?)(?:\s*\(Protocolo[^)]*\))?\s*$', t, re.M)
    if m:
        r['pcdt'] = LIMPA(re.sub(r'\(Protocolo[^)]*\)', '', m.group(1)))
        u = re.search(r'(https?://\S+(?:\n\s*\S+){0,3})', t)
        if u:
            r['pcdtUrl'] = re.sub(r'\s+', '', u.group(1))
            r['pcdtUrl'] = re.match(r'https?://[^\s]*?\.pdf', r['pcdtUrl']).group(0) if re.match(r'https?://[^\s]*?\.pdf', r['pcdtUrl']) else r['pcdtUrl']
    return r


def secoes(linhas):
    """Itens numerados ('1. ...') com marcadores (•, ✓), subitens (o), avisos (ATENÇÃO) e rótulos ('Para crianças:').
    Usa o recuo das linhas do `pdftotext -layout`: continuação de texto fica mais à direita do marcador; rótulo, mais à esquerda."""
    out, sec, ult, ult_ind, rotulo, aviso, pb = [], None, None, 0, '', False, False
    for bruta in linhas:
        l = bruta.rstrip()
        s = l.strip()
        ind = len(l) - len(l.lstrip())
        if not s or CAB.match(s) or TITULO.match(s) or re.search(r'\(\s*atualiza\w*\s+em\s+\d', s, re.I):
            if not s:
                aviso = False
            else:
                pb = True   # quebra de página: o recuo muda, então a continuação não pode depender dele
            continue
        m = re.match(r'^(\d+)\.\s*(.*)$', s)
        if m:
            sec = {'n': int(m.group(1)), 'titulo': LIMPA(m.group(2)), 'avisos': [], 'itens': []}
            out.append(sec); ult = None; rotulo = ''; aviso = False; pb = False
            continue
        if sec is None:
            continue
        if re.match(r'^ATEN[ÇC][ÃA]O:', s):
            sec['avisos'].append(LIMPA(s)); aviso = True; continue
        m = re.match(r'^•\s*(.*)$', s)
        if m:
            ult = {'texto': LIMPA(m.group(1)), 'sub': [], **({'quando': rotulo} if rotulo else {})}
            ult_ind = ind; pb = False
            sec['itens'].append(ult); aviso = False; continue
        m = re.match(r'^✓\s*(.*)$', s)
        if m:
            aviso = False; pb = False
            if ult is not None and ind > ult_ind:
                ult['sub'].append(LIMPA(m.group(1)))
            else:
                ult = {'texto': LIMPA(m.group(1)), 'sub': [], **({'quando': rotulo} if rotulo else {})}
                ult_ind = ind
                sec['itens'].append(ult)
            continue
        m = re.match(r'^o\s+(.*)$', s)
        if m and ult is not None and ind >= ult_ind + 6:
            ult['sub'].append(LIMPA(m.group(1))); aviso = False; continue
        if aviso and sec['avisos']:
            sec['avisos'][-1] = LIMPA(sec['avisos'][-1] + ' ' + s); continue
        if ult is not None and pb and not (s.endswith(':') and re.match(r'^(Para |A crit|Semestral|Anual|Mensal)', s)):
            ult['texto'] = LIMPA(ult['texto'] + ' ' + s)   # continuação depois de quebra de página
            continue
        if ult is not None and ind > ult_ind:
            # continuação do último item (ou do último subitem, se estiver bem recuada)
            if ult['sub'] and ind >= ult_ind + 6:
                ult['sub'][-1] = LIMPA(ult['sub'][-1] + ' ' + s)
            else:
                ult['texto'] = LIMPA(ult['texto'] + ' ' + s)
            continue
        if s.endswith(':') and len(s) < 90 and sec['itens']:
            rotulo = s.rstrip(':'); ult = None; continue
        if not sec['itens'] and ult is None and ind > 0 and len(sec['avisos']) == 0:
            sec['titulo'] = LIMPA(sec['titulo'] + ' ' + s)   # título que quebrou de linha
        else:
            sec['avisos'].append(LIMPA(s))                    # texto solto (ex.: equação, nota)
    return out


def ficha(caminho, avisos):
    nome = os.path.basename(caminho)
    linhas = texto_pdf(caminho).split('\n')
    data = None
    for x in linhas:
        m = re.search(r'\(\s*atualiza\w*\s+em\s+(\d{2}/\d{2}/\d{4})\s*\)', x, re.I)
        if m:
            data = m.group(1); break
    topo = []
    for x in linhas:
        if re.search(r'Informa[çc][õo]es gerais', x):
            break
        if x.strip() and not CAB.match(x.strip()):
            topo.append(LIMPA(x))
    if not data or len(topo) < 2:
        avisos.append(f'{nome}: não achei a data de atualização ou o nome do medicamento/condição'); return None
    medicamento, condicao = topo[0], (topo[1] if not re.search(r'portaria', topo[1], re.I) else '')
    i_doc = next((i for i, x in enumerate(linhas) if 'Documentos necessários' in x), None)
    i_prim = next((i for i, x in enumerate(linhas) if re.match(r'^\s*1ª Solicita', x)), None)
    i_ren = next((i for i, x in enumerate(linhas) if re.match(r'^\s*Renova[çc][ãa]o da Continuidade', x)), None)
    i_fim = next((i for i, x in enumerate(linhas) if re.match(r'^\s*De posse dos documentos', x)), len(linhas))
    if None in (i_doc, i_prim, i_ren):
        avisos.append(f'{nome}: faltam marcadores (Documentos necessários / 1ª Solicitação / Renovação)'); return None
    r = info(linhas[:i_doc])
    prim = secoes(linhas[i_prim + 1:i_ren])
    ren = secoes(linhas[i_ren + 1:i_fim])
    corpo = '\n'.join(linhas)
    ter = None
    if re.search(r'N[ãa]o [ée] (?:necess[áa]rio|obrigat[óo]rio) apresentar (?:o )?Termo de Esclarecimento', corpo):
        ter = False
    elif any(re.search(r'Termo de Esclarecimento', x) for sec in prim for x in [sec['titulo']] + [i['texto'] for i in sec['itens']]):
        ter = True
    if not prim or not r.get('cids'):
        avisos.append(f'{nome}: documentos ou CIDs não encontrados (conferir a ficha)')
    if not r.get('grupo'):
        avisos.append(f'{nome}: sem "Grupo de financiamento" na ficha')
    if ter is None:
        avisos.append(f'{nome}: não achei se o Termo de Esclarecimento é exigido')
    return {
        'id': f'{slug(medicamento)}__{slug(condicao)}', 'medicamento': medicamento, 'condicao': condicao,
        'atualizadoEm': data, 'arquivo': nome, **r,
        'termoEsclarecimento': ter, 'primeiraSolicitacao': prim, 'renovacao': ren,
        'validadeLmeDias': 90 if re.search(r'LME ter[áa] 90', LIMPA(corpo)) else None,
        'status': 'a_conferir',
    }


def main():
    pasta = sys.argv[1]
    saida = sys.argv[2] if len(sys.argv) > 2 else 'public/src/data/ceafFichas.js'
    avisos, fichas, vistos = [], [], set()
    for nome in sorted(os.listdir(pasta)):
        if not nome.lower().endswith('.pdf'):
            continue
        f = ficha(os.path.join(pasta, nome), avisos)
        if not f:
            continue
        if f['id'] in vistos:
            avisos.append(f'{nome}: repetida ({f["id"]}); mantida a primeira'); continue
        vistos.add(f['id']); fichas.append(f)
    fichas.sort(key=lambda f: (f['medicamento'], f['condicao']))
    cab = ('// GERADO por scripts/gerar-fichas-ceaf.py a partir das fichas da SES-SP (Coordenadoria de Assistência Farmacêutica, CEAF).\n'
           '// Não editar à mão: coloque os PDFs numa pasta e rode o script. Tudo "a conferir" pelo João; só informa, nunca bloqueia.\n')
    with open(saida, 'w', encoding='utf-8') as fh:
        fh.write(cab + 'export const CEAF_FICHAS = ' + json.dumps(fichas, ensure_ascii=False, indent=1) + ';\n')
    print(f'{len(fichas)} fichas -> {saida}')
    for a in avisos:
        print('AVISO', a)


if __name__ == '__main__':
    main()
