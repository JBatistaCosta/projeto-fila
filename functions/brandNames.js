'use strict';
/**
 * Regras da MARCA (regexmed.trade_name) aplicadas no Sync de perfis (ver presentableTradeName em medicationProfiles.js).
 * As tabelas abaixo são a lista editável: para incluir uma sigla ou uma grafia, basta acrescentar uma linha aqui
 * (e na tabela de docs/catalogo-sais-ativo-principal.md) e rodar `node --test` em functions/.
 * Fonte das siglas: relatório contra o índice do BulasMed (17/10/2026). Não copiamos acento nem "De/Dos" do BulasMed.
 */

/** Siglas que valem em qualquer posição da marca (a marca pode ser a própria sigla: "AAS", "FURP-..."). */
const SIGLAS_EM_QUALQUER_POSICAO = ['AAS', 'FURP'];

/** Siglas de apresentação/linha. Só viram maiúsculas depois da primeira palavra ("Alenthus Xr" → "Alenthus XR"). */
const SIGLAS_APOS_A_PRIMEIRA_PALAVRA = [
    'XR', 'XL', 'SR', 'MR', 'ER', 'LP', 'ODT', 'OD', 'HCT', 'BD', 'DC', 'CD', 'CR', 'CPHD', 'IV', 'IM',
];

/** Grafias próprias de marca (palavra inteira, sem diferenciar maiúscula): chave em minúsculas → grafia aprovada. */
const PALAVRAS_DE_MARCA = {
    novorapid: 'NovoRapid', benefix: 'BeneFix', fluquadri: 'FluQuadri', cataflampro: 'CataflamPRO',
    ativb: 'AtivB', hederaflux: 'HederaFlux', sonozzz: 'SonoZzz', foq: 'FoQ',
};

/**
 * Marcas inteiras conferidas por João contra o BulasMed (17/10/2026): nome em minúsculas → grafia aprovada.
 * Vale só para o nome exato; serve para siglas pouco comuns que não cabem nas listas acima.
 */
const GRAFIAS_CONFIRMADAS = {
    'diosmin sdu': 'Diosmin SDU', 'notuss tss': 'Notuss TSS', 'rifamicina sv sódica': 'Rifamicina SV Sódica',
    'funed - talidomida': 'FUNED - Talidomida', 'tericin at': 'Tericin AT', 'pielus mx': 'Pielus MX',
    'coristina d pro': 'Coristina D PRO', 'dorilax dt': 'Dorilax DT', 'dioplex dh': 'Dioplex DH',
    'apetiviton bc': 'Apetiviton BC', 'flexive cdm': 'Flexive CDM', 'dramin b6 dl': 'Dramin B6 DL',
    'glyquin xm': 'Glyquin XM', 'apetivan bc': 'Apetivan BC', 'dexa-citoneurin nff': 'Dexa-Citoneurin NFF',
    'ambisome': 'AmBisome', 'somaflex ap': 'Somaflex AP', 'bebex ade': 'Bebex ADE', 'colpist mt': 'Colpist MT',
    'rinosoro sic': 'Rinosoro SIC', 'cremefenergan': 'CremeFenergan', 'depura': 'DePURA',
};

const SIGLAS_QUALQUER = new Set(SIGLAS_EM_QUALQUER_POSICAO);
const SIGLAS_APOS = new Set(SIGLAS_APOS_A_PRIMEIRA_PALAVRA);

/** Tira ®, ™ e o texto de portaria entre parênteses: "Latuda®" → "Latuda"; "Lorazepam (port.344/98, Lista B1)" → "Lorazepam". */
function stripBrandNoise(text) {
    return text
        .replace(/[®™]/g, '')
        .replace(/\(\s*(?:port|portaria)[^)]*\)/gi, '')
        .replace(/\s{2,}/g, ' ')
        .trim();
}

/** Sigla em maiúsculas e grafias de marca (tabelas acima). */
function applyBrandWords(text) {
    const confirmada = GRAFIAS_CONFIRMADAS[text.toLowerCase()];
    if (confirmada) return confirmada;
    let first = true;
    return text.replace(/\p{L}+/gu, (w) => {
        const isFirst = first;
        first = false;
        const low = w.toLowerCase();
        const special = PALAVRAS_DE_MARCA[low];
        if (special) return special;
        const up = w.toUpperCase();
        if (SIGLAS_QUALQUER.has(up)) return up;
        if (!isFirst && SIGLAS_APOS.has(up)) return up;
        return w;
    });
}

module.exports = {
    SIGLAS_EM_QUALQUER_POSICAO, SIGLAS_APOS_A_PRIMEIRA_PALAVRA, PALAVRAS_DE_MARCA, GRAFIAS_CONFIRMADAS,
    stripBrandNoise, applyBrandWords,
};
