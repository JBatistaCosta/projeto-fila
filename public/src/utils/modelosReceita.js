// Modelos de receita pessoais: onde ficam (por usuário, valem em qualquer módulo) e exportação/importação em arquivo.
// Sem Firebase aqui, para ter teste (modelosReceita.test.mjs).

export const FORMATO_MODELOS = 'regexmed-modelos-receita';
export const VERSAO_MODELOS = 1;
const MAX_MODELOS = 500;
const MAX_ITENS = 100;
const MAX_TEXTO = 20000;

/** Coleção dos modelos pessoais: pertence ao usuário (não à unidade), então vale no hospital/clínica e no módulo Prescrição. */
export const caminhoModelosPessoais = (uid) => `user_profiles/${uid}/modelos_receita`;

/** Modelos que o próprio usuário criou (pessoais), prontos para gravar em arquivo. */
export function montarExportacao(modelos = [], agora = new Date()) {
    const proprios = modelos.filter((m) => m && (m.scope === 'Pessoal' || m.scope === 'Meu'));
    return {
        formato: FORMATO_MODELOS,
        versao: VERSAO_MODELOS,
        exportado_em: agora.toISOString(),
        modelos: proprios.map((m) => ({
            name: String(m.name || m.templateName || '').trim(),
            items: clonarSeguro(m.items) || [],
            usageCount: Number(m.usageCount) || 0,
        })),
    };
}

/** Copia só dados simples (JSON), descartando funções e chaves perigosas. `undefined` se não for possível. */
function clonarSeguro(valor) {
    try {
        return JSON.parse(JSON.stringify(valor), (k, v) => (k === '__proto__' || k === 'constructor' || k === 'prototype' ? undefined : v));
    } catch { return undefined; }
}

function limitaTextos(v) {
    if (typeof v === 'string') return v.slice(0, MAX_TEXTO);
    if (Array.isArray(v)) return v.map(limitaTextos);
    if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, limitaTextos(x)]));
    return v;
}

/**
 * Lê o texto de um arquivo exportado. Devolve `{ modelos, avisos }` ou `{ erro }`.
 * Cada modelo sai como `{ name, items, usageCount: 0 }`; o que não presta é ignorado e listado em `avisos`.
 */
export function lerImportacao(texto) {
    let dados;
    try { dados = typeof texto === 'string' ? JSON.parse(texto) : texto; } catch { return { erro: 'O arquivo não é um JSON válido.' }; }
    if (!dados || dados.formato !== FORMATO_MODELOS) return { erro: 'Este arquivo não é uma exportação de modelos do RegexMed.' };
    if (Number(dados.versao) > VERSAO_MODELOS) return { erro: 'Arquivo de uma versão mais nova do sistema. Atualize a página e tente de novo.' };
    if (!Array.isArray(dados.modelos)) return { erro: 'O arquivo não tem modelos.' };

    const avisos = [];
    const modelos = [];
    dados.modelos.slice(0, MAX_MODELOS).forEach((m, i) => {
        const name = String(m?.name || '').trim().slice(0, 120);
        const items = Array.isArray(m?.items) ? clonarSeguro(m.items) : null;
        if (!name) return avisos.push(`Modelo ${i + 1}: sem nome, ignorado.`);
        if (!items || !items.length) return avisos.push(`"${name}": sem itens, ignorado.`);
        if (items.length > MAX_ITENS) return avisos.push(`"${name}": itens demais (${items.length}), ignorado.`);
        if (items.some((it) => !it || typeof it !== 'object' || Array.isArray(it))) return avisos.push(`"${name}": item inválido, ignorado.`);
        modelos.push({ name, items: limitaTextos(items), usageCount: 0 });
    });
    if (dados.modelos.length > MAX_MODELOS) avisos.push(`Só os primeiros ${MAX_MODELOS} modelos foram lidos.`);
    return { modelos, avisos };
}

/** Nome que ainda não existe entre os atuais: "Nome", depois "Nome (2)", "Nome (3)"... (sem diferenciar maiúscula). */
export function nomeLivre(nome, existentes = []) {
    const usados = new Set(existentes.map((n) => String(n || '').trim().toLowerCase()));
    if (!usados.has(nome.toLowerCase())) return nome;
    let n = 2;
    while (usados.has(`${nome} (${n})`.toLowerCase())) n++;
    return `${nome} (${n})`;
}
