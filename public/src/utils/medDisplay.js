// src/utils/medDisplay.js
// Como a medicação escolhida na busca aparece na receita: três níveis de texto
//   1) nome comercial + concentração (pt-BR)   [apresentação em itálico, menor]
//   2) substâncias com suas concentrações       (menor)
//   3) posologia
// O item da receita guarda uma cópia (`display`) feita na hora da prescrição, para que receitas antigas
// não mudem se o catálogo for atualizado. Funções puras, sem DOM.

import { humanizePresentation } from './presentationText.js';
import { formatMedicalName, formatBrandName } from './medicalName.js';

const clean = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();

/** Chave para comparar nomes: minúsculas, sem acento, sem espaços duplicados. */
export const normalizeKey = (s) => clean(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

/** "0.50" → "0,5"; "3.0" → "3"; "1.000" e "1.000.000" (milhar) ficam como estão. */
function formatNumber(m) {
    if (/^\d+$/.test(m)) return m;
    const seps = m.match(/[.,]/g) || [];
    // vários separadores: milhar (1.000.000) ou milhar + decimal (1.000,5)
    if (seps.length > 1) {
        const lastSep = m.lastIndexOf(',') > m.lastIndexOf('.') ? ',' : '.';
        const dec = seps.filter(x => x === lastSep).length === 1 && m.split(lastSep)[1].length !== 3;
        if (dec) {
            const [intPart, frac] = [m.slice(0, m.lastIndexOf(lastSep)), m.slice(m.lastIndexOf(lastSep) + 1)];
            const f = frac.replace(/0+$/, '');
            return intPart.replace(/[.,]/g, '.') + (f ? ',' + f : '');
        }
        return m.replace(/,/g, '.');
    }
    const sep = seps[0];
    const [intPart, frac] = m.split(sep);
    // "1.000" / "10.000" (ponto + 3 dígitos, inteiro diferente de 0): milhar; "0.125" é decimal
    if (sep === '.' && frac.length === 3 && intPart !== '0' && intPart.length <= 3) return `${intPart}.${frac}`;
    const f = frac.replace(/0+$/, '');
    return f ? `${intPart},${f}` : intPart;
}

/**
 * Concentração no padrão brasileiro: vírgula decimal, sem zeros à direita, espaço entre número e unidade.
 *   "3.0mg/g + 1.0mg/g" → "3 mg/g + 1 mg/g";  "0.125mg/mL" → "0,125 mg/mL";  "250mg/5mL" → "250 mg/5 mL"
 */
export function formatConcentration(text) {
    let t = clean(text);
    if (!t) return '';
    t = t.replace(/\d+(?:[.,]\d+)*/g, formatNumber);
    t = t.replace(/(\d)\s*([A-Za-zµμ])/g, '$1 $2');
    t = t.replace(/\s*\+\s*/g, ' + ');
    return clean(t);
}

/**
 * Monta `display` a partir de um documento de medicamento (catálogo global, catálogo local ou favorito).
 * @returns {{ brand: string|null, generic: string, concentration: string, presentation: string, form: string,
 *             substances: Array<{ name: string, dosage: string|null }>, volume: string, packaging: string } | null}
 */
export function buildMedDisplay(v) {
    if (!v) return null;
    const generic = clean(v.name);
    const trade = clean(v.trade_name || v.brandName);
    const brand = trade && normalizeKey(trade) !== normalizeKey(generic) ? trade : null;
    const concentration = formatConcentration(v.concentration);
    const form = clean(v.form);

    let substances = [];
    if (Array.isArray(v.substances_detailed) && v.substances_detailed.length) {
        substances = v.substances_detailed.map(s => ({ name: clean(s?.name), dosage: formatConcentration(s?.dosage) || null }));
    } else if (Array.isArray(v.ingredients) && v.ingredients.length) {
        substances = v.ingredients.map(i => ({ name: clean(i?.name), dosage: formatConcentration([i?.conc, i?.unit].filter(Boolean).join(' ')) || null }));
    } else if (generic) {
        substances = [{ name: generic, dosage: null }];
    }
    substances = substances.filter(s => s.name);
    // uma só substância e nenhuma concentração separada: a concentração do produto é a dela
    if (substances.length === 1 && !substances[0].dosage && concentration) substances[0].dosage = concentration;

    const presentation = clean(v.presentation) || [form, clean(v.unit_volume)].filter(Boolean).join(', ');
    if (!generic && !brand) return null;
    // Embalagem (para calcular o Total): volume por unidade e recipientes, como vêm do catálogo
    const volume = clean(v.unit_volume);
    const packaging = Array.isArray(v.packaging_expanded) ? v.packaging_expanded.join('|') : clean(v.packaging_expanded);
    return { brand, generic, concentration, presentation, form, substances, volume, packaging };
}

const joinSubstances = (list) => list.map(s => (s.dosage ? `${s.name} ${s.dosage}` : s.name)).join(' + ');

/**
 * Layout do nome da medicação na RECEITA e na tela (lista de itens e cartão de seleção): "Donaren 50 mg" (concentração
 * junto do nome), só a forma da apresentação ("Comprimido revestido"; em líquidos e semissólidos, com o volume) e a
 * substância sem repetir a concentração. Uma só definição para tela e impressão ficarem iguais.
 */
export const NOME_RECEITA = { packaging: false, concentrationInTitle: true };

/**
 * Os três textos de nome da medicação, prontos para a tela e a impressão.
 *   title: "Tobradex" (a concentração só fica no título quando não há linha de substâncias com concentração;
 *          sem nome comercial, é a substância com a concentração)
 *   presentation: "Pomada Oftálmica, Bisnaga 3,5 g" (vai em itálico, menor)
 *   substances: "Tobramicina 3 mg/g + Dexametasona 1 mg/g" (só quando há nome comercial)
 * Sem `display` (item digitado à mão ou antigo), usa o nome salvo.
 * Opções da receita impressa: `packaging: false` (a apresentação traz só a forma, sem recipiente nem quantidade por embalagem) e
 * `concentrationInTitle: true` (nome comercial com uma só substância: "Donaren 50 mg", e a substância sem concentração abaixo).
 */
export function medDisplayLines(display, fallbackName = '', { packaging = true, concentrationInTitle = false } = {}) {
    if (!display || (!display.brand && !display.generic)) return { title: clean(fallbackName), presentation: '', substances: '' };
    // Nomes gravados no catálogo vêm com "De", "Xr"...: padroniza na exibição (só nomes; concentrações ficam como estão)
    const nome = formatMedicalName;
    const brandName = display.brand ? formatBrandName(display.brand) : display.brand;   // marca: conservador (respeita grafia gravada)
    const genericName = display.generic ? nome(display.generic) : display.generic;
    const subs = (display.substances || []).map(s => ({ ...s, name: nome(s.name) }));
    let title;
    // Receita impressa, nome comercial com UMA substância: "Donaren 50 mg" (concentração junto do nome, mesma formatação)
    // e a linha de baixo só com a substância, sem repetir a concentração. Associações mantêm a dose de cada substância.
    if (concentrationInTitle && brandName && subs.length === 1) {
        const conc = display.concentration || subs[0].dosage;
        return {
            title: [brandName, conc].filter(Boolean).join(' '),
            presentation: humanizePresentation(display.presentation, { packaging }),
            substances: subs[0].name,
        };
    }
    if (brandName) {
        // Com linha de formulação (todas as substâncias com concentração), a concentração sai do título: mais limpo
        const formulationShown = subs.length > 0 && subs.every(s => s.dosage);
        title = formulationShown ? brandName : [brandName, display.concentration].filter(Boolean).join(' ');
    } else if (subs.length >= 2 && subs.every(s => s.dosage)) {
        title = joinSubstances(subs);   // genérico composto: cada substância com a sua concentração
    } else {
        title = [genericName, display.concentration].filter(Boolean).join(' ');
    }
    const substances = brandName && subs.length ? joinSubstances(subs) : '';
    return { title, presentation: humanizePresentation(display.presentation, { packaging }), substances };
}

/** Princípios ativos (chaves normalizadas, sem repetição), para avisar duplicidade na receita. */
export function activeIngredientKeys(display) {
    if (!display) return [];
    const names = (display.substances || []).map(s => s.name);
    if (!names.length && display.generic) names.push(display.generic);
    return [...new Set(names.map(normalizeKey).filter(Boolean))];
}

/**
 * Itens da receita que já têm algum dos princípios ativos de `display`.
 * @returns {Array<{ index: number, name: string, shared: string[] }>}
 */
export function findSharedIngredients(display, items = []) {
    const mine = activeIngredientKeys(display);
    if (!mine.length) return [];
    const out = [];
    items.forEach((it, index) => {
        if (!it || it.isObs) return;
        const shared = activeIngredientKeys(it.display).filter(k => mine.includes(k));
        if (shared.length) out.push({ index, name: it.name, shared });
    });
    return out;
}
