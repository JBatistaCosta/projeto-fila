import test from 'node:test';
import assert from 'node:assert/strict';
import { vetorizar, montarLogoTexto, sanitizarSvg, svgParaDataUri, dataUriParaSvg, logoValido, limiarOtsu, luminosidades, iniciais, tracarAneis, binarizar } from './logoVetor.js';

// imagem de teste: fundo branco, anel preto (quadrado 40x40 com furo 20x20) e um quadrado pequeno separado
function imagem(w, h, pinta) {
    const px = new Uint8Array(w * h * 4).fill(255);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (pinta(x, y)) { const i = (y * w + x) * 4; px[i] = 0; px[i + 1] = 0; px[i + 2] = 0; px[i + 3] = 255; }
    return px;
}
const anel = (x, y) => (x >= 10 && x < 50 && y >= 10 && y < 50 && !(x >= 20 && x < 40 && y >= 20 && y < 40)) || (x >= 60 && x < 70 && y >= 10 && y < 20);

test('Otsu separa tinta e fundo', () => {
    const lum = luminosidades(imagem(80, 60, anel), 80, 60);
    const t = limiarOtsu(lum);
    assert.ok(t >= 0 && t < 255);
    assert.equal(binarizar(imagem(80, 60, anel), 80, 60)[15 * 80 + 15], 1);
    assert.equal(binarizar(imagem(80, 60, anel), 80, 60)[30 * 80 + 30], 0);
});

test('tracarAneis acha 3 contornos (anel externo, furo e quadrado) só com os cantos', () => {
    const m = binarizar(imagem(80, 60, anel), 80, 60);
    const aneis = tracarAneis(m, 80, 60);
    assert.equal(aneis.length, 3);
    assert.ok(aneis.every(a => a.length === 4));
});

test('vetorizar gera SVG de uma cor, recortado e válido', () => {
    const r = vetorizar(imagem(80, 60, anel), 80, 60, { cor: '#112233' });
    assert.equal(r.vazio, false);
    assert.equal(r.aneis, 3);
    assert.match(r.svg, /viewBox="0 0 60 40"/);   // recortou a margem branca
    assert.match(r.svg, /fill="#112233"/);
    assert.match(r.svg, /fill-rule="evenodd"/);
    assert.equal(sanitizarSvg(r.svg), r.svg);
    assert.ok(r.bytes < 600);
});

test('vetorizar: imagem em branco vira vazio; inverter troca tinta e fundo', () => {
    assert.equal(vetorizar(imagem(20, 20, () => false), 20, 20).vazio, true);
    const branca = imagem(20, 20, () => false);
    assert.equal(vetorizar(branca, 20, 20, { inverter: true }).vazio, false);
});

test('vetorizar: manchas pequenas somem e o tamanho respeita o limite', () => {
    const ruido = (x, y) => anel(x, y) || (x === 3 && y === 3) || (x === 75 && y === 55);
    assert.equal(vetorizar(imagem(80, 60, ruido), 80, 60, { minArea: 6 }).aneis, 3);
    // círculo grande: muitos degraus; com limite baixo a tolerância sobe até caber
    const disco = (x, y) => (x - 150) ** 2 + (y - 150) ** 2 < 140 ** 2 && !((x - 150) ** 2 + (y - 150) ** 2 < 90 ** 2);
    const img = imagem(300, 300, disco);
    const solto = vetorizar(img, 300, 300, { maxBytes: 100000 });
    const apertado = vetorizar(img, 300, 300, { maxBytes: 900 });
    assert.ok(apertado.bytes < solto.bytes);
    assert.ok(apertado.tolerancia > solto.tolerancia);
    assert.equal(sanitizarSvg(apertado.svg), apertado.svg);
});

test('vetorizar com cantos suaves usa curvas e continua válido', () => {
    const r = vetorizar(imagem(80, 60, anel), 80, 60, { suave: true });
    assert.match(r.svg, /Q/);
    assert.equal(sanitizarSvg(r.svg), r.svg);
});

test('montarLogoTexto: formas, iniciais e escape', () => {
    assert.equal(montarLogoTexto({}), '');
    const a = montarLogoTexto({ texto: 'Clínica São José', subtitulo: 'Cardiologia', forma: 'circulo', fonte: 'serif', cor: '#123456' });
    assert.match(a, /<circle/); assert.match(a, />CS</); assert.match(a, /Cardiologia/);
    assert.equal(sanitizarSvg(a), a);
    const b = montarLogoTexto({ texto: 'A <script>&"x', forma: 'cruz' });
    assert.ok(!b.includes('<script'));
    assert.equal(sanitizarSvg(b), b);
    assert.equal(sanitizarSvg(montarLogoTexto({ texto: 'Dr. Silva', forma: 'quadrado' })).length > 0, true);
    assert.equal(iniciais('Maria da Silva'), 'MS');
});

test('sanitizarSvg recusa tudo que não for da lista', () => {
    const base = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10">';
    assert.ok(sanitizarSvg(base + '<path d="M0 0l5 5z"/></svg>'));
    for (const ruim of [
        base + '<script>alert(1)</script></svg>',
        base + '<path d="M0 0" onload="x()"/></svg>',
        base + '<image href="http://x/a.png"/></svg>',
        base + '<path fill="url(#a)" d="M0 0"/></svg>',
        base + '<foreignObject></foreignObject></svg>',
        base + '<style>*{}</style></svg>',
        '<svg xmlns="http://www.w3.org/2000/svg"><use href="#a"/></svg>',
        '<svg viewBox="0 0 1 1"></svg>',                       // sem xmlns
        base + '<path d="M0 0"/>',                              // não fechou
        base + '</svg><svg xmlns="http://www.w3.org/2000/svg"></svg>',
        base + '<text>a<b>x</b></text></svg>',
        base + '<path d="M0 0&amp;"/></svg>',
        '<?xml version="1.0"?><svg xmlns="http://www.w3.org/2000/svg"></svg>',
        '<!-- x --><svg xmlns="http://www.w3.org/2000/svg"></svg>',
        'texto', '',
    ]) assert.equal(sanitizarSvg(ruim), '', ruim);
});

test('data URI: ida e volta, sem aspas nem < > soltos; logoValido', () => {
    const svg = montarLogoTexto({ texto: "Dr. O'Neil #1 100%", forma: 'cruz' });
    const uri = svgParaDataUri(svg);
    assert.ok(uri.startsWith('data:image/svg+xml;utf8,'));
    assert.ok(!/["<>#]/.test(uri.slice(24)));
    assert.equal(dataUriParaSvg(uri), svg);
    assert.equal(logoValido(uri), uri);
    assert.equal(svgParaDataUri('<svg onload="x"></svg>'), '');
    assert.equal(logoValido('https://exemplo.com/a.png'), 'https://exemplo.com/a.png');
    assert.equal(logoValido('http://exemplo.com/a.png'), '');
    assert.equal(logoValido('javascript:alert(1)'), '');
    assert.equal(logoValido('data:image/svg+xml;utf8,%3Csvg%20onload%3D%22x%22%3E%3C/svg%3E'), '');
    assert.equal(logoValido('data:image/png;base64,iVBORw0KGgo='), 'data:image/png;base64,iVBORw0KGgo=');
    assert.equal(logoValido('data:text/html;base64,PGgxPg=='), '');
    assert.equal(logoValido('data:image/png;base64,' + 'A'.repeat(130000)), '');
});

// logo colorido: círculo vermelho e quadrado azul sobre branco, com borda suavizada
function imagemCor(w, h) {
    const px = new Uint8Array(w * h * 4).fill(255);
    const poe = (x, y, r, g, b) => { const i = (y * w + x) * 4; px[i] = r; px[i + 1] = g; px[i + 2] = b; px[i + 3] = 255; };
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        if ((x - 30) ** 2 + (y - 30) ** 2 < 20 ** 2) poe(x, y, 210, 30, 30);
        else if ((x - 30) ** 2 + (y - 30) ** 2 < 22 ** 2) poe(x, y, 235, 150, 150);   // borda suavizada
        if (x >= 60 && x < 90 && y >= 15 && y < 45) poe(x, y, 20, 40, 200);
    }
    return px;
}

test('vetorizarCores: separa as cores, tira o fundo branco e gera SVG válido', async () => {
    const { vetorizarCores, paletaKMeans, mascaraPintavel } = await import('./logoVetor.js');
    const img = imagemCor(100, 60);
    const r = vetorizarCores(img, 100, 60, { cores: 3 });
    assert.equal(r.vazio, false);
    assert.ok(r.cores >= 2);
    assert.equal(sanitizarSvg(r.svg), r.svg);
    const fills = [...r.svg.matchAll(/fill="(#[0-9a-f]{6})"/g)].map(m => m[1]);
    const perto = (hex, [R, G, B]) => { const v = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16)); return Math.abs(v[0] - R) < 60 && Math.abs(v[1] - G) < 60 && Math.abs(v[2] - B) < 60; };
    assert.ok(fills.some(f => perto(f, [210, 30, 30])), 'tem o vermelho');
    assert.ok(fills.some(f => perto(f, [20, 40, 200])), 'tem o azul');
    assert.ok(!fills.some(f => perto(f, [255, 255, 255])), 'fundo branco não é pintado');
    assert.match(r.svg, /viewBox="0 0 \d+ \d+"/);
    assert.ok(mascaraPintavel(img, 100, 60).some(v => v === 1));
    assert.equal(paletaKMeans(img, mascaraPintavel(img, 100, 60), 3).length, 3);
});

test('vetorizarCores: imagem em branco é vazia; sem remover fundo o branco vira uma cor; respeita o tamanho', async () => {
    const { vetorizarCores } = await import('./logoVetor.js');
    assert.equal(vetorizarCores(imagem(20, 20, () => false), 20, 20).vazio, true);
    const img = imagemCor(100, 60);
    const comFundo = vetorizarCores(img, 100, 60, { cores: 4, removerFundo: false });
    assert.match(comFundo.svg, /fill="#f[0-9a-f]f[0-9a-f]f[0-9a-f]"/);
    const disco = imagemCor(300, 300);
    const solto = vetorizarCores(disco, 300, 300, { maxBytes: 100000 });
    const apertado = vetorizarCores(disco, 300, 300, { maxBytes: 600 });
    assert.ok(apertado.bytes <= solto.bytes);
});

test('vetorizarCores com escala de cinza só gera tons de cinza', async () => {
    const { vetorizarCores } = await import('./logoVetor.js');
    const r = vetorizarCores(imagemCor(100, 60), 100, 60, { cores: 3, cinza: true });
    const fills = [...r.svg.matchAll(/fill="#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})"/g)];
    assert.ok(fills.length >= 1);
    for (const [, a, b, c] of fills) assert.ok(Math.abs(parseInt(a, 16) - parseInt(b, 16)) <= 1 && Math.abs(parseInt(b, 16) - parseInt(c, 16)) <= 1, 'cinza: R=G=B');
    assert.equal(sanitizarSvg(r.svg), r.svg);
});
