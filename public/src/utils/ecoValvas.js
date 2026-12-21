// Consulta aos critérios de gravidade ECOCARDIOGRÁFICOS de valvopatias, só como CONSULTA (sem Firebase, para ter teste).
// Fonte lida no texto original (XML): Diretriz Brasileira de Valvopatias da SBC, 2026 (Quadros de gravidade anatômica da estenose aórtica,
// da insuficiência mitral primária e da insuficiência aórtica, e Quadros de acompanhamento por gravidade). Cada parâmetro é comparado
// SOZINHO; a gravidade final integra vários parâmetros, a clínica e a qualidade da imagem, e é do médico. Sem conduta. Tudo "a conferir".
// Leituras que merecem conferência no PDF: EROA "discreta" da IM aparece como "< 0,2-0,39 mm2" (lido como < 0,2 cm2); na IAo a largura do
// jato aparece como "> 0,65 cm" e como "≥ 65% da via de saída" (só a vena contracta, fração e volume regurgitantes entram aqui).

export const FONTE_VALVAS = 'SBC, Diretriz Brasileira de Valvopatias 2026';

const num = (v) => { const s = String(v ?? '').trim().replace(',', '.'); return /^\d+(\.\d+)?$/.test(s) ? Number(s) : null; };
const f = (n, c = 1) => String(Math.round(n * 10 ** c) / 10 ** c).replace('.', ',');

/** Estenose aórtica. de = [Vmax (m/s), gradiente médio (mmHg), AVA (cm²), AVA indexada (cm²/m²), razão das velocidades VSVE/valva]. */
export function criteriosEstenoseAortica(de) {
    const [vmax, grad, ava, avai, razao] = de.map(num);
    const imp = [];
    if (ava !== null && ava <= 1.0) imp.push(`área valvar ${f(ava, 2)} cm² (≤ 1,0)`);
    if (avai !== null && avai <= 0.6) imp.push(`área indexada ${f(avai, 2)} cm²/m² (≤ 0,6)`);
    if (grad !== null && grad >= 40) imp.push(`gradiente médio ${f(grad, 0)} mmHg (≥ 40)`);
    if (vmax !== null && vmax >= 4.0) imp.push(`velocidade máxima ${f(vmax, 1)} m/s (≥ 4,0)`);
    if (razao !== null && razao < 0.25) imp.push(`razão de velocidades ${f(razao, 2)} (< 0,25)`);
    const mod = []; const dis = [];
    if (ava !== null) { if (ava >= 1.1 && ava <= 1.5) mod.push(`área ${f(ava, 2)} cm² (1,1 a 1,5)`); else if (ava > 1.5) dis.push(`área ${f(ava, 2)} cm² (> 1,5)`); }
    if (grad !== null) { if (grad >= 25 && grad <= 39) mod.push(`gradiente médio ${f(grad, 0)} mmHg (25 a 39)`); else if (grad < 25) dis.push(`gradiente médio ${f(grad, 0)} mmHg (< 25)`); }
    const crit = [];
    if (ava !== null && ava < 0.7) crit.push(`área < 0,7 cm²`);
    if (vmax !== null && vmax >= 5.0) crit.push(`velocidade ≥ 5,0 m/s`);
    if (grad !== null && grad >= 60) crit.push(`gradiente médio ≥ 60 mmHg`);
    const partes = [];
    if (imp.length) partes.push(`na faixa de estenose importante: ${imp.join('; ')}`);
    if (mod.length) partes.push(`na faixa de estenose moderada: ${mod.join('; ')}`);
    if (dis.length) partes.push(`na faixa de estenose discreta: ${dis.join('; ')}`);
    if (crit.length) partes.push(`também no critério de estenose crítica: ${crit.join('; ')}`);
    if (ava !== null && ava <= 1.0 && grad !== null && grad < 40) partes.push('área e gradiente discordantes (área ≤ 1,0 cm² com gradiente médio < 40 mmHg): situação descrita como baixo-fluxo/baixo-gradiente na diretriz, que exige outros dados');
    return partes.length ? partes.join('. ') : null;
}

/** Insuficiência mitral primária. de = [área do jato (% do AE), fração regurgitante (%), volume regurgitante (mL), vena contracta (cm), EROA (cm²)]. */
export function criteriosInsuficienciaMitral(de) {
    const [jato, fr, vr, vc, eroa] = de.map(num);
    const faixas = [
        ['área do jato', jato, '% do AE', 0, [[null, 19.99, 'discreta'], [20, 39.99, 'moderada'], [40, null, 'importante']]],
        ['fração regurgitante', fr, '%', 0, [[null, 29.99, 'discreta'], [30, 49.99, 'moderada'], [50, null, 'importante']]],
        ['volume regurgitante', vr, 'mL/batimento', 0, [[null, 29.99, 'discreta'], [30, 59.99, 'moderada'], [60, null, 'importante']]],
        ['vena contracta', vc, 'cm', 2, [[null, 0.2999, 'discreta'], [0.3, 0.6999, 'moderada'], [0.7, null, 'importante']]],
        ['EROA', eroa, 'cm²', 2, [[null, 0.1999, 'discreta'], [0.2, 0.3999, 'moderada'], [0.4, null, 'importante']]],
    ];
    return listaFaixas(faixas);
}

/** Insuficiência aórtica. de = [vena contracta (cm), fração regurgitante (%), volume regurgitante (mL), EROA (cm²)]. */
export function criteriosInsuficienciaAortica(de) {
    const [vc, fr, vr, eroa] = de.map(num);
    const faixas = [
        ['vena contracta', vc, 'cm', 2, [[null, 0.2999, 'discreta'], [0.3, 0.6, 'moderada'], [0.6001, null, 'importante']]],
        ['fração regurgitante', fr, '%', 0, [[null, 29.99, 'discreta'], [30, 49.99, 'moderada'], [50, null, 'importante']]],
        ['volume regurgitante', vr, 'mL/batimento', 0, [[null, 29.99, 'discreta'], [30, 59.99, 'moderada'], [60, null, 'importante']]],
        ['EROA', eroa, 'cm²', 2, [[null, 0.0999, 'discreta'], [0.1, 0.2999, 'moderada']]],   // a diretriz não traz o corte de EROA "importante" nesta tabela
    ];
    return listaFaixas(faixas);
}

function listaFaixas(faixas) {
    const itens = [];
    for (const [nome, v, un, dec, linhas] of faixas) {
        if (v === null) continue;
        const l = linhas.find(([mi, ma]) => (mi === null || v >= mi) && (ma === null || v <= ma));
        itens.push(`${nome} ${f(v, dec)} ${un}: ${l ? `faixa ${l[2]}` : 'acima da última faixa que a tabela da diretriz traz'}`);
    }
    return itens.length ? itens.join('; ') : null;
}

export const FONTE_SCA = 'SBC, Diretriz de Angina Instável e IAM sem supra de ST 2021';
const numTxt = (t) => { const n = Number(String(t ?? '').trim().replace(',', '.')); return Number.isFinite(n) ? n : null; };
const fmtN = (n, c = 2) => n.toFixed(c).replace('.', ',');

/** Índice de motilidade segmentar (WMSI) = soma dos escores / nº de segmentos vistos; leitura da diretriz SCASSST 2021 (normal = 1). */
export function indiceMotilidade([soma, n]) {
    const s = numTxt(soma); const k = numTxt(n);
    if (s === null || k === null || k <= 0 || s < k) return null;
    const w = s / k;
    const leitura = w <= 1 ? 'valor de normalidade (1)' : w <= 1.6 ? 'entre 1 e 1,6: alteração contrátil de grau discreto' : 'acima de 1,6: maior acometimento e pior prognóstico';
    return `${fmtN(w)} (${leitura})`;
}

/** Strain longitudinal global na suspeita de isquemia: apenas compara com os cortes citados pela diretriz. */
export function slgIsquemia([slg]) {
    const v = numTxt(slg);
    if (v === null || v === 0) return null;
    const a = Math.abs(v);
    if (a < 16.5) return 'abaixo de 16,5% (valor citado como marcador adjunto precoce de isquemia)';
    if (a < 18) return 'abaixo de 18% e não abaixo de 16,5% (a diretriz cita alteração do padrão de strain < 18% antes da troponina)';
    return 'não abaixo de 18% (cortes citados na diretriz para suspeita de isquemia)';
}
