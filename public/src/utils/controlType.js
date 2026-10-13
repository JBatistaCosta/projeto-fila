// src/utils/controlType.js
// Tarja / tipo de controle unificado entre o catálogo global (CMED) e o local.

import { findControlledList } from './controlledSubstances.js';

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
 * Lista da Portaria 344/98: a tabela CMED só traz a tarja ("Tarja Vermelha"), nunca a lista (B2, C1...). Se o valor
 * acima não contém um código de lista, ele é completado pelo princípio ativo (ver controlledSubstances.js):
 * "Tarja Vermelha" + sibutramina → "Tarja Vermelha · B2". O código que o catálogo já informa nunca é trocado.
 *
 * @param {Object} med
 * @returns {string} '' se o medicamento não informa tarja nem consta nas listas
 */
export function resolveControlType(med) {
    if (!med) return '';
    const base = baseControlType(med);
    if (getListaCode(base)) return base;
    const lista = findControlledList(med);
    if (!lista) return base;
    // "ISENTO"/"Sem tarja" contradiz a lista: fica só o código
    return !base || /^(ISENTO|SEM TARJA|MIP)$/i.test(base) ? lista : `${base} · ${lista}`;
}

function baseControlType(med) {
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

    // Listas da Portaria 344/98 (o código da lista manda): ver LISTA_RECEITA
    const lista = getListaCode(controlType);
    if (lista && LISTA_RECEITA[lista]) return { ...LISTA_RECEITA[lista] };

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

// ── Lista da Portaria 344/98 (A1, B1, C3...) como badge do tipo de receita ──────────────────────

/**
 * Tipo de receita por lista da Portaria SVS/MS 344/98 (regra geral; as listas mudam por RDC da Anvisa: conferir a versão vigente).
 *  - A1, A2, A3: Notificação de Receita A (amarela)         - B1, B2: Notificação de Receita B (azul)
 *  - C2 (retinoides sistêmicos), C3 (imunossupressores): Notificação de Receita Especial (branca, só médico)
 *  - C1, C4, C5: Receita de Controle Especial (branca, 2 vias; a 1ª via fica retida na farmácia)
 * Em todas as listas A, B e C a farmácia retém a receita (ou a 1ª via). D1/D2 ficam fora (tratadas como hoje).
 */
const LISTA_RECEITA = {
    A1: { label: 'Notificação de Receita A', cls: 'bg-yellow-100 text-yellow-900 border-yellow-400', retained: true },
    A2: { label: 'Notificação de Receita A', cls: 'bg-yellow-100 text-yellow-900 border-yellow-400', retained: true },
    A3: { label: 'Notificação de Receita A', cls: 'bg-yellow-100 text-yellow-900 border-yellow-400', retained: true },
    B1: { label: 'Notificação de Receita B', cls: 'bg-blue-100 text-blue-800 border-blue-400', retained: true },
    B2: { label: 'Notificação de Receita B', cls: 'bg-blue-100 text-blue-800 border-blue-400', retained: true },
    C2: { label: 'Notificação de Receita Especial', cls: 'bg-gray-100 text-gray-800 border-gray-400', retained: true },
    C3: { label: 'Notificação de Receita Especial', cls: 'bg-gray-100 text-gray-800 border-gray-400', retained: true },
    C1: { label: 'Receita de Controle Especial', cls: 'bg-gray-100 text-gray-700 border-gray-400', retained: true },
    C4: { label: 'Receita de Controle Especial', cls: 'bg-gray-100 text-gray-700 border-gray-400', retained: true },
    C5: { label: 'Receita de Controle Especial', cls: 'bg-gray-100 text-gray-700 border-gray-400', retained: true },
};

/** O medicamento exige receita especial/notificação (listas A, B, C ou tarja preta)? Usado no aviso da impressão "Simples". */
export function exigeReceitaEspecial(controlType) {
    const lista = getListaCode(controlType);
    if (lista) return !!LISTA_RECEITA[lista];
    return /PRETA/.test(String(controlType || '').toUpperCase());
}

const LISTA_VALIDAS = new Set(['A1', 'A2', 'A3', 'B1', 'B2', 'C1', 'C2', 'C3', 'C4', 'C5', 'D1', 'D2']);

/**
 * Código da lista da Portaria 344/98 contido no `control_type` ("B1", "Lista C3", "C1 - Outras substâncias..."),
 * ou '' se não houver (tarjas por extenso, ISENTO, AM...).
 */
export function getListaCode(controlType) {
    const ct = _norm(controlType);
    if (!ct) return '';
    const m = ct.match(/(?:^|[^A-Z0-9])([ABCD][1-5])(?![A-Z0-9])/);
    return m && LISTA_VALIDAS.has(m[1]) ? m[1] : '';
}

/**
 * Badge do tipo de receita para a tela: o código da lista (B1, C3, A2) quando o catálogo o informa;
 * senão o nome do tipo de receita. `title` explica o código; `label` é o tipo conforme `getTipoReceita`.
 *
 *
 * @returns {{ text: string, title: string, cls: string, code: string, label: string }}
 */
export function getReceitaBadge(controlType, therapeuticClass = '') {
    const tipo = getTipoReceita(controlType, therapeuticClass);
    const code = getListaCode(controlType);
    if (!code) return { text: tipo.label, title: tipo.label, cls: tipo.cls, code: '', label: tipo.label };

    const lista = code[0];
    const base = 'border';
    const cls = lista === 'A' ? `${base} bg-yellow-100 text-yellow-900 border-yellow-400`
        : lista === 'B' ? `${base} bg-blue-100 text-blue-800 border-blue-400`
        : lista === 'D' ? `${base} bg-purple-100 text-purple-800 border-purple-300`
        : tipo.cls;
    const known = LISTA_RECEITA[code] ? `${tipo.label} (a farmácia retém a receita)` : '';
    return {
        text: code,
        title: `Lista ${code} (Portaria 344/98)${known ? ` · ${known}` : ''}`,
        cls,
        code,
        label: LISTA_RECEITA[code] ? tipo.label : '',
    };
}
