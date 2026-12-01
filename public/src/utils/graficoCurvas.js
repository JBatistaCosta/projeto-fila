// Gráfico SVG das curvas de crescimento (linhas de escore z da OMS) com o ponto da criança. Função pura: devolve texto SVG; os números vêm de curvaIndicador().
// Documentação: docs/crescimento-oms.md. Sem biblioteca externa; o desenho é próprio.
const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const fmtN = (n) => (Math.round(n * 100) / 100).toLocaleString('pt-BR');

/** Escolhe de 4 a 7 marcas "redondas" entre min e max. */
export function marcasEixo(min, max, alvo = 6) {
    const bruto = (max - min) / alvo;
    const pot = Math.pow(10, Math.floor(Math.log10(bruto)));
    const passo = [1, 2, 5, 10].map((f) => f * pot).find((p) => p >= bruto) || pot * 10;
    const marcas = [];
    for (let v = Math.ceil(min / passo) * passo; v <= max + 1e-9; v += passo) marcas.push(Math.round(v / passo) * passo);
    return marcas;
}

/** Idade em meses → "6 m", "1 a", "1 a 6 m" (anos e meses, sem decimais). */
export function rotuloIdade(meses) {
    const m = Math.round(meses), a = Math.floor(m / 12), r = m % 12;
    if (m === 0) return '0';
    if (a === 0) return `${r} m`;
    return r === 0 ? `${a} a` : `${a} a ${r} m`;
}
/** Marcas do eixo da idade: só os ANOS recebem número; os meses intermediários são traços sem número (de 3 em 3 meses até 5 anos; de 6 em 6 depois). */
export function marcasIdade(min, max) {
    const passoMenor = max - min > 100 ? 6 : 3, maiores = [], menores = [];
    for (let v = Math.ceil(min / passoMenor) * passoMenor; v <= max + 1e-9; v += passoMenor) (v % 12 === 0 ? maiores : menores).push(v);
    return { maiores, menores };
}

const COR = { '-3': '#b91c1c', '-2': '#ea580c', '-1': '#94a3b8', '0': '#15803d', '1': '#94a3b8', '2': '#ea580c', '3': '#b91c1c' };
const rotuloZ = (z) => (z === 0 ? 'mediana' : `${z > 0 ? '+' : '−'}${Math.abs(z)}`);

/**
 * `dados`: { titulo, xRotulo, yRotulo, eixo ('meses'|'cm'), xs, series: [{ z, ys }], ponto: { x, y, texto } }.
 * Mostra só a faixa de x pertinente (todo o gráfico, pois os dados já vêm só da faixa de idade). Devolve o <svg> (viewBox fixo, largura 100%).
 */
export function svgCurvas(dados) {
    const W = 560, H = 330, m = { e: 52, d: 40, t: 28, b: 44 };
    const { xs, series, ponto } = dados;
    if (!xs.length) return '';
    const xmin = xs[0], xmax = xs[xs.length - 1];
    const todos = series.flatMap((s) => s.ys).concat(ponto ? [ponto.y] : []);
    let ymin = Math.min(...todos), ymax = Math.max(...todos);
    const folga = (ymax - ymin) * 0.04 || 1; ymin -= folga; ymax += folga;
    const X = (x) => m.e + ((x - xmin) / (xmax - xmin || 1)) * (W - m.e - m.d);
    const Y = (y) => H - m.b - ((y - ymin) / (ymax - ymin || 1)) * (H - m.t - m.b);
    const idade = dados.eixo === 'cm' ? null : marcasIdade(xmin, xmax);
    const xTicks = idade ? idade.maiores : marcasEixo(xmin, xmax, 7);
    const menores = idade ? idade.menores.map((v) => `<line x1="${X(v).toFixed(1)}" y1="${m.t}" x2="${X(v).toFixed(1)}" y2="${H - m.b}" stroke="#f1f5f9"/><line x1="${X(v).toFixed(1)}" y1="${H - m.b}" x2="${X(v).toFixed(1)}" y2="${H - m.b + 4}" stroke="#94a3b8"/>`).join('') : '';
    const yTicks = marcasEixo(ymin, ymax, 6);
    const rotX = (v) => (dados.eixo === 'cm' ? fmtN(v) : rotuloIdade(v));   // só anos inteiros (e o 0) chegam aqui
    const grade = menores + xTicks.map((v) => `<line x1="${X(v).toFixed(1)}" y1="${m.t}" x2="${X(v).toFixed(1)}" y2="${H - m.b}" stroke="#e2e8f0"/><text x="${X(v).toFixed(1)}" y="${H - m.b + 15}" font-size="11" text-anchor="middle" fill="#475569">${esc(rotX(v))}</text>`).join('')
        + yTicks.map((v) => `<line x1="${m.e}" y1="${Y(v).toFixed(1)}" x2="${W - m.d}" y2="${Y(v).toFixed(1)}" stroke="#e2e8f0"/><text x="${m.e - 6}" y="${(Y(v) + 4).toFixed(1)}" font-size="11" text-anchor="end" fill="#475569">${esc(fmtN(v))}</text>`).join('');
    const linhas = series.map((s) => {
        const pts = s.ys.map((y, i) => `${X(xs[i]).toFixed(1)},${Y(y).toFixed(1)}`).join(' ');
        const cor = s.cor || COR[String(s.z)], forte = s.forte ?? (s.z === 0 || Math.abs(s.z) >= 2), trac = s.tracejado ?? Math.abs(s.z) === 3;
        return `<polyline points="${pts}" fill="none" stroke="${cor}" stroke-width="${forte ? 1.8 : 1}" ${trac ? 'stroke-dasharray="5 3"' : ''}/><text x="${(W - m.d + 4).toFixed(1)}" y="${(Y(s.ys[s.ys.length - 1]) + 4).toFixed(1)}" font-size="10" fill="${cor}">${esc(s.rotulo ?? rotuloZ(s.z))}</text>`;
    }).join('');
    let pt = '';
    if (ponto && ponto.x >= xmin && ponto.x <= xmax) {
        const px = X(ponto.x), py = Y(ponto.y), esq = px > W - 150;
        pt = `<circle cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" r="6" fill="#1d4ed8" stroke="#fff" stroke-width="2"/>`
            + `<text x="${(esq ? px - 10 : px + 10).toFixed(1)}" y="${(py - 10).toFixed(1)}" font-size="12" font-weight="700" fill="#1d4ed8" stroke="#fff" stroke-width="3" paint-order="stroke" text-anchor="${esq ? 'end' : 'start'}">${esc(ponto.texto)}</text>`;
    }
    const aviso = ponto && !(ponto.x >= xmin && ponto.x <= xmax) ? `<text x="${W / 2}" y="${m.t - 10}" font-size="11" text-anchor="middle" fill="#b91c1c">O ponto está fora da faixa desenhada.</text>` : '';
    const descr = `${dados.titulo}${ponto ? `: ${ponto.texto}` : ''}`;
    return `<svg class="calc-grafico" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(descr)}" xmlns="http://www.w3.org/2000/svg">`
        + `<title>${esc(descr)}</title><rect x="0" y="0" width="${W}" height="${H}" fill="#fff"/>`
        + `<text x="${W / 2}" y="16" font-size="13" font-weight="700" text-anchor="middle" fill="#0f172a">${esc(dados.titulo)}</text>`
        + grade + `<rect x="${m.e}" y="${m.t}" width="${W - m.e - m.d}" height="${H - m.t - m.b}" fill="none" stroke="#94a3b8"/>`
        + linhas + pt + aviso
        + `<text x="${(m.e + (W - m.e - m.d) / 2).toFixed(1)}" y="${H - 6}" font-size="11" text-anchor="middle" fill="#334155">${esc(dados.xRotulo)}</text>`
        + `<text transform="translate(13 ${(m.t + (H - m.t - m.b) / 2).toFixed(1)}) rotate(-90)" font-size="11" text-anchor="middle" fill="#334155">${esc(dados.yRotulo)}</text></svg>`;
}
