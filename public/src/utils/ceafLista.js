// Lista do Ministério da Saúde (elenco do CEAF por grupo e CIDs do PCDT, arquivo de 2022, a conferir).
// Dados em data/ceafLista.js (GERADO por scripts/gerar-lista-ceaf.py). Aqui só a busca. Só informa, nunca bloqueia.
import { CEAF_LISTA } from '../data/ceafLista.js';

const chaveNome = (t) => String(t ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().replace(/[^A-Z+]/g, '');
// Nomes da lista do Ministério que não são o princípio ativo puro (insulinas por "tipo de ação")
const ALIAS = {
    'INSULINAGLARGINA': 'INSULINAANALOGADEACAOPROLONGADA', 'INSULINADEGLUDECA': 'INSULINAANALOGADEACAOPROLONGADA',
    'INSULINALISPRO': 'INSULINAANALOGADEACAORAPIDA', 'INSULINAASPARTE': 'INSULINAANALOGADEACAORAPIDA',
};
const SUFIXOS = /^(SOLUCAO|SUSPENSAO|MEGLUMINA|LAR|INJETAVEL|COLIRIO|FRASCO)/;

/** Linhas da lista do Ministério para o ativo ("adalimumabe", "formoterol + budesonida"). Aceita dose depois do nome. */
export function linhasDaLista(ativo, lista = CEAF_LISTA) {
    const k0 = chaveNome(String(ativo ?? '').split(/\d/)[0]);
    if (!k0) return [];
    const k = ALIAS[k0] || k0;
    const partes = k.includes('+') ? k.split('+').sort().join('+') : k;
    return lista.filter((l) => {
        const c = l.chave.includes('+') ? l.chave.split('+').sort().join('+') : l.chave;
        return c === partes || (c.startsWith(partes) && SUFIXOS.test(c.slice(partes.length)));
    });
}

/** Grupos (1A, 1B, 2...) do ativo na lista do Ministério, sem repetir. */
export function gruposDaLista(ativo, lista) {
    return [...new Set(linhasDaLista(ativo, lista).map((l) => l.grupo))];
}

/** CIDs preconizados pelo PCDT para o ativo (união das apresentações), ordenados. */
export function cidsDaLista(ativo, lista) {
    return [...new Set(linhasDaLista(ativo, lista).flatMap((l) => l.cids))].sort();
}
