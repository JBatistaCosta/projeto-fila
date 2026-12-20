// Comparação de um laudo de ultrassonografia com os anteriores do MESMO paciente e do MESMO exame (aba "Laudos US").
// Só mostra os números e a diferença; nunca interpreta (crescimento, melhora...). Sem Firebase, para ter teste (compararLaudoUs.test.mjs).
import { normalizarEstado, medidasPreenchidas, numero, fmt, temLesoes } from './laudoUs.js';

export const MAX_ANTERIORES = 4;
const semAcento = (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
const dataBR = (ms) => { const d = new Date(ms); return Number.isFinite(d.getTime()) ? `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}` : ''; };
const num = (v) => numero(String(v ?? '').replace(/\s/g, ''));

/** Laudos anteriores do mesmo paciente (id do cadastro ou nome igual, sem acento) e do mesmo exame, do mais novo para o mais antigo. */
export function anterioresDoPaciente(laudos, { modeloId, pacienteId = '', nome = '' }, max = MAX_ANTERIORES) {
    const n = semAcento(nome);
    if (!n && !pacienteId) return [];
    return (laudos || [])
        .filter((l) => l && l.modeloId === modeloId && l.estado && ((pacienteId && l.pacienteId === pacienteId) || (n && semAcento(l.pacienteNome) === n)))
        .sort((a, b) => (b.emitida_em_ms || 0) - (a.emitida_em_ms || 0))
        .slice(0, max);
}

/** Valores numéricos de um laudo: Map "orgao|rotulo" → { orgao, rotulo, unid, n } (medidas digitadas e cálculos numéricos; datas e textos ficam de fora). */
export function valoresDoLaudo(modelo, estado) {
    const est = normalizarEstado(modelo, estado);
    const mapa = new Map();
    for (const o of modelo.orgaos) {
        const e = est.orgaos[o.id];
        if (e.estado === 'nao') continue;
        for (const r of medidasPreenchidas(o, e, { dataExame: est.dataExame })) {
            const n = num(r.valor);
            if (n === null || (o.medidas || []).some((m) => m.rotulo === r.rotulo && (m.data || m.semTexto))) continue;
            mapa.set(`${o.id}|${r.rotulo}`, { orgao: o.nome, rotulo: r.rotulo, unid: r.unid || '', n, texto: r.valor });
        }
    }
    return mapa;
}

/** "+1,2 mL (+12%)" entre dois números; sem juízo de valor. */
export function variacao(atual, anterior, unid = '') {
    if (!Number.isFinite(atual) || !Number.isFinite(anterior)) return '';
    const d = Math.round((atual - anterior) * 100) / 100;
    if (d === 0) return 'sem diferença';
    const pct = anterior !== 0 ? ` (${d > 0 ? '+' : ''}${Math.round((d / anterior) * 100)}%)` : '';
    const f = (x) => String(Math.round(x * 10) / 10).replace('.', ',');
    return `${d > 0 ? '+' : ''}${f(d)}${unid ? ' ' + unid : ''}${pct}`;
}

const maiorEixo = (l) => { const v = ['comp', 'larg', 'ap'].map((k) => num(l?.[k])).filter((x) => x !== null); return v.length ? Math.max(...v) : null; };

/**
 * Compara o laudo atual com os anteriores.
 * Devolve { colunas: ['Atual', 'dd/mm/aaaa', ...], medidas: [{ orgao, rotulo, unid, valores: [texto|''...], variacao }], lesoes: [{ orgao, numero, itens: [texto|''...], variacao }] }.
 * A variação é do atual contra o anterior MAIS RECENTE que tem o valor. Lesões são ligadas pelo número da lista (a numeração é do médico).
 */
export function compararLaudos(modelo, estadoAtual, anteriores) {
    const ant = (anteriores || []).slice(0, MAX_ANTERIORES);
    const atual = valoresDoLaudo(modelo, estadoAtual);
    const antVals = ant.map((l) => valoresDoLaudo(l.modelo ? { ...l.modelo, id: l.modeloId } : modelo, l.estado));
    const chaves = new Set([...atual.keys(), ...antVals.flatMap((m) => [...m.keys()])]);
    const medidas = [];
    for (const k of chaves) {
        const ref = atual.get(k) || antVals.map((m) => m.get(k)).find(Boolean);
        const cols = [atual.get(k), ...antVals.map((m) => m.get(k))];
        if (cols.filter(Boolean).length < 2 || !atual.get(k)) continue;   // só interessa o que tem valor agora e antes
        const base = cols.slice(1).find(Boolean);
        medidas.push({ orgao: ref.orgao, rotulo: ref.rotulo, unid: ref.unid, valores: cols.map((c) => (c ? c.texto : '')), variacao: variacao(cols[0].n, base.n, ref.unid) });
    }
    const est = normalizarEstado(modelo, estadoAtual);
    const estAnt = ant.map((l) => normalizarEstado(l.modelo ? { ...l.modelo, id: l.modeloId } : modelo, l.estado));
    const lesoes = [];
    for (const o of modelo.orgaos) {
        if (!temLesoes(o)) continue;
        const listas = [est.orgaos[o.id]?.lesoes || [], ...estAnt.map((e) => e.orgaos[o.id]?.lesoes || [])];
        const total = Math.max(...listas.map((l) => l.length));
        for (let i = 0; i < total; i++) {
            const itens = listas.map((l) => { const x = l[i]; if (!x) return ''; const eixos = ['comp', 'larg', 'ap'].map((k) => num(x[k])).filter((v) => v !== null); return [x.local, eixos.length ? `${eixos.map(fmt).join(' x ')} mm` : '', x.carac].filter(Boolean).join(', '); });
            if (itens.filter(Boolean).length < 2 || !itens[0]) continue;
            const a = maiorEixo(listas[0][i]); const b = listas.slice(1).map((l) => maiorEixo(l[i])).find((v) => v !== null && v !== undefined);
            lesoes.push({ orgao: o.nome, numero: i + 1, itens, variacao: a !== null && b !== undefined ? `maior eixo ${variacao(a, b, 'mm')}` : '' });
        }
    }
    return { colunas: ['Atual', ...ant.map((l) => dataBR(l.emitida_em_ms))], medidas, lesoes };
}
