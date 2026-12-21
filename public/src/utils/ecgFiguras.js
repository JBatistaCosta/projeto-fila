// Figuras explicativas do laudo de ECG: desenhos PRÓPRIOS em SVG (esquemas, não são traçados reais nem cópia de livros).
// Só geometria e nomes das ondas; o único limite numérico citado (eixo normal do QRS, -30° a +90°) vem da Diretriz SBC 2022, seção 5.1.2.

const COR = { grade: '#fca5a5', gradeFina: '#fee2e2', traco: '#0f172a', marca: '#1d4ed8', texto: '#334155', faixa: '#bbf7d0' };

/** Papel milimetrado: 1 mm = 0,04 s e 0,1 mV; quadrado grande = 5 mm = 0,2 s e 0,5 mV (papel padrão, 25 mm/s e 10 mm/mV). */
export function figuraPapel() {
    const linhas = [];
    for (let i = 0; i <= 30; i++) linhas.push(`<line x1="${10 + i * 10}" y1="10" x2="${10 + i * 10}" y2="110" stroke="${i % 5 ? COR.gradeFina : COR.grade}" stroke-width="${i % 5 ? 0.6 : 1.2}"/>`);
    for (let j = 0; j <= 10; j++) linhas.push(`<line x1="10" y1="${10 + j * 10}" x2="310" y2="${10 + j * 10}" stroke="${j % 5 ? COR.gradeFina : COR.grade}" stroke-width="${j % 5 ? 0.6 : 1.2}"/>`);
    return `<svg viewBox="0 0 330 160" role="img" aria-label="Papel de ECG: quadradinho de 1 mm e quadrado grande de 5 mm" style="width:100%;max-width:420px;height:auto">
        ${linhas.join('')}
        <rect x="10" y="10" width="10" height="10" fill="none" stroke="${COR.marca}" stroke-width="1.6"/>
        <rect x="60" y="60" width="50" height="50" fill="none" stroke="${COR.marca}" stroke-width="1.6" stroke-dasharray="4 2"/>
        <text x="10" y="128" font-size="10" fill="${COR.texto}">Quadradinho (azul): 1 mm = 0,04 s (40 ms) e 0,1 mV</text>
        <text x="10" y="143" font-size="10" fill="${COR.texto}">Quadrado grande (tracejado): 5 mm = 0,2 s e 0,5 mV</text>
        <text x="10" y="156" font-size="9" fill="#64748b">Papel padrão: 25 mm/s e 10 mm/mV.</text></svg>`;
}

/** Batimento esquemático com os segmentos e intervalos que o painel pede. */
export function figuraBatimento() {
    const t = (x, y, s, ancora = 'middle') => `<text x="${x}" y="${y}" font-size="10" text-anchor="${ancora}" fill="${COR.texto}">${s}</text>`;
    const colchete = (x1, x2, y, nome) => `<g><line x1="${x1}" y1="${y}" x2="${x2}" y2="${y}" stroke="${COR.marca}" stroke-width="1.6"/><line x1="${x1}" y1="${y - 4}" x2="${x1}" y2="${y + 4}" stroke="${COR.marca}"/><line x1="${x2}" y1="${y - 4}" x2="${x2}" y2="${y + 4}" stroke="${COR.marca}"/>${t((x1 + x2) / 2, y + 14, nome)}</g>`;
    return `<svg viewBox="0 0 340 190" role="img" aria-label="Batimento esquemático com onda P, QRS, ST, onda T e os intervalos PR e QT" style="width:100%;max-width:440px;height:auto">
        <path d="M10,80 L40,80 Q55,58 70,80 L92,80 L97,90 L110,14 L120,104 L128,80 L160,80 Q185,40 210,80 L250,80 L260,80" fill="none" stroke="${COR.traco}" stroke-width="2"/>
        ${t(55, 52, 'P')}${t(110, 9, 'R')}${t(94, 104, 'Q', 'end')}${t(124, 118, 'S', 'start')}${t(185, 38, 'T')}
        ${colchete(40, 97, 132, 'PR')}${colchete(97, 128, 148, 'QRS')}${colchete(97, 210, 164, 'QT')}
        <line x1="128" y1="86" x2="160" y2="86" stroke="${COR.marca}" stroke-width="1.6" stroke-dasharray="3 2"/>${t(144, 100, 'ST')}
        ${t(128, 72, 'J')}
        <text x="10" y="60" font-size="9" fill="#64748b">linha de base</text></svg>`;
}

/** Plano frontal (hexaxial): direção de cada derivação; setor verde = eixo normal do QRS, -30° a +90° (SBC 2022, seção 5.1.2). */
export function figuraHexaxial(setas = {}) {
    const cx = 135; const cy = 140; const r = 90;
    const pt = (g, k = 1) => [(cx + k * r * Math.cos(g * Math.PI / 180)).toFixed(1), (cy + k * r * Math.sin(g * Math.PI / 180)).toFixed(1)];
    const [x1, y1] = pt(-30); const [x2, y2] = pt(90);
    const leads = [['DI', 0], ['DII', 60], ['DIII', 120], ['aVF', 90], ['aVL', -30], ['aVR', -150]];
    const rot = leads.map(([n, g]) => { const [x, y] = pt(g); const [lx, ly] = pt(g, 1.16); return `<line x1="${cx}" y1="${cy}" x2="${x}" y2="${y}" stroke="#94a3b8" stroke-width="1.2"/><text x="${lx}" y="${(Number(ly) + 3).toFixed(1)}" font-size="10" text-anchor="middle" fill="${COR.texto}">${n}</text>`; }).join('');
    const graus = [['0°', 0], ['+90°', 90], ['±180°', 180], ['−90°', -90]].map(([n, g]) => { const [x, y] = pt(g, 1.36); return `<text x="${x}" y="${(Number(y) + 3).toFixed(1)}" font-size="9" text-anchor="middle" fill="#64748b">${n}</text>`; }).join('');
    return `<svg viewBox="0 0 270 280" role="img" aria-label="Plano frontal com as seis derivações e o setor do eixo normal do QRS" style="width:100%;max-width:300px;height:auto">
        <circle cx="${cx}" cy="${cy}" r="${r}" fill="#f8fafc" stroke="#cbd5e1"/>
        <path d="M${cx},${cy} L${x1},${y1} A${r},${r} 0 0 1 ${x2},${y2} Z" fill="${COR.faixa}" fill-opacity="0.7" stroke="#16a34a"/>
        ${rot}${graus}
        ${[['qrs', 'QRS', '#1d4ed8'], ['p', 'P', '#c2410c']].map(([k, nome, cor]) => { const g = setas[k]; if (!Number.isFinite(g)) return ''; const [ax, ay] = pt(g, 0.95); const [tx, ty] = pt(g, 1.08); return `<line x1="${cx}" y1="${cy}" x2="${ax}" y2="${ay}" stroke="${cor}" stroke-width="3" stroke-linecap="round"/><circle cx="${ax}" cy="${ay}" r="4" fill="${cor}"/><text x="${tx}" y="${(Number(ty) + 3).toFixed(1)}" font-size="10" font-weight="700" text-anchor="middle" fill="${cor}">${nome}</text>`; }).join('')}
        <text x="${cx + 6}" y="${cy + 20}" font-size="9" fill="#166534">eixo normal</text>
        <text x="${cx + 6}" y="${cy + 31}" font-size="9" fill="#166534">−30° a +90°</text></svg>`;
}
