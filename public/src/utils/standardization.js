// src/utils/standardization.js
// Define se um medicamento é "padronizado" na instituição, isto é, faz parte da lista
// normal da unidade (`institutions/{id}/standardized_medications`).

/**
 * @param {Object}  p
 * @param {string}  p.source            'personal'|'catalog'|'regular'|'institutional'|'global'
 * @param {string}  p.id                id do medicamento
 * @param {Object}  p.data              documento do medicamento
 * @param {Map}     [p.institutionalIds] lista padronizada da instituição (id → doc)
 * @returns {true|false|null} true = padronizado; false = fora da lista (pedido especial);
 *                            null = a instituição não mantém lista, então não há base para chamar de especial
 */
export function isStandardizedForInstitution({ source, id, data = {}, institutionalIds } = {}) {
    const explicit = data?.is_standardized;
    const listSize = institutionalIds?.size || 0;

    // Catálogo local: vale o campo "Padronizado" marcado no cadastro
    if (source === 'catalog') return !!explicit;

    // Veio da própria lista da instituição: o documento é o da instituição
    if (source === 'institutional' || source === 'regular') {
        return explicit === false ? false : true;
    }

    // Global ou favorito cujo id consta na lista: vale o documento da instituição,
    // não o campo `is_standardized` do catálogo global (o ETL grava sempre false)
    const instDoc = institutionalIds?.get?.(id);
    if (instDoc) return instDoc.is_standardized === false ? false : true;

    // Global ou favorito fora da lista: só é "fora da lista" se a instituição mantém uma lista
    return listSize > 0 ? false : null;
}
