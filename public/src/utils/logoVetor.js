// Logo em código para o cabeçalho impresso (módulo Prescrição), sem Firebase Storage.
// 1) vetorizar(): transforma os pixels de uma imagem em um SVG de UMA cor (contornos, sem biblioteca externa);
// 2) montarLogoTexto(): cria um logo simples (forma + texto) já em SVG;
// 3) sanitizarSvg() / logoValido(): só aceita o SVG que este arquivo gera (lista fechada de tags e atributos);
// 4) svgParaDataUri(): o SVG vira um endereço "data:" que cabe no mesmo campo de URL que a receita já lê (<img src>).
// Tudo é função pura (tem teste em logoVetor.test.mjs); a leitura da imagem com canvas fica em logoNavegador.js.

export const MAX_BYTES_SVG = 40 * 1024;      // alvo do SVG (o documento do Firestore aceita 1 MiB; há 2 logos por local)
export const MAX_BYTES_SVG_ACEITO = 100 * 1024;
export const MAX_CHARS_RASTER = 120 * 1024;  // imagem PNG/JPEG pequena em base64

// ---------- 1. Imagem → contornos ----------

const luz = (r, g, b) => 0.299 * r + 0.587 * g + 0.114 * b;

/** Luminosidade de cada pixel sobre fundo branco (transparente = branco). */
export function luminosidades(rgba, w, h) {
    const out = new Uint8Array(w * h);
    for (let i = 0, p = 0; i < w * h; i++, p += 4) {
        const a = rgba[p + 3] / 255;
        out[i] = Math.round(255 - a * (255 - luz(rgba[p], rgba[p + 1], rgba[p + 2])));
    }
    return out;
}

/** Limiar de Otsu (0-255): separa tinta e fundo sozinho. */
export function limiarOtsu(lum) {
    const hist = new Array(256).fill(0);
    for (const v of lum) hist[v]++;
    const total = lum.length;
    let soma = 0; for (let t = 0; t < 256; t++) soma += t * hist[t];
    let somaB = 0, wB = 0, melhor = 0, varMax = -1;
    for (let t = 0; t < 256; t++) {
        wB += hist[t]; if (!wB) continue;
        const wF = total - wB; if (!wF) break;
        somaB += t * hist[t];
        const mB = somaB / wB, mF = (soma - somaB) / wF;
        const v = wB * wF * (mB - mF) * (mB - mF);
        if (v > varMax) { varMax = v; melhor = t; }
    }
    return melhor;
}

/** Máscara 1 = tinta. `inverter` serve para logo clara sobre fundo escuro. */
export function binarizar(rgba, w, h, { limiar = null, inverter = false } = {}) {
    const lum = luminosidades(rgba, w, h);
    const t = limiar == null ? limiarOtsu(lum) : limiar;
    const m = new Uint8Array(w * h);
    for (let i = 0; i < m.length; i++) m[i] = (lum[i] <= t) !== !!inverter ? 1 : 0;
    return m;
}

/** Caixa que contém toda a tinta (null se não houver). */
export function caixaDaTinta(m, w, h) {
    let x0 = w, y0 = h, x1 = -1, y1 = -1;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (m[y * w + x]) {
        if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
    }
    return x1 < 0 ? null : { x0, y0, x1: x1 + 1, y1: y1 + 1 };
}

/** Cor média (#rrggbb) dos pixels de tinta, escurecida um pouco para imprimir bem. */
export function corMediaDaTinta(rgba, m) {
    let r = 0, g = 0, b = 0, n = 0;
    for (let i = 0; i < m.length; i++) if (m[i] && rgba[i * 4 + 3] > 128) { r += rgba[i * 4]; g += rgba[i * 4 + 1]; b += rgba[i * 4 + 2]; n++; }
    if (!n) return '#000000';
    const f = (v) => Math.max(0, Math.min(255, Math.round((v / n) * 0.85)));
    return '#' + [f(r), f(g), f(b)].map(v => v.toString(16).padStart(2, '0')).join('');
}


/** Anéis (listas de pontos [x,y] nos cantos entre pixels) das bordas da máscara; só os cantos (sem pontos em linha reta). */
export function tracarAneis(m, w, h, x0 = 0, y0 = 0, x1 = w, y1 = h) {
    const W = x1 - x0, H = y1 - y0, V = W + 1;
    const dentro = (x, y) => x >= x0 && x < x1 && y >= y0 && y < y1 && m[y * w + x] === 1;
    const saidas = new Map();   // vértice -> [[destino, direção]]
    const add = (ax, ay, bx, by, d) => {
        const k = (ay - y0) * V + (ax - x0);
        let l = saidas.get(k); if (!l) saidas.set(k, l = []);
        l.push([(by - y0) * V + (bx - x0), d]);
    };
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
        if (!dentro(x, y)) continue;
        if (!dentro(x, y - 1)) add(x, y, x + 1, y, 0);
        if (!dentro(x + 1, y)) add(x + 1, y, x + 1, y + 1, 1);
        if (!dentro(x, y + 1)) add(x + 1, y + 1, x, y + 1, 2);
        if (!dentro(x - 1, y)) add(x, y + 1, x, y, 3);
    }
    const aneis = [];
    for (const [inicio, lista0] of saidas) {
        while (lista0.length) {
            const pts = [];
            let v = inicio, dirAnt = -1;
            for (;;) {
                const lista = saidas.get(v);
                if (!lista || !lista.length) break;
                let idx = 0;
                if (lista.length > 1 && dirAnt >= 0) {   // dois caminhos: prefere virar à direita (mantém pixels em diagonal separados)
                    for (const p of [(dirAnt + 1) % 4, dirAnt, (dirAnt + 3) % 4]) { const i = lista.findIndex(e => e[1] === p); if (i >= 0) { idx = i; break; } }
                }
                const [dest, d] = lista.splice(idx, 1)[0];
                if (d !== dirAnt) pts.push([(v % V) + x0, Math.floor(v / V) + y0]);   // só onde a direção muda
                dirAnt = d; v = dest;
                if (v === inicio) break;
            }
            const cantos = pts.filter((q, i) => {   // tira pontos em linha reta (o primeiro pode não ser canto)
                const a = pts[(i + pts.length - 1) % pts.length], b = pts[(i + 1) % pts.length];
                return (q[0] - a[0]) * (b[1] - q[1]) - (q[1] - a[1]) * (b[0] - q[0]) !== 0;
            });
            if (cantos.length >= 3) aneis.push(cantos);
        }
    }
    return aneis;
}

const polArea = (pts) => { let a = 0; for (let i = 0; i < pts.length; i++) { const [x1, y1] = pts[i], [x2, y2] = pts[(i + 1) % pts.length]; a += x1 * y2 - x2 * y1; } return a / 2; };

function distSeg(p, a, b) {
    const dx = b[0] - a[0], dy = b[1] - a[1];
    const l2 = dx * dx + dy * dy;
    if (!l2) return Math.hypot(p[0] - a[0], p[1] - a[1]);
    const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l2));
    return Math.hypot(p[0] - (a[0] + t * dx), p[1] - (a[1] + t * dy));
}

function dp(pts, i, j, tol, keep) {
    let maxD = 0, idx = -1;
    for (let k = i + 1; k < j; k++) { const d = distSeg(pts[k], pts[i], pts[j]); if (d > maxD) { maxD = d; idx = k; } }
    if (maxD > tol) { dp(pts, i, idx, tol, keep); keep[idx] = 1; dp(pts, idx, j, tol, keep); }
}

/** Simplifica um anel fechado (Douglas-Peucker): tira os degraus de pixel e deixa linhas retas. */
export function simplificarAnel(pts, tol) {
    if (pts.length <= 4 || tol <= 0) return pts;
    let f = 0, dm = -1;   // ponto mais distante do primeiro: divide o anel em duas metades
    for (let i = 1; i < pts.length; i++) { const d = Math.hypot(pts[i][0] - pts[0][0], pts[i][1] - pts[0][1]); if (d > dm) { dm = d; f = i; } }
    const keep = new Uint8Array(pts.length); keep[0] = 1; keep[f] = 1;
    dp(pts, 0, f, tol, keep);
    const volta = pts.concat([pts[0]]);
    const k2 = new Uint8Array(volta.length);
    dp(volta, f, volta.length - 1, tol, k2);
    for (let i = 0; i < k2.length - 1; i++) if (k2[i]) keep[i] = 1;
    const out = pts.filter((_, i) => keep[i]);
    return out.length >= 3 ? out : pts;
}

const n1 = (v) => String(Math.round(v * 10) / 10);
function junta(nums) {   // "5 -3 4" sem espaço antes de número negativo
    let s = '';
    for (const v of nums) { const t = n1(v); s += (s && !t.startsWith('-') ? ' ' : '') + t; }
    return s;
}

/** Texto `d` do caminho: linhas retas (relativas, curtas) ou, com `suave`, curvas pelos pontos médios. */
export function caminhoDosAneis(aneis, suave = false) {
    return aneis.map((pts) => {
        if (suave) {
            const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
            const m0 = mid(pts[pts.length - 1], pts[0]);
            let d = 'M' + junta(m0);
            for (let i = 0; i < pts.length; i++) { const p = pts[i], m = mid(p, pts[(i + 1) % pts.length]); d += 'Q' + junta([p[0], p[1], m[0], m[1]]); }
            return d + 'Z';
        }
        const rel = []; let px = pts[0][0], py = pts[0][1];
        for (let i = 1; i < pts.length; i++) { rel.push(pts[i][0] - px, pts[i][1] - py); px = pts[i][0]; py = pts[i][1]; }
        return 'M' + junta([pts[0][0], pts[0][1]]) + 'l' + junta(rel) + 'z';
    }).join('');
}

const HEX = /^#[0-9a-fA-F]{6}$/;

/**
 * Imagem (pixels RGBA) → SVG de uma cor. Opções: `limiar` (0-255, vazio = automático), `inverter`, `suave`, `cor` (#rrggbb ou 'original'),
 * `minArea` (some manchas menores que isso, em pixels), `maxBytes`. Se o SVG passar do tamanho, simplifica mais até caber.
 * Devolve `{ svg, bytes, tolerancia, aneis, vazio, grande }`.
 */
export function vetorizar(rgba, w, h, { limiar = null, inverter = false, suave = false, cor = 'original', minArea = 6, maxBytes = MAX_BYTES_SVG } = {}) {
    const m = binarizar(rgba, w, h, { limiar, inverter });
    const cx = caixaDaTinta(m, w, h);
    if (!cx) return { svg: '', bytes: 0, tolerancia: 0, aneis: 0, vazio: true, grande: false };
    const fill = HEX.test(cor) ? cor.toLowerCase() : corMediaDaTinta(rgba, m);
    const bruto = tracarAneis(m, w, h, cx.x0, cx.y0, cx.x1, cx.y1).filter(a => Math.abs(polArea(a)) >= minArea);
    const larg = cx.x1 - cx.x0, alt = cx.y1 - cx.y0;
    let melhor = null;
    for (const tol of [0.7, 1.1, 1.6, 2.4, 3.4, 5]) {
        const aneis = bruto.map(a => simplificarAnel(a, tol).map(([x, y]) => [x - cx.x0, y - cx.y0])).filter(a => a.length >= 3);
        const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${larg} ${alt}" width="${larg}" height="${alt}"><path fill="${fill}" fill-rule="evenodd" d="${caminhoDosAneis(aneis, suave)}"/></svg>`;
        melhor = { svg, bytes: svg.length, tolerancia: tol, aneis: aneis.length, vazio: false, grande: svg.length > maxBytes };
        if (svg.length <= maxBytes) break;
    }
    return melhor;
}

// ---------- 1b. Imagem colorida → várias cores ----------

const hex2 = (v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0');
const corHex = (c) => '#' + hex2(c[0]) + hex2(c[1]) + hex2(c[2]);

/** Pixels que contam como desenho: opacos e, se `removerFundo`, não quase brancos (o fundo branco some e o papel aparece). */
export function mascaraPintavel(rgba, w, h, { removerFundo = true, limiteBranco = 235 } = {}) {
    const m = new Uint8Array(w * h);
    for (let i = 0, p = 0; i < w * h; i++, p += 4) {
        if (rgba[p + 3] < 128) continue;
        if (removerFundo && rgba[p] >= limiteBranco && rgba[p + 1] >= limiteBranco && rgba[p + 2] >= limiteBranco) continue;
        m[i] = 1;
    }
    return m;
}

/** K-means simples (cores de partida pelo ponto mais distante, sempre o mesmo resultado para a mesma imagem). Devolve a paleta [[r,g,b],...]. */
export function paletaKMeans(rgba, mascara, k = 6, iteracoes = 10) {
    const idx = [];
    for (let i = 0; i < mascara.length; i++) if (mascara[i]) idx.push(i);
    if (!idx.length) return [];
    const passo = Math.max(1, Math.floor(idx.length / 20000));
    const amostra = [];
    for (let j = 0; j < idx.length; j += passo) { const p = idx[j] * 4; amostra.push([rgba[p], rgba[p + 1], rgba[p + 2]]); }
    const d2 = (a, b) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;
    // Primeira cor: a mais comum (média); as outras: a amostra mais longe das já escolhidas
    const media = amostra.reduce((a, c) => [a[0] + c[0], a[1] + c[1], a[2] + c[2]], [0, 0, 0]).map(v => v / amostra.length);
    let cent = [amostra.reduce((m, c) => (d2(c, media) < d2(m, media) ? c : m), amostra[0]).slice()];
    while (cent.length < Math.min(k, amostra.length)) {
        let melhor = null, dm = -1;
        for (const c of amostra) { const d = Math.min(...cent.map(x => d2(c, x))); if (d > dm) { dm = d; melhor = c; } }
        if (dm <= 0) break;
        cent.push(melhor.slice());
    }
    for (let it = 0; it < iteracoes; it++) {
        const soma = cent.map(() => [0, 0, 0, 0]);
        for (const c of amostra) {
            let b = 0, bd = Infinity;
            for (let q = 0; q < cent.length; q++) { const d = d2(c, cent[q]); if (d < bd) { bd = d; b = q; } }
            soma[b][0] += c[0]; soma[b][1] += c[1]; soma[b][2] += c[2]; soma[b][3]++;
        }
        cent = cent.map((c, q) => (soma[q][3] ? [soma[q][0] / soma[q][3], soma[q][1] / soma[q][3], soma[q][2] / soma[q][3]] : c));
    }
    return cent;
}

/**
 * Imagem colorida → SVG com várias cores (uma forma por cor da paleta). O fundo branco/transparente não é desenhado.
 * Opções: `cores` (2-8), `removerFundo`, `cinza` (escala de cinza), `suave`, `minArea`, `maxBytes`. Devolve `{ svg, bytes, tolerancia, aneis, cores, vazio, grande }`.
 */
export function vetorizarCores(rgba0, w, h, { cores = 6, removerFundo = true, suave = false, minArea = 6, maxBytes = MAX_BYTES_SVG, cinza = false } = {}) {
    let rgba = rgba0;
    if (cinza) {   // escala de cinza: cada pixel vira o tom de cinza equivalente (a paleta passa a ter só tons de cinza)
        rgba = new Uint8ClampedArray(rgba0.length);
        for (let p = 0; p < rgba0.length; p += 4) { const l = Math.round(luz(rgba0[p], rgba0[p + 1], rgba0[p + 2])); rgba[p] = rgba[p + 1] = rgba[p + 2] = l; rgba[p + 3] = rgba0[p + 3]; }
    }
    const pint = mascaraPintavel(rgba, w, h, { removerFundo });
    const cx = caixaDaTinta(pint, w, h);
    if (!cx) return { svg: '', bytes: 0, tolerancia: 0, aneis: 0, cores: 0, vazio: true, grande: false };
    const k = Math.max(2, Math.min(8, Math.round(cores)));
    const paleta = paletaKMeans(rgba, pint, k);
    const rotulo = new Int8Array(w * h).fill(-1);
    const d2 = (p, c) => (rgba[p] - c[0]) ** 2 + (rgba[p + 1] - c[1]) ** 2 + (rgba[p + 2] - c[2]) ** 2;
    const area = new Array(paleta.length).fill(0);
    for (let i = 0; i < w * h; i++) if (pint[i]) {
        let b = 0, bd = Infinity;
        for (let q = 0; q < paleta.length; q++) { const d = d2(i * 4, paleta[q]); if (d < bd) { bd = d; b = q; } }
        rotulo[i] = b; area[b]++;
    }
    const ordem = paleta.map((_, q) => q).filter(q => area[q] > 0).sort((a, b) => area[b] - area[a]);   // cores maiores primeiro
    const brutos = ordem.map((q) => {
        const m = new Uint8Array(w * h);
        for (let i = 0; i < m.length; i++) if (rotulo[i] === q) m[i] = 1;
        return { cor: corHex(paleta[q]), aneis: tracarAneis(m, w, h, cx.x0, cx.y0, cx.x1, cx.y1).filter(a => Math.abs(polArea(a)) >= minArea) };
    }).filter(g => g.aneis.length);
    const larg = cx.x1 - cx.x0, alt = cx.y1 - cx.y0;
    let melhor = null;
    for (const tol of [0.7, 1.1, 1.6, 2.4, 3.4, 5]) {
        let n = 0;
        const partes = brutos.map((g) => {
            const aneis = g.aneis.map(a => simplificarAnel(a, tol).map(([x, y]) => [x - cx.x0, y - cx.y0])).filter(a => a.length >= 3);
            n += aneis.length;
            // contorno fino da mesma cor tampa as frestas entre regiões vizinhas
            return `<path fill="${g.cor}" stroke="${g.cor}" stroke-width="0.6" stroke-linejoin="round" fill-rule="evenodd" d="${caminhoDosAneis(aneis, suave)}"/>`;
        });
        const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${larg} ${alt}" width="${larg}" height="${alt}">${partes.join('')}</svg>`;
        melhor = { svg, bytes: svg.length, tolerancia: tol, aneis: n, cores: brutos.length, vazio: false, grande: svg.length > maxBytes };
        if (svg.length <= maxBytes) break;
    }
    return melhor;
}

// ---------- 2. Logo criado por texto e formas ----------

export const FONTES_LOGO = {
    sans: { rotulo: 'Sem serifa (moderna)', familia: 'Arial, Helvetica, sans-serif', largura: 0.58, peso: 'bold' },
    serif: { rotulo: 'Com serifa (clássica)', familia: "Georgia, 'Times New Roman', serif", largura: 0.56, peso: 'bold' },
    mono: { rotulo: 'Máquina de escrever', familia: "'Courier New', monospace", largura: 0.6, peso: 'bold' },
};
export const FORMAS_LOGO = { nenhuma: 'Só texto', cruz: 'Cruz', circulo: 'Círculo com iniciais', quadrado: 'Quadrado com iniciais' };

const escXml = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
const limpaTxt = (s, max) => String(s ?? '').replace(/[\u0000-\u001f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);

/** Iniciais (até 2 letras) do texto principal. */
export function iniciais(texto) {
    const palavras = limpaTxt(texto, 80).split(' ').filter(p => /[A-Za-zÀ-ÿ]/.test(p) && p.length > 2);
    const usar = palavras.length ? palavras : limpaTxt(texto, 80).split(' ').filter(Boolean);
    return usar.slice(0, 2).map(p => (p.match(/[A-Za-zÀ-ÿ0-9]/) || [''])[0]).join('').toUpperCase();
}

/**
 * Logo simples por texto: forma opcional à esquerda + texto principal + linha menor.
 * O texto usa `textLength`, então a largura é fixa (sai igual em qualquer computador e na impressão).
 */
export function montarLogoTexto({ texto = '', subtitulo = '', forma = 'nenhuma', fonte = 'sans', cor = '#0f172a' } = {}) {
    const t = limpaTxt(texto, 40), sub = limpaTxt(subtitulo, 60);
    if (!t && !sub && forma !== 'cruz') return '';
    const f = FONTES_LOGO[fonte] || FONTES_LOGO.sans;
    const c = HEX.test(cor) ? cor.toLowerCase() : '#0f172a';
    const H = 120, partes = [];
    let x = 0;
    if (forma !== 'nenhuma' && FORMAS_LOGO[forma]) {
        if (forma === 'cruz') partes.push(`<path fill="${c}" d="M45 10h30v35h35v30H75v35H45V75H10V45h35z"/>`);
        else {
            partes.push(forma === 'circulo' ? `<circle cx="60" cy="60" r="58" fill="${c}"/>` : `<rect x="2" y="2" width="116" height="116" rx="22" fill="${c}"/>`);
            const ini = iniciais(t || sub);
            if (ini) partes.push(`<text x="60" y="${ini.length > 1 ? 77 : 80}" text-anchor="middle" font-family="${f.familia}" font-weight="bold" font-size="${ini.length > 1 ? 50 : 62}" fill="#ffffff">${escXml(ini)}</text>`);
        }
        x = 140;
    }
    const maxLarg = 520;
    const linhas = [];
    if (t) linhas.push({ txt: t, tam: sub ? 46 : 58, peso: f.peso, y: sub ? 62 : 78 });
    if (sub) linhas.push({ txt: sub, tam: 24, peso: 'normal', y: t ? 100 : 72 });
    let larguraTexto = 0;
    for (const l of linhas) {
        const natural = Math.round(l.txt.length * l.tam * f.largura * (l.peso === 'bold' ? 1.05 : 1));
        const comp = Math.min(natural, maxLarg);
        larguraTexto = Math.max(larguraTexto, comp);
        partes.push(`<text x="${x}" y="${l.y}" font-family="${f.familia}" font-weight="${l.peso}" font-size="${l.tam}" fill="${l.peso === 'bold' ? c : '#475569'}" textLength="${comp}" lengthAdjust="spacingAndGlyphs">${escXml(l.txt)}</text>`);
    }
    const W = x ? x + larguraTexto : (larguraTexto || H);
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">${partes.join('')}</svg>`;
}

// ---------- 3. Segurança: só passa o SVG de lista fechada ----------

const TAGS = new Set(['svg', 'g', 'path', 'rect', 'circle', 'ellipse', 'line', 'polygon', 'polyline', 'text', 'tspan']);
const ATRIBUTOS = new Set(['xmlns', 'viewBox', 'width', 'height', 'd', 'fill', 'fill-rule', 'stroke', 'stroke-width', 'stroke-linejoin', 'stroke-linecap', 'x', 'y', 'x1', 'y1', 'x2', 'y2', 'cx', 'cy', 'r', 'rx', 'ry', 'points', 'transform', 'font-family', 'font-size', 'font-weight', 'font-style', 'text-anchor', 'textLength', 'lengthAdjust', 'letter-spacing', 'opacity', 'fill-opacity', 'stroke-opacity']);
const NS_SVG = 'http://www.w3.org/2000/svg';
const VALOR_OK = /^[A-Za-z0-9 .,#%()+\-'/:]*$/;
const TEXTO_OK = /^(?:[^<>&"']|&(?:amp|lt|gt|quot|#39);)*$/;

/** Devolve o mesmo SVG se só tiver tags e atributos da lista; senão '' (nunca "conserta" nada). */
export function sanitizarSvg(svg) {
    const s = String(svg ?? '').trim();
    if (!s || s.length > MAX_BYTES_SVG_ACEITO || !s.startsWith('<svg')) return '';
    const re = /<(\/?)([a-zA-Z][a-zA-Z0-9]*)((?:\s+[a-zA-Z:-]+="[^"<>]*")*)\s*(\/?)>|([^<]+)/y;
    const pilha = []; let raiz = false, fechouRaiz = false;
    re.lastIndex = 0;
    while (re.lastIndex < s.length) {
        const ini = re.lastIndex;
        const mt = re.exec(s);
        if (!mt || mt.index !== ini) return '';
        const [, fecha, tag, attrs, autoFecha, texto] = mt;
        if (texto !== undefined) {
            if (/^\s*$/.test(texto)) continue;
            const pai = pilha[pilha.length - 1];
            if (!(pai === 'text' || pai === 'tspan') || !TEXTO_OK.test(texto)) return '';
            continue;
        }
        if (fechouRaiz) return '';
        if (!TAGS.has(tag)) return '';
        if (fecha) {
            if (attrs || autoFecha || pilha.pop() !== tag) return '';
            if (!pilha.length) fechouRaiz = true;
            continue;
        }
        if (!raiz) { if (tag !== 'svg') return ''; raiz = true; }
        for (const [, nome, valor] of attrs.matchAll(/\s+([a-zA-Z:-]+)="([^"]*)"/g)) {
            if (!ATRIBUTOS.has(nome) || !VALOR_OK.test(valor) || /url\s*\(|javascript|data:|expression/i.test(valor)) return '';
            if (nome === 'xmlns' && valor !== NS_SVG) return '';
        }
        if (tag === 'svg' && !attrs.includes(`xmlns="${NS_SVG}"`)) return '';
        if (autoFecha) { if (tag === 'svg') fechouRaiz = true; }
        else pilha.push(tag);
    }
    return raiz && !pilha.length ? s : '';
}

// ---------- 4. Endereço data: ----------

const PREFIXO_SVG = 'data:image/svg+xml;utf8,';
const RASTER = /^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/;

/** SVG → endereço `data:` seguro para atributo `src="..."` (sem aspas, < > # % nem quebra de linha soltos). */
export function svgParaDataUri(svg) {
    const ok = sanitizarSvg(svg);
    if (!ok) return '';
    return PREFIXO_SVG + ok.replace(/%/g, '%25').replace(/"/g, '%22').replace(/'/g, '%27').replace(/</g, '%3C').replace(/>/g, '%3E').replace(/#/g, '%23').replace(/&/g, '%26').replace(/[\r\n\t]+/g, ' ');
}

/** Endereço `data:` de SVG → texto do SVG (para editar de novo). '' se não for um logo válido. */
export function dataUriParaSvg(uri) {
    const u = String(uri ?? '');
    if (!u.startsWith(PREFIXO_SVG)) return '';
    try { return sanitizarSvg(decodeURIComponent(u.slice(PREFIXO_SVG.length))); } catch { return ''; }
}

/** O campo de logo do local aceita: link https (Storage), logo SVG gerado aqui ou imagem pequena PNG/JPEG/WEBP em base64. Devolve o valor ou ''. */
export function logoValido(valor) {
    const u = String(valor ?? '').trim();
    if (/^https:\/\/\S+$/.test(u)) return u;
    if (u.startsWith(PREFIXO_SVG)) return dataUriParaSvg(u) ? u : '';
    if (u.length <= MAX_CHARS_RASTER && RASTER.test(u)) return u;
    return '';
}

export const ehLogoEmCodigo = (valor) => !!valor && !/^https:/.test(String(valor));
