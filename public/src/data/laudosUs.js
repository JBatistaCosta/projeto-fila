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

// --- Etapa 3: exames segmentares ---
const LADOS = ['direito', 'esquerdo'];
const fem = (l) => (l === 'direito' ? 'direita' : 'esquerda');
const porLado = (fn) => LADOS.map(fn);
const nodulo = (alvo) => ({ id: 'nodulo', rotulo: 'Nódulo/lesão (descrever)', achado: `Nódulo ou lesão ${alvo} (descrever local, medidas, contornos, ecotextura e vascularização nos comentários).`, impressao: `Nódulo ou lesão ${alvo} (ver descrição).` });
const colecao = (alvo) => ({ id: 'colecao', rotulo: 'Coleção líquida', achado: `Coleção líquida ${alvo} (descrever medidas e conteúdo nos comentários).`, impressao: `Coleção líquida ${alvo}.` });
const linfonodos = (nome, normal) => ({
    id: 'linfonodos', nome, normal,
    opcoes: [{ id: 'linfonodo', rotulo: 'Linfonodo alterado (descrever)', achado: 'Linfonodo(s) com alteração (descrever nível, medidas e características nos comentários).', impressao: 'Linfonodo(s) alterado(s) (ver descrição).' }],
});

MODELOS_BASE.push(
    {
        id: 'partes-moles',
        titulo: 'Ultrassonografia de partes moles',
        grupo: 'segmentar',
        status: 'a_conferir',
        orgaos: [
            {
                id: 'pele_subcutaneo', nome: 'Pele e tecido subcutâneo',
                normal: 'Pele e tecido subcutâneo com espessura e ecotextura habituais, sem coleções ou massas.',
                medidas: MED3,
                opcoes: [
                    nodulo('na pele ou no tecido subcutâneo'), colecao('no tecido subcutâneo'),
                    { id: 'edema', rotulo: 'Edema/espessamento difuso', achado: 'Espessamento e aumento difuso da ecogenicidade do tecido subcutâneo, com aspecto de edema.', impressao: 'Edema do tecido subcutâneo.' },
                ],
            },
            {
                id: 'planos_musculares', nome: 'Planos musculares e fasciais',
                normal: 'Planos musculares e fasciais com arquitetura e ecotextura habituais, sem coleções ou massas.',
                opcoes: [nodulo('muscular ou fascial'), colecao('intermuscular')],
            },
            {
                id: 'parede', nome: 'Falha da parede (hérnia)',
                normal: 'Não há falhas parietais evidentes ao método, em repouso e à manobra de Valsalva.',
                opcoes: [{ id: 'hernia', rotulo: 'Falha parietal (descrever)', achado: 'Falha parietal com herniação de conteúdo (descrever local, dimensões do colo e conteúdo nos comentários).', impressao: 'Hérnia da parede (ver descrição).' }],
            },
            linfonodos('Linfonodos regionais', 'Não há linfonodomegalias regionais evidentes ao método.'),
        ],
    },
    {
        id: 'mamas',
        titulo: 'Ultrassonografia de mamas',
        grupo: 'segmentar',
        status: 'a_conferir',
        orgaos: [
            ...porLado((l) => ({
                id: `mama_${l}`, nome: `Mama ${fem(l)}`,
                normal: `Mama ${fem(l)} com parênquima de ecotextura habitual, sem nódulos, cistos ou ectasia ductal evidentes.`,
                opcoes: [
                    { id: 'cisto', ...cisto },
                    { id: 'nodulo_solido', rotulo: 'Nódulo sólido (descrever)', achado: `Nódulo sólido na mama ${fem(l)} (descrever local, medidas, forma, orientação, margens, ecotextura e vascularização nos comentários).`, impressao: `Nódulo sólido na mama ${fem(l)} (ver descrição).` },
                    { id: 'ectasia', rotulo: 'Ectasia ductal', achado: `Ectasia de ductos na mama ${fem(l)} (descrever local e calibre nos comentários).`, impressao: `Ectasia ductal na mama ${fem(l)}.` },
                    { id: 'protese', rotulo: 'Prótese mamária', achado: `Prótese mamária na mama ${fem(l)} (descrever posição e integridade aparente nos comentários).`, impressao: `Prótese mamária na mama ${fem(l)}.` },
                ],
            })),
            ...porLado((l) => linfonodos(`Região axilar ${fem(l)}`, `Região axilar ${fem(l)} sem linfonodomegalias ou alterações morfológicas evidentes.`)).map((o, i) => ({ ...o, id: `axila_${LADOS[i]}` })),
        ],
    },
    {
        id: 'bolsa-escrotal',
        titulo: 'Ultrassonografia de bolsa escrotal',
        grupo: 'segmentar',
        status: 'a_conferir',
        orgaos: [
            ...porLado((l) => ({
                id: `testiculo_${l}`, nome: `Testículo ${l}`,
                normal: `Testículo ${l} tópico, de contornos regulares e ecotextura homogênea, sem lesões focais.`,
                medidas: MED3, calculos: VOLUME,
                opcoes: [
                    { id: 'nodulo', rotulo: 'Lesão focal (descrever)', achado: `Lesão focal no testículo ${l} (descrever local, medidas e vascularização nos comentários).`, impressao: `Lesão focal no testículo ${l} (ver descrição).` },
                    { id: 'microlitiase', rotulo: 'Microcalcificações', achado: `Múltiplos focos hiperecogênicos puntiformes no parênquima do testículo ${l}, sem sombra acústica (descrever quantidade nos comentários).`, impressao: `Microcalcificações no testículo ${l}.` },
                    { id: 'ausente', rotulo: 'Não visualizado na bolsa', achado: `Testículo ${l} não visualizado na bolsa escrotal.`, impressao: `Testículo ${l} não visualizado na bolsa.` },
                ],
            })),
            ...porLado((l) => ({
                id: `epididimo_${l}`, nome: `Epidídimo ${l}`,
                normal: `Epidídimo ${l} com dimensões e ecotextura habituais.`,
                opcoes: [
                    { id: 'aumentado', rotulo: 'Aumentado/heterogêneo', achado: `Epidídimo ${l} com dimensões aumentadas e ecotextura heterogênea (descrever medidas e vascularização nos comentários).`, impressao: `Alteração do epidídimo ${l} (ver descrição).` },
                    { id: 'cisto', ...cisto },
                ],
            })),
            ...porLado((l) => ({
                id: `tunica_${l}`, nome: `Túnica vaginal ${fem(l)}`,
                normal: `Sem hidrocele ${l === 'direito' ? 'à direita' : 'à esquerda'}.`,
                opcoes: [
                    { id: 'hidrocele', rotulo: 'Hidrocele', achado: `Líquido entre as lâminas da túnica vaginal ${l === 'direito' ? 'à direita' : 'à esquerda'} (descrever quantidade e conteúdo nos comentários).`, impressao: `Hidrocele ${l === 'direito' ? 'à direita' : 'à esquerda'}.` },
                ],
            })),
            ...porLado((l) => ({
                id: `plexo_${l}`, nome: `Veias do plexo pampiniforme ${fem(l)}`,
                normal: `Veias do plexo pampiniforme ${l === 'direito' ? 'à direita' : 'à esquerda'} sem dilatação evidente.`,
                medidas: [{ id: 'veia', rotulo: 'Maior diâmetro venoso', unid: 'mm', dec: true }],
                opcoes: [
                    { id: 'varicocele', rotulo: 'Veias dilatadas (descrever)', achado: `Veias do plexo pampiniforme ${l === 'direito' ? 'à direita' : 'à esquerda'} dilatadas (descrever diâmetro, refluxo ao Valsalva e posição do exame nos comentários).`, impressao: `Dilatação das veias do plexo pampiniforme ${l === 'direito' ? 'à direita' : 'à esquerda'} (ver descrição).` },
                ],
            })),
        ],
    },
    {
        id: 'cervical',
        titulo: 'Ultrassonografia cervical (pescoço)',
        grupo: 'segmentar',
        status: 'a_conferir',
        orgaos: [
            ...porLado((l) => ({
                id: `parotida_${l}`, nome: `Parótida ${fem(l)}`,
                normal: `Parótida ${fem(l)} com dimensões, contornos e ecotextura habituais, sem lesões focais.`,
                opcoes: [nodulo('na parótida'), { id: 'aumentada', rotulo: 'Aumento/heterogeneidade difusa', achado: `Parótida ${fem(l)} com dimensões aumentadas e ecotextura heterogênea.`, impressao: `Alteração difusa da parótida ${fem(l)}.` }],
            })),
            ...porLado((l) => ({
                id: `submandibular_${l}`, nome: `Glândula submandibular ${fem(l)}`,
                normal: `Glândula submandibular ${fem(l)} com dimensões, contornos e ecotextura habituais, sem lesões focais.`,
                opcoes: [nodulo('na glândula submandibular'), { id: 'calculo', rotulo: 'Cálculo', achado: `Imagem hiperecogênica com sombra acústica posterior na glândula submandibular ${fem(l)} ou em seu ducto, compatível com cálculo (descrever medida nos comentários).`, impressao: `Litíase da glândula submandibular ${fem(l)}.` }],
            })),
            linfonodos('Linfonodos cervicais', 'Não há linfonodomegalias cervicais evidentes ao método.'),
            { id: 'massa_cervical', nome: 'Outras estruturas cervicais', normal: 'Partes moles cervicais sem massas ou coleções evidentes.', opcoes: [nodulo('cervical'), colecao('cervical')] },
        ],
    },
    {
        id: 'musculoesqueletico',
        titulo: 'Ultrassonografia musculoesquelética',
        grupo: 'segmentar',
        status: 'a_conferir',
        orgaos: [
            {
                id: 'tendoes', nome: 'Tendões',
                normal: 'Tendões avaliados com espessura, contornos e padrão fibrilar habituais, sem roturas.',
                medidas: [{ id: 'espessura', rotulo: 'Espessura do tendão avaliado', unid: 'mm', dec: true }],
                opcoes: [
                    { id: 'tendinopatia', rotulo: 'Espessamento/alteração do padrão fibrilar', achado: 'Tendão com espessamento e alteração do padrão fibrilar (descrever qual tendão e local nos comentários).', impressao: 'Tendinopatia (ver descrição).' },
                    { id: 'rotura_parcial', rotulo: 'Rotura parcial', grupo: 'rotura', achado: 'Solução de continuidade parcial das fibras do tendão (descrever tendão, local e extensão nos comentários).', impressao: 'Rotura parcial de tendão (ver descrição).' },
                    { id: 'rotura_total', rotulo: 'Rotura completa', grupo: 'rotura', achado: 'Solução de continuidade completa das fibras do tendão (descrever tendão, local, extensão e retração nos comentários).', impressao: 'Rotura completa de tendão (ver descrição).' },
                    { id: 'tenossinovite', rotulo: 'Líquido na bainha', achado: 'Líquido na bainha sinovial do tendão (descrever tendão nos comentários).', impressao: 'Tenossinovite (ver descrição).' },
                ],
            },
            {
                id: 'articulacao', nome: 'Articulação',
                normal: 'Articulação sem derrame ou espessamento sinovial evidentes. Superfícies ósseas regulares.',
                opcoes: [
                    { id: 'derrame', rotulo: 'Derrame articular', achado: 'Derrame articular (descrever quantidade e aspecto nos comentários).', impressao: 'Derrame articular.' },
                    { id: 'sinovite', rotulo: 'Espessamento sinovial', achado: 'Espessamento sinovial (descrever extensão e vascularização ao Doppler nos comentários).', impressao: 'Espessamento sinovial (ver descrição).' },
                    { id: 'osteofitos', rotulo: 'Osteófitos/irregularidades ósseas', achado: 'Irregularidades das superfícies ósseas, com osteófitos marginais (descrever local nos comentários).', impressao: 'Alterações degenerativas articulares (ver descrição).' },
                ],
            },
            {
                id: 'musculos', nome: 'Músculos',
                normal: 'Músculos avaliados com ecotextura e arquitetura fibrilar habituais, sem roturas ou coleções.',
                opcoes: [
                    { id: 'rotura', rotulo: 'Lesão/rotura (descrever)', achado: 'Solução de continuidade das fibras musculares (descrever músculo, local, extensão e coleção associada nos comentários).', impressao: 'Lesão muscular (ver descrição).' },
                    colecao('muscular'),
                ],
            },
            {
                id: 'bursas', nome: 'Bursas e partes moles adjacentes',
                normal: 'Bursas sem distensão líquida. Partes moles adjacentes sem coleções ou massas.',
                opcoes: [{ id: 'bursite', rotulo: 'Distensão líquida da bursa', achado: 'Distensão líquida de bursa (descrever qual bursa e medidas nos comentários).', impressao: 'Bursite (ver descrição).' }, nodulo('nas partes moles adjacentes')],
            },
        ],
    },
    {
        id: 'doppler-venoso-mi',
        titulo: 'Ultrassonografia com Doppler venoso de membros inferiores',
        grupo: 'segmentar',
        status: 'a_conferir',
        orgaos: porLado((l) => ({
            id: `venoso_${l}`, nome: `Sistema venoso do membro inferior ${l}`,
            normal: `Veias do sistema venoso profundo do membro inferior ${l} pérvias, compressíveis, com fluxo fásico e sem refluxo evidente. Veias safenas sem alterações.`,
            medidas: [{ id: 'safena', rotulo: 'Diâmetro da croça da safena magna', unid: 'mm', dec: true }],
            opcoes: [
                { id: 'trombo', rotulo: 'Trombo/perda da compressibilidade (descrever)', achado: `Material ecogênico no lúmen venoso do membro inferior ${l}, com perda da compressibilidade e do fluxo (descrever veia, extensão e aspecto do trombo nos comentários).`, impressao: `Trombose venosa do membro inferior ${l} (ver descrição).` },
                { id: 'refluxo', rotulo: 'Refluxo valvar (descrever)', achado: `Refluxo ao Doppler no membro inferior ${l} (descrever veia, segmento e tempo de refluxo nos comentários).`, impressao: `Insuficiência valvar venosa no membro inferior ${l} (ver descrição).` },
                { id: 'varizes', rotulo: 'Veias varicosas', achado: `Veias superficiais dilatadas e tortuosas no membro inferior ${l} (descrever local e diâmetros nos comentários).`, impressao: `Varizes no membro inferior ${l}.` },
            ],
        })),
    },
    {
        id: 'doppler-carotidas',
        titulo: 'Ultrassonografia com Doppler de carótidas e vertebrais',
        grupo: 'segmentar',
        status: 'a_conferir',
        orgaos: [
            ...porLado((l) => ({
                id: `carotida_${l}`, nome: `Artérias carótidas ${fem(l)}`,
                normal: `Artérias carótida comum, interna e externa ${l === 'direito' ? 'direitas' : 'esquerdas'} com paredes regulares, sem placas e com fluxo laminar.`,
                medidas: [
                    { id: 'imt', rotulo: 'Espessura médio-intimal da carótida comum', unid: 'mm', dec: true },
                    { id: 'vps', rotulo: 'Velocidade de pico sistólico da carótida interna', unid: 'cm/s', dec: true },
                    { id: 'vdf', rotulo: 'Velocidade diastólica final da carótida interna', unid: 'cm/s', dec: true },
                ],
                opcoes: [
                    { id: 'placa', rotulo: 'Placa (descrever)', achado: `Placa ateromatosa na região carotídea ${l === 'direito' ? 'direita' : 'esquerda'} (descrever local, extensão, composição, superfície e grau de redução luminal nos comentários).`, impressao: `Placa ateromatosa carotídea ${l === 'direito' ? 'direita' : 'esquerda'} (ver descrição).` },
                    { id: 'espessamento', rotulo: 'Espessamento médio-intimal', achado: `Espessamento médio-intimal da carótida ${l === 'direito' ? 'direita' : 'esquerda'}.`, impressao: `Espessamento médio-intimal carotídeo ${l === 'direito' ? 'à direita' : 'à esquerda'}.` },
                ],
            })),
            ...porLado((l) => ({
                id: `vertebral_${l}`, nome: `Artéria vertebral ${fem(l)}`,
                normal: `Artéria vertebral ${l === 'direito' ? 'direita' : 'esquerda'} pérvia, com fluxo anterógrado.`,
                opcoes: [{ id: 'fluxo', rotulo: 'Fluxo alterado (descrever)', achado: `Alteração do fluxo na artéria vertebral ${l === 'direito' ? 'direita' : 'esquerda'} (descrever sentido do fluxo e padrão espectral nos comentários).`, impressao: `Alteração do fluxo na artéria vertebral ${l === 'direito' ? 'direita' : 'esquerda'} (ver descrição).` }],
            })),
        ],
    },
);

export const MODELOS_LAUDO_US = MODELOS_BASE;

export const acharModeloLaudo = (id) => MODELOS_LAUDO_US.find((m) => m.id === id) || null;
