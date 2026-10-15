// src/utils/presentationText.js
// Apresentação do catálogo (abreviações da tabela de preços, ex.: "0,5 Mg/ml Xpe CT FR Vd Amb X 60 mL + Ser Dos")
// em texto legível para a receita: "Xarope, frasco de vidro âmbar de 60 mL, com seringa dosadora".
// Usa o parser da CMED que já existe no front. Nada é inventado: se o parser não reconhece a forma
// farmacêutica, o texto original é devolvido (só com espaços limpos). Função pura, sem DOM.
import { parsePresentation } from './presentationParser.js';

const clean = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();
const lower = (s) => clean(s).toLowerCase();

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
    if (!p || !p.form_base) return text;

    // 1) forma: "Comprimido revestido", "Pomada oftálmica", "Solução injetável"
    const formParts = [p.form_base, ...(p.form_modifiers || []).map(lower)];
    const route = lower(p.implicit_route);
    if (p.route_source === 'explicit' && route && route !== 'oral' && !formParts.some(f => lower(f) === route)) formParts.push(route);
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
