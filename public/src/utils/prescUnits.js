// src/utils/prescUnits.js
// Unidades do campo "Total" da receita: lista, inferência a partir do catálogo,
// composição ("2 comprimidos") e leitura do texto de volta em quantidade + unidade.

export const PRESC_UNITS = [
    { value: '',              label: '— sem unidade —',  plural: '' },
    { value: 'embalagem',     label: 'embalagem',        plural: 'embalagens' },
    { value: 'comprimido',    label: 'comprimido',       plural: 'comprimidos' },
    { value: 'cápsula',       label: 'cápsula',          plural: 'cápsulas' },
    { value: 'ampola',        label: 'ampola',           plural: 'ampolas' },
    { value: 'frasco-ampola', label: 'frasco-ampola',    plural: 'frascos-ampola' },
    { value: 'frasco',        label: 'frasco',           plural: 'frascos' },
    { value: 'bisnaga',       label: 'bisnaga',          plural: 'bisnagas' },
    { value: 'sachê',         label: 'sachê',            plural: 'sachês' },
    { value: 'seringa',       label: 'seringa',          plural: 'seringas' },
    { value: 'adesivo',       label: 'adesivo',          plural: 'adesivos' },
    { value: 'supositório',   label: 'supositório',      plural: 'supositórios' },
    { value: 'mL',            label: 'mL',               plural: 'mL' },
    { value: 'g',             label: 'g',                plural: 'g' },
];

const norm = (s) => (s ?? '').toString().normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();

// Recipientes internos da embalagem (nome expandido ou sigla CMED, sem acento, minúsculos).
// Caixa/cartucho/bolsa e siglas desconhecidas (AL, PLAS, INC...) são só invólucro: não definem a unidade.
const INNER_CONTAINERS = {
    'blister': 'blister',          'bl': 'blister',
    'ampola': 'ampola',            'amp': 'ampola',
    'frasco-ampola': 'frasco-ampola', 'frasco ampola': 'frasco-ampola', 'fa': 'frasco-ampola',
    'frasco': 'frasco',            'fr': 'frasco',
    'bisnaga': 'bisnaga',          'bis': 'bisnaga', 'bisc': 'bisnaga', 'tubo': 'bisnaga', 'tub': 'bisnaga', 'tb': 'bisnaga',
    'seringa': 'seringa',          'ser': 'seringa',
    'sache': 'sachê',              'sach': 'sachê', 'envelope': 'sachê', 'env': 'sachê',
    'adesivo': 'adesivo',          'patch': 'adesivo',
};

// Forma farmacêutica → unidade (usada quando o catálogo não informa a embalagem)
function unitFromForm(form) {
    const f = norm(form);
    if (!f) return '';
    if (f.includes('comprimido') || f.includes('drage'))  return 'comprimido';
    if (f.includes('capsula'))                            return 'cápsula';
    if (f.includes('supositorio'))                        return 'supositório';
    if (f.includes('adesivo') || f.includes('patch'))     return 'adesivo';
    if (f.includes('frasco-ampola') || f.includes('frasco ampola')) return 'frasco-ampola';
    if (f.includes('seringa') || f.includes('caneta'))    return 'seringa';
    if (f.includes('injet') || f.includes('ampola'))      return 'ampola';
    if (f.includes('sache') || f.includes('granulado'))   return 'sachê';
    if (f.includes('bisnaga') || f.includes('pomada') || f.includes('gel') || f.includes('creme')) return 'bisnaga';
    if (f.includes('frasco') || f.includes('xarope') || f.includes('solucao') || f.includes('suspensao') ||
        f.includes('colirio') || f.includes('spray') || f.includes('aerossol') || f.includes('gotas')) return 'frasco';
    return '';
}

/**
 * Unidade sugerida para o campo Total.
 *
 * A embalagem da CMED vem do invólucro para o interior (ex.: CT, BL → caixa com blister).
 * Vale o recipiente mais interno que identifica a unidade: BL → comprimido (ou cápsula, pela forma),
 * AMP → ampola, FR → frasco... Se só houver caixa/invólucro, sugere "embalagem".
 * Sem informação de embalagem, usa a forma farmacêutica.
 *
 * @param {string|string[]} packaging  lista (ou texto separado por "|") de `packaging_expanded`
 * @param {string} form                forma farmacêutica
 * @returns {string} valor de PRESC_UNITS
 */
export function inferPrescUnit(packaging = '', form = '') {
    const list = (Array.isArray(packaging) ? packaging : String(packaging ?? '').split('|'))
        .map(norm).filter(Boolean);

    if (list.length === 0) return unitFromForm(form) || 'embalagem';

    for (let i = list.length - 1; i >= 0; i--) {
        const kind = INNER_CONTAINERS[list[i]];
        if (!kind) continue;
        if (kind === 'blister') return unitFromForm(form) === 'cápsula' ? 'cápsula' : 'comprimido';
        return kind;
    }
    return 'embalagem';
}

/** Compõe a string final do total: "2 comprimidos", "1 embalagem", "30 mL" */
export function composeTotalString(qty, unitValue) {
    const q = (qty || '').trim();
    const u = (unitValue || '').trim();
    if (!q && !u) return '';
    if (!u)       return q;
    if (!q)       return u;
    const qNum = parseFloat(q.replace(',', '.'));
    const unitObj = PRESC_UNITS.find(x => x.value === u);
    const uStr = unitObj && !isNaN(qNum) && qNum > 1 ? unitObj.plural : u;
    return `${q} ${uStr}`;
}

/** Parseia "2 comprimidos" → { qty: '2', unit: 'comprimido' } */
export function parseTotalString(text) {
    const t = (text || '').trim();
    const m = t.match(/^(.+?)\s+([a-záéíóúàâêôãõçüA-Za-z-]+(?:\/[a-záA-Z]+)?)$/);
    if (!m) return { qty: t, unit: '' };
    const unitText = m[2].toLowerCase();
    const unitObj = PRESC_UNITS.find(u =>
        u.value.toLowerCase() === unitText || u.plural.toLowerCase() === unitText ||
        (u.value  && unitText.startsWith(u.value.toLowerCase())) ||
        (u.plural && unitText.startsWith(u.plural.toLowerCase()))
    );
    return { qty: m[1], unit: unitObj ? unitObj.value : '' };
}
