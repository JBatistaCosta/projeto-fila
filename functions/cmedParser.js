// functions/cmedParser.js
//
// Parser da string `cmed.presentation` ANVISA/CMED → objeto estruturado.
//
// Pipeline:
//   1. Normaliza string (uppercase, dedupe spaces, remove parênteses).
//   2. Extrai concentração do prefixo (regex `^[\d.,]+\s*<unidade>`).
//   3. Extrai quantidade do sufixo (regex `X\s+<n>\s*<unidade>?$`).
//   4. Tokeniza o miolo.
//   5. Aplica matchers em camadas (compostos primeiro, isolados depois):
//      a) FORM_MOD_COMPOUND       (ex.: CAP DURA, COM REV)
//      b) FORM_ROUTE_COMPOUND     (ex.: SOL INJ, POM OFT)
//      c) FORM_MODIFIER_COMPOUND  (ex.: LIB PROL, LIB RETARD)
//      d) MATERIAL_COMPOUND       (ex.: PVC/PVDC, AL/AL)
//      e) ACCESSORIES_COMPOUND    (ex.: SIST FECH, CAM EXP)
//      f) Tokens isolados (FORM_BASE, FORM_MODIFIER, ROUTE_COARSE, ROUTE_SPECIFIC,
//         PACKAGING_OUTER, PACKAGING_PRIMARY, MATERIAL, CONTAINER_COLOR,
//         ACCESSORIES, IGNORE_TOKENS)
//   6. Aplica defaults de via por forma quando route ficar null.
//   7. Computa flags derivadas (photosensitive, requires_preparation, single_dose).
//   8. Coleta tokens não reconhecidos para telemetria.
//   9. Calcula confidence = tokens reconhecidos / total tokens.

'use strict';

const dict = require('./cmedDictionaries.js');

const DICT_VERSION = dict.DICT_VERSION;

// ── Regex de prefixo de concentração ─────────────────────────────────────────
// Captura: número + opcional unidade composta (mg/mL, mcg, mg/g, UI/mL, etc.)
const CONCENTRATION_RE =
    /^([\d.,]+(?:\s*[\d.,]+)?)\s*(mg\/m[lL]|mcg\/m[lL]|m[lL]\/mg|mg\/g|mcg\/g|ui\/m[lL]|ui\/g|mmol\/m[lL]|meq\/m[lL]|mg|mcg|m[lL]|g|kg|ui|u|mmol|meq|%)\s*/i;

// ── Regex de sufixo de quantidade "X N [unidade]" ────────────────────────────
const QUANTITY_RE =
    /\s+x\s+([\d.,]+)\s*(m[lL]|g|kg|mg|mcg|ui|comprimidos?|cápsulas?|doses?)?\s*$/i;

// ── Normalização de string ───────────────────────────────────────────────────
function normalize(s) {
    if (!s || typeof s !== 'string') return '';
    return s
        .replace(/[()]/g, ' ')
        // ponto de abreviação some ("Sol. Inj." -> "SOL INJ"); decimais ("0.8") ficam, pois o ponto vem depois de dígito
        .replace(/(?<=[A-Za-zÀ-ÿ])\./g, '')
        .replace(/\s+/g, ' ')
        .trim()
        .toUpperCase();
}

// ── Tokenizer simples (split por espaço, mas mantém compostos com /) ────────
function tokenize(s) {
    if (!s) return [];
    return s.split(/\s+/).filter(t => t.length > 0);
}

// ── Tenta consumir N tokens consecutivos como composto ───────────────────────
function tryMatchCompound(tokens, idx, dictObj) {
    for (let len = 4; len >= 2; len--) {
        if (idx + len > tokens.length) continue;
        const candidate = tokens.slice(idx, idx + len).join(' ');
        if (Object.prototype.hasOwnProperty.call(dictObj, candidate)) {
            return { len, value: dictObj[candidate] };
        }
    }
    return null;
}

// ── Parser principal ─────────────────────────────────────────────────────────
function parsePresentation(rawStr) {
    const parsed = {
        form_base:        null,
        form_modifiers:   [],
        implicit_route:   null,
        route_source:     null,
        specific_routes:  [],
        packaging: {
            outer:        null,            // mais externo (primeiro detectado)
            outer_stack:  [],              // hierarquia completa de embalagem externa
            primary:      null,            // dose-unitária (último detectado)
            primary_stack: [],             // hierarquia de recipientes primários
            material:     null,
            material_compound: null,
            material_secondary: null,
            acronyms:     [],
        },
        container_color:  null,
        unit_volume:      null,
        unit_quantity:    null,
        accessories:      [],
        flags: {
            photosensitive:        false,
            requires_preparation:  false,
            single_dose:           false,
        },
        extraction: {
            method:        'regex',
            version:       DICT_VERSION,
            confidence:    0,
            extracted_at:  null,
            provider:      null,
            run_id:        null,
        },
        manual_overrides: {},
        _unknown_tokens:  [],   // populado para telemetria; removido antes de persistir
    };

    if (!rawStr || typeof rawStr !== 'string') {
        parsed.extraction.confidence = 0;
        return parsed;
    }

    let working = normalize(rawStr);

    // 1. Extrai sufixo "X N <unit>"
    const qtyMatch = working.match(QUANTITY_RE);
    if (qtyMatch) {
        const qty = parseFloat(qtyMatch[1].replace(',', '.'));
        const unit = (qtyMatch[2] || '').toLowerCase();
        // Diferencia volume unitário (vem com mL/g) de quantidade de unidades
        if (unit && /^(m[lL]|g|kg|mg|mcg)$/i.test(unit)) {
            parsed.unit_volume = { value: qty, unit: unit.toLowerCase().replace(/^ml$/, 'mL') };
        } else {
            parsed.unit_quantity = { value: qty, unit: unit || 'unidades' };
        }
        working = working.slice(0, qtyMatch.index).trim();
    }

    // 2. Extrai prefixo de concentração (já existe em cmed.concentration mas
    //    queremos saber quanto foi reconhecido)
    let concentrationRecognized = false;
    const concMatch = working.match(CONCENTRATION_RE);
    if (concMatch) {
        concentrationRecognized = true;
        working = working.slice(concMatch[0].length).trim();
    }

    // 3. Tokeniza o miolo
    const tokens = tokenize(working);
    let recognized = (concentrationRecognized ? 1 : 0) + (qtyMatch ? 1 : 0);
    const total = tokens.length + (concentrationRecognized ? 1 : 0) + (qtyMatch ? 1 : 0);

    // 4. Aplica matchers em camadas
    let i = 0;
    while (i < tokens.length) {
        const tok = tokens[i];

        // Ignora separadores e unidades
        if (dict.IGNORE_TOKENS.has(tok)) {
            recognized++;
            i++;
            continue;
        }

        // 4a. Forma + modificador composto (CAP DURA, COM REV, etc.)
        let m = tryMatchCompound(tokens, i, dict.FORM_MOD_COMPOUND);
        if (m) {
            if (m.value.form_base && !parsed.form_base) parsed.form_base = m.value.form_base;
            if (m.value.form_modifiers) {
                for (const mod of m.value.form_modifiers) {
                    if (!parsed.form_modifiers.includes(mod)) parsed.form_modifiers.push(mod);
                }
            }
            if (m.value.implicit_route && !parsed.implicit_route) {
                parsed.implicit_route = m.value.implicit_route;
                parsed.route_source = 'explicit';
            }
            recognized += m.len;
            i += m.len;
            continue;
        }

        // 4b. Forma + via composta (SOL OR, POM OFT, etc.)
        m = tryMatchCompound(tokens, i, dict.FORM_ROUTE_COMPOUND);
        if (m) {
            if (m.value.form_base && !parsed.form_base) parsed.form_base = m.value.form_base;
            if (m.value.implicit_route && !parsed.implicit_route) {
                parsed.implicit_route = m.value.implicit_route;
                parsed.route_source = 'explicit';
            }
            if (m.value.modifier && !parsed.form_modifiers.includes(m.value.modifier)) {
                parsed.form_modifiers.push(m.value.modifier);
            }
            recognized += m.len;
            i += m.len;
            continue;
        }

        // 4c. Modificador de forma composto (LIB PROL, LIB RETARD, etc.)
        m = tryMatchCompound(tokens, i, dict.FORM_MODIFIER_COMPOUND);
        if (m) {
            if (m.value !== '__route_modifier' && !parsed.form_modifiers.includes(m.value)) {
                parsed.form_modifiers.push(m.value);
            }
            recognized += m.len;
            i += m.len;
            continue;
        }

        // 4d. Material composto (PVC/PVDC, AL/AL)
        m = tryMatchCompound(tokens, i, dict.MATERIAL_COMPOUND);
        if (m) {
            parsed.packaging.material_compound = m.value;
            recognized += m.len;
            i += m.len;
            continue;
        }

        // 4e. Acessório composto (SIST FECH, CAM EXP)
        m = tryMatchCompound(tokens, i, dict.ACCESSORIES_COMPOUND);
        if (m) {
            if (!parsed.accessories.includes(m.value)) parsed.accessories.push(m.value);
            recognized += m.len;
            i += m.len;
            continue;
        }

        // 4f. Tokens isolados — match único em cada dicionário, primeira vitória
        if (dict.FORM_BASE[tok] && !parsed.form_base) {
            parsed.form_base = dict.FORM_BASE[tok];
            recognized++; i++; continue;
        }
        if (dict.FORM_MODIFIER[tok]) {
            const mod = dict.FORM_MODIFIER[tok];
            if (!parsed.form_modifiers.includes(mod)) parsed.form_modifiers.push(mod);
            recognized++; i++; continue;
        }
        if (dict.ROUTE_COARSE[tok] && !parsed.implicit_route) {
            parsed.implicit_route = dict.ROUTE_COARSE[tok];
            parsed.route_source = 'explicit';
            recognized++; i++; continue;
        }
        if (dict.ROUTE_SPECIFIC[tok]) {
            for (const sr of dict.ROUTE_SPECIFIC[tok]) {
                if (!parsed.specific_routes.includes(sr)) parsed.specific_routes.push(sr);
            }
            recognized++; i++; continue;
        }
        // Materiais compostos como token único (PVC/PVDC, AL/AL etc.)
        if (dict.MATERIAL_COMPOUND[tok]) {
            parsed.packaging.material_compound = dict.MATERIAL_COMPOUND[tok];
            parsed.packaging.acronyms.push(tok);
            recognized++; i++; continue;
        }
        if (dict.PACKAGING_OUTER[tok]) {
            const v = dict.PACKAGING_OUTER[tok];
            if (!parsed.packaging.outer) parsed.packaging.outer = v;
            if (!parsed.packaging.outer_stack.includes(v)) parsed.packaging.outer_stack.push(v);
            parsed.packaging.acronyms.push(tok);
            recognized++; i++; continue;
        }
        if (dict.PACKAGING_PRIMARY[tok]) {
            const v = dict.PACKAGING_PRIMARY[tok];
            // Acumula todos detectados; o "primary" exibido = último (mais interno/dose-unitária)
            if (!parsed.packaging.primary_stack.includes(v)) parsed.packaging.primary_stack.push(v);
            parsed.packaging.primary = v;
            parsed.packaging.acronyms.push(tok);
            recognized++; i++; continue;
        }
        if (dict.MATERIAL[tok]) {
            const mat = dict.MATERIAL[tok];
            if (!parsed.packaging.material) {
                parsed.packaging.material = mat;
            } else if (!parsed.packaging.material_secondary) {
                parsed.packaging.material_secondary = mat;
            }
            parsed.packaging.acronyms.push(tok);
            recognized++; i++; continue;
        }
        if (dict.CONTAINER_COLOR[tok] && !parsed.container_color) {
            parsed.container_color = dict.CONTAINER_COLOR[tok];
            recognized++; i++; continue;
        }
        if (dict.ACCESSORIES[tok]) {
            const acc = dict.ACCESSORIES[tok];
            if (!parsed.accessories.includes(acc)) parsed.accessories.push(acc);
            recognized++; i++; continue;
        }

        // Token não reconhecido → telemetria (mas só se não for puramente numérico ou fragmento)
        if (!/^[\d.,]+$/.test(tok) && tok.length > 1) {
            parsed._unknown_tokens.push(tok.toLowerCase());
        } else {
            // Numéricos/fragmentos curtos: ignora silenciosamente
            recognized++;
        }
        i++;
    }

    // 5a. Override semântico: Orodispersível é sempre sólido (comprimido).
    //     Se form_base foi capturado como Aerossol/Spray/Solução/etc. por erro
    //     de ordem de tokens mas o modificador diz Orodispersível, corrige.
    const LIQUID_BASES = new Set(['Aerossol', 'Spray', 'Solução', 'Suspensão', 'Emulsão', 'Xarope', 'Gel', 'Loção', 'Espuma', 'Elixir']);
    if (parsed.form_modifiers.includes('Orodispersível') &&
        (parsed.form_base == null || LIQUID_BASES.has(parsed.form_base))) {
        parsed.form_base = 'Comprimido';
    }

    // 5b. Default de via por forma quando vazia
    if (!parsed.implicit_route && parsed.form_base) {
        const defaultRoute = dict.ROUTE_DEFAULTS_BY_FORM[parsed.form_base];
        if (defaultRoute) {
            parsed.implicit_route = defaultRoute;
            parsed.route_source = 'default_by_form';
        }
    }

    // 6. Flags derivadas
    if (parsed.container_color && dict.PHOTOSENSITIVE_COLORS.has(parsed.container_color)) {
        parsed.flags.photosensitive = true;
    }
    for (const mod of parsed.form_modifiers) {
        if (dict.PREPARATION_MODIFIERS.has(mod)) {
            parsed.flags.requires_preparation = true;
            break;
        }
    }
    if (parsed.packaging.primary === 'Ampola' &&
        parsed.unit_volume && parsed.unit_volume.value < 10) {
        parsed.flags.single_dose = true;
    }

    // 7. Confidence
    parsed.extraction.confidence = total > 0
        ? Math.min(1, recognized / total)
        : 0;

    return parsed;
}

module.exports = {
    parsePresentation,
    normalize,
    tokenize,
    DICT_VERSION,
};
