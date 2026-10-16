// src/utils/medicalName.js
// Capitalização de nomes de medicamentos em português (funções puras, sem Firebase/DOM).
//
// "CLORIDRATO DE TRAZODONA XR" / "Cloridrato De Trazodona Xr"  →  "Cloridrato de Trazodona XR"
//  - preposições e artigos em minúsculas (de, do, da, com, para...), exceto na 1ª palavra;
//  - siglas em MAIÚSCULAS: liberação modificada (XR, MR, SR, ER, XL, CR, LA, LP, AP, CD), HCT, ODT, HFA, UI, vias (IV, IM, SC...);
//  - unidades em minúsculas (mg, mcg, g), mL;
//  - modificadores de forma em minúsculas (revestido, sublingual...).
// É idempotente: aceita texto em CAIXA ALTA, Title Case ou misto.
//
// ⚠️ MANTER EM SYNC com formatMedicalName de functions/cmedTransform.js (ETL do catálogo). O teste
//    medicalName.test.mjs compara as duas implementações.

import { BRAND_SPELLING } from '../data/brandSpelling.js';

/** Chave da lista de grafias: minúsculas, sem acento, espaços simples. */
const chaveMarca = (t) => t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim();

// Unidades de medida → minúsculas (mg, mcg, g, etc.)
const UNIT_LOWERCASE = new Set(['MG', 'MCG', 'MMOL', 'MOL', 'G', 'KG']);
// Unidades de volume → casing especial (mL, L) + mEq (mili-equivalente molar)
const UNIT_VOLUME_CASE = { ML: 'mL', L: 'L', MEQ: 'mEq' };
// Vias, embalagens, institucionais, romanos, siglas de liberação → MAIÚSCULAS
const MEDICAL_UPPERCASE = new Set([
    'UI', 'U',
    // Vias de administração
    'EV', 'IV', 'IM', 'SC', 'VO', 'SL', 'TD', 'ID', 'IN',
    // Abreviaturas de embalagem
    'CT', 'BL', 'AL', 'FR', 'FA', 'AMP', 'ENV', 'BIS',
    // Siglas institucionais / regulatórias
    'EAN', 'MS', 'SUS', 'ANVISA', 'CMED', 'PIS', 'COFINS', 'PMVG', 'PF',
    // Algarismos romanos (Vitamina B12, etc.)
    'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X',
    // Siglas endócrinas / imunológicas
    'NPH', 'LH', 'FSH', 'TSH', 'ACTH', 'GH', 'EPO', 'TPO', 'IGF',
    // Vacinas / imunobiológicos
    'BCG', 'MMR', 'HPV', 'DTP',
    // Marcadores infecciosos / biologia molecular
    'DNA', 'RNA', 'PCR', 'HIV', 'HCV', 'HBV', 'CMV',
    // Liberação modificada / forma (XR = extended release, MR = modified release, SR = sustained release...)
    'XR', 'XL', 'SR', 'MR', 'ER', 'CR', 'LA', 'LP', 'AP', 'CD', 'ODT', 'HFA',
    // Associações / siglas de uso comum em nomes
    'HCT', 'AAS', 'DC', 'FURP', 'CPHD', 'BD',
]);

// Preposições / artigos / conectivos PT-BR — minúsculas exceto quando primeira palavra
const PT_BR_LOWERCASE = new Set([
    'DE', 'DO', 'DA', 'DOS', 'DAS',
    'E', 'OU', 'COM', 'SEM', 'EM', 'NO', 'NA', 'NOS', 'NAS',
    'PARA', 'POR', 'AO', 'AOS', 'A', 'O', 'AS', 'OS',
]);
// "A" e "O" também são letras de nomes ("Vitamina A", "Hepatite A", "Fator VIII"): só viram artigo no MEIO do nome
const ARTIGOS_SO_NO_MEIO = new Set(['A', 'O']);

// Modificadores de forma farmacêutica — sempre minúsculas
const PHARMA_FORM_LOWERCASE = new Set([
    'REVESTIDO', 'REVESTIDA', 'GELATINOSO', 'GELATINOSA',
    'SUBLINGUAL', 'EFERVESCENTE', 'MASTIGAVEL', 'MASTIGÁVEL',
    'LIOFILIZADO', 'LIOFILIZADA', 'DISPERSIVEL', 'DISPERSÍVEL',
    'RETARD', 'PROLONGADA', 'PROLONGADO',
    'ORAL', 'TOPICO', 'TÓPICO',
    'INJETAVEL', 'INJETÁVEL', 'OFTALMICO', 'OFTÁLMICO',
    'NASAL', 'AURICULAR', 'VAGINAL', 'RETAL',
    'INALATORIO', 'INALATÓRIO', 'TRANSDERMICO', 'TRANSDÉRMICO',
]);

/**
 * Converte ALL CAPS (ou Title Case mal formado) para o padrão PT-BR farmacêutico.
 * @example 'CLORIDRATO DE CICLOBENZAPRINA 5MG' → 'Cloridrato de Ciclobenzaprina 5mg'
 * @example 'Cloridrato De Trazodona Xr'        → 'Cloridrato de Trazodona XR'
 * @example 'INSULINA NPH'                      → 'Insulina NPH'   (dose colada, "100UI/ML", é tratada por standardizeUnit no ETL)
 * @example 'VITAMINA A'                        → 'Vitamina A'
 */
export function formatMedicalName(str) {
    if (!str || typeof str !== 'string') return str ?? '';
    const words = str.trim().toLowerCase().split(/\s+/);
    return words.map((word, idx) => {
        // mantém letras acentuadas: "injetável", "mastigável", "tópico" precisam casar com a lista de formas
        const clean = word.replace(/[^a-z0-9à-ÿ]/gi, '').toUpperCase();
        const isFirst = idx === 0;
        const isLast = idx === words.length - 1;

        // Siglas com casing misto especial
        if (clean === 'HCG')  return 'hCG';
        if (clean === 'GNRH') return 'GnRH';
        if (clean === 'HIB')  return 'HiB';
        if (clean === 'DTPA') return 'DTPa';

        // 1. Siglas médicas — sempre MAIÚSCULAS
        if (MEDICAL_UPPERCASE.has(clean)) return word.toUpperCase();

        // 2. Modificadores de forma farmacêutica — sempre minúsculas
        if (PHARMA_FORM_LOWERCASE.has(clean)) return word.toLowerCase();

        // 3. Unidades de medida
        if (UNIT_LOWERCASE.has(clean)) return word.toLowerCase();
        if (UNIT_VOLUME_CASE[clean]) return UNIT_VOLUME_CASE[clean];

        // 4. Preposições PT-BR — minúsculas, exceto quando primeira palavra ("A"/"O" também não valem no fim)
        if (!isFirst && PT_BR_LOWERCASE.has(clean) && !(isLast && ARTIGOS_SO_NO_MEIO.has(clean))) return word.toLowerCase();

        // 5. "A"/"O" no fim do nome são letras ("Vitamina A")
        if (isLast && !isFirst && ARTIGOS_SO_NO_MEIO.has(clean)) return word.toUpperCase();

        // 6. Padrão: Title Case
        return word.charAt(0).toUpperCase() + word.slice(1);
    }).join(' ');
}

// Siglas que valem também em NOME COMERCIAL. Fora daqui ficam as ambíguas em marcas (LA, AP, CD, CR: "La Roche", "Ap"...).
const MARCA_UPPERCASE = new Set([
    'XR', 'XL', 'SR', 'MR', 'ER', 'LP', 'ODT', 'HFA', 'HCT', 'BD', 'DC', 'AAS', 'FURP', 'CPHD',
    'NPH', 'LH', 'FSH', 'TSH', 'HIV', 'HPV', 'BCG', 'DNA', 'RNA', 'PCR', 'IV', 'IM', 'UI',
    // Siglas de marca confirmadas pelo BulasMed e aprovadas em 16/10/2026 (sufixos de apresentação e linhas: LA, AP, CD, CR seguem de fora por serem ambíguas)
    'SL', 'BC', 'CS', 'MD', 'SC', 'IBP', 'SM', 'IBL', 'XT', 'MMX', 'NF', 'AT', 'UD', 'OD', 'LS', 'RD', 'ES', 'DT', 'HP', 'XM', 'MM', 'DVI', 'EV', 'EZE', 'RTM', 'FPS', 'ED', 'DH', 'EFE', 'HT', 'MT', 'MX', 'SDU', 'TSS', 'PFS', 'SV', 'FUNED', 'CDM', 'DL',
]);

/**
 * Capitalização de NOME COMERCIAL, mais conservadora que `formatMedicalName` (que serve às substâncias):
 *  - texto cru da CMED, TODO em caixa alta ("DONAREN XR"), vira Title Case ("Donaren XR");
 *  - texto que já tem minúsculas é respeitado como está gravado ("iFood", "dexaMETASONA"): só se corrigem as
 *    preposições ("Marca De Teste" → "Marca de Teste") e as siglas conhecidas ("Donaren Xr", "Bd" → "XR", "BD");
 *  - siglas ambíguas em marcas (LA, AP, CD, CR) não são mexidas.
 * A grafia exata de uma marca que a CMED grava em caixa alta (ex.: se fosse "iFood") não é recuperável pelo texto.
 */
export function formatBrandName(str) {
    if (!str || typeof str !== 'string') return str ?? '';
    const trimmed = str.trim();
    const exata = BRAND_SPELLING[chaveMarca(trimmed)];   // grafia aprovada (BulasMed): vale para o nome inteiro
    if (exata) return exata;
    const cru = !/[a-zà-ÿ]/.test(trimmed);                         // nenhuma minúscula: texto cru em CAIXA ALTA
    const words = trimmed.split(/\s+/);
    return words.map((word, idx) => {
        const clean = word.replace(/[^a-z0-9à-ÿ]/gi, '').toUpperCase();
        const isFirst = idx === 0;
        const isLast = idx === words.length - 1;

        if (clean === 'HCG')  return 'hCG';
        if (clean === 'GNRH') return 'GnRH';
        if (MARCA_UPPERCASE.has(clean)) return word.toUpperCase();
        if (UNIT_LOWERCASE.has(clean)) return word.toLowerCase();
        if (UNIT_VOLUME_CASE[clean]) return UNIT_VOLUME_CASE[clean];
        if (!isFirst && PT_BR_LOWERCASE.has(clean) && !(isLast && ARTIGOS_SO_NO_MEIO.has(clean))) return word.toLowerCase();
        if (isLast && !isFirst && ARTIGOS_SO_NO_MEIO.has(clean)) return cru ? word.toUpperCase() : word;
        return cru ? word.charAt(0).toUpperCase() + word.slice(1).toLowerCase() : word;
    }).join(' ');
}
