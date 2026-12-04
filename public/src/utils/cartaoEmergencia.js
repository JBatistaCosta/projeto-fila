// Cartão de emergência: peso estimado por idade, tubo traqueal e lâmina (criança), mais as doses dos grupos de dosesEmergencia.js.
// Estimativas aproximadas e "a conferir"; use sempre o peso medido quando existir. Plano: docs/calculadoras-clinicas-plano.md (seção 39).
import { linhasDoGrupo, GRUPOS } from './dosesEmergencia.js';
const f = (n, c = 1) => Number(n.toFixed(c)).toLocaleString('pt-BR', { maximumFractionDigits: c });

/** Peso estimado (kg) por idade em anos (decimal; 0,5 = 6 meses). Fórmulas APLS. */
export function pesoEstimado(anos) {
    if (anos < 1) return Math.round(((anos * 12) / 2 + 4) * 10) / 10;
    if (anos <= 5) return anos * 2 + 8;
    return anos * 3 + 7;
}

/** Tubo traqueal e lâmina para criança de 1 ano ou mais; abaixo disso, valores fixos usuais. */
export function viaAerea(anos) {
    if (anos < 1) return { tuboCuff: '3,0 a 3,5', tuboSem: '3,5', fixacao: '10 a 11 cm na rima labial (lactente)', lamina: 'reta nº 1' };
    const cuff = anos / 4 + 3.5, sem = anos / 4 + 4;
    return { tuboCuff: f(cuff), tuboSem: f(sem), fixacao: `${f(sem * 3)} cm na rima labial (3 × tubo sem cuff)`, lamina: anos < 2 ? 'reta ou curva nº 1' : anos <= 8 ? 'curva nº 2' : 'curva nº 3' };
}

export function linhasCartao({ crianca, peso, anos }) {
    const out = [];
    if (crianca) {
        const v = viaAerea(anos);
        out.push({ rotulo: 'Via aérea', texto: `tubo com cuff nº ${v.tuboCuff}; sem cuff nº ${v.tuboSem}; fixação ${v.fixacao}; lâmina ${v.lamina}.` });
    } else {
        out.push({ rotulo: 'Via aérea', texto: 'tubo nº 7,0 a 7,5 (mulher) ou 7,5 a 8,0 (homem); fixação 21 a 23 cm na rima labial; lâmina curva nº 3 ou 4.' });
    }
    for (const g of ['parada', 'intubacao', 'clinicas', 'outras']) {
        out.push({ rotulo: GRUPOS[g].nome.replace('Doses de emergência: ', 'Grupo: '), texto: '' });
        out.push(...linhasDoGrupo(g, { crianca, peso }));
    }
    out.push({ rotulo: 'Infusões contínuas', texto: 'use "Infusão contínua: da dose para mL/h" com a solução preparada; este cartão não sugere diluições nem doses de infusão.' });
    return out;
}
