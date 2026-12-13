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

// Titulação (diluição) e padrão para exames de imunofluorescência/aglutinação. Só vocabulário, "a conferir".
const TIT_FAN = ['1/40', '1/80', '1/160', '1/320', '1/640', '1/1280', '1/2560', '1/5120'];
const TIT_BAIXA = ['1/1', '1/2', '1/4', '1/8', '1/16', '1/32', '1/64', '1/128', '1/256'];
export const TITULACAO_POR_EXAME = {
    fan: {
        titulos: TIT_FAN,
        complementos: ['padrão misto', 'cromossomos metafásicos corados', 'células em mitose coradas', 'reação também no citoplasma', 'sem outros padrões associados', 'título final a confirmar'],
        padroes: ['nuclear homogêneo', 'nuclear pontilhado fino', 'nuclear pontilhado grosso', 'nuclear pontilhado centromérico', 'nuclear pontilhado pleomórfico (PCNA)', 'nuclear nucleolar', 'membrana nuclear', 'citoplasmático pontilhado fino', 'citoplasmático reticular (mitocondrial)', 'citoplasmático fibrilar', 'aparelho mitótico (fuso)'],
    },
    anca: { titulos: ['1/20', '1/40', '1/80', '1/160', '1/320'], padroes: [] },
    vdrl: { titulos: TIT_BAIXA, padroes: [] },
    'coombs-ind': { titulos: TIT_BAIXA, padroes: [] },
};
export const titulacaoDoExame = (exameId) => TITULACAO_POR_EXAME[exameId] || null;

const BASE_RE = /^(não reagente|reagente|indeterminado|positivo|negativo)/i;
/** Lê "Reagente 1/160, padrão nuclear homogêneo" em partes. */
export function partesResposta(texto) {
    const t = String(texto || '').trim();
    const base = (t.match(BASE_RE) || [''])[0];
    const titulo = (t.match(/(\d+\/\d+)/) || ['', ''])[1];
    const padrao = (t.match(/padr[aã]o\s+(.+)$/i) || ['', ''])[1].trim();
    return { base, titulo, padrao };
}
/** Compõe a resposta; clicar de novo no mesmo título/padrão tira. Título ou padrão sem base assume "Reagente". */
export function comporResposta(atual, { titulo, padrao } = {}) {
    const p = partesResposta(atual);
    if (titulo !== undefined) p.titulo = p.titulo === titulo ? '' : titulo;
    if (padrao !== undefined) p.padrao = p.padrao === padrao ? '' : padrao;
    if (!p.base && (p.titulo || p.padrao)) p.base = 'Reagente';
    return [[p.base, p.titulo].filter(Boolean).join(' '), p.padrao ? `padrão ${p.padrao}` : ''].filter(Boolean).join(', ');
}
