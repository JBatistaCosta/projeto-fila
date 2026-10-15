// src/utils/presentationText.js
// Apresentação do catálogo (abreviações da tabela de preços, ex.: "0,5 Mg/ml Xpe CT FR Vd Amb X 60 mL + Ser Dos")
// em texto legível para a receita: "Xarope, frasco de vidro âmbar de 60 mL, com seringa dosadora".
// Usa o parser da CMED que já existe no front. Nada é inventado: se o parser não reconhece a forma
// farmacêutica, o texto original é devolvido (só com espaços limpos). Função pura, sem DOM.
import { parsePresentation } from './presentationParser.js';
import { ROUTE_DEFAULTS_BY_FORM } from './cmedDictionaries.js';

const clean = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();
const lower = (s) => clean(s).toLowerCase();


// Formas femininas (a via concorda: "Pomada oftálmica", mas "Creme cutâneo", "Spray inalatório")
const FEMININE = new Set(['Solução', 'Suspensão', 'Emulsão', 'Pomada', 'Loção', 'Espuma', 'Pastilha', 'Cápsula', 'Drágea', 'Goma', 'Pasta', 'Tintura', 'Esponja', 'Geleia']);
const MASCULINE_ROUTE = { 'cutânea': 'cutâneo', 'oftálmica': 'oftálmico', 'otológica': 'otológico', 'tópica': 'tópico', 'inalatória': 'inalatório', 'subcutânea': 'subcutâneo' };
// Nestas formas a via não acrescenta nada (o próprio nome já diz: xampu, esmalte, adesivo...)
const NO_ROUTE_TEXT = new Set(['Colutório', 'Xampu', 'Sabonete', 'Esmalte', 'Adesivo', 'Implante', 'Dispositivo intrauterino', 'Emplastro', 'Sistema transdérmico', 'Curativo', 'Esponja', 'Goma', 'Filme', 'Pastilha']);
// Cara de abreviação crua da CMED (embalagem/quantidade): CT, BL, FR, AMB, "X 30"...
const CMED_CRU = /\b(?:CT|CX|BL|FR|FA|BG|ENV|STR|AMB|OPC|TRANS|INC|PLAS|VD|AL)\b|\bX\s*\d/i;
const agreeRoute = (route, form) => (FEMININE.has(form) ? route : (MASCULINE_ROUTE[route] || route));

/**
 * @param {string} raw
 * @param {{ packaging?: boolean }} [opts]  `packaging: false` (receita): só a forma ("Comprimido revestido") e, em líquidos
 *   e semissólidos, o volume/peso do conteúdo ("Xarope, 60 mL", "Pomada oftálmica, 3,5 g"); sem o recipiente nem a
 *   quantidade por embalagem ("cartela com 60") e sem acessórios.
 */
export function humanizePresentation(raw, { packaging = true } = {}) {
    const text = clean(raw);
    if (!text) return '';
    let p;
    try { p = parsePresentation(text); } catch { return text; }
    if (!p || !p.form_base) {
        // Texto já legível (catálogo local, favoritos: "Pomada Oftálmica, Bisnaga 3,5 g") vale como veio.
        // Na receita, abreviação crua da CMED sem forma reconhecida ("Cx FR Vd Amb X 5 mL") não aparece:
        // só o que dá para afirmar (injetável).
        if (!packaging && CMED_CRU.test(text)) return p && lower(p.implicit_route) === 'injetável' ? 'Injetável' : '';
        return text;
    }

    // 1) forma: "Comprimido revestido", "Pomada oftálmica", "Creme", "Spray inalatório"
    const formParts = [p.form_base, ...(p.form_modifiers || []).map(lower)];
    const route = lower(p.implicit_route);
    const defaultRoute = lower(ROUTE_DEFAULTS_BY_FORM[p.form_base]);
    // a via só entra quando acrescenta: não é oral, não é a via natural da forma ("Creme" já é cutâneo) nem está
    // implícita no nome da forma
    if (p.route_source === 'explicit' && route && route !== 'oral' && route !== defaultRoute
        && !NO_ROUTE_TEXT.has(p.form_base) && !formParts.some(f => lower(f) === route)) {
        formParts.push(agreeRoute(route, p.form_base));
    }
    const form = formParts.join(' ');

    // 2) recipiente: "frasco de vidro âmbar de 60 mL" / "cartela com 20" / "bisnaga de alumínio de 3,5 g"
    const hasSyringe = (p.packaging.acronyms || []).includes('SER') || (p.packaging.primary_stack || []).includes('Seringa');
    const primaries = (p.packaging.primary_stack || []).filter(x => x !== 'Seringa');
    const blister = (p.packaging.outer_stack || []).includes('Blister');
    const container = blister ? 'cartela' : lower(primaries[0] || (hasSyringe ? '' : ''));

    let vol = p.unit_volume && p.unit_volume.value != null ? `${String(p.unit_volume.value).replace('.', ',')} ${p.unit_volume.unit}` : '';
    if (!vol) {
        const m = text.match(/\bX\s*(\d+(?:[.,]\d+)?)\s*(mL|ml|g|mg|L)\b/);
        if (m) vol = `${m[1]} ${m[2] === 'ml' ? 'mL' : m[2]}`;
    }
    // Receita: só a forma e, em líquidos e semissólidos, o volume/peso do conteúdo ("Xarope, 60 mL"); sem recipiente,
    // quantidade por embalagem ("cartela com 60") nem acessórios
    if (!packaging) return [form, vol].filter(Boolean).join(', ');

    let pack = '';
    if (container) {
        pack = container;
        if (!blister) {
            const material = lower(p.packaging.material);
            if (material) pack += ` de ${material}`;
            const color = lower(p.container_color);
            if (color && color !== 'incolor') pack += ` ${color}`;
        }
        if (vol) pack += ` de ${vol}`;
        else if (p.unit_quantity && p.unit_quantity.value) pack += ` com ${p.unit_quantity.value}`;
    } else if (vol) {
        pack = vol;
    }

    // 3) acessórios: "com seringa dosadora"
    const acc = (p.accessories || []).map(lower);
    let extra = '';
    if (acc.includes('dosador') && hasSyringe) extra = 'com seringa dosadora';
    else if (acc.length) extra = `com ${acc.join(' e ')}`;
    else if (hasSyringe) extra = 'com seringa';

    return [form, pack, extra].filter(Boolean).join(', ');
}
