// Reposição de sódio, água livre, potássio e magnésio: só aritmética e limites citados, sem sugerir dose. Texto próprio; "a conferir".
// Plano: docs/calculadoras-clinicas-plano.md (seção 41).
export const f = (n, c = 1) => Number(n.toFixed(c)).toLocaleString('pt-BR', { maximumFractionDigits: c });

/** Fração de água corporal total por grupo (fórmula usual de Adrogué-Madias). */
export const GRUPOS_ACT = {
    crianca: { rotulo: 'Criança, ou homem adulto não idoso', frac: 0.6 },
    mulher: { rotulo: 'Mulher adulta não idosa, ou homem idoso', frac: 0.5 },
    idosa: { rotulo: 'Mulher idosa', frac: 0.45 },
};
export const OPCOES_ACT = Object.entries(GRUPOS_ACT).map(([valor, g]) => ({ valor, rotulo: `${g.rotulo} (${g.frac * 100}% do peso)` }));
export const act = (v) => GRUPOS_ACT[v.grupo].frac * v.peso;

/** Soluções com sódio (mEq/L) para o Adrogué-Madias. */
export const INFUSATOS = {
    nacl3: { rotulo: 'NaCl 3% (513 mEq/L de sódio)', na: 513 },
    nacl09: { rotulo: 'NaCl 0,9% (154 mEq/L)', na: 154 },
    ringer: { rotulo: 'Ringer lactato (130 mEq/L)', na: 130 },
    nacl045: { rotulo: 'NaCl 0,45% (77 mEq/L)', na: 77 },
    sg5: { rotulo: 'Glicose 5% (0 mEq/L)', na: 0 },
};
export const OPCOES_INFUSATO = Object.entries(INFUSATOS).map(([valor, g]) => ({ valor, rotulo: g.rotulo }));

/** Adrogué-Madias: variação do sódio sérico (mEq/L) por 1 litro do infusato. */
export const deltaNaPorLitro = (v) => (INFUSATOS[v.infusato].na + (v.kInfusato || 0) - v.naAtual) / (act(v) + 1);

/** Sais de potássio (mEq por mL, calculado pela massa molar do KCl, 74,55 g/mol). */
export const SAIS_K = {
    kcl10: { rotulo: 'KCl 10% (100 mg/mL = 1,34 mEq/mL)', meqMl: 1.34 },
    kcl15: { rotulo: 'KCl 15% (150 mg/mL = 2,01 mEq/mL)', meqMl: 2.01 },
    kcl191: { rotulo: 'KCl 19,1% (191 mg/mL = 2,56 mEq/mL)', meqMl: 2.56 },
};
export const OPCOES_K = Object.entries(SAIS_K).map(([valor, g]) => ({ valor, rotulo: g.rotulo }));

/** Sulfato de magnésio heptaidratado (246,5 g/mol): 1 g = 4,06 mmol = 8,12 mEq. */
export const MMOL_MG_POR_G = 1000 / 246.5;
export const APRES_MG = {
    mg10: { rotulo: 'Sulfato de magnésio 10% (1 g em 10 mL)', mlPorG: 10 },
    mg50: { rotulo: 'Sulfato de magnésio 50% (1 g em 2 mL)', mlPorG: 2 },
};
export const OPCOES_MG = Object.entries(APRES_MG).map(([valor, g]) => ({ valor, rotulo: g.rotulo }));

export const CAMPOS_ACT = [
    { id: 'grupo', rotulo: 'Paciente (para a água corporal total)', tipo: 'escolha', opcoes: OPCOES_ACT },
    { id: 'peso', rotulo: 'Peso', tipo: 'numero', unidade: 'kg', min: 3, max: 300, passo: 0.1 },
];

/** Metadados comuns de cada calculadora do lote. */
export const comum = (extra) => ({
    tipo: 'formula', especialidades: ['clinica_medica', 'urgencia', 'nefrologia'], faixas: [], cid10Sugeridos: [], versao: '1', atualizadoEm: '2026-12-04',
    aviso: 'Apoio à decisão clínica. Não substitui o julgamento do médico. Conteúdo a conferir.',
    licenca: 'Fórmulas e limites de referências públicas; texto escrito com palavras próprias.', status: 'a_conferir', ...extra,
});
