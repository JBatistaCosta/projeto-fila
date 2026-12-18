// public/src/utils/ocrImagem.js
// Leitura de IMAGEM de laudo (foto ou captura de tela) no navegador, com OCR (Tesseract, português), sem IA generativa e sem enviar a imagem a ninguém.
// Os arquivos ficam em /vendor/tesseract/ (tesseract.js 7 + core LSTM + dados "por"); nada é baixado de fora.
// O texto sai no mesmo formato do texto do PDF (colunas separadas por 3 espaços) e segue para `prepararTextoLaudo`.

const BASE = '/vendor/tesseract';
const LADO_ALVO = 3400;        // lado maior da imagem enviada ao OCR (px): foto pequena é ampliada, foto enorme é reduzida
const CONF_MIN_PALAVRA = 0;   // palavras com confiança menor que isso são descartadas (ruído de borda, sombra)

/** Letras que o OCR confunde com dígitos, só dentro de "palavras" que são quase só número (13,2 / 1O,5 / l2.4). */
export function corrigirNumeroOcr(w) {
    const t = String(w || '').replace(/^[uµμ][UuVv]{1,2}[Il1|]\/m[MmLl]+$/, 'µUI/mL');   // "uUul/mML" → µUI/mL

    if (!/^[0-9OoIl|]+(?:[.,][0-9OoIl|]+)?%?$/.test(t) || !/[0-9]/.test(t)) return t;
    return t.replace(/[Oo]/g, '0').replace(/[Il|]/g, '1');
}

const distancia = (a, b) => { const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]); for (let j = 1; j <= b.length; j++) d[0][j] = j; for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); return d[a.length][b.length]; };
const SIGLAS_PONTILHADAS = ['VCM', 'HCM', 'CHCM', 'RDW'];   // rótulos "V.C.M......:" cujo pontilhado o OCR lê como lixo ("V.C.Miccceee")

/** "V.C.Micccceee" / "C.HLCIMilcccu" → "VCM" / "CHCM" (parecido com sigla conhecida, até 2 erros); outra palavra volta igual. */
export function limparRotuloPontilhado(w) {
    const m = /^((?:[A-Z]\.?){2,8})[a-z]{2,}\S*$/.exec(String(w || ''));
    if (!m) return w;
    const S = m[1].replace(/\./g, '');
    let melhor = null, dm = 3;
    for (const c of SIGLAS_PONTILHADAS) { const d = distancia(S, c); if (d < dm) { dm = d; melhor = c; } }
    return melhor ? `${melhor}:` : w;
}

const mediana = (v) => { const a = [...v].sort((x, y) => x - y); return a.length ? a[Math.floor(a.length / 2)] : 0; };

/** Junta as palavras (com caixa x0/x1) de uma linha: espaço simples, ou 3 espaços quando há um vão de coluna. */
export function textoDaLinha(palavras) {
    const ws = palavras.filter((w) => w && String(w.text || '').trim() && (w.confidence == null || w.confidence >= CONF_MIN_PALAVRA)).sort((a, b) => a.bbox.x0 - b.bbox.x0);
    if (!ws.length) return '';
    const larg = mediana(ws.map((w) => (w.bbox.x1 - w.bbox.x0) / Math.max(1, String(w.text).length)));
    let out = '', pulando = false;
    ws.forEach((w, i) => {
        let txt = corrigirNumeroOcr(String(w.text).trim());
        if (i === 0) { const l = limparRotuloPontilhado(txt); if (l !== txt) { txt = l; pulando = true; } }
        // depois de um rótulo pontilhado, o lixo do pontilhado ("ea.", "t", ":") some até o primeiro número
        if (pulando && i > 0) { if (/\d/.test(txt)) pulando = false; else if (/^(?:[A-Za-z]{1,3}[.:]*|[.:]+)$/.test(txt)) return; else pulando = false; }
        if (i) out += (w.bbox.x0 - ws[i - 1].bbox.x1) > Math.max(larg * 2.6, 14) ? '   ' : ' ';
        out += txt;
    });
    return out;
}

/** `blocks` do Tesseract.js (blocos > parágrafos > linhas > palavras) → texto com uma linha por linha da página, de cima para baixo. */
export function textoDeBlocos(blocks) {
    const linhas = [];
    for (const b of blocks || []) for (const p of b.paragraphs || []) for (const l of p.lines || []) {
        if (l.words?.length) linhas.push({ y: (l.bbox.y0 + l.bbox.y1) / 2, h: l.bbox.y1 - l.bbox.y0, words: l.words });
    }
    linhas.sort((a, b) => a.y - b.y);
    // linhas muito próximas na vertical (tabela lida em duas partes) viram uma só
    const fundidas = [];
    for (const l of linhas) {
        const u = fundidas[fundidas.length - 1];
        if (u && Math.abs(l.y - u.y) < Math.min(l.h, u.h) * 0.45) { u.words = u.words.concat(l.words); u.h = Math.max(u.h, l.h); } else fundidas.push({ ...l });
    }
    return fundidas.map((l) => textoDaLinha(l.words)).filter(Boolean).join('\n');
}

/** Média da confiança das palavras (0-100) para avisar quando a foto está ruim. */
export function confiancaDeBlocos(blocks) {
    const c = [];
    for (const b of blocks || []) for (const p of b.paragraphs || []) for (const l of p.lines || []) for (const w of l.words || []) if (typeof w.confidence === 'number') c.push(w.confidence);
    return c.length ? Math.round(c.reduce((a, x) => a + x, 0) / c.length) : 0;
}

/** Imagem (File/Blob) → canvas em tons de cinza, no tamanho alvo e com o contraste esticado (ajuda muito em foto de tela ou papel). */
export async function prepararImagem(arquivo) {
    const bmp = await createImageBitmap(arquivo, { imageOrientation: 'from-image' });
    try {
        const esc = LADO_ALVO / Math.max(bmp.width, bmp.height);
        const k = esc > 2.2 ? 2.2 : esc;   // não amplia mais que 2,2x (evita borrar); reduz se for enorme
        const w = Math.max(1, Math.round(bmp.width * k)), h = Math.max(1, Math.round(bmp.height * k));
        const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
        const cx = cv.getContext('2d', { willReadFrequently: true });
        cx.fillStyle = '#fff'; cx.fillRect(0, 0, w, h); cx.drawImage(bmp, 0, 0, w, h);
        const im = cx.getImageData(0, 0, w, h), d = im.data, hist = new Uint32Array(256);
        for (let i = 0; i < d.length; i += 4) { const g = (d[i] * 299 + d[i + 1] * 587 + d[i + 2] * 114) / 1000 | 0; d[i] = d[i + 1] = d[i + 2] = g; hist[g]++; }
        // esticar: 1% mais escuro vira preto, 1% mais claro vira branco
        const total = w * h; let a = 0, lo = 0, hi = 255;
        for (let v = 0; v < 256; v++) { a += hist[v]; if (a >= total * 0.01) { lo = v; break; } }
        a = 0; for (let v = 255; v >= 0; v--) { a += hist[v]; if (a >= total * 0.01) { hi = v; break; } }
        if (hi - lo > 30) { const f = 255 / (hi - lo); for (let i = 0; i < d.length; i += 4) { const g = Math.max(0, Math.min(255, ((d[i] - lo) * f) | 0)); d[i] = d[i + 1] = d[i + 2] = g; } }
        cx.putImageData(im, 0, 0);
        return cv;
    } finally { bmp.close?.(); }
}

let _worker = null, _carregando = null, _progresso = null;

/** Cria (uma vez) o leitor de OCR a partir dos arquivos vendorizados. */
export async function carregarOcr() {
    if (_worker) return _worker;
    if (_carregando) return _carregando;
    _carregando = (async () => {
        const mod = await import(/* @vite-ignore */ `${BASE}/tesseract.esm.min.js`);
        const T = mod.default || mod;
        const w = await T.createWorker('por', 1, {
            workerPath: `${BASE}/worker.min.js`, corePath: BASE, langPath: BASE, workerBlobURL: false, gzip: true, cacheMethod: 'none',
            logger: (m) => { if (m?.status === 'recognizing text' && _progresso) _progresso(m.progress || 0); },
        });
        await w.setParameters({ tessedit_pageseg_mode: '6', preserve_interword_spaces: '1', user_defined_dpi: '300' });
        _worker = w; return w;
    })();
    try { return await _carregando; } finally { _carregando = null; }
}

/** Uma imagem → `{ texto, confianca }`. `onProgresso(0..1)` recebe o andamento desta página. */
export async function lerImagem(arquivo, onProgresso) {
    const w = await carregarOcr();
    _progresso = onProgresso || null;
    try {
        const cv = await prepararImagem(arquivo);
        const r = await w.recognize(cv, {}, { blocks: true, text: false });
        return { texto: textoDeBlocos(r.data.blocks), confianca: confiancaDeBlocos(r.data.blocks) };
    } finally { _progresso = null; }
}

/** Libera a memória do OCR (chamar ao sair da tela de importação). */
export async function liberarOcr() {
    const w = _worker; _worker = null;
    try { await w?.terminate(); } catch { /* sem problema */ }
}
