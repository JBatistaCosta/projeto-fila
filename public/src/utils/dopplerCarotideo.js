// Faixas de estenose por critério de velocidade, só como CONSULTA à tabela da diretriz (sem Firebase, para ter teste).
// Fonte lida no texto original (XML): Atualização da Recomendação para Avaliação da Doença das Artérias Carótidas e Vertebrais pela
// Ultrassonografia Vascular: DIC, CBR, SBACV 2023 (Arq Bras Cardiol 2023;120(10):e20230695), Tabela 2 (ACI, graus pelo NASCET) e Tabela 6
// (vertebral proximal, adaptada de Hua et al.). Cada critério é lido SOZINHO; a diretriz manda usar vários juntos (abordagem
// multiparamétrica) e exige ver a placa ao modo B. A graduação final e qualquer conduta são do médico. Tudo "a conferir".
// Atenção à leitura da Tabela 2: células vazias no XML foram lidas como continuação (mesclada) da célula de cima, como na figura colorida.

export const FONTE_CAROTIDAS = 'DIC/CBR/SBACV 2023, Tabela 2';
export const FONTE_VERTEBRAL = 'DIC/CBR/SBACV 2023, Tabela 6 (Hua et al.)';

// Cada linha: [mín, máx] inclusivos (null = aberto) e o rótulo. Os cortes são os números da tabela; valor entre dois cortes
// listados cai em "lacuna" e é dito como tal. Antes da consulta o valor é arredondado à precisão em que a tabela traz os cortes.
const TABELA_ACI = {
    vps: { nome: 'VPS da ACI', unid: 'cm/s', dec: 0, linhas: [
        [[null, 139], 'abaixo de 50%'], [[140, 230], '50 a 69%'], [[231, 400], '70 a 89%'], [[401, null], 'acima de 90%'],
    ] },
    vdf: { nome: 'VDF da ACI', unid: 'cm/s', dec: 0, linhas: [
        [[null, 39], 'abaixo de 50%'], [[40, 69], '50 a 59%'], [[70, 100], '60 a 69%'], [[101, 140], '70 a 79%'], [[141, null], '80% ou mais'],
    ] },
    r_vps: { nome: 'VPS ACI / VPS ACC', unid: '', dec: 1, linhas: [
        [[null, 1.9], 'abaixo de 50%'], [[2.0, 3.1], '50 a 59%'], [[3.2, 4.0], '60 a 69%'], [[4.1, 5.0], '70 a 89%'], [[5.1, null], 'acima de 90%'],
    ] },
    r_vps_vdf: { nome: 'VPS ACI / VDF ACC', unid: '', dec: 0, linhas: [
        [[null, 7], 'abaixo de 50%'], [[8, 10], '50 a 59%'], [[11, 13], '60 a 69%'], [[14, 21], '70 a 79%'], [[22, 29], '80 a 89%'], [[30, null], 'acima de 90%'],
    ] },
    r_vdf: { nome: 'VDF ACI / VDF ACC', unid: '', dec: 1, linhas: [
        [[null, 2.5], 'abaixo de 50%'], [[2.6, 5.5], '50 a 79%'], [[5.6, null], '80% ou mais'],
    ] },
};

const num = (v) => { const s = String(v ?? '').trim().replace(',', '.'); return /^\d+(\.\d+)?$/.test(s) ? Number(s) : null; };
const f = (n, c = 1) => String(Math.round(n * 10 ** c) / 10 ** c).replace('.', ',');

/** Faixa de uma linha da tabela para um valor; `null` quando o valor cai entre dois cortes (lacuna da tabela). */
export function faixaDe(tabela, valor) {
    for (const [[mi, ma], rotulo] of tabela.linhas) if ((mi === null || valor >= mi) && (ma === null || valor <= ma)) return rotulo;
    return null;
}
const linha = (t, v) => {
    v = Math.round(v * 10 ** t.dec) / 10 ** t.dec;   // a tabela traz os cortes com esta precisão; o valor é arredondado a ela
    const r = faixaDe(t, v);
    return `${t.nome} ${f(v, t.dec)}${t.unid ? ' ' + t.unid : ''}: ${r ? `faixa de ${r}` : 'entre duas faixas da tabela (sem faixa definida)'}`;
};

/** ACI: de = [VPS ACI, VDF ACI, VPS ACC, VDF ACC] (textos digitados). Devolve texto ou null se nada utilizável. */
export function faixasEstenoseAci(de) {
    const [vps, vdf, vpsCc, vdfCc] = de.map(num);
    const itens = [];
    if (vps !== null) itens.push(linha(TABELA_ACI.vps, vps));
    if (vdf !== null) itens.push(linha(TABELA_ACI.vdf, vdf));
    if (vps !== null && vpsCc) itens.push(linha(TABELA_ACI.r_vps, vps / vpsCc));
    if (vps !== null && vdfCc) itens.push(linha(TABELA_ACI.r_vps_vdf, vps / vdfCc));
    if (vdf !== null && vdfCc) itens.push(linha(TABELA_ACI.r_vdf, vdf / vdfCc));
    return itens.length ? itens.join('; ') : null;
}

// Vertebral proximal (V0-V1), Tabela 6: cortes ≥ por coluna de estenose (<50%, 50-69%, 70-99%).
const TABELA_VERT = [
    { id: 'vps', nome: 'VPS na origem', unid: 'cm/s', cortes: [85, 140, 210] },
    { id: 'ivv', nome: 'IVV (VPS no ponto ÷ VPS em V2)', unid: '', cortes: [1.3, 2.1, 4] },
    { id: 'vdf', nome: 'VDF na origem', unid: 'cm/s', cortes: [27, 35, 55] },
];
const COLUNAS_VERT = ['<50%', '50-69%', '70-99%'];

/** Vertebral: de = [VPS origem, VPS em V2, VDF origem]. Diz até qual corte ≥ da Tabela 6 o valor chega. */
export function faixasEstenoseVertebral(de) {
    const [vps, vpsV2, vdf] = de.map(num);
    const valores = { vps, vdf, ivv: vps !== null && vpsV2 ? vps / vpsV2 : null };
    const itens = [];
    for (const t of TABELA_VERT) {
        const v = valores[t.id];
        if (v === null) continue;
        let k = -1; t.cortes.forEach((c, i) => { if (v >= c) k = i; });
        const dec = t.id === 'ivv' ? 1 : 0;
        itens.push(`${t.nome} ${f(v, dec)}${t.unid ? ' ' + t.unid : ''}: ${k < 0 ? `abaixo do primeiro corte (≥ ${f(t.cortes[0], dec)})` : `atinge o corte ≥ ${f(t.cortes[k], dec)} da coluna ${COLUNAS_VERT[k]}`}`);
    }
    return itens.length ? itens.join('; ') : null;
}
