// src/utils/paginacao.js
// Paginação simples de listas em memória (histórico de receitas do módulo Prescrição).

export const POR_PAGINA = 10;

/** Devolve a fatia da página (1 = primeira); a página é ajustada aos limites da lista. */
export function paginar(lista, pagina = 1, porPagina = POR_PAGINA) {
    const total = lista.length;
    const paginas = Math.max(1, Math.ceil(total / porPagina));
    const atual = Math.min(Math.max(1, Math.trunc(Number(pagina)) || 1), paginas);
    const ini = (atual - 1) * porPagina;
    return { itens: lista.slice(ini, ini + porPagina), pagina: atual, paginas, total, de: total ? ini + 1 : 0, ate: Math.min(total, ini + porPagina) };
}
