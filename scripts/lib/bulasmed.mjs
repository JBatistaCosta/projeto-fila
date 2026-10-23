// scripts/lib/bulasmed.mjs
// Lógica pura da sincronização de bulas do BulasMed (bulas.med.br): slug, sitemap, casamento e extração.
// Sem rede e sem Firebase, para poder testar com node --test.

export const BASE = 'https://www.bulas.med.br';

/** Decodifica bytes ISO-8859-1 (o site e o sitemap usam esse charset). */
export const decodeLatin1 = (buf) => Buffer.from(buf).toString('latin1');

const ENTIDADES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
export function decodeEntities(s) {
    return String(s || '')
        .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
        .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
        .replace(/&([a-z]+);/gi, (m, n) => ENTIDADES[n.toLowerCase()] ?? m);
}

/** "Abilify 10 mg (aripiprazol)" → "abilify". Remove acento, parênteses, números/concentrações e pontuação. */
export function normalizeSlug(nome) {
    return String(nome || '')
        .normalize('NFD').replace(/[̀-ͯ]/g, '')
        .toLowerCase()
        .replace(/\([^)]*\)/g, ' ')
        .replace(/\b\d[\d.,]*\s*(mg|mcg|g|ml|ui|%|l)?\b/g, ' ')
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '');
}

/** Slug do próprio site a partir da URL de produto: .../bulas-de-medicamentos/{id}/{slug}.htm */
const RE_PRODUTO = /^https:\/\/www\.bulas\.med\.br\/p\/bulas-de-medicamentos\/(\d+)\/([a-z0-9-]+)\.htm$/;

/** Sitemap → { porSlug: Map<slugBase, [{id, slug, url}]>, total }. slugBase = slug sem concentração/apresentação final. */
export function parseSitemap(xml) {
    const porSlug = new Map();
    let total = 0;
    for (const m of String(xml).matchAll(/<loc>([^<]+)<\/loc>/g)) {
        const mm = RE_PRODUTO.exec(m[1].trim());
        if (!mm) continue;
        total++;
        const item = { id: mm[1], slug: mm[2], url: m[1].trim() };
        const primeiro = mm[2].split('-')[0];
        if (!porSlug.has(primeiro)) porSlug.set(primeiro, []);
        porSlug.get(primeiro).push(item);
    }
    return { porSlug, total };
}

/** Candidatos do índice para um perfil: slug exato primeiro; depois os que começam com `{slug}-`. */
export function findCandidates(perfil, indice) {
    const nome = perfil?.cmed?.trade_name || perfil?.cmed?.name || '';
    const slug = normalizeSlug(nome);
    if (!slug) return { slug, exatos: [], prefixados: [] };
    const lista = indice.porSlug.get(slug.split('-')[0]) || [];
    return {
        slug,
        exatos: lista.filter((c) => c.slug === slug),
        prefixados: lista.filter((c) => c.slug !== slug && c.slug.startsWith(`${slug}-`)),
    };
}

/** "Reg. MS - 1.0180.0279" ou "Registro: 1.0573.0187" → "101800279" (só dígitos); null se não houver. */
export function extractRegMs(html) {
    const t = String(html);
    const m = /(?:Reg\.?\s*M\.?S\.?|Registro(?:\s+(?:no\s+)?(?:M\.?S\.?|Minist[^:\-–]{0,30}))?|\bMS)\s*[-–:]?\s*(\d\.\d{4}\.\d{4})/i.exec(t);
    if (m) return m[1].replace(/\D/g, '');
    const g = /(?:Reg\.?\s*M\.?S\.?)\s*[-–:]?\s*([\d.]{7,20})/i.exec(t);
    const d = g ? g[1].replace(/\D/g, '') : '';
    return d.length >= 7 ? d : null;
}

/** Registro do CMED (13 dígitos, com ou sem pontuação) bate com o da bula (9 dígitos)? */
export function regMatches(regCmed, regBula) {
    const a = String(regCmed || '').replace(/\D/g, '');
    const b = String(regBula || '').replace(/\D/g, '');
    if (a.length < 7 || b.length < 7) return false;
    return a.startsWith(b) || b.startsWith(a);
}

/** Extrai o miolo da bula (`<div id="txtContent{id}">…`) e remove scripts/estilos/iframes. null se não achar. */
export function extractBulaHtml(html, id) {
    const s = String(html);
    const ini = s.indexOf(`id="txtContent${id}"`);
    if (ini < 0) return null;
    const abre = s.lastIndexOf('<div', ini);
    // fecha contando <div>/</div> a partir da abertura
    let prof = 0, i = abre;
    const re = /<\/?div\b[^>]*>/gi;
    re.lastIndex = abre;
    let m;
    while ((m = re.exec(s))) {
        prof += m[0][1] === '/' ? -1 : 1;
        if (prof === 0) { i = re.lastIndex; break; }
    }
    if (prof !== 0) return null;
    const bruto = s.slice(abre, i)
        .replace(/<script\b[\s\S]*?<\/script>/gi, '')
        .replace(/<style\b[\s\S]*?<\/style>/gi, '')
        .replace(/<iframe\b[\s\S]*?<\/iframe>/gi, '')
        .replace(/\son\w+="[^"]*"/gi, '');
    return bruto.length > 500 ? bruto : null;
}

/** Texto simples (para conferir tamanho/conteúdo). */
export const toText = (html) => decodeEntities(String(html).replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();

/** Já tem alguma bula? (perfil: product_specific) */
export function temBula(perfil) {
    const ps = perfil?.product_specific || {};
    return !!(ps.bula_url || ps.bula_anvisa_url || ps.bulasmed_url);
}

const DIA = 24 * 3600 * 1000;
/** Tentativa recente sem sucesso? (não repetir antes de `dias`) */
export function tentativaRecente(perfil, agora = new Date(), dias = 30) {
    const t = perfil?.product_specific?.bulasmed_tentativa_em;
    const d = t && typeof t.toDate === 'function' ? t.toDate() : (t ? new Date(t) : null);
    return !!(d && !Number.isNaN(d.getTime()) && agora.getTime() - d.getTime() < dias * DIA);
}

/**
 * Decide o casamento perfil ↔ candidatos, ainda sem buscar as páginas.
 * Retorna { aCheckar: [candidato...], exigeRegistro: boolean }.
 * - Com registro no perfil: checa exatos e prefixados (a página confirma pelo Reg. MS).
 * - Sem registro: só aceita se houver UM exato (match por nome, menos confiável).
 */
export function planoCasamento(perfil, indice) {
    const { exatos, prefixados } = findCandidates(perfil, indice);
    const reg = String(perfil?.cmed?.registro_anvisa || '').replace(/\D/g, '');
    if (reg.length >= 7) return { aCheckar: [...exatos, ...prefixados].slice(0, 6), exigeRegistro: true };
    if (exatos.length === 1) return { aCheckar: exatos, exigeRegistro: false };
    return { aCheckar: [], exigeRegistro: false };
}
