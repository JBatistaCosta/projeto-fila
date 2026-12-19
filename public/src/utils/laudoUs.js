// Laudo de ultrassonografia (aba "Laudos US" do módulo do médico): motor sem Firebase, para ter teste (laudoUs.test.mjs).
// O médico marca cada órgão como Normal / Alterado / Não avaliado; o texto sai das frases do modelo ("a conferir").
// Nada é interpretado sozinho: a impressão diagnóstica é escrita pelo médico (o botão só SUGERE as frases das opções marcadas).
import { escapeHtml as esc } from './escapeHtml.js';

export const ESTADOS = [['normal', 'Normal'], ['alterado', 'Alterado'], ['nao', 'Não avaliado']];
export const MAX = { indicacao: 300, livre: 800, comentarios: 1500, impressao: 2000, medida: 6 };

/** Número digitado (aceita vírgula) → número finito ≥ 0, ou `null`. */
export function numero(v) {
    const s = String(v ?? '').trim().replace(',', '.');
    if (!s || !/^\d+(\.\d+)?$/.test(s)) return null;
    const n = Number(s);
    return Number.isFinite(n) ? n : null;
}

/** 12.3 → "12,3" (no máximo 1 casa; inteiro sem vírgula). */
export function fmt(n) {
    const r = Math.round(n * 10) / 10;
    return String(r).replace('.', ',');
}

/** Fator padrão do elipsoide: π/6 (≈ 0,524). A tireoide usa 0,479 (Brunn 1981), definido no modelo. */
export const FATOR_ELIPSOIDE = Math.PI / 6;

/** Volume do elipsoide: a × b × c × fator (cm × cm × cm = mL). Fórmula geométrica, sem valor de referência. */
export function volumeElipsoide(a, b, c, fator = FATOR_ELIPSOIDE) {
    if (![a, b, c].every((x) => Number.isFinite(x) && x > 0)) return null;
    return a * b * c * fator;
}

const texto = (x, max) => String(x ?? '').replace(/\s+\n/g, '\n').trim().slice(0, max);

export function estadoInicial(modelo) {
    const orgaos = {};
    for (const o of modelo.orgaos) orgaos[o.id] = { estado: 'normal', opcoes: [], medidas: {}, livre: '' };
    return { orgaos, indicacao: '', dataExame: '', comentarios: '', impressao: '' };
}

/** Garante um estado completo e válido (ids desconhecidos somem; uma opção por grupo). */
export function normalizarEstado(modelo, est = {}) {
    const base = estadoInicial(modelo);
    for (const o of modelo.orgaos) {
        const e = est.orgaos?.[o.id] || {};
        const estado = ESTADOS.some(([k]) => k === e.estado) ? e.estado : 'normal';
        const opcoes = []; const grupos = new Set();
        for (const id of Array.isArray(e.opcoes) ? e.opcoes : []) {
            const op = (o.opcoes || []).find((x) => x.id === id);
            if (!op || opcoes.includes(id)) continue;
            if (op.grupo) { if (grupos.has(op.grupo)) continue; grupos.add(op.grupo); }
            opcoes.push(id);
        }
        const medidas = {};
        for (const m of o.medidas || []) { const v = String(e.medidas?.[m.id] ?? '').trim().slice(0, MAX.medida); if (v) medidas[m.id] = v; }
        base.orgaos[o.id] = { estado, opcoes, medidas, livre: texto(e.livre, MAX.livre) };
    }
    base.indicacao = texto(est.indicacao, MAX.indicacao);
    base.dataExame = /^\d{4}-\d{2}-\d{2}$/.test(est.dataExame || '') ? est.dataExame : '';
    base.comentarios = texto(est.comentarios, MAX.comentarios);
    base.impressao = texto(est.impressao, MAX.impressao);
    return base;
}

// --- Cálculos (registro): cada um recebe os valores numéricos das medidas listadas em `de` e devolve { valor, unid } ou null.
const semanasDias = (dias) => { const d = Math.round(dias); return `${Math.floor(d / 7)}s ${d % 7}d`; };
const FORA = (faixa) => ({ valor: `fora do intervalo do método (${faixa})`, unid: '' });
const igHadlock = (sem) => (sem >= 12 && sem <= 42 ? { valor: semanasDias(sem * 7), unid: '' } : FORA('12 a 42 semanas'));

/** Idade gestacional (semanas) por Hadlock 1984 (Radiology 152:497), Tabela 1; medidas em cm. */
export const HADLOCK_IG = {
    ig_bpd: ([bpd]) => 9.54 + 1.482 * bpd + 0.1676 * bpd ** 2,
    ig_hc: ([hc]) => 8.96 + 0.54 * hc + 0.0003 * hc ** 3,
    ig_ac: ([ac]) => 8.14 + 0.753 * ac + 0.0036 * ac ** 2,
    ig_fl: ([fl]) => 10.35 + 2.46 * fl + 0.17 * fl ** 2,
    ig_4p: ([bpd, hc, ac, fl]) => 10.85 + 0.06 * hc * fl + 0.67 * bpd + 0.168 * ac,
};

/** Peso fetal estimado, Hadlock 1985 (AJOG 151:333), BPD, HC, AC e FL em cm; resultado em g. */
export const pesoHadlock4 = (bpd, hc, ac, fl) => 10 ** (1.3596 - 0.00386 * ac * fl + 0.0064 * hc + 0.00061 * bpd * ac + 0.0424 * ac + 0.174 * fl);

/** Idade gestacional (dias) pelo comprimento cabeça-nádega em mm, INTERGROWTH-21st (Papageorghiou 2014, UOG). */
export const igPorCrlDias = (crl) => 40.9041 + 3.21585 * Math.sqrt(crl) + 0.348956 * crl;

export const CALCULOS = {
    elipsoide: ([a, b, c], calc) => ({ valor: fmt(volumeElipsoide(a, b, c, calc?.fator)), unid: 'mL' }),
    soma: (v) => ({ valor: fmt(v.reduce((x, y) => x + y, 0)), unid: 'cm' }),
    ig_crl: ([crl]) => { const d = igPorCrlDias(crl); return d >= 63 && d <= 97 ? { valor: semanasDias(d), unid: '' } : FORA('9+0 a 13+6 semanas'); },
    peso_hadlock4: ([bpd, hc, ac, fl]) => ({ valor: String(Math.round(pesoHadlock4(bpd, hc, ac, fl))), unid: 'g' }),
    ...Object.fromEntries(Object.entries(HADLOCK_IG).map(([k, f]) => [k, (v) => igHadlock(f(v))])),
};

/** Linhas de medida de um órgão já preenchidas: [{ rotulo, valor, unid }] (inclui os cálculos). */
export function medidasPreenchidas(orgao, e) {
    const lin = [];
    const num = {};
    for (const m of orgao.medidas || []) {
        const n = numero(e.medidas?.[m.id]);
        if (n !== null) { num[m.id] = n; lin.push({ rotulo: m.rotulo, valor: fmt(n), unid: m.unid }); }
    }
    for (const c of orgao.calculos || []) {
        const f = CALCULOS[c.tipo];
        const vals = c.de.map((id) => num[id]);
        if (!f || !vals.every((x) => Number.isFinite(x) && x > 0)) continue;
        const r = f(vals, c);
        if (r) lin.push({ rotulo: c.rotulo, valor: r.valor, unid: r.unid, calculado: true });
    }
    return lin;
}

/** Texto de um órgão conforme o estado. */
export function textoOrgao(orgao, e) {
    if (e.estado === 'nao') return 'Não avaliado.';
    const partes = [];
    if (e.estado === 'normal') partes.push(orgao.normal);
    else {
        for (const id of e.opcoes) { const op = (orgao.opcoes || []).find((x) => x.id === id); if (op) partes.push(op.achado); }
        if (e.livre) partes.push(e.livre.replace(/\s*\n\s*/g, ' '));
    }
    const med = medidasPreenchidas(orgao, e);
    if (med.length) partes.push(`Medidas: ${med.map((m) => `${m.rotulo.toLowerCase()} ${m.valor}${m.unid ? ' ' + m.unid : ''}${m.calculado ? ' (calculado)' : ''}`).join('; ')}.`);
    return partes.join(' ');
}

/** Achados do laudo: [{ orgao, texto }] na ordem do modelo. */
export function montarAchados(modelo, estado) {
    const est = normalizarEstado(modelo, estado);
    return modelo.orgaos.map((o) => ({ orgao: o.nome, texto: textoOrgao(o, est.orgaos[o.id]) }));
}

export const FRASE_SEM_ALTERACOES = 'Exame ultrassonográfico sem alterações significativas nas estruturas avaliadas.';

/** Frases de impressão sugeridas a partir das opções marcadas (o médico edita). */
export function sugerirImpressao(modelo, estado) {
    const est = normalizarEstado(modelo, estado);
    const frases = [];
    for (const o of modelo.orgaos) {
        const e = est.orgaos[o.id];
        if (e.estado !== 'alterado') continue;
        for (const id of e.opcoes) { const op = (o.opcoes || []).find((x) => x.id === id); if (op?.impressao && !frases.includes(op.impressao)) frases.push(op.impressao); }
    }
    return frases.length ? frases : [FRASE_SEM_ALTERACOES];
}

/** Erros que impedem emitir. */
export function validarLaudo(modelo, estado) {
    const est = normalizarEstado(modelo, estado);
    const erros = [];
    for (const o of modelo.orgaos) {
        const e = est.orgaos[o.id];
        if (e.estado === 'alterado' && !e.opcoes.length && !e.livre) erros.push(`${o.nome}: marcado como alterado; escolha uma opção ou descreva.`);
        for (const m of o.medidas || []) { const v = e.medidas[m.id]; if (v && numero(v) === null) erros.push(`${o.nome}: "${m.rotulo}" precisa ser um número.`); }
    }
    if (!est.impressao) erros.push('Escreva a impressão diagnóstica (o botão "Sugerir" ajuda).');
    return erros;
}

const dataBR = (iso) => (iso ? iso.split('-').reverse().join('/') : '');

const linhasImpressao = (t) => String(t || '').split('\n').map((l) => l.trim()).filter(Boolean);

/** Texto simples (Copiar texto e histórico). `paciente`: { nome, idade }. */
export function textoLaudo(modelo, estado, paciente = {}) {
    const est = normalizarEstado(modelo, estado);
    const L = [modelo.titulo.toUpperCase(), `Paciente: ${paciente.nome || '____________'}${paciente.idade ? ` (${paciente.idade})` : ''}`];
    if (est.dataExame) L.push(`Data do exame: ${dataBR(est.dataExame)}`);
    if (est.indicacao) L.push(`Indicação clínica: ${est.indicacao}`);
    L.push('', 'ACHADOS');
    for (const a of montarAchados(modelo, est)) L.push(`${a.orgao}: ${a.texto}`);
    if (est.comentarios) L.push('', `Comentários: ${est.comentarios.replace(/\s*\n\s*/g, ' ')}`);
    L.push('', 'IMPRESSÃO DIAGNÓSTICA', ...linhasImpressao(est.impressao).map((l) => `- ${l}`));
    return L.join('\n');
}

/** Corpo HTML do laudo para a janela de impressão (o cabeçalho e o carimbo vêm de quem imprime). */
export function htmlLaudo(modelo, estado, paciente = {}) {
    const est = normalizarEstado(modelo, estado);
    const p = 'margin:0 0 5px;font-size:10.5pt;line-height:1.4';
    const h = 'margin:12px 0 5px;font-size:11pt;border-bottom:1px solid #000';
    const achados = montarAchados(modelo, est).map((a) => `<p style="${p}"><b>${esc(a.orgao)}:</b> ${esc(a.texto)}</p>`).join('');
    const info = [`<b>Paciente:</b> ${esc(paciente.nome || '__________________________')}${paciente.idade ? ` (${esc(paciente.idade)})` : ''}`];
    if (est.dataExame) info.push(`<b>Data do exame:</b> ${esc(dataBR(est.dataExame))}`);
    return `<p style="${p}">${info.join(' &nbsp;·&nbsp; ')}</p>`
        + (est.indicacao ? `<p style="${p}"><b>Indicação clínica:</b> ${esc(est.indicacao)}</p>` : '')
        + `<h3 style="${h}">ACHADOS</h3>${achados}`
        + (est.comentarios ? `<p style="${p}"><b>Comentários:</b> ${esc(est.comentarios).replace(/\n/g, '<br/>')}</p>` : '')
        + `<h3 style="${h}">IMPRESSÃO DIAGNÓSTICA</h3>${linhasImpressao(est.impressao).map((l) => `<p style="${p}">• ${esc(l)}</p>`).join('')}`;
}

/** Linha do histórico (`user_profiles/{uid}/laudos_us`): guarda o estado, para reabrir e reimprimir. */
export function registroLaudo({ modelo, estado, paciente = {}, local = null, agora = Date.now() }) {
    const t = (x) => String(x ?? '').trim();
    const est = normalizarEstado(modelo, estado);
    return {
        modeloId: modelo.id,
        titulo: modelo.titulo,
        pacienteId: t(paciente.id),
        pacienteNome: t(paciente.name || paciente.nome),
        estado: est,
        texto: textoLaudo(modelo, est, { nome: t(paciente.name || paciente.nome) }),
        localNome: t(local?.nome),
        emitida_em_ms: agora,
        ...(modelo.status === 'proprio' ? { modelo: JSON.parse(JSON.stringify(modelo)) } : {}),   // modelo pessoal: guarda a cópia, para reimprimir igual
    };
}

/** Confere a estrutura de um modelo (usado no teste): ids únicos, cálculos apontando para medidas existentes. */
export function validarModelo(m) {
    const erros = [];
    if (!['a_conferir', 'revisado', 'proprio'].includes(m.status)) erros.push(`${m.id}: status inválido`);
    const ids = new Set();
    for (const o of m.orgaos || []) {
        if (ids.has(o.id)) erros.push(`${m.id}: órgão repetido ${o.id}`); ids.add(o.id);
        if (!o.normal) erros.push(`${o.id}: falta a frase normal`);
        const ops = new Set();
        for (const op of o.opcoes || []) { if (ops.has(op.id)) erros.push(`${o.id}: opção repetida ${op.id}`); ops.add(op.id); if (!op.achado) erros.push(`${o.id}/${op.id}: falta o achado`); }
        const ms = new Set((o.medidas || []).map((x) => x.id));
        for (const c of o.calculos || []) if (!CALCULOS[c.tipo]) erros.push(`${o.id}: cálculo ${c.id} com tipo desconhecido ${c.tipo}`);
        for (const c of o.calculos || []) for (const d of c.de) if (!ms.has(d)) erros.push(`${o.id}: cálculo ${c.id} usa medida inexistente ${d}`);
    }
    return erros;
}
