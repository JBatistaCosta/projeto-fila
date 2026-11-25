#!/usr/bin/env python3
"""Gera os catálogos de exames com código TUSS (ANS) e SUS (SIGTAP) a partir da planilha OFICIAL da ANS.

Fonte: "Mapeamento TUSS x SIGTAP" (padraotiss_mapeamento_tuss_sigtap.zip), publicada na página
https://www.gov.br/ans/pt-br/assuntos/prestadores/padrao-para-troca-de-informacao-de-saude-suplementar-2013-tiss/padrao-tiss-tabelas-relacionadas
(TUSS tabela 22, competência 06/2016; mapeamento de abril/2017). Baixe o ZIP à mão, extraia o .xlsx e rode:

    python3 -I scripts/gerarExamesTuss.py "caminho/MAPEAMENTO TUSS x SIGTAP  2017 04.xlsx"

Saídas (não editar à mão): public/src/data/examesLabTuss.js e public/src/data/examesImagemTuss.js.
Regras:
- Os nomes e códigos TUSS saem da tabela 22; nenhum código é digitado à mão (a lista "frequentes" só escolhe códigos que existem na tabela).
- Código SUS (SIGTAP, 10 dígitos): só entra quando o mapeamento oficial da ANS aponta UM único procedimento SIGTAP para o TUSS,
  ou quando um código foi escolhido à mão (SUS_ESCOLHIDO) entre os mapeados. Com mais de um candidato e sem escolha, fica em branco
  (o mapeamento é de 2017 e o grau de equivalência nem sempre aponta o melhor candidato).
- Laboratório = TUSS 4.03 (patologia clínica) e 4.05 (genética); imagem e métodos diagnósticos = 4.01, 4.07 (sem tratamentos),
  4.08 (sem intervenções), 4.09, 4.10, 4.11, 4.13, 4.14 e 4.15 (diagnósticos).
"""
import json, re, sys, unicodedata
import openpyxl

if len(sys.argv) < 2:
    sys.exit(__doc__)
wb = openpyxl.load_workbook(sys.argv[1], read_only=True, data_only=True)
tab = [r for r in wb['TUSS 22 201606'].iter_rows(min_row=7, values_only=True) if r[0]]
mapa = [r for r in wb['Mapeamento ativos'].iter_rows(min_row=2, values_only=True) if r[0]]

T = {str(r[0]): re.sub(r'\s+', ' ', str(r[2])).strip() for r in tab}
M = {}
for r in mapa:
    M.setdefault(str(r[0]), []).append(r)


def sigtap(cod):
    s = str(cod).strip()
    return s.zfill(10) if s.isdigit() else s


# Escolhas feitas à mão QUANDO o TUSS tem mais de um procedimento SIGTAP no mapeamento oficial: só vale um código que
# conste entre os mapeados daquele TUSS (conferido abaixo). Sem escolha e com mais de um candidato, o SUS fica em branco.
SUS_ESCOLHIDO = {
    '40304361': '0202020380',  # Hemograma completo
    '40302040': '0202010473',  # Dosagem de glicose
    '40301885': '0202010422',  # Fosfatase alcalina
    '40311210': '0202050017',  # Urina rotina: caracteres físicos, elementos e sedimento
    '40316491': '0202060381',  # T4 livre
    '40307760': '0202031110',  # VDRL
    '40307824': '0202030768',  # Toxoplasmose IgG
    '40302016': '0202010732',  # Gasometria (pH, pCO2, pO2, bicarbonato...)
    '40303110': '0202040127',  # Parasitológico de fezes: ovos e cistos de parasitas
}


def sus_de(tuss):
    candidatos = {}
    for r in M.get(tuss, []):
        if r[2] and r[4] == 'Mapeado':
            candidatos.setdefault(sigtap(r[2]), re.sub(r'\s+', ' ', str(r[3])).strip())
    if tuss in SUS_ESCOLHIDO:
        cod = SUS_ESCOLHIDO[tuss]
        assert cod in candidatos, f'SUS {cod} não consta no mapeamento oficial do TUSS {tuss}'
        return cod, candidatos[cod]
    if len(candidatos) == 1:
        return next(iter(candidatos.items()))
    return '', ''


def item(tuss, nome=None):
    assert tuss in T, f'TUSS {tuss} não existe na tabela 22'
    sus, sus_nome = sus_de(tuss)
    it = [tuss, nome or T[tuss], sus, sus_nome]
    if nome and nome != T[tuss]:
        it.append(T[tuss])   # nome oficial da tabela TUSS (entra na busca e aparece na dica)
    return it


# ── Laboratório: os exames mais pedidos, agrupados (códigos conferidos na tabela 22; o nome exibido pode ser mais curto)
FREQUENTES = [
    ('Hematologia', [('40304361', 'Hemograma completo'), ('40304558', 'Reticulócitos'), ('40304370', 'VHS (velocidade de hemossedimentação)'),
                     ('40304590', 'Tempo de protrombina (TP / INR)'), ('40304639', 'TTPA (tempo de tromboplastina parcial ativada)'),
                     ('40304922', 'Coagulograma completo'), ('40304612', 'Tempo de sangramento (Ivy)'), ('40304582', 'Tempo de coagulação'),
                     ('40304264', 'Fibrinogênio'), ('40304906', 'D-dímero')]),
    ('Bioquímica', [('40302040', 'Glicose (glicemia)'), ('40302733', 'Hemoglobina glicada (HbA1c)'), ('40301630', 'Creatinina'), ('40302580', 'Ureia'),
                    ('40302504', 'TGO (AST)'), ('40302512', 'TGP (ALT)'), ('40301990', 'GGT (gama-glutamil transferase)'), ('40301885', 'Fosfatase alcalina'),
                    ('40301397', 'Bilirrubinas (total e frações)'), ('40302377', 'Proteínas totais'), ('40302385', 'Proteínas totais, albumina e globulina'),
                    ('40301222', 'Albumina'), ('40301281', 'Amilase'), ('40302199', 'Lipase'), ('40301729', 'LDH (desidrogenase láctica)'),
                    ('40301648', 'CK total (creatinofosfoquinase)'), ('40301656', 'CK-MB (massa)'), ('40302571', 'Troponina'),
                    ('40308391', 'PCR quantitativa (proteína C reativa)'), ('40316270', 'Ferritina'), ('40301842', 'Ferro sérico'),
                    ('40302520', 'Transferrina'), ('40321231', 'Índice de saturação de ferro'), ('40301150', 'Ácido úrico'),
                    ('40301605', 'Colesterol total'), ('40301583', 'Colesterol HDL'), ('40301591', 'Colesterol LDL'), ('40302695', 'Colesterol VLDL'),
                    ('40302750', 'Perfil lipídico (lipidograma)'), ('40302547', 'Triglicerídeos'), ('40301109', 'Lactato')]),
    ('Eletrólitos', [('40302423', 'Sódio (Na)'), ('40302318', 'Potássio (K)'), ('40301559', 'Cloro (Cl)'), ('40302237', 'Magnésio (Mg)'),
                     ('40301400', 'Cálcio total'), ('40301419', 'Cálcio iônico'), ('40301931', 'Fósforo')]),
    ('Urina', [('40311210', 'Urina rotina (EAS)'), ('40310213', 'Urocultura (com contagem de colônias)'), ('40301508', 'Clearance de creatinina'),
               ('40311171', 'Microalbuminúria')]),
    ('Hormônios', [('40316521', 'TSH'), ('40316491', 'T4 livre'), ('40316556', 'T3 total'), ('40316416', 'Prolactina'), ('40316335', 'LH'),
                   ('40316289', 'FSH'), ('40316246', 'Estradiol'), ('40316513', 'Testosterona total'), ('40316408', 'Progesterona'),
                   ('40305767', 'Beta-HCG quantitativo'), ('40316149', 'PSA total'), ('40316130', 'PSA livre'), ('40316360', 'Insulina'),
                   ('40316190', 'Cortisol'), ('40316424', 'PTH'), ('40302830', 'Vitamina D (25-hidroxi)'), ('40316572', 'Vitamina B12')]),
    ('Infecção e sorologias', [('40310248', 'Hemocultura (por amostra)'), ('40302687', 'Procalcitonina'), ('40307182', 'HIV 1+2 (anticorpos)'),
                               ('40307760', 'Sífilis - VDRL'), ('40307735', 'Sífilis - FTA-ABS IgG'), ('40307743', 'Sífilis - FTA-ABS IgM'),
                               ('40307018', 'Hepatite B - HBsAg'), ('40306992', 'Hepatite B - Anti-HBs'), ('40306950', 'Hepatite B - Anti-HBc IgG'),
                               ('40306968', 'Hepatite B - Anti-HBc IgM'), ('40307026', 'Hepatite C - Anti-HCV'), ('40324192', 'Dengue - antígeno NS1'),
                               ('40306798', 'Dengue - IgG e IgM'), ('40307824', 'Toxoplasmose IgG'), ('40307832', 'Toxoplasmose IgM'),
                               ('40307697', 'Rubéola IgG'), ('40307700', 'Rubéola IgM'), ('40306666', 'Citomegalovírus IgG'), ('40306674', 'Citomegalovírus IgM'),
                               ('40306445', 'ASLO'), ('40306615', 'Chagas IgG')]),
    ('Gasometria', [('40302016', 'Gasometria (pH, pCO2, SA, O2, excesso de base)'), ('40302024', 'Gasometria com Hb, Ht, eletrólitos, glicose e lactato')]),
    ('Fezes', [('40303110', 'Parasitológico de fezes'), ('40310175', 'Coprocultura'), ('40303136', 'Sangue oculto nas fezes'), ('40303055', 'Gordura fecal')]),
]

frequentes = [[cat, [item(c, n) for c, n in lista]] for cat, lista in FREQUENTES]
usados = {x[0] for _, l in frequentes for x in l}
lab_resto = [item(k) for k in sorted(T) if (k.startswith('403') or k.startswith('405')) and k not in usados]

# ── Imagem e métodos diagnósticos
EXCLUIR = ('40710', '40812', '40813', '40814', '41002')
GRUPOS = ('401', '407', '408', '409', '410', '411', '413', '414', '415')


def modalidade(tuss, nome):
    n = unicodedata.normalize('NFD', nome).encode('ascii', 'ignore').decode().lower()
    if re.search(r'biopsia|puncao|mamotomia|marcacao pre-cir|drenagem|marcador de local', n) and 'broncografia' not in n and not n.startswith('artro'): return 'PROC'   # procedimentos guiados por imagem, não o exame
    if n.startswith('rx - tomografia'): return 'TC'   # ex.: 40807070, que a TUSS põe no grupo de radiologia
    if n.startswith('rx'): return 'RX'
    if n.startswith('us'): return 'USG'
    if n.startswith('tc'): return 'TC'
    if n.startswith('rm') or 'ressonancia' in n: return 'RNM'
    if n.startswith('mamografia'): return 'MMG'
    if n.startswith('ecg') or 'ergometrico' in n or 'eletrocardiograma' in n: return 'ECG'
    if tuss.startswith('407'): return 'MN'
    if tuss.startswith('4090'): return 'USG'
    if tuss.startswith('410'): return 'TC'
    if tuss.startswith('411'): return 'RNM'
    if tuss.startswith('408'): return 'RX'
    return 'OUTROS'


imagem = []
for k in sorted(T):
    if k.startswith(GRUPOS) and not k.startswith(EXCLUIR):
        it = item(k)
        imagem.append(it + [modalidade(k, it[1])])

cab = '// GERADO por scripts/gerarExamesTuss.py a partir do mapeamento oficial TUSS x SIGTAP da ANS (TUSS 22, 06/2016). Não editar à mão.\n'
cab += '// Itens: [código TUSS, nome TUSS, código SUS (SIGTAP, 10 dígitos; vazio se não houver mapeamento seguro), nome do procedimento SIGTAP'
open('public/src/data/examesLabTuss.js', 'w', encoding='utf-8').write(
    cab + ']\n\n/** Exames mais pedidos, agrupados. */\nexport const LAB_FREQUENTES = ' + json.dumps(frequentes, ensure_ascii=False, separators=(',', ':')) +
    ';\n\n/** Demais exames de laboratório e genética do TUSS (aparecem só na busca). */\nexport const LAB_CATALOGO = ' + json.dumps(lab_resto, ensure_ascii=False, separators=(',', ':')) + ';\n')
open('public/src/data/examesImagemTuss.js', 'w', encoding='utf-8').write(
    cab + ', modalidade]\n\n/** Exames de imagem e métodos diagnósticos do TUSS (busca). */\nexport const IMAGEM_CATALOGO = ' + json.dumps(imagem, ensure_ascii=False, separators=(',', ':')) + ';\n')
tot = len(lab_resto) + sum(len(l) for _, l in frequentes)
print(f'laboratório: {tot} exames ({sum(len(l) for _, l in frequentes)} frequentes); imagem: {len(imagem)}')
print('com SUS: lab', sum(1 for x in lab_resto if x[2]) + sum(1 for _, l in frequentes for x in l if x[2]), '| imagem', sum(1 for x in imagem if x[2]))
