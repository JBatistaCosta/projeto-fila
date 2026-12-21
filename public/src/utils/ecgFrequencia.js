// Minicalculadora de frequência cardíaca no traçado: só aritmética (sem limite ou julgamento clínico).
// Em 1 minuto há 60 s; com velocidade v (mm/s), 1 s = v mm. Intervalo RR de d mm dura d/v s, logo FC = 60·v/d (25 mm/s: 1500/d).
// Contagem na tira: n complexos em L mm duram L/v s, logo FC = n·60·v/L (25 mm/s e 150 mm = 6 s: n × 10).

const num = (v) => { const s = String(v ?? '').trim().replace(',', '.'); return /^\d+(\.\d+)?$/.test(s) && Number(s) > 0 ? Number(s) : null; };
const bpm = (x) => (Number.isFinite(x) ? Math.round(x) : null);

export function fcPorRRmm(rrMm, vel = '25') { const d = num(rrMm); const v = num(vel); return d && v ? bpm(60 * v / d) : null; }
export function fcPorRRms(rrMs) { const d = num(rrMs); return d ? bpm(60000 / d) : null; }
export function fcPorContagem(n, tiraMm = '150', vel = '25') { const c = num(n); const l = num(tiraMm); const v = num(vel); return c && l && v ? bpm(c * 60 * v / l) : null; }

/** Resultados de cada método preenchido: [{ id, bpm, texto }]. */
export function resultadosFrequencia({ rrMm, rrMs, n, tiraMm, vel }) {
    const r = [];
    const a = fcPorRRmm(rrMm, vel); if (a) r.push({ id: 'rrmm', bpm: a, texto: `${a} bpm (RR de ${String(rrMm).trim()} mm a ${vel} mm/s = ${(num(rrMm) / num(vel) * 1000).toFixed(0)} ms)` });
    const b = fcPorRRms(rrMs); if (b) r.push({ id: 'rrms', bpm: b, texto: `${b} bpm (RR de ${String(rrMs).trim()} ms)` });
    const c = fcPorContagem(n, tiraMm || '150', vel); if (c) r.push({ id: 'cont', bpm: c, texto: `${c} bpm (${String(n).trim()} complexos em ${(num(tiraMm || '150') / num(vel)).toFixed(1).replace('.', ',')} s)` });
    return r;
}
