// Medicamento escolhido no catálogo para um item da receita.
// O código do medicamento (`id`) fica guardado no item (`item.catalog.id`), invisível ao médico,
// e é o que mantém o item "vinculado" ao banco de dados. Junto vão os identificadores das substâncias
// (`ativos_ids`, `associacao_id`, `ativo_catalogo_id`, `primary_substance_id`, `substance_ids`). Os dados de exibição ficam em `item.display`.
import { medDisplayLines, NOME_RECEITA } from './medDisplay.js';
import { getTarjaInfo, getReceitaBadge } from './controlType.js';

/** Extrai só o nome da classe terapêutica, removendo o código numérico */
export function getTherapeuticClassShort(therapeuticClass) {
    if (!therapeuticClass) return '';
    const m = (therapeuticClass + '').match(/[-–]\s*(.+)$/);
    return m ? m[1].trim() : therapeuticClass.trim();
}

/** Monta o medicamento escolhido a partir dos `data-*` da linha clicada na busca. */
export function pickedMedFromDataset(ds = {}) {
    let display = null;
    try { display = JSON.parse(ds.display || 'null'); } catch (_) { /* dado inválido: sem exibição extra */ }
    const lista = (t) => String(t || '').split('|').map((x) => x.trim()).filter(Boolean);
    return {
        id:                ds.id || null,
        source:            ds.source || null,
        registro_anvisa:   (ds.registro || '').trim() || null,
        control_type:      (ds.controlType || '').trim() || null,
        therapeutic_class: (ds.therapeuticClass || '').trim() || null,
        is_high_alert:     ds.isHighAlert === 'true',
        hospital_only:     ds.hospitalOnly === 'true',
        // identificadores das substâncias: ativos no catálogo de ativos (a_..., x_...) e na coleção `substances`
        ativos_ids:           lista(ds.ativosIds),
        associacao_id:        (ds.associacaoId || '').trim() || null,
        ativo_catalogo_id:    (ds.ativoCatalogoId || '').trim() || null,
        primary_substance_id: (ds.primarySubstanceId || '').trim() || null,
        substance_ids:        lista(ds.substanceIds),
        display,
    };
}

/** O item da receita está vinculado a um medicamento do catálogo? (tem o código guardado) */
export function isLinkedItem(item) {
    return !!(item && !item.isObs && item.catalog && item.catalog.id);
}

/**
 * Medicamento escolhido a partir de um item já na receita (ao editar).
 * Itens sem código (texto livre ou receitas antigas) voltam como `null`: continuam texto livre.
 */
export function restorePickedMed(item) {
    if (!isLinkedItem(item)) return null;
    return { ...item.catalog, display: item.display || null };
}

/** O que o card do medicamento vinculado mostra: título, apresentação, substâncias e selos. */
export function pickedCardModel(picked, name = '') {
    const lines = medDisplayLines(picked?.display, name, NOME_RECEITA);
    const badges = [];

    const classShort = getTherapeuticClassShort(picked?.therapeutic_class);
    if (classShort) badges.push({ kind: 'class', text: classShort, cls: 'bg-indigo-50 text-indigo-700 border-indigo-200' });

    const rawCode = (picked?.control_type || '').trim();
    if (rawCode) {
        const tarja = getTarjaInfo(rawCode);
        badges.push({ kind: 'tarja', text: tarja.label, cls: tarja.cls });
        const receita = getReceitaBadge(rawCode, picked.therapeutic_class || '');
        badges.push({
            kind: 'receita',
            text: receita.code && receita.label ? `${receita.code} · ${receita.label}` : receita.text,
            cls: receita.cls,
            title: receita.title,
        });
    }

    if (picked?.hospital_only)
        badges.push({ kind: 'hospital', text: '🏥 Uso hospitalar', cls: 'bg-amber-100 text-amber-800 border-amber-300', title: 'Uso restrito a ambiente hospitalar' });
    if (picked?.is_high_alert)
        badges.push({ kind: 'alert', text: '⚠ Alto Risco', cls: 'bg-rose-100 text-rose-700 border-rose-300' });

    return {
        title: lines.title,
        presentation: lines.presentation,
        substances: lines.substances,
        favorite: picked?.source === 'personal',
        badges,
    };
}
