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

/** Retorna label + classes CSS Tailwind para a tarja do medicamento */
export function getTarjaInfo(controlType) {
    const ct = (controlType || '').toUpperCase().trim();
    if (!ct || ct === 'ISENTO' || ct === 'SEM TARJA' || ct === 'MIP')
        return { label: 'Sem Tarja', cls: 'bg-green-100 text-green-700 border-green-300' };
    if (ct.includes('PRETA') || ct === 'C1' || ct === 'C2')
        return { label: 'Tarja Preta', cls: 'bg-gray-900 text-white border-gray-900' };
    if (ct.includes('VERMELHA') || ct === 'C3' || ct === 'C4' || ct === 'C5')
        return { label: 'Tarja Vermelha', cls: 'bg-red-100 text-red-700 border-red-400' };
    if (ct.includes('AMARELA') || ct.includes('ANTIMICROBIANO') || ct === 'AM')
        return { label: 'Tarja Amarela', cls: 'bg-yellow-100 text-yellow-800 border-yellow-400' };
    if (ct.includes('AZUL'))
        return { label: 'Tarja Azul', cls: 'bg-blue-100 text-blue-700 border-blue-300' };
    return { label: (controlType || '').trim(), cls: 'bg-gray-100 text-gray-600 border-gray-300' };
}

const _norm = (s) => (s ?? '').toString().normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().trim();

// Antimicrobiano de uso tópico/local não entra na RDC 20/2011 (só uso sistêmico)
// (\b: "OTIC" não pode casar dentro de "ANTIBIOTICOS")
const NON_SYSTEMIC = /\b(TOPIC|OFTALM|OTOLOG|OTIC|DERMAT|NASAL|VAGINAL|GINECOL|BUCAL|ODONTO|COLIRIO|PELE)/;

/**
 * Antimicrobiano (antibacteriano) de uso sistêmico, a partir da classe terapêutica da CMED ("CÓDIGO - Descrição").
 * - Código ATC J01 ou EphMRA J1x (antibacterianos sistêmicos); ou
 * - descrição com "antibacteriano/antibiótico/antimicrobiano", exceto classes tópicas/locais.
 * Antifúngicos, antivirais e antiparasitários não são considerados (revisar com a lista da RDC 20/2011).
 *
 * @param {string} therapeuticClass
 * @returns {boolean}
 */
export function isSystemicAntimicrobial(therapeuticClass) {
    const raw = _norm(therapeuticClass);
    if (!raw) return false;
    const [codePart, ...rest] = raw.split(/\s*[-–:]\s*/);
    const description = rest.join(' ');

    if (/^J0?1([A-Z0-9]*)$/.test(codePart.trim())) return !NON_SYSTEMIC.test(description);
    if (NON_SYSTEMIC.test(raw)) return false;
    return /ANTIBACTERIAN|ANTIBIOTIC|ANTIMICROB/.test(raw);
}

/**
 * Retorna label + classes CSS Tailwind para o tipo de receita.
 *
 * "Tarja vermelha" comum é venda sob prescrição em receituário simples, SEM retenção.
 * Retenção só quando o texto da tarja diz (ex.: "...com retenção da receita") ou nas listas
 * C3, C4 e C5 da Portaria 344/98 (receita retida pela farmácia).
 * Antimicrobiano sistêmico de tarja vermelha: "Receita Antimicrobiano" (retenção, RDC 20/2011);
 * para isso é preciso informar a classe terapêutica.
 */
export function getTipoReceita(controlType, therapeuticClass = '') {
    const ct = (controlType || '').toUpperCase().trim();
    const simples = { label: 'Receituário Simples', cls: 'bg-slate-100 text-slate-600 border-slate-300' };
    const retencao = { label: 'Receita com Retenção', cls: 'bg-red-50 text-red-700 border-red-300' };

    if (!ct || ct === 'ISENTO' || ct === 'SEM TARJA' || ct === 'MIP') return simples;
    if (ct.includes('PRETA') || ct === 'C1' || ct === 'C2')
        return { label: 'Receita de Controle Especial', cls: 'bg-gray-100 text-gray-700 border-gray-400' };
    if (ct === 'C3' || ct === 'C4' || ct === 'C5') return retencao;
    if (ct.includes('RETEN')) return retencao;
    if (ct.includes('VERMELHA'))
        return isSystemicAntimicrobial(therapeuticClass)
            ? { label: 'Receita Antimicrobiano', cls: 'bg-yellow-50 text-yellow-700 border-yellow-300' }
            : simples;
    if (ct.includes('AMARELA') || ct.includes('ANTIMICROBIANO') || ct === 'AM')
        return { label: 'Receita Antimicrobiano', cls: 'bg-yellow-50 text-yellow-700 border-yellow-300' };
    return simples;
}
