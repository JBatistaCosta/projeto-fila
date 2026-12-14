// "Ditar só o valor": o médico fala apenas o resultado ("treze vírgula dois") e ele entra no cartão em foco; "próximo", "volta", "apagar" e "pronto" navegam.
// O nome do exame NÃO é falado (já está na tela), que é o que o modelo de voz faz pior. Só regras de texto, sem IA e sem rede.
// Docs: docs/ditado-melhoria-projeto.md (etapa 1).
import { normalizarDitado } from './ditado.js';

const semAc = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
const COMANDOS = [
    [/\b(proximo|seguinte|pula|pular)$/, 'proximo'],
    [/\b(volta|voltar|anterior)$/, 'volta'],
    [/\b(apagar|limpar)$/, 'apagar'],
    [/\b(pronto|terminar|fim)$/, 'pronto'],
];
export const PALAVRAS_COMANDO_VALOR = ['próximo', 'seguinte', 'pula', 'pular', 'volta', 'voltar', 'anterior', 'apagar', 'limpar', 'pronto', 'terminar', 'fim', 'menor', 'maior', 'que'];

/**
 * Fala → ação sobre o cartão em foco. `tipo`: 'num' | 'qual' (os outros são pulados antes). `respostas`: lista do exame (para 'qual').
 * Devolve { comando: ''|'proximo'|'volta'|'apagar'|'pronto', valor: string|null, aviso: string }.
 */
export function interpretarValor(fala, tipo = 'num', respostas = []) {
    let t = semAc(normalizarDitado(fala));
    let comando = '';
    for (const [rx, c] of COMANDOS) { const m = rx.exec(t); if (m) { comando = c; t = t.slice(0, m.index).trim(); break; } }
    if (!t) return { comando, valor: null, aviso: '' };
    if (tipo === 'qual') {
        const alvo = t.replace(/\s+/g, ' ');
        const achada = respostas.find((r) => semAc(r) === alvo) || respostas.find((r) => semAc(r) && alvo.includes(semAc(r)) && !(semAc(r) === 'reagente' && /\bnao\b/.test(alvo)));
        return achada ? { comando, valor: achada, aviso: '' } : { comando, valor: null, aviso: `Não entendi "${fala.trim()}" como resposta.` };
    }
    // numérico: "menor que 0,5" → "<0,5"; tira unidade falada e deixa só número, vírgula, sinal e %
    t = t.replace(/\bmenor que\b/, '<').replace(/\bmaior que\b/, '>');
    const m = /^([<>])?\s*(\d+(?:,\d+)?)\s*(%)?(?:\s|$)/.exec(t);
    if (m) return { comando, valor: `${m[1] || ''}${m[2]}`, aviso: '' };
    if (/^virgula\b/.test(t) || /^,/.test(t)) return { comando, valor: null, aviso: 'Faltou o número antes da vírgula. Repita o valor inteiro.' };
    return { comando, valor: null, aviso: `Não entendi "${fala.trim()}" como número.` };
}

/** Itens que o ditado de valor percorre: numéricos e qualitativos (texto livre e exames sem tipo ficam de fora). */
export const itemDitavel = (it) => it && (it.tipo === 'num' || it.tipo === 'qual');

/**
 * Um passo do ditado de valor. `itens`: cartões da coleta; `idx`: cartão em foco; `fala`; `respostasDe(exameId)`.
 * Devolve { idx, ajuste: {i, valor}|null, parar, msg }. Depois de um valor entendido avança sozinho para o próximo cartão ditável;
 * no último, `parar` = true. Valor não entendido NÃO muda nada (só avisa).
 */
export function passoDitadoValor(itens, idx, fala, respostasDe = () => []) {
    const lista = itens.map((it, i) => (itemDitavel(it) ? i : -1)).filter((i) => i >= 0);
    if (!lista.length) return { idx, ajuste: null, parar: true, msg: 'Nenhum exame de valor nesta coleta.' };
    const pos = Math.max(0, lista.indexOf(idx) >= 0 ? lista.indexOf(idx) : lista.findIndex((i) => i > idx) >= 0 ? lista.findIndex((i) => i > idx) : lista.length - 1);
    const atual = lista[pos], it = itens[atual];
    const r = interpretarValor(fala, it.tipo, it.tipo === 'qual' ? respostasDe(it.exameId) : []);
    const nome = it.nome || 'exame';
    if (r.comando === 'pronto' && r.valor === null) return { idx: atual, ajuste: null, parar: true, msg: 'Ditado de valores encerrado.' };
    if (r.comando === 'volta') return { idx: lista[Math.max(0, pos - 1)], ajuste: null, parar: false, msg: `Voltei: ${itens[lista[Math.max(0, pos - 1)]].nome}.` };
    if (r.comando === 'apagar') return { idx: atual, ajuste: { i: atual, valor: '' }, parar: false, msg: `${nome}: valor apagado.` };
    if (r.comando === 'proximo' && r.valor === null) {
        if (pos + 1 >= lista.length) return { idx: atual, ajuste: null, parar: true, msg: 'Era o último exame.' };
        return { idx: lista[pos + 1], ajuste: null, parar: false, msg: `Próximo: ${itens[lista[pos + 1]].nome}.` };
    }
    if (r.valor === null) return { idx: atual, ajuste: null, parar: false, msg: r.aviso || `Não entendi. Fale o valor de ${nome}.` };
    const ultimo = pos + 1 >= lista.length;
    const prox = ultimo ? atual : lista[pos + 1];
    return { idx: prox, ajuste: { i: atual, valor: r.valor }, parar: ultimo || r.comando === 'pronto', msg: `${nome} = ${r.valor}${ultimo ? ' (último exame)' : `; agora: ${itens[prox].nome}`}.` };
}
