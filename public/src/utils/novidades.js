// src/utils/novidades.js
// Área de novidades do sistema: regras puras (validar, ordenar, contar não lidas). Sem Firebase, sem tela.
// As entradas ficam em `novidades/{id}` (editadas pelo Super Admin). Ver docs/novidades-do-sistema.md.

export const CHAVE_LIDAS = 'novidades_lidas';
export const MAX_TITULO = 90;
export const MAX_RESUMO = 280;
export const MAX_MUDANCA = 220;
export const MAX_MUDANCAS = 20;

const limpa = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();

/** Transforma o texto digitado (uma mudança por linha, com ou sem "-"/"•") em lista limpa. */
export function mudancasDoTexto(texto) {
    return String(texto ?? '').split(/\r?\n/).map((l) => limpa(l.replace(/^\s*[-•*]\s*/, ''))).filter(Boolean);
}

/** Valida e normaliza uma entrada. Devolve `{ ok, erros, doc }`. Só texto simples: nada de HTML. */
export function validarNovidade(e = {}) {
    const erros = [];
    const titulo = limpa(e.titulo), resumo = limpa(e.resumo);
    const mudancas = (Array.isArray(e.mudancas) ? e.mudancas : mudancasDoTexto(e.mudancas)).map(limpa).filter(Boolean);
    const data = String(e.data ?? '').trim();
    if (!titulo) erros.push('Escreva o título.');
    else if (titulo.length > MAX_TITULO) erros.push(`Título com até ${MAX_TITULO} letras.`);
    if (!resumo) erros.push('Escreva o resumo (uma ou duas frases).');
    else if (resumo.length > MAX_RESUMO) erros.push(`Resumo com até ${MAX_RESUMO} letras.`);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(data) || Number.isNaN(Date.parse(data))) erros.push('Escolha a data.');
    if (mudancas.length > MAX_MUDANCAS) erros.push(`No máximo ${MAX_MUDANCAS} mudanças.`);
    if (mudancas.some((m) => m.length > MAX_MUDANCA)) erros.push(`Cada mudança com até ${MAX_MUDANCA} letras.`);
    return {
        ok: !erros.length, erros,
        doc: { titulo, resumo, mudancas, data, versao: limpa(e.versao).slice(0, 40), publicado: e.publicado === true },
    };
}

/** Mais nova primeiro (data, depois momento da criação). Não altera a lista de entrada. */
export function ordenarNovidades(lista = []) {
    return [...lista].sort((a, b) => String(b.data || '').localeCompare(String(a.data || '')) || (b.criadoMs || 0) - (a.criadoMs || 0));
}

/** Só as publicadas (o servidor já filtra; aqui é a segunda barreira), da mais nova para a mais antiga. */
export function visiveis(lista = []) { return ordenarNovidades(lista.filter((n) => n && n.publicado === true)); }

export const idsNaoLidos = (lista, lidas) => { const s = new Set(lidas || []); return visiveis(lista).filter((n) => !s.has(n.id)).map((n) => n.id); };
export const contarNaoLidas = (lista, lidas) => idsNaoLidos(lista, lidas).length;
export const marcarLidas = (lista, lidas) => [...new Set([...(lidas || []), ...visiveis(lista).map((n) => n.id)])];

/** Lê/grava os ids lidos no navegador (nada vai ao servidor). Tolera armazenamento indisponível. */
export function lerLidas(storage = globalThis.localStorage) {
    try { const v = JSON.parse(storage.getItem(CHAVE_LIDAS) || '[]'); return Array.isArray(v) ? v.filter((x) => typeof x === 'string') : []; } catch { return []; }
}
export function gravarLidas(ids, storage = globalThis.localStorage) {
    try { storage.setItem(CHAVE_LIDAS, JSON.stringify(ids.slice(-500))); } catch { /* sem armazenamento: só não lembra */ }
}

export const dataBr = (iso) => (/^\d{4}-\d{2}-\d{2}$/.test(iso || '') ? iso.split('-').reverse().join('/') : '');
