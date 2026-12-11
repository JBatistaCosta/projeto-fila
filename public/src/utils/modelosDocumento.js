// Modelos de documento criados pelo médico (aba Documentos › "Meus modelos"): um texto com campos {{campo}} e variáveis do paciente @{...}.
// O médico define os campos (texto, texto longo, data, número, sim/não, lista); ao usar, o app mostra um formulário e monta a folha.
// Só estrutura: nenhum texto clínico pronto. Sem Firebase aqui, para ter teste (modelosDocumento.test.mjs).

import { escapeHtml as esc } from './escapeHtml.js';

export const TIPOS_CAMPO = [
    { id: 'texto', rotulo: 'Texto curto' },
    { id: 'longo', rotulo: 'Texto longo' },
    { id: 'data', rotulo: 'Data' },
    { id: 'numero', rotulo: 'Número' },
    { id: 'sim', rotulo: 'Sim / Não' },
    { id: 'lista', rotulo: 'Lista de opções' },
];

/** Variáveis do paciente aceitas no texto, no mesmo padrão do atestado. */
export const VARIAVEIS_PACIENTE = ['Nome do paciente', 'Idade', 'CPF', 'CNS', 'Data de hoje'];

export const MAX = { campos: 30, opcoes: 12, corpo: 6000, nome: 80, rotulo: 80, opcao: 60, valorTexto: 120, valorLongo: 1200 };

const txt = (x) => String(x ?? '').trim();
const semAcento = (t) => t.normalize('NFD').replace(/[̀-ͯ]/g, '');

/** "Motivo da consulta" → "motivo_da_consulta" (nome interno do campo usado em {{...}}). */
export const idDeRotulo = (rotulo) => semAcento(txt(rotulo).toLowerCase()).replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 40);

/** Modelo limpo: campos com id único (gerado do rótulo), opções só em listas, tamanhos limitados. */
export function normalizarModelo(bruto = {}) {
    const usados = new Set();
    const campos = (Array.isArray(bruto.campos) ? bruto.campos : []).slice(0, MAX.campos).map((c) => {
        const rotulo = txt(c?.rotulo).slice(0, MAX.rotulo);
        const tipo = TIPOS_CAMPO.some((t) => t.id === c?.tipo) ? c.tipo : 'texto';
        let id = idDeRotulo(c?.id || rotulo) || 'campo';
        let n = 2; const base = id;
        while (usados.has(id)) id = `${base}_${n++}`;
        usados.add(id);
        const opcoes = tipo === 'lista' ? [...new Set((Array.isArray(c?.opcoes) ? c.opcoes : String(c?.opcoes || '').split(/[,;\n]+/)).map((o) => txt(o).slice(0, MAX.opcao)).filter(Boolean))].slice(0, MAX.opcoes) : [];
        return { id, rotulo, tipo, opcoes };
    });
    return {
        nome: txt(bruto.nome).slice(0, MAX.nome),
        titulo: txt(bruto.titulo).slice(0, MAX.nome).toUpperCase(),
        campos,
        corpo: String(bruto.corpo ?? '').slice(0, MAX.corpo),
    };
}

/** Campos {{x}} citados no texto (sem repetir). */
export const camposCitados = (corpo) => [...new Set([...String(corpo || '').matchAll(/\{\{\s*([a-z0-9_]+)\s*\}\}/g)].map((m) => m[1]))];

/** Variáveis @{...} do texto que não existem (ex.: erro de digitação). */
export const variaveisDesconhecidas = (corpo) => [...String(corpo || '').matchAll(/@\{([^}]*)\}/g)].map((m) => m[1].trim()).filter((v) => !VARIAVEIS_PACIENTE.some((k) => k.toLowerCase() === v.toLowerCase()));

/** Erros que impedem de salvar o modelo (lista vazia = pode salvar). */
export function validarModelo(bruto) {
    const m = normalizarModelo(bruto);
    const erros = [];
    if (!m.nome) erros.push('Dê um nome ao modelo.');
    if (!m.titulo) erros.push('Informe o título que sai impresso (ex.: DECLARAÇÃO).');
    if (!txt(m.corpo)) erros.push('Escreva o texto do documento.');
    if (m.campos.some((c) => !c.rotulo)) erros.push('Todo campo precisa de um nome.');
    if (m.campos.some((c) => c.tipo === 'lista' && c.opcoes.length < 2)) erros.push('Lista de opções precisa de ao menos 2 opções.');
    const ids = new Set(m.campos.map((c) => c.id));
    const faltam = camposCitados(m.corpo).filter((c) => !ids.has(c));
    if (faltam.length) erros.push(`O texto usa campo que não existe: {{${faltam[0]}}}.`);
    const vars = variaveisDesconhecidas(m.corpo);
    if (vars.length) erros.push(`Variável desconhecida: @{${vars[0]}}. Use: ${VARIAVEIS_PACIENTE.join(', ')}.`);
    return erros;
}

/** Valores iniciais do formulário de um modelo. */
export function valoresIniciais(modelo) {
    return Object.fromEntries(normalizarModelo(modelo).campos.map((c) => [c.id, c.tipo === 'sim' ? false : '']));
}

/** Valores limpos conforme o tipo de cada campo. */
export function normalizarValoresModelo(modelo, brutos = {}) {
    const saida = {};
    for (const c of normalizarModelo(modelo).campos) {
        const v = brutos[c.id];
        if (c.tipo === 'sim') saida[c.id] = v === true;
        else if (c.tipo === 'numero') saida[c.id] = /^-?\d+([.,]\d+)?$/.test(txt(v)) ? txt(v).replace('.', ',') : '';
        else if (c.tipo === 'data') saida[c.id] = /^\d{4}-\d{2}-\d{2}$/.test(txt(v)) ? txt(v) : '';
        else if (c.tipo === 'lista') saida[c.id] = c.opcoes.includes(txt(v)) ? txt(v) : '';
        else saida[c.id] = txt(v).slice(0, c.tipo === 'longo' ? MAX.valorLongo : MAX.valorTexto);
    }
    return saida;
}

const dataBR = (iso) => { const [a, m, d] = iso.split('-'); return `${d}/${m}/${a}`; };
const LACUNA = '__________';

/** Valor do campo como texto (vazio vira lacuna para escrever à mão). */
export function valorComoTexto(campo, valor) {
    if (campo.tipo === 'sim') return valor === true ? 'Sim' : 'Não';
    if (!txt(valor)) return LACUNA;
    return campo.tipo === 'data' ? dataBR(valor) : txt(valor);
}

function trocar(corpo, modelo, valores, paciente, formato) {
    const v = normalizarValoresModelo(modelo, valores);
    const porId = Object.fromEntries(normalizarModelo(modelo).campos.map((c) => [c.id, c]));
    const vars = { 'nome do paciente': paciente.nome || LACUNA, idade: paciente.idade || LACUNA, cpf: paciente.cpf || LACUNA, cns: paciente.cns || LACUNA, 'data de hoje': paciente.hoje || LACUNA };
    return String(corpo)
        .replace(/@\{([^}]*)\}/g, (_, k) => formato(vars[k.trim().toLowerCase()] ?? `@{${k}}`))
        .replace(/\{\{\s*([a-z0-9_]+)\s*\}\}/g, (todo, id) => (porId[id] ? formato(valorComoTexto(porId[id], v[id])) : todo));
}

/** HTML do texto do documento (escapado; quebras de linha viram <br>). `paciente`: { nome, idade, cpf, cns, hoje } já formatados. */
export function htmlModelo(modelo, valores, paciente = {}) {
    const m = normalizarModelo(modelo);
    return `<div style="font-size:11.5pt;line-height:1.7;text-align:justify">${trocar(esc(m.corpo), m, valores, paciente, esc).replace(/\n/g, '<br/>')}</div>`;
}

/** Texto simples (Copiar texto e histórico). */
export function textoModelo(modelo, valores, paciente = {}) {
    const m = normalizarModelo(modelo);
    return `${m.titulo}\n${trocar(m.corpo, m, valores, paciente, (x) => x)}`;
}

/** Cópia de um modelo para duplicar. */
export const duplicarModelo = (modelo) => ({ ...normalizarModelo(modelo), nome: `${txt(modelo?.nome)} (cópia)`.slice(0, MAX.nome) });

/** Linha do histórico (`documentos_emitidos`) de um documento feito de modelo próprio: guarda uma cópia do modelo, para reimprimir igual mesmo se o modelo mudar. */
export function registroModelo({ modelo, valores, paciente = {}, local = null, agora = Date.now(), textoImpresso = '' }) {
    const m = normalizarModelo(modelo);
    return {
        tipoId: 'modelo',
        titulo: m.titulo,
        pacienteId: txt(paciente.id),
        pacienteNome: txt(paciente.name || paciente.nome),
        modelo: m,
        valores: normalizarValoresModelo(m, valores),
        texto: textoImpresso || textoModelo(m, valores, { nome: txt(paciente.name || paciente.nome) }),
        localNome: txt(local?.nome),
        emitida_em_ms: agora,
    };
}
