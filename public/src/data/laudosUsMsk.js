// Modelos de ultrassonografia (etapa 22): musculoesquelético por região e exames que ainda faltavam
// (pênis, FAST, ATM, elastografia hepática, DIU, translabial, Doppler renal e da veia porta).
// TEXTO PRÓPRIO: as frases foram escritas para este sistema a partir de estrutura e terminologia padrão de cada exame (lista de estruturas a avaliar),
// sem cópia de modelos de terceiros. Só descrição: nenhuma classificação com pontos, valor de referência, diagnóstico sugerido ou conduta.
// Tudo "a conferir"; só o João marca "revisado". Sem Firebase (importado por laudosUs.js).

const LADOS = ['direito', 'esquerdo'];
const MEDIDA = { dec: true };
const opc = (id, rotulo, achado, impressao, grupo) => ({ id, rotulo, achado, impressao, ...(grupo ? { grupo } : {}) });
const nodulo = (alvo) => opc('nodulo', 'Nódulo/lesão (descrever)', `Nódulo ou lesão ${alvo} (descrever local, medidas, contornos, ecotextura e vascularização nos comentários).`, `Nódulo ou lesão ${alvo} (ver descrição).`);
const colecao = (alvo) => opc('colecao', 'Coleção líquida', `Coleção líquida ${alvo} (descrever medidas e conteúdo nos comentários).`, `Coleção líquida ${alvo}.`);

/** Opções de um tendão: o nome do tendão vai na frase. */
const opcoesTendao = (alvo) => [
    opc('tendinopatia', 'Espessamento/alteração do padrão fibrilar', `${alvo} com espessamento e alteração do padrão fibrilar (descrever medidas e vascularização ao Doppler nos comentários).`, `Tendinopatia ${alvo.replace(/^Tendão /, 'do tendão ').replace(/^Tendões /, 'dos tendões ')} (ver descrição).`),
    opc('rotura_parcial', 'Rotura parcial', `Solução de continuidade parcial das fibras de ${alvo.toLowerCase()} (descrever local e extensão nos comentários).`, `Rotura parcial (ver descrição).`, 'rotura'),
    opc('rotura_total', 'Rotura completa', `Solução de continuidade completa das fibras de ${alvo.toLowerCase()} (descrever local, extensão e retração nos comentários).`, `Rotura completa (ver descrição).`, 'rotura'),
    opc('liquido_bainha', 'Líquido na bainha', `Líquido na bainha sinovial de ${alvo.toLowerCase()} (descrever quantidade nos comentários).`, `Líquido na bainha tendínea (ver descrição).`),
    opc('calcificacao', 'Calcificação', `Calcificação ${alvo.toLowerCase().replace(/^tendão /, 'no tendão ').replace(/^tendões /, 'nos tendões ')} (descrever local e medidas nos comentários).`, `Calcificação tendínea (ver descrição).`),
];
const opcoesArticulacao = (alvo) => [
    opc('derrame', 'Derrame articular', `Derrame ${alvo} (descrever quantidade e aspecto do líquido nos comentários).`, `Derrame articular.`),
    opc('sinovite', 'Espessamento sinovial', `Espessamento sinovial ${alvo} (descrever extensão e vascularização ao Doppler nos comentários).`, `Espessamento sinovial (ver descrição).`),
    opc('osteofitos', 'Osteófitos/irregularidade óssea', `Irregularidades das superfícies ósseas, com osteófitos marginais ${alvo} (descrever local nos comentários).`, `Alterações ósseas degenerativas (ver descrição).`),
    opc('corpo_livre', 'Corpo livre intra-articular', `Imagem sugestiva de corpo livre intra-articular ${alvo} (descrever local e medidas nos comentários).`, `Corpo livre intra-articular (ver descrição).`),
];

/** Uma estrutura repetida nos dois lados: id_direito e id_esquerdo, nome "Nome — direito". */
const porLado = (f) => LADOS.map((l) => {
    const o = f(l);
    return { ...o, id: `${o.id}_${l}`, nome: `${o.nome} (${l})` };
});

/** Região osteoarticular (US musculoesquelético), com as estruturas pedidas e as comuns a todas. */
const regiao = ({ id, titulo, estruturas, derrameAlvo }) => ({
    id, titulo, grupo: 'segmentar', status: 'a_conferir',
    orgaos: [
        ...estruturas.flatMap(({ id: sid, nome, normal, tipo, alvo, medida, extras = [] }) => porLado(() => ({
            id: sid, nome, normal,
            ...(medida ? { medidas: [{ id: 'espessura', rotulo: medida.rotulo, unid: medida.unid || 'mm', ...MEDIDA }] } : {}),
            opcoes: [...(tipo === 'tendao' ? opcoesTendao(alvo) : tipo === 'articulacao' ? opcoesArticulacao(alvo) : []), ...extras],
        }))),
        ...porLado(() => ({
            id: 'partes_moles', nome: 'Partes moles periarticulares',
            normal: 'Partes moles periarticulares sem coleções, massas ou alterações da ecotextura.',
            lesoes: true,
            opcoes: [nodulo('nas partes moles'), colecao('nas partes moles'),
                opc('edema', 'Edema/espessamento do subcutâneo', 'Espessamento e aumento da ecogenicidade do tecido subcutâneo, com aspecto de edema.', 'Edema do subcutâneo.')],
        })),
    ],
});

const bursa = (nome, alvo) => ({
    id: 'bursa', nome, normal: `${nome} sem distensão líquida ou espessamento.`, tipo: 'bursa', alvo,
    extras: [opc('bursite', 'Distensão líquida/espessamento', `Distensão líquida e/ou espessamento da ${alvo} (descrever medidas nos comentários).`, `Alteração da ${alvo} (ver descrição).`)],
});

export const MODELOS_US_MSK = [
    regiao({
        id: 'us-ombro', titulo: 'Ultrassonografia de ombro',
        estruturas: [
            { id: 'manguito', nome: 'Tendões do manguito rotador', tipo: 'tendao', alvo: 'Tendões do manguito rotador', normal: 'Tendões supraespinal, infraespinal, subescapular e redondo menor com espessura, contornos e padrão fibrilar habituais, sem roturas.', medida: { rotulo: 'Espessura do tendão supraespinal' } },
            { id: 'biceps', nome: 'Tendão da cabeça longa do bíceps', tipo: 'tendao', alvo: 'Tendão da cabeça longa do bíceps', normal: 'Tendão da cabeça longa do bíceps em posição, com padrão fibrilar habitual e sem líquido na bainha.' },
            { id: 'glenoumeral', nome: 'Articulação glenoumeral', tipo: 'articulacao', alvo: 'na articulação glenoumeral', normal: 'Articulação glenoumeral sem derrame ou espessamento sinovial evidentes.' },
            { ...bursa('Bursa subacromial-subdeltoidea', 'bursa subacromial-subdeltoidea') },
            { id: 'acromioclavicular', nome: 'Articulação acromioclavicular', tipo: 'articulacao', alvo: 'na articulação acromioclavicular', normal: 'Articulação acromioclavicular sem derrame ou irregularidades ósseas evidentes.' },
        ],
    }),
    regiao({
        id: 'us-cotovelo', titulo: 'Ultrassonografia de cotovelo',
        estruturas: [
            { id: 'extensores', nome: 'Tendão comum dos extensores (epicôndilo lateral)', tipo: 'tendao', alvo: 'Tendão comum dos extensores', normal: 'Tendão comum dos extensores com espessura e padrão fibrilar habituais, sem roturas.' },
            { id: 'flexores', nome: 'Tendão comum dos flexores (epicôndilo medial)', tipo: 'tendao', alvo: 'Tendão comum dos flexores', normal: 'Tendão comum dos flexores com espessura e padrão fibrilar habituais, sem roturas.' },
            { id: 'biceps_distal', nome: 'Tendão distal do bíceps', tipo: 'tendao', alvo: 'Tendão distal do bíceps', normal: 'Tendão distal do bíceps com inserção e padrão fibrilar habituais.' },
            { id: 'triceps_distal', nome: 'Tendão distal do tríceps', tipo: 'tendao', alvo: 'Tendão distal do tríceps', normal: 'Tendão distal do tríceps com inserção e padrão fibrilar habituais.' },
            { id: 'articulacao', nome: 'Articulação do cotovelo', tipo: 'articulacao', alvo: 'na articulação do cotovelo', normal: 'Articulação do cotovelo sem derrame ou espessamento sinovial evidentes.' },
            { ...bursa('Bursa olecraniana', 'bursa olecraniana') },
        ],
    }),
    regiao({
        id: 'us-punho-mao', titulo: 'Ultrassonografia de punho e mão',
        estruturas: [
            { id: 'extensores', nome: 'Tendões extensores', tipo: 'tendao', alvo: 'Tendões extensores', normal: 'Tendões extensores com padrão fibrilar habitual e sem líquido nas bainhas.' },
            { id: 'flexores', nome: 'Tendões flexores', tipo: 'tendao', alvo: 'Tendões flexores', normal: 'Tendões flexores com padrão fibrilar habitual e sem líquido nas bainhas.' },
            { id: 'nervo_mediano', nome: 'Nervo mediano e túnel do carpo', normal: 'Nervo mediano com aspecto habitual no túnel do carpo.', tipo: 'nervo', medida: { rotulo: 'Área de secção do nervo mediano', unid: 'mm²' }, extras: [opc('nervo_aumentado', 'Aumento de volume/alteração da ecotextura', 'Nervo mediano com aumento de volume e/ou alteração da ecotextura (descrever nível e medidas nos comentários).', 'Alteração do nervo mediano (ver descrição).')] },
            { id: 'articulacao', nome: 'Articulações do punho e da mão', tipo: 'articulacao', alvo: 'nas articulações avaliadas', normal: 'Articulações avaliadas sem derrame ou espessamento sinovial evidentes.' },
            { id: 'cisto', nome: 'Região dorsal e volar (cistos e massas)', normal: 'Sem cistos ou massas evidentes na região avaliada.', tipo: 'massa', extras: [opc('cisto_sinovial', 'Lesão cística (descrever)', 'Lesão cística, de conteúdo anecoico, nas proximidades de articulação ou bainha (descrever local, medidas e conexão com a articulação nos comentários).', 'Lesão cística periarticular (ver descrição).')] },
        ],
    }),
    regiao({
        id: 'us-quadril', titulo: 'Ultrassonografia de quadril (adulto)',
        estruturas: [
            { id: 'articulacao', nome: 'Articulação coxofemoral', tipo: 'articulacao', alvo: 'na articulação coxofemoral', normal: 'Recesso anterior da articulação coxofemoral sem distensão líquida ou espessamento sinovial.', medida: { rotulo: 'Distância entre a cápsula e o colo femoral' } },
            { id: 'trocanterica', nome: 'Tendões glúteos e bursa trocantérica', tipo: 'tendao', alvo: 'Tendões glúteos', normal: 'Tendões glúteos médio e mínimo com padrão fibrilar habitual, sem roturas, e bursa trocantérica sem distensão.', extras: [opc('bursite', 'Distensão da bursa trocantérica', 'Distensão líquida da bursa trocantérica (descrever medidas nos comentários).', 'Bursite trocantérica (ver descrição).')] },
            { id: 'tendoes_anteriores', nome: 'Tendões iliopsoas e reto femoral', tipo: 'tendao', alvo: 'Tendões iliopsoas e reto femoral', normal: 'Tendões do iliopsoas e do reto femoral com padrão fibrilar habitual e sem líquido na bursa iliopectínea.' },
            { id: 'isquiotibiais', nome: 'Origem dos isquiotibiais', tipo: 'tendao', alvo: 'Tendão de origem dos isquiotibiais', normal: 'Origem dos tendões isquiotibiais com padrão fibrilar habitual.' },
        ],
    }),
    regiao({
        id: 'us-joelho', titulo: 'Ultrassonografia de joelho',
        estruturas: [
            { id: 'recesso', nome: 'Articulação e recesso suprapatelar', tipo: 'articulacao', alvo: 'no recesso suprapatelar', normal: 'Recesso suprapatelar sem derrame ou espessamento sinovial evidentes.' },
            { id: 'extensor', nome: 'Aparelho extensor (quadricipital e patelar)', tipo: 'tendao', alvo: 'Tendões quadricipital e patelar', normal: 'Tendões quadricipital e patelar com espessura e padrão fibrilar habituais, sem roturas.', medida: { rotulo: 'Espessura do tendão patelar' } },
            { id: 'colaterais', nome: 'Ligamentos colaterais', normal: 'Ligamentos colaterais medial e lateral com aspecto fibrilar habitual e sem coleções adjacentes.', tipo: 'ligamento', extras: [opc('lig_alterado', 'Espessamento/alteração do ligamento (descrever)', 'Ligamento colateral com espessamento e/ou alteração do padrão fibrilar (descrever qual ligamento e medidas nos comentários).', 'Alteração de ligamento colateral (ver descrição).')] },
            { id: 'meniscos', nome: 'Margens dos meniscos', normal: 'Corpos periféricos dos meniscos medial e lateral sem extrusão ou cistos adjacentes.', tipo: 'menisco', extras: [opc('extrusao', 'Extrusão meniscal', 'Extrusão do corpo do menisco além da margem tibial (descrever lado e medida nos comentários).', 'Extrusão meniscal (ver descrição).'), opc('cisto_para', 'Cisto parameniscal', 'Lesão cística junto à margem do menisco (descrever local e medidas nos comentários).', 'Cisto parameniscal (ver descrição).')] },
            { id: 'poplitea', nome: 'Fossa poplítea', normal: 'Fossa poplítea sem coleções ou massas.', tipo: 'poplitea', extras: [opc('baker', 'Cisto na região poplítea', 'Lesão cística na região poplítea medial, entre o gastrocnêmio medial e o semimembranoso (descrever medidas e conteúdo nos comentários).', 'Cisto poplíteo (ver descrição).')] },
        ],
    }),
    regiao({
        id: 'us-tornozelo-pe', titulo: 'Ultrassonografia de tornozelo e pé',
        estruturas: [
            { id: 'calcaneo', nome: 'Tendão do calcâneo (Aquiles)', tipo: 'tendao', alvo: 'Tendão do calcâneo', normal: 'Tendão do calcâneo com espessura e padrão fibrilar habituais, sem roturas, e bursas adjacentes sem distensão.', medida: { rotulo: 'Espessura do tendão do calcâneo' } },
            { id: 'fascia', nome: 'Fáscia plantar', normal: 'Fáscia plantar com espessura e ecotextura habituais.', tipo: 'fascia', medida: { rotulo: 'Espessura da fáscia plantar' }, extras: [opc('fascia_espessada', 'Espessamento/alteração da ecotextura', 'Fáscia plantar espessada, com alteração da ecotextura (descrever medidas e vascularização nos comentários).', 'Alteração da fáscia plantar (ver descrição).'), opc('fascia_rotura', 'Descontinuidade parcial', 'Descontinuidade parcial de fibras da fáscia plantar (descrever local nos comentários).', 'Rotura parcial da fáscia plantar (ver descrição).')] },
            { id: 'fibulares', nome: 'Tendões fibulares', tipo: 'tendao', alvo: 'Tendões fibulares', normal: 'Tendões fibulares com padrão fibrilar habitual e posição normal junto ao maléolo.' },
            { id: 'tibial_posterior', nome: 'Tendões tibial posterior e flexores', tipo: 'tendao', alvo: 'Tendão tibial posterior', normal: 'Tendão tibial posterior e flexores medialmente com padrão fibrilar habitual.' },
            { id: 'ligamentos', nome: 'Ligamentos do tornozelo', normal: 'Ligamentos laterais e mediais do tornozelo com aspecto fibrilar habitual.', tipo: 'ligamento', extras: [opc('lig_alterado', 'Espessamento/descontinuidade (descrever)', 'Ligamento com espessamento ou descontinuidade de fibras (descrever qual ligamento e extensão nos comentários).', 'Alteração de ligamento do tornozelo (ver descrição).')] },
            { id: 'articulacao', nome: 'Articulação tibiotalar', tipo: 'articulacao', alvo: 'na articulação tibiotalar', normal: 'Articulação tibiotalar sem derrame ou espessamento sinovial evidentes.' },
        ],
    }),
];

// --- Exames que faltavam (sem lateralidade, ou com a lateralidade própria do exame) ---
const AJUDA_KPA = 'Informe a mediana em kPa, a variação interquartil (IQR) e o número de medidas válidas, como mostrados pelo aparelho. O sistema só mostra os números.';

export const MODELOS_US_EXTRA = [
    {
        id: 'penis', titulo: 'Ultrassonografia de pênis', grupo: 'segmentar', status: 'a_conferir',
        orgaos: [
            { id: 'corpos', nome: 'Corpos cavernosos e esponjoso', normal: 'Corpos cavernosos e esponjoso com ecotextura homogênea e contornos regulares.',
                opcoes: [opc('fibrose', 'Foco de fibrose/placa (descrever)', 'Foco de aumento da ecogenicidade nos corpos cavernosos ou na túnica albugínea, sugerindo fibrose ou placa (descrever local, medidas e sombra acústica nos comentários).', 'Placa/fibrose peniana (ver descrição).'), nodulo('no corpo peniano')], lesoes: true },
            { id: 'albuginea', nome: 'Túnica albugínea', normal: 'Túnica albugínea com espessura e contornos regulares, sem solução de continuidade.',
                opcoes: [opc('albuginea_descontinuidade', 'Descontinuidade da albugínea', 'Descontinuidade da túnica albugínea, com coleção adjacente (descrever local e extensão nos comentários).', 'Descontinuidade da túnica albugínea (ver descrição).')] },
            { id: 'uretra', nome: 'Uretra', normal: 'Uretra peniana sem dilatação ou imagens ecogênicas em seu trajeto.', opcoes: [opc('uretra_alterada', 'Alteração da uretra (descrever)', 'Alteração no trajeto da uretra (descrever local e características nos comentários).', 'Alteração da uretra peniana (ver descrição).')] },
            { id: 'doppler', nome: 'Doppler dos vasos cavernosos', normal: 'Doppler não realizado ou sem alterações descritas.',
                medidas: [
                    { id: 'vps_d', rotulo: 'Velocidade de pico sistólico (direita)', unid: 'cm/s', ...MEDIDA }, { id: 'vfd_d', rotulo: 'Velocidade diastólica final (direita)', unid: 'cm/s', ...MEDIDA },
                    { id: 'vps_e', rotulo: 'Velocidade de pico sistólico (esquerda)', unid: 'cm/s', ...MEDIDA }, { id: 'vfd_e', rotulo: 'Velocidade diastólica final (esquerda)', unid: 'cm/s', ...MEDIDA },
                ], opcoes: [opc('doppler_obs', 'Há observação sobre o Doppler', 'Observações sobre o estudo Doppler nos comentários.', 'Estudo Doppler: ver comentários.')] },
        ],
    },
    {
        id: 'fast', titulo: 'Ultrassonografia FAST (trauma)', grupo: 'geral', status: 'a_conferir',
        orgaos: [
            { id: 'pericardio', nome: 'Janela pericárdica', normal: 'Sem líquido no saco pericárdico.', opcoes: [opc('liquido_pericardio', 'Líquido no pericárdio', 'Líquido no saco pericárdico (descrever quantidade nos comentários).', 'Líquido pericárdico.')] },
            { id: 'hepatorrenal', nome: 'Espaço hepatorrenal (Morison)', normal: 'Sem líquido livre no espaço hepatorrenal.', opcoes: [opc('liquido_hepatorrenal', 'Líquido livre', 'Líquido livre no espaço hepatorrenal (descrever quantidade nos comentários).', 'Líquido livre no espaço hepatorrenal.')] },
            { id: 'esplenorrenal', nome: 'Espaço esplenorrenal e subfrênico esquerdo', normal: 'Sem líquido livre nos espaços esplenorrenal e subfrênico esquerdo.', opcoes: [opc('liquido_esplenorrenal', 'Líquido livre', 'Líquido livre nos espaços esplenorrenal e/ou subfrênico esquerdo (descrever quantidade nos comentários).', 'Líquido livre no hipocôndrio esquerdo.')] },
            { id: 'pelve', nome: 'Pelve (fundo de saco e retrovesical)', normal: 'Sem líquido livre na pelve.', opcoes: [opc('liquido_pelve', 'Líquido livre', 'Líquido livre na pelve (descrever quantidade nos comentários).', 'Líquido livre na pelve.')] },
            { id: 'pleuras', nome: 'Espaços pleurais', normal: 'Sem líquido nos recessos costofrênicos; deslizamento pleural presente.', opcoes: [opc('liquido_pleural', 'Líquido pleural', 'Líquido no espaço pleural (descrever lado e quantidade nos comentários).', 'Derrame pleural (ver descrição).'), opc('sem_deslizamento', 'Ausência de deslizamento pleural', 'Ausência de deslizamento pleural (descrever lado nos comentários).', 'Ausência de deslizamento pleural (ver descrição).')] },
        ],
    },
    {
        id: 'atm', titulo: 'Ultrassonografia de articulação temporomandibular', grupo: 'segmentar', status: 'a_conferir',
        orgaos: LADOS.map((l) => ({
            id: `atm_${l}`, nome: `ATM (${l})`,
            normal: 'Côndilo mandibular com contornos regulares. Disco articular com posição e ecotextura habituais na boca fechada e na abertura. Sem derrame articular.',
            medidas: [{ id: 'abertura', rotulo: 'Excursão do côndilo na abertura máxima', unid: 'mm', ...MEDIDA }],
            opcoes: [
                opc('disco_deslocado', 'Disco deslocado', 'Disco articular deslocado em relação ao côndilo (descrever direção e se há redução na abertura nos comentários).', 'Deslocamento do disco articular (ver descrição).'),
                opc('derrame', 'Derrame articular', 'Derrame articular (descrever quantidade nos comentários).', 'Derrame articular da ATM.'),
                opc('irregularidade', 'Irregularidade do côndilo', 'Irregularidades dos contornos do côndilo mandibular (descrever nos comentários).', 'Irregularidade condilar (ver descrição).'),
                opc('hipomobilidade', 'Hipomobilidade do côndilo', 'Movimento do côndilo reduzido na abertura bucal.', 'Hipomobilidade condilar.'),
            ],
        })),
    },
    {
        id: 'elastografia-hepatica', titulo: 'Elastografia hepática', grupo: 'geral', status: 'a_conferir',
        orgaos: [
            { id: 'figado', nome: 'Fígado (parênquima)', normal: 'Fígado com dimensões, contornos e ecotextura habituais.', ajuda: AJUDA_KPA,
                opcoes: [opc('esteatose', 'Aumento difuso da ecogenicidade', 'Aumento difuso da ecogenicidade do parênquima hepático (descrever grau subjetivo nos comentários).', 'Aumento da ecogenicidade hepática (ver descrição).'), opc('contornos_irregulares', 'Contornos irregulares', 'Contornos hepáticos irregulares.', 'Contornos hepáticos irregulares.')] },
            { id: 'rigidez', nome: 'Elastografia', normal: 'Elastografia realizada conforme a técnica do aparelho.',
                medidas: [
                    { id: 'mediana', rotulo: 'Mediana da rigidez', unid: 'kPa', ...MEDIDA },
                    { id: 'iqr', rotulo: 'Variação interquartil', unid: 'kPa', ...MEDIDA },
                    { id: 'n', rotulo: 'Número de medidas válidas', unid: '', dec: false },
                ], calculos: [{ id: 'iqr_mediana', rotulo: 'Relação variação interquartil/mediana', tipo: 'razao', de: ['iqr', 'mediana'], casas: 2 }],
                opcoes: [opc('limitada', 'Exame com limitação técnica', 'Exame com limitação técnica (descrever motivo nos comentários).', 'Exame com limitação técnica.')] },
        ],
    },
    {
        id: 'diu', titulo: 'Ultrassonografia pélvica para controle de DIU', grupo: 'geral', status: 'a_conferir',
        orgaos: [
            { id: 'utero', nome: 'Útero', normal: 'Útero em anteversoflexão, com contornos regulares e miométrio de ecotextura homogênea.', medidas: [{ id: 'volume_utero', rotulo: 'Volume uterino', unid: 'cm³', ...MEDIDA }],
                opcoes: [opc('mioma', 'Nódulo miometrial (descrever)', 'Nódulo miometrial (descrever local, medidas e contornos nos comentários).', 'Nódulo miometrial (ver descrição).')], lesoes: true },
            { id: 'diu', nome: 'Dispositivo intrauterino', normal: 'Dispositivo intrauterino visualizado em topografia habitual na cavidade endometrial.',
                medidas: [{ id: 'distancia_fundo', rotulo: 'Distância do DIU ao fundo da cavidade', unid: 'mm', ...MEDIDA }],
                opcoes: [
                    opc('diu_baixo', 'Dispositivo baixo, no canal cervical', 'Dispositivo intrauterino em posição baixa, com porção no canal cervical (descrever nos comentários).', 'DIU em posição baixa (ver descrição).', 'posicao'),
                    opc('diu_miometrio', 'Dispositivo no miométrio', 'Dispositivo intrauterino com porção projetada no miométrio (descrever nos comentários).', 'DIU com porção miometrial (ver descrição).', 'posicao'),
                    opc('diu_nao_visto', 'Dispositivo não visualizado', 'Dispositivo intrauterino não visualizado na cavidade uterina.', 'DIU não visualizado na cavidade uterina.', 'posicao'),
                ] },
            { id: 'endometrio', nome: 'Endométrio', normal: 'Endométrio com ecotextura habitual.', medidas: [{ id: 'espessura', rotulo: 'Espessura endometrial', unid: 'mm', ...MEDIDA }] },
            ...LADOS.map((l) => ({ id: `ovario_${l}`, nome: `Ovário ${l}`, normal: `Ovário ${l} com dimensões e ecotextura habituais.`, medidas: [{ id: 'volume', rotulo: 'Volume', unid: 'cm³', ...MEDIDA }],
                opcoes: [opc('cisto', 'Lesão cística (descrever)', `Lesão cística no ovário ${l} (descrever medidas e conteúdo nos comentários).`, `Lesão cística no ovário ${l} (ver descrição).`)], lesoes: true })),
            { id: 'fundo_saco', nome: 'Fundo de saco', normal: 'Sem líquido livre no fundo de saco.', opcoes: [opc('liquido_livre', 'Líquido livre', 'Líquido livre no fundo de saco (descrever quantidade nos comentários).', 'Líquido livre pélvico.')] },
        ],
    },
    {
        id: 'translabial', titulo: 'Ultrassonografia translabial/transperineal (assoalho pélvico)', grupo: 'geral', status: 'a_conferir',
        orgaos: [
            { id: 'bexiga', nome: 'Bexiga e colo vesical', normal: 'Bexiga com paredes regulares. Colo vesical com posição habitual em repouso.', medidas: [{ id: 'residuo', rotulo: 'Resíduo pós-miccional', unid: 'mL', ...MEDIDA }] },
            { id: 'uretra', nome: 'Uretra e região periuretral', normal: 'Uretra sem espessamento. Região periuretral sem cistos ou massas.', opcoes: [opc('cisto_periuretral', 'Lesão cística periuretral', 'Lesão cística periuretral (descrever local e medidas nos comentários).', 'Lesão cística periuretral (ver descrição).')] },
            { id: 'repouso_esforco', nome: 'Mobilidade em repouso e manobra de Valsalva', normal: 'Sem descenso significativo do colo vesical, do útero ou do reto durante a manobra de Valsalva.',
                medidas: [{ id: 'colo_repouso', rotulo: 'Posição do colo vesical em repouso', unid: 'mm', ...MEDIDA }, { id: 'colo_valsalva', rotulo: 'Posição do colo vesical no Valsalva', unid: 'mm', ...MEDIDA }],
                opcoes: [opc('cistocele', 'Descenso da parede anterior (bexiga)', 'Descenso da bexiga durante a manobra de Valsalva (descrever medida nos comentários).', 'Descenso vesical ao Valsalva (ver descrição).'), opc('retocele', 'Descenso do reto/parede posterior', 'Descenso do reto ou da parede posterior durante a manobra de Valsalva (descrever medida nos comentários).', 'Descenso da parede posterior ao Valsalva (ver descrição).')] },
            { id: 'esfincter', nome: 'Complexo esfincteriano anal', normal: 'Esfíncteres anais interno e externo íntegros, com espessura e ecotextura habituais.', opcoes: [opc('defeito_esfincter', 'Descontinuidade esfincteriana', 'Descontinuidade do esfíncter anal (descrever extensão angular e plano nos comentários).', 'Defeito do esfíncter anal (ver descrição).')] },
        ],
    },
    {
        id: 'doppler-renal', titulo: 'Ultrassonografia com Doppler das artérias renais', grupo: 'geral', status: 'a_conferir',
        orgaos: LADOS.map((l) => ({
            id: `renal_${l}`, nome: `Artéria renal ${fem(l)}`,
            normal: `Artéria renal ${fem(l)} pérvia, com fluxo habitual e sem aceleração focal. Parênquima renal com Doppler habitual.`,
            medidas: [
                { id: 'vps_origem', rotulo: 'Velocidade de pico sistólico na origem', unid: 'cm/s', ...MEDIDA },
                { id: 'vps_terco', rotulo: 'Velocidade de pico sistólico no terço médio', unid: 'cm/s', ...MEDIDA },
                { id: 'vps_aorta', rotulo: 'Velocidade de pico sistólico na aorta', unid: 'cm/s', ...MEDIDA },
                { id: 'ir', rotulo: 'Índice de resistência (intrarrenal)', unid: '', dec: true },
            ],
            calculos: [{ id: 'razao_renal_aorta', rotulo: 'Relação renal/aórtica', tipo: 'razao', de: ['vps_origem', 'vps_aorta'], casas: 2 }],
            opcoes: [
                opc('aceleracao', 'Aceleração focal do fluxo', `Aceleração focal do fluxo na artéria renal ${fem(l)} (descrever local nos comentários).`, `Aceleração focal na artéria renal ${fem(l)} (ver descrição).`),
                opc('oclusao', 'Sem fluxo detectável', `Ausência de fluxo detectável na artéria renal ${fem(l)}.`, `Ausência de fluxo na artéria renal ${fem(l)}.`),
                opc('pico_tardio', 'Onda de morfologia alterada (parvus-tardus)', `Onda espectral com morfologia alterada nas artérias intrarrenais ${fem(l)} (descrever nos comentários).`, `Alteração da onda espectral intrarrenal ${fem(l)} (ver descrição).`),
            ],
        })),
    },
    {
        id: 'doppler-porta', titulo: 'Ultrassonografia com Doppler do sistema porta', grupo: 'geral', status: 'a_conferir',
        orgaos: [
            { id: 'porta', nome: 'Veia porta', normal: 'Veia porta pérvia, com fluxo hepatópeto e calibre habitual.',
                medidas: [{ id: 'diametro', rotulo: 'Diâmetro da veia porta', unid: 'mm', ...MEDIDA }, { id: 'velocidade', rotulo: 'Velocidade média do fluxo', unid: 'cm/s', ...MEDIDA }],
                opcoes: [
                    opc('fluxo_hepatofugo', 'Fluxo hepatofugal', 'Fluxo hepatofugal na veia porta.', 'Fluxo hepatofugal na veia porta.', 'fluxo'),
                    opc('fluxo_bifasico', 'Fluxo bidirecional', 'Fluxo bidirecional na veia porta.', 'Fluxo bidirecional na veia porta.', 'fluxo'),
                    opc('trombo', 'Material no interior (trombo)', 'Material ecogênico no interior da veia porta (descrever extensão e fluxo residual nos comentários).', 'Material no interior da veia porta (ver descrição).'),
                    opc('dilatada', 'Calibre aumentado', 'Veia porta com calibre aumentado.', 'Calibre aumentado da veia porta.'),
                ] },
            { id: 'esplenica_mesenterica', nome: 'Veias esplênica e mesentérica superior', normal: 'Veias esplênica e mesentérica superior pérvias, com fluxo habitual.', opcoes: [opc('trombo_ev', 'Material no interior (descrever)', 'Material no interior de veia esplênica ou mesentérica superior (descrever nos comentários).', 'Alteração das veias esplênica ou mesentérica (ver descrição).')] },
            { id: 'hepaticas', nome: 'Veias hepáticas', normal: 'Veias hepáticas pérvias, com fluxo trifásico habitual.', opcoes: [opc('hepaticas_alteradas', 'Alteração do fluxo (descrever)', 'Alteração do fluxo nas veias hepáticas (descrever nos comentários).', 'Alteração do fluxo hepático venoso (ver descrição).')] },
            { id: 'colaterais', nome: 'Circulação colateral e baço', normal: 'Sem circulação colateral evidente. Baço com dimensões habituais.', medidas: [{ id: 'baco', rotulo: 'Maior eixo do baço', unid: 'cm', ...MEDIDA }],
                opcoes: [opc('colaterais_presentes', 'Circulação colateral', 'Vasos colaterais (descrever local nos comentários).', 'Circulação colateral (ver descrição).'), opc('esplenomegalia', 'Baço aumentado', 'Baço com dimensões aumentadas.', 'Esplenomegalia.')] },
            { id: 'ascite', nome: 'Líquido livre', normal: 'Sem líquido livre na cavidade abdominal.', opcoes: [opc('ascite', 'Líquido livre', 'Líquido livre na cavidade abdominal (descrever quantidade nos comentários).', 'Líquido livre abdominal.')] },
        ],
    },
];
function fem(l) { return l === 'direito' ? 'direita' : 'esquerda'; }
