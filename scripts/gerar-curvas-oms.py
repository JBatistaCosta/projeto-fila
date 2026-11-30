#!/usr/bin/env python3
"""Gera public/src/data/curvasOms.js a partir das tabelas oficiais de z-score da OMS (planilhas "expanded tables").

Uso: python3 -I scripts/gerar-curvas-oms.py PASTA_COM_AS_PLANILHAS
As planilhas são públicas e se baixam à mão (ou com curl) nas páginas da OMS; ver docs/crescimento-oms.md. Não editar o .js à mão.
Cada tabela guarda L, M e S (método LMS): z = ((x/M)^L - 1) / (L*S), ou ln(x/M)/S se L = 0.
 - 0 a 5 anos (padrões de 2006): uma linha por DIA (0 a 1856); peso para comprimento/estatura em passos de 0,5 cm;
 - 5 a 19 anos (referência de 2007): uma linha por MÊS (61 a 228; peso para a idade só até 120);
 - perímetro do braço e pregas tricipital e subescapular (3 meses a 5 anos): uma linha por DIA (91 a 1856);
 - velocidades (incrementos de peso, comprimento e perímetro cefálico): uma linha por mês de idade inicial; a pasta precisa ter também as planilhas "ttt-*" (ver docs/crescimento-oms.md).
"""
import glob, json, os, sys, datetime
import openpyxl

ARQ = {  # chave: (padrão do nome do arquivo, sexo -> trecho do nome)
    'pi0':  'wfa-{s}-wfa-{s}-zscore-expanded-tables.xlsx',
    'ei0':  'lhfa-{s}-lhfa-{s}-zscore-expanded-tables.xlsx',
    'imc0': 'bfa-{s}.xlsx',
    'pc0':  'hcfa-{s}-hcfa-{s}-zscore-expanded-tables.xlsx',
    'pec0': 'wfh-{s}-wfl-{s}-zscore-expanded-table.xlsx',
    'peh0': 'wfh-{s}-wfh-{s}-zscore-expanded-tables.xlsx',
    'pi5':  'wfa5-{s}-hfa-{s}-z-who-2007-exp_*.xlsx',
    'ei5':  'hfa5-{s}-hfa-{s}-z-who-2007-exp.xlsx',
    'imc5': 'bmi5-{s}-bmi-{s}-z-who-2007-exp.xlsx',
}

def ler(pasta, modelo, sexo):
    arq = glob.glob(os.path.join(pasta, modelo.replace('{s}', sexo)))
    if len(arq) != 1:
        sys.exit(f'Não achei exatamente 1 arquivo para {modelo} ({sexo}): {arq}')
    ws = openpyxl.load_workbook(arq[0], read_only=True).worksheets[0]
    linhas = [r[:4] for i, r in enumerate(ws.iter_rows(values_only=True)) if i > 0 and r[0] is not None]
    return [(float(a), float(l), float(m), float(s)) for a, l, m, s in linhas]

ARQ_DIA91 = {'pb0': 'acfa-{s}-zscore-expanded-tables.xlsx', 'pt0': 'tsfa-{s}-zscore-expanded-tables.xlsx', 'ps0': 'ssfa-{s}-zscore-expanded-table*.xlsx'}
# velocidades: chave -> (modelos de nome por intervalo em meses, intervalos); o peso traz a coluna Delta (g)
VEL = {
    'vp': (['ttt-weight-{s}-{k}mon-z.xlsx'] * 3 + ['ttt_weight_{s}_{k}mon_z.xlsx'] * 2, [1, 2, 3, 4, 6]),
    'vc': (['ttt_length_{s}_{k}mon_z.xlsx'] * 4, [2, 3, 4, 6]),
    'vh': (['ttt_headc_{s}_{k}mon_z.xlsx'] * 4, [2, 3, 4, 6]),
}

def ler_vel(pasta, modelo, sexo, k, tem_delta):
    arq = glob.glob(os.path.join(pasta, modelo.replace('{s}', sexo).replace('{k}', str(k))))
    if len(arq) != 1:
        sys.exit(f'Não achei exatamente 1 arquivo de velocidade para {modelo} ({sexo}, {k}): {arq}')
    ws = openpyxl.load_workbook(arq[0], read_only=True).worksheets[0]
    linhas = [r for i, r in enumerate(ws.iter_rows(values_only=True)) if i > 0 and r[0] is not None]
    delta = float(linhas[0][4]) if tem_delta else 0
    # a linha i começa na idade de i meses completos (0-2, 1-3, 2-4... ou 0-4 sem, 4 sem-2 m, 2-3 m...)
    if k > 1:   # a linha i começa na idade de i meses ('0-2 mo', '1-3 mo'...); alguns intervalos só vão até 12 meses
        for n, r in enumerate(linhas):
            assert int(str(r[0]).split('-')[0]) == n, (arq, n, r[0])
    return {'delta': delta, 'dados': [[float(r[1]), float(r[2]), float(r[3])] for r in linhas]}

def compacto(t):
    return [[l, m, s] for _, l, m, s in t]

def main(pasta):
    saida = {}
    for sx, nome in (('boys', 'm'), ('girls', 'f')):
        d = {}
        for k, modelo in ARQ.items():
            t = ler(pasta, modelo, sx)
            if k in ('pi0', 'ei0', 'imc0', 'pc0'):
                assert [int(x[0]) for x in t] == list(range(0, 1857)), k   # um dia por linha, sem buracos
                d[k] = compacto(t)
            elif k in ('pec0', 'peh0'):
                meio = [x for x in t if abs(x[0] * 2 - round(x[0] * 2)) < 1e-6]   # passos de 0,5 cm
                d[k] = {'ini': meio[0][0], 'passo': 0.5, 'dados': compacto(meio)}
            else:
                assert [int(x[0]) for x in t] == list(range(61, 61 + len(t))), k   # um mês por linha
                d[k] = {'ini': 61, 'dados': compacto(t)}
        for k, modelo in ARQ_DIA91.items():
            t = ler(pasta, modelo, sx)
            assert [int(x[0]) for x in t] == list(range(91, 91 + len(t))) and t[-1][0] == 1856, k
            d[k] = {'ini': 91, 'dados': compacto(t)}
        for k, (modelos, ints) in VEL.items():
            d[k] = {str(i): ler_vel(pasta, m, sx, i, k == 'vp') for m, i in zip(modelos, ints)}
        saida[nome] = d
    corpo = json.dumps(saida, separators=(',', ':'))
    cab = ('// GERADO por scripts/gerar-curvas-oms.py a partir das tabelas oficiais da OMS. NÃO editar à mão.\n'
           '// Método LMS (L, M, S por idade e sexo). 0 a 5 anos: Padrões de Crescimento da OMS 2006 (um dia por linha); 5 a 19 anos: Referência da OMS 2007 (um mês por linha).\n'
           '// Fontes: https://www.who.int/tools/child-growth-standards/standards e https://www.who.int/tools/growth-reference-data-for-5to19-years/indicators\n'
           f'// Gerado em {datetime.date.today().isoformat()}.\n'
           '// Chaves: pi = peso/idade, ei = estatura (comprimento)/idade, imc = IMC/idade, pc = perímetro cefálico/idade, pec = peso/comprimento (45 a 110 cm), peh = peso/estatura (65 a 120 cm); sufixo 0 = 0-5 anos, 5 = 5-19 anos; pb = perímetro do braço/idade, pt = prega tricipital/idade, ps = prega subescapular/idade (3 meses a 5 anos, dia 91 em diante); vp, vc, vh = velocidade (incremento) de peso, comprimento e perímetro cefálico por intervalo em meses.\n')
    out = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'public', 'src', 'data', 'curvasOms.js')
    open(out, 'w').write(cab + 'export const CURVAS_OMS = ' + corpo + ';\n')
    print('gravado', os.path.normpath(out), round(os.path.getsize(out) / 1024), 'KB')

if __name__ == '__main__':
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    main(sys.argv[1])
