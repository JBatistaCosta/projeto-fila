// Modelos prontos de RADIOGRAFIA osteoarticular (categoria RX da aba "Laudos de exames").
// Fonte lida: The WHO Manual of Diagnostic Imaging, vol. 2 (Radiographic Anatomy and Interpretation of the Musculoskeletal System), Davies AM, Pettersson H; OMS/ISR, 2002
// (cap. 1 princípios gerais e relatório; cap. 2 terminologia; cap. 4 trauma: classificação de fraturas e luxações, coxins gordurosos do cotovelo, altura vertebral e discal;
// cap. 6 artrite: abordagem sistemática e sinais de osteoartrose; cap. 9 tumores: descrição da lesão óssea, reação periosteal).
// SÓ terminologia descritiva do manual: nenhuma classificação com pontos, nenhum diagnóstico sugerido, nenhuma conduta, nenhum valor de referência. Tudo "a conferir"; só o João marca "revisado".
// Sem Firebase (importado por laudosUs.js).

const LADOS = ['direito', 'esquerdo'];

/** Opções de achado comuns a toda radiografia osteoarticular (ossos, articulações, partes moles). `local` = "do joelho direito" etc. */
function opcoesOsteoarticulares(local, { articulacao = true, extras = [] } = {}) {
    const o = (id, rotulo, achado, impressao, grupo) => ({ id, rotulo, achado, impressao, ...(grupo ? { grupo } : {}) });
    return [
        o('fratura_sem_desvio', 'Fratura sem desvio', `Traço de fratura sem desvio, com fragmentos justapostos e deformidade mínima (descrever osso, local e padrão do traço nos comentários).`, `Fratura sem desvio (ver descrição).`, 'fratura'),
        o('fratura_desviada', 'Fratura com desvio', `Fratura com afastamento entre as margens e deformidade (descrever osso, local, padrão do traço, desvio e angulação nos comentários).`, `Fratura com desvio (ver descrição).`, 'fratura'),
        o('fratura_cominutiva', 'Fratura cominutiva', `Fratura com dois ou mais fragmentos (descrever osso, local e desvio nos comentários).`, `Fratura cominutiva (ver descrição).`, 'fratura'),
        o('fratura_incompleta', 'Fratura incompleta', `Fratura incompleta, com parte da cortical íntegra (descrever osso e local nos comentários).`, `Fratura incompleta (ver descrição).`, 'fratura'),
        o('calo', 'Calo ósseo', `Calo ósseo ao redor de foco de fratura (descrever osso e local nos comentários).`, `Sinais de consolidação em foco de fratura (ver descrição).`),
        o('luxacao', 'Luxação', `Superfícies articulares totalmente deslocadas, sem contato entre elas (descrever articulação e direção nos comentários).`, `Luxação (ver descrição).`, 'luxacao'),
        o('subluxacao', 'Subluxação', `Superfícies articulares parcialmente deslocadas, com algum contato (descrever articulação e direção nos comentários).`, `Subluxação (ver descrição).`, 'luxacao'),
        o('lise', 'Área de lise óssea', `Área de destruição óssea (descrever osso, local, limites e zona de transição nos comentários).`, `Lesão lítica óssea (ver descrição).`),
        o('esclerose', 'Área de esclerose', `Área de aumento da densidade óssea (descrever osso e local nos comentários).`, `Esclerose óssea (ver descrição).`),
        o('desmineralizacao', 'Redução da densidade óssea', `Redução da densidade óssea (descrever se localizada, periarticular ou difusa, nos comentários).`, `Redução da densidade óssea (ver descrição).`),
        o('erosao_cortical', 'Erosão ou destruição da cortical', `Erosão ou destruição da cortical (descrever osso e local nos comentários).`, `Alteração da cortical óssea (ver descrição).`),
        o('periostal_lamelar', 'Reação periosteal lamelar', `Reação periosteal lamelar, em lâmina fina de osso novo (única ou em camadas; descrever osso e extensão nos comentários).`, `Reação periosteal (ver descrição).`, 'periostal'),
        o('periostal_interrompida', 'Reação periosteal interrompida', `Reação periosteal interrompida, descontínua (descrever osso e extensão nos comentários).`, `Reação periosteal (ver descrição).`, 'periostal'),
        o('periostal_complexa', 'Reação periosteal complexa', `Reação periosteal com mais de um padrão ou espiculada (descrever osso e extensão nos comentários).`, `Reação periosteal (ver descrição).`, 'periostal'),
        ...(articulacao ? [
            o('espaco_reduzido_uniforme', 'Redução uniforme do espaço articular', `Redução do espaço articular de forma uniforme em toda a articulação (descrever articulação nos comentários).`, `Redução do espaço articular (ver descrição).`, 'espaco'),
            o('espaco_reduzido_assimetrico', 'Redução assimétrica do espaço articular', `Redução assimétrica do espaço articular (descrever compartimento ou articulação nos comentários).`, `Redução do espaço articular (ver descrição).`, 'espaco'),
            o('osteofitos', 'Osteófitos marginais', `Osteófitos marginais (descrever articulação e extensão nos comentários).`, `Osteófitos (ver descrição).`),
            o('esclerose_subcondral', 'Esclerose subcondral', `Esclerose subcondral (descrever articulação nos comentários).`, `Esclerose subcondral (ver descrição).`),
            o('erosoes', 'Erosões articulares', `Erosões ósseas articulares (descrever articulação, localização marginal ou periarticular e aspecto dos limites nos comentários).`, `Erosões articulares (ver descrição).`),
            o('desalinhamento', 'Alteração do alinhamento', `Alteração do alinhamento ósseo na articulação (descrever varo, valgo ou desvio nos comentários).`, `Alteração do alinhamento (ver descrição).`),
            o('anquilose', 'Anquilose', `Fusão óssea articular, com anquilose (descrever articulação nos comentários).`, `Anquilose (ver descrição).`),
        ] : []),
        ...extras,
        o('partes_moles', 'Aumento de volume de partes moles', `Aumento de volume de partes moles (descrever local, aspecto simétrico ou excêntrico, e planos gordurosos nos comentários).`, `Aumento de volume de partes moles (ver descrição).`),
        o('corpo_estranho', 'Corpo estranho ou material de síntese', `Material metálico ou corpo estranho (descrever tipo, posição e relação com os ossos nos comentários).`, `Material metálico ou corpo estranho (ver descrição).`),
    ];
}

const normalLocal = (nome) => `${nome} com alinhamento, estrutura óssea, espaços articulares e partes moles sem alterações evidentes ao método.`;
const modeloRx = (id, titulo, orgaos) => ({ id, titulo, modalidade: 'rx', grupo: 'radiografia', status: 'a_conferir', orgaos });
const porLadoRx = (fn) => LADOS.map(fn);

const apendicular = (id, titulo, rotuloLocal, articulacao = true, extras = []) => modeloRx(id, titulo,
    porLadoRx((l) => ({ id: `${id.replace(/^rx-/, '').replace(/-/g, '_')}_${l}`, nome: `${rotuloLocal} ${l}`, normal: normalLocal(`${rotuloLocal} ${l}`), lesoes: true, opcoes: opcoesOsteoarticulares(`${rotuloLocal} ${l}`, { articulacao, extras }) })));

const coluna = (id, titulo, nome) => modeloRx(id, titulo, [
    {
        id: id.replace(/^rx-/, '').replace(/-/g, '_'), nome, normal: `${nome} com alinhamento, altura dos corpos vertebrais e dos espaços discais sem alterações evidentes ao método.`, lesoes: true,
        opcoes: opcoesOsteoarticulares(nome, {
            extras: [
                { id: 'altura_corpo', rotulo: 'Redução da altura de corpo vertebral', achado: 'Redução da altura de corpo vertebral (descrever nível e se anterior, posterior ou global, nos comentários).', impressao: 'Redução da altura de corpo vertebral (ver descrição).' },
                { id: 'disco_reduzido', rotulo: 'Redução do espaço discal', achado: 'Redução da altura de espaço discal (descrever nível nos comentários).', impressao: 'Redução do espaço discal (ver descrição).', grupo: 'disco' },
                { id: 'disco_alargado', rotulo: 'Alargamento do espaço discal', achado: 'Alargamento de espaço discal (descrever nível nos comentários).', impressao: 'Alargamento do espaço discal (ver descrição).', grupo: 'disco' },
                { id: 'listese', rotulo: 'Deslizamento vertebral', achado: 'Deslizamento anterior de um segmento vertebral sobre o inferior (descrever níveis nos comentários).', impressao: 'Deslizamento vertebral (ver descrição).' },
            ],
        }),
    },
]);

export const MODELOS_RX = [
    apendicular('rx-ombro', 'Radiografia de ombro', 'Ombro'),
    apendicular('rx-cotovelo', 'Radiografia de cotovelo', 'Cotovelo', true, [
        { id: 'coxins', rotulo: 'Coxins gordurosos deslocados ou visíveis', achado: 'Coxins gordurosos do cotovelo deslocados ou visíveis (descrever se anterior e/ou posterior nos comentários).', impressao: 'Alteração dos coxins gordurosos do cotovelo (ver descrição).' },
    ]),
    apendicular('rx-punho-mao', 'Radiografia de punho e mão', 'Punho e mão'),
    modeloRx('rx-bacia-quadris', 'Radiografia de bacia e quadris', [
        { id: 'bacia', nome: 'Bacia óssea', normal: normalLocal('Bacia óssea'), lesoes: true, opcoes: opcoesOsteoarticulares('bacia', { articulacao: false }) },
        ...porLadoRx((l) => ({ id: `quadril_${l}`, nome: `Quadril ${l}`, normal: normalLocal(`Quadril ${l}`), lesoes: true, opcoes: opcoesOsteoarticulares(`quadril ${l}`) })),
    ]),
    apendicular('rx-joelho', 'Radiografia de joelho', 'Joelho'),
    apendicular('rx-tornozelo-pe', 'Radiografia de tornozelo e pé', 'Tornozelo e pé'),
    coluna('rx-coluna-cervical', 'Radiografia de coluna cervical', 'Coluna cervical'),
    coluna('rx-coluna-toracica', 'Radiografia de coluna torácica', 'Coluna torácica'),
    coluna('rx-coluna-lombar', 'Radiografia de coluna lombar', 'Coluna lombar'),
];
