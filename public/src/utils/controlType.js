// src/utils/controlType.js
// Tarja / tipo de controle unificado entre o catálogo global (CMED) e o local.


// O catálogo global (CMED) usa `control_type` com texto livre ("Tarja Vermelha", "C1"...).
// O catálogo local (MedicationManager) usa `tarja` com códigos: livre|vermelha|preta|amarela|azul.
const LOCAL_TARJA_TO_CONTROL_TYPE = {
    livre:    'ISENTO',
    vermelha: 'Tarja Vermelha',
    preta:    'Tarja Preta',
    amarela:  'Tarja Amarela',
    azul:     'Tarja Azul',
};

/**
 * Valor de tarja unificado de um medicamento, qualquer que seja a fonte.
 * Prioriza `control_type` (global/favorito); senão converte `tarja` (catálogo local).
 * Valor local desconhecido é devolvido como está, para não perder informação.
 *
 * @param {Object} med
 * @returns {string} '' se o medicamento não informa tarja
 */
export function resolveControlType(med) {
    if (!med) return '';
    const control = (med.control_type || '').toString().trim();
    if (control) return control;
    const tarja = (med.tarja || '').toString().trim();
    if (!tarja) return '';
    return LOCAL_TARJA_TO_CONTROL_TYPE[tarja.toLowerCase()] || tarja;
}
