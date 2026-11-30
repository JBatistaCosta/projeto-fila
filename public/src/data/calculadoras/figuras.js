// Desenhos esquemáticos próprios (SVG) para as opções com figura das calculadoras. Ilustrações simples e originais,
// só para ajudar a reconhecer o achado; não substituem atlas nem o exame. Cores seguem o texto da página (currentColor).
const svg = (inner, extra = '') => `<svg viewBox="0 0 64 64" width="64" height="64" role="img" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"${extra}>${inner}</svg>`;
const AZUL = '#9db4d8', ROSA = '#f4b6a6';
const bebe = (corCorpo, corExtremidades) => svg(
    `<circle cx="32" cy="13" r="8" fill="${corCorpo}"/><ellipse cx="32" cy="37" rx="10" ry="14" fill="${corCorpo}"/>`
    + `<circle cx="17" cy="36" r="5" fill="${corExtremidades}"/><circle cx="47" cy="36" r="5" fill="${corExtremidades}"/>`
    + `<circle cx="26" cy="57" r="5" fill="${corExtremidades}"/><circle cx="38" cy="57" r="5" fill="${corExtremidades}"/>`);
const rosto = (olhos, boca, extra = '') => svg(`<circle cx="32" cy="32" r="22"/>${olhos}${boca}${extra}`);
const figura = (...pts) => svg(`<polyline points="${pts.join(' ')}"/>`);
const bebeEsq = (bracos, pernas) => svg(`<circle cx="32" cy="10" r="6"/><line x1="32" y1="16" x2="32" y2="40"/>${bracos}${pernas}`);


// Figuras do New Ballard: esquemas próprios, gerados a partir do ângulo ou da posição descrita em cada coluna do critério.
const rad = (g) => (g * Math.PI) / 180;
const pt = (x, y) => `${Math.round(x * 10) / 10},${Math.round(y * 10) / 10}`;
const ballard = {
    // postura em repouso (de cima): braços e pernas, do estendido ao totalmente flexionado
    postura: [
        ['32,18 18,34', '32,18 46,34', '32,38 26,60', '32,38 38,60'],
        ['32,18 18,34', '32,18 46,34', '32,38 24,48 26,60', '32,38 40,48 38,60'],
        ['32,18 17,32', '32,18 47,32', '32,38 20,46 24,58', '32,38 44,46 40,58'],
        ['32,18 20,22 18,32', '32,18 44,22 46,32', '32,38 16,44 22,56', '32,38 48,44 42,56'],
        ['32,18 20,22 30,28', '32,18 44,22 34,28', '32,38 18,42 30,48', '32,38 46,42 34,48'],
    ].map(l => svg('<circle cx="32" cy="9" r="6"/><line x1="32" y1="15" x2="32" y2="38"/>' + l.map(p => `<polyline points="${p}"/>`).join(''))),
    // janela do punho: ângulo entre a mão e o antebraço (180 = mão em linha; 0 = mão sobre o antebraço)
    janela: [110, 90, 60, 45, 30, 0].map(a => { const f = rad(180 - a); return svg(`<line x1="28" y1="58" x2="28" y2="34"/><polyline points="28,34 ${pt(28 + 18 * Math.sin(f), 34 - 18 * Math.cos(f))}"/>`); }),
    // retração do braço: ângulo do cotovelo depois de soltar (180 = reto)
    recuo: [180, 160, 125, 100, 70].map(a => { const f = rad(180 - a); return svg(`<line x1="40" y1="8" x2="40" y2="56"/><line x1="22" y1="12" x2="22" y2="34"/><polyline points="22,34 ${pt(22 + 20 * Math.sin(f), 34 + 20 * Math.cos(f))}"/>`); }),
    // ângulo poplíteo: ângulo no joelho com a coxa junto ao abdome (180 = perna estendida)
    poplitea: [180, 160, 140, 120, 100, 90, 70].map(a => { const f = rad(a); return svg(`<line x1="20" y1="56" x2="20" y2="30"/><polyline points="20,30 ${pt(20 + 26 * Math.sin(f), 30 + 26 * Math.cos(f))}"/>`); }),
    // sinal do cachecol: posição do cotovelo ao puxar a mão para o ombro oposto (da esquerda para a direita do tórax)
    cachecol: [58, 50, 44, 38, 32, 26].map(x => svg(`<ellipse cx="32" cy="36" rx="14" ry="22"/><line x1="32" y1="10" x2="32" y2="62" stroke-dasharray="2 3" stroke-width="1"/><polyline points="12,22 ${x},26"/><circle cx="${x}" cy="26" r="2.5" fill="currentColor"/>`)),
    // calcanhar à orelha: posição do calcanhar em relação à cabeça (da orelha até longe)
    calcanhar: [12, 18, 24, 30, 36, 42].map(x => svg(`<circle cx="9" cy="40" r="6"/><line x1="15" y1="44" x2="52" y2="44"/><polyline points="52,44 ${pt((52 + x) / 2, 24)} ${pt(x, 40)}"/>`)),
};

export const FIG = {
    ballard,
    apgar: {
        fc: [figura('4,32', '60,32'), figura('4,32', '18,32', '22,20', '26,44', '30,32', '60,32'), figura('4,32', '10,32', '13,20', '16,44', '19,32', '28,32', '31,20', '34,44', '37,32', '46,32', '49,20', '52,44', '55,32', '60,32')],
        resp: [figura('4,32', '60,32'), figura('4,32', '12,29', '20,34', '26,31', '38,33', '46,30', '60,32'), svg('<path d="M4 32 q7 -22 14 0 t14 0 t14 0 t14 0"/>')],
        tonus: [
            bebeEsq('<line x1="32" y1="22" x2="25" y2="46"/><line x1="32" y1="22" x2="39" y2="46"/>', '<line x1="32" y1="40" x2="28" y2="61"/><line x1="32" y1="40" x2="36" y2="61"/>'),
            bebeEsq('<polyline points="32,22 22,30 26,42"/><polyline points="32,22 42,30 38,42"/>', '<polyline points="32,40 25,50 29,61"/><polyline points="32,40 39,50 35,61"/>'),
            bebeEsq('<polyline points="32,22 20,16 15,25"/><polyline points="32,22 44,16 49,25"/><path d="M8 12 l-3 -4 M56 12 l3 -4"/>', '<polyline points="32,40 22,46 27,58"/><polyline points="32,40 42,46 37,58"/>'),
        ],
        irrit: [
            rosto('<circle cx="24" cy="27" r="1.5" fill="currentColor"/><circle cx="40" cy="27" r="1.5" fill="currentColor"/>', '<line x1="25" y1="42" x2="39" y2="42"/>'),
            rosto('<line x1="20" y1="25" x2="28" y2="28"/><line x1="44" y1="25" x2="36" y2="28"/>', '<path d="M24 43 q4 -4 8 0 t8 0"/>'),
            rosto('<path d="M20 27 q4 -4 8 0"/><path d="M36 27 q4 -4 8 0"/>', '<ellipse cx="32" cy="43" rx="6" ry="5" fill="currentColor"/>', '<path d="M18 34 q-3 5 0 8 M46 34 q3 5 0 8"/>'),
        ],
        cor: [bebe(AZUL, AZUL), bebe(ROSA, AZUL), bebe(ROSA, ROSA)],
    },
    capurro: {
        pele: [
            svg('<rect x="8" y="14" width="48" height="36" rx="5" stroke-dasharray="3 3"/><path d="M14 24 q10 -6 20 0 t16 0 M14 36 q10 -6 20 0 t16 0" stroke-width="1"/>'),
            svg('<rect x="8" y="14" width="48" height="36" rx="5"/>'),
            svg('<rect x="8" y="14" width="48" height="36" rx="5"/><g fill="currentColor"><circle cx="20" cy="26" r="1.4"/><circle cx="32" cy="22" r="1.4"/><circle cx="44" cy="30" r="1.4"/><circle cx="26" cy="38" r="1.4"/><circle cx="40" cy="41" r="1.4"/></g>'),
            svg('<rect x="8" y="14" width="48" height="36" rx="5"/><path d="M16 22 l5 4 M30 20 l4 6 M44 24 l5 3 M20 38 l5 3 M38 38 l6 4" stroke-width="1.5"/>'),
            svg('<rect x="8" y="14" width="48" height="36" rx="5"/><path d="M14 20 l12 10 l-4 10 M34 18 l8 12 l8 4 M20 44 l14 -4" stroke-width="2.5"/>'),
        ],
        orelha: [
            svg('<ellipse cx="32" cy="32" rx="14" ry="22"/>'),
            svg('<ellipse cx="32" cy="32" rx="14" ry="22"/><path d="M26 14 q6 -3 12 0" stroke-width="3"/>'),
            svg('<ellipse cx="32" cy="32" rx="14" ry="22"/><path d="M22 28 q-1 -14 10 -16 q10 2 10 16" stroke-width="3"/>'),
            svg('<ellipse cx="32" cy="32" rx="14" ry="22"/><path d="M22 36 q-3 -22 10 -24 q13 2 10 24 q-2 10 -10 12" stroke-width="3"/><path d="M28 24 q4 6 0 14" stroke-width="1.5"/>'),
        ],
        mama: [
            svg('<circle cx="32" cy="32" r="3" stroke-dasharray="2 3"/>'),
            svg('<circle cx="32" cy="32" r="4" fill="currentColor" fill-opacity=".25"/>'),
            svg('<circle cx="32" cy="32" r="9" fill="currentColor" fill-opacity=".25"/>'),
            svg('<circle cx="32" cy="32" r="16" fill="currentColor" fill-opacity=".25"/>'),
        ],
        mamilo: [
            svg('<circle cx="32" cy="32" r="2" fill="currentColor"/>'),
            svg('<circle cx="32" cy="32" r="10"/><circle cx="32" cy="32" r="2" fill="currentColor"/>'),
            svg('<circle cx="32" cy="32" r="16" stroke-dasharray="1 3"/><circle cx="32" cy="32" r="2" fill="currentColor"/>'),
            svg('<circle cx="32" cy="32" r="16" stroke-width="3" stroke-dasharray="1 3"/><circle cx="32" cy="32" r="20"/><circle cx="32" cy="32" r="2" fill="currentColor"/>'),
        ],
        pregas: (() => {
            const sola = '<path d="M32 6 q14 4 14 22 q0 12 -4 20 q-4 10 -10 10 q-8 0 -12 -12 q-4 -16 0 -30 q3 -10 12 -10 z"/>';
            const linhas = (ys, w = 1.5) => ys.map(y => `<line x1="20" y1="${y}" x2="44" y2="${y}" stroke-width="${w}"/>`).join('');
            return [svg(sola), svg(sola + '<line x1="24" y1="16" x2="30" y2="16" stroke-width="1"/><line x1="26" y1="24" x2="32" y2="24" stroke-width="1"/>'),
                svg(sola + linhas([14, 20, 26], 2)), svg(sola + linhas([14, 20, 26, 32, 38], 2)), svg(sola + linhas([12, 18, 24, 30, 36, 42, 48], 2))];
        })(),
    },
};
