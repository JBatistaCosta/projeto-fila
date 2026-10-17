'use strict';
/**
 * Concentração e apelidos de soros (busca e cálculo de mEq por mL). Não altera nome de medicação.
 * A concentração é da APRESENTAÇÃO: com mg/mL e o mEq/g do ativo (ativos.js) sai o mEq/mL.
 */
const { ativoDaParte, mEqPorGrama } = require('./ativos.js');

const semAcento = (t) => String(t ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();

/**
 * Lê uma concentração e devolve mg/mL: "0,9%" → 9; "9 mg/mL" → 9; "6 g/L" → 6; "10 g/100 mL" → 100.
 * Devolve null se não entender (não chuta).
 */
function mgPorMl(texto) {
    const t = semAcento(texto).replace(/\s+/g, ' ').replace(',', '.');
    let m = /^(\d+(?:\.\d+)?) ?%(?: ?\(?p\/v\)?)?$/.exec(t);
    if (m) return Math.round(parseFloat(m[1]) * 10 * 1000) / 1000;                 // 1% = 10 mg/mL
    m = /^(\d+(?:\.\d+)?) ?mg ?\/ ?ml$/.exec(t);
    if (m) return parseFloat(m[1]);
    m = /^(\d+(?:\.\d+)?) ?g ?\/ ?l$/.exec(t);
    if (m) return parseFloat(m[1]);                                                  // 1 g/L = 1 mg/mL
    m = /^(\d+(?:\.\d+)?) ?g ?\/ ?100 ?ml$/.exec(t);
    if (m) return Math.round(parseFloat(m[1]) * 10 * 1000) / 1000;
    return null;
}

/** mEq por mL de um ativo (nome do composto) numa solução de `mg/mL`; null se faltar dado. */
function mEqPorMl(composto, mgMl) {
    const item = ativoDaParte(composto);
    const porG = mEqPorGrama(item);
    return porG === null || mgMl === null ? null : Math.round(porG * mgMl) / 1000;
}

/**
 * Apelidos de soros: usados só na busca/rótulo. Cada componente em g/L (= mg/mL).
 * Ringer lactato conforme a USP (6 g NaCl, 0,3 g KCl, 0,2 g CaCl2·2H2O, 3,1 g lactato de sódio por litro).
 */
const APELIDOS_SOROS = {
    'soro fisiologico': { componentes: [{ composto: 'Cloreto de Sódio', mg_ml: 9 }], descricao: 'Cloreto de sódio 0,9%' },
    'soro glicosado':   { componentes: [{ composto: 'Glicose', mg_ml: 50 }], descricao: 'Glicose 5%' },
    'ringer lactato':   {
        componentes: [
            { composto: 'Cloreto de Sódio', mg_ml: 6 },
            { composto: 'Cloreto de Potássio', mg_ml: 0.3 },
            { composto: 'Cloreto de Cálcio Di-hidratado', mg_ml: 0.2 },
            { composto: 'Lactato de Sódio', mg_ml: 3.1 },
        ],
        descricao: 'Ringer com lactato (USP)',
    },
};

/** Resolve o apelido (sem acento/maiúscula) para os componentes; null se não existir. */
function resolverApelido(texto) {
    return APELIDOS_SOROS[semAcento(texto)] || null;
}

/** mEq/L por íon de uma solução com apelido (soma dos componentes eletrólitos). */
function mEqPorLitroPorIon(apelido) {
    const def = resolverApelido(apelido);
    if (!def) return null;
    const total = {};
    for (const c of def.componentes) {
        const item = ativoDaParte(c.composto);
        const porG = mEqPorGrama(item);
        if (item.tipo !== 'eletrolito' || porG === null) continue;
        total[item.ion] = (total[item.ion] || 0) + porG * c.mg_ml;
    }
    for (const k of Object.keys(total)) total[k] = Math.round(total[k] * 10) / 10;
    return total;
}

module.exports = { mgPorMl, mEqPorMl, resolverApelido, mEqPorLitroPorIon, APELIDOS_SOROS };
