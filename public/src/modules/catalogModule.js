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
]);

/**
 * Converte ALL CAPS para Title Case respeitando unidades farmacêuticas.
 * Unidades de medida ficam em minúsculas (mg, g, mcg), volumes especiais (mL),
 * vias (EV, VO, IM) e siglas permanecem MAIÚSCULAS.
 * @example 'DIPIRONA SÓDICA 500MG/ML' → 'Dipirona Sódica 500mg/mL'
 */
export function formatMedicalName(str) {
    if (!str || typeof str !== 'string') return str ?? '';
    return str.trim().toLowerCase().split(/\s+/).map(word => {
        const clean = word.replace(/[^a-z0-9]/gi, '').toUpperCase();
        if (UNIT_LOWERCASE.has(clean)) return word.toLowerCase();
        if (UNIT_VOLUME_CASE[clean]) return UNIT_VOLUME_CASE[clean];
        if (MEDICAL_UPPERCASE.has(clean)) return word.toUpperCase();
        return word.charAt(0).toUpperCase() + word.slice(1);
    }).join(' ');
}

/**
 * Formata Classe Terapêutica preservando a sigla ATC (prefixo antes de "-").
 * @example 'C03DA - ANTAGONISTAS DA ALDOSTERONA' → 'C03DA - Antagonistas da Aldosterona'
 */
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
 * Calcula score de confiança (0-100) baseado na completude da extração regex.
 * Determina se o item deve ser enviado para processamento IA.
 * @returns {{ regex_confidence: number, ai_required: boolean }}
 */
function computeRegexConfidence(data) {
    let score = 0;

    if (data.form)                                         score += 25;
    if (data.concentration)                                score += 25;
    if (data.substances_detailed?.some(s => s.dosage))     score += 20;
    if (data.package_factor > 1)                           score += 10;
    if (data.unit_volume)                                  score += 10;
    if (data.packaging_acronyms?.length > 0)               score += 10;

    const hasUnpairedSubstance = data.is_compound &&
        data.substances_detailed?.some(s => !s.dosage);

    const ai_required = score < 60 || !!hasUnpairedSubstance;

    return { regex_confidence: score, ai_required };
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

/**
 * Converte string de moeda BR ou numérica para Number.
 * @example '1.234,56' → 1234.56  |  '45.00' → 45.00  |  45 → 45
 */
function parseCurrency(val) {
    if (val === null || val === undefined || val === '') return null;
    if (typeof val === 'number') return isNaN(val) ? null : val;
    const s = String(val).trim().replace(/[R$\s]/g, '');
    if (!s) return null;
    // Formato BR: 1.234,56
    if (/^\d{1,3}(\.\d{3})*(,\d{1,2})?$/.test(s)) {
        return parseFloat(s.replace(/\./g, '').replace(',', '.')) || null;
    }
    return parseFloat(s.replace(',', '.')) || null;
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
    if (has('LIOF', 'PO LIOF') || (has('PO', 'PO INJ') && has('INJ')))   return 'Pó para Injetável';
    if (has('EMULS') && has('INJ'))                                        return 'Emulsão Injetável';
    if (has('SUSP') && has('INJ'))                                         return 'Suspensão Injetável';
    if (has('SOL') && (has('INJ', 'EV', 'IV', 'IM', 'SC', 'INJET')))     return 'Solução Injetável';

    // ── Inaladores / Aerossóis ─────────────────────────────────────────────
    if (has('AER', 'AEROSS', 'SPRAY', 'NEBUL', 'INAL', 'PULV', 'DISP')) return 'Aerossol / Spray';

    // ── Adesivos Transdérmicos ─────────────────────────────────────────────
    if (has('ADESIV', 'PATCH', 'TRANSDERM', 'SISTEM TRANS'))              return 'Adesivo Transdérmico';

    // ── Formas Orais Sólidas ───────────────────────────────────────────────
    if (has('COMP', 'DRG', 'DRAGEA', 'COMPRIMIDO'))                       return 'Comprimido / Drágea';
    if (has('PAST', 'PASTILHA'))                                           return 'Pastilha';
    if (has('CAP') && !has('CAPILAR', 'CAPACIDADE', 'CAPSULA GEL'))       return 'Cápsula';
    if (has('CAPSULA GEL', 'GEL MOL', 'CAP MOL'))                        return 'Cápsula Gelatinosa Mole';
    if (has('GRAN', 'GRANUL'))                                             return 'Granulado / Sachê';
    if (has('SACHE', 'SACHÊ', 'SACHET'))                                  return 'Granulado / Sachê';

    // ── Géis, Pomadas, Cremes ─────────────────────────────────────────────
    if (has('GEL') && !has('CAPSULA GEL'))                                return 'Gel';
    if (has('POM', 'POMADA'))                                              return 'Pomada / Creme';
    if (has('CREM VAG', 'CR VAG', 'CREME VAG'))                           return 'Creme Vaginal';
    if (has('CREM', 'CREME'))                                              return 'Pomada / Creme';
    if (has('LOC', 'LOCAO'))                                               return 'Loção';
    if (has('EMULS'))                                                      return 'Emulsão';
    if (has('OLEO', 'OLEO MED'))                                          return 'Óleo';

    // ── Oftálmicos / Otológicos ────────────────────────────────────────────
    if (has('COLIRIO', 'COL OFT', 'OFTAL', 'OFT'))                       return 'Colírio / Oftálmico';
    if (has('OTICO', 'AURIC', 'OTIC'))                                    return 'Solução Otológica';

    // ── Líquidos Orais ─────────────────────────────────────────────────────
    if (has('XPE', 'XAROPE'))                                             return 'Xarope';
    if (has('GOTA', 'GOTAS'))                                             return 'Gotas';
    if (has('SUSP', 'SUSPENSAO', 'SUSPENSÃO'))                            return 'Suspensão Oral';
    if (has('SOL') && has('ORAL', 'OR '))                                 return 'Solução Oral';
    if (has('SOL') && has('TOP', 'TOPIC'))                                return 'Solução Tópica';
    if (has('SOL') && has('NAS', 'NASAL'))                                return 'Solução Nasal';
    if (has('SOL') && has('OFT', 'OFTAL'))                                return 'Colírio / Oftálmico';
    if (has('SOL'))                                                        return 'Solução';

    // ── Pós ────────────────────────────────────────────────────────────────
    if (has('PO') && has('ORAL', 'SUSP', 'SOL ORAL'))                    return 'Pó para Suspensão Oral';
    if (has('PO'))                                                         return 'Pó para Solução Oral';

    // ── Sachês / Envelopes isolados ────────────────────────────────────────
    if (has('ENV', 'ENVELOPE'))                                            return 'Granulado / Sachê';

    // ── Formas Retais / Vaginais ───────────────────────────────────────────
    if (has('SUP', 'SUPOSIT'))                                             return 'Supositório';
    if (has('OVULO', 'OVUL'))                                              return 'Óvulo Vaginal';

    // ── Shampoo / Implante ─────────────────────────────────────────────────
    if (has('SHAMP', 'XAMPU', 'SHAMPOO'))                                 return 'Shampoo Medicinal';
    if (has('IMPL', 'IMPLANTE'))                                           return 'Implante';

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
// ── STAGE 0: EXTRACT ─────────────────────────────────────────────────────────
// Converte o arquivo bruto (.xlsx / .csv) em array de objetos JSON,
// preservando os nomes de colunas originais da CMED.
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
                    const mapped = [];
                    for (let i = headerIndex + 1; i < rawData.length; i++) {
                        const row = rawData[i];
                        if (!row?.length || row.every(c => c === undefined || c === null || c === '')) continue;
                        const obj = {};
                        headers.forEach((col, idx) => { if (col) obj[col] = row[idx]; });
                        mapped.push(obj);
                    }
                    resolve(mapped);
                } catch (err) { reject(err); }
            };
            reader.onerror = reject;
            reader.readAsArrayBuffer(file);
        });
    }

    // CSV
    if (!window.Papa) throw new Error('Biblioteca PapaParse não carregada.');
    return new Promise((resolve, reject) => {
        Papa.parse(file, {
            header: true,
            skipEmptyLines: true,
            delimitersToGuess: [';', ',', '\t'],
            complete: r => resolve(r.data),
            error: reject,
        });
    });
}

// ═════════════════════════════════════════════════════════════════════════════
// ── STAGE 0b: RAW BACKUP → FIREBASE STORAGE ──────────────────────────────────
// Persiste o JSON bruto (espelho das colunas originais) para auditoria e
// reprocessamento futuro sem precisar do arquivo original.
// ═════════════════════════════════════════════════════════════════════════════

async function backupRawToStorage(rawJson, fileName, runId, firestoreFns) {
    try {
        const { getStorage, ref, uploadString, getDownloadURL } = await import(
            'https://www.gstatic.com/firebasejs/11.6.1/firebase-storage.js'
        );
        const storage = getStorage();
        const storagePath = `official_data/cmed/raw/${runId}.json`;
        const storageRef = ref(storage, storagePath);

        // Upload do JSON bruto
        await uploadString(storageRef, JSON.stringify(rawJson), 'raw', {
            contentType: 'application/json',
        });

        // Obtém URL de download público do raw backup
        const downloadUrl = await getDownloadURL(storageRef);

        // Regista versão no Firestore (log de auditoria)
        await firestoreFns.setDoc(firestoreFns.docRef(db, 'etl_runs', runId), {
            source_file:  fileName,
            raw_path:     storagePath,
            row_count:    rawJson.length,
            status:       'raw_uploaded',
            created_at:   firestoreFns.serverTimestamp(),
        });

        console.log(`[ETL:0b] Raw backup → ${storagePath} (${rawJson.length} linhas)`);
        return { storagePath, downloadUrl };
    } catch (err) {
        // Falha no backup não bloqueia o pipeline principal
        console.warn('[ETL:0b] Backup raw falhou (não crítico):', err.message);
        return { storagePath: null, downloadUrl: null };
    }
}

// ═════════════════════════════════════════════════════════════════════════════
// ── STAGE 1: TRANSFORM ───────────────────────────────────────────────────────
// Mapeia, normaliza e enriquece cada linha do rawJson.
// Todo o processamento é em memória; nenhuma gravação aqui.
// ═════════════════════════════════════════════════════════════════════════════

function transformRows(rawJson) {
    /**
     * Encontra o valor de uma coluna testando vários aliases,
     * normalizando os nomes de coluna para comparação sem acentos.
     */
    const normKey = k => String(k ?? '').normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '').toUpperCase().trim();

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
        // ── Campos obrigatórios para validação mínima ────────────────────
        const substanceRaw = findCol(row, [
            'SUBSTÂNCIA', 'SUBSTANCIA', 'PRINCÍPIO ATIVO', 'PRINCIPIO ATIVO', 'NOME', 'NAME',
        ]);
        if (!substanceRaw) { skipped++; return; }

        const registroRaw = findCol(row, [
            'REGISTRO', 'REGISTRO ANVISA', 'REGISTRO MS', 'REG ANVISA', 'REG. ANVISA',
        ]);
        const ean1Raw = findCol(row, ['EAN 1', 'EAN1', 'CODIGO BARRAS', 'EAN']);

        // ID estável: Registro ANVISA (imutável) com fallback para EAN 1
        const regClean = registroRaw?.replace(/\D/g, '');
        const ean1Clean = ean1Raw?.replace(/\D/g, '');
        const docId = (regClean && registroRaw !== '-') ? regClean
            : (ean1Clean && ean1Raw !== '-') ? ean1Clean
            : null;
        if (!docId) { skipped++; return; }

        // ── Multi-EAN (caixa + unidades individuais) ──────────────────────
        const ean2Raw = findCol(row, ['EAN 2', 'EAN2']);
        const ean3Raw = findCol(row, ['EAN 3', 'EAN3']);
        const ean_list = [ean1Raw, ean2Raw, ean3Raw]
            .map(e => e?.replace(/\D/g, ''))
            .filter(e => e && e.length >= 7);

        // ── Campos opcionais ──────────────────────────────────────────────
        const presentationRaw = findCol(row, [
            'APRESENTAÇÃO', 'APRESENTACAO', 'CONCENTRAÇÃO', 'CONCENTRACAO', 'APRESENT', 'FORM',
        ]);
        const tradeRaw = findCol(row, [
            'PRODUTO', 'NOME COMERCIAL', 'TRADE_NAME', 'NOME PRODUTO', 'NOME DO PRODUTO',
        ]);
        const manufacturerRaw = findCol(row, [
            'LABORATÓRIO', 'LABORATORIO', 'FABRICANTE', 'MANUFACTURER', 'EMPRESA', 'DETENTOR',
        ]);
        const tClassRaw = findCol(row, [
            'CLASSE TERAPÊUTICA', 'CLASSE TERAPEUTICA', 'THERAPEUTIC_CLASS', 'CLASSE',
        ]);
        const tarjaRaw = findCol(row, [
            'TARJA', 'TIPO_RECEITUARIO', 'CONTROL_TYPE', 'TIPO RECEITUARIO', 'LISTA CONTROLE',
        ]);
        const pfRaw = findCol(row, [
            'PF SEM IMPOSTOS', 'PF 0%', 'BASE_COST', 'PF0', 'PRECO FAB', 'PF SEM IMPOSTO',
        ]);
        const pmvgRaw = findCol(row, [
            'PMVG', 'PMVG SEM IMPOSTOS', 'PMVG 0%', 'GOV_MAX_PRICE', 'PMVG SEM IMPOSTO',
        ]);
        const sigtapRaw  = findCol(row, ['SIGTAP_CODE', 'SIGTAP', 'CODIGO SIGTAP']);
        const hospRaw    = findCol(row, [
            'RESTRIÇÃO HOSPITALAR', 'RESTRICAO HOSPITALAR', 'HOSPITAL_ONLY', 'USO HOSPITALAR',
            'RESTR HOSPITALAR',
        ]);
        const taxListRaw = findCol(row, [
            'LISTA', 'TIPO LISTA', 'TAX_LIST_TYPE', 'LISTA PIS COFINS', 'TIPO DE LISTA',
        ]);

        // ── Transformações / Normalização ─────────────────────────────────
        const substance    = formatMedicalName(substanceRaw);
        const tradeName    = tradeRaw ? formatMedicalName(tradeRaw) : substance;
        const manufacturer = manufacturerRaw ? formatMedicalName(manufacturerRaw) : null;
        const tClass       = tClassRaw       ? formatTherapeuticClass(tClassRaw)  : null;

        // Flags de alerta e restrições
        const tUpper  = tarjaRaw.toUpperCase();
        const tcUpper = (tClassRaw || '').toUpperCase();
        const is_high_alert = tUpper.includes('PRETA')
            || tcUpper.includes('OPIAC')
            || tcUpper.includes('ONCOL')
            || tcUpper.includes('IMUNOSSUPRES');

        const hospital_only = hospRaw
            ? ['SIM', 'S', 'YES', '1', 'TRUE', 'HOSPITALAR', 'X'].includes(hospRaw.toUpperCase())
            : false;

        // Tipo de lista PIS/COFINS
        const tlUpper = taxListRaw.toUpperCase();
        const tax_list_type = tlUpper.includes('POSITIV') ? 'Positiva'
            : tlUpper.includes('NEGATIV') ? 'Negativa'
            : tlUpper.includes('NEUTR')   ? 'Neutra'
            : tlUpper.includes('ISENT')   ? 'Isenta'
            : null;

        // Parse farmacotécnico
        const {
            concentration, concentrationList, form, unit_volume, package_factor,
            packaging_acronyms, packaging_expanded,
        } = parsePresentation(presentationRaw);

        // Decomposição de substâncias (Etapa 2)
        const { substances_detailed, is_compound } = parseSubstances(substanceRaw, concentrationList);

        // Scoring de confiança regex (Etapa 3)
        const { regex_confidence, ai_required } = computeRegexConfidence({
            form, concentration, substances_detailed, is_compound,
            package_factor, unit_volume, packaging_acronyms,
        });

        // Índice de busca — inclui nomes de substâncias individuais para busca por princípio ativo
        const substanceNames = substances_detailed.map(s => s.name);
        const search_terms      = generateSearchTerms(substance, tradeName, registroRaw, ...ean_list, ...substanceNames);
        const search_name_index = normalizeSearch(`${substance} ${tradeName}`);

        validRows.push({
            id: docId,
            data: {
                // ── Identificação ──────────────────────────────────────────
                registro_anvisa:      registroRaw || null,
                ean_list,
                sigtap_code:          sigtapRaw   || null,

                // ── Nomenclatura (formatada em Title Case) ─────────────────
                name:                 substance,
                trade_name:           tradeName,
                default_manufacturer: manufacturer,

                // ── Apresentação / Farmacotécnica ──────────────────────────
                presentation:         presentationRaw ? formatMedicalName(presentationRaw) : null,
                form:                 form            || null,
                concentration:        concentration,
                concentration_list:   concentrationList,
                unit_volume:          unit_volume,
                package_factor,
                packaging_acronyms,
                packaging_expanded,

                // ── Substâncias Decompostas ───────────────────────────────
                substances_detailed,
                is_compound,

                // ── Scoring Regex / Flag IA ───────────────────────────────
                regex_confidence,
                ai_required,

                // ── Classificação ──────────────────────────────────────────
                therapeutic_class:    tClass,
                control_type:         tarjaRaw        || null,
                tax_list_type,
                is_high_alert,
                hospital_only,

                // ── Preços ─────────────────────────────────────────────────
                base_cost:            parseCurrency(pfRaw),
                base_cost_raw:        pfRaw           || null,
                govt_max_price:       parseCurrency(pmvgRaw),

                // ── Índices de busca ───────────────────────────────────────
                search_terms,
                search_name_index,

                // ── Metadados ──────────────────────────────────────────────
                is_standardized:      false,
                updated_at:           new Date(),
            },
        });
    });

    console.log(`[ETL:1] Transform: ${validRows.length} válidos / ${skipped} ignorados`);
    return validRows;
}

// ═════════════════════════════════════════════════════════════════════════════
// ── STAGE 2: LOAD → FIRESTORE (versioned subcollection) ──────────────────────
// Cria um novo doc em catalog_versions/{versionId} e grava os medicamentos
// como subcoleção catalog_versions/{versionId}/medications/{docId}.
// Nenhuma versão anterior é apagada — a nova versão nasce como "inactive".
// ═════════════════════════════════════════════════════════════════════════════

async function loadToFirestore(validRows, btnElement, runId, versionId, firestoreFns) {
    const { writeBatch, doc, collection } = firestoreFns;
    const medicationsRef = collection(db, 'catalog_versions', versionId, 'medications');
    const CHUNK = 450;
    let totalSaved = 0;
    const totalChunks = Math.ceil(validRows.length / CHUNK);

    for (let i = 0; i < validRows.length; i += CHUNK) {
        const chunk = validRows.slice(i, i + CHUNK);
        const batch = writeBatch(db);
        chunk.forEach(({ id, data }) => {
            batch.set(doc(medicationsRef, id), data);
        });
        await batch.commit();

        totalSaved += chunk.length;
        const chunkNum = Math.floor(i / CHUNK) + 1;
        const pct = Math.round((totalSaved / validRows.length) * 100);
        if (btnElement) {
            btnElement.innerHTML =
                `<i data-lucide="loader-2" class="w-4 h-4 animate-spin text-white"></i>` +
                ` Gravando lote ${chunkNum}/${totalChunks} (${pct}%)…`;
        }
        console.log(`[ETL:2] Lote ${chunkNum}/${totalChunks} — ${totalSaved}/${validRows.length} docs`);
    }

    // Atualiza registro de auditoria no Firestore
    if (runId) {
        try {
            await firestoreFns.updateDoc(firestoreFns.docRef(db, 'etl_runs', runId), {
                status:       'completed',
                saved_count:  totalSaved,
                completed_at: firestoreFns.serverTimestamp(),
            });
        } catch (_) { /* não crítico */ }
    }

    return totalSaved;
}

// ═════════════════════════════════════════════════════════════════════════════
// ── PIPELINE PRINCIPAL ────────────────────────────────────────────────────────
// ═════════════════════════════════════════════════════════════════════════════

/**
 * Orquestra o pipeline ETL CMED versionado:
 *   [0] Extract → [0b] Raw Backup → [1] Transform → [2] Create Version → [3] Load → [4] Register
 *
 * Cada import cria uma NOVA VERSÃO em catalog_versions/{versionId}/medications.
 * A versão nasce INATIVA — o SuperAdmin deve activá-la explicitamente.
 * Nenhum dado anterior é apagado; rollback é possível a qualquer momento.
 *
 * @param {File}        file        Arquivo .xlsx, .xls ou .csv da tabela CMED.
 * @param {HTMLElement} btnElement  Botão de upload para feedback visual de progresso.
 */
export async function processCmedCsv(file, btnElement) {
    if (!file) throw new Error('Nenhum arquivo selecionado.');
    console.time('[ETL] Total');

    // Importa Firestore uma vez; passa por referência para evitar double-import
    const {
        writeBatch, doc: docFn, collection,
        getDocs, query, limit, where, orderBy, addDoc,
        setDoc, updateDoc, serverTimestamp, getDoc,
    } = await import('https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js');

    const firestoreFns = {
        writeBatch, doc: docFn, collection,
        getDocs, query, limit, where, orderBy, addDoc,
        docRef: docFn,
        setDoc, updateDoc, serverTimestamp, getDoc,
    };

    // ── [0] Extract ───────────────────────────────────────────────────────
    notify('Etapa 1/5 — Extraindo dados do arquivo…', 'info');
    const rawJson = await extractFile(file, btnElement);
    if (!rawJson?.length) throw new Error('Arquivo vazio ou formato inválido.');
    console.log(`[ETL:0] Extract: ${rawJson.length} linhas brutas`);

    // ── [0b] Raw Backup ───────────────────────────────────────────────────
    notify('Etapa 2/5 — Persistindo backup bruto no Storage…', 'info');
    const runId = `cmed_${new Date().toISOString().replace(/[:.]/g, '-')}`;
    const backupResult = await backupRawToStorage(rawJson, file.name, runId, firestoreFns);

    // ── [1] Transform ─────────────────────────────────────────────────────
    notify(`Etapa 3/5 — Mapeando substâncias e normalizando ${rawJson.length} apresentações…`, 'info');
    if (btnElement) btnElement.innerHTML =
        `<i data-lucide="loader-2" class="w-4 h-4 animate-spin text-white"></i> Mapeando substâncias…`;

    const validRows = transformRows(rawJson);
    if (!validRows.length) throw new Error(
        'Nenhum medicamento passou pela validação mínima ' +
        '(requer Substância + Registro ANVISA ou EAN).'
    );

    // Adiciona campo ai_extraction: null a cada doc (será preenchido pelo passo IA)
    validRows.forEach(row => {
        row.data.ai_extraction = null;
    });

    // Conta itens flagados para IA
    const aiRequiredCount = validRows.filter(r => r.data.ai_required).length;
    const compoundCount   = validRows.filter(r => r.data.is_compound).length;
    console.log(`[ETL:1] Transform: ${validRows.length} válidos — ${aiRequiredCount} flagados IA, ${compoundCount} compostos`);
    notify(`Etapa 3/5 — ${validRows.length} mapeados (${aiRequiredCount} flagados para IA)`, 'info');

    // ── [2] Criar versão (INATIVA) em catalog_versions ───────────────────
    notify('Etapa 4/5 — Criando nova versão do catálogo…', 'info');

    // Descobre a versão mais recente para auto-incremento
    let currentVersion = 0;
    try {
        const versionsCol = collection(db, 'catalog_versions');
        const vq = query(versionsCol, orderBy('version', 'desc'), limit(1));
        const vSnap = await getDocs(vq);
        if (!vSnap.empty) {
            currentVersion = vSnap.docs[0].data().version || 0;
        }
    } catch (_) { /* primeira versão */ }

    const newVersion = currentVersion + 1;
    const versionId = `cmed_v${newVersion}_${Date.now()}`;

    // Cria o doc de metadados da versão
    const versionDocRef = docFn(db, 'catalog_versions', versionId);
    await setDoc(versionDocRef, {
        status:                 'inactive',
        version:                newVersion,
        source_file:            file.name,
        row_count:              validRows.length,
        etl_run_id:             runId,
        raw_storage_path:       backupResult?.storagePath || null,
        raw_download_url:       backupResult?.downloadUrl || null,
        created_at:             new Date(),
        activated_at:           null,
        ai_extraction_status:   'pending',
        ai_extraction_progress: { total: validRows.length, processed: 0, below_threshold: 0 },
        ai_required_count:      aiRequiredCount,
        compound_count:         compoundCount,
    });
    console.log(`[ETL:2] Versão ${versionId} (v${newVersion}) criada como INATIVA`);

    // ── [3] Load — escreve na subcoleção medications ─────────────────────
    notify(`Etapa 5/5 — Gravando ${validRows.length} medicamentos (v${newVersion})…`, 'info');
    const totalSaved = await loadToFirestore(validRows, btnElement, runId, versionId, firestoreFns);

    // Actualiza contagem real no doc de versão
    try {
        await updateDoc(versionDocRef, { row_count: totalSaved });
    } catch (_) { /* não crítico */ }

    // ── [4] Registar versão em official_table_versions ─────────────────
    // Permite que o CMED apareça no grid "Arquivos Mapeados no Sistema"
    try {
        const officialRef = collection(db, 'official_table_versions');
        await addDoc(officialRef, {
            type:         'cmed',
            url:          backupResult?.downloadUrl || '',
            storagePath:  backupResult?.storagePath || '',
            updatedAt:    new Date(),
            version:      newVersion,
            row_count:    totalSaved,
            source_file:  file.name,
            etl_run_id:   runId,
            catalog_version_id: versionId,
        });
        console.log(`[ETL:4] Versão CMED v${newVersion} registada em official_table_versions`);
    } catch (err) {
        console.warn('[ETL:4] Falha ao registar em official_table_versions (não crítico):', err.message);
    }

    console.timeEnd('[ETL] Total');
    notify(
        `✅ Versão ${newVersion} criada com ${totalSaved} medicamentos (INATIVA). ` +
        `Active-a no painel para que o sistema a utilize.`,
        'success'
    );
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
        status:       'active',
        activated_at: serverTimestamp(),
    });

    // Actualiza ponteiro singleton
    await setDoc(doc(db, 'system_config', 'active_catalog_version'), {
        version_id:     versionId,
        version_number: newVersionNumber,
        updated_at:     serverTimestamp(),
        updated_by:     userId,
    });

    console.log(`[Catalog] Versão ${versionId} (v${newVersionNumber}) ACTIVADA. Anterior: ${previousVersionId}`);
    return { previousVersionId, newVersion: newVersionNumber };
}

/**
 * Lista todas as versões do catálogo CMED ordenadas por versão descendente.
 * @returns {Promise<Array<{ id: string, ...data }>>}
 */
export async function listCatalogVersions() {
    const { collection, query, orderBy, getDocs }
        = await import('https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js');

    const versionsRef = collection(db, 'catalog_versions');
    const q = query(versionsRef, orderBy('version', 'desc'));
    const snap = await getDocs(q);

    return snap.docs.map(d => ({ id: d.id, ...d.data() }));
}
