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
import { MODELOS_RX } from './laudosRx.js';
import { MODELOS_ECG } from './laudosEcg.js';
import { MODELOS_ECO } from './laudosEco.js';
import { MODELOS_US_MSK, MODELOS_US_EXTRA } from './laudosUsMsk.js';

// Tireoide: fator 0,479 de Brunn et al. (1981), adotado pela OMS; os demais órgãos usam π/6 (≈ 0,524).
const VOLUME_TIREOIDE = [{ id: 'volume', rotulo: 'Volume estimado', unid: 'mL', tipo: 'elipsoide', fator: 0.479, de: ['comp', 'larg', 'ap'] }];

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
        classificacoes: ['tirads'],
        orgaos: [
            ...['direito', 'esquerdo'].map((lado) => ({
                id: `lobo_${lado}`, nome: `Lobo ${lado}`,
                normal: `Lobo ${lado} de topografia e contornos normais, com ecotextura homogênea, sem nódulos.`,
                medidas: [
                    { id: 'comp', rotulo: 'Comprimento', unid: 'cm', dec: true },
                    { id: 'larg', rotulo: 'Largura', unid: 'cm', dec: true },
                    { id: 'ap', rotulo: 'Diâmetro anteroposterior', unid: 'cm', dec: true },
                ],
                calculos: VOLUME_TIREOIDE,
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
        classificacoes: ['birads'],
        orgaos: [
            ...porLado((l) => ({
                id: `mama_${l}`, nome: `Mama ${fem(l)}`, lexico: 'birads', lesoes: true,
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
                ajuda: 'Placa carotídea (DIC/CBR/SBACV 2023, seção 4.1): estrutura focal que avança ≥ 0,5 mm para a luz, ou mede > 50% da espessura médio-intimal vizinha, ou espessura médio-intimal > 1,5 mm. A graduação da estenose da ACI usa a velocidade com a placa vista ao modo B; as faixas abaixo só consultam a Tabela 2 da diretriz e cada critério é lido sozinho.',
                medidas: [
                    { id: 'imt', rotulo: 'Espessura médio-intimal da carótida comum', unid: 'mm', dec: true },
                    { id: 'vps', rotulo: 'Velocidade de pico sistólico da carótida interna (ACI)', unid: 'cm/s', dec: true },
                    { id: 'vdf', rotulo: 'Velocidade diastólica final da carótida interna (ACI)', unid: 'cm/s', dec: true },
                    { id: 'vps_acc', rotulo: 'Velocidade de pico sistólico da carótida comum (ACC)', unid: 'cm/s', dec: true },
                    { id: 'vdf_acc', rotulo: 'Velocidade diastólica final da carótida comum (ACC)', unid: 'cm/s', dec: true },
                    { id: 'vps_ace', rotulo: 'Velocidade de pico sistólico da carótida externa (ACE)', unid: 'cm/s', dec: true },
                ],
                calculos: [
                    { id: 'r_vps', rotulo: 'VPS ACI / VPS ACC', tipo: 'razao', de: ['vps', 'vps_acc'] },
                    { id: 'r_vps_vdf', rotulo: 'VPS ACI / VDF ACC', tipo: 'razao', de: ['vps', 'vdf_acc'] },
                    { id: 'r_vdf', rotulo: 'VDF ACI / VDF ACC', tipo: 'razao', de: ['vdf', 'vdf_acc'] },
                    { id: 'r_ace', rotulo: 'VPS ACE / VPS ACC', tipo: 'razao', de: ['vps_ace', 'vps_acc'] },
                    { id: 'faixas_aci', rotulo: 'Faixas da Tabela 2 (estenose da ACI, NASCET)', tipo: 'estenose_aci', de: ['vps', 'vdf', 'vps_acc', 'vdf_acc'] },
                ],
                opcoes: [
                    { id: 'placa', rotulo: 'Placa (descrever)', achado: `Placa ateromatosa na região carotídea ${l === 'direito' ? 'direita' : 'esquerda'} (descrever local, extensão, composição, superfície e grau de redução luminal nos comentários).`, impressao: `Placa ateromatosa carotídea ${l === 'direito' ? 'direita' : 'esquerda'} (ver descrição).` },
                    { id: 'espessamento', rotulo: 'Espessamento médio-intimal', achado: `Espessamento médio-intimal da carótida ${l === 'direito' ? 'direita' : 'esquerda'}.`, impressao: `Espessamento médio-intimal carotídeo ${l === 'direito' ? 'à direita' : 'à esquerda'}.` },
                    { id: 'estenose_aci', rotulo: 'Estenose da carótida interna (informar a faixa)', achado: `Estenose da artéria carótida interna ${l === 'direito' ? 'direita' : 'esquerda'} (informar faixa de estenose, velocidades e razões, e a placa ao modo B, nos comentários).`, impressao: `Estenose da artéria carótida interna ${l === 'direito' ? 'direita' : 'esquerda'} (informar a faixa).` },
                    { id: 'estenose_acc_ace', rotulo: 'Estenose da carótida comum ou externa (descrever)', achado: `Estenose de artéria carótida ${l === 'direito' ? 'direita' : 'esquerda'} em segmento comum ou externo (descrever segmento, redução luminal e velocidades pré-estenose e no ponto da estenose, nos comentários).` },
                    { id: 'subocl_parcial', grupo: 'oclusao', rotulo: 'Suboclusão da carótida interna com colapso parcial', achado: `Suboclusão da artéria carótida interna ${l === 'direito' ? 'direita' : 'esquerda'}, com colapso parcial do vaso distalmente à estenose.`, impressao: `Suboclusão da artéria carótida interna ${l === 'direito' ? 'direita' : 'esquerda'}.` },
                    { id: 'subocl_total', grupo: 'oclusao', rotulo: 'Suboclusão da carótida interna com colapso total', achado: `Suboclusão da artéria carótida interna ${l === 'direito' ? 'direita' : 'esquerda'}, com colapso total do vaso distalmente à estenose.`, impressao: `Suboclusão da artéria carótida interna ${l === 'direito' ? 'direita' : 'esquerda'}.` },
                    { id: 'oclusao', grupo: 'oclusao', rotulo: 'Oclusão da carótida interna', achado: `Artéria carótida interna ${l === 'direito' ? 'direita' : 'esquerda'} sem fluxo detectável ao Doppler espectral e colorido.`, impressao: `Oclusão da artéria carótida interna ${l === 'direito' ? 'direita' : 'esquerda'}.` },
                ],
            })),
            ...porLado((l) => ({
                id: `vertebral_${l}`, nome: `Artéria vertebral ${fem(l)}`,
                normal: `Artéria vertebral ${l === 'direito' ? 'direita' : 'esquerda'} pérvia, com fluxo anterógrado.`,
                ajuda: 'Estenose proximal (V0-V1): a diretriz DIC/CBR/SBACV 2023 (Tabela 6, de Hua et al.) dá cortes de VPS, IVV e VDF; nos segmentos V2 a V4 não há tabela de quantificação (análise multiparamétrica). A tabela abaixo só consulta os cortes.',
                medidas: [
                    { id: 'vps_origem', rotulo: 'VPS na origem (V0-V1)', unid: 'cm/s', dec: true },
                    { id: 'vps_v2', rotulo: 'VPS no segmento V2', unid: 'cm/s', dec: true },
                    { id: 'vdf_origem', rotulo: 'VDF na origem (V0-V1)', unid: 'cm/s', dec: true },
                ],
                calculos: [
                    { id: 'ivv', rotulo: 'IVV (VPS na origem ÷ VPS em V2)', tipo: 'razao', de: ['vps_origem', 'vps_v2'] },
                    { id: 'cortes_vert', rotulo: 'Cortes da Tabela 6 (estenose proximal)', tipo: 'estenose_vertebral', de: ['vps_origem', 'vps_v2', 'vdf_origem'] },
                ],
                opcoes: [{ id: 'fluxo', rotulo: 'Fluxo alterado (descrever)', achado: `Alteração do fluxo na artéria vertebral ${l === 'direito' ? 'direita' : 'esquerda'} (descrever sentido do fluxo e padrão espectral nos comentários).`, impressao: `Alteração do fluxo na artéria vertebral ${l === 'direito' ? 'direita' : 'esquerda'} (ver descrição).` },
                    { id: 'estenose_vert', rotulo: 'Estenose (informar segmento)', achado: `Estenose da artéria vertebral ${l === 'direito' ? 'direita' : 'esquerda'} (informar segmento, velocidades e padrão do fluxo nos comentários).` },
                    { id: 'invertido', rotulo: 'Fluxo invertido (retrógrado)', achado: `Fluxo retrógrado na artéria vertebral ${l === 'direito' ? 'direita' : 'esquerda'} (descrever se em repouso ou após manobra e o padrão da curva espectral).`, impressao: `Fluxo retrógrado na artéria vertebral ${l === 'direito' ? 'direita' : 'esquerda'}.` },
                    { id: 'ocluida', rotulo: 'Oclusão', achado: `Artéria vertebral ${l === 'direito' ? 'direita' : 'esquerda'} sem fluxo detectável (descrever o nível e a eventual reabitação distal).`, impressao: `Oclusão da artéria vertebral ${l === 'direito' ? 'direita' : 'esquerda'}.` },
                ],
            })),
        ],
    },
);

// --- Etapa 4: obstetrícia. Cálculos: IG por CRL (INTERGROWTH-21st), IG por biometria (Hadlock 1984), peso fetal (Hadlock 1985),
// soma do ILA. Só mostram o número; a comparação com a IG pela DUM e a conclusão são do médico.
const BCF = { id: 'bcf', rotulo: 'Batimentos cardíacos fetais', unid: 'bpm', dec: false };

// Datação: DPP pela DUM (Naegele: DUM + 280 dias) e pelo primeiro ultrassom (data do exame + 280 − IG do exame). Só calcula datas.
const IG_REF = [
    { id: 'ig_ref_sem', rotulo: 'IG de referência (semanas)', unid: 'sem', int: true, semTexto: true },
    { id: 'ig_ref_dias', rotulo: 'IG de referência (dias)', unid: 'dias', int: true, semTexto: true },
];
const AJUDA_IG_REF = 'Para a posição nos centis, digite a IG de referência: a da DUM confiável ou a do ultrassom precoce (não a IG que a própria biometria dá).';
const datacao = () => ({
    id: 'datacao', nome: 'Datação da gestação', fraseModelo: 'datacao',
    normal: 'Idade gestacional e data provável do parto conforme os dados informados.',
    ajuda: 'Digite a DUM e/ou os dados do primeiro ultrassom. O cálculo usa a data do exame (acima). A escolha da datação que vale é do médico.',
    medidas: [
        { id: 'dum', rotulo: 'DUM', data: true },
        { id: 'us1_data', rotulo: 'Data do primeiro USG', data: true },
        { id: 'us1_sem', rotulo: 'IG no primeiro USG (semanas)', unid: 'sem', int: true },
        { id: 'us1_dias', rotulo: 'IG no primeiro USG (dias)', unid: 'dias', int: true },
    ],
    calculos: [
        { id: 'dpp_dum', rotulo: 'DPP pela DUM', tipo: 'dpp_dum', de: ['dum'] },
        { id: 'ig_dum', rotulo: 'IG pela DUM na data do exame', tipo: 'ig_dum', de: ['dum'] },
        { id: 'dpp_us1', rotulo: 'DPP pelo primeiro USG', tipo: 'dpp_us1', de: ['us1_data', 'us1_sem', 'us1_dias'] },
        { id: 'ig_us1', rotulo: 'IG pelo primeiro USG na data do exame', tipo: 'ig_us1', de: ['us1_data', 'us1_sem', 'us1_dias'] },
    ],
});
const centilCalc = (id, nome, medida, param, fator = 1) => ({ id: `centil_${id}`, rotulo: `${nome}: posição nos centis`, tipo: 'centil', param, fator, de: [medida, 'ig_ref_sem', 'ig_ref_dias'] });
const biometriaObstetrica = () => ({
    id: 'biometria', nome: 'Biometria fetal', fraseModelo: 'biometria',
    normal: 'Biometria fetal aferida.',
    ajuda: AJUDA_IG_REF,
    medidas: [
        { id: 'bpd', rotulo: 'Diâmetro biparietal', unid: 'cm', dec: true },
        { id: 'hc', rotulo: 'Circunferência cefálica', unid: 'cm', dec: true },
        { id: 'ac', rotulo: 'Circunferência abdominal', unid: 'cm', dec: true },
        { id: 'fl', rotulo: 'Comprimento do fêmur', unid: 'cm', dec: true },
        ...IG_REF,
    ],
    calculos: [
        { id: 'ig_bpd', rotulo: 'Idade gestacional pelo diâmetro biparietal', tipo: 'ig_bpd', de: ['bpd'] },
        { id: 'ig_hc', rotulo: 'Idade gestacional pela circunferência cefálica', tipo: 'ig_hc', de: ['hc'] },
        { id: 'ig_ac', rotulo: 'Idade gestacional pela circunferência abdominal', tipo: 'ig_ac', de: ['ac'] },
        { id: 'ig_fl', rotulo: 'Idade gestacional pelo fêmur', tipo: 'ig_fl', de: ['fl'] },
        { id: 'ig_4p', rotulo: 'Idade gestacional pela biometria (4 parâmetros)', tipo: 'ig_4p', de: ['bpd', 'hc', 'ac', 'fl'] },
        { id: 'peso', rotulo: 'Peso fetal estimado', tipo: 'peso_hadlock4', de: ['bpd', 'hc', 'ac', 'fl'] },
        centilCalc('bpd', 'Diâmetro biparietal', 'bpd', 'bpd', 10),
        centilCalc('hc', 'Circunferência cefálica', 'hc', 'hc', 10),
        centilCalc('ac', 'Circunferência abdominal', 'ac', 'ac', 10),
        centilCalc('fl', 'Comprimento do fêmur', 'fl', 'fl', 10),
    ],
    opcoes: [{ id: 'comentario', rotulo: 'Há observação sobre a biometria', achado: 'Observação sobre a biometria nos comentários.', impressao: 'Biometria fetal: ver comentários.' }],
});

MODELOS_BASE.push(
    {
        id: 'obstetrico-1-trimestre',
        titulo: 'Ultrassonografia obstétrica (1º trimestre)',
        grupo: 'obstetricia',
        status: 'a_conferir',
        orgaos: [
            datacao(),
            {
                id: 'saco', nome: 'Saco gestacional',
                normal: 'Saco gestacional tópico, de contornos regulares.',
                opcoes: [{ id: 'atipico', rotulo: 'Localização atípica (descrever)', achado: 'Saco gestacional em localização atípica (descrever local nos comentários).', impressao: 'Saco gestacional em localização atípica (ver descrição).' }],
            },
            {
                id: 'embriao', nome: 'Embrião',
                normal: 'Embrião único, com atividade cardíaca presente.',
                medidas: [{ id: 'crl', rotulo: 'Comprimento cabeça-nádega', unid: 'mm', dec: true }, BCF],
                calculos: [
                    { id: 'ig', rotulo: 'Idade gestacional pelo comprimento cabeça-nádega', tipo: 'ig_crl', de: ['crl'] },
                    { id: 'dpp_crl', rotulo: 'DPP pelo comprimento cabeça-nádega (data do exame + 280 dias − IG)', tipo: 'dpp_crl', de: ['crl'] },
                ],
                opcoes: [
                    { id: 'sem_bcf', rotulo: 'Sem atividade cardíaca', grupo: 'estado', achado: 'Embrião sem atividade cardíaca detectável.', impressao: 'Embrião sem atividade cardíaca detectável ao exame.' },
                    { id: 'nao_visualizado', rotulo: 'Embrião não visualizado', grupo: 'estado', achado: 'Embrião não visualizado.', impressao: 'Embrião não visualizado ao exame.' },
                    { id: 'multiplo', rotulo: 'Gestação múltipla (descrever)', achado: 'Gestação múltipla (descrever número de embriões e corionicidade nos comentários).', impressao: 'Gestação múltipla (ver descrição).' },
                ],
            },
            {
                id: 'vitelina', nome: 'Vesícula vitelínica',
                normal: 'Vesícula vitelínica de aspecto habitual.',
                medidas: [{ id: 'diam', rotulo: 'Diâmetro', unid: 'mm', dec: true }],
                opcoes: [{ id: 'ausente', rotulo: 'Não visualizada', achado: 'Vesícula vitelínica não visualizada.', impressao: 'Vesícula vitelínica não visualizada.' }],
            },
            {
                id: 'utero_gestacional', nome: 'Útero e região subcoriônica',
                normal: 'Útero aumentado de volume, com contornos regulares. Sem descolamento ou hematoma evidentes.',
                opcoes: [{ id: 'hematoma', rotulo: 'Hematoma/descolamento (descrever)', achado: 'Imagem anecoica ou hipoecoica subcoriônica compatível com hematoma (descrever medidas nos comentários).', impressao: 'Hematoma subcoriônico (ver descrição).' }, { id: 'mioma', rotulo: 'Nódulo miometrial (descrever)', achado: 'Nódulo miometrial (descrever local e medidas nos comentários).', impressao: 'Nódulo miometrial (ver descrição).' }],
            },
            {
                id: 'anexos', nome: 'Ovários e fundo de saco',
                normal: 'Ovários sem alterações evidentes ao método. Ausência de líquido livre no fundo de saco.',
                opcoes: [
                    { id: 'corpo_luteo', rotulo: 'Corpo lúteo', achado: 'Imagem cística com paredes espessas e vascularização periférica em ovário, compatível com corpo lúteo (descrever lado e medidas nos comentários).', impressao: 'Corpo lúteo.' },
                    { id: 'liquido', rotulo: 'Líquido livre', achado: 'Líquido livre no fundo de saco (descrever quantidade nos comentários).', impressao: 'Líquido livre pélvico.' },
                    { id: 'massa', rotulo: 'Imagem anexial (descrever)', achado: 'Imagem anexial (descrever lado, características e medidas nos comentários).', impressao: 'Imagem anexial (ver descrição).' },
                ],
            },
        ],
    },
    {
        id: 'obstetrico-2-3-trimestre',
        titulo: 'Ultrassonografia obstétrica (2º e 3º trimestres)',
        grupo: 'obstetricia',
        status: 'a_conferir',
        orgaos: [
            datacao(),
            {
                id: 'feto', nome: 'Feto',
                normal: 'Feto único, com movimentos corporais e atividade cardíaca presentes.',
                medidas: [BCF],
                opcoes: [
                    { id: 'multiplo', rotulo: 'Gestação múltipla (descrever)', achado: 'Gestação múltipla (descrever número de fetos e corionicidade nos comentários).', impressao: 'Gestação múltipla (ver descrição).' },
                    { id: 'sem_bcf', rotulo: 'Sem atividade cardíaca', achado: 'Feto sem atividade cardíaca detectável.', impressao: 'Feto sem atividade cardíaca detectável ao exame.' },
                ],
            },
            {
                id: 'apresentacao', nome: 'Apresentação e situação',
                normal: 'Situação longitudinal e apresentação cefálica.',
                opcoes: [
                    { id: 'pelvica', rotulo: 'Pélvica', grupo: 'apres', achado: 'Situação longitudinal e apresentação pélvica.', impressao: 'Apresentação pélvica.' },
                    { id: 'transversa', rotulo: 'Situação transversa', grupo: 'apres', achado: 'Situação transversa.', impressao: 'Situação transversa.' },
                    { id: 'variavel', rotulo: 'Variável (feto móvel)', grupo: 'apres', achado: 'Apresentação variável durante o exame.', impressao: 'Apresentação fetal variável.' },
                ],
            },
            biometriaObstetrica(),
            {
                id: 'liquido_amniotico', nome: 'Líquido amniótico',
                normal: 'Líquido amniótico em quantidade normal.',
                medidas: [
                    { id: 'q1', rotulo: 'Maior bolsão, quadrante 1', unid: 'cm', dec: true },
                    { id: 'q2', rotulo: 'Maior bolsão, quadrante 2', unid: 'cm', dec: true },
                    { id: 'q3', rotulo: 'Maior bolsão, quadrante 3', unid: 'cm', dec: true },
                    { id: 'q4', rotulo: 'Maior bolsão, quadrante 4', unid: 'cm', dec: true },
                ],
                calculos: [{ id: 'ila', rotulo: 'Índice de líquido amniótico (soma dos 4 quadrantes)', tipo: 'soma', de: ['q1', 'q2', 'q3', 'q4'] }],
                opcoes: [
                    { id: 'reduzido', rotulo: 'Reduzido', grupo: 'volume', achado: 'Líquido amniótico em quantidade reduzida.', impressao: 'Redução do líquido amniótico.' },
                    { id: 'aumentado', rotulo: 'Aumentado', grupo: 'volume', achado: 'Líquido amniótico em quantidade aumentada.', impressao: 'Aumento do líquido amniótico.' },
                ],
            },
            {
                id: 'placenta', nome: 'Placenta',
                normal: 'Placenta com espessura e ecotextura habituais, sem sinais de descolamento. Distante do orifício interno do colo.',
                opcoes: [
                    { id: 'previa', rotulo: 'Relação com o colo alterada (descrever)', achado: 'Placenta próxima ou recobrindo o orifício interno do colo (descrever distância nos comentários).', impressao: 'Placenta com relação anormal com o orifício interno do colo (ver descrição).' },
                    { id: 'descolamento', rotulo: 'Sinais de descolamento (descrever)', achado: 'Imagem sugestiva de descolamento placentário (descrever local e medidas nos comentários).', impressao: 'Sinais de descolamento placentário (ver descrição).' },
                    { id: 'alteracao', rotulo: 'Outra alteração (descrever)', achado: 'Alteração placentária (descrever nos comentários).', impressao: 'Alteração placentária (ver descrição).' },
                ],
            },
            {
                id: 'cordao', nome: 'Cordão umbilical',
                normal: 'Cordão umbilical com três vasos.',
                opcoes: [
                    { id: 'arteria_unica', rotulo: 'Artéria umbilical única', achado: 'Cordão umbilical com dois vasos (artéria umbilical única).', impressao: 'Artéria umbilical única.' },
                    { id: 'circular', rotulo: 'Circular de cordão', achado: 'Circular de cordão cervical (descrever número de voltas nos comentários).', impressao: 'Circular de cordão cervical.' },
                ],
            },
            {
                id: 'colo', nome: 'Colo uterino',
                normal: 'Colo uterino sem alterações evidentes ao método.',
                medidas: [{ id: 'comp', rotulo: 'Comprimento do colo', unid: 'mm', dec: true }],
                opcoes: [{ id: 'alterado', rotulo: 'Alteração (descrever)', achado: 'Alteração do colo uterino (descrever comprimento, funilamento e via de acesso nos comentários).', impressao: 'Alteração do colo uterino (ver descrição).' }],
            },
        ],
    },
);


// --- Etapa 6: Doppler obstétrico (artéria umbilical com centis do INTERGROWTH-21st; demais vasos só medidas) e morfológico (roteiro da ISUOG 2022).
const alt = (id, rotulo, achado, impressao, grupo) => ({ id, rotulo, achado, impressao: impressao || achado, ...(grupo ? { grupo } : {}) });
const descrever = (id, rotulo, o) => alt(id, `${rotulo} (descrever)`, `${rotulo} (descrever nos comentários${o ? ': ' + o : ''}).`, `${rotulo} (ver descrição).`);

MODELOS_BASE.push(
    {
        id: 'doppler-obstetrico',
        titulo: 'Dopplerfluxometria obstétrica',
        grupo: 'obstetricia',
        status: 'a_conferir',
        orgaos: [
            datacao(),
            {
                id: 'feto', nome: 'Feto',
                normal: 'Feto único, com movimentos corporais e atividade cardíaca presentes.',
                medidas: [BCF],
                opcoes: [alt('multiplo', 'Gestação múltipla (descrever)', 'Gestação múltipla (descrever número de fetos e corionicidade nos comentários).', 'Gestação múltipla (ver descrição).')],
            },
            {
                id: 'umbilical', nome: 'Artéria umbilical',
                normal: 'Artéria umbilical com fluxo diastólico presente e anterógrado.',
                ajuda: 'Centis do INTERGROWTH-21st valem de 24 a 40 semanas. ' + AJUDA_IG_REF,
                medidas: [
                    { id: 'ip', rotulo: 'Índice de pulsatilidade (IP)', unid: '', dec: true, casas: true },
                    { id: 'ir', rotulo: 'Índice de resistência (IR)', unid: '', dec: true, casas: true },
                    { id: 'sd', rotulo: 'Relação S/D', unid: '', dec: true, casas: true },
                    ...IG_REF,
                ],
                calculos: [
                    centilCalc('ip', 'IP da artéria umbilical', 'ip', 'ua_pi'),
                    centilCalc('ir', 'IR da artéria umbilical', 'ir', 'ua_ri'),
                    centilCalc('sd', 'Relação S/D da artéria umbilical', 'sd', 'ua_sd'),
                ],
                opcoes: [
                    alt('diastole_ausente', 'Fluxo diastólico final ausente', 'Fluxo diastólico final ausente na artéria umbilical.', 'Ausência de fluxo diastólico final na artéria umbilical.', 'diastole'),
                    alt('diastole_reversa', 'Fluxo diastólico final reverso', 'Fluxo diastólico final reverso na artéria umbilical.', 'Fluxo diastólico final reverso na artéria umbilical.', 'diastole'),
                    descrever('outra_ua', 'Outra alteração do fluxo'),
                ],
            },
            {
                id: 'acm', nome: 'Artéria cerebral média',
                normal: 'Artéria cerebral média com fluxo anterógrado.',
                ajuda: 'Sem tabela de referência neste módulo: só registra as medidas digitadas.',
                medidas: [
                    { id: 'ip', rotulo: 'Índice de pulsatilidade (IP)', unid: '', dec: true, casas: true },
                    { id: 'vps', rotulo: 'Velocidade sistólica máxima', unid: 'cm/s', dec: true, casas: true },
                ],
                opcoes: [descrever('alterada', 'Alteração do fluxo da artéria cerebral média')],
            },
            ...porLado((l) => ({
                id: `uterina_${l}`, nome: `Artéria uterina ${fem(l)}`,
                normal: `Artéria uterina ${l === 'direito' ? 'direita' : 'esquerda'} com fluxo diastólico presente.`,
                ajuda: 'Sem tabela de referência neste módulo: só registra as medidas digitadas.',
                medidas: [
                    { id: 'ip', rotulo: 'Índice de pulsatilidade (IP)', unid: '', dec: true, casas: true },
                    { id: 'ir', rotulo: 'Índice de resistência (IR)', unid: '', dec: true, casas: true },
                ],
                opcoes: [alt('incisura', 'Incisura protodiastólica', `Incisura protodiastólica na artéria uterina ${l === 'direito' ? 'direita' : 'esquerda'}.`, `Incisura protodiastólica na artéria uterina ${l === 'direito' ? 'direita' : 'esquerda'}.`), descrever('alterada', `Outra alteração da artéria uterina ${l === 'direito' ? 'direita' : 'esquerda'}`)],
            })),
            {
                id: 'ducto', nome: 'Ducto venoso',
                normal: 'Ducto venoso com fluxo anterógrado durante todo o ciclo cardíaco.',
                ajuda: 'Sem tabela de referência neste módulo: só registra as medidas digitadas.',
                medidas: [{ id: 'ip', rotulo: 'Índice de pulsatilidade para veias (IPV)', unid: '', dec: true, casas: true }],
                opcoes: [
                    alt('onda_a_ausente', 'Onda "a" ausente', 'Onda "a" ausente no ducto venoso.', 'Onda "a" ausente no ducto venoso.', 'ondaa'),
                    alt('onda_a_reversa', 'Onda "a" reversa', 'Onda "a" reversa no ducto venoso.', 'Onda "a" reversa no ducto venoso.', 'ondaa'),
                ],
            },
            {
                id: 'liquido', nome: 'Líquido amniótico',
                normal: 'Líquido amniótico em quantidade normal.',
                medidas: [{ id: 'mbv', rotulo: 'Maior bolsão vertical', unid: 'cm', dec: true }],
                opcoes: [
                    alt('reduzido', 'Reduzido', 'Líquido amniótico em quantidade reduzida.', 'Redução do líquido amniótico.', 'volume'),
                    alt('aumentado', 'Aumentado', 'Líquido amniótico em quantidade aumentada.', 'Aumento do líquido amniótico.', 'volume'),
                ],
            },
        ],
    },
    {
        id: 'obstetrico-morfologico',
        titulo: 'Ultrassonografia morfológica fetal (roteiro da ISUOG)',
        grupo: 'obstetricia',
        status: 'a_conferir',
        orgaos: [
            datacao(),
            {
                id: 'feto', nome: 'Feto, situação e apresentação',
                normal: 'Feto único, com movimentos corporais e atividade cardíaca presentes. Situação longitudinal e apresentação cefálica.',
                medidas: [BCF],
                opcoes: [
                    alt('multiplo', 'Gestação múltipla (descrever)', 'Gestação múltipla (descrever número de fetos, corionicidade e marcas de identificação nos comentários).', 'Gestação múltipla (ver descrição).'),
                    alt('pelvica', 'Apresentação pélvica', 'Situação longitudinal e apresentação pélvica.', 'Apresentação pélvica.', 'apres'),
                    alt('transversa', 'Situação transversa', 'Situação transversa.', 'Situação transversa.', 'apres'),
                ],
            },
            biometriaObstetrica(),
            {
                id: 'cranio', nome: 'Crânio e encéfalo',
                normal: 'Crânio íntegro, com formato habitual. Cavo do septo pelúcido, plexos coroides, foice cerebral, tálamos, ventrículos laterais, cerebelo e cisterna magna sem alterações evidentes ao método.',
                medidas: [
                    { id: 'vl', rotulo: 'Átrio do ventrículo lateral', unid: 'mm', dec: true },
                    { id: 'cm', rotulo: 'Cisterna magna', unid: 'mm', dec: true },
                    { id: 'pn', rotulo: 'Prega nucal', unid: 'mm', dec: true },
                ],
                opcoes: [
                    descrever('forma', 'Alteração do formato ou da integridade do crânio'),
                    descrever('ventriculos', 'Alteração dos ventrículos laterais', 'medida e lado'),
                    descrever('septo', 'Cavo do septo pelúcido não visualizado ou alterado'),
                    descrever('fossa', 'Alteração do cerebelo ou da cisterna magna'),
                    descrever('outra', 'Outra alteração intracraniana'),
                ],
            },
            {
                id: 'face', nome: 'Face',
                normal: 'Órbitas e globos oculares presentes. Lábio superior íntegro.',
                opcoes: [
                    descrever('orbitas', 'Alteração das órbitas ou dos globos oculares'),
                    descrever('labio', 'Lábio superior não íntegro'),
                    descrever('perfil', 'Alteração do perfil facial'),
                    descrever('osso_nasal', 'Osso nasal ausente ou alterado'),
                ],
            },
            {
                id: 'pescoco', nome: 'Pescoço',
                normal: 'Pescoço sem massas evidentes.',
                opcoes: [descrever('massa', 'Massa cervical')],
            },
            {
                id: 'torax', nome: 'Tórax e pulmões',
                normal: 'Tórax com formato e tamanho habituais. Pulmões homogêneos. Sem evidência de hérnia diafragmática.',
                opcoes: [
                    descrever('torax', 'Alteração do formato do tórax ou das costelas'),
                    descrever('pulmao', 'Alteração da textura pulmonar ou desvio do mediastino'),
                    descrever('hernia', 'Suspeita de hérnia diafragmática'),
                ],
            },
            {
                id: 'coracao', nome: 'Coração',
                normal: 'Coração à esquerda, ritmo regular. Quatro câmaras em posição normal, vias de saída da aorta e da pulmonar com tamanho e relação habituais, corte dos três vasos sem alterações evidentes ao método.',
                opcoes: [
                    descrever('situs', 'Alteração de posição ou eixo cardíaco'),
                    descrever('quatro_camaras', 'Alteração no corte de quatro câmaras'),
                    descrever('saidas', 'Alteração das vias de saída'),
                    descrever('tres_vasos', 'Alteração nos cortes dos três vasos'),
                    descrever('ritmo', 'Alteração do ritmo cardíaco'),
                ],
            },
            {
                id: 'abdome', nome: 'Abdome',
                normal: 'Estômago em posição normal à esquerda. Alças sem dilatação ou hiperecogenicidade. Rins presentes, sem pielectasia. Bexiga de aspecto habitual. Inserção do cordão na parede abdominal sem alterações evidentes ao método.',
                medidas: [
                    { id: 'pelve_d', rotulo: 'Pelve renal direita (AP)', unid: 'mm', dec: true },
                    { id: 'pelve_e', rotulo: 'Pelve renal esquerda (AP)', unid: 'mm', dec: true },
                ],
                opcoes: [
                    descrever('estomago', 'Estômago não visualizado ou em posição alterada'),
                    descrever('alcas', 'Alças dilatadas ou hiperecogênicas'),
                    descrever('rins', 'Alteração renal ou pielectasia', 'lado e medida'),
                    descrever('bexiga', 'Bexiga não visualizada ou alterada'),
                    descrever('parede', 'Alteração da parede abdominal ou da inserção do cordão'),
                ],
            },
            {
                id: 'esqueleto', nome: 'Coluna e membros',
                normal: 'Coluna sem defeitos ou massas nos cortes transversal e sagital. Braços, mãos, pernas e pés presentes, com posição articular normal.',
                opcoes: [
                    descrever('coluna', 'Alteração da coluna vertebral'),
                    descrever('superiores', 'Alteração dos membros superiores'),
                    descrever('inferiores', 'Alteração dos membros inferiores'),
                ],
            },
            {
                id: 'genitalia', nome: 'Genitália (opcional)',
                normal: 'Genitália não avaliada ou sem alterações evidentes ao método.',
                opcoes: [descrever('alterada', 'Alteração da genitália')],
            },
            {
                id: 'placenta', nome: 'Placenta',
                normal: 'Placenta de espessura e ecotextura habituais, a distância do orifício interno do colo sem alterações evidentes ao método. Sem massas.',
                opcoes: [descrever('posicao', 'Relação com o colo alterada'), descrever('massa', 'Massa ou alteração placentária')],
            },
            {
                id: 'cordao', nome: 'Cordão umbilical',
                normal: 'Cordão umbilical com três vasos e inserção placentária de aspecto habitual.',
                opcoes: [
                    alt('arteria_unica', 'Artéria umbilical única', 'Cordão umbilical com dois vasos (artéria umbilical única).', 'Artéria umbilical única.'),
                    descrever('insercao', 'Alteração da inserção placentária do cordão'),
                ],
            },
            {
                id: 'liquido', nome: 'Líquido amniótico',
                normal: 'Líquido amniótico em quantidade normal.',
                medidas: [{ id: 'mbv', rotulo: 'Maior bolsão vertical', unid: 'cm', dec: true }],
                opcoes: [
                    alt('reduzido', 'Reduzido', 'Líquido amniótico em quantidade reduzida.', 'Redução do líquido amniótico.', 'volume'),
                    alt('aumentado', 'Aumentado', 'Líquido amniótico em quantidade aumentada.', 'Aumento do líquido amniótico.', 'volume'),
                ],
            },
            {
                id: 'colo', nome: 'Colo uterino (opcional)',
                normal: 'Colo uterino sem alterações evidentes ao método.',
                medidas: [{ id: 'comp', rotulo: 'Comprimento do colo', unid: 'mm', dec: true }],
                opcoes: [descrever('alterado', 'Alteração do colo uterino', 'comprimento, funilamento e via de acesso')],
            },
        ],
    },
);


// --- Etapa 7: região inguinal, parede abdominal, fossa ilíaca direita (apêndice), tórax e pleura, pelve masculina, transvaginal seriada,
// transfontanela, quadril do lactente e Doppler arterial de membros inferiores. Só estrutura e frases a conferir: sem valores de referência,
// sem classificação (Graf, grau de estenose, ITB) e sem conduta.
const desc = (id, rotulo, achado, impressao) => ({ id, rotulo: `${rotulo} (descrever)`, achado: `${achado} (descrever nos comentários).`, impressao: impressao || `${rotulo} (ver descrição).` });
const nos = (id, nome, normal) => ({ ...linfonodos(nome, normal), id });
const MED_MM = (id, rotulo) => ({ id, rotulo, unid: 'mm', dec: true });

MODELOS_BASE.push(
    {
        id: 'inguinal',
        titulo: 'Ultrassonografia da região inguinal',
        grupo: 'segmentar',
        status: 'a_conferir',
        orgaos: [
            ...porLado((l) => ({
                id: `canal_${l}`, nome: `Canal inguinal e parede ${fem(l)}`,
                normal: `Região inguinal ${fem(l)} sem falhas parietais ou massas evidentes ao método, em repouso e à manobra de Valsalva.`,
                medidas: [MED_MM('colo', 'Colo do saco herniário')],
                opcoes: [
                    desc('hernia_inguinal', 'Hérnia inguinal', `Falha parietal inguinal ${fem(l)} com herniação de conteúdo (descrever relação com os vasos epigástricos inferiores, conteúdo e redutibilidade)`, `Hérnia inguinal ${fem(l)} (ver descrição).`),
                    desc('hernia_femoral', 'Hérnia femoral', `Herniação pelo canal femoral ${fem(l)} (descrever conteúdo e redutibilidade)`, `Hérnia femoral ${fem(l)} (ver descrição).`),
                    desc('cordao', 'Alteração do cordão espermático ou do ligamento redondo', `Alteração do cordão espermático ou do ligamento redondo ${fem(l)}`),
                    nodulo('na região inguinal'), colecao('na região inguinal'),
                ],
            })),
            ...porLado((l) => nos(`linfonodos_${l}`, `Linfonodos inguinais ${fem(l)}`, `Linfonodos inguinais ${fem(l)} sem aumento ou alterações morfológicas evidentes.`)),
            ...porLado((l) => ({
                id: `vasos_${l}`, nome: `Vasos femorais ${fem(l)}`,
                normal: `Veia femoral comum ${fem(l)} compressível, com fluxo espontâneo e fásico. Artéria femoral comum pérvia.`,
                opcoes: [
                    desc('veia', 'Veia femoral não compressível ou com conteúdo', `Veia femoral comum ${fem(l)} não compressível ou com conteúdo intraluminal`),
                    desc('refluxo', 'Refluxo na junção safeno-femoral', `Refluxo na junção safeno-femoral ${fem(l)}`),
                    desc('arteria', 'Alteração da artéria femoral', `Alteração da artéria femoral ${fem(l)}`),
                ],
            })),
        ],
    },
    {
        id: 'parede-abdominal',
        titulo: 'Ultrassonografia de parede abdominal',
        grupo: 'segmentar',
        status: 'a_conferir',
        orgaos: [
            {
                id: 'regiao', nome: 'Região avaliada',
                normal: 'Parede abdominal com planos musculoaponeuróticos íntegros, sem falhas parietais ou massas evidentes ao método, em repouso e à manobra de Valsalva.',
                medidas: [MED_MM('colo', 'Colo do defeito (maior eixo)'), MED_MM('interretos', 'Distância entre os músculos retos')],
                opcoes: [
                    desc('umbilical', 'Hérnia umbilical', 'Falha parietal umbilical com herniação de conteúdo (descrever conteúdo e redutibilidade)', 'Hérnia umbilical (ver descrição).'),
                    desc('epigastrica', 'Hérnia epigástrica', 'Falha parietal na linha alba supraumbilical com herniação de conteúdo (descrever conteúdo e redutibilidade)', 'Hérnia epigástrica (ver descrição).'),
                    desc('incisional', 'Hérnia incisional', 'Falha parietal em topografia de cicatriz cirúrgica com herniação de conteúdo (descrever local, conteúdo e redutibilidade)', 'Hérnia incisional (ver descrição).'),
                    desc('diastase', 'Afastamento dos músculos retos abdominais', 'Afastamento dos músculos retos abdominais (descrever nível e medidas)', 'Afastamento dos músculos retos abdominais (ver descrição).'),
                    nodulo('na parede abdominal'), colecao('na parede abdominal'),
                ],
            },
        ],
    },
    {
        id: 'fossa-iliaca-direita',
        titulo: 'Ultrassonografia de fossa ilíaca direita (apêndice cecal)',
        grupo: 'geral',
        status: 'a_conferir',
        orgaos: [
            {
                id: 'apendice', nome: 'Apêndice cecal',
                normal: 'Apêndice cecal visualizado, compressível e sem sinais inflamatórios evidentes ao método.',
                medidas: [MED_MM('diametro', 'Diâmetro máximo (externo, comprimido)')],
                opcoes: [
                    desc('nao_visualizado', 'Apêndice não visualizado', 'Apêndice cecal não visualizado', 'Apêndice cecal não visualizado.'),
                    desc('espessado', 'Apêndice com calibre aumentado ou não compressível', 'Apêndice cecal com calibre aumentado e/ou não compressível', 'Alterações do apêndice cecal (ver descrição).'),
                    desc('apendicolito', 'Apendicolito', 'Imagem hiperecogênica com sombra acústica posterior no apêndice cecal, compatível com apendicolito', 'Apendicolito.'),
                ],
            },
            {
                id: 'periapendicular', nome: 'Região periapendicular',
                normal: 'Gordura periapendicular de aspecto habitual, sem coleções.',
                opcoes: [
                    desc('gordura', 'Gordura periapendicular hiperecogênica', 'Gordura periapendicular hiperecogênica', 'Alteração da gordura periapendicular (ver descrição).'),
                    colecao('periapendicular'),
                    desc('liquido', 'Líquido livre', 'Líquido livre na fossa ilíaca direita ou na pelve', 'Líquido livre intracavitário.'),
                ],
            },
            nos('linfonodos', 'Linfonodos mesentéricos', 'Sem linfonodomegalias mesentéricas evidentes ao método.'),
            {
                id: 'alcas', nome: 'Alças e ceco',
                normal: 'Ceco e alças adjacentes sem espessamento parietal ou dilatação evidentes.',
                opcoes: [desc('espessamento', 'Espessamento parietal', 'Espessamento parietal do ceco ou de alças ileais'), desc('dilatacao', 'Dilatação de alças', 'Alças intestinais dilatadas')],
            },
        ],
    },
    {
        id: 'torax-pleura',
        titulo: 'Ultrassonografia de tórax (pleura e diafragma)',
        grupo: 'segmentar',
        status: 'a_conferir',
        orgaos: [
            ...porLado((l) => ({
                id: `pleura_${l}`, nome: `Pleura ${fem(l)}`,
                normal: `Espaço pleural ${fem(l)} livre, com deslizamento pleural presente.`,
                medidas: [{ id: 'prof', rotulo: 'Maior profundidade do líquido', unid: 'cm', dec: true }],
                opcoes: [
                    desc('derrame', 'Derrame pleural', `Coleção líquida no espaço pleural ${fem(l)} (descrever aspecto anecoico ou septado e medidas)`, `Derrame pleural ${fem(l)} (ver descrição).`),
                    desc('espessamento', 'Espessamento pleural', `Espessamento pleural ${fem(l)}`),
                    desc('nodulo_pleural', 'Nódulo ou massa pleural', `Nódulo ou massa pleural ${fem(l)}`),
                ],
            })),
            ...porLado((l) => ({
                id: `pulmao_${l}`, nome: `Pulmão ${l} (superfície subpleural)`,
                normal: `Superfície subpleural do pulmão ${l} sem consolidações ou alterações evidentes ao método nas regiões avaliadas.`,
                opcoes: [desc('consolidacao', 'Consolidação subpleural', `Área de consolidação subpleural no pulmão ${l}`), desc('linhas_b', 'Linhas B', `Linhas B no pulmão ${l}`)],
            })),
            ...porLado((l) => ({
                id: `diafragma_${l}`, nome: `Hemidiafragma ${l}`,
                normal: `Hemidiafragma ${l} com mobilidade presente.`,
                opcoes: [desc('mobilidade', 'Mobilidade reduzida ou ausente', `Mobilidade do hemidiafragma ${l} reduzida ou ausente`)],
            })),
        ],
    },
    {
        id: 'pelve-masculina',
        titulo: 'Ultrassonografia de próstata e bexiga (via abdominal)',
        grupo: 'geral',
        status: 'a_conferir',
        orgaos: [
            {
                id: 'bexiga', nome: 'Bexiga',
                normal: 'Bexiga com paredes regulares e conteúdo anecoico, sem cálculos ou massas.',
                medidas: [...MED3, { id: 'pos', rotulo: 'Volume pós-miccional (informado)', unid: 'mL', dec: true }],
                calculos: VOLUME,
                opcoes: [desc('parede', 'Espessamento parietal', 'Espessamento parietal vesical'), desc('calculo', 'Cálculo', 'Imagem hiperecogênica com sombra acústica no interior da bexiga, compatível com cálculo'), desc('massa', 'Imagem polipoide ou nodular', 'Imagem polipoide ou nodular na bexiga')],
            },
            MODELOS_BASE.find((m) => m.id === 'vias-urinarias').orgaos.find((o) => o.id === 'prostata'),
            {
                id: 'vesiculas', nome: 'Vesículas seminais',
                normal: 'Vesículas seminais simétricas, sem alterações evidentes ao método.',
                opcoes: [desc('alteradas', 'Alteração das vesículas seminais', 'Alteração das vesículas seminais')],
            },
        ],
    },
    {
        id: 'transvaginal-seriada',
        titulo: 'Ultrassonografia transvaginal (avaliação ovulatória e reserva folicular)',
        grupo: 'geral',
        status: 'a_conferir',
        orgaos: [
            {
                id: 'ciclo', nome: 'Dados do ciclo',
                normal: 'Dados do ciclo conforme informado.',
                medidas: [{ id: 'dia', rotulo: 'Dia do ciclo', unid: 'dia', int: true }],
                opcoes: [],
            },
            {
                id: 'utero', nome: 'Útero',
                normal: 'Útero de topografia habitual, contornos regulares e ecotextura miometrial homogênea.',
                medidas: MED3, calculos: VOLUME,
                opcoes: [desc('mioma', 'Nódulo miometrial', 'Nódulo(s) miometrial(is) (descrever número, local e medidas)'), desc('malformacao', 'Contorno ou cavidade com alteração', 'Alteração do contorno uterino ou da cavidade')],
            },
            {
                id: 'endometrio', nome: 'Endométrio',
                normal: 'Eco endometrial regular.',
                medidas: [MED_MM('espessura', 'Espessura')],
                opcoes: [desc('padrao', 'Padrão ecográfico a descrever', 'Padrão ecográfico do endométrio'), desc('polipo', 'Imagem polipoide', 'Imagem polipoide endometrial'), desc('liquido', 'Líquido na cavidade', 'Líquido na cavidade endometrial')],
            },
            ...porLado((l) => ({
                id: `ovario_${l}`, nome: `Ovário ${l}`,
                normal: `Ovário ${l} de topografia habitual, sem massas evidentes.`,
                medidas: [...MED3, { id: 'cfa', rotulo: 'Número de folículos antrais', unid: '', int: true }, MED_MM('fol_dom', 'Maior folículo (diâmetro médio)')],
                calculos: VOLUME,
                opcoes: [{ id: 'cisto', ...cisto }, desc('complexa', 'Imagem cística complexa', `Imagem cística com conteúdo ou septos no ovário ${l}`), desc('corpo_luteo', 'Corpo lúteo', `Imagem compatível com corpo lúteo no ovário ${l}`), { id: 'nao_visualizado', rotulo: 'Não visualizado', achado: `Ovário ${l} não visualizado.`, impressao: `Ovário ${l} não visualizado.` }],
            })),
            {
                id: 'tubas', nome: 'Tubas e fundo de saco',
                normal: 'Tubas não visualizadas. Fundo de saco posterior livre.',
                opcoes: [desc('hidrossalpinge', 'Imagem tubária cística', 'Imagem tubária cística (descrever lado e medidas)'), desc('liquido', 'Líquido livre', 'Líquido livre no fundo de saco posterior')],
            },
        ],
    },
    {
        id: 'transfontanela',
        titulo: 'Ultrassonografia transfontanela',
        grupo: 'segmentar',
        status: 'a_conferir',
        orgaos: [
            {
                id: 'fontanela', nome: 'Janela acústica',
                normal: 'Fontanela anterior pérvia, utilizada como janela acústica.',
                medidas: [{ id: 'ap', rotulo: 'Fontanela anterior (maior diâmetro)', unid: 'mm', dec: true }],
                opcoes: [desc('limitada', 'Janela acústica limitada', 'Janela acústica limitada')],
            },
            ...porLado((l) => ({
                id: `ventriculo_${l}`, nome: `Ventrículo lateral ${l}`,
                normal: `Ventrículo lateral ${l} sem dilatação evidente, com plexo coroide de aspecto habitual.`,
                medidas: [MED_MM('atrio', 'Átrio'), MED_MM('corno_frontal', 'Corno frontal')],
                opcoes: [desc('dilatado', 'Dilatação ventricular', `Dilatação do ventrículo lateral ${l}`), desc('hemorragia', 'Material ecogênico intraventricular ou na matriz germinativa', `Material ecogênico no ventrículo lateral ${l} ou na matriz germinativa (descrever local e extensão)`), desc('cisto', 'Imagem cística', `Imagem cística no parênquima ou nos plexos do lado ${l}`)],
            })),
            {
                id: 'linha_media', nome: 'Terceiro ventrículo, cavo do septo pelúcido e corpo caloso',
                normal: 'Linha média centrada. Terceiro ventrículo, cavo do septo pelúcido e corpo caloso sem alterações evidentes ao método.',
                opcoes: [desc('alteracao', 'Alteração da linha média', 'Alteração das estruturas da linha média')],
            },
            {
                id: 'parenquima', nome: 'Parênquima encefálico',
                normal: 'Parênquima encefálico com ecogenicidade e diferenciação habituais, sem lesões focais evidentes.',
                opcoes: [desc('ecogenicidade', 'Alteração da ecogenicidade', 'Alteração da ecogenicidade do parênquima (descrever local)'), desc('lesao', 'Lesão focal', 'Lesão focal no parênquima (descrever local, medidas e aspecto)')],
            },
            {
                id: 'fossa', nome: 'Fossa posterior',
                normal: 'Cerebelo, vermis e quarto ventrículo sem alterações evidentes ao método.',
                opcoes: [desc('alteracao', 'Alteração da fossa posterior', 'Alteração da fossa posterior')],
            },
            {
                id: 'extra_axial', nome: 'Espaço extra-axial',
                normal: 'Espaços liquóricos extra-axiais sem alterações evidentes ao método.',
                opcoes: [desc('colecao', 'Coleção extra-axial', 'Coleção extra-axial (descrever local e medidas)')],
            },
        ],
    },
    {
        id: 'quadril-lactente',
        titulo: 'Ultrassonografia de quadril do lactente',
        grupo: 'segmentar',
        status: 'a_conferir',
        orgaos: [
            ...porLado((l) => ({
                id: `quadril_${l}`, nome: `Quadril ${l}`,
                normal: `Quadril ${l} com cabeça femoral centrada no acetábulo, sem derrame articular evidente ao método.`,
                ajuda: 'Só registra as medidas digitadas. O tipo de Graf e a conclusão são do médico.',
                medidas: [
                    { id: 'alfa', rotulo: 'Ângulo alfa', unid: '°', dec: true },
                    { id: 'beta', rotulo: 'Ângulo beta', unid: '°', dec: true },
                    { id: 'cobertura', rotulo: 'Cobertura da cabeça femoral', unid: '%', dec: true },
                ],
                opcoes: [
                    desc('graf', 'Tipo de Graf', `Quadril ${l} classificado segundo Graf (informar o tipo)`, `Quadril ${l}: classificação de Graf (ver descrição).`),
                    desc('instavel', 'Instabilidade à manobra dinâmica', `Instabilidade do quadril ${l} à manobra dinâmica`),
                    desc('derrame', 'Derrame articular', `Derrame articular no quadril ${l}`),
                ],
            })),
        ],
    },
    {
        id: 'doppler-arterial-mi',
        titulo: 'Doppler arterial de membros inferiores',
        grupo: 'segmentar',
        status: 'a_conferir',
        orgaos: [
            ...porLado((l) => ({
                id: `itb_${l}`, nome: `Pressões e índice tornozelo-braquial ${fem(l)}`,
                normal: `Pressões do membro inferior ${l} conforme informado.`,
                ajuda: 'O índice é só a divisão das pressões digitadas (maior sistólica do tornozelo ÷ maior sistólica braquial); a interpretação é do médico.',
                medidas: [
                    { id: 'tornozelo', rotulo: 'Pressão sistólica no tornozelo', unid: 'mmHg', int: true },
                    { id: 'braquial', rotulo: 'Maior pressão sistólica braquial', unid: 'mmHg', int: true },
                ],
                calculos: [{ id: 'itb', rotulo: 'Índice tornozelo-braquial', tipo: 'razao', de: ['tornozelo', 'braquial'] }],
                opcoes: [],
            })),
            ...porLado((l) => ({
                id: `arterias_${l}`, nome: `Artérias do membro inferior ${l}`,
                normal: `Artérias femoral comum, femoral superficial, poplítea e tibiais do membro inferior ${l} pérvias, com fluxo trifásico e sem placas evidentes ao método.`,
                medidas: [
                    { id: 'vps_femoral', rotulo: 'Velocidade sistólica: femoral', unid: 'cm/s', dec: true },
                    { id: 'vps_poplitea', rotulo: 'Velocidade sistólica: poplítea', unid: 'cm/s', dec: true },
                ],
                opcoes: [
                    desc('placa', 'Placa ateromatosa', `Placa ateromatosa em artéria do membro inferior ${l} (descrever segmento, composição e medida da velocidade sistólica no ponto)`),
                    desc('estenose', 'Alteração do fluxo sugestiva de estenose', `Alteração do fluxo em artéria do membro inferior ${l} (descrever segmento, padrão da onda e velocidades)`),
                    desc('oclusao', 'Oclusão', `Segmento arterial sem fluxo no membro inferior ${l} (descrever segmento e circulação colateral)`),
                    desc('aneurisma', 'Dilatação aneurismática', `Dilatação aneurismática arterial no membro inferior ${l} (descrever segmento e diâmetro)`),
                    desc('padrao', 'Padrão monofásico ou bifásico', `Padrão da onda de fluxo monofásico ou bifásico no membro inferior ${l} (descrever segmento)`),
                ],
            })),
        ],
    },
);


// --- Referências bibliográficas (mostradas na tela de cada laudo e em docs/laudos-ultrassonografia.md) ---
// Só entram fontes cuja existência foi conferida em página aberta. As FRASES dos modelos são texto de partida "a conferir"
// e não têm fonte própria; as referências abaixo sustentam as fórmulas e a estrutura dos exames.
export const REFERENCIAS_LAUDO_US = [
    { id: 'papageorghiou2014', citacao: 'Papageorghiou AT, Kennedy SH, Salomon LJ, et al. International standards for early fetal size and pregnancy dating based on ultrasound measurement of crown-rump length in the first trimester of pregnancy. Ultrasound Obstet Gynecol. 2014 (INTERGROWTH-21st).', url: 'https://media.tghn.org/articles/CRL_standards.pdf', uso: 'Idade gestacional pelo comprimento cabeça-nádega.' },
    { id: 'hadlock1984', citacao: 'Hadlock FP, Deter RL, Harrist RB, Park SK. Estimating fetal age: computer-assisted analysis of multiple fetal growth parameters. Radiology. 1984;152(2):497-501.', url: 'https://obgyn.utoronto.ca/sites/default/files/Hadlock%20Radiology%201984.pdf', uso: 'Idade gestacional pela biometria (DBP, CC, CA, fêmur).' },
    { id: 'hadlock1985', citacao: 'Hadlock FP, Harrist RB, Sharman RS, Deter RL, Park SK. Estimation of fetal weight with the use of head, body, and femur measurements: a prospective study. Am J Obstet Gynecol. 1985;151(3):333-337. (Fórmula conferida na ficha do LOINC.)', url: 'https://www.findacode.com/loinc/11735-8--efw-from-acbpdflhadlock85.html', uso: 'Peso fetal estimado.' },
    { id: 'brunn1981', citacao: 'Brunn J, Block U, Ruf G, Bos I, Kunze WP, Scriba PC. Volumetrie der Schilddrüsenlappen mittels Real-time-Sonographie. Dtsch Med Wochenschr. 1981;106(41):1338-1340. (Citação conferida só em fonte secundária.)', url: 'https://epub.ub.uni-muenchen.de/8412/', uso: 'Fator 0,479 do volume da tireoide.' },
    { id: 'papageorghiou2014_lancet', citacao: 'Papageorghiou AT, Ohuma EO, Altman DG, et al. International standards for fetal growth based on serial ultrasound measurements: the Fetal Growth Longitudinal Study of the INTERGROWTH-21st Project. Lancet. 2014;384(9946):869-879.', url: 'https://media.tghn.org/medialibrary/2017/03/05_Fetal.pdf', uso: 'Tabelas de centis de DBP, CC, CA e fêmur (14 a 40 semanas)' },
    { id: 'drukker2020', citacao: 'Drukker L, et al. International gestational age-specific centiles for umbilical artery Doppler indices: a longitudinal prospective cohort study of the INTERGROWTH-21st Project. Am J Obstet Gynecol. 2020;222(6):602.e1-602.e15.', url: 'https://openaccess.sgul.ac.uk/111829/1/PIIS0002937820300193.pdf', uso: 'Tabelas de centis de IP, IR e S/D da artéria umbilical (24 a 40 semanas)' },
    { id: 'isuog_2t', citacao: 'ISUOG Clinical Standards Committee. ISUOG Practice Guidelines (updated): performance of the routine mid-trimester fetal ultrasound scan. Ultrasound Obstet Gynecol. 2022;59(6):840-856. DOI 10.1002/uog.24888.', url: 'https://doi.org/10.1002/uog.24888', uso: 'Roteiro de estruturas do exame morfológico (Tabela 1)' },
    { id: 'dic_carotidas2023', citacao: 'Departamento de Imagem Cardiovascular da SBC, Colégio Brasileiro de Radiologia e Sociedade Brasileira de Angiologia e de Cirurgia Vascular. Atualização da Recomendação para Avaliação da Doença das Artérias Carótidas e Vertebrais pela Ultrassonografia Vascular. Arq Bras Cardiol 2023;120(10):e20230695.', url: 'https://doi.org/10.36660/abc.20230695', uso: 'Definição de placa, faixas de estenose da ACI (Tabela 2) e cortes da vertebral proximal (Tabela 6); texto original conferido.' },
    { id: 'aium_abdome', citacao: 'AIUM, ACR, SPR, SRU. Practice Parameter for the Performance of an Ultrasound Examination of the Abdomen or Retroperitoneum (2021).', url: 'https://AIUM.ORG/resources/practice-parameters', uso: 'Estrutura dos exames de abdome e vias urinárias.' },
    { id: 'aium_escrotal', citacao: 'AIUM. Practice Parameter for the Performance of a Scrotal Ultrasound Examination.', url: 'https://www.aium.org/resources/practice-parameters/scrotal', uso: 'Estrutura do exame de bolsa escrotal.' },
    { id: 'aium_obstetrico', citacao: 'AIUM. Practice Parameter for the Performance of Detailed Second- and Third-Trimester Diagnostic Obstetric Ultrasound Examinations (2019).', url: 'https://aium.org/resources/practice-parameters/obstetric-(detailed-2nd-3rd-trimester-anatomy)', uso: 'Estrutura do exame obstétrico do 2º/3º trimestres.' },
    { id: 'isuog_1t', citacao: 'Salomon LJ, Alfirevic Z, Bilardo CM, et al. ISUOG practice guidelines: performance of first-trimester fetal ultrasound scan. Ultrasound Obstet Gynecol. 2013;41:102-113.', url: 'https://ub01.uni-tuebingen.de/xmlui/handle/10900/120725', uso: 'Estrutura do exame obstétrico do 1º trimestre.' },
    { id: 'tirads2017', citacao: 'Tessler FN, Middleton WD, Grant EG, et al. ACR Thyroid Imaging, Reporting and Data System (TI-RADS): White Paper of the ACR TI-RADS Committee. J Am Coll Radiol. 2017;14(5):587-595.', url: 'https://pubmed.ncbi.nlm.nih.gov/28372962/', uso: 'Tabela de pontos e níveis TR1 a TR5 (só pontuação, sem indicação de punção ou seguimento).' },
    { id: 'birads2013', citacao: 'American College of Radiology. ACR BI-RADS Atlas, 5th ed. Breast Imaging Reporting and Data System. 2013; Quick Reference Guide v2025.', url: 'https://www.acr.org/Clinical-Resources/Reporting-and-Data-Systems/Bi-Rads', uso: 'Categorias de avaliação 0 a 6 (nomes oficiais; sem conduta) e léxico de ultrassom (forma, orientação, margem, padrão do eco, características posteriores, calcificações, vascularização).' },
    { id: 'who_msk2002', citacao: 'Davies AM, Pettersson H. The WHO Manual of Diagnostic Imaging, vol. 2: Radiographic Anatomy and Interpretation of the Musculoskeletal System. Geneva: World Health Organization / International Society of Radiology; 2002. ISBN 9789241545556.', url: 'https://iris.who.int/server/api/core/bitstreams/30d87da3-6983-41bf-bde5-9c14099c5ef9/content', uso: 'Terminologia descritiva de radiografia osteoarticular (fraturas e luxações, reação periosteal, sinais articulares, altura vertebral e discal); sem classificação, diagnóstico sugerido ou conduta.' },
    { id: 'aium_msk2017', citacao: 'AIUM, em conjunto com ACR, SPR e SRU. AIUM Practice Parameter for the Performance of a Musculoskeletal Ultrasound Examination (2017; atualização publicada em J Ultrasound Med 2023, doi 10.1002/jum.16228).', url: 'https://www.aium.org/docs/default-source/practice-guideline/AIUM-Practice-Guideline-for-the-Performance-of-a-Musculoskeletal-Ultrasound-Examination.pdf', uso: 'Estruturas a avaliar em ombro, cotovelo, punho e mão, quadril, joelho, tornozelo e pé (PDF de 2017 lido; a versão de 2023 não foi aberta).' },
    { id: 'aium_penil2023', citacao: 'AIUM. Practice Parameter for the Performance of Penile Ultrasound (2023).', url: 'https://onlinelibrary.wiley.com/doi/10.1002/jum.16235', uso: 'Referência do exame de pênis (título, ano e link conferidos na página de Urologia da AIUM; texto não aberto).' },
    { id: 'aium_efast2022', citacao: 'AIUM. Practice Parameter for the Performance of the Extended Focused Assessment with Sonography for Trauma (EFAST) Examination (2022).', url: 'https://onlinelibrary.wiley.com/doi/10.1002/jum.16027', uso: 'Referência do exame FAST (título, ano e link conferidos na página da AIUM; texto não aberto).' },
    { id: 'sru_elasto2020', citacao: 'Barr RG, Wilson SR, Rubens D, Garcia-Tsao G, Ferraioli G. Update to the Society of Radiologists in Ultrasound Liver Elastography Consensus Statement. Radiology. 2020;296(2):263-274. doi:10.1148/radiol.2020192437.', url: 'https://pubs.rsna.org/doi/full/10.1148/radiol.2020192437', uso: 'Referência da elastografia hepática: técnica e relato (citação conferida em buscas; o texto completo não foi aberto). O sistema só mostra os números, sem pontos de corte.' },
    { id: 'sbc_valvopatias2026', citacao: 'Sociedade Brasileira de Cardiologia. Diretriz Brasileira de Valvopatias – 2026. Arq Bras Cardiol 2026;123(10):e20260796 (texto original lido; quadros de gravidade da estenose aórtica, da insuficiência mitral primária e da insuficiência aórtica).', url: 'https://doi.org/10.36660/abc.20260796', uso: 'Faixas de gravidade consultadas no modelo de ecocardiograma.' },
    { id: 'sbc_scassst2021', citacao: 'Sociedade Brasileira de Cardiologia. Diretrizes sobre Angina Instável e Infarto Agudo do Miocárdio sem Supradesnível do Segmento ST – 2021. Arq Bras Cardiol 2021;117(1):181-264 (texto original lido; WMSI, strain global e derivações adicionais do ECG).', url: 'https://doi.org/10.36660/abc.20210180', uso: 'Índice de motilidade segmentar e strain na suspeita de isquemia.' },
    { id: 'dic_strain2023', citacao: 'Departamento de Imagem Cardiovascular da SBC. Posicionamento sobre o uso do strain miocárdico, 2023. Arq Bras Cardiol 2023;120(12):e20230646 (texto original lido; valor de normalidade do SLG do VE ≈ 20%).', url: 'https://doi.org/10.36660/abc.20230646', uso: 'Nota de normalidade do strain longitudinal global.' },
    { id: 'sbc_ecg2022', citacao: 'Samesima N, et al. Diretriz da Sociedade Brasileira de Cardiologia sobre a Análise e Emissão de Laudos Eletrocardiográficos – 2022. Arq Bras Cardiol. 2022;119(4):638-680. doi:10.36660/abc.20220623.', url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC9563889', uso: 'Estrutura do laudo descritivo (ritmo e frequência, onda P e PR, eixos, QRS, repolarização) e terminologia de ritmos, bloqueios e alterações de ST-T. Sem critérios com pontos, valores de referência ou conduta.' },
    { id: 'isuog_3t', citacao: 'Khalil A, Sotiriadis A, D\'Antonio F, et al. ISUOG Practice Guidelines: performance of third-trimester obstetric ultrasound scan. Ultrasound Obstet Gynecol. 2024;63:131-147. DOI 10.1002/uog.27538.', url: 'https://doi.org/10.1002/uog.27538', uso: 'Estrutura do exame obstétrico do 3º trimestre (apresentação, placenta, líquido, biometria).' },
];

const REFS_POR_MODELO = {
    'ecg-repouso': ['sbc_ecg2022', 'sbc_scassst2021'], 'eco-transtoracico': ['sbc_valvopatias2026', 'dic_strain2023', 'sbc_scassst2021'],
    ...Object.fromEntries(['us-ombro', 'us-cotovelo', 'us-punho-mao', 'us-quadril', 'us-joelho', 'us-tornozelo-pe'].map((id) => [id, ['aium_msk2017']])),
    'doppler-carotidas': ['dic_carotidas2023'], penis: ['aium_penil2023'], fast: ['aium_efast2022'], 'elastografia-hepatica': ['sru_elasto2020'], 'doppler-renal': ['aium_abdome'], 'doppler-porta': ['aium_abdome'],
    ...Object.fromEntries(MODELOS_RX.map((m) => [m.id, ['who_msk2002']])),
    'abdome-total': ['aium_abdome'], 'abdome-superior': ['aium_abdome'], 'vias-urinarias': ['aium_abdome'],
    'bolsa-escrotal': ['aium_escrotal'], tireoide: ['brunn1981', 'tirads2017'], mamas: ['birads2013'],
    'obstetrico-1-trimestre': ['isuog_1t', 'papageorghiou2014'],
    'obstetrico-2-3-trimestre': ['isuog_3t', 'aium_obstetrico', 'hadlock1984', 'hadlock1985', 'papageorghiou2014_lancet'],
    'doppler-obstetrico': ['drukker2020', 'isuog_3t'],
    'obstetrico-morfologico': ['isuog_2t', 'papageorghiou2014_lancet', 'hadlock1984', 'hadlock1985'],
};
MODELOS_BASE.push(...MODELOS_RX, ...MODELOS_ECG, ...MODELOS_ECO, ...MODELOS_US_MSK, ...MODELOS_US_EXTRA);
MODELOS_BASE.forEach((m) => { m.referencias = REFS_POR_MODELO[m.id] || []; });

export const MODELOS_LAUDO_US = MODELOS_BASE;

export const acharModeloLaudo = (id) => MODELOS_LAUDO_US.find((m) => m.id === id) || null;
