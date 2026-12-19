// Modelos de laudo de ultrassonografia (aba "Laudos US" do módulo do médico).
// TODO o conteúdo clínico abaixo (frases de normalidade, achados e impressões) é texto de partida "a conferir":
// só o João marca "revisado". Nenhum valor de referência ou conduta entra aqui (o médico decide e digita).
//
// Formato de um modelo:
//   { id, titulo, grupo: 'geral'|'segmentar', status: 'a_conferir', orgaos: [Orgao] }
// Orgao:
//   { id, nome, normal,                       // frase usada quando o médico marca "Normal"
//     medidas?: [{ id, rotulo, unid, dec }],  // campos numéricos (dec: aceita decimal)
//     calculos?: [{ id, rotulo, unid, tipo: 'elipsoide', de: [idMedida, idMedida, idMedida] }],
//     opcoes?: [{ id, rotulo, grupo?, achado, impressao? }] }   // opções do "Alterado"; mesmo `grupo` = escolhe só uma

const cisto = { id: 'cisto', rotulo: 'Cisto simples', achado: 'Imagem anecoica, de paredes finas e reforço acústico posterior, compatível com cisto simples (descrever local e medida nos comentários).', impressao: 'Cisto simples.' };

const rim = (lado) => ({
    id: `rim_${lado}`,
    nome: `Rim ${lado}`,
    normal: `Rim ${lado} de topografia, dimensões e contornos normais, com boa diferenciação corticomedular. Sem sinais de litíase ou de dilatação do sistema coletor.`,
    medidas: [
        { id: 'comp', rotulo: 'Comprimento', unid: 'cm', dec: true },
        { id: 'parenq', rotulo: 'Espessura do parênquima', unid: 'mm', dec: true },
    ],
    opcoes: [
        { ...cisto },
        { id: 'litiase', rotulo: 'Litíase', achado: `Imagem(ns) hiperecogênica(s) com sombra acústica posterior no rim ${lado}, compatível(is) com cálculo(s) (descrever número, local e medida nos comentários).`, impressao: `Litíase renal ${lado}.` },
        { id: 'hidro_leve', rotulo: 'Dilatação do sistema coletor: leve', grupo: 'hidro', achado: `Dilatação leve do sistema pielocalicial do rim ${lado}.`, impressao: `Ectasia pielocalicial leve à ${lado === 'direito' ? 'direita' : 'esquerda'}.` },
        { id: 'hidro_mod', rotulo: 'Dilatação do sistema coletor: moderada', grupo: 'hidro', achado: `Dilatação moderada do sistema pielocalicial do rim ${lado}.`, impressao: `Hidronefrose moderada à ${lado === 'direito' ? 'direita' : 'esquerda'}.` },
        { id: 'hidro_acent', rotulo: 'Dilatação do sistema coletor: acentuada', grupo: 'hidro', achado: `Dilatação acentuada do sistema pielocalicial do rim ${lado}, com afilamento do parênquima.`, impressao: `Hidronefrose acentuada à ${lado === 'direito' ? 'direita' : 'esquerda'}.` },
        { id: 'ecogenicidade', rotulo: 'Aumento da ecogenicidade cortical', achado: `Aumento da ecogenicidade do parênquima do rim ${lado}, com redução da diferenciação corticomedular.`, impressao: `Alteração da ecogenicidade do parênquima renal ${lado}.` },
    ],
});

const MODELOS_BASE = [
    {
        id: 'abdome-total',
        titulo: 'Ultrassonografia de abdome total',
        grupo: 'geral',
        status: 'a_conferir',
        orgaos: [
            {
                id: 'figado', nome: 'Fígado',
                normal: 'Fígado de dimensões normais, contornos regulares, bordas finas e ecotextura homogênea, sem lesões focais evidentes.',
                medidas: [{ id: 'lobo_dir', rotulo: 'Lobo direito (maior eixo)', unid: 'cm', dec: true }],
                opcoes: [
                    { id: 'esteatose_leve', rotulo: 'Esteatose: leve', grupo: 'esteatose', achado: 'Aumento difuso e discreto da ecogenicidade do parênquima hepático, sugestivo de esteatose de grau leve.', impressao: 'Esteatose hepática leve.' },
                    { id: 'esteatose_mod', rotulo: 'Esteatose: moderada', grupo: 'esteatose', achado: 'Aumento difuso da ecogenicidade do parênquima hepático, com atenuação do feixe sônico, sugestivo de esteatose de grau moderado.', impressao: 'Esteatose hepática moderada.' },
                    { id: 'esteatose_acent', rotulo: 'Esteatose: acentuada', grupo: 'esteatose', achado: 'Aumento difuso e acentuado da ecogenicidade do parênquima hepático, com importante atenuação do feixe sônico e dificuldade de visualização das estruturas profundas, sugestivo de esteatose de grau acentuado.', impressao: 'Esteatose hepática acentuada.' },
                    { id: 'hepatomegalia', rotulo: 'Hepatomegalia', achado: 'Fígado com dimensões aumentadas.', impressao: 'Hepatomegalia.' },
                    { id: 'cisto', ...cisto },
                    { id: 'lesao_focal', rotulo: 'Lesão focal (descrever)', achado: 'Lesão focal hepática (descrever características, local e medidas nos comentários).', impressao: 'Lesão focal hepática (ver descrição).' },
                ],
            },
            {
                id: 'vias_biliares', nome: 'Vias biliares',
                normal: 'Vias biliares intra-hepáticas sem dilatação. Colédoco de calibre normal.',
                medidas: [{ id: 'coledoco', rotulo: 'Colédoco', unid: 'mm', dec: true }],
                opcoes: [
                    { id: 'dilatacao', rotulo: 'Dilatação das vias biliares', achado: 'Dilatação das vias biliares (descrever segmento e calibre nos comentários).', impressao: 'Dilatação das vias biliares.' },
                ],
            },
            {
                id: 'vesicula', nome: 'Vesícula biliar',
                normal: 'Vesícula biliar com paredes finas e conteúdo anecoico, sem cálculos.',
                medidas: [{ id: 'parede', rotulo: 'Espessura da parede', unid: 'mm', dec: true }],
                opcoes: [
                    { id: 'litiase', rotulo: 'Litíase', grupo: 'estado', achado: 'Imagem(ns) hiperecogênica(s), móvel(is), com sombra acústica posterior, no interior da vesícula, compatível(is) com cálculo(s) (descrever número e medida nos comentários).', impressao: 'Colelitíase.' },
                    { id: 'polipo', rotulo: 'Imagem polipoide', grupo: 'estado', achado: 'Imagem ecogênica, fixa à parede, sem sombra acústica posterior, sugestiva de pólipo (descrever medida nos comentários).', impressao: 'Pólipo vesicular.' },
                    { id: 'espessamento', rotulo: 'Espessamento parietal', grupo: 'estado', achado: 'Espessamento da parede da vesícula biliar.', impressao: 'Espessamento parietal da vesícula biliar.' },
                    { id: 'ausente', rotulo: 'Ausente (colecistectomia)', grupo: 'estado', achado: 'Vesícula biliar não visualizada (antecedente de colecistectomia).', impressao: 'Status pós-colecistectomia.' },
                ],
            },
            {
                id: 'pancreas', nome: 'Pâncreas',
                normal: 'Pâncreas com dimensões e ecotextura normais nos segmentos visualizados.',
                opcoes: [
                    { id: 'limitado', rotulo: 'Visualização parcial (gases)', achado: 'Pâncreas parcialmente visualizado por interposição gasosa.', impressao: 'Avaliação do pâncreas limitada por interposição gasosa.' },
                    { id: 'lesao', rotulo: 'Alteração (descrever)', achado: 'Alteração pancreática (descrever nos comentários).', impressao: 'Alteração pancreática (ver descrição).' },
                ],
            },
            {
                id: 'baco', nome: 'Baço',
                normal: 'Baço de dimensões normais, contornos regulares e ecotextura homogênea.',
                medidas: [{ id: 'eixo', rotulo: 'Maior eixo', unid: 'cm', dec: true }],
                opcoes: [
                    { id: 'esplenomegalia', rotulo: 'Esplenomegalia', achado: 'Baço com dimensões aumentadas.', impressao: 'Esplenomegalia.' },
                    { id: 'acessorio', rotulo: 'Baço acessório', achado: 'Imagem nodular de ecotextura semelhante à do baço, junto ao hilo esplênico, compatível com baço acessório.', impressao: 'Baço acessório.' },
                ],
            },
            rim('direito'),
            rim('esquerdo'),
            {
                id: 'bexiga', nome: 'Bexiga',
                normal: 'Bexiga com paredes finas, regulares e conteúdo anecoico, sem alterações.',
                opcoes: [
                    { id: 'calculo', rotulo: 'Cálculo', achado: 'Imagem hiperecogênica móvel, com sombra acústica posterior, no interior da bexiga, compatível com cálculo (descrever medida nos comentários).', impressao: 'Litíase vesical.' },
                    { id: 'espessamento', rotulo: 'Espessamento parietal', achado: 'Espessamento da parede vesical (descrever nos comentários).', impressao: 'Espessamento parietal vesical.' },
                ],
            },
            {
                id: 'liquido_livre', nome: 'Cavidade abdominal',
                normal: 'Ausência de líquido livre na cavidade abdominal.',
                opcoes: [
                    { id: 'liquido', rotulo: 'Líquido livre', achado: 'Líquido livre na cavidade abdominal (descrever quantidade e local nos comentários).', impressao: 'Líquido livre na cavidade abdominal.' },
                ],
            },
        ],
    },
    {
        id: 'tireoide',
        titulo: 'Ultrassonografia de tireoide',
        grupo: 'segmentar',
        status: 'a_conferir',
        orgaos: [
            ...['direito', 'esquerdo'].map((lado) => ({
                id: `lobo_${lado}`, nome: `Lobo ${lado}`,
                normal: `Lobo ${lado} de topografia e contornos normais, com ecotextura homogênea, sem nódulos.`,
                medidas: [
                    { id: 'comp', rotulo: 'Comprimento', unid: 'cm', dec: true },
                    { id: 'larg', rotulo: 'Largura', unid: 'cm', dec: true },
                    { id: 'ap', rotulo: 'Diâmetro anteroposterior', unid: 'cm', dec: true },
                ],
                calculos: [{ id: 'volume', rotulo: 'Volume estimado', unid: 'mL', tipo: 'elipsoide', de: ['comp', 'larg', 'ap'] }],
                opcoes: [
                    { id: 'nodulo', rotulo: 'Nódulo (descrever)', achado: `Nódulo no lobo ${lado} (descrever local, medidas, ecogenicidade, contornos, calcificações e vascularização nos comentários).`, impressao: `Nódulo no lobo ${lado} da tireoide (ver descrição).` },
                    { id: 'cisto', ...cisto },
                    { id: 'heterogeneo', rotulo: 'Ecotextura heterogênea', achado: `Ecotextura do lobo ${lado} heterogênea.`, impressao: 'Ecotextura glandular heterogênea.' },
                    { id: 'aumentado', rotulo: 'Dimensões aumentadas', achado: `Lobo ${lado} com dimensões aumentadas.`, impressao: `Aumento volumétrico do lobo ${lado}.` },
                ],
            })),
            {
                id: 'istmo', nome: 'Istmo',
                normal: 'Istmo de espessura normal e ecotextura homogênea.',
                medidas: [{ id: 'espessura', rotulo: 'Espessura', unid: 'mm', dec: true }],
                opcoes: [
                    { id: 'nodulo', rotulo: 'Nódulo (descrever)', achado: 'Nódulo no istmo (descrever características e medidas nos comentários).', impressao: 'Nódulo no istmo da tireoide (ver descrição).' },
                ],
            },
            {
                id: 'linfonodos', nome: 'Linfonodos cervicais',
                normal: 'Não há linfonodomegalias cervicais evidentes ao método.',
                opcoes: [
                    { id: 'linfonodo', rotulo: 'Linfonodo alterado (descrever)', achado: 'Linfonodo(s) cervical(is) com alteração (descrever nível, medidas e características nos comentários).', impressao: 'Linfonodo(s) cervical(is) alterado(s) (ver descrição).' },
                ],
            },
        ],
    },
];

// --- Etapa 2: modelos montados com os órgãos do abdome total e órgãos novos ---
const org = (id) => MODELOS_BASE[0].orgaos.find((o) => o.id === id);
const MED3 = [
    { id: 'comp', rotulo: 'Comprimento', unid: 'cm', dec: true },
    { id: 'larg', rotulo: 'Largura', unid: 'cm', dec: true },
    { id: 'ap', rotulo: 'Diâmetro anteroposterior', unid: 'cm', dec: true },
];
const VOLUME = [{ id: 'volume', rotulo: 'Volume estimado', unid: 'mL', tipo: 'elipsoide', de: ['comp', 'larg', 'ap'] }];
const bexigaMedida = { ...org('bexiga'), medidas: MED3, calculos: VOLUME };

const ovario = (l) => ({
    id: `ovario_${l}`, nome: `Ovário ${l}`,
    normal: `Ovário ${l} de topografia habitual, com dimensões e ecotextura normais, sem massas.`,
    medidas: MED3, calculos: VOLUME,
    opcoes: [
        { id: 'cisto', ...cisto },
        { id: 'cistica_complexa', rotulo: 'Imagem cística complexa (descrever)', achado: `Imagem cística com conteúdo ou septos no ovário ${l} (descrever características, medidas e vascularização nos comentários).`, impressao: `Imagem cística complexa no ovário ${l} (ver descrição).` },
        { id: 'solida', rotulo: 'Imagem sólida (descrever)', achado: `Imagem sólida no ovário ${l} (descrever características e medidas nos comentários).`, impressao: `Imagem sólida no ovário ${l} (ver descrição).` },
        { id: 'nao_visualizado', rotulo: 'Não visualizado', achado: `Ovário ${l} não visualizado.`, impressao: `Ovário ${l} não visualizado.` },
    ],
});

MODELOS_BASE.push(
    {
        id: 'abdome-superior',
        titulo: 'Ultrassonografia de abdome superior',
        grupo: 'geral',
        status: 'a_conferir',
        orgaos: ['figado', 'vias_biliares', 'vesicula', 'pancreas', 'baco', 'liquido_livre'].map(org),
    },
    {
        id: 'vias-urinarias',
        titulo: 'Ultrassonografia de vias urinárias',
        grupo: 'geral',
        status: 'a_conferir',
        orgaos: [
            org('rim_direito'), org('rim_esquerdo'), bexigaMedida,
            {
                id: 'prostata', nome: 'Próstata (via abdominal)',
                normal: 'Próstata de contornos regulares e ecotextura homogênea.',
                medidas: MED3, calculos: VOLUME,
                opcoes: [
                    { id: 'aumentada', rotulo: 'Dimensões aumentadas', achado: 'Próstata com dimensões aumentadas.', impressao: 'Aumento do volume prostático.' },
                    { id: 'nodulo', rotulo: 'Imagem nodular (descrever)', achado: 'Imagem nodular na próstata (descrever local e medidas nos comentários).', impressao: 'Imagem nodular prostática (ver descrição).' },
                ],
            },
        ],
    },
    {
        id: 'pelve-feminina',
        titulo: 'Ultrassonografia pélvica (feminina)',
        grupo: 'geral',
        status: 'a_conferir',
        orgaos: [
            {
                id: 'utero', nome: 'Útero',
                normal: 'Útero de topografia habitual, contornos regulares e ecotextura miometrial homogênea.',
                medidas: MED3, calculos: VOLUME,
                opcoes: [
                    { id: 'mioma', rotulo: 'Nódulo miometrial (descrever)', achado: 'Nódulo(s) miometrial(is) sugestivo(s) de leiomioma (descrever número, local e medidas nos comentários).', impressao: 'Nódulo(s) miometrial(is) (ver descrição).' },
                    { id: 'diu', rotulo: 'Dispositivo intrauterino', achado: 'Imagem linear hiperecogênica no interior da cavidade uterina, compatível com dispositivo intrauterino.', impressao: 'Dispositivo intrauterino tópico.' },
                    { id: 'alterado_outro', rotulo: 'Outra alteração (descrever)', achado: 'Alteração uterina (descrever nos comentários).', impressao: 'Alteração uterina (ver descrição).' },
                ],
            },
            {
                id: 'endometrio', nome: 'Endométrio',
                normal: 'Eco endometrial linear e regular.',
                medidas: [{ id: 'espessura', rotulo: 'Espessura', unid: 'mm', dec: true }],
                opcoes: [
                    { id: 'espessado', rotulo: 'Espessado (descrever)', achado: 'Eco endometrial espessado (descrever aspecto nos comentários).', impressao: 'Espessamento endometrial (ver descrição).' },
                    { id: 'liquido', rotulo: 'Líquido na cavidade', achado: 'Pequena quantidade de líquido na cavidade endometrial.', impressao: 'Líquido na cavidade endometrial.' },
                ],
            },
            ovario('direito'), ovario('esquerdo'),
            {
                id: 'fundo_saco', nome: 'Fundo de saco',
                normal: 'Fundo de saco posterior livre.',
                opcoes: [{ id: 'liquido', rotulo: 'Líquido livre', achado: 'Líquido livre no fundo de saco posterior (descrever quantidade nos comentários).', impressao: 'Líquido livre pélvico.' }],
            },
            bexigaMedida,
        ],
    },
);

export const MODELOS_LAUDO_US = MODELOS_BASE;

export const acharModeloLaudo = (id) => MODELOS_LAUDO_US.find((m) => m.id === id) || null;
