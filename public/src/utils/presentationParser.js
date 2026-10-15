// public/src/utils/presentationParser.js
//
// Espelho ESM read-only do parser backend (functions/cmedParser.js).
// Usado como fallback quando profile.cmed.parsed ainda não foi populado
// pelo ETL ou pelo reparse on-demand.
//
// ⚠️ MANTER EM SYNC com functions/cmedParser.js — mesma lógica e
//    dicionários, apenas sintaxe ESM. Telemetria de tokens desconhecidos
//    é omitida aqui (só o backend persiste em cmed_unknown_tokens).

import * as dict from './cmedDictionaries.js';

const CONCENTRATION_RE =
    /^([\d.,]+(?:\s*[\d.,]+)?)\s*(mg\/m[lL]|mcg\/m[lL]|m[lL]\/mg|mg\/g|mcg\/g|ui\/m[lL]|ui\/g|mmol\/m[lL]|meq\/m[lL]|mg|mcg|m[lL]|g|kg|ui|u|mmol|meq|%)\s*/i;

const QUANTITY_RE =
    /\s+x\s+([\d.,]+)\s*(m[lL]|g|kg|mg|mcg|ui|comprimidos?|cápsulas?|doses?)?\s*$/i;

function normalize(s) {
    if (!s || typeof s !== 'string') return '';
    // ponto de abreviação some ("Sol. Inj." -> "SOL INJ"); decimais ("0.8") ficam, pois o ponto vem depois de dígito
    return s.replace(/[()]/g, ' ').replace(/(?<=[A-Za-zÀ-ÿ])\./g, '').replace(/\s+/g, ' ').trim().toUpperCase();
}

function tokenize(s) {
    if (!s) return [];
    return s.split(/\s+/).filter(t => t.length > 0);
}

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

export function parsePresentation(rawStr) {
    const parsed = {
        form_base:        null,
        form_modifiers:   [],
        implicit_route:   null,
        route_source:     null,
        specific_routes:  [],
        packaging: {
            outer:        null,
            outer_stack:  [],
            primary:      null,
            primary_stack: [],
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
            method:        'regex_fallback',
            version:       dict.DICT_VERSION,
            confidence:    0,
            extracted_at:  null,
            provider:      null,
            run_id:        null,
        },
        manual_overrides: {},
    };

    if (!rawStr || typeof rawStr !== 'string') {
        return parsed;
    }

    let working = normalize(rawStr);
    let recognized = 0;
    let totalAdj = 0;

    const qtyMatch = working.match(QUANTITY_RE);
    if (qtyMatch) {
        const qty = parseFloat(qtyMatch[1].replace(',', '.'));
        const unit = (qtyMatch[2] || '').toLowerCase();
        if (unit && /^(m[lL]|g|kg|mg|mcg)$/i.test(unit)) {
            parsed.unit_volume = { value: qty, unit: unit.toLowerCase().replace(/^ml$/, 'mL') };
        } else {
            parsed.unit_quantity = { value: qty, unit: unit || 'unidades' };
        }
        working = working.slice(0, qtyMatch.index).trim();
        recognized++; totalAdj++;
    }

    const concMatch = working.match(CONCENTRATION_RE);
    if (concMatch) {
        recognized++; totalAdj++;
        working = working.slice(concMatch[0].length).trim();
    }

    const tokens = tokenize(working);
    const total = tokens.length + totalAdj;

    let i = 0;
    while (i < tokens.length) {
        const tok = tokens[i];

        if (dict.IGNORE_TOKENS.has(tok)) { recognized++; i++; continue; }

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
            recognized += m.len; i += m.len; continue;
        }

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
            recognized += m.len; i += m.len; continue;
        }

        m = tryMatchCompound(tokens, i, dict.FORM_MODIFIER_COMPOUND);
        if (m) {
            if (m.value !== '__route_modifier' && !parsed.form_modifiers.includes(m.value)) {
                parsed.form_modifiers.push(m.value);
            }
            recognized += m.len; i += m.len; continue;
        }

        m = tryMatchCompound(tokens, i, dict.MATERIAL_COMPOUND);
        if (m) {
            parsed.packaging.material_compound = m.value;
            recognized += m.len; i += m.len; continue;
        }

        m = tryMatchCompound(tokens, i, dict.ACCESSORIES_COMPOUND);
        if (m) {
            if (!parsed.accessories.includes(m.value)) parsed.accessories.push(m.value);
            recognized += m.len; i += m.len; continue;
        }

        if (dict.FORM_BASE[tok] && !parsed.form_base) { parsed.form_base = dict.FORM_BASE[tok]; recognized++; i++; continue; }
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
            if (!parsed.packaging.primary_stack.includes(v)) parsed.packaging.primary_stack.push(v);
            parsed.packaging.primary = v;
            parsed.packaging.acronyms.push(tok);
            recognized++; i++; continue;
        }
        if (dict.MATERIAL[tok]) {
            const mat = dict.MATERIAL[tok];
            if (!parsed.packaging.material) parsed.packaging.material = mat;
            else if (!parsed.packaging.material_secondary) parsed.packaging.material_secondary = mat;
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

        // Não reconhecido → segue sem telemetria (front é só fallback de exibição)
        if (/^[\d.,]+$/.test(tok) || tok.length <= 1) recognized++;
        i++;
    }

    const LIQUID_BASES = new Set(['Aerossol', 'Spray', 'Solução', 'Suspensão', 'Emulsão', 'Xarope', 'Gel', 'Loção', 'Espuma', 'Elixir']);
    if (parsed.form_modifiers.includes('Orodispersível') &&
        (parsed.form_base == null || LIQUID_BASES.has(parsed.form_base))) {
        parsed.form_base = 'Comprimido';
    }

    if (!parsed.implicit_route && parsed.form_base) {
        const defaultRoute = dict.ROUTE_DEFAULTS_BY_FORM[parsed.form_base];
        if (defaultRoute) {
            parsed.implicit_route = defaultRoute;
            parsed.route_source = 'default_by_form';
        }
    }

    if (parsed.container_color && dict.PHOTOSENSITIVE_COLORS.has(parsed.container_color)) {
        parsed.flags.photosensitive = true;
    }
    for (const mod of parsed.form_modifiers) {
        if (dict.PREPARATION_MODIFIERS.has(mod)) { parsed.flags.requires_preparation = true; break; }
    }
    if (parsed.packaging.primary === 'Ampola' &&
        parsed.unit_volume && parsed.unit_volume.value < 10) {
        parsed.flags.single_dose = true;
    }

    parsed.extraction.confidence = total > 0
        ? Math.min(1, recognized / total)
        : 0;

    return parsed;
}

/**
 * Aplica overrides manuais sobre o objeto parsed. Para cada path em
 * manual_overrides, substitui o valor no parsed retornado.
 */
export function applyOverrides(parsed) {
    if (!parsed || !parsed.manual_overrides) return parsed;
    const out = JSON.parse(JSON.stringify(parsed));
    for (const [path, info] of Object.entries(parsed.manual_overrides)) {
        const segments = path.split('.');
        let target = out;
        for (let i = 0; i < segments.length - 1; i++) {
            if (target[segments[i]] == null) target[segments[i]] = {};
            target = target[segments[i]];
        }
        target[segments[segments.length - 1]] = info.value;
    }
    return out;
}
