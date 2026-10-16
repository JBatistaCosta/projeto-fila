// functions/cmedTransform.js
// Pure ETL functions for CMED catalog processing.
// Ported from public/src/modules/catalogModule.js (browser ES module → Node.js CommonJS).
// No browser dependencies — safe to run in Cloud Function environment.
'use strict';

// Parser estruturado de Apresentação (v1) — calibrado pela Fase 0 do plano
// de cmed.parsed. Importa com alias para não colidir com a função local
// parsePresentation que tem propósito diferente (extrai concentração/form).
const { parsePresentation: parseStructured } = require('./cmedParser.js');
const { BRAND_SPELLING } = require('./brandSpelling.js');

/** Chave da lista de grafias: minúsculas, sem acento, espaços simples (igual ao front). */
const chaveMarca = (t) => t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim();

// ── Tabelas estáticas de enriquecimento ──────────────────────────────────────
// Carregadas uma vez e usadas em enrichDocument(). Tolerante a falha (fallback {}).
let ISMP_DATA = { substances: [], atc_prefixes_high_alert: [] };
let FORM_TAXONOMY = { synonyms: {} };
let DCB_DATA = { codes: [] };
try { ISMP_DATA = require('./data/ismp_high_alert.json'); } catch (e) { /* dados opcionais */ }
try { FORM_TAXONOMY = require('./data/form_taxonomy.json'); } catch (e) { /* dados opcionais */ }
try { DCB_DATA = require('./data/dcb.json'); } catch (e) { /* dados opcionais */ }

let ISMP_SET = new Set((ISMP_DATA.substances || []).map(s => String(s).toLowerCase()));
let ISMP_ATC_PREFIXES = ISMP_DATA.atc_prefixes_high_alert || [];
const FORM_SYNONYMS = FORM_TAXONOMY.synonyms || {};

// Mapa de ruleId → pattern (preenchido quando regras vêm do Firestore)
let _ruleBySubstance = new Map(); // pattern → ruleId
let _ruleByAtc       = new Map(); // atcPrefix → ruleId
let _rulesLoaded     = false;

/**
 * initHighAlertRules — substitui os dados ISMP estáticos por regras vindas do Firestore.
 * Chamado uma vez no boot da Cloud Function (index.js).
 *
 * @param {Array<{id:string, rule_type:string, pattern:string, active:boolean}>} rules
 */
function initHighAlertRules(rules) {
    const substanceSet = new Set();
    const subMap = new Map();
    const atcMap = new Map();

    for (const r of rules) {
        if (!r.active) continue;
        if (r.rule_type === 'substance') {
            const p = String(r.pattern).toLowerCase();
            substanceSet.add(p);
            subMap.set(p, r.id);
        } else if (r.rule_type === 'atc_prefix') {
            atcMap.set(String(r.pattern).toUpperCase(), r.id);
        }
    }

    ISMP_SET           = substanceSet;
    ISMP_ATC_PREFIXES  = [...atcMap.keys()];
    _ruleBySubstance   = subMap;
    _ruleByAtc         = atcMap;
    _rulesLoaded       = true;
}

// Mapa DCB: nome normalizado → { code, name }
const DCB_MAP = new Map();
for (const entry of (DCB_DATA.codes || [])) {
    if (entry && entry.code && entry.name) {
        // key sem acentos e em minúsculas para lookup
        const key = entry.name.trim().toLowerCase()
            .normalize('NFD').replace(/[̀-ͯ]/g, '')
            .replace(/[^a-z0-9\s]/g, '').replace(/\s+/g, ' ').trim();
        DCB_MAP.set(key, { code: entry.code, name: entry.name });
    }
}

// ── Casing sets ──────────────────────────────────────────────────────────────
const UNIT_LOWERCASE = new Set(['MG', 'MCG', 'MMOL', 'MOL', 'G', 'KG']);
const UNIT_VOLUME_CASE = { ML: 'mL', L: 'L', MEQ: 'mEq' };
const MEDICAL_UPPERCASE = new Set([
    'UI', 'U',
    'EV', 'IV', 'IM', 'SC', 'VO', 'SL', 'TD', 'ID', 'IN',
    'CT', 'BL', 'AL', 'FR', 'FA', 'AMP', 'ENV', 'BIS',
    'EAN', 'MS', 'SUS', 'ANVISA', 'CMED', 'PIS', 'COFINS', 'PMVG', 'PF',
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

// Preposições / conectivos PT-BR — minúsculas exceto quando primeira palavra
const PT_BR_LOWERCASE = new Set([
    'DE', 'DO', 'DA', 'DOS', 'DAS',
    'E', 'OU', 'COM', 'SEM', 'EM', 'NO', 'NA', 'NOS', 'NAS',
    'PARA', 'POR', 'AO', 'AOS', 'A', 'O', 'AS', 'OS',
]);
// "A" e "O" também são letras de nomes ("Vitamina A", "Hepatite A"): só viram artigo no MEIO do nome
const ARTIGOS_SO_NO_MEIO = new Set(['A', 'O']);

// Modificadores de forma farmacêutica — sempre minúsculas
const PHARMA_FORM_LOWERCASE = new Set([
    'REVESTIDO', 'REVESTIDA',
    'GELATINOSO', 'GELATINOSA',
    'SUBLINGUAL', 'EFERVESCENTE',
    'MASTIGAVEL', 'MASTIGÁVEL',
    'LIOFILIZADO', 'LIOFILIZADA',
    'DISPERSIVEL', 'DISPERSÍVEL',
    'RETARD', 'PROLONGADA', 'PROLONGADO',
    'ORAL', 'TOPICO', 'TÓPICO',
    'INJETAVEL', 'INJETÁVEL',
    'OFTALMICO', 'OFTÁLMICO',
    'NASAL', 'AURICULAR', 'VAGINAL', 'RETAL',
    'INALATORIO', 'INALATÓRIO',
    'TRANSDERMICO', 'TRANSDÉRMICO',
]);

// ── Embalagens ────────────────────────────────────────────────────────────────
const PACKAGING_MAP = {
    CT: 'Cartucho', BL: 'Blister', AL: 'Alumínio',
    FA: 'Frasco-Ampola', AMP: 'Ampola', FR: 'Frasco',
    VD: 'Vidro', ENV: 'Envelope', BIS: 'Bisnaga',
    SER: 'Seringa', BOLS: 'Bolsa', TUB: 'Tubo',
    FLAC: 'Flaconete', SACHE: 'Sachê', PATCH: 'Adesivo',
    PLAS: 'Plástico', INC: 'Incolor', OPC: 'Opaco',
};

// ─────────────────────────────────────────────────────────────────────────────
// PURE UTILITY FUNCTIONS
// ─────────────────────────────────────────────────────────────────────────────

function formatMedicalName(str) {
    if (!str || typeof str !== 'string') return str ?? '';
    const words = str.trim().toLowerCase().split(/\s+/);
    return words.map((word, idx) => {
        // mantém letras acentuadas: "injetável", "mastigável", "tópico" precisam casar com a lista de formas
        const clean = word.replace(/[^a-z0-9à-ÿ]/gi, '').toUpperCase();
        const isFirst = idx === 0;
        const isLast = idx === words.length - 1;

        // Siglas com casing misto especial (exceções antes das regras gerais)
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

// Siglas que valem também em NOME COMERCIAL (fora daqui ficam as ambíguas em marcas: LA, AP, CD, CR)
const MARCA_UPPERCASE = new Set([
    'XR', 'XL', 'SR', 'MR', 'ER', 'LP', 'ODT', 'HFA', 'HCT', 'BD', 'DC', 'AAS', 'FURP', 'CPHD',
    'NPH', 'LH', 'FSH', 'TSH', 'HIV', 'HPV', 'BCG', 'DNA', 'RNA', 'PCR', 'IV', 'IM', 'UI',
    // Siglas de marca confirmadas pelo BulasMed e aprovadas em 16/10/2026 (sufixos de apresentação e linhas: LA, AP, CD, CR seguem de fora por serem ambíguas)
    'SL', 'BC', 'CS', 'MD', 'SC', 'IBP', 'SM', 'IBL', 'XT', 'MMX', 'NF', 'AT', 'UD', 'OD', 'LS', 'RD', 'ES', 'DT', 'HP', 'XM', 'MM', 'DVI', 'EV', 'EZE', 'RTM', 'FPS', 'ED', 'DH', 'EFE', 'HT', 'MT', 'MX', 'SDU', 'TSS', 'PFS', 'SV', 'FUNED', 'CDM', 'DL',
]);

// Nome comercial: texto cru em CAIXA ALTA vira Title Case; texto já com minúsculas é respeitado e só recebe
// preposições em minúsculas e siglas conhecidas. ⚠️ Em sync com formatBrandName de public/src/utils/medicalName.js.
function formatTradeName(str) {
    if (!str || typeof str !== 'string') return str ?? '';
    const trimmed = str.trim();
    const exata = BRAND_SPELLING[chaveMarca(trimmed)];   // grafia aprovada (BulasMed): vale para o nome inteiro
    if (exata) return exata;
    const cru = !/[a-zà-ÿ]/.test(trimmed);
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

function formatTherapeuticClass(str) {
    if (!str || typeof str !== 'string') return str ?? '';
    const parts = str.split(/\s*-\s*/);
    if (parts.length >= 2) {
        const code = parts[0].trim().toUpperCase();
        const description = formatMedicalName(parts.slice(1).join(' - '));
        return `${code} - ${description}`;
    }
    return formatMedicalName(str);
}

function standardizeUnit(str) {
    if (!str || typeof str !== 'string') return str ?? '';
    return str
        .replace(/MCG/gi, 'mcg')
        .replace(/MMOL/gi, 'mmol')
        .replace(/MEQ/gi, 'mEq')
        .replace(/MG/gi, 'mg')
        .replace(/KG/gi, 'kg')
        .replace(/ML/gi, 'mL')
        .replace(/(\d)G(?![a-zA-Z])/g, '$1g')
        .replace(/\/G(?![a-zA-Z])/g, '/g')
        .replace(/UI/gi, 'UI')
        .replace(/\/DOSE/gi, '/dose')
        .replace(/\/DISP/gi, '/disp')
        .replace(/\/PULV/gi, '/pulv')
        .replace(/\/PUFF/gi, '/puff')
        .replace(/\/DIA/gi, '/dia')
        .replace(/\/H\b/gi, '/h');
}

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

function parseSubstances(substanceRaw, concentrationList = []) {
    if (!substanceRaw) return { substances_detailed: [], is_compound: false };

    let parts = substanceRaw.split(/\s*;\s*/);
    if (parts.length === 1) parts = substanceRaw.split(/\s*\+\s*/);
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

function computeRegexConfidence(data) {
    let score = 0;
    if (data.form) score += 25;
    if (data.concentration) score += 25;
    if (data.substances_detailed?.some(s => s.dosage)) score += 20;
    if (data.package_factor > 1) score += 10;
    if (data.unit_volume) score += 10;
    if (data.packaging_acronyms?.length > 0) score += 10;

    const hasUnpairedSubstance = data.is_compound &&
        data.substances_detailed?.some(s => !s.dosage);

    return {
        regex_confidence: score,
        ai_required: score < 60 || !!hasUnpairedSubstance,
    };
}

function normalizeSearch(str) {
    if (!str || typeof str !== 'string') return '';
    return str.trim().toLowerCase()
        .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-z0-9\s]/g, '')
        .replace(/\s+/g, ' ').trim();
}

/**
 * Distância de Levenshtein pura em JS (sem dependências npm).
 * Retorna o número mínimo de edições (inserção, remoção, substituição)
 * para transformar a string a na string b.
 */
function levenshtein(a, b) {
    const m = a.length;
    const n = b.length;
    // Linha anterior e atual do algoritmo de programação dinâmica
    let prev = Array.from({ length: n + 1 }, (_, i) => i);
    let curr = new Array(n + 1);
    for (let i = 1; i <= m; i++) {
        curr[0] = i;
        for (let j = 1; j <= n; j++) {
            const cost = a[i - 1] === b[j - 1] ? 0 : 1;
            curr[j] = Math.min(
                prev[j] + 1,       // remoção
                curr[j - 1] + 1,   // inserção
                prev[j - 1] + cost // substituição
            );
        }
        [prev, curr] = [curr, prev];
    }
    return prev[n];
}

/**
 * Tenta casar um nome de substância com o registro DCB/ANVISA.
 * Ordem de tentativas:
 *  1. Correspondência exata (normalizada)
 *  2. Um começa com o outro (starts-with)
 *  3. Distância de Levenshtein ≤ 2 (nomes curtos ≤ 12 chars) ou ≤ 3 (nomes mais longos)
 *
 * @param {string} substanceName  Nome da substância a pesquisar
 * @returns {{ code: string, name: string }|null}
 */
function findDcbCode(substanceName) {
    if (!substanceName || typeof substanceName !== 'string') return null;

    const normalized = normalizeSearch(substanceName);
    if (!normalized) return null;

    // 1. Correspondência exata
    if (DCB_MAP.has(normalized)) return DCB_MAP.get(normalized);

    // 2. Starts-with em qualquer direção
    for (const [key, entry] of DCB_MAP) {
        if (key.startsWith(normalized) || normalized.startsWith(key)) {
            return entry;
        }
    }

    // 3. Levenshtein fuzzy
    const maxDist = normalized.length <= 12 ? 2 : 3;
    let bestDist = maxDist + 1;
    let bestEntry = null;
    for (const [key, entry] of DCB_MAP) {
        const dist = levenshtein(normalized, key);
        if (dist < bestDist) {
            bestDist = dist;
            bestEntry = entry;
        }
    }
    if (bestEntry && bestDist <= maxDist) return bestEntry;

    return null;
}

/**
 * Gera um slug seguro para uso como ID Firestore (fonte: derived_cmed).
 * Ex: "Cloridrato de Ciclobenzaprina" → "cloridrato_de_ciclobenzaprina"
 */
function _slugify(str) {
    return str.trim().toLowerCase()
        .normalize('NFD').replace(/[̀-ͯ]/g, '')
        .replace(/[^a-z0-9]+/g, '_')
        .replace(/^_+|_+$/g, '');
}

/**
 * Resolve ou cria o `substance_id` para um nome de substância bruto.
 *
 * Estratégia de 3 estágios:
 *  1. Alias exato na coleção `substances` (campo aliases, array-contains)
 *  2. Lookup DCB por Levenshtein (findDcbCode) → doc `dcb_{code}` já existe após seed
 *  3. Cria doc derivado `der_{slug}` se não houver match
 *
 * @param {string}  rawName  Nome bruto da substância (ex: vindo do CMED, UPPERCASE)
 * @param {Object}  db       Admin SDK Firestore instance
 * @param {Map}     [cache]  Cache em memória para evitar re-resolução de nomes repetidos
 * @returns {Promise<string|null>}  substance_id ou null se rawName inválido
 */
async function resolveSubstanceId(rawName, db, cache = new Map()) {
    if (!rawName || typeof rawName !== 'string' || !rawName.trim()) return null;

    const key = rawName.trim();
    if (cache.has(key)) return cache.get(key);

    const { FieldValue } = require('firebase-admin/firestore');

    // 1. Alias exato (CMED costuma vir em UPPERCASE)
    const aliasSnap = await db.collection('substances')
        .where('aliases', 'array-contains', key.toUpperCase())
        .limit(1).get();
    if (!aliasSnap.empty) {
        const id = aliasSnap.docs[0].id;
        cache.set(key, id);
        return id;
    }

    // 2. DCB lookup via Levenshtein
    const dcbMatch = findDcbCode(key);
    if (dcbMatch) {
        const substanceId = `dcb_${dcbMatch.code}`;
        // Registra a variação como alias para acelerar próximos lookups
        await db.collection('substances').doc(substanceId).update({
            aliases: FieldValue.arrayUnion(key.toUpperCase()),
        }).catch(() => null); // doc pode ainda não existir no seed
        cache.set(key, substanceId);
        return substanceId;
    }

    // 3. Cria substance derivada (sem equivalente DCB)
    const ismpResult = checkIsmpHighAlert({ name: key });
    const canonicalName = formatMedicalName(key);
    const derivedId = `der_${_slugify(canonicalName)}`;
    await db.collection('substances').doc(derivedId).set({
        dcb_code:            null,
        name_canonical:      canonicalName,
        name_lower:          normalizeSearch(key),
        aliases:             [key.toUpperCase()],
        atc_code:            null,
        therapeutic_class:   null,
        is_high_alert:       ismpResult.matched,
        high_alert_rule_ids: ismpResult.matched_rules,
        is_compound:         /\s\+\s/.test(key),
        composition:         [],
        source:              'derived_cmed',
        source_confidence:   0.5,
        edit_history:        [],
        created_at:          FieldValue.serverTimestamp(),
        updated_at:          FieldValue.serverTimestamp(),
    }, { merge: true });

    cache.set(key, derivedId);
    return derivedId;
}

function parseCurrency(val) {
    if (val === null || val === undefined || val === '') return null;
    if (typeof val === 'number') return isNaN(val) ? null : val;
    const s = String(val).trim().replace(/[R$\s]/g, '');
    if (!s) return null;
    if (/^\d{1,3}(\.\d{3})*(,\d{1,2})?$/.test(s)) {
        return parseFloat(s.replace(/\./g, '').replace(',', '.')) || null;
    }
    return parseFloat(s.replace(',', '.')) || null;
}

/**
 * Detecta a forma farmacêutica a partir da string de apresentação CMED (uppercase, sem acento).
 *
 * Estratégia de matching em duas camadas:
 *
 *   tok(...tokens)  — token EXATO delimitado por espaços.
 *                     ' DISP ' NÃO casa 'ORODISPERSIVEL'; ' COM ' NÃO casa 'COMPRIMIDO'.
 *                     Usado para abreviações curtas e ambíguas (COM, SUSP, SOL, CAP, PO…).
 *
 *   sub(...tokens)  — substring livre, sem restrição de fronteira.
 *                     Para tokens longos e não ambíguos (COMPRIMIDO, AEROSSOL, SOLUCAO…).
 *
 * Padrões compostos (dois tok obrigatórios) têm PRECEDÊNCIA sobre padrões simples:
 *   'COM ORODISP' → Comprimido Orodispersível  (ganha de 'COM' → Comprimido genérico)
 *   'COM REV'     → Comprimido Revestido        (ganha de 'COM' → Comprimido genérico)
 *
 * Nota: 'COM' sozinho pode ser a preposição "com" (ex.: "FR COM 250ML"). Por isso o
 * fallback genérico de Comprimido usa compGeneric (sem tok('COM')), enquanto os
 * padrões compostos usam compBase (inclui tok('COM') + modificador específico).
 */
function detectForm(p) {
    if (!p) return '';

    // Padding com espaços → garante que todo token tem delimitador em ambas as pontas
    const pp = ' ' + p + ' ';

    // tok: token exato (qualquer dos args basta — OR)
    const tok = (...ts) => ts.some(t => pp.includes(' ' + t + ' '));
    // sub: substring livre (qualquer dos args basta — OR)
    const sub = (...ts) => ts.some(t => p.includes(t));

    // ─── INJETÁVEIS ────────────────────────────────────────────────────────────
    if ((tok('LIOF', 'PO') || sub('LIOF')) && tok('INJ'))            return 'Pó para Injetável';
    if (sub('LIOF'))                                                   return 'Pó para Injetável';
    if (sub('EMULS') && tok('INJ'))                                    return 'Emulsão Injetável';
    if ((tok('SUSP') || sub('SUSPENSAO')) && tok('INJ'))               return 'Suspensão Injetável';
    if ((tok('SOL') || sub('SOLUCAO')) && tok('INJ','EV','IV','IM','SC','INJET')) return 'Solução Injetável';

    // ─── COMPRIMIDOS ───────────────────────────────────────────────────────────
    // compBase: inclui tok('COM') — válido apenas em combinação com modificador específico
    //   (evita que "COM" como preposição, ex. "FR COM 250ML", dispare o fallback genérico)
    // compGeneric: fallback seguro — sem tok('COM') isolado
    const compBase    = tok('COM','COMP','CPR','DRG','DRAGEA') || sub('COMPRIMIDO','DRAGEA');
    const compGeneric = tok('COMP','CPR','DRG','DRAGEA')       || sub('COMPRIMIDO','DRAGEA');

    // Padrões compostos — mais específicos primeiro (compBase + modificador)
    // ORODISP/ORODISPERS é unambíguo: implica comprimido mesmo sem tok('COM')/'COMP'
    if (tok('ORODISP') || sub('ORODISPERS'))                                        return 'Comprimido Orodispersível';
    if (compBase && (tok('ORODISP')                || sub('ORODISPERS')))           return 'Comprimido Orodispersível'; // redundante mas explícito
    if (compBase && (tok('EFERVESC','EFERV')        || sub('EFERVESC')))             return 'Comprimido Efervescente';
    if (compBase && (tok('SUBLINGUAL','SUBL')       || sub('SUBLINGUAL')))           return 'Comprimido Sublingual';
    if (compBase && (tok('MAST')                    || sub('MASTIGAVEL','MASTIGÁVEL'))) return 'Comprimido Mastigável';
    if (compBase && (tok('REV')                     || sub('REVESTIDO','REVESTIM'))) return 'Comprimido Revestido';
    if (compBase && (tok('LIB','PROL','RETARD','PROLONGA') || sub('PROLONGADA','RETARD'))) return 'Comprimido de Liberação Prolongada';
    // Fallback genérico (sem tok('COM') isolado)
    if (compGeneric)                                                                 return 'Comprimido / Drágea';

    // ─── AEROSSOL / SPRAY ──────────────────────────────────────────────────────
    // tok('DISP') não casa 'ORODISPERSIVEL' (já tratado acima de qualquer forma)
    if (sub('AEROSS','SPRAY','NEBUL','INAL','PULV') || tok('AER','DISP'))            return 'Aerossol / Spray';

    // ─── ADESIVO TRANSDÉRMICO ──────────────────────────────────────────────────
    if (sub('ADESIV','PATCH','TRANSDERM','SISTEM TRANS'))                            return 'Adesivo Transdérmico';

    // ─── PASTILHA ──────────────────────────────────────────────────────────────
    if (sub('PASTILHA') || tok('PAST'))                                              return 'Pastilha';

    // ─── CÁPSULA — compostos antes do genérico ────────────────────────────────
    const isCap = tok('CAP') || sub('CAPSULA');   // tok('CAP') não casa 'CAPILAR'/'CAPSULA' (palavra maior)
    if (isCap && (tok('MOL') || sub('GEL MOL','CAP MOL','CAPSULA GEL','GELATINOSA'))) return 'Cápsula Gelatinosa Mole';
    if (isCap && (tok('DUR') || sub('CAP DUR','CAPSULA DURA')))                       return 'Cápsula Dura';
    if (isCap)                                                                         return 'Cápsula';

    // ─── GRANULADO / SACHÊ ─────────────────────────────────────────────────────
    if (sub('GRAN','GRANUL','SACHE','SACHÊ','SACHET'))                               return 'Granulado / Sachê';

    // ─── GEL ───────────────────────────────────────────────────────────────────
    if (tok('GEL') || sub('GELEIA'))                                                 return 'Gel';

    // ─── POMADA / CREME ────────────────────────────────────────────────────────
    if (sub('CREM VAG','CR VAG','CREME VAG'))                                        return 'Creme Vaginal';
    if (sub('POM','POMADA','CREM','CREME'))                                          return 'Pomada / Creme';

    // ─── LOÇÃO ─────────────────────────────────────────────────────────────────
    if (sub('LOCAO','LOÇÃO') || tok('LOC'))                                          return 'Loção';

    // ─── EMULSÃO (não injetável — já descartada acima) ────────────────────────
    if (sub('EMULS'))                                                                return 'Emulsão';

    // ─── ÓLEO ──────────────────────────────────────────────────────────────────
    if (sub('OLEO'))                                                                 return 'Óleo';

    // ─── COLÍRIO / OFTÁLMICO ───────────────────────────────────────────────────
    if (sub('COLIRIO','COL OFT','OFTAL') || tok('OFT'))                              return 'Colírio / Oftálmico';

    // ─── OTOLÓGICO ─────────────────────────────────────────────────────────────
    if (sub('OTICO','AURIC','OTIC'))                                                 return 'Solução Otológica';

    // ─── XAROPE ────────────────────────────────────────────────────────────────
    if (sub('XPE','XAROPE'))                                                         return 'Xarope';

    // ─── GOTAS ─────────────────────────────────────────────────────────────────
    if (sub('GOTA','GOTAS') || tok('GT'))                                            return 'Gotas';

    // ─── PÓ — ANTES da Suspensão Oral standalone ──────────────────────────────
    // Deve vir antes de tok('SUSP') isolado: "PO ORAL SUSP" → Pó para Suspensão Oral
    // tok('PO') não casa 'POMADA', 'POTASSIO', 'POLIMERO' etc. (space-padded)
    const isPo = tok('PO') || sub('GRANULADO');
    if (isPo && (sub('ORAL') || tok('SUSP') || sub('SOL ORAL')))     return 'Pó para Suspensão Oral';
    if (isPo)                                                         return 'Pó para Solução Oral';

    // ─── SUSPENSÃO ORAL (SUSP sem INJ e sem PO — já tratados) ─────────────────
    if (tok('SUSP') || sub('SUSPENSAO','SUSPENSÃO'))                                 return 'Suspensão Oral';

    // ─── SOLUÇÕES ──────────────────────────────────────────────────────────────
    const isSol = tok('SOL') || sub('SOLUCAO','SOLUÇÃO');
    if (isSol && (sub('ORAL') || tok('OR')))                 return 'Solução Oral';
    if (isSol && (sub('TOPIC') || tok('TOP')))               return 'Solução Tópica';
    if (isSol && (sub('NASAL') || tok('NAS')))               return 'Solução Nasal';
    if (isSol && (sub('OFTAL') || tok('OFT')))               return 'Colírio / Oftálmico';
    if (isSol)                                               return 'Solução';

    // ─── ENVELOPE (sachê avulso) ───────────────────────────────────────────────
    if (tok('ENV') || sub('ENVELOPE'))                                               return 'Granulado / Sachê';

    // ─── SUPOSITÓRIO ───────────────────────────────────────────────────────────
    // tok('SUP') não casa 'SUSPENSAO' (já tratado antes)
    if (tok('SUP') || sub('SUPOSIT'))                                                return 'Supositório';

    // ─── ÓVULO VAGINAL ─────────────────────────────────────────────────────────
    if (sub('OVULO','OVUL'))                                                         return 'Óvulo Vaginal';

    // ─── SHAMPOO ───────────────────────────────────────────────────────────────
    if (sub('SHAMP','XAMPU','SHAMPOO'))                                              return 'Shampoo Medicinal';

    // ─── IMPLANTE ──────────────────────────────────────────────────────────────
    if (tok('IMPL') || sub('IMPLANTE'))                                              return 'Implante';

    return '';
}

function parsePresentation(presentationStr) {
    if (!presentationStr) {
        return { concentration: null, concentrationList: [], form: '', unit_volume: null, package_factor: 1 };
    }

    const raw = String(presentationStr).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase();

    // package_factor
    let package_factor = 1;
    const packPatterns = [
        /CAIXA\s+(?:COM\s+)?(\d+)/,
        /BISNAGA\s+(?:COM\s+|DE\s+)?(\d+)/,
        /FRASCO\s+COM\s+(\d+)\s*(?!ML|G\b|KG)/,
        /(?:X|C\/|COM\s+)(\d+)\s*(?:COMP|CAP|FA|AMP|FR|SER|BOLS|ENV|TUB|UNID|BL|FLAC|DOSE|PATCH|SACHE|BIS)/,
        /(\d+)\s+(?:COMPRIMIDOS|CAPSULAS|FRASCOS|AMPOLAS|BISNAGAS|SACHES|DOSES|PATCHES|UNIDADES)/,
        /^(\d+)\s+(?:COMP|CAP|FA|AMP|FR|SER|BOLS|ENV|TUB|BL)/,
    ];
    for (const pat of packPatterns) {
        const m = raw.match(pat);
        if (m) { package_factor = parseInt(m[1], 10); break; }
    }

    const form = detectForm(raw);

    let unit_volume = null;
    const volMatch = raw.match(/(\d+(?:[,.]\d+)?)\s*(ML|L)\b/);
    if (volMatch) {
        const num = parseFloat(volMatch[1].replace(',', '.'));
        unit_volume = `${num}${volMatch[2]}`;
    }

    const NUM = '\\d+(?:[,.]\\d+)?';
    const GROUP_UNIT = '(?:MCG|MG|G|UI|U|MEQ|MMOL)(?:\\s*\\/\\s*(?:ML|G|DOSE|DISP|PULV|PUFF|KG|DIA|H|L))?';
    const concPatterns = [
        new RegExp(`(${NUM}\\s*%)`, 'g'),
        new RegExp(`(${NUM}\\s*(?:MCG|MG|G|UI|U|MEQ|MMOL)\\/(?:ML|G|DOSE|DISP|PULV|PUFF|KG|DIA|H|L))`, 'g'),
        new RegExp(`(${NUM}\\s*(?:MCG|MG|G|UI|U|MEQ|MMOL))(?=\\/(?:${NUM}))`, 'g'),
        new RegExp(`(${NUM}\\s*(?:MCG|MG|G|UI|U|MEQ|MMOL))(?![/\\w])`, 'g'),
    ];

    // Associação com unidade compartilhada: "(100 + 25) mg Com Rev ..." = 100 mg + 25 mg.
    // Mantém a ordem e os valores repetidos ("(10 + 10) mg"), pois cada dose pertence a uma substância
    // (a posição na lista é o que liga a dose à substância em parseSubstances).
    const concentrationList = [];
    let restante = raw;
    const grouped = raw.match(new RegExp(`^\\s*\\(\\s*(${NUM}(?:\\s*\\+\\s*${NUM})+)\\s*\\)\\s*(${GROUP_UNIT})(?![A-Z])`));
    if (grouped) {
        const unit = grouped[2].replace(/\s/g, '');
        for (const n of grouped[1].split('+')) {
            concentrationList.push(standardizeUnit(`${n.trim().replace(',', '.')}${unit}`));
        }
        restante = raw.slice(grouped[0].length);
    }

    const seen = new Set();
    for (const pat of concPatterns) {
        let m;
        while ((m = pat.exec(restante)) !== null) {
            const val = standardizeUnit(m[1].replace(',', '.').replace(/\s/g, ''));
            if (!seen.has(val)) { seen.add(val); concentrationList.push(val); }
        }
    }

    const concentration = concentrationList.length > 0 ? concentrationList.join(' + ') : null;
    if (unit_volume) unit_volume = standardizeUnit(unit_volume);

    const { packaging_acronyms, packaging_expanded } = extractPackaging(raw);

    return { concentration, concentrationList, form, unit_volume, package_factor, packaging_acronyms, packaging_expanded };
}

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

// ─────────────────────────────────────────────────────────────────────────────
// STAGE 1: TRANSFORM
// Maps, normalises and enriches each raw row into a structured doc.
// Pure in-memory — no I/O.
// ─────────────────────────────────────────────────────────────────────────────

// ─────────────────────────────────────────────────────────────────────────────
// TIPO DO PRODUTO — mapeamento ANVISA → enum interno
// ─────────────────────────────────────────────────────────────────────────────

const PRODUCT_TYPE_MAP = {
    'REFERENCIA':                'referencia',
    'ETICO DE REFERENCIA':       'referencia',
    'ETICO':                     'referencia',
    'MEDICAMENTO DE REFERENCIA': 'referencia',
    'GENERICO':                  'generico',
    'MEDICAMENTO GENERICO':      'generico',
    'SIMILAR':                   'similar',
    'MEDICAMENTO SIMILAR':       'similar',
    'BIOLOGICO DE REFERENCIA':   'biologico_referencia',
    'BIOLOGICO REFERENCIA':      'biologico_referencia',
    'BIOSSIMILAR':               'biossimilar',
    'ESPECIFICO':                'especifico',
    'FITOTERAPICO':              'fitoterapico',
    'RADIOFARMACO':              'radiofarmaco',
};

function parseProductType(raw) {
    if (!raw) return null;
    const key = String(raw)
        .normalize('NFD').replace(/[̀-ͯ]/g, '')
        .toUpperCase()
        .replace(/[.\-/]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
    return PRODUCT_TYPE_MAP[key] ?? null;
}

function transformRows(rawJson) {
    // Normaliza cabeçalhos: remove acentos, colapsa espaços/pontos/hífens, maiúsculas.
    const normKey = k => String(k ?? '')
        .normalize('NFD').replace(/[̀-ͯ]/g, '')
        .toUpperCase()
        .replace(/[.\-/]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();

    const findCol = (row, aliases) => {
        const rowKeys = Object.keys(row);
        for (const alias of aliases) {
            const normAlias = normKey(alias);
            const found = rowKeys.find(k => normKey(k) === normAlias);
            if (found !== undefined) {
                const val = row[found];
                if (val !== undefined && val !== null && String(val).trim() !== '') {
                    return String(val).trim();
                }
            }
        }
        return '';
    };

    const validRows = [];
    let skipped = 0;

    rawJson.forEach(row => {
        const substanceRaw = findCol(row, [
            'SUBSTÂNCIA', 'SUBSTANCIA', 'PRINCÍPIO ATIVO', 'PRINCIPIO ATIVO', 'NOME', 'NAME',
        ]);
        if (!substanceRaw) { skipped++; return; }

        const registroRaw = findCol(row, [
            'REGISTRO', 'REGISTRO ANVISA', 'REGISTRO MS', 'REG ANVISA', 'REG. ANVISA',
        ]);
        const ean1Raw = findCol(row, ['EAN 1', 'EAN1', 'CODIGO BARRAS', 'EAN']);

        const regClean = registroRaw?.replace(/\D/g, '');
        const ean1Clean = ean1Raw?.replace(/\D/g, '');
        const docId = (regClean && registroRaw !== '-') ? regClean
            : (ean1Clean && ean1Raw !== '-') ? ean1Clean
                : null;
        if (!docId) { skipped++; return; }

        const ean2Raw = findCol(row, ['EAN 2', 'EAN2']);
        const ean3Raw = findCol(row, ['EAN 3', 'EAN3']);
        const ean_list = [ean1Raw, ean2Raw, ean3Raw]
            .map(e => e?.replace(/\D/g, ''))
            .filter(e => e && e.length >= 7);

        const presentationRaw = findCol(row, ['APRESENTAÇÃO', 'APRESENTACAO', 'CONCENTRAÇÃO', 'CONCENTRACAO', 'APRESENT', 'FORM']);
        const tradeRaw = findCol(row, ['PRODUTO', 'NOME COMERCIAL', 'TRADE_NAME', 'NOME PRODUTO', 'NOME DO PRODUTO']);
        const manufacturerRaw = findCol(row, ['LABORATÓRIO', 'LABORATORIO', 'FABRICANTE', 'MANUFACTURER', 'EMPRESA', 'DETENTOR']);
        const cnpjRaw = findCol(row, ['CNPJ']);
        const codigoGgremRaw = findCol(row, ['CÓDIGO GGREM', 'CODIGO GGREM', 'GGREM']);
        const tClassRaw = findCol(row, ['CLASSE TERAPÊUTICA', 'CLASSE TERAPEUTICA', 'THERAPEUTIC_CLASS', 'CLASSE']);
        const tarjaRaw = findCol(row, ['TARJA', 'TIPO_RECEITUARIO', 'CONTROL_TYPE', 'TIPO RECEITUARIO', 'LISTA CONTROLE']);
        const pfRaw   = findCol(row, ['PF SEM IMPOSTOS', 'PF SEM IMPOSTO', 'PF 0%', 'BASE_COST', 'PF0', 'PRECO FAB']);
        const pmcRaw  = findCol(row, ['PMC SEM IMPOSTOS', 'PMC SEM IMPOSTO', 'PMC 0%']);
        const pmvgRaw = findCol(row, ['PMVG SEM IMPOSTOS', 'PMVG SEM IMPOSTO', 'PMVG 0%', 'PMVG', 'GOV_MAX_PRICE']);
        const hospRaw = findCol(row, ['RESTRIÇÃO HOSPITALAR', 'RESTRICAO HOSPITALAR', 'HOSPITAL_ONLY', 'USO HOSPITALAR', 'RESTR HOSPITALAR']);
        // REGIME DE PREÇO: coluna distinta de "LISTA DE CONCESSÃO..." — usar alias exato para evitar colisão
        const regimePrecoRaw   = findCol(row, ['REGIME DE PREÇO', 'REGIME DE PRECO', 'REGIME PREÇO', 'REGIME PRECO']);
        // Lista PIS/COFINS: "LISTA DE CONCESSÃO DE CRÉDITO TRIBUTÁRIO (PIS/COFINS)"
        const listaPisCofinsRaw = findCol(row, [
            'LISTA DE CONCESSÃO DE CRÉDITO TRIBUTÁRIO (PIS/COFINS)',
            'LISTA DE CONCESSAO DE CREDITO TRIBUTARIO (PIS/COFINS)',
            'LISTA DE CONCESSAO DE CREDITO TRIBUTARIO (PIS COFINS)',
            'LISTA PIS COFINS',
        ]);
        const capRaw             = findCol(row, ['CAP']);
        const confaz87Raw        = findCol(row, ['CONFAZ 87', 'CONFAZ87']);
        const icms0Raw           = findCol(row, ['ICMS 0%', 'ICMS 0 %', 'ICMS 0']);
        const analiseRecursalRaw = findCol(row, ['ANÁLISE RECURSAL', 'ANALISE RECURSAL']);
        const comercializacaoRaw = findCol(row, ['COMERCIALIZAÇÃO 2024', 'COMERCIALIZACAO 2024', 'COMERCIALIZACAO']);
        const tipoRaw = findCol(row, ['TIPO DE PRODUTO (STATUS DO PRODUTO)', 'TIPO DO PRODUTO', 'TIPO PRODUTO', 'TIPO', 'PRODUCT TYPE', 'CATEGORIA', 'CLASSIFICACAO', 'TIPO DE MEDICAMENTO']);

        const substance = formatMedicalName(substanceRaw);
        const tradeName = tradeRaw ? formatTradeName(tradeRaw) : substance;
        const manufacturer = manufacturerRaw ? formatMedicalName(manufacturerRaw) : null;
        const tClass = tClassRaw ? formatTherapeuticClass(tClassRaw) : null;

        const tUpper = tarjaRaw.toUpperCase();
        const tcUpper = (tClassRaw || '').toUpperCase();
        const is_high_alert = tUpper.includes('PRETA')
            || tcUpper.includes('OPIAC')
            || tcUpper.includes('ONCOL')
            || tcUpper.includes('IMUNOSSUPRES');

        const hospital_only = hospRaw
            ? ['SIM', 'S', 'YES', '1', 'TRUE', 'HOSPITALAR', 'X'].includes(hospRaw.toUpperCase())
            : false;

        // tax_list_type: derivado da lista PIS/COFINS (positiva/negativa/neutra/isenta)
        const tlUpper = (listaPisCofinsRaw || '').toUpperCase();
        const tax_list_type = tlUpper.includes('POSITIV') ? 'Positiva'
            : tlUpper.includes('NEGATIV') ? 'Negativa'
                : tlUpper.includes('NEUTR') ? 'Neutra'
                    : tlUpper.includes('ISENT') ? 'Isenta'
                        : null;
        // regime_preco: "Liberado" | "Monitorado" | "Controlado" | etc.
        const regime_preco = regimePrecoRaw || null;

        // ── Parser estruturado v1 (cmedParser) — fonte canônica para form, packaging, volume ──
        // cmed.parsed.* é o source of truth. Os campos flat (form, unit_volume, package_factor,
        // packaging_acronyms) são derivados dele quando disponíveis.
        const parsedStruct = parseStructured(presentationRaw);
        // Remove campo transitório de telemetria; será coletado em batch via cmedReparse.
        delete parsedStruct._unknown_tokens;
        parsedStruct.extraction.extracted_at = new Date();

        // ── Campos flat derivados do parsedStruct (source of truth) ──────────────
        // Mantemos parsePresentation como fallback para campos não cobertos pelo parser
        // estruturado (principalmente concentração, que usa regex mais abrangente).
        const parsedForm = parsedStruct.form_base
            ? [parsedStruct.form_base, ...(parsedStruct.form_modifiers || [])].join(' ')
            : null;

        const parsedUnitVolume = parsedStruct.unit_volume
            ? `${parsedStruct.unit_volume.value}${parsedStruct.unit_volume.unit}`
            : null;

        const parsedPackageFactor = parsedStruct.unit_quantity?.value ?? null;

        const parsedPackagingAcronyms = parsedStruct.packaging?.acronyms ?? [];

        // parsePresentation: usado apenas como fallback e para concentrationList
        // (o parsedStruct não captura concentrações — cobre apenas o prefixo via CONCENTRATION_RE)
        const {
            concentration: concFlatRaw, concentrationList: concListRaw,
            form: formFlat, unit_volume: uvFlat,
            package_factor: pfFlat, packaging_acronyms: paFlat, packaging_expanded: peFlat,
        } = parsePresentation(presentationRaw);

        // Campos finais: parsedStruct tem prioridade; parsePresentation é fallback
        const form             = parsedForm        || formFlat || null;
        const unit_volume      = parsedUnitVolume  || uvFlat   || null;
        const package_factor   = parsedPackageFactor ?? pfFlat ?? 1;
        const packaging_acronyms = parsedPackagingAcronyms.length > 0 ? parsedPackagingAcronyms : (paFlat || []);

        // ── Filtra volume-da-embalagem do concentrationList ──────────────────
        // parsePresentation é greedy: ao ver "1 Mg/g Emu Derm CT Bg AL X 20 g" inclui
        // tanto "1mg/g" (dosagem real) quanto "20g" (volume da embalagem). O parser
        // canonical já separou o unit_volume — usamos ele para limpar a lista.
        const volumeTokens = new Set();
        if (parsedStruct.unit_volume) {
            const v = parsedStruct.unit_volume.value;
            const u = (parsedStruct.unit_volume.unit || '').toLowerCase();
            volumeTokens.add(`${v}${u}`);
            volumeTokens.add(`${v} ${u}`.trim());
        }
        if (uvFlat) volumeTokens.add(String(uvFlat).toLowerCase().replace(/\s+/g, ''));

        const concentrationList = (concListRaw || []).filter(c => {
            const norm = String(c || '').toLowerCase().replace(/\s+/g, '');
            return !volumeTokens.has(norm);
        });
        const concFlat = concentrationList.length > 0
            ? concentrationList.join(' + ')
            : (concFlatRaw || null);
        const packaging_expanded = packaging_acronyms.map(a => {
            const PACKAGING_MAP = {
                'CT': 'Caixa', 'BL': 'Blister', 'FR': 'Frasco', 'AMP': 'Ampola',
                'CAP': 'Cápsula', 'COMP': 'Comprimido', 'ENV': 'Envelope',
                'TUB': 'Tubo', 'SER': 'Seringa', 'BOLS': 'Bolsa', 'FA': 'Frasco-ampola',
                'BISC': 'Bisnaga', 'SACH': 'Sachê', 'MG': 'Milligram', 'G': 'Grama',
            };
            return PACKAGING_MAP[a] ?? a;
        });
        const concentration = concFlat;

        const { substances_detailed, is_compound } = parseSubstances(substanceRaw, concentrationList);

        const { regex_confidence, ai_required } = computeRegexConfidence({
            form, concentration, substances_detailed, is_compound,
            package_factor, unit_volume, packaging_acronyms,
        });

        const substanceNames = substances_detailed.map(s => s.name);
        const search_terms = generateSearchTerms(substance, tradeName, registroRaw, ...ean_list, ...substanceNames);
        const search_name_index = normalizeSearch(`${substance} ${tradeName}`);

        const baseData = {
                registro_anvisa: registroRaw || null,
                ean_list,
                codigo_ggrem: codigoGgremRaw || null,
                cnpj_fabricante: cnpjRaw || null,
                name: substance,
                trade_name: tradeName,
                default_manufacturer: manufacturer,
                // Versões lowercase para busca case-insensitive via prefix Firestore.
                // Mantemos os originais com casing farmacêutico para exibição.
                name_lower: (substance || '').toLowerCase(),
                trade_name_lower: (tradeName || '').toLowerCase(),
                manufacturer_lower: (manufacturer || '').toLowerCase(),
                presentation: presentationRaw ? formatMedicalName(presentationRaw) : null,
                form: form || null,
                concentration,
                concentration_list: concentrationList,
                unit_volume,
                package_factor,
                packaging_acronyms,
                packaging_expanded,
                parsed: parsedStruct,
                substances_detailed,
                is_compound,
                regex_confidence,
                ai_required,
                ai_extraction: null,
                therapeutic_class: tClass,
                control_type: tarjaRaw || null,
                regime_preco,
                tax_list_type,
                is_high_alert,
                hospital_only,
                product_type: parseProductType(tipoRaw),
                base_cost: parseCurrency(pfRaw),
                base_cost_raw: pfRaw || null,
                pmc_price: parseCurrency(pmcRaw),
                pmc_price_raw: pmcRaw || null,
                govt_max_price: parseCurrency(pmvgRaw),
                // Campos regulatórios adicionais
                cap: capRaw ? ['SIM', 'S', 'YES', '1', 'X'].includes((capRaw || '').toUpperCase()) : null,
                confaz_87: confaz87Raw ? ['SIM', 'S', 'YES', '1', 'X'].includes((confaz87Raw || '').toUpperCase()) : null,
                icms_0: icms0Raw ? ['SIM', 'S', 'YES', '1', 'X'].includes((icms0Raw || '').toUpperCase()) : null,
                analise_recursal: analiseRecursalRaw ? ['SIM', 'S', 'YES', '1', 'X'].includes((analiseRecursalRaw || '').toUpperCase()) : null,
                comercializacao: comercializacaoRaw || null,
                search_terms,
                search_name_index,
                is_standardized: false,
                updated_at: new Date(),
        };
        // Aplica enrichment determinístico (ATC, ISMP, form normalization, base_cost_per_unit, _lower).
        const enriched = enrichDocument(baseData);
        validRows.push({ id: docId, data: { ...baseData, ...enriched } });
    });

    console.log(`[ETL:Transform] ${validRows.length} válidos / ${skipped} ignorados`);
    return validRows;
}

// ─────────────────────────────────────────────────────────────────────────────
// STAGE 2: LOAD → FIRESTORE (Admin SDK)
// Writes to catalog_versions/{versionId}/medications using batch writes.
// Accepts an Admin SDK Firestore instance.
// ─────────────────────────────────────────────────────────────────────────────

async function loadToFirestore(validRows, versionId, db, targetCollection = 'catalog_versions', onProgress = null) {
    const CHUNK = 450;
    // Vários lotes em paralelo: um por vez levava ~1.400 docs/min (os docs têm muitos search_terms indexados),
    // e a função (limite de 540 s) era encerrada no meio, deixando a versão com só uma parte dos itens.
    const CONCURRENCY = 8;
    // Para de iniciar lotes um pouco antes do limite da função, para falhar com mensagem clara em vez de ser cortada.
    const MAX_LOAD_MS = 450 * 1000;
    const totalChunks = Math.ceil(validRows.length / CHUNK);
    const medsCol = db.collection(targetCollection).doc(versionId).collection('medications');
    const startedAt = Date.now();

    let totalSaved = 0;
    let completedChunks = 0;
    let nextChunk = 0;
    let timedOut = false;

    const worker = async () => {
        while (true) {
            if (Date.now() - startedAt > MAX_LOAD_MS) { timedOut = true; return; }
            const chunkIdx = nextChunk++;
            if (chunkIdx >= totalChunks) return;

            const chunk = validRows.slice(chunkIdx * CHUNK, (chunkIdx + 1) * CHUNK);
            const batch = db.batch();
            chunk.forEach(({ id, data }) => {
                // merge:true preserva campos gerenciados pelo operador (is_archived, archived_*)
                // que não devem ser destruídos numa reimportação do catálogo CMED.
                // version_source identifica qual importação gerou/atualizou o doc.
                batch.set(medsCol.doc(id), { ...data, version_source: versionId }, { merge: true });
            });
            await batch.commit();

            totalSaved += chunk.length;
            completedChunks += 1;
            console.log(`[ETL:Load] Lote ${completedChunks}/${totalChunks} — ${totalSaved}/${validRows.length}`);

            // Reporta progresso (best-effort, não bloqueia em falha)
            if (typeof onProgress === 'function') {
                try {
                    await onProgress({
                        loaded_chunks: completedChunks,
                        total_chunks:  totalChunks,
                        loaded_count:  totalSaved,
                        total_count:   validRows.length,
                    });
                } catch (_) { /* ignora erros de progress */ }
            }
        }
    };

    await Promise.all(Array.from({ length: Math.min(CONCURRENCY, totalChunks) }, worker));

    if (timedOut && totalSaved < validRows.length) {
        throw new Error(`Tempo esgotado ao gravar o catálogo: ${totalSaved} de ${validRows.length} itens. A versão ${versionId} está incompleta e não deve ser ativada.`);
    }
    return totalSaved;
}

/**
 * Reprocessa campos regex de um documento de medicamento já armazenado.
 * Recalcula: form, concentration, concentration_list, unit_volume, package_factor,
 * packaging_acronyms, packaging_expanded, substances_detailed, is_compound,
 * regex_confidence, ai_required, search_terms, search_name_index.
 *
 * @param {Object} medData  Dados existentes do documento (Firestore)
 * @returns {Object|null}   Campos atualizados para merge, ou null se sem apresentação
 */
function reprocessRegexFields(medData) {
    const presentationRaw = medData.presentation || null;
    const substanceRaw = medData.name || '';
    const tradeName = medData.trade_name || substanceRaw;
    const registroAnvisa = medData.registro_anvisa || '';
    const eanList = medData.ean_list || [];

    // ── Canonical parser (mesma lógica de transformRows) ──
    const parsedStruct = parseStructured(presentationRaw);
    delete parsedStruct._unknown_tokens;
    parsedStruct.extraction.extracted_at = new Date();

    const parsedForm = parsedStruct.form_base
        ? [parsedStruct.form_base, ...(parsedStruct.form_modifiers || [])].join(' ')
        : null;
    const parsedUnitVolume = parsedStruct.unit_volume
        ? `${parsedStruct.unit_volume.value}${parsedStruct.unit_volume.unit}`
        : null;
    const parsedPackageFactor    = parsedStruct.unit_quantity?.value ?? null;
    const parsedPackagingAcronyms = parsedStruct.packaging?.acronyms ?? [];

    // Legado como fallback (concentração é sempre derivada do legacy)
    const {
        concentration: concFlatRaw, concentrationList: concListRaw,
        form: formFlat, unit_volume: uvFlat,
        package_factor: pfFlat, packaging_acronyms: paFlat, packaging_expanded: peFlat,
    } = parsePresentation(presentationRaw);

    // Filtra volume da embalagem do concentrationList (mesma lógica de transformRows)
    const volumeTokens = new Set();
    if (parsedStruct.unit_volume) {
        const v = parsedStruct.unit_volume.value;
        const u = (parsedStruct.unit_volume.unit || '').toLowerCase();
        volumeTokens.add(`${v}${u}`);
        volumeTokens.add(`${v} ${u}`.trim());
    }
    if (uvFlat) volumeTokens.add(String(uvFlat).toLowerCase().replace(/\s+/g, ''));
    const concentrationList = (concListRaw || []).filter(c => {
        const norm = String(c || '').toLowerCase().replace(/\s+/g, '');
        return !volumeTokens.has(norm);
    });
    const concentration = concentrationList.length > 0
        ? concentrationList.join(' + ')
        : (concFlatRaw || null);

    // Campos finais: canonical tem prioridade, legado é fallback
    const form               = parsedForm        || formFlat || null;
    const unit_volume        = parsedUnitVolume  || uvFlat   || null;
    const package_factor     = parsedPackageFactor ?? pfFlat ?? 1;
    const packaging_acronyms = parsedPackagingAcronyms.length > 0 ? parsedPackagingAcronyms : (paFlat || []);
    const packaging_expanded = packaging_acronyms.map(a => {
        const PACKAGING_MAP_LOCAL = {
            'CT': 'Caixa', 'BL': 'Blister', 'FR': 'Frasco', 'AMP': 'Ampola',
            'CAP': 'Cápsula', 'COMP': 'Comprimido', 'ENV': 'Envelope',
            'TUB': 'Tubo', 'SER': 'Seringa', 'BOLS': 'Bolsa', 'FA': 'Frasco-ampola',
            'BISC': 'Bisnaga', 'SACH': 'Sachê',
        };
        return PACKAGING_MAP_LOCAL[a] ?? a;
    });

    // Re-decompõe substâncias com a nova lista de concentrações
    const { substances_detailed, is_compound } = parseSubstances(substanceRaw, concentrationList);

    // Recalcula confiança regex
    const { regex_confidence, ai_required } = computeRegexConfidence({
        form, concentration, substances_detailed, is_compound,
        package_factor, unit_volume, packaging_acronyms,
    });

    // Regenera índice de busca
    const substanceNames = substances_detailed.map(s => s.name);
    const search_terms = generateSearchTerms(substanceRaw, tradeName, registroAnvisa, ...eanList, ...substanceNames);
    const search_name_index = normalizeSearch(`${substanceRaw} ${tradeName}`);

    // Reformata nomes com casing farmacêutico
    const nameFormatted = formatMedicalName(substanceRaw);
    const tradeNameFormatted = formatTradeName(tradeName);
    const manufacturerFormatted = medData.default_manufacturer
        ? formatMedicalName(medData.default_manufacturer)
        : null;
    const presFormatted = presentationRaw ? formatMedicalName(presentationRaw) : null;

    const reprocessed = {
        name: nameFormatted,
        trade_name: tradeNameFormatted,
        default_manufacturer: manufacturerFormatted,
        // Lowercase fields para busca case-insensitive (prefix query Firestore).
        name_lower: (nameFormatted || '').toLowerCase(),
        trade_name_lower: (tradeNameFormatted || '').toLowerCase(),
        manufacturer_lower: (manufacturerFormatted || '').toLowerCase(),
        presentation: presFormatted,
        form: form || null,
        concentration,
        concentration_list: concentrationList,
        unit_volume,
        package_factor,
        packaging_acronyms,
        packaging_expanded,
        parsed: parsedStruct,
        substances_detailed,
        is_compound,
        regex_confidence,
        ai_required,
        search_terms,
        search_name_index,
        // Preserva therapeutic_class e is_high_alert do doc original para enrichDocument
        therapeutic_class: medData.therapeutic_class || null,
        is_high_alert: medData.is_high_alert || false,
        base_cost: medData.base_cost ?? null,
        updated_at: new Date(),
    };
    // Aplica enrichment determinístico (ATC parser, ISMP lookup, form normalization, etc.)
    const enriched = enrichDocument(reprocessed);
    return { ...reprocessed, ...enriched };
}

// ─────────────────────────────────────────────────────────────────────────────
// ENRICHMENT — algoritmos determinísticos (sem IA) aplicados sobre o doc base.
//
// Adiciona / sobrescreve campos derivados:
//   - name_lower, trade_name_lower, manufacturer_lower (busca case-insensitive)
//   - atc_code, therapeutic_class_name (parser regex em therapeutic_class)
//   - is_high_alert (lookup ISMP-Brasil + heurística existente como fallback)
//   - is_high_alert_heuristic (preserva flag heurística atual)
//   - form_normalized (lookup form_taxonomy.json)
//   - unit_volume_value, unit_volume_unit (parser numérico de unit_volume)
//   - base_cost_per_unit (calculado de base_cost / package_factor)
//
// Função pura, idempotente. Recebe doc data, retorna apenas os deltas a fundir.
// Pode ser chamada em transformRows (write inicial), reprocessRegexFields, ou
// em qualquer update batch.
// ─────────────────────────────────────────────────────────────────────────────

const ATC_REGEX = /^([A-Z]\d{2}[A-Z]{0,2}\d{0,2})\s*[-–:]\s*(.+)$/;

function parseAtcCode(therapeuticClass) {
    if (!therapeuticClass || typeof therapeuticClass !== 'string') return { atc_code: null, name: null };
    const m = therapeuticClass.match(ATC_REGEX);
    if (!m) return { atc_code: null, name: therapeuticClass.trim() };
    return { atc_code: m[1].trim(), name: m[2].trim() };
}

function normalizeFormName(formStr) {
    if (!formStr || typeof formStr !== 'string') return null;
    const key = formStr.trim().toUpperCase();
    if (FORM_SYNONYMS[key]) return FORM_SYNONYMS[key];
    // Tenta primeira palavra como fallback (ex: "COMPRIMIDO REVESTIDO" → "comprimido")
    const firstWord = key.split(/\s+/)[0];
    if (FORM_SYNONYMS[firstWord]) return FORM_SYNONYMS[firstWord];
    return formStr.toLowerCase().trim();
}

/**
 * checkIsmpHighAlert — verifica se um medicamento é de alto risco (ISMP-Brasil).
 *
 * @param {Object} med  Doc do medicamento (fields: name, substances_detailed, atc_code)
 * @returns {{ matched: boolean, matched_rules: string[] }}
 *   matched_rules contém os IDs das regras que dispararam (quando regras do Firestore
 *   estão carregadas); caso contrário contém placeholders "sub_*" / "atc_*".
 */
function checkIsmpHighAlert(med) {
    const matched_rules = [];

    // 1. Match direto pelo nome do princípio
    const candidates = [];
    if (med.name) candidates.push(String(med.name).toLowerCase());
    if (Array.isArray(med.substances_detailed)) {
        for (const s of med.substances_detailed) {
            if (s?.name) candidates.push(String(s.name).toLowerCase());
        }
    }
    for (const c of candidates) {
        const norm = c.normalize('NFD').replace(/[̀-ͯ]/g, '');
        for (const ismp of ISMP_SET) {
            if (norm.includes(ismp)) {
                const ruleId = _ruleBySubstance.get(ismp) || `sub_${ismp.replace(/[^a-z0-9]+/g, '_')}`;
                if (!matched_rules.includes(ruleId)) matched_rules.push(ruleId);
            }
        }
    }

    // 2. Match por prefixo ATC
    if (med.atc_code) {
        for (const prefix of ISMP_ATC_PREFIXES) {
            if (med.atc_code.startsWith(prefix)) {
                const ruleId = _ruleByAtc.get(prefix) || `atc_${prefix.toLowerCase()}`;
                if (!matched_rules.includes(ruleId)) matched_rules.push(ruleId);
            }
        }
    }

    return { matched: matched_rules.length > 0, matched_rules };
}

function parseUnitVolume(unitVolume) {
    if (!unitVolume || typeof unitVolume !== 'string') return { value: null, unit: null };
    const m = unitVolume.trim().match(/^(\d+(?:[.,]\d+)?)\s*([a-zA-Zµ]+)$/);
    if (!m) return { value: null, unit: null };
    const value = parseFloat(m[1].replace(',', '.'));
    const unit = m[2];
    if (isNaN(value)) return { value: null, unit: null };
    return { value, unit };
}

/**
 * Aplica enriquecimento determinístico sobre os dados de um medicamento.
 * Idempotente: rodar várias vezes produz o mesmo resultado.
 *
 * @param {Object} data  Dados do documento (após transformRows ou já no Firestore).
 * @returns {Object}     Apenas os campos novos/alterados pelo enrichment.
 */
function enrichDocument(data) {
    const out = {};

    // 1. _lower fields
    if (data.name) out.name_lower = String(data.name).toLowerCase();
    if (data.trade_name) out.trade_name_lower = String(data.trade_name).toLowerCase();
    if (data.default_manufacturer) out.manufacturer_lower = String(data.default_manufacturer).toLowerCase();

    // 2. ATC parser
    const { atc_code, name: tcName } = parseAtcCode(data.therapeutic_class);
    if (atc_code) {
        out.atc_code = atc_code;
        out.therapeutic_class_name = tcName;
    }

    // 3. Form normalization
    if (data.form) {
        const norm = normalizeFormName(data.form);
        if (norm) out.form_normalized = norm;
    }

    // 4. unit_volume parsing
    const uv = parseUnitVolume(data.unit_volume);
    if (uv.value !== null) {
        out.unit_volume_value = uv.value;
        out.unit_volume_unit = uv.unit;
    }

    // 5. base_cost_per_unit
    if (typeof data.base_cost === 'number' && data.base_cost > 0
        && typeof data.package_factor === 'number' && data.package_factor > 0) {
        out.base_cost_per_unit = Number((data.base_cost / data.package_factor).toFixed(4));
    }

    // 6. is_high_alert via ISMP (substitui heurística simples como autoritativo,
    //    mas preserva original em is_high_alert_heuristic).
    out.is_high_alert_heuristic = !!data.is_high_alert;
    const ismpResult = checkIsmpHighAlert({ ...data, atc_code: out.atc_code || data.atc_code });
    out.is_high_alert = ismpResult.matched || !!data.is_high_alert;
    if (ismpResult.matched_rules.length > 0) {
        out.high_alert_matched_rules = ismpResult.matched_rules;
    }

    // 7. DCB lookup — tenta casar cada substância com o registro DCB/ANVISA
    const substances = data.substances_detailed || [];
    const primarySubstance = substances[0]?.name || data.name || '';
    const dcbMatch = findDcbCode(primarySubstance);
    if (dcbMatch) {
        out.dcb_code = dcbMatch.code;
        out.dcb_name = dcbMatch.name;
    }

    return out;
}

// ─────────────────────────────────────────────────────────────────────────────
// STAGE 2-GOV: APPLY GOV PRICES → FIRESTORE (linked mode)
// Quando um arquivo PMVG tem par PMC pela publication_datetime_iso,
// em vez de criar coleção separada fazemos batch-update nos docs PMC existentes,
// adicionando apenas os campos complementares (govt_max_price + flags regulatórios).
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Aplica preços PMVG e flags regulatórias em documentos já existentes na coleção PMC.
 *
 * @param {Array}  govRows        Saída de transformRows() para o arquivo gov
 * @param {string} pmcVersionId   ID da versão PMC par (em catalog_versions/)
 * @param {string} govVersionId   ID da versão gov (para auditoria)
 * @param {Object} db             Admin SDK Firestore
 * @returns {Promise<{updated: number, missing: number}>}
 */
async function applyGovPrices(govRows, pmcVersionId, govVersionId, db, onProgress = null) {
    const medsCol = db.collection('catalog_versions').doc(pmcVersionId).collection('medications');
    const CHUNK = 450;
    let updated = 0;
    let missing = 0;
    const totalChunks = Math.ceil(govRows.length / CHUNK);

    for (let i = 0; i < govRows.length; i += CHUNK) {
        const chunk = govRows.slice(i, i + CHUNK);
        const batch = db.batch();
        let opsInBatch = 0;

        for (const { id, data } of chunk) {
            // Verifica se o doc PMC existe antes de atualizar
            const docRef = medsCol.doc(id);
            const snap = await docRef.get();
            if (!snap.exists) {
                missing++;
                continue;
            }
            batch.update(docRef, {
                govt_max_price:  data.govt_max_price ?? null,
                cap:             data.cap ?? null,
                confaz_87:       data.confaz_87 ?? null,
                icms_0:          data.icms_0 ?? null,
                analise_recursal: data.analise_recursal ?? null,
                comercializacao: data.comercializacao ?? null,
                regime_preco:    data.regime_preco ?? null,
                tax_list_type:   data.tax_list_type ?? null,
                gov_version_source: govVersionId,
                gov_updated_at:  new Date(),
            });
            opsInBatch++;
            updated++;
        }

        if (opsInBatch > 0) await batch.commit();
        const chunkNum = Math.floor(i / CHUNK) + 1;
        console.log(`[ETL:GovPrices] Lote ${chunkNum}/${totalChunks} — ${updated} atualizados, ${missing} não encontrados`);

        if (typeof onProgress === 'function') {
            try {
                await onProgress({
                    loaded_chunks: chunkNum,
                    total_chunks:  totalChunks,
                    loaded_count:  updated,
                    missing_count: missing,
                    total_count:   govRows.length,
                });
            } catch (_) { /* ignora */ }
        }
    }

    return { updated, missing };
}

module.exports = {
    transformRows,
    loadToFirestore,
    applyGovPrices,
    reprocessRegexFields,
    parsePresentation,
    normalizeSearch,
    enrichDocument,
    parseAtcCode,
    normalizeFormName,
    formatMedicalName,
    formatTradeName,
    parseUnitVolume,
    checkIsmpHighAlert,
    initHighAlertRules,
    findDcbCode,
    levenshtein,
    resolveSubstanceId,
};
