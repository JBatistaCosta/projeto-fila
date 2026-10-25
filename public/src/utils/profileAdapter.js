// src/utils/profileAdapter.js
// Converte um perfil do catálogo RegexMed (`medication_profiles/{med_id}`) para o formato "plano" que a
// busca e a receita já usam (o mesmo dos itens da CMED). Assim a tela não precisa mudar.
//
// Perfil: { cmed: {...espelho da CMED}, regexmed: { name, trade_name, status, ... } }
// Resultado: { ...cmed, name, trade_name (os do sistema), unit_volume, package_factor }
// Perfil inativo (saiu da planilha CMED mais nova) não aparece na busca: devolve null.

import { idsDosAtivos } from './genericSearch.js';

export const PROFILE_FIELD_PREFIX = 'cmed.';

export function profileToMedData(profile) {
    if (!profile || typeof profile !== 'object') return null;
    const cmed = profile.cmed;
    if (!cmed || typeof cmed !== 'object') return null;
    const rx = profile.regexmed || {};
    if (rx.status === 'inactive') return null;

    const parsed = cmed.parsed || null;
    const uv = parsed?.unit_volume;
    const unitVolume = uv && uv.value != null && uv.unit ? `${uv.value}${uv.unit}` : null;
    const packageFactor = parsed?.unit_quantity?.value ?? 1;

    const ativosNomes = Array.isArray(rx.ativos) ? rx.ativos.filter(a => a?.nome && a.tipo !== 'veiculo').map(a => a.nome) : [];

    return {
        ...cmed,
        name: rx.name ?? cmed.name ?? null,
        trade_name: rx.trade_name ?? cmed.trade_name ?? null,
        unit_volume: cmed.unit_volume ?? unitVolume,
        package_factor: cmed.package_factor ?? packageFactor,
        // nomes dos princípios ativos (regexmed.ativos): base da busca por genérico (utils/genericSearch.js)
        ativos_nomes: ativosNomes,
        // identificadores desses ativos no catálogo de ativos (a_..., x_...): vão para o item da receita/modelo
        ...idsDosAtivos(ativosNomes),
        is_compound: Array.isArray(cmed.substances_detailed) ? cmed.substances_detailed.length >= 2 : false,
    };
}
