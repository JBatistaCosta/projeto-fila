'use strict';
/**
 * Calorias, osmolaridade e mEq de soluções de composição conhecida (função pura; não lê nem grava nada).
 * Valores TEÓRICOS (osmolaridade ideal: cada partícula conta 1). Fatores de energia: glicose monoidratada 3,4 kcal/g,
 * glicose anidra 4,0 kcal/g (a bula do soro costuma usar a monoidratada).
 * Serve para as soluções padrão abaixo e, depois, para apresentações de uma substância só.
 */
const { ativoDaParte } = require('./ativos');

/** Fatores por substância (chaves sem acento). massa_molar em g/mol; particulas = íons/moléculas por fórmula. */
const SUBSTANCIAS = {
    'glicose monoidratada': { kcal_por_g: 3.4, massa_molar: 198.17, particulas: 1 },
    'glicose anidra': { kcal_por_g: 4.0, massa_molar: 180.16, particulas: 1 },
    'cloreto de sodio': { massa_molar: 58.44, particulas: 2 },
    'cloreto de potassio': { massa_molar: 74.55, particulas: 2 },
    'cloreto de calcio diidratado': { massa_molar: 147.01, particulas: 3 },
    'lactato de sodio': { massa_molar: 112.06, particulas: 2 },
};

/** Soluções padrão: composição em g por litro. `aliases` servem só para busca e rótulo. */
const SOLUCOES_PADRAO = {
    soro_fisiologico: { nome: 'Soro fisiológico 0,9%', aliases: ['SF 0,9%', 'cloreto de sódio 0,9%'], componentes: [['cloreto de sodio', 9]] },
    soro_glicosado_5: { nome: 'Soro glicosado 5%', aliases: ['SG 5%', 'glicose 5%'], componentes: [['glicose monoidratada', 50]] },
    soro_glicosado_10: { nome: 'Soro glicosado 10%', aliases: ['SG 10%', 'glicose 10%'], componentes: [['glicose monoidratada', 100]] },
    soro_glicofisiologico: { nome: 'Soro glicofisiológico', aliases: ['glicosado com fisiológico', 'SGF', 'glicose 5% + cloreto de sódio 0,9%'], componentes: [['glicose monoidratada', 50], ['cloreto de sodio', 9]] },
    ringer_lactato: {
        nome: 'Ringer com lactato', aliases: ['RL', 'Ringer lactato', 'solução de Hartmann'],
        componentes: [['cloreto de sodio', 6], ['cloreto de potassio', 0.4], ['cloreto de calcio diidratado', 0.27], ['lactato de sodio', 3.1]],
    },
};

const arredonda = (n, casas = 1) => Math.round(n * 10 ** casas) / 10 ** casas;

/**
 * @param {Array<[string, number]>} componentes  [chave da substância, gramas por litro]
 * @returns {{kcal_por_L:number|null, osmolaridade_mOsm_L:number, mEq_por_L:Object}}
 */
function calcularSolucao(componentes) {
    let kcal = 0, temKcal = false, osm = 0;
    const mEq = {};
    for (const [chave, gPorL] of componentes) {
        const s = SUBSTANCIAS[chave];
        if (!s) throw new Error(`substância sem fatores: ${chave}`);
        if (s.kcal_por_g !== undefined) { kcal += gPorL * s.kcal_por_g; temKcal = true; }
        osm += (gPorL / s.massa_molar) * 1000 * s.particulas;
        const ativo = ativoDaParte(chave);
        for (const ion of ativo.ions || []) {
            const k = `${ion.simbolo}${ion.carga > 0 ? '+' : '-'}`;
            mEq[k] = (mEq[k] || 0) + gPorL * ion.mEq_por_g;
        }
    }
    for (const k of Object.keys(mEq)) mEq[k] = arredonda(mEq[k]);
    return { kcal_por_L: temKcal ? arredonda(kcal, 0) : null, osmolaridade_mOsm_L: arredonda(osm, 0), mEq_por_L: mEq };
}

module.exports = { SUBSTANCIAS, SOLUCOES_PADRAO, calcularSolucao };
