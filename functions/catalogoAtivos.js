'use strict';
/**
 * Catálogo interno de princípios ativos e associações (coleção `active_catalog`).
 * O Sync só CRIA fichas que ainda não existem; nunca altera nem apaga uma ficha existente
 * (classe, observações e correções feitas à mão ficam protegidas).
 */

const COLECAO = 'active_catalog';

const semAcento = (t) => String(t ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
const slug = (t) => semAcento(t).replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');

/** Soma ao mapa as fichas de um perfil: uma por ativo e, se houver 2 ou mais, uma da associação. */
function coletarFichas(ativos, mapa) {
    const lista = (Array.isArray(ativos) ? ativos : []).filter((a) => a && a.nome && a.tipo !== 'veiculo');
    for (const a of lista) {
        const id = `a_${slug(a.nome)}`;
        if (id !== 'a_' && !mapa.has(id)) mapa.set(id, { kind: 'ativo', nome: a.nome, tipo: a.tipo ?? 'ativo' });
    }
    if (lista.length > 1) {
        const ordenados = [...lista].sort((x, y) => slug(x.nome).localeCompare(slug(y.nome)));
        const id = `x_${ordenados.map((a) => slug(a.nome)).join('__')}`;
        if (!mapa.has(id)) {
            mapa.set(id, { kind: 'associacao', nome: lista.map((a) => a.nome).join(' + '), membros: ordenados.map((a) => `a_${slug(a.nome)}`) });
        }
    }
}

/** Cria só as fichas que faltam (em lotes). Devolve quantas criou. */
async function semearCatalogo(db, FieldValue, mapa) {
    const ids = [...mapa.keys()];
    let criadas = 0;
    for (let i = 0; i < ids.length; i += 300) {
        const fatia = ids.slice(i, i + 300);
        const refs = fatia.map((id) => db.collection(COLECAO).doc(id));
        const snaps = await db.getAll(...refs);
        const batch = db.batch();
        let ops = 0;
        snaps.forEach((s, k) => {
            if (s.exists) return;
            batch.set(refs[k], { ...mapa.get(fatia[k]), origem: 'sync', criado_em: FieldValue.serverTimestamp() });
            ops++;
        });
        if (ops) await batch.commit();
        criadas += ops;
    }
    return criadas;
}

module.exports = { COLECAO, slug, coletarFichas, semearCatalogo };
