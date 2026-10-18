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
    'bicarbonato de sodio': { massa_molar: 84.01, particulas: 2 },
    'acetato de sodio': { massa_molar: 82.03, particulas: 2 },
    'acetato de potassio': { massa_molar: 98.14, particulas: 2 },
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

const semAcento = (t) => String(t ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();

/** Nome da substância na CMED (sem acento) → chave de SUBSTANCIAS. Glicose sem hidratação = monoidratada (como nos rótulos de soro). */
const NOME_PARA_CHAVE = {
    'glicose': 'glicose monoidratada', 'dextrose': 'glicose monoidratada', 'glicose monoidratada': 'glicose monoidratada',
    'glicose anidra': 'glicose anidra',
    'cloreto de sodio': 'cloreto de sodio', 'cloreto de potassio': 'cloreto de potassio',
    'lactato de sodio': 'lactato de sodio', 'bicarbonato de sodio': 'bicarbonato de sodio',
    'acetato de sodio': 'acetato de sodio', 'acetato de potassio': 'acetato de potassio',
};
/** Só entram em misturas que coincidem com uma solução padrão (a hidratação não vem na CMED). */
const NOME_SO_EM_SOLUCAO_PADRAO = { 'cloreto de calcio': 'cloreto de calcio diidratado' };

/** "5%" → 50 g/L; "50mg/mL" → 50 g/L; "0.1g/mL" → 100 g/L. Outras unidades (UI, mEq, mcg...) → null. */
function concentracaoGPorL(texto) {
    const m = /^(\d+(?:[.,]\d+)?)\s*(%|mg\/mL|g\/mL|g\/L)$/i.exec(String(texto ?? '').trim());
    if (!m) return null;
    const n = parseFloat(m[1].replace(',', '.'));
    const u = m[2].toLowerCase();
    if (!(n > 0)) return null;
    if (u === '%') return n * 10;
    if (u === 'mg/ml' || u === 'g/l') return n;
    return n * 1000;
}

/** "500mL" → 500; "1L" → 1000. */
function volumeEmMl(texto) {
    const m = /^(\d+(?:[.,]\d+)?)\s*(mL|L)$/i.exec(String(texto ?? '').trim());
    if (!m) return null;
    const n = parseFloat(m[1].replace(',', '.'));
    return n > 0 ? (m[2].toLowerCase() === 'l' ? n * 1000 : n) : null;
}

function permutacoes(a) {
    if (a.length <= 1) return [a];
    return a.flatMap((x, i) => permutacoes([...a.slice(0, i), ...a.slice(i + 1)]).map((r) => [x, ...r]));
}

/** Acha a única solução padrão cuja composição coincide (±2%) com alguma ordem dos valores; resolve a ordem trocada da CMED. */
function acharSolucaoPadrao(chaves, valores) {
    const achados = [];
    for (const [id, sol] of Object.entries(SOLUCOES_PADRAO)) {
        if (sol.componentes.length !== chaves.length) continue;
        const alvo = new Map(sol.componentes);
        if (!chaves.every((c) => alvo.has(c))) continue;
        for (const perm of permutacoes(valores)) {
            if (chaves.every((c, i) => Math.abs(perm[i] - alvo.get(c)) <= alvo.get(c) * 0.02)) achados.push({ id, valores: perm });
        }
    }
    const ids = new Set(achados.map((a) => a.id));
    // mais de uma ordem possível (ex.: valores iguais) só vale se der na mesma solução e na mesma atribuição
    if (ids.size !== 1) return null;
    const distintas = new Set(achados.map((a) => a.valores.join('|')));
    return distintas.size === 1 ? achados[0] : null;
}

/**
 * Cálculo para uma apresentação da CMED. Só devolve valor quando os dados são seguros:
 * - uma substância reconhecida, com concentração em %, mg/mL, g/mL ou g/L e volume na apresentação; ou
 * - uma mistura que coincide com uma solução padrão (a ordem das concentrações na CMED pode estar trocada).
 * Caso contrário devolve null (fica em branco).
 * @returns {null|{volume_mL:number, kcal_por_L:number|null, kcal_por_embalagem:number|null, osmolaridade_mOsm_L:number, mEq_por_L:object, base:string}}
 */
function calcularApresentacao(cmed) {
    const subs = Array.isArray(cmed?.substances_detailed) ? cmed.substances_detailed : [];
    const lista = Array.isArray(cmed?.concentration_list) ? cmed.concentration_list : [];
    const volume = volumeEmMl(cmed?.unit_volume);
    if (!subs.length || subs.length !== lista.length || !volume) return null;
    const valores = lista.map(concentracaoGPorL);
    if (valores.some((v) => v === null)) return null;
    const nomes = subs.map((x) => semAcento(x?.name));

    let componentes;
    let base;
    if (subs.length === 1) {
        const chave = NOME_PARA_CHAVE[nomes[0]];
        if (!chave) return null;
        componentes = [[chave, valores[0]]];
        base = 'uma_substancia';
    } else {
        const chaves = nomes.map((n) => NOME_PARA_CHAVE[n] || NOME_SO_EM_SOLUCAO_PADRAO[n]);
        if (chaves.some((c) => !c) || new Set(chaves).size !== chaves.length) return null;
        const sol = acharSolucaoPadrao(chaves, valores);
        if (!sol) return null;
        componentes = chaves.map((c, i) => [c, sol.valores[i]]);
        base = `solucao_padrao:${sol.id}`;
    }
    const r = calcularSolucao(componentes);
    return {
        volume_mL: volume,
        kcal_por_L: r.kcal_por_L,
        kcal_por_embalagem: r.kcal_por_L === null ? null : arredonda((r.kcal_por_L * volume) / 1000, 1),
        osmolaridade_mOsm_L: r.osmolaridade_mOsm_L,
        mEq_por_L: r.mEq_por_L,
        base,
    };
}

module.exports = { SUBSTANCIAS, SOLUCOES_PADRAO, calcularSolucao, calcularApresentacao, concentracaoGPorL, volumeEmMl };
