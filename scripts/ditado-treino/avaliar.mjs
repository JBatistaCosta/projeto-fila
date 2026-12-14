// Lê o JSON de gerar_e_ouvir.py, passa cada fala pelo mesmo caminho do app (mesclarFala → normalizarDitado) e mede acertos.
// Uso: node avaliar.mjs resultados.json [--erros 40] [--apelidos apelidos.json]
import fs from 'node:fs';
import { mesclarFala, normalizarDitado, inserirSiglas } from '../../public/src/utils/ditado.js';
import { lerTextoResultados } from '../../public/src/utils/resultadosTexto.js';
// Resultado final = o que a barra entenderia (exame + valor). É o que importa para o médico.
const itens = (t) => lerTextoResultados(t, { hoje: '2026-01-01' }).coletas.flatMap((c) => c.itens.map((i) => `${i.exameId}=${i.valor ?? i.texto}`)).sort().join(' ');
const args = process.argv.slice(2);
const arq = args[0], nErros = Number(args[args.indexOf('--erros') + 1]) || 30;
const ap = args.includes('--apelidos') ? JSON.parse(fs.readFileSync(args[args.indexOf('--apelidos') + 1], 'utf8')) : [];
const dados = JSON.parse(fs.readFileSync(arq, 'utf8')).map((r) => ({ ...r, esperado: normalizarDitado(r.fala, ap) }));   // esperado recalculado: vale a versão atual do normalizador
const txt = (l) => l.map((p) => p.w).join(' ');
const lev = (a, b) => { const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]); for (let j = 1; j <= b.length; j++) d[0][j] = j; for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); return d[a.length][b.length]; };
const modos = { restrito: (r) => normalizarDitado(txt(r.g), ap), livre: (r) => normalizarDitado(txt(r.f), ap), mesclado: (r) => normalizarDitado(mesclarFala(r.g, r.f), ap), 'mescla+siglas': (r) => normalizarDitado(mesclarFala(inserirSiglas(r.g, r.l), r.f), ap) };
const placar = {}, erros = [];
for (const [nome, fn] of Object.entries(modos)) placar[nome] = { ok: 0, n: 0, dist: 0, tam: 0 };
for (const r of dados) {
    for (const [nome, fn] of Object.entries(modos)) {
        const got = fn(r), p = placar[nome]; p.n++; p.tam += r.esperado.split(' ').length; p.dist += lev(got.split(' '), r.esperado.split(' '));
        p.itOk = (p.itOk || 0) + (itens(got) === itens(r.esperado) ? 1 : 0);
        if (got === r.esperado) p.ok++; if (nome === 'mescla+siglas' && itens(got) !== itens(r.esperado)) erros.push({ fala: r.fala, esperado: r.esperado, got, params: r.params });
    }
}
for (const [n, p] of Object.entries(placar)) console.log(`${n.padEnd(9)} frases certas ${p.ok}/${p.n} (${(100 * p.ok / p.n).toFixed(0)}%)  erro por palavra ${(100 * p.dist / p.tam).toFixed(0)}%  | exame+valor certos ${p.itOk}/${p.n} (${(100 * p.itOk / p.n).toFixed(0)}%)`);
// por parâmetro
const grupos = (campo) => { const m = {}; for (const r of dados) { const k = String(r.params[campo]); (m[k] ||= { ok: 0, n: 0 }).n++; if (itens(normalizarDitado(mesclarFala(inserirSiglas(r.g, r.l), r.f), ap)) === itens(r.esperado)) m[k].ok++; } return m; };
for (const c of ['velocidade', 'tom', 'volume', 'snr']) console.log(c.padEnd(10), Object.entries(grupos(c)).sort().map(([k, v]) => `${k}: ${(100 * v.ok / v.n).toFixed(0)}% (${v.n})`).join('  '));
// frases mais erradas
const porFala = {}; for (const e of erros) (porFala[e.fala] ||= []).push(e);
console.log('\nFrases com mais erros (mesclado):');
for (const [f, l] of Object.entries(porFala).sort((a, b) => b[1].length - a[1].length).slice(0, nErros)) console.log(`${String(l.length).padStart(2)}x  "${f}" → esperado "${l[0].esperado}"; ex.: "${l[0].got}"`);

// Curva por fator de velocidade (arquivos gerados com --velocidades): --curva saida.json
if (args.includes('--curva')) {
    const por = {};
    for (const r of dados) {
        const k = String(r.params.fator ?? (1 / r.params.velocidade).toFixed(2));
        const e = (por[k] ||= { n: 0, itens: 0, frases: 0, restrito: 0, palavras: 0, tam: 0 });
        const got = normalizarDitado(mesclarFala(inserirSiglas(r.g, r.l), r.f), ap);
        e.n++; e.tam += r.esperado.split(' ').length; e.palavras += lev(got.split(' '), r.esperado.split(' '));
        if (itens(got) === itens(r.esperado)) e.itens++;
        if (got === r.esperado) e.frases++;
        if (itens(normalizarDitado(txt(r.g), ap)) === itens(r.esperado)) e.restrito++;
    }
    const saida = Object.entries(por).map(([fator, e]) => ({ fator: Number(fator), n: e.n, itens: e.itens / e.n, frases: e.frases / e.n, palavras: 1 - Math.min(1, e.palavras / e.tam), restrito: e.restrito / e.n })).sort((a, b) => a.fator - b.fator);
    fs.writeFileSync(args[args.indexOf('--curva') + 1], JSON.stringify(saida, null, 1));
}
