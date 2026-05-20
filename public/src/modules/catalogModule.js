// public/src/modules/catalogModule.js
// ─────────────────────────────────────────────────────────────────────────────
// Pipeline ETL para o Catálogo Global ANVISA/CMED
// Fases: [0] Extract  →  [0b] Raw Backup (Storage)  →  [1] Transform  →  [2] Load
// ─────────────────────────────────────────────────────────────────────────────

import { db } from '../core/firebaseConfig.js';
import { Toast } from '../ui/toast.js';

const notify = (window.showToast)
    ? window.showToast
    : (msg, type) => {
        if (type === 'error') console.error(msg); else console.log(msg);
        if (Toast?.[type]) Toast[type](msg);
    };

// ═════════════════════════════════════════════════════════════════════════════
// ── UTILITÁRIOS PUROS (exportados para uso em outros módulos) ────────────────
// ═════════════════════════════════════════════════════════════════════════════

// ── Conjuntos de casing para unidades, vias e siglas ────────────────────────
// Unidades de medida → minúsculas (mg, mcg, g, etc.)
const UNIT_LOWERCASE = new Set(['MG', 'MCG', 'MMOL', 'MOL', 'G', 'KG']);
// Unidades de volume → casing especial (mL, L) + mEq (mili-equivalente molar)
const UNIT_VOLUME_CASE = { 'ML': 'mL', 'L': 'L', 'MEQ': 'mEq' };
// UI/U permanece maiúscula (Unidades Internacionais — abreviatura, não unidade métrica)
// Vias, embalagens, institucionais, romanos → MAIÚSCULAS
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
]);

// Preposições / conectivos PT-BR — minúsculas exceto quando primeira palavra
const PT_BR_LOWERCASE = new Set([
    'DE', 'DO', 'DA', 'DOS', 'DAS',
    'E', 'COM', 'SEM', 'EM', 'NO', 'NA', 'NOS', 'NAS',
    'PARA', 'POR', 'A', 'O', 'AS', 'OS',
]);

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
 * Converte ALL CAPS para Title Case respeitando PT-BR farmacêutico.
 * Preposições ficam em minúsculas (de, do, da…), siglas médicas MAIÚSCULAS (NPH, FSH…),
 * modificadores de forma farmacêutica em minúsculas (revestido, sublingual…),
 * unidades de medida em minúsculas (mg, g, mcg), volumes especiais (mL).
 * @example 'CLORIDRATO DE CICLOBENZAPRINA 5MG' → 'Cloridrato de Ciclobenzaprina 5mg'
 * @example 'INSULINA NPH 100UI/ML' → 'Insulina NPH 100UI/mL'
 */
export function formatMedicalName(str) {
    if (!str || typeof str !== 'string') return str ?? '';
    const words = str.trim().toLowerCase().split(/\s+/);
    return words.map((word, idx) => {
        const clean = word.replace(/[^a-z0-9]/gi, '').toUpperCase();
        const isFirst = idx === 0;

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

        // 4. Preposições PT-BR — minúsculas, exceto quando primeira palavra
        if (!isFirst && PT_BR_LOWERCASE.has(clean)) return word.toLowerCase();

        // 5. Padrão: Title Case
        return word.charAt(0).toUpperCase() + word.slice(1);
    }).join(' ');
}


/**
 * Padroniza unidades em strings de concentração.
 * @example '500MG/ML' → '500mg/mL' | '10UI' → '10UI' | '250ML' → '250mL'
 */
function standardizeUnit(str) {
    if (!str || typeof str !== 'string') return str ?? '';
    return str
        .replace(/MCG/gi, 'mcg')
        .replace(/MMOL/gi, 'mmol')
        .replace(/MEQ/gi, 'mEq')
        .replace(/MG/gi, 'mg')
        .replace(/KG/gi, 'kg')
        .replace(/ML/gi, 'mL')
        .replace(/(\d)G(?![a-zA-Z])/g, '$1g')     // "500G" → "500g" mas não "GAL"
        .replace(/\/G(?![a-zA-Z])/g, '/g')         // "/G" → "/g"
        .replace(/UI/gi, 'UI')                     // restaurar UI maiúscula
        .replace(/\/DOSE/gi, '/dose')
        .replace(/\/DISP/gi, '/disp')
        .replace(/\/PULV/gi, '/pulv')
        .replace(/\/PUFF/gi, '/puff')
        .replace(/\/DIA/gi, '/dia')
        .replace(/\/H\b/gi, '/h');
}

// ── Mapa de expansão de embalagens ──────────────────────────────────────────
const PACKAGING_MAP = {
    'CT': 'Cartucho', 'BL': 'Blister', 'AL': 'Alumínio',
    'FA': 'Frasco-Ampola', 'AMP': 'Ampola', 'FR': 'Frasco',
    'VD': 'Vidro', 'ENV': 'Envelope', 'BIS': 'Bisnaga',
    'SER': 'Seringa', 'BOLS': 'Bolsa', 'TUB': 'Tubo',
    'FLAC': 'Flaconete', 'SACHE': 'Sachê', 'PATCH': 'Adesivo',
    'PLAS': 'Plástico', 'INC': 'Incolor', 'OPC': 'Opaco',
};

/**
 * Extrai e expande siglas de embalagem da string de apresentação (uppercase).
 * @param {string} rawStr  String uppercase sem acentos
 * @returns {{ packaging_acronyms: string[], packaging_expanded: string[] }}
 */
function extractPackaging(rawStr) {
    const acronyms = [];
    const expanded = [];
    for (const [acr, full] of Object.entries(PACKAGING_MAP)) {
        if (new RegExp(`\\b${acr}\\b`).test(rawStr)) {
            acronyms.push(acr);
            expanded.push(full);
        }
    }
    return { packaging_acronyms: acronyms, packaging_expanded: expanded };
}

/**
 * Decompõe a coluna SUBSTÂNCIA da CMED em substâncias individuais
 * com dosagem pareada à concentrationList.
 *
 * @param {string} substanceRaw   Ex: "AMOXICILINA;CLAVULANATO DE POTÁSSIO"
 * @param {string[]} concentrationList  Ex: ["500mg", "125mg"]
 * @returns {{ substances_detailed: Array<{name: string, dosage: string|null}>, is_compound: boolean }}
 */
export function parseSubstances(substanceRaw, concentrationList = []) {
    if (!substanceRaw) return { substances_detailed: [], is_compound: false };

    // Separadores CMED: ";" ou "+" ou " / " (quando não é unidade como MG/ML)
    let parts = substanceRaw.split(/\s*;\s*/);
    if (parts.length === 1) parts = substanceRaw.split(/\s*\+\s*/);
    // "/" só se não estiver no meio de uma unidade composta
    if (parts.length === 1 && !/\d+\s*\w+\/\w+/.test(substanceRaw)) {
        parts = substanceRaw.split(/\s*\/\s*/);
    }

    const substances = parts
        .map(p => p.trim())
        .filter(p => p.length > 0)
        .map((name, idx) => ({
            name: formatMedicalName(name),
            dosage: idx < concentrationList.length ? concentrationList[idx] : null,
        }));

    return {
        substances_detailed: substances,
        is_compound: substances.length >= 2,
    };
}

/**
 * Normaliza para busca: minúsculas + sem acentos + sem caracteres especiais.
 * @example 'Ácido Ascórbico' → 'acido ascorbico'
 */
export function normalizeSearch(str) {
    if (!str || typeof str !== 'string') return '';
    return str.trim().toLowerCase()
        .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-z0-9\s]/g, '')
        .replace(/\s+/g, ' ').trim();
}


// ═════════════════════════════════════════════════════════════════════════════
// ── MAPEAMENTO DE FORMAS FARMACÊUTICAS (25+ formas) ──────────────────────────
// ═════════════════════════════════════════════════════════════════════════════

/**
 * Detecta a forma farmacêutica por palavras-chave.
 * Recebe string já em UPPERCASE sem acentos.
 * Ordem importa: formas mais específicas/compostas primeiro.
 */
function detectForm(p) {
    const has = (...tokens) => tokens.some(t => p.includes(t));

    // ── Injetáveis (mais específicos primeiro) ────────────────────────────
    if (has('LIOF', 'PO LIOF') || (has('PO', 'PO INJ') && has('INJ'))) return 'Pó para Injetável';
    if (has('EMULS') && has('INJ')) return 'Emulsão Injetável';
    if (has('SUSP') && has('INJ')) return 'Suspensão Injetável';
    if (has('SOL') && (has('INJ', 'EV', 'IV', 'IM', 'SC', 'INJET'))) return 'Solução Injetável';

    // ── Inaladores / Aerossóis ─────────────────────────────────────────────
    if (has('AER', 'AEROSS', 'SPRAY', 'NEBUL', 'INAL', 'PULV', 'DISP')) return 'Aerossol / Spray';

    // ── Adesivos Transdérmicos ─────────────────────────────────────────────
    if (has('ADESIV', 'PATCH', 'TRANSDERM', 'SISTEM TRANS')) return 'Adesivo Transdérmico';

    // ── Formas Orais Sólidas ───────────────────────────────────────────────
    if (has('COMP', 'DRG', 'DRAGEA', 'COMPRIMIDO')) return 'Comprimido / Drágea';
    if (has('PAST', 'PASTILHA')) return 'Pastilha';
    if (has('CAP') && !has('CAPILAR', 'CAPACIDADE', 'CAPSULA GEL')) return 'Cápsula';
    if (has('CAPSULA GEL', 'GEL MOL', 'CAP MOL')) return 'Cápsula Gelatinosa Mole';
    if (has('GRAN', 'GRANUL')) return 'Granulado / Sachê';
    if (has('SACHE', 'SACHÊ', 'SACHET')) return 'Granulado / Sachê';

    // ── Géis, Pomadas, Cremes ─────────────────────────────────────────────
    if (has('GEL') && !has('CAPSULA GEL')) return 'Gel';
    if (has('POM', 'POMADA')) return 'Pomada / Creme';
    if (has('CREM VAG', 'CR VAG', 'CREME VAG')) return 'Creme Vaginal';
    if (has('CREM', 'CREME')) return 'Pomada / Creme';
    if (has('LOC', 'LOCAO')) return 'Loção';
    if (has('EMULS')) return 'Emulsão';
    if (has('OLEO', 'OLEO MED')) return 'Óleo';

    // ── Oftálmicos / Otológicos ────────────────────────────────────────────
    if (has('COLIRIO', 'COL OFT', 'OFTAL', 'OFT')) return 'Colírio / Oftálmico';
    if (has('OTICO', 'AURIC', 'OTIC')) return 'Solução Otológica';

    // ── Líquidos Orais ─────────────────────────────────────────────────────
    if (has('XPE', 'XAROPE')) return 'Xarope';
    if (has('GOTA', 'GOTAS')) return 'Gotas';
    if (has('SUSP', 'SUSPENSAO', 'SUSPENSÃO')) return 'Suspensão Oral';
    if (has('SOL') && has('ORAL', 'OR ')) return 'Solução Oral';
    if (has('SOL') && has('TOP', 'TOPIC')) return 'Solução Tópica';
    if (has('SOL') && has('NAS', 'NASAL')) return 'Solução Nasal';
    if (has('SOL') && has('OFT', 'OFTAL')) return 'Colírio / Oftálmico';
    if (has('SOL')) return 'Solução';

    // ── Pós ────────────────────────────────────────────────────────────────
    if (has('PO') && has('ORAL', 'SUSP', 'SOL ORAL')) return 'Pó para Suspensão Oral';
    if (has('PO')) return 'Pó para Solução Oral';

    // ── Sachês / Envelopes isolados ────────────────────────────────────────
    if (has('ENV', 'ENVELOPE')) return 'Granulado / Sachê';

    // ── Formas Retais / Vaginais ───────────────────────────────────────────
    if (has('SUP', 'SUPOSIT')) return 'Supositório';
    if (has('OVULO', 'OVUL')) return 'Óvulo Vaginal';

    // ── Shampoo / Implante ─────────────────────────────────────────────────
    if (has('SHAMP', 'XAMPU', 'SHAMPOO')) return 'Shampoo Medicinal';
    if (has('IMPL', 'IMPLANTE')) return 'Implante';

    return '';
}

// ═════════════════════════════════════════════════════════════════════════════
// ── PARSE DE APRESENTAÇÃO (concentração, volume, fator de embalagem) ─────────
// ═════════════════════════════════════════════════════════════════════════════

/**
 * Extrai campos clínicos da string de Apresentação CMED.
 * Suporta concentrações compostas (500MG + 125MG), percentuais, MG/G,
 * MCG/DOSE, MG/5ML, e 25+ formas farmacêuticas.
 *
 * @param {string} presentationStr  Campo APRESENTAÇÃO da tabela CMED.
 * @returns {{ concentration: string|null, concentrationList: string[],
 *             form: string, unit_volume: string|null, package_factor: number }}
 */
export function parsePresentation(presentationStr) {
    if (!presentationStr) {
        return { concentration: null, concentrationList: [], form: '', unit_volume: null, package_factor: 1 };
    }

    // Normaliza: uppercase sem acentos para matching
    const raw = String(presentationStr).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase();

    // ── package_factor ────────────────────────────────────────────────────
    let package_factor = 1;
    const packPatterns = [
        /CAIXA\s+(?:COM\s+)?(\d+)/,
        /BISNAGA\s+(?:COM\s+|DE\s+)?(\d+)/,
        /FRASCO\s+COM\s+(\d+)\s*(?!ML|G\b|KG)/,             // FRASCO COM 10 unid (não volume)
        /(?:X|C\/|COM\s+)(\d+)\s*(?:COMP|CAP|FA|AMP|FR|SER|BOLS|ENV|TUB|UNID|BL|FLAC|DOSE|PATCH|SACHE|BIS)/,
        /(\d+)\s+(?:COMPRIMIDOS|CAPSULAS|FRASCOS|AMPOLAS|BISNAGAS|SACHES|DOSES|PATCHES|UNIDADES)/,
        /^(\d+)\s+(?:COMP|CAP|FA|AMP|FR|SER|BOLS|ENV|TUB|BL)/,
    ];
    for (const pat of packPatterns) {
        const m = raw.match(pat);
        if (m) { package_factor = parseInt(m[1], 10); break; }
    }

    // ── form farmacêutica ─────────────────────────────────────────────────
    const form = detectForm(raw);

    // ── unit_volume ───────────────────────────────────────────────────────
    let unit_volume = null;
    const volMatch = raw.match(/(\d+(?:[,.]\d+)?)\s*(ML|L)\b/);
    if (volMatch) {
        const num = parseFloat(volMatch[1].replace(',', '.'));
        unit_volume = `${num}${volMatch[2]}`;
    }

    // ── concentration (suporta compostos + múltiplas unidades) ───────────
    // Padrão de número: dígito(s) opcionalmente com vírgula/ponto decimal
    const NUM = '\\d+(?:[,.]\\d+)?';
    // Unidades aceitas (do mais específico ao mais geral)
    const concPatterns = [
        // Percentual: 5%, 0.1%
        new RegExp(`(${NUM}\\s*%)`, 'g'),
        // Dose/volume composto: 500MG/5ML, 10MG/ML, 200MCG/DOSE, 10UI/KG
        new RegExp(`(${NUM}\\s*(?:MCG|MG|G|UI|U|MEQ|MMOL)\\/(?:ML|G|DOSE|DISP|PULV|PUFF|KG|DIA|H|L))`, 'g'),
        // Composto dose/dose: 500MG/125MG, 10MG/2,5MG — denominador começa com dígito (não é unidade de volume)
        // Captura o numerador: (?=\/NUM) lookahead positivo garante que não é dose/volume
        new RegExp(`(${NUM}\\s*(?:MCG|MG|G|UI|U|MEQ|MMOL))(?=\\/(?:${NUM}))`, 'g'),
        // Dose simples com unidade: 500MG, 0.5G, 10UI, 1MCG
        // (?![/\w]) evita capturar metade de "MG/ML"
        new RegExp(`(${NUM}\\s*(?:MCG|MG|G|UI|U|MEQ|MMOL))(?![/\\w])`, 'g'),
    ];

    const concentrationList = [];
    const seen = new Set();
    for (const pat of concPatterns) {
        let m;
        while ((m = pat.exec(raw)) !== null) {
            const val = standardizeUnit(m[1].replace(',', '.').replace(/\s/g, ''));
            if (!seen.has(val)) { seen.add(val); concentrationList.push(val); }
        }
    }

    // Monta string legível: '500mg + 125mg'
    const concentration = concentrationList.length > 0 ? concentrationList.join(' + ') : null;

    // Padroniza volume: '250ML' → '250mL'
    if (unit_volume) unit_volume = standardizeUnit(unit_volume);

    // Extrai e expande siglas de embalagem
    const { packaging_acronyms, packaging_expanded } = extractPackaging(raw);

    return { concentration, concentrationList, form, unit_volume, package_factor, packaging_acronyms, packaging_expanded };
}

// ═════════════════════════════════════════════════════════════════════════════
// ── GERADOR DE TERMOS DE BUSCA ────────────────────────────────────────────────
// ═════════════════════════════════════════════════════════════════════════════

/**
 * Gera array de termos normalizados para busca tipo array-contains.
 * Inclui texto completo + palavras individuais ≥ 3 chars.
 * Limitado a 40 itens (constraint Firestore).
 */
function generateSearchTerms(...fields) {
    const terms = new Set();
    fields.forEach(f => {
        if (!f || typeof f !== 'string') return;
        const norm = normalizeSearch(f);
        if (norm.length >= 2) terms.add(norm);
        norm.split(/\s+/).forEach(w => { if (w.length >= 3) terms.add(w); });
    });
    return [...terms].slice(0, 40);
}

// ═════════════════════════════════════════════════════════════════════════════
// ── DETECÇÃO DE TIPO CMED (site/gov) ─────────────────────────────────────────
// Heurística em 3 camadas com pesos para determinar se o arquivo é
// PMC (preços consumidor) ou PMVG (preços governo).
// ═════════════════════════════════════════════════════════════════════════════

/**
 * Detecta automaticamente o tipo de arquivo CMED (site/gov) usando 3 camadas:
 *   Peso 3 — Identificador oficial ANVISA (linha 2 do xlsx) — mais confiável
 *   Peso 2 — Colunas presentes na tabela (PMC % vs PMVG %)
 *   Peso 1 — Nome do arquivo — mais fraco (usuário pode renomear)
 *
 * @param {string} filename       Nome do arquivo original
 * @param {string[]} headers      Cabeçalhos da tabela (linha de SUBSTÂNCIA)
 * @param {string|null} fileIdentifier  Conteúdo da linha 2 do xlsx (identificador ANVISA)
 * @returns {{ detected: 'site'|'gov'|null, score: {site,gov}, conflict: boolean }}
 */
function detectCmedType(filename, headers, fileIdentifier) {
    const nameLower = String(filename || '').toLowerCase();
    const idLower   = String(fileIdentifier || '').toLowerCase();
    const headerSet = new Set((headers || []).map(h => String(h ?? '').toUpperCase().trim()));

    // Camada 1 — identificador oficial ANVISA (linha 2 do xlsx) — peso 3
    const identifierHints = {
        gov:  /\b(governo|pmvg|preç[oa]s?\s+para\s+o\s+governo)\b/.test(idLower),
        site: /\b(consumidor|pmc|preç[oa]s?\s+para\s+o\s+consumidor)\b/.test(idLower),
    };
    // Camada 2 — colunas presentes — peso 2
    const columnHints = {
        gov:  [...headerSet].some(h => /\bPMVG\b/.test(h)),
        site: [...headerSet].some(h => /\bPMC\b/.test(h)),
    };
    // Camada 3 — nome do arquivo — peso 1
    const filenameHints = {
        gov:  /\b(gov|pmvg|governo)\b/.test(nameLower),
        site: /\b(site|pmc|consumidor)\b/.test(nameLower),
    };

    const score = {
        gov:  (identifierHints.gov  ? 3 : 0) + (columnHints.gov  ? 2 : 0) + (filenameHints.gov  ? 1 : 0),
        site: (identifierHints.site ? 3 : 0) + (columnHints.site ? 2 : 0) + (filenameHints.site ? 1 : 0),
    };
    const detected = score.site > score.gov ? 'site'
                   : score.gov  > score.site ? 'gov'
                   : null;  // ambíguo

    // Conflito grave: identificador ANVISA diz uma coisa, colunas dizem outra
    const conflict = (identifierHints.gov && columnHints.site)
                  || (identifierHints.site && columnHints.gov);

    return { detected, score, conflict, identifierHints, columnHints, filenameHints };
}

// ═════════════════════════════════════════════════════════════════════════════
// ── WHITELIST DE COLUNAS CMED ─────────────────────────────────────────────────
// Apenas estas colunas são incluídas no rawJson para evitar transmitir as ~48
// colunas redundantes de variação de preço por alíquota (PF 12%, PMC 17%, etc.)
// que são 100% deriváveis via: Preço X% = Preço Sem Impostos ÷ (1 − X%)
//
// NUNCA inclua colunas PMC/PMVG/PF com percentuais (ex: "PF 12 %", "PMC 17% ALC").
// Capture apenas "Sem Impostos" (base) de cada família de preços.
// ═════════════════════════════════════════════════════════════════════════════

/**
 * Normaliza nome de coluna para comparação com a whitelist.
 * Remove acentos, converte para maiúsculas, colapsa espaços.
 * Mantém caracteres especiais como %, (, ), / para distinguir variantes.
 */
function normColName(s) {
    return String(s ?? '')
        .normalize('NFD').replace(/[̀-ͯ]/g, '')  // strip acentos
        .toUpperCase().replace(/\s+/g, ' ').trim();
}

/**
 * Conjunto de colunas essenciais (normalizadas).
 * Derivadas diretamente dos cabeçalhos oficiais ANVISA/CMED.
 */
const CMED_ESSENTIAL_COLS = new Set([
    // ── Identidade do produto ──────────────────────────────────────────────
    'SUBSTANCIA', 'PRINCIPIO ATIVO', 'NOME', 'NAME',
    'CNPJ',
    'LABORATORIO', 'FABRICANTE', 'MANUFACTURER', 'EMPRESA', 'DETENTOR',
    'CODIGO GGREM', 'GGREM',
    'REGISTRO', 'REGISTRO ANVISA', 'REGISTRO MS', 'REG ANVISA', 'REG. ANVISA',
    'EAN 1', 'EAN1', 'EAN 2', 'EAN2', 'EAN 3', 'EAN3', 'CODIGO BARRAS', 'EAN',
    'PRODUTO', 'NOME COMERCIAL', 'TRADE NAME', 'NOME PRODUTO', 'NOME DO PRODUTO',
    'APRESENTACAO', 'APRESENT', 'CONCENTRACAO', 'FORM',
    // ── Classificação regulatória ──────────────────────────────────────────
    'CLASSE TERAPEUTICA', 'THERAPEUTIC CLASS', 'CLASSE',
    'TIPO DE PRODUTO (STATUS DO PRODUTO)', 'TIPO DO PRODUTO', 'TIPO PRODUTO',
    'TIPO', 'PRODUCT TYPE', 'CATEGORIA', 'CLASSIFICACAO', 'TIPO DE MEDICAMENTO',
    'REGIME DE PRECO', 'REGIME PRECO',
    'TARJA', 'TIPO RECEITUARIO', 'CONTROL TYPE', 'LISTA CONTROLE',
    // ── Preços BASE (apenas Sem Impostos — as variantes % são deriváveis) ──
    'PF SEM IMPOSTOS', 'PF SEM IMPOSTO', 'PF 0%', 'PF 0 %',  // fábrica
    'PMC SEM IMPOSTOS', 'PMC SEM IMPOSTO', 'PMC 0%', 'PMC 0 %', // consumidor (site)
    'PMVG SEM IMPOSTOS', 'PMVG SEM IMPOSTO', 'PMVG 0%', 'PMVG 0 %', // governo (gov)
    // ── Flags regulatórias (não deriváveis por cálculo) ───────────────────
    'RESTRICAO HOSPITALAR', 'USO HOSPITALAR', 'RESTR HOSPITALAR', 'HOSPITAL ONLY',
    'CAP',
    'CONFAZ 87', 'CONFAZ87',
    'ICMS 0%', 'ICMS 0 %', 'ICMS 0',
    'ANALISE RECURSAL',
    'LISTA DE CONCESSAO DE CREDITO TRIBUTARIO (PIS/COFINS)',
    'LISTA DE CONCESSAO DE CREDITO TRIBUTARIO (PIS COFINS)',
    'LISTA PIS COFINS',
    'COMERCIALIZACAO 2024', 'COMERCIALIZACAO',
]);

/**
 * Retorna true se o nome de coluna está na whitelist de essenciais.
 * Usa correspondência exata no nome normalizado.
 */
function isCmedEssentialColumn(colName) {
    return CMED_ESSENTIAL_COLS.has(normColName(colName));
}

// ═════════════════════════════════════════════════════════════════════════════
// ── STAGE 0: EXTRACT ─────────────────────────────────────────────────────────
// Converte o arquivo bruto (.xlsx / .csv) em array de objetos JSON,
// preservando apenas as colunas essenciais (whitelist) da CMED.
// Retorna { rows, metadata, headers } com metadados das linhas pré-header.
// ═════════════════════════════════════════════════════════════════════════════

async function extractFile(file, btnElement) {
    const isExcel = /\.(xlsx|xls)$/i.test(file.name);
    notify(isExcel ? 'Lendo Excel… (pode levar alguns segundos)' : 'Lendo CSV…', 'info');
    if (btnElement) btnElement.innerHTML =
        `<i data-lucide="loader-2" class="w-4 h-4 animate-spin text-white"></i> Lendo arquivo…`;

    if (isExcel) {
        if (!window.XLSX) throw new Error('Biblioteca SheetJS (XLSX) não carregada.');
        return new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = (e) => {
                try {
                    const wb = XLSX.read(new Uint8Array(e.target.result), { type: 'array' });
                    const ws = wb.Sheets[wb.SheetNames[0]];
                    const rawData = XLSX.utils.sheet_to_json(ws, { header: 1 });

                    if (!rawData?.length) return reject(new Error('Planilha vazia.'));

                    // Identifica o cabeçalho real (pode existir bloco de metadados antes)
                    const norm = s => String(s ?? '').normalize('NFD')
                        .replace(/[\u0300-\u036f]/g, '').toUpperCase().trim();
                    const HEADER_TOKENS = ['SUBSTANCIA', 'PRINCIPIO ATIVO'];
                    let headerIndex = -1;
                    for (let i = 0; i < Math.min(120, rawData.length); i++) {
                        const row = rawData[i];
                        if (Array.isArray(row) && row.some(c => HEADER_TOKENS.includes(norm(c)))) {
                            headerIndex = i;
                            break;
                        }
                    }
                    if (headerIndex === -1) return reject(new Error(
                        "Coluna 'SUBSTÂNCIA' não encontrada nas primeiras 120 linhas. " +
                        "Verifique se a aba correta está ativa."
                    ));

                    const headers = rawData[headerIndex].map(h => String(h ?? '').trim());

                    // ── Captura metadados regulatórios ANVISA (linhas pré-header) ──
                    const metadata = {
                        file_identifier:          null,   // linha 2 — tipo do arquivo (ANVISA)
                        publication_date:          null,   // linha 3 — data DD/MM/YYYY
                        publication_time:          null,   // linha 3 — hora HH:MM
                        publication_datetime_iso:  null,   // ISO 8601 — chave canônica de versão
                        raw_header_block:          [],     // todas as linhas pré-header (auditoria)
                    };
                    for (let i = 0; i < Math.min(10, headerIndex); i++) {
                        const row = rawData[i];
                        if (!row?.length) continue;
                        const joined = row.filter(c => c !== undefined && c !== null && c !== '').join(' ').trim();
                        if (!joined) continue;
                        metadata.raw_header_block.push(joined);

                        // Linha 2 — identificador oficial (primeira linha com palavras-chave ANVISA)
                        if (!metadata.file_identifier && /lista|preç|cmed|anvisa|consumidor|governo|pmc|pmvg/i.test(joined)) {
                            metadata.file_identifier = joined;
                            continue;
                        }
                        // Linha 3 — data e hora de publicação
                        if (!metadata.publication_date) {
                            const dateMatch = joined.match(/(\d{2})\/(\d{2})\/(\d{4})/);
                            const timeMatch = joined.match(/(\d{1,2}):(\d{2})(?::(\d{2}))?/);
                            if (dateMatch) {
                                const [, d, m, y] = dateMatch;
                                metadata.publication_date = `${d}/${m}/${y}`;
                                const hh = timeMatch ? String(timeMatch[1]).padStart(2, '0') : '00';
                                const mm = timeMatch ? timeMatch[2] : '00';
                                if (timeMatch) metadata.publication_time = `${hh}:${mm}`;
                                // ISO 8601 com offset BRT (UTC-3)
                                metadata.publication_datetime_iso = `${y}-${m}-${d}T${hh}:${mm}:00-03:00`;
                            }
                        }
                    }

                    const mapped = [];
                    for (let i = headerIndex + 1; i < rawData.length; i++) {
                        const row = rawData[i];
                        if (!row?.length || row.every(c => c === undefined || c === null || c === '')) continue;
                        const obj = {};
                        headers.forEach((col, idx) => { if (col && isCmedEssentialColumn(col)) obj[col] = row[idx]; });
                        mapped.push(obj);
                    }
                    resolve({ rows: mapped, metadata, headers });
                } catch (err) { reject(err); }
            };
            reader.onerror = reject;
            reader.readAsArrayBuffer(file);
        });
    }

    // CSV — sem bloco de metadados pré-header (Papa parseia direto com header)
    if (!window.Papa) throw new Error('Biblioteca PapaParse não carregada.');
    return new Promise((resolve, reject) => {
        Papa.parse(file, {
            header: true,
            skipEmptyLines: true,
            delimitersToGuess: [';', ',', '\t'],
            complete: r => resolve({
                rows: r.data,
                headers: r.meta?.fields || [],
                metadata: {
                    file_identifier: null, publication_date: null,
                    publication_time: null, publication_datetime_iso: null,
                    raw_header_block: [],
                },
            }),
            error: reject,
        });
    });
}

// ═════════════════════════════════════════════════════════════════════════════
// ── STAGE 0b: RAW BACKUP → FIREBASE STORAGE ──────────────────────────────────
// Persiste o JSON bruto (espelho das colunas originais) para auditoria e
// reprocessamento futuro sem precisar do arquivo original.
// ═════════════════════════════════════════════════════════════════════════════

/**
 * @param {Array}  rawJson      Linhas brutas do arquivo CMED
 * @param {string} fileName     Nome original do arquivo
 * @param {string} runId        ID canônico da corrida (ex: cmed_site_v_20260513_1430)
 * @param {object} firestoreFns Helpers Firestore injetados
 * @param {string} catalogType  'site' | 'gov'
 * @param {object} metadata     Metadados ANVISA extraídos (file_identifier, publication_*)
 */
async function backupRawToStorage(rawJson, fileName, runId, firestoreFns, catalogType = 'site', metadata = {}) {
    try {
        const { getStorage, ref, uploadString, getDownloadURL } = await import(
            'https://www.gstatic.com/firebasejs/11.6.1/firebase-storage.js'
        );
        const storage = getStorage();
        const storagePath = `official_data/cmed/raw/${runId}.json`;
        const storageRef = ref(storage, storagePath);

        // Upload do JSON bruto com metadados no Storage (lidos pela Cloud Function via event.data.metadata)
        await uploadString(storageRef, JSON.stringify(rawJson), 'raw', {
            contentType: 'application/json',
            customMetadata: {
                catalog_type:             catalogType,
                publication_datetime_iso: metadata.publication_datetime_iso || '',
                publication_date:         metadata.publication_date || '',
                publication_time:         metadata.publication_time || '',
                file_identifier:          (metadata.file_identifier || '').substring(0, 500), // limite metadata
                source_file:              fileName,
                // Modo gov linked: se definido, a CF usa applyGovPrices em vez de loadToFirestore
                pmc_pair_version_id:      metadata.pmc_pair_version_id || '',
            },
        });

        // Obtém URL de download público do raw backup
        const downloadUrl = await getDownloadURL(storageRef);

        // Regista versão no Firestore (log de auditoria) — também armazena metadados
        // para que a CF possa lê-los mesmo em casos de race condition
        await firestoreFns.setDoc(firestoreFns.docRef(db, 'etl_runs', runId), {
            source_file:              fileName,
            raw_path:                 storagePath,
            raw_download_url:         downloadUrl,
            row_count:                rawJson.length,
            status:                   'raw_uploaded',
            catalog_type:             catalogType,
            publication_datetime_iso: metadata.publication_datetime_iso || null,
            publication_date:         metadata.publication_date || null,
            publication_time:         metadata.publication_time || null,
            file_identifier:          metadata.file_identifier || null,
            raw_header_block:         metadata.raw_header_block || [],
            pmc_pair_version_id:      metadata.pmc_pair_version_id || null,
            created_at:               firestoreFns.serverTimestamp(),
        });

        console.log(`[ETL:0b] Raw backup → ${storagePath} (${rawJson.length} linhas, tipo=${catalogType})`);
        return { storagePath, downloadUrl };
    } catch (err) {
        // Falha no backup não bloqueia o pipeline principal
        console.warn('[ETL:0b] Backup raw falhou (não crítico):', err.message);
        return { storagePath: null, downloadUrl: null };
    }
}

// ═════════════════════════════════════════════════════════════════════════════
// ── PIPELINE PRINCIPAL ────────────────────────────────────────────────────────
// ═════════════════════════════════════════════════════════════════════════════

/**
 * Orquestra as fases iniciais do pipeline ETL CMED:
 *   [0] Extract — Converte o arquivo (xlsx/csv) em rawJson no browser,
 *                 capturando metadados ANVISA das linhas pré-header.
 *   [0a] Detecção — Determina automaticamente se é PMC (consumidor) ou PMVG (governo).
 *   [0b] Raw Backup — Upload do rawJson para Firebase Storage com metadados.
 *         O Storage trigger (onCmedFileUpload Cloud Function) detecta o upload
 *         e executa Transform + Load + Register de forma assíncrona no backend.
 *
 * @param {File}        file        Arquivo .xlsx, .xls ou .csv da tabela CMED.
 * @param {HTMLElement} btnElement  Botão de upload para feedback visual de progresso.
 * @returns {Promise<string>} runId — usado pelo chamador para poll via onSnapshot.
 */
export async function processCmedCsv(file, btnElement) {
    if (!file) throw new Error('Nenhum arquivo selecionado.');

    const {
        doc: docFn, setDoc, updateDoc, serverTimestamp,
        collection, query, where, getDocs,
    } = await import('https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js');

    const firestoreFns = {
        docRef: docFn, setDoc, updateDoc, serverTimestamp,
    };

    // ── [0] Extract ───────────────────────────────────────────────────────
    notify('Etapa 1/3 — Extraindo dados do arquivo…', 'info');
    const extracted = await extractFile(file, btnElement);
    let { rows: rawJson, metadata, headers } = extracted;
    if (!rawJson?.length) throw new Error('Arquivo vazio ou formato inválido.');
    console.log(`[ETL:0] Extract: ${rawJson.length} linhas brutas`, metadata);

    // ── [0a] Detecção de tipo (PMC/PMVG) ─────────────────────────────────
    notify('Etapa 2/3 — Identificando tipo de arquivo CMED…', 'info');
    const detection = detectCmedType(file.name, headers, metadata.file_identifier);
    console.log('[ETL:0a] Detecção CMED:', detection);

    // Verificação de conflito grave — aborta sem confirmação
    if (detection.conflict) {
        const idLabel = metadata.file_identifier
            ? `«${metadata.file_identifier.substring(0, 80)}»`
            : '(ausente)';
        const colType = detection.columnHints.site ? 'PMC (consumidor)' : 'PMVG (governo)';
        const idType  = detection.identifierHints.site ? 'PMC (consumidor)' : 'PMVG (governo)';
        if (window.Swal) {
            await Swal.fire({
                icon: 'error', title: 'Conflito detectado',
                html: `<p class="text-sm text-slate-300">Identificador ANVISA aponta para <strong>${idType}</strong> mas as colunas indicam <strong>${colType}</strong>.</p>
                       <p class="text-xs text-slate-400 mt-2">Identificador ANVISA: ${idLabel}</p>
                       <p class="text-xs text-red-400 mt-1">Não é seguro importar — verifique o arquivo original.</p>`,
                confirmButtonText: 'Cancelar',
                background: '#0f172a', color: '#e2e8f0',
            });
        } else {
            notify('❌ Conflito: identificador ANVISA e colunas contradizem o tipo do arquivo.', 'error');
        }
        throw new Error('Conflito de tipo de arquivo CMED — importação cancelada.');
    }

    // Determina catalogType final (pode precisar de confirmação do usuário)
    let catalogType = detection.detected; // 'site', 'gov' ou null

    if (catalogType === 'site' && (detection.score.site >= 5)) {
        // Alta confiança (identificador + colunas concordam) — toast informativo, sem modal
        const idLabel = metadata.file_identifier
            ? `ANVISA: «${metadata.file_identifier.substring(0, 60)}»`
            : '';
        notify(`✅ PMC (preços consumidor) detectado com alta confiança. ${idLabel}`, 'info');

    } else if (catalogType === 'gov') {
        // Arquivo de preços governo — sempre pede confirmação explícita
        const idLabel = metadata.file_identifier
            ? `<p class="text-xs text-amber-300 mt-2">Identificador ANVISA: «${metadata.file_identifier.substring(0, 80)}»</p>`
            : '';
        if (window.Swal) {
            const result = await Swal.fire({
                icon: 'warning', title: '🏛 Arquivo PMVG (preços governo)',
                html: `<p class="text-sm text-slate-300">Este arquivo contém preços para o governo (PMVG).</p>
                       ${idLabel}
                       <p class="text-xs text-slate-400 mt-2">Será importado em coleção separada <code>catalog_versions_gov/</code>. O catálogo público (clientes) não será afetado.</p>`,
                showCancelButton: true,
                confirmButtonText: 'Confirmar — importar como PMVG',
                cancelButtonText: 'Cancelar',
                confirmButtonColor: '#d97706',
                background: '#0f172a', color: '#e2e8f0',
            });
            if (!result.isConfirmed) throw new Error('Importação cancelada pelo usuário.');
        } else {
            notify('⚠️ Arquivo PMVG detectado — importando em coleção separada.', 'warning');
        }

    } else {
        // Ambíguo (score=0 ou baixo) — pede confirmação manual obrigatória
        const idLabel = metadata.file_identifier
            ? `<p class="text-xs text-slate-400 mt-2">Identificador ANVISA: «${metadata.file_identifier.substring(0, 80)}»</p>`
            : '<p class="text-xs text-amber-400 mt-2">⚠️ Identificador ANVISA ausente — confirme manualmente.</p>';
        if (window.Swal) {
            const result = await Swal.fire({
                icon: 'question', title: 'Qual o tipo deste arquivo CMED?',
                html: `<p class="text-sm text-slate-300">Não foi possível determinar automaticamente.</p>
                       ${idLabel}`,
                showDenyButton: true,
                showCancelButton: true,
                confirmButtonText: 'É PMC (consumidor)',
                denyButtonText: 'É PMVG (governo)',
                cancelButtonText: 'Cancelar',
                background: '#0f172a', color: '#e2e8f0',
            });
            if (result.isConfirmed) catalogType = 'site';
            else if (result.isDenied) catalogType = 'gov';
            else throw new Error('Importação cancelada pelo usuário.');
        } else {
            catalogType = 'site'; // fallback conservador sem SweetAlert
            notify('⚠️ Tipo de arquivo não detectado — assumindo PMC (consumidor).', 'warning');
        }
    }

    // ── [0b-check] Verifica duplicata por publication_datetime_iso ────────
    if (metadata.publication_datetime_iso) {
        try {
            const targetCol = catalogType === 'gov' ? 'catalog_versions_gov' : 'catalog_versions';
            const dupQ = query(
                collection(db, targetCol),
                where('publication_datetime_iso', '==', metadata.publication_datetime_iso)
            );
            const dupSnap = await getDocs(dupQ);
            if (!dupSnap.empty) {
                const existingId = dupSnap.docs[0].id;
                const importedAt = dupSnap.docs[0].data().imported_at?.toDate?.()?.toLocaleDateString('pt-BR') || '?';
                if (window.Swal) {
                    const dupResult = await Swal.fire({
                        icon: 'warning', title: 'Versão já importada',
                        html: `<p class="text-sm text-slate-300">Esta lista ANVISA (publicada em <strong>${metadata.publication_date} ${metadata.publication_time || ''}</strong>) já foi importada em <strong>${importedAt}</strong>.</p>
                               <p class="text-xs text-slate-400 mt-2">ID existente: <code>${existingId}</code></p>
                               <p class="text-xs text-amber-400 mt-1">Reimportar criará uma versão duplicada.</p>`,
                        showCancelButton: true,
                        confirmButtonText: 'Reimportar mesmo assim',
                        cancelButtonText: 'Cancelar (recomendado)',
                        confirmButtonColor: '#dc2626',
                        background: '#0f172a', color: '#e2e8f0',
                    });
                    if (!dupResult.isConfirmed) throw new Error('Importação cancelada — versão já existente.');
                }
            }
        } catch (err) {
            if (err.message.includes('cancelada')) throw err;
            console.warn('[ETL:0b-check] Falha na verificação de duplicata (não crítico):', err.message);
        }
    }

    // ── [0b-gov] Modo linked: detecta par PMC para arquivos PMVG ─────────
    // Quando o arquivo PMVG tem publication_datetime_iso correspondente a uma versão
    // PMC já importada, enviamos apenas os campos complementares (sem duplicar catálogo).
    let pmcPairVersionId = null;
    if (catalogType === 'gov' && metadata.publication_datetime_iso) {
        try {
            const pmcPairQ = query(
                collection(db, 'catalog_versions'),
                where('publication_datetime_iso', '==', metadata.publication_datetime_iso)
            );
            const pmcPairSnap = await getDocs(pmcPairQ);
            if (!pmcPairSnap.empty) {
                pmcPairVersionId = pmcPairSnap.docs[0].id;
                // Marca metadata IMEDIATAMENTE — garante que a CF receba pmc_pair_version_id
                // mesmo se uma etapa posterior (slimming, etc.) falhar.
                metadata.pmc_pair_version_id = pmcPairVersionId;
                // Confirma modo linked com o usuário
                if (window.Swal) {
                    const linkResult = await Swal.fire({
                        icon: 'info',
                        title: '🔗 Par PMC encontrado',
                        html: `<p class="text-sm text-slate-300">Esta lista PMVG (publicada em <strong>${metadata.publication_date} ${metadata.publication_time || ''}</strong>) tem um par PMC já importado:</p>
                               <p class="text-xs text-emerald-400 mt-2"><code>${pmcPairVersionId}</code></p>
                               <p class="text-sm text-slate-300 mt-2">Modo <strong>complementar</strong>: apenas preços PMVG e flags regulatórias serão adicionadas aos medicamentos PMC existentes. Nenhuma coleção separada será criada.</p>`,
                        showCancelButton: true,
                        confirmButtonText: 'Importar em modo complementar',
                        cancelButtonText: 'Cancelar',
                        confirmButtonColor: '#059669',
                        background: '#0f172a', color: '#e2e8f0',
                    });
                    if (!linkResult.isConfirmed) throw new Error('Importação gov cancelada pelo usuário.');
                }
                // Modo linked: reduz o rawJson a apenas os campos necessários para
                // aplicar gov_prices (registro/EAN para identificação + campos gov)
                const GOV_LINKED_COLS = new Set([
                    'REGISTRO', 'REGISTRO ANVISA', 'REGISTRO MS', 'REG ANVISA', 'REG. ANVISA',
                    'EAN 1', 'EAN1', 'EAN 2', 'EAN2', 'EAN 3', 'EAN3', 'EAN', 'CODIGO BARRAS',
                    'PMVG SEM IMPOSTOS', 'PMVG SEM IMPOSTO', 'PMVG 0%', 'PMVG',
                    'CAP', 'CONFAZ 87', 'CONFAZ87',
                    'ICMS 0%', 'ICMS 0 %', 'ICMS 0',
                    'ANÁLISE RECURSAL', 'ANALISE RECURSAL',
                    'COMERCIALIZAÇÃO 2024', 'COMERCIALIZACAO 2024', 'COMERCIALIZACAO',
                    'REGIME DE PREÇO', 'REGIME DE PRECO',
                    'LISTA DE CONCESSÃO DE CRÉDITO TRIBUTÁRIO (PIS/COFINS)',
                    'LISTA DE CONCESSAO DE CREDITO TRIBUTARIO (PIS/COFINS)',
                    'LISTA DE CONCESSAO DE CREDITO TRIBUTARIO (PIS COFINS)',
                    'LISTA PIS COFINS',
                ]);
                rawJson = rawJson.map(row => {
                    const slim = {};
                    for (const k of Object.keys(row)) {
                        if (GOV_LINKED_COLS.has(k)) slim[k] = row[k];
                    }
                    return slim;
                });
                notify(`🔗 Modo complementar PMVG ativo — par PMC: ${pmcPairVersionId}`, 'info');
            } else {
                notify(`⚠️ Nenhum par PMC encontrado para esta data ANVISA. Será criada coleção gov separada.`, 'warning');
            }
        } catch (err) {
            if (err.message.includes('cancelada')) throw err;
            console.warn('[ETL:0b-gov] Falha na busca de par PMC (não crítico):', err.message);
        }
    }

    // ── Gera runId canônico baseado nos metadados ANVISA ─────────────────
    let runId;
    if (metadata.publication_datetime_iso) {
        // cmed_site_v_20260513_1430 — auditável e idempotente
        const dtStr = metadata.publication_datetime_iso.replace(/[-:T]/g, '').substring(0, 12); // YYYYMMDDHHmm
        const datePart = dtStr.substring(0, 8);  // YYYYMMDD
        const timePart = dtStr.substring(8, 12); // HHmm
        runId = `cmed_${catalogType}_v_${datePart}_${timePart}`;
    } else {
        // Fallback: timestamp de upload (comportamento anterior)
        runId = `cmed_${catalogType}_${new Date().toISOString().replace(/[:.]/g, '-')}`;
    }

    // ── [0b] Raw Backup → Storage (dispara a Cloud Function automaticamente) ──
    notify('Etapa 3/3 — Enviando para processamento na nuvem…', 'info');
    if (btnElement) btnElement.innerHTML =
        `<i data-lucide="loader-2" class="w-4 h-4 animate-spin text-white"></i> Enviando para a nuvem…`;

    await backupRawToStorage(rawJson, file.name, runId, firestoreFns, catalogType, metadata);

    const modeLabel = pmcPairVersionId
        ? `PMVG complementar → par ${pmcPairVersionId}`
        : catalogType === 'gov' ? 'PMVG — coleção separada' : 'PMC';
    notify(`☁️ Arquivo enviado! (${modeLabel}) Processamento em andamento na nuvem…`, 'info');
    console.log(`[ETL:0b] runId=${runId}, catalogType=${catalogType}, pmcPair=${pmcPairVersionId || 'nenhum'} — aguardando Cloud Function`);

    // Retorna o runId para que o chamador possa fazer poll via onSnapshot
    return runId;
}

// ═════════════════════════════════════════════════════════════════════════════
// ── ACTIVAR / DESACTIVAR VERSÃO ─────────────────────────────────────────────
// ═════════════════════════════════════════════════════════════════════════════

/**
 * Activa uma versão do catálogo CMED.
 * - Define catalog_versions/{versionId}.status = "active"
 * - Define system_config/active_catalog_version com o ponteiro
 * - Desactiva a versão anteriormente activa (se existir)
 *
 * @param {string} versionId  ID do documento em catalog_versions/
 * @param {string} userId     UID do SuperAdmin que está a activar
 * @returns {Promise<{ previousVersionId: string|null, newVersion: number }>}
 */
export async function activateCatalogVersion(versionId, userId) {
    const {
        doc, getDoc, updateDoc, setDoc, collection, query,
        where, getDocs, serverTimestamp,
    } = await import('https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js');

    // Lê a versão a activar
    const versionRef = doc(db, 'catalog_versions', versionId);
    const versionSnap = await getDoc(versionRef);
    if (!versionSnap.exists()) throw new Error(`Versão ${versionId} não encontrada.`);

    const versionData = versionSnap.data();
    const newVersionNumber = versionData.version ?? 0;

    // Descobre a versão actualmente activa (se houver)
    let previousVersionId = null;
    try {
        const configRef = doc(db, 'system_config', 'active_catalog_version');
        const configSnap = await getDoc(configRef);
        if (configSnap.exists()) {
            previousVersionId = configSnap.data().version_id || null;
        }
    } catch (_) { /* primeira activação */ }

    // Desactiva a versão anterior
    if (previousVersionId && previousVersionId !== versionId && previousVersionId !== 'legacy') {
        try {
            await updateDoc(doc(db, 'catalog_versions', previousVersionId), {
                status: 'inactive',
            });
        } catch (_) { /* versão anterior pode já não existir */ }
    }

    // Activa a nova versão
    await updateDoc(versionRef, {
        status: 'active',
        activated_at: serverTimestamp(),
    });

    // Actualiza ponteiro singleton
    await setDoc(doc(db, 'system_config', 'active_catalog_version'), {
        version_id: versionId,
        version_number: newVersionNumber,
        updated_at: serverTimestamp(),
        updated_by: userId,
    });

    console.log(`[Catalog] Versão ${versionId} (v${newVersionNumber}) ACTIVADA. Anterior: ${previousVersionId}`);
    return { previousVersionId, newVersion: newVersionNumber };
}

/**
 * Lista todas as versões do catálogo CMED.
 * @param {'site'|'gov'} catalogType  Tipo a listar (default: 'site' → PMC)
 * @returns {Promise<Array<{ id: string, ...data }>>}
 */
export async function listCatalogVersions(catalogType = 'site') {
    const { collection, query, orderBy, getDocs, where }
        = await import('https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js');

    const colName = catalogType === 'gov' ? 'catalog_versions_gov' : 'catalog_versions';
    const versionsRef = collection(db, colName);

    // Ordena por publication_datetime_iso DESC quando disponível (mais preciso que version int)
    // Fallback para orderBy version desc para versões antigas sem ISO
    let snap;
    try {
        const q = query(versionsRef, orderBy('publication_datetime_iso', 'desc'));
        snap = await getDocs(q);
    } catch {
        const q = query(versionsRef, orderBy('version', 'desc'));
        snap = await getDocs(q);
    }

    return snap.docs.map(d => ({ id: d.id, ...d.data() }));
}
