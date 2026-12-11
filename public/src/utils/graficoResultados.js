// Gráfico SVG de evolução de UM exame (pontos por data de coleta, faixa de referência sombreada). Função pura: devolve texto SVG.
// Cores só de apoio: cada ponto também leva o valor escrito e o estado no <title> (acessível sem cor). Docs: docs/resultados-laboratoriais-plano.md.
import { marcasEixo } from './graficoCurvas.js';
import { fmt, dataBR, ESTADOS } from './resultadosLab.js';

const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const COR = { abaixo: '#b45309', acima: '#b91c1c', dentro: '#15803d', indeterminado: '#475569', sem_ref: '#1d4ed8', qualitativo: '#1d4ed8' };
const ms = (iso) => new Date(`${iso}T12:00:00`).getTime();

/** `dados`: { titulo, unidade, pontos: [{data:'AAAA-MM-DD', valor, estado}], faixa: {min,max,fonte}|null }. Menos de 2 pontos: devolve ''. */
export function svgResultados(dados) {
    const { pontos, faixa } = dados;
    if (!pontos || pontos.length < 2) return '';
    const W = 560, H = 280, m = { e: 56, d: 20, t: 24, b: 46 };
    const xs = pontos.map((p) => ms(p.data));
    const xmin = Math.min(...xs), xmax = Math.max(...xs);
    const vals = pontos.map((p) => p.valor).concat(faixa?.min != null ? [faixa.min] : [], faixa?.max != null ? [faixa.max] : []);
    let ymin = Math.min(...vals), ymax = Math.max(...vals);
    const folga = (ymax - ymin) * 0.08 || Math.abs(ymax) * 0.1 || 1; ymin -= folga; ymax += folga;
    const pad = 26;   // folga lateral: o primeiro e o último valor não ficam sobre o eixo
    const X = (x) => m.e + pad + ((x - xmin) / (xmax - xmin || 1)) * (W - m.e - m.d - 2 * pad);
    const Y = (y) => H - m.b - ((y - ymin) / (ymax - ymin || 1)) * (H - m.t - m.b);
    const yTicks = marcasEixo(ymin, ymax, 5);
    const grade = yTicks.map((v) => `<line x1="${m.e}" y1="${Y(v).toFixed(1)}" x2="${W - m.d}" y2="${Y(v).toFixed(1)}" stroke="#e2e8f0"/><text x="${m.e - 6}" y="${(Y(v) + 4).toFixed(1)}" font-size="11" text-anchor="end" fill="#475569">${esc(fmt(v))}</text>`).join('');
    let banda = '';
    if (faixa && (faixa.min != null || faixa.max != null)) {
        const topo = faixa.max != null ? Y(faixa.max) : m.t, base = faixa.min != null ? Y(faixa.min) : H - m.b;
        banda = `<rect x="${m.e}" y="${Math.max(m.t, topo).toFixed(1)}" width="${W - m.e - m.d}" height="${Math.max(0, Math.min(H - m.b, base) - Math.max(m.t, topo)).toFixed(1)}" fill="#dcfce7" opacity="0.7"><title>Referência${faixa.fonte === 'interna' ? ' interna (a conferir)' : ' do laboratório'}: ${esc(faixa.min != null ? fmt(faixa.min) : '')} a ${esc(faixa.max != null ? fmt(faixa.max) : '')}</title></rect>`;
    }
    const linha = pontos.map((p) => `${X(ms(p.data)).toFixed(1)},${Y(p.valor).toFixed(1)}`).join(' ');
    const marcas = pontos.map((p, i) => {
        const x = X(ms(p.data)), y = Y(p.valor);
        const alerta = p.estado === 'abaixo' || p.estado === 'acima';
        return `<g><circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${alerta ? 5 : 4}" fill="${COR[p.estado] || '#1d4ed8'}" stroke="#fff" stroke-width="1.5"><title>${esc(dataBR(p.data))}: ${esc(fmt(p.valor))} ${esc(dados.unidade || '')}${ESTADOS[p.estado] && alerta ? ' — ' + esc(ESTADOS[p.estado]) : ''}</title></circle>`
            + `<text x="${x.toFixed(1)}" y="${(y - 9).toFixed(1)}" font-size="11" text-anchor="middle" fill="#0f172a">${esc(fmt(p.valor))}</text>`
            + `<text x="${x.toFixed(1)}" y="${H - m.b + 16}" font-size="10.5" text-anchor="middle" fill="#475569">${esc(dataBR(p.data).slice(0, 5) + '/' + dataBR(p.data).slice(8))}</text></g>`;
    }).join('');
    return `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Evolução de ${esc(dados.titulo)}" xmlns="http://www.w3.org/2000/svg" style="max-width:640px;background:#fff;border:1px solid #e2e8f0;border-radius:8px">
        <text x="${m.e}" y="16" font-size="12" font-weight="600" fill="#0f172a">${esc(dados.titulo)}${dados.unidade ? ` (${esc(dados.unidade)})` : ''}</text>
        ${grade}${banda}<polyline points="${linha}" fill="none" stroke="#64748b" stroke-width="1.5"/>${marcas}</svg>`;
}
