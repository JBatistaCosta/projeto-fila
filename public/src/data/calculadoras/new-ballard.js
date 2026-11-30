// Idade gestacional pelo New Ballard Score (Ballard 1991, validado de 20 a 44 semanas). Textos em português próprios; desenhos esquemáticos próprios. Status: a conferir.
import { FIG } from './figuras.js';
const opc = (lista, figs) => lista.map(([valor, rotulo, pontos], i) => ({ valor, rotulo, pontos, ...(figs ? { figura: figs[i] } : {}) }));
const CAMPOS_NEURO = ['postura', 'janela', 'recuo', 'poplitea', 'cachecol', 'calcanhar'];
const CAMPOS_FISICOS = ['pele', 'lanugo', 'plantar', 'mama', 'olho', 'genitais'];
const soma = (v) => [...CAMPOS_NEURO, ...CAMPOS_FISICOS].reduce((s, k) => s + Number(String(v[k]).replace(/^[mf]/, '')), 0);
// Tabela de maturidade do artigo (pontos → semanas): -10→20 ... 50→44, ou seja 2 semanas a cada 5 pontos; entre os pontos da tabela, interpolação linear
const semanas = (pontos) => 24 + 0.4 * pontos;
const DICA_DESENHO = 'O artigo traz este critério só em desenho (Figura 1). A descrição escrita e a figura abaixo são esquemas próprios, a conferir com a Figura 1.';
export default {
    id: 'new-ballard',
    nome: 'Idade gestacional pelo New Ballard Score',
    tipo: 'formula',
    especialidades: ['pediatria'],
    finalidade: 'Estimar a idade gestacional do recém-nascido pela soma de 6 critérios neuromusculares e 6 físicos (New Ballard Score, de 20 a 44 semanas, inclui prematuros extremos).',
    populacao: 'Recém-nascidos, incluindo prematuros extremos (20 a 44 semanas), quando a DUM e o ultrassom precoce não estão disponíveis ou são duvidosos.',
    naoUsarSe: [
        'Quando há ultrassom precoce confiável, ele tem prioridade sobre o exame do recém-nascido.',
        'No estudo, abaixo de 26 semanas a melhor concordância (97% dentro de 2 semanas) foi com o exame feito antes de 42 horas de vida; a partir de 26 semanas a concordância ficou em cerca de 92% até 96 horas. Depois de 96 horas o método não foi avaliado.',
        'Postura, sinal do cachecol e calcanhar à orelha aparecem no artigo só em desenho: as descrições escritas aqui são aproximadas e precisam ser conferidas com a Figura 1.',
        'Os desenhos são esquemas simples para ajudar a reconhecer o achado. Não substituem a Figura 1 do artigo nem o exame do bebê.',
    ],
    campos: [
        { id: 'horas', rotulo: 'Idade do bebê no exame', tipo: 'numero', unidade: 'horas', min: 0, max: 720, passo: 1, opcional: true, dica: 'Opcional: só para avisar sobre a janela de validade do método.' },
        { id: 'postura', rotulo: 'Postura', tipo: 'escolha', dica: DICA_DESENHO, opcoes: opc([['0', 'Braços e pernas estendidos', 0], ['1', 'Começo de flexão de quadril e joelhos, braços estendidos', 1], ['2', 'Pernas mais flexionadas, braços estendidos', 2], ['3', 'Braços levemente flexionados, pernas flexionadas e afastadas', 3], ['4', 'Braços e pernas totalmente flexionados', 4]], FIG.ballard.postura) },
        { id: 'janela', rotulo: 'Janela do punho (ângulo entre a mão e o antebraço)', tipo: 'escolha', opcoes: opc([['-1', 'Mais de 90°', -1], ['0', '90°', 0], ['1', '60°', 1], ['2', '45°', 2], ['3', '30°', 3], ['4', '0°', 4]], FIG.ballard.janela) },
        { id: 'recuo', rotulo: 'Retração do braço (ângulo do cotovelo depois de soltar)', tipo: 'escolha', opcoes: opc([['0', '180°', 0], ['1', '140° a 180°', 1], ['2', '110° a 140°', 2], ['3', '90° a 110°', 3], ['4', 'Menos de 90°', 4]], FIG.ballard.recuo) },
        { id: 'poplitea', rotulo: 'Ângulo poplíteo', tipo: 'escolha', opcoes: opc([['-1', '180°', -1], ['0', '160°', 0], ['1', '140°', 1], ['2', '120°', 2], ['3', '100°', 3], ['4', '90°', 4], ['5', 'Menos de 90°', 5]], FIG.ballard.poplitea) },
        { id: 'cachecol', rotulo: 'Sinal do cachecol', tipo: 'escolha', dica: DICA_DESENHO, opcoes: opc([['-1', 'Cotovelo passa bem além da linha axilar oposta', -1], ['0', 'Cotovelo na linha axilar oposta', 0], ['1', 'Cotovelo entre a linha axilar oposta e a linha média', 1], ['2', 'Cotovelo perto da linha média, ainda além dela', 2], ['3', 'Cotovelo na linha média', 3], ['4', 'Cotovelo não chega à linha média', 4]], FIG.ballard.cachecol) },
        { id: 'calcanhar', rotulo: 'Calcanhar à orelha', tipo: 'escolha', dica: DICA_DESENHO, opcoes: opc([['-1', 'Calcanhar toca a orelha, sem resistência', -1], ['0', 'Calcanhar chega perto da orelha, sem resistência', 0], ['1', 'Chega perto da cabeça, pouca resistência', 1], ['2', 'Chega ao nível do ombro, com resistência', 2], ['3', 'Chega ao tórax, resistência marcada', 3], ['4', 'Calcanhar fica longe, joelho flexiona', 4]], FIG.ballard.calcanhar) },
        { id: 'pele', rotulo: 'Pele', tipo: 'escolha', opcoes: opc([['-1', 'Pegajosa, friável, transparente', -1], ['0', 'Gelatinosa, vermelha, translúcida', 0], ['1', 'Lisa, rosada, veias visíveis', 1], ['2', 'Descamação superficial e/ou erupção, poucas veias', 2], ['3', 'Rachaduras, áreas pálidas, raras veias', 3], ['4', 'Apergaminhada, rachaduras profundas, sem vasos', 4], ['5', 'Coriácea, rachada, enrugada', 5]]) },
        { id: 'lanugo', rotulo: 'Lanugo', tipo: 'escolha', opcoes: opc([['-1', 'Ausente', -1], ['0', 'Esparso', 0], ['1', 'Abundante', 1], ['2', 'Rareando', 2], ['3', 'Áreas sem lanugo', 3], ['4', 'Maior parte sem lanugo', 4]]) },
        { id: 'plantar', rotulo: 'Superfície plantar', tipo: 'escolha', opcoes: opc([['-2', 'Calcanhar-dedo menor que 40 mm', -2], ['-1', 'Calcanhar-dedo de 40 a 50 mm', -1], ['0', 'Mais de 50 mm, sem pregas', 0], ['1', 'Marcas vermelhas fracas', 1], ['2', 'Prega transversal só na parte da frente', 2], ['3', 'Pregas nos 2/3 da frente', 3], ['4', 'Pregas em toda a planta', 4]]) },
        { id: 'mama', rotulo: 'Mama', tipo: 'escolha', opcoes: opc([['-1', 'Imperceptível', -1], ['0', 'Pouco perceptível', 0], ['1', 'Aréola plana, sem botão', 1], ['2', 'Aréola pontilhada, botão de 1 a 2 mm', 2], ['3', 'Aréola elevada, botão de 3 a 4 mm', 3], ['4', 'Aréola completa, botão de 5 a 10 mm', 4]]) },
        { id: 'olho', rotulo: 'Olho e orelha', tipo: 'escolha', opcoes: opc([['-2', 'Pálpebras fundidas com firmeza', -2], ['-1', 'Pálpebras fundidas com folga', -1], ['0', 'Pálpebras abertas, pavilhão plano, continua dobrado', 0], ['1', 'Pavilhão levemente curvo, mole, retorno lento', 1], ['2', 'Pavilhão bem curvo, mole, retorno rápido', 2], ['3', 'Pavilhão formado e firme, retorno instantâneo', 3], ['4', 'Cartilagem espessa, orelha rígida', 4]]) },
        { id: 'genitais', rotulo: 'Genitais', tipo: 'escolha', opcoes: opc([['m-1', 'Masculino: escroto plano e liso', -1], ['m0', 'Masculino: escroto vazio, rugas fracas', 0], ['m1', 'Masculino: testículos no canal superior, raras rugas', 1], ['m2', 'Masculino: testículos descendo, poucas rugas', 2], ['m3', 'Masculino: testículos baixos, boas rugas', 3], ['m4', 'Masculino: testículos pendulares, rugas profundas', 4], ['f-1', 'Feminino: clitóris proeminente, lábios planos', -1], ['f0', 'Feminino: clitóris proeminente, lábios menores pequenos', 0], ['f1', 'Feminino: clitóris proeminente, lábios menores aumentando', 1], ['f2', 'Feminino: lábios maiores e menores igualmente proeminentes', 2], ['f3', 'Feminino: lábios maiores grandes, menores pequenos', 3], ['f4', 'Feminino: lábios maiores cobrem o clitóris e os lábios menores', 4]]) },
    ],
    avisosPopulacao: [
        { quando: (v) => { const s = soma(v); return s < -10 || s > 50; }, texto: 'A soma está fora da tabela de maturidade do artigo (de -10 a 50 pontos, 20 a 44 semanas): o valor é uma extrapolação, confira os critérios.' },
        { quando: (v) => v.horas !== undefined && Number(v.horas) > 96, texto: 'Exame com mais de 96 horas de vida: o método não foi avaliado depois desse prazo.' },
        { quando: (v) => v.horas !== undefined && Number(v.horas) > 42 && semanas(soma(v)) < 26, texto: 'Abaixo de 26 semanas, a concordância com a idade gestacional confirmada foi melhor com o exame feito antes de 42 horas de vida.' },
    ],
    calcular: (v) => semanas(soma(v)),
    extras: (v) => [
        { rotulo: 'Soma dos pontos', texto: String(soma(v)) },
        { rotulo: 'Idade gestacional (semanas, valor exato)', texto: semanas(soma(v)).toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) },
        { rotulo: 'Margem esperada', texto: 'diferença média para a IG confirmada de cerca de 0,5 semana (desvio de 1,5 semana); concordância dentro de 2 semanas na maioria dos casos' },
    ],
    casasDecimais: 0,
    unidadeResultado: 'semanas',
    faixas: [
        { de: -100, rotulo: 'Pré-termo extremo (menos de 28 semanas)', interpretacao: 'Idade gestacional estimada abaixo de 28 semanas.' },
        { de: 28, rotulo: 'Muito pré-termo (28 a 31 semanas e 6 dias)', interpretacao: 'Idade gestacional estimada de 28 a 31 semanas.' },
        { de: 32, rotulo: 'Pré-termo moderado a tardio (32 a 36 semanas e 6 dias)', interpretacao: 'Idade gestacional estimada de 32 a 36 semanas.' },
        { de: 37, rotulo: 'Termo (37 a 41 semanas e 6 dias)', interpretacao: 'Idade gestacional estimada de 37 a 41 semanas.' },
        { de: 42, rotulo: 'Pós-termo (42 semanas ou mais)', interpretacao: 'Idade gestacional estimada de 42 semanas ou mais.' },
    ],
    notas: [
        'Soma dos 12 critérios (6 neuromusculares e 6 físicos) e conversão pela tabela de maturidade do artigo: -10 pontos = 20 semanas, 0 = 24, 10 = 28, 20 = 32, 30 = 36, 40 = 40, 50 = 44 (2 semanas a cada 5 pontos). Entre os pontos da tabela, a conta interpola linearmente (0,4 semana por ponto).',
        'Novidades do New Ballard em relação ao Ballard original: pontuação -1 em quatro critérios neuromusculares, e nos critérios físicos acréscimo do comprimento do pé (calcanhar-dedo) e da fusão das pálpebras, para incluir prematuros de 20 a 26 semanas.',
        'No estudo (578 recém-nascidos, 20 a 44 semanas), a correlação com a idade gestacional confirmada foi de 0,97 e a concordância entre examinadores, de 0,95.',
        'As faixas de classificação (pré-termo extremo, muito pré-termo, moderado a tardio, termo, pós-termo) são as definições da OMS, a conferir; não vêm do artigo.',
    ],
    cid10Sugeridos: [],
    fontes: [
        { citacao: 'Ballard JL, Khoury JC, Wedig K, Wang L, Eilers-Walsman BL, Lipp R. New Ballard Score, expanded to include extremely premature infants. J Pediatr 1991;119(3):417-423.', link: 'https://pubmed.ncbi.nlm.nih.gov/?term=Ballard+New+Ballard+Score+expanded+to+include+extremely+premature+infants+1991' },
    ],
    // Histórico de atualizações (mostrado na janela de revisão do Super Admin)
    mudancas: [{ versao: '1', data: '2026-11-30', texto: 'Criada a partir do artigo original de 1991 enviado pelo João (Figura 1).' }],
    // Porções com pendência específica de revisão (aparecem em Super Admin › Revisão das calculadoras)
    revisao: [
        { id: 'desenhos', rotulo: 'Descrições e figuras de postura, cachecol e calcanhar à orelha', descricao: 'O artigo mostra esses critérios só em desenho; as descrições escritas e as figuras são esquemas próprios. Conferir com a Figura 1.' },
        { id: 'tabela_maturidade', rotulo: 'Conversão pontos → semanas e faixas', descricao: 'Interpolação linear entre os pontos da tabela do artigo; faixas pela definição da OMS (não vêm do artigo).' },
        { id: 'traducao', rotulo: 'Tradução dos critérios físicos e dos ângulos', descricao: 'Conferir a tradução de cada coluna da Figura 1 (pele, lanugo, plantar, mama, olho/orelha, genitais).' },
    ],
    versao: '1', atualizadoEm: '2026-11-30',
    aviso: 'Apoio à decisão clínica. Não substitui o julgamento do médico. Conteúdo a conferir.',
    licenca: 'Método publicado; textos e desenhos próprios, não reproduz a figura do artigo.',
    status: 'a_conferir',
    casosTeste: [
        // todos os critérios no nível 2: neuromusculares 12 + físicos 12 = 24 pontos → 24 + 0,4 × 24 = 33,6 → 34 semanas
        { valores: { postura: '2', janela: '2', recuo: '2', poplitea: '2', cachecol: '2', calcanhar: '2', pele: '2', lanugo: '2', plantar: '2', mama: '2', olho: '2', genitais: 'm2' }, valor: 34, faixa: 'Pré-termo moderado a tardio (32 a 36 semanas e 6 dias)', avisos: 0 },
        // todos no nível 4: 24 + 24 = 48 pontos → 43,2 → 43 semanas (pós-termo)
        { valores: { postura: '4', janela: '4', recuo: '4', poplitea: '4', cachecol: '4', calcanhar: '4', pele: '4', lanugo: '4', plantar: '4', mama: '4', olho: '4', genitais: 'f4' }, valor: 43, faixa: 'Pós-termo (42 semanas ou mais)', avisos: 0 },
        // o mais imaturo possível: -4 + -8 = -12 pontos → 19,2 → 19 semanas, fora da tabela (aviso)
        { valores: { postura: '0', janela: '-1', recuo: '0', poplitea: '-1', cachecol: '-1', calcanhar: '-1', pele: '-1', lanugo: '-1', plantar: '-2', mama: '-1', olho: '-2', genitais: 'm-1' }, valor: 19, faixa: 'Pré-termo extremo (menos de 28 semanas)', avisos: 1 },
        // exame depois de 96 horas, bebê a termo: aviso de prazo
        { valores: { horas: '120', postura: '3', janela: '3', recuo: '3', poplitea: '3', cachecol: '3', calcanhar: '3', pele: '3', lanugo: '3', plantar: '3', mama: '3', olho: '3', genitais: 'f3' }, valor: 38, avisos: 1 },
    ],
};
