// Documentos personalizados do médico sem unidade (aba "Documentos"): formulários preenchíveis que viram uma folha impressa.
// 1ª entrega: curva glicêmica e curva pressórica (grades em branco para o PACIENTE anotar em casa).
// Só estrutura: nenhum valor de referência, meta ou conduta clínica. Sem Firebase aqui, para ter teste (documentosPersonalizados.test.mjs).

import { escapeHtml as esc } from './escapeHtml.js';

const LIMITES = { dias: [1, 31], medidas: [1, 3] };
const ate = (v, [min, max], padrao) => {
    const n = Math.trunc(Number(v));
    return Number.isFinite(n) && n >= min && n <= max ? n : padrao;
};

/** Momentos sugeridos da curva glicêmica diária (o médico marca os que quer). "Após" vira "1 h" ou "2 h" conforme o campo `apos`. */
export const MOMENTOS_GLICEMIA = [
    { id: 'jejum', rotulo: 'Jejum' },
    { id: 'pos-cafe', rotulo: 'Após o café' },
    { id: 'pre-almoco', rotulo: 'Antes do almoço' },
    { id: 'pos-almoco', rotulo: 'Após o almoço' },
    { id: 'pre-jantar', rotulo: 'Antes do jantar' },
    { id: 'pos-jantar', rotulo: 'Após o jantar' },
    { id: 'deitar', rotulo: 'Ao deitar' },
    { id: 'madrugada', rotulo: 'Madrugada (3 h)' },
];

/** Nome do momento: "Após o café" vira "1 h após o café" ou "2 h após o café" conforme `apos`. */
const rotuloMomento = (id, apos) => {
    const r = MOMENTOS_GLICEMIA.find((m) => m.id === id)?.rotulo || id;
    return /^Após/.test(r) ? `${apos} h ${r.charAt(0).toLowerCase()}${r.slice(1)}` : r;
};
const listaOutros = (texto) => String(texto || '').split(/[,;]+/).map((x) => x.trim()).filter(Boolean).slice(0, 6);

export const PERIODOS_PA = [
    { id: 'manha', rotulo: 'Manhã' },
    { id: 'tarde', rotulo: 'Tarde' },
    { id: 'noite', rotulo: 'Noite' },
];

/** Lista os campos que o médico preenche em cada documento. tipo: numero | selecao | multi | texto | longo | sim */
export const TIPOS_DOCUMENTO = [
    {
        id: 'curva-glicemica',
        titulo: 'CURVA GLICÊMICA',
        rotulo: 'Curva glicêmica',
        descricao: 'Folha para o paciente anotar a glicemia em vários momentos do dia (glicemia capilar) ou nos tempos de um teste de tolerância.',
        campos: [
            { id: 'modelo', rotulo: 'Modelo', tipo: 'selecao', padrao: 'diario', opcoes: [['diario', 'Diária (glicemia capilar, por dia)'], ['tolerancia', 'Teste de tolerância (tempos em minutos)']] },
            { id: 'dias', rotulo: 'Quantos dias (modelo diária)', tipo: 'numero', padrao: 7, min: 1, max: 31, so: { modelo: 'diario' } },
            { id: 'momentos', rotulo: 'Momentos da medida (modelo diária)', tipo: 'multi', padrao: ['jejum', 'pos-cafe', 'pre-almoco', 'pos-almoco', 'pre-jantar', 'pos-jantar'], opcoes: MOMENTOS_GLICEMIA.map((m) => [m.id, m.rotulo]), so: { modelo: 'diario' } },
            { id: 'apos', rotulo: 'Medida depois da refeição: quanto tempo após', tipo: 'selecao', padrao: '2', opcoes: [['1', '1 hora após'], ['2', '2 horas após']], so: { modelo: 'diario' } },
            { id: 'outros', rotulo: 'Outros horários (opcional, separados por vírgula; ex.: 15h, 22h)', tipo: 'texto', padrao: '', so: { modelo: 'diario' } },
            { id: 'tempos', rotulo: 'Tempos em minutos, separados por vírgula (teste de tolerância)', tipo: 'texto', padrao: '0, 60, 120', so: { modelo: 'tolerancia' } },
            { id: 'carga', rotulo: 'Carga de glicose (teste de tolerância; você define)', tipo: 'texto', padrao: '', so: { modelo: 'tolerancia' } },
            { id: 'orientacao', rotulo: 'Orientações ao paciente (opcional)', tipo: 'longo', padrao: '' },
        ],
    },
    {
        id: 'curva-pressorica',
        titulo: 'CURVA PRESSÓRICA',
        rotulo: 'Curva pressórica',
        descricao: 'Folha para o paciente anotar a pressão arterial em casa, por dia e período (manhã, tarde, noite).',
        campos: [
            { id: 'dias', rotulo: 'Quantos dias', tipo: 'numero', padrao: 7, min: 1, max: 31 },
            { id: 'periodos', rotulo: 'Períodos do dia', tipo: 'multi', padrao: ['manha', 'noite'], opcoes: PERIODOS_PA.map((p) => [p.id, p.rotulo]) },
            { id: 'medidas', rotulo: 'Medidas por período', tipo: 'numero', padrao: 3, min: 1, max: 3 },
            { id: 'fc', rotulo: 'Incluir frequência cardíaca (FC)', tipo: 'sim', padrao: false },
            { id: 'orientacao', rotulo: 'Orientações ao paciente (opcional)', tipo: 'longo', padrao: '' },
        ],
    },
    {
        id: 'acompanhamento-glicemia-pa',
        titulo: 'ACOMPANHAMENTO DE GLICEMIA E PRESSÃO ARTERIAL',
        rotulo: 'Glicemia e pressão juntas',
        descricao: 'Uma folha só para o paciente anotar glicemia e pressão arterial nos mesmos horários, dia a dia.',
        campos: [
            { id: 'dias', rotulo: 'Quantos dias', tipo: 'numero', padrao: 7, min: 1, max: 31 },
            { id: 'momentos', rotulo: 'Horários das medidas (glicemia e pressão juntas)', tipo: 'multi', padrao: ['jejum', 'pos-almoco', 'deitar'], opcoes: MOMENTOS_GLICEMIA.map((m) => [m.id, m.rotulo]) },
            { id: 'apos', rotulo: 'Depois da refeição: quanto tempo após', tipo: 'selecao', padrao: '2', opcoes: [['1', '1 hora após'], ['2', '2 horas após']] },
            { id: 'outros', rotulo: 'Outros horários (opcional, separados por vírgula; ex.: 15h, 22h)', tipo: 'texto', padrao: '' },
            { id: 'so_glicemia', rotulo: 'Horários em que mede só a glicemia, sem pressão (opcional)', tipo: 'multi', padrao: [], opcoes: MOMENTOS_GLICEMIA.map((m) => [m.id, m.rotulo]) },
            { id: 'fc', rotulo: 'Incluir frequência cardíaca (FC) junto da pressão', tipo: 'sim', padrao: false },
            { id: 'orientacao', rotulo: 'Orientações ao paciente (opcional)', tipo: 'longo', padrao: '' },
        ],
    },
];

export const acharTipo = (id) => TIPOS_DOCUMENTO.find((t) => t.id === id) || null;

/** Valores iniciais de um tipo (cópia: o formulário pode mexer à vontade). */
export function valoresPadrao(tipoId) {
    const t = acharTipo(tipoId);
    if (!t) return {};
    return Object.fromEntries(t.campos.map((c) => [c.id, Array.isArray(c.padrao) ? [...c.padrao] : c.padrao]));
}

/** O campo só aparece quando a condição `so` vale (ex.: dias só no modelo diária). */
export const campoVisivel = (campo, valores) => !campo.so || Object.entries(campo.so).every(([k, v]) => valores?.[k] === v);

/** Valores limpos: números dentro dos limites, listas só com opções conhecidas (na ordem do tipo). */
export function normalizarValores(tipoId, brutos = {}) {
    const t = acharTipo(tipoId);
    if (!t) return {};
    const saida = {};
    for (const c of t.campos) {
        const v = brutos[c.id];
        if (c.tipo === 'numero') saida[c.id] = ate(v, [c.min ?? LIMITES.dias[0], c.max ?? LIMITES.dias[1]], c.padrao);
        else if (c.tipo === 'selecao') saida[c.id] = c.opcoes.some(([k]) => k === v) ? v : c.padrao;
        else if (c.tipo === 'multi') { const marcados = new Set(Array.isArray(v) ? v : []); saida[c.id] = c.opcoes.map(([k]) => k).filter((k) => marcados.has(k)); }
        else if (c.tipo === 'sim') saida[c.id] = v === true;
        else saida[c.id] = String(v ?? '').trim().slice(0, c.tipo === 'longo' ? 600 : 120);
    }
    return saida;
}

/** Erros que impedem de gerar a folha (lista vazia = pode imprimir). */
export function validarValores(tipoId, brutos = {}) {
    const v = normalizarValores(tipoId, brutos);
    const erros = [];
    if (tipoId === 'curva-glicemica') {
        if (v.modelo === 'diario' && !v.momentos.length && !String(v.outros || '').trim()) erros.push('Marque ao menos um momento da medida ou digite um horário.');
        if (v.modelo === 'tolerancia' && !temposDe(v.tempos).length) erros.push('Informe ao menos um tempo em minutos (ex.: 0, 60, 120).');
    }
    if (tipoId === 'acompanhamento-glicemia-pa' && !v.momentos.length && !listaOutros(v.outros).length) erros.push('Marque ao menos um horário ou digite um horário.');
    if (tipoId === 'curva-pressorica' && !v.periodos.length) erros.push('Marque ao menos um período do dia.');
    return erros;
}

/** "0, 60, 120" → [0, 60, 120] (só inteiros de 0 a 600, sem repetir, em ordem; no máximo 12). */
export function temposDe(texto) {
    const lista = String(texto || '').split(/[,;\s]+/).map((x) => Number(x)).filter((n) => Number.isInteger(n) && n >= 0 && n <= 600);
    return [...new Set(lista)].sort((a, b) => a - b).slice(0, 12);
}

const rotuloDe = (lista, id) => lista.find((x) => x.id === id)?.rotulo || id;

/**
 * Descrição neutra da grade: cabeçalhos em dois níveis (grupos) e quantas linhas em branco.
 * { colunas: [{grupo, rotulo}], linhas, primeira: 'Dia'|'Data', unidade }
 */
export function montarGrade(tipoId, valores) {
    const v = normalizarValores(tipoId, valores);
    if (tipoId === 'curva-glicemica') {
        if (v.modelo === 'tolerancia') {
            return { colunas: temposDe(v.tempos).map((t) => ({ grupo: '', rotulo: t === 0 ? 'Jejum (0 min)' : `${t} min` })), linhas: 1, primeira: 'Data', unidade: 'Glicemia em mg/dL' };
        }
        const colunas = [...v.momentos.map((m) => ({ grupo: '', rotulo: rotuloMomento(m, v.apos) })), ...listaOutros(v.outros).map((r) => ({ grupo: '', rotulo: r.slice(0, 30) }))];
        return { colunas, linhas: v.dias, primeira: 'Dia / data', unidade: 'Glicemia em mg/dL' };
    }
    if (tipoId === 'acompanhamento-glicemia-pa') {
        const horarios = [...v.momentos.map((m) => ({ nome: rotuloMomento(m, v.apos), pa: !v.so_glicemia.includes(m) })), ...listaOutros(v.outros).map((r) => ({ nome: r.slice(0, 30), pa: true }))];
        const colunas = horarios.flatMap((h) => [{ grupo: h.nome, rotulo: 'Glicemia' }, ...(h.pa ? [{ grupo: h.nome, rotulo: 'PA' }] : []), ...(h.pa && v.fc ? [{ grupo: h.nome, rotulo: 'FC' }] : [])]);
        return { colunas, linhas: v.dias, primeira: 'Dia / data', unidade: 'Glicemia em mg/dL; PA em mmHg (sistólica/diastólica)' };
    }
    if (tipoId === 'curva-pressorica') {
        const colunas = [];
        for (const p of v.periodos) {
            const g = rotuloDe(PERIODOS_PA, p);
            colunas.push({ grupo: g, rotulo: 'Hora' });
            for (let i = 1; i <= v.medidas; i++) colunas.push({ grupo: g, rotulo: v.medidas > 1 ? `PA ${i} (mmHg)` : 'PA (mmHg)' });
            if (v.fc) colunas.push({ grupo: g, rotulo: 'FC (bpm)' });
        }
        return { colunas, linhas: v.dias, primeira: 'Dia / data', unidade: 'PA em mmHg (sistólica/diastólica)' };
    }
    return { colunas: [], linhas: 0, primeira: '', unidade: '' };
}

const CEL = 'border:1px solid #000;padding:0 3px;text-align:center;font-size:8.5pt;';
const larg = (c) => (/^PA/.test(c.rotulo) ? 'min-width:64px;' : '');   // cabe "120/80"


/** HTML da folha (tabela + orientações), com estilos embutidos. `paciente`: { nome, idade } já formatados. */
export function htmlDocumento(tipoId, valores, paciente = {}) {
    const t = acharTipo(tipoId);
    if (!t) return '';
    const v = normalizarValores(tipoId, valores);
    const g = montarGrade(tipoId, v);
    const temGrupo = g.colunas.some((c) => c.grupo);
    const grupos = [];
    g.colunas.forEach((c) => { const ult = grupos[grupos.length - 1]; if (ult && ult.nome === c.grupo) ult.n++; else grupos.push({ nome: c.grupo, n: 1 }); });
    const altura = g.linhas > 14 ? '22px' : g.linhas > 8 ? '28px' : '34px';
    const cab1 = temGrupo
        ? `<tr><th rowspan="2" style="${CEL}background:#eee;width:62px">${esc(g.primeira)}</th>${grupos.map((x) => `<th colspan="${x.n}" style="${CEL}background:#eee">${esc(x.nome)}</th>`).join('')}</tr><tr>${g.colunas.map((c) => `<th style="${CEL}${larg(c)}background:#f6f6f6;font-weight:600">${esc(c.rotulo)}</th>`).join('')}</tr>`
        : `<tr><th style="${CEL}background:#eee;width:62px">${esc(g.primeira)}</th>${g.colunas.map((c) => `<th style="${CEL}${larg(c)}background:#eee">${esc(c.rotulo)}</th>`).join('')}</tr>`;
    const corpo = Array.from({ length: g.linhas }, (_, i) => `<tr style="height:${altura}"><td style="${CEL}">${g.linhas > 1 ? `${i + 1}º ` : ''}__/__</td>${g.colunas.map((c) => `<td style="${CEL}${larg(c)}"></td>`).join('')}</tr>`).join('');
    const linhaPac = `<p style="margin:0 0 6px;font-size:10.5pt"><b>Paciente:</b> ${esc(paciente.nome || '__________________________')}${paciente.idade ? ` (${esc(paciente.idade)})` : ''}</p>`;
    const extra = tipoId === 'curva-glicemica' && v.modelo === 'tolerancia' ? `<p style="margin:0 0 6px;font-size:10.5pt"><b>Carga de glicose:</b> ${esc(v.carga) || '______________________'}</p>` : '';
    const orient = v.orientacao ? `<p style="margin:10px 0 0;font-size:10pt"><b>Orientações:</b> ${esc(v.orientacao).replace(/\n/g, '<br/>')}</p>` : '';
    return `${linhaPac}${extra}<p style="margin:0 0 6px;font-size:9pt;color:#333">${esc(g.unidade)}. Anote os valores e, se quiser, observações (remédios, sintomas) no verso.</p>`
        + `<table style="border-collapse:collapse;width:100%;table-layout:auto"><thead>${cab1}</thead><tbody>${corpo}</tbody></table>${orient}`;
}

/** Texto simples da folha (para "Copiar texto" e para o histórico). */
export function textoDocumento(tipoId, valores, paciente = {}) {
    const t = acharTipo(tipoId);
    if (!t) return '';
    const v = normalizarValores(tipoId, valores);
    const g = montarGrade(tipoId, v);
    const nomes = g.colunas.map((c) => (c.grupo ? `${c.grupo}: ${c.rotulo}` : c.rotulo));
    const linhas = [t.titulo, `Paciente: ${paciente.nome || '____________'}${paciente.idade ? ` (${paciente.idade})` : ''}`];
    if (tipoId === 'curva-glicemica' && v.modelo === 'tolerancia') linhas.push(`Carga de glicose: ${v.carga || '____________'}`);
    linhas.push(g.unidade, `Registrar em ${g.linhas} linha(s) (${g.primeira}): ${nomes.join(' | ')}`);
    if (v.orientacao) linhas.push(`Orientações: ${v.orientacao}`);
    return linhas.join('\n');
}

/** Linha do histórico (`user_profiles/{uid}/documentos_emitidos`): guarda os valores do formulário, para reimprimir. */
export function registroDocumento({ tipoId, valores, paciente = {}, local = null, agora = Date.now() }) {
    const t = acharTipo(tipoId);
    const texto = (x) => String(x ?? '').trim();
    return {
        tipoId: texto(tipoId),
        titulo: t ? t.titulo : texto(tipoId).toUpperCase(),
        pacienteId: texto(paciente.id),
        pacienteNome: texto(paciente.name || paciente.nome),
        valores: normalizarValores(tipoId, valores),
        texto: textoDocumento(tipoId, valores, { nome: texto(paciente.name || paciente.nome) }),
        localNome: texto(local?.nome),
        emitida_em_ms: agora,
    };
}
