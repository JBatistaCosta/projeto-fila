// Receita em texto simples, para colar no prontuário.
// Formato de cada medicação:
//   1. Nome do medicamento concentração ............... Quantidade unidade
//      Posologia.
import { medDisplayLines, NOME_RECEITA } from './medDisplay.js';

const LARGURA = 72;   // coluna onde a quantidade termina (linha curta mantém ao menos 3 pontos)

const limpa = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();
const comPonto = (s) => (s && !/[.!?]$/.test(s) ? `${s}.` : s);

/** Uma medicação: "1. Nome conc ..... Qtd" e, abaixo, a posologia recuada. */
export function itemParaTexto(item, numero) {
    const nome = limpa(medDisplayLines(item.display, item.name, NOME_RECEITA).title) || limpa(item.name);
    const qtd = limpa(item.total);
    const cabeca = `${numero}. ${nome}`;
    const linha = qtd
        ? `${cabeca} ${'.'.repeat(Math.max(3, LARGURA - cabeca.length - qtd.length - 2))} ${qtd}`
        : cabeca;
    const posologia = comPonto(limpa(item.usage));
    return posologia ? `${linha}\n   ${posologia}` : linha;
}

/** Receita inteira (medicações numeradas; observações sem número, no fim do bloco em que aparecem). */
export function receitaParaTexto(items = []) {
    let n = 1;
    return items.map((item) => {
        if (item.isObs) {
            const nome = limpa(item.name);
            const uso = comPonto(limpa(item.usage));
            return [nome, uso].filter(Boolean).join(': ');
        }
        return itemParaTexto(item, n++);
    }).filter(Boolean).join('\n');
}
