// Configuração FEITA À MÃO dos catálogos de exames (TUSS x SUS). Usada por scripts/gerarExamesTuss.py (cópia idêntica lá)
// e por public/src/utils/examesCatalogo.js (importação pelo Super Admin). Alterar os dois lados; examesTuss.test.mjs confere.

/** Exames de laboratório mais pedidos, por categoria: [código TUSS, nome exibido]. Os códigos precisam existir na tabela TUSS 22. */
export const LAB_FREQUENTES_CFG = [
    ['Hematologia', [['40304361', 'Hemograma completo'], ['40304558', 'Reticulócitos'], ['40304370', 'VHS (velocidade de hemossedimentação)'],
        ['40304590', 'Tempo de protrombina (TP / INR)'], ['40304639', 'TTPA (tempo de tromboplastina parcial ativada)'],
        ['40304922', 'Coagulograma completo'], ['40304612', 'Tempo de sangramento (Ivy)'], ['40304582', 'Tempo de coagulação'],
        ['40304264', 'Fibrinogênio'], ['40304906', 'D-dímero']]],
    ['Bioquímica', [['40302040', 'Glicose (glicemia)'], ['40302733', 'Hemoglobina glicada (HbA1c)'], ['40301630', 'Creatinina'], ['40302580', 'Ureia'],
        ['40302504', 'TGO (AST)'], ['40302512', 'TGP (ALT)'], ['40301990', 'GGT (gama-glutamil transferase)'], ['40301885', 'Fosfatase alcalina'],
        ['40301397', 'Bilirrubinas (total e frações)'], ['40302377', 'Proteínas totais'], ['40302385', 'Proteínas totais, albumina e globulina'],
        ['40301222', 'Albumina'], ['40301281', 'Amilase'], ['40302199', 'Lipase'], ['40301729', 'LDH (desidrogenase láctica)'],
        ['40301648', 'CK total (creatinofosfoquinase)'], ['40301656', 'CK-MB (massa)'], ['40302571', 'Troponina'],
        ['40308391', 'PCR quantitativa (proteína C reativa)'], ['40316270', 'Ferritina'], ['40301842', 'Ferro sérico'],
        ['40302520', 'Transferrina'], ['40321231', 'Índice de saturação de ferro'], ['40301150', 'Ácido úrico'],
        ['40301605', 'Colesterol total'], ['40301583', 'Colesterol HDL'], ['40301591', 'Colesterol LDL'], ['40302695', 'Colesterol VLDL'],
        ['40302750', 'Perfil lipídico (lipidograma)'], ['40302547', 'Triglicerídeos'], ['40301109', 'Lactato']]],
    ['Eletrólitos', [['40302423', 'Sódio (Na)'], ['40302318', 'Potássio (K)'], ['40301559', 'Cloro (Cl)'], ['40302237', 'Magnésio (Mg)'],
        ['40301400', 'Cálcio total'], ['40301419', 'Cálcio iônico'], ['40301931', 'Fósforo']]],
    ['Urina', [['40311210', 'Urina rotina (EAS)'], ['40310213', 'Urocultura (com contagem de colônias)'], ['40301508', 'Clearance de creatinina'],
        ['40311171', 'Microalbuminúria']]],
    ['Hormônios', [['40316521', 'TSH'], ['40316491', 'T4 livre'], ['40316556', 'T3 total'], ['40316416', 'Prolactina'], ['40316335', 'LH'],
        ['40316289', 'FSH'], ['40316246', 'Estradiol'], ['40316513', 'Testosterona total'], ['40316408', 'Progesterona'],
        ['40305767', 'Beta-HCG quantitativo'], ['40316149', 'PSA total'], ['40316130', 'PSA livre'], ['40316360', 'Insulina'],
        ['40316190', 'Cortisol'], ['40316424', 'PTH'], ['40302830', 'Vitamina D (25-hidroxi)'], ['40316572', 'Vitamina B12']]],
    ['Infecção e sorologias', [['40310248', 'Hemocultura (por amostra)'], ['40302687', 'Procalcitonina'], ['40307182', 'HIV 1+2 (anticorpos)'],
        ['40307760', 'Sífilis - VDRL'], ['40307735', 'Sífilis - FTA-ABS IgG'], ['40307743', 'Sífilis - FTA-ABS IgM'],
        ['40307018', 'Hepatite B - HBsAg'], ['40306992', 'Hepatite B - Anti-HBs'], ['40306950', 'Hepatite B - Anti-HBc IgG'],
        ['40306968', 'Hepatite B - Anti-HBc IgM'], ['40307026', 'Hepatite C - Anti-HCV'], ['40324192', 'Dengue - antígeno NS1'],
        ['40306798', 'Dengue - IgG e IgM'], ['40307824', 'Toxoplasmose IgG'], ['40307832', 'Toxoplasmose IgM'],
        ['40307697', 'Rubéola IgG'], ['40307700', 'Rubéola IgM'], ['40306666', 'Citomegalovírus IgG'], ['40306674', 'Citomegalovírus IgM'],
        ['40306445', 'ASLO'], ['40306615', 'Chagas IgG']]],
    ['Gasometria', [['40302016', 'Gasometria (pH, pCO2, SA, O2, excesso de base)'], ['40302024', 'Gasometria com Hb, Ht, eletrólitos, glicose e lactato']]],
    ['Fezes', [['40303110', 'Parasitológico de fezes'], ['40310175', 'Coprocultura'], ['40303136', 'Sangue oculto nas fezes'], ['40303055', 'Gordura fecal']]],
];

/** SUS escolhido à mão quando o TUSS tem vários procedimentos SIGTAP no mapeamento oficial (vale só se constar entre os mapeados). */
export const SUS_ESCOLHIDO = {
    '40304361': '0202020380',  // Hemograma completo
    '40302040': '0202010473',  // Dosagem de glicose
    '40301885': '0202010422',  // Fosfatase alcalina
    '40311210': '0202050017',  // Urina rotina: caracteres físicos, elementos e sedimento
    '40316491': '0202060381',  // T4 livre
    '40307760': '0202031110',  // VDRL
    '40307824': '0202030768',  // Toxoplasmose IgG
    '40302016': '0202010732',  // Gasometria (pH, pCO2, pO2, bicarbonato...)
    '40303110': '0202040127',  // Parasitológico de fezes: ovos e cistos de parasitas
};

/** Grupos TUSS de laboratório e de imagem/métodos diagnósticos (mesmas regras do gerarExamesTuss.py). */
export const GRUPOS_LAB = ['403', '405'];
export const GRUPOS_IMAGEM = ['401', '407', '408', '409', '410', '411', '413', '414', '415'];
export const EXCLUIR_IMAGEM = ['40710', '40812', '40813', '40814', '41002'];
