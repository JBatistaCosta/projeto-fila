// Respostas possíveis (vocabulário) por exame qualitativo/texto da aba Resultados. Só palavras para escolher com um clique;
// o médico pode digitar outra resposta. Não são valores de referência nem conduta. Tudo "a conferir" pelo João.
import { acharExame } from './examesResultado.js';

const REAGENTE = ['Reagente', 'Não reagente', 'Indeterminado'];
const POS_NEG = ['Negativo', 'Positivo', 'Indeterminado'];
const CRUZES = ['Ausente', 'Traços', '+', '++', '+++', '++++'];
const QUANT = ['Ausentes', 'Raras', 'Poucas', 'Moderadas', 'Numerosas'];
const PADRAO = ['Reagente', 'Não reagente', 'Positivo', 'Negativo', 'Indeterminado'];

export const RESPOSTAS_POR_EXAME = {
    hiv: REAGENTE, vdrl: REAGENTE, hbsag: REAGENTE, 'anti-hcv': REAGENTE, ns1: REAGENTE,
    'toxo-igg': REAGENTE, 'toxo-igm': REAGENTE, 'rubeola-igg': REAGENTE, 'rubeola-igm': REAGENTE,
    'anti-ro': REAGENTE, 'anti-la': REAGENTE,
    'coombs-ind': POS_NEG,
    tipagem: ['A positivo', 'A negativo', 'B positivo', 'B negativo', 'AB positivo', 'AB negativo', 'O positivo', 'O negativo'],
    fan: ['Não reagente', 'Reagente', 'Indeterminado'],
    anca: ['Não reagente', 'Reagente', 'Reagente (padrão citoplasmático, C-ANCA)', 'Reagente (padrão perinuclear, P-ANCA)'],
    'urina-aspecto': ['Límpido', 'Ligeiramente turvo', 'Turvo'],
    'urina-cor': ['Amarelo-claro', 'Amarelo', 'Amarelo-escuro', 'Âmbar', 'Avermelhada'],
    'urina-proteina': CRUZES, 'urina-glicose': CRUZES, 'urina-cetonas': CRUZES, 'urina-bilirrubina': CRUZES,
    'urina-urobilinogenio': ['Normal', ...CRUZES.slice(1)], 'urina-sangue': CRUZES,
    'urina-nitrito': ['Negativo', 'Positivo'],
    'urina-celulas': QUANT, 'urina-cilindros': ['Ausentes', 'Raros', 'Presentes'], 'urina-cristais': ['Ausentes', 'Raros', 'Presentes'],
    'urina-bacterias': QUANT, 'urina-muco': ['Ausente', 'Raro', 'Moderado', 'Abundante'],
    eas: ['Sem alterações', 'Alterado'],
    urocultura: ['Negativa', 'Positiva', 'Contaminada'],
};

/** Lista de respostas para um item (por id do exame); exame sem lista própria (ou livre) usa a lista padrão. */
export function respostasDoExame(exameId) {
    const e = acharExame(exameId);
    return RESPOSTAS_POR_EXAME[exameId] || (e ? PADRAO : PADRAO);
}
