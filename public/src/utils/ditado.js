// Ditado de resultados: transforma a fala reconhecida ("hemoglobina dez vírgula oito") no texto que a barra de digitação entende
// ("hemoglobina 10,8"). Só regras de texto (sem IA, sem rede). O reconhecimento em si fica em ui/DitadoVoz.js.
// Docs: docs/resultados-laboratoriais-plano.md ("Ditado por voz").

import { aplicarApelidos } from './apelidosVoz.js';
import { EXAMES_RESULTADO } from '../data/examesResultado.js';
import { APELIDOS_PADRAO } from '../data/apelidosPadraoVoz.js';

const UNID = { zero: 0, um: 1, uma: 1, dois: 2, duas: 2, tres: 3, três: 3, quatro: 4, cinco: 5, seis: 6, sete: 7, oito: 8, nove: 9 };
const ONZE = { dez: 10, onze: 11, doze: 12, treze: 13, catorze: 14, quatorze: 14, quinze: 15, dezesseis: 16, dezeseis: 16, dezessete: 17, dezoito: 18, dezenove: 19, dezenove2: 19 };
const DEZ = { vinte: 20, trinta: 30, quarenta: 40, cinquenta: 50, sessenta: 60, setenta: 70, oitenta: 80, noventa: 90 };
const CEM = { cem: 100, cento: 100, duzentos: 200, duzentas: 200, trezentos: 300, trezentas: 300, quatrocentos: 400, quatrocentas: 400, quinhentos: 500, quinhentas: 500, seiscentos: 600, seiscentas: 600, setecentos: 700, setecentas: 700, oitocentos: 800, oitocentas: 800, novecentos: 900, novecentas: 900 };

// O modelo de voz escreve o "e" de "cento e vinte" como "i", "em" ou "ei" (medido com voz sintética; "a conferir").
const CONECTIVO = new Set(['e', 'i', 'em', 'ei']);

/** Conserta erros típicos do modelo ANTES de ler os números: "três e vírgula dois" (era "treze vírgula dois") e "nove e vírgula quatro" (o "e" sobra). */
const ehPalavraNum = (w) => w in UNID || w in ONZE || w in DEZ || w in CEM || w === 'mil';
function consertarNumeros(t) {
    const r = [];
    for (let k = 0; k < t.length; k++) {
        const ant = r[r.length - 1];
        // "seis vírgula cinco cento" (o "por" sumiu): "cento" logo depois de unidade/dezena e fora de um número composto é "por cento"
        if (t[k] === 'cento' && ant && (ant in UNID || ant in ONZE || ant in DEZ) && !ehPalavraNum(t[k + 1]) && t[k + 1] !== 'e') { r.push('%'); continue; }
        // "sete quatrocentos" (o "mil" sumiu): dígito de 2 a 9 + centena, sem número antes, é milhar
        if (t[k] in CEM && t[k] !== 'cem' && t[k] !== 'cento' && ant && ant in UNID && UNID[ant] >= 2 && !(r[r.length - 2] && (ehPalavraNum(r[r.length - 2]) || r[r.length - 2] === 'virgula'))) { r.push('mil'); }
        if (t[k] === 'tres' && CONECTIVO.has(t[k + 1]) && (t[k + 2] === 'virgula' || t[k + 2] === undefined)) { r.push('treze'); k += 1; continue; }
        if (CONECTIVO.has(t[k]) && t[k + 1] === 'virgula' && r.length) continue;
        r.push(t[k]);
    }
    return r;
}

/** Lê um número inteiro por extenso a partir de `i`: { valor, prox, digitoUnico } ou null. Respeita a ordem da gramática (centena, dezena, unidade). */
function lerInteiro(t, i) {
    let total = 0, grupo = 0, j = i, leu = false, nivel = 4;   // nivel: 3 = acabou de ler centena, 2 = dezena, 1 = unidade/teen, 4 = início de grupo
    let ult = i;
    const eh = (k) => t[k] !== undefined;
    while (eh(j)) {
        let w = t[j], ehE = false;
        if (CONECTIVO.has(w) && leu && eh(j + 1)) { ehE = true; w = t[j + 1]; }
        const pos = ehE ? j + 2 : j + 1;
        if (w in CEM && nivel > 3) { grupo += CEM[w]; nivel = 3; }
        else if ((w in DEZ || w in ONZE) && nivel > 2) { if (w in ONZE) { grupo += ONZE[w]; nivel = 1; } else { grupo += DEZ[w]; nivel = 2; } }
        else if (w in UNID && UNID[w] > 0 && nivel > 1) { grupo += UNID[w]; nivel = 1; }
        else if (w === 'mil' && (grupo > 0 || !leu) && !(total > 0 && grupo === 0 && leu)) { total += (grupo || 1) * 1000; grupo = 0; nivel = 4; }
        else if (w === 'zero' && !leu) { return { valor: 0, prox: j + 1, digitoUnico: true }; }
        else break;
        leu = true; j = pos; ult = j;
        if (w === 'mil') { /* depois de mil pode vir outro grupo */ }
    }
    if (!leu) return null;
    const valor = total + grupo;
    return { valor, prox: ult, digitoUnico: ult === i + 1 && valor >= 0 && valor <= 9 };
}

// "tê ésse agá" → "tsh": nomes de letras em sequência (2 ou mais) viram a sigla; "tê quatro"/"tê três" viram t4/t3 (só com a letra "tê").
const LETRAS = { be: 'b', ce: 'c', de: 'd', efe: 'f', ge: 'g', aga: 'h', jota: 'j', ca: 'k', ele: 'l', eme: 'm', ene: 'n', pe: 'p', que: 'q', erre: 'r', esse: 's', te: 't', ve: 'v', dablio: 'w', xis: 'x', ipsilon: 'y', ze: 'z',
    // Como o modelo Vosk pt escreve o que ouve: ele NÃO conhece "gê", "ene", "efe", "dáblio"; o que sai no lugar (medido com voz sintética, "a conferir"):
    gue: 'g', je: 'g', eni: 'n', emi: 'm', se: 'c' };
const VOGAIS = { a: 'a', i: 'i', o: 'o', u: 'u', h: 'h', s: 's', d: 'd', t: 't', p: 'p' };   // só contam dentro de uma sequência (ambíguas fora dela)
// Uma letra perdida ou trocada ("sh" por "tsh", "ll" por "ldl", "hbc" por "hba1c") é consertada pela sigla do catálogo mais próxima (1 letra de diferença,
// uma só candidata). Só vale para sequências de LETRAS ditadas, nunca para palavras comuns.
let _siglas = null;
const siglasCatalogo = () => (_siglas ||= [...new Set(EXAMES_RESULTADO.flatMap((e) => e.siglas).map((x) => semAcento(x.toLowerCase())).filter((x) => /^[a-z][a-z0-9]+$/.test(x)))]);
function dist1(a, b) {
    if (a === b) return 0;
    if (Math.abs(a.length - b.length) > 1) return 2;
    let i = 0; while (i < a.length && i < b.length && a[i] === b[i]) i++;
    const ra = a.slice(i), rb = b.slice(i);
    if (ra.length === rb.length) return ra.slice(1) === rb.slice(1) ? 1 : 2;
    const [c, l] = ra.length > rb.length ? [ra, rb] : [rb, ra];
    return c.slice(1) === l ? 1 : 2;
}
const SIGLAS_FREQUENTES = ['tsh', 'hdl', 'ldl', 'pcr', 'vhs', 'tgo', 'tgp', 'ggt', 'hba1c', 'ast', 'alt', 'inr', 'ldh', 'cpk', 'fan'];   // 'a conferir'
export function ajustarSigla(sig) {
    const lista = siglasCatalogo();
    if (lista.includes(sig)) return sig;
    if (['hbc', 'hba', 'hbac', 'hbac1'].includes(sig)) return 'hba1c';
    const cand = lista.filter((x) => x.length >= 3 && dist1(sig, x) === 1);
    if (cand.length > 1) { const p = cand.filter((x) => SIGLAS_FREQUENTES.includes(x)); return p.length === 1 ? p[0] : sig; }   // "sh": tsh ou fsh? vale a mais pedida
    return cand.length === 1 ? cand[0] : sig;
}

// Sigla soletrada letra por letra ("h b a 1 c", "t g o", "H.B.A.1.c"): sequência de tokens de 1 letra (ou 1 dígito no meio) vira uma palavra e passa por `ajustarSigla`.
// Vale com 3+ tokens, ou 2 letras que não sejam a/e/o (que também são palavras comuns); dígito sozinho nunca abre nem fecha a sequência.
function juntarSoltas(t) {
    const saida = [];
    for (let i = 0; i < t.length;) {
        let j = i; while (j < t.length && /^([a-z]|\d)$/.test(t[j])) j++;
        while (j > i && /^\d$/.test(t[j - 1])) j--;
        const run = t.slice(i, j), letras = run.filter((x) => /[a-z]/.test(x));
        if (/^[a-z]$/.test(t[i] || '') && letras.length >= 2 && (run.length >= 3 || !letras.some((x) => 'aeo'.includes(x)))) { saida.push(ajustarSigla(run.join(''))); i = j; continue; }
        saida.push(t[i]); i += 1;
    }
    return saida;
}

function juntarLetras(t) {
    const saida = [];
    for (let i = 0; i < t.length;) {
        const letra = (k) => LETRAS[t[k]];
        if (t[i] === 'te' && (t[i + 1] === 'tres' || t[i + 1] === 'quatro') && t[i + 2] !== 'e') { saida.push(`t${t[i + 1] === 'tres' ? 3 : 4}`); i += 2; continue; }
        if (letra(i)) {
            let j = i, sig = '';
            while (j < t.length && (LETRAS[t[j]] || (VOGAIS[t[j]] && sig))) { sig += LETRAS[t[j]] || VOGAIS[t[j]]; j += 1; }
            if (sig === 'hba' && t[j] === 'um' && LETRAS[t[j + 1]] === 'c') { saida.push('hba1c'); i = j + 2; continue; }   // "agá bê a um cê"
            if (sig.length >= 2 && j - i >= 2) { saida.push(ajustarSigla(sig)); i = j; continue; }
        }
        saida.push(t[i]); i += 1;
    }
    return saida;
}

const semAcento = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '');

const UNIDADES = [
    ['miligramas por decilitro', 'mg/dl'], ['miligrama por decilitro', 'mg/dl'], ['gramas por decilitro', 'g/dl'], ['grama por decilitro', 'g/dl'],
    ['nanogramas por mililitro', 'ng/ml'], ['picogramas por mililitro', 'pg/ml'], ['miligramas por litro', 'mg/l'],
    ['unidades por litro', 'u/l'], ['milimol por litro', 'mmol/l'], ['milimoles por litro', 'mmol/l'], ['miliequivalentes por litro', 'meq/l'],
    ['microgramas por decilitro', 'ug/dl'], ['por cento', '%'],
    // o "por" costuma sumir na fala corrida
    ['miligramas decilitro', 'mg/dl'], ['miligrama decilitro', 'mg/dl'], ['gramas decilitro', 'g/dl'], ['grama decilitro', 'g/dl'], ['nanogramas mililitro', 'ng/ml'], ['picogramas mililitro', 'pg/ml'], ['unidades litro', 'u/l'], ['miligramas litro', 'mg/l'],
];

/**
 * Texto falado → texto da barra. Números por extenso viram dígitos ("dez vírgula oito" → "10,8"; "nove mil seiscentos e setenta" → "9670"),
 * unidades comuns viram a sigla ("miligramas por decilitro" → "mg/dl"). O resto fica como foi dito; o leitor da barra reconhece nomes e siglas.
 */
export function normalizarDitado(fala, apelidos = []) {
    let txt = semAcento(String(fala || '').toLowerCase()).replace(/[.,;:!?]/g, ' ').replace(/\s+/g, ' ').trim();
    txt = aplicarApelidos(txt, [...apelidos, ...APELIDOS_PADRAO], 2000);   // os do médico primeiro (valem sobre os padrão): "tireoide" → "tsh t4 livre"
    for (const [de, para] of UNIDADES) txt = txt.replace(new RegExp(`\\b${de}\\b`, 'g'), para);
    const t = consertarNumeros(juntarLetras(juntarSoltas(txt.split(' ').filter(Boolean))).map((w) => (w === 'três' ? 'tres' : w)));
    const saida = [];
    for (let i = 0; i < t.length;) {
        const a = lerInteiro(t, i);
        if (!a) { saida.push(t[i]); i += 1; continue; }
        let texto = String(a.valor), j = a.prox;
        if (t[j] === 'virgula' && t[j + 1] !== undefined) {
            // parte decimal: zeros à esquerda um a um; dígitos isolados em sequência ("dois cinco" = 25); ou número composto ("vinte e cinco")
            let frac = '', k = j + 1, achou = false;
            while (t[k] === 'zero') { frac += '0'; k += 1; achou = true; }
            for (;;) {
                const f = lerInteiro(t, k);
                if (!f || (f.valor === 0 && t[k] === 'zero')) break;
                frac += String(f.valor); k = f.prox; achou = true;
                if (!f.digitoUnico) break;
            }
            if (achou) { texto += `,${frac}`; j = k; }
        }
        saida.push(texto); i = j;
    }
    return saida.join(' ').replace(/ ([%])/g, '$1').replace(/(\d+) (?:sobre|barra) (\d+)/g, '$1/$2');   // titulação: "um sobre cento e sessenta" = 1/160
}

/** Comandos falados no fim da frase: "aplicar" (= Enter na barra) e "limpar" (esvazia a barra). Devolve o texto sem o comando. */
export function comandoDeVoz(fala) {
    const t = String(fala || '').trim();
    const sem = semAcento(t.toLowerCase());
    if (/^(limpar|apagar tudo)$/.test(sem)) return { texto: '', comando: 'limpar' };
    const m = /^(.*?)\s*\b(aplicar|confirmar)$/.exec(sem);
    if (m) return { texto: m[1].trim(), comando: 'aplicar' };
    return { texto: t, comando: '' };
}

// ----- Vocabulário do ditado -----
const NOMES_LETRAS = ['a', 'bê', 'cê', 'dê', 'é', 'efe', 'gê', 'agá', 'i', 'jota', 'cá', 'ele', 'eme', 'ene', 'ó', 'pê', 'quê', 'erre', 'ésse', 'tê', 'u', 'vê', 'dáblio', 'xis', 'ípsilon', 'zê'];
const PALAVRAS_FIXAS = [
    ...Object.keys(UNID), ...Object.keys(ONZE), ...Object.keys(DEZ), ...Object.keys(CEM), 'mil', 'e', 'vírgula', 'ponto', 'sobre', 'barra', 'por', 'cento', 'de', 'do', 'da', 'com', 'em', 'a', 'o',
    'miligramas', 'miligrama', 'gramas', 'grama', 'decilitro', 'litro', 'mililitro', 'nanogramas', 'picogramas', 'microgramas', 'unidades', 'milimol', 'milimoles', 'miliequivalentes', 'segundos', 'horas', 'minutos',
    'reagente', 'não', 'negativo', 'positivo', 'presente', 'ausente', 'normal', 'traços', 'turvo', 'límpido', 'amarelo', 'indeterminado', 'nuclear', 'homogêneo', 'pontilhado', 'fino', 'grosso',
    'aplicar', 'confirmar', 'limpar', 'apagar', 'tudo', 'livre', 'total', 'direta', 'indireta', 'glicada', 'ultra', 'sensível', 'hemograma', 'urina', 'fezes', 'sangue', ...NOMES_LETRAS,
];

/** Palavras que o reconhecedor deve procurar: nomes dos exames do catálogo, números, unidades, respostas e comandos (o resto vira "[unk]"). */
export function vocabularioDitado(apelidos = []) {
    const palavras = new Set(PALAVRAS_FIXAS);
    for (const a of apelidos) for (const w of String(a.exibir || a.fala).toLowerCase().split(/[^a-záàâãéêíóôõúüç0-9]+/)) if (w) palavras.add(w);
    for (const e of EXAMES_RESULTADO) for (const w of e.nome.toLowerCase().split(/[^a-záàâãéêíóôõúüç]+/)) if (w.length >= 3) palavras.add(w);
    return [...palavras];
}

/** Gramática do Vosk: o vocabulário numa frase só, mais "[unk]" para o que não for dele. */
export const gramaticaDitado = (apelidos = []) => JSON.stringify([vocabularioDitado(apelidos).join(' '), '[unk]']);

/** Gramática só de nomes de letras e dígitos (siglas ditadas letra a letra): o modelo erra menos letras quando a lista é pequena. Só palavras que o modelo conhece. */
const LETRAS_NO_MODELO = ['tê', 'esse', 'agá', 'pê', 'cê', 'dê', 'erre', 'ele', 'eme', 'bê', 'jota', 'ó', 'vê', 'xis', 'zê', 'cá', 'quê', 'i', 'u', 'a', 'é', 'gue', 'eni', 'um', 'dois', 'três', 'quatro', 'cinco', 'seis', 'sete', 'oito', 'nove', 'zero'];
/** Gramática "só valor": números, vírgula, "por cento", unidades e respostas (reagente...). Usada quando o exame já está escolhido e o médico dita só o resultado. */
const PALAVRAS_VALOR = [...Object.keys(UNID), ...Object.keys(ONZE), ...Object.keys(DEZ), ...Object.keys(CEM), 'mil', 'e', 'vírgula', 'sobre', 'barra', 'por', 'cento', 'miligramas', 'gramas', 'decilitro', 'litro', 'mililitro', 'nanogramas', 'picogramas', 'microgramas', 'unidades', 'reagente', 'não', 'negativo', 'positivo', 'presente', 'ausente', 'normal', 'traços', 'aplicar', 'limpar', 'próximo', 'seguinte', 'pula', 'pular', 'volta', 'voltar', 'anterior', 'apagar', 'pronto', 'terminar', 'fim', 'menor', 'maior', 'que'];
export const gramaticaNumeros = () => JSON.stringify([PALAVRAS_VALOR.join(' '), '[unk]']);
export const gramaticaSiglas = () => JSON.stringify([LETRAS_NO_MODELO.join(' '), '[unk]']);

// ----- Fala fora do vocabulário (português livre) -----
// Cada palavra vem como { w, c }: texto e confiança (0 a 1) do reconhecedor. Texto puro conta como confiança 0,5.
const comoPalavras = (x) => (Array.isArray(x) ? x : String(x || '').trim().split(/\s+/).filter(Boolean).map((w) => ({ w, c: 0.5 }))).map((p) => ({ w: String(p.w), c: typeof p.c === 'number' ? p.c : 0.5, s: p.s, e: p.e }));
const chave = (w) => semAcento(String(w).toLowerCase());
let _vocab = null;
const vocabNorm = () => (_vocab ||= new Set(vocabularioDitado().map(chave)));
const media = (l) => (l.length ? l.reduce((a, p) => a + p.c, 0) / l.length : 0);

/**
 * Junta duas transcrições da MESMA fala: `g` (restrita ao vocabulário de exames: precisa nos termos conhecidos, mas empurra o resto para
 * palavras da lista com confiança baixa) e `f` (português livre: entende tudo, mas erra mais os termos técnicos). Palavras iguais servem de
 * âncora. Entre as âncoras vale `g`, a não ser que `f` traga palavras fora do vocabulário com confiança MAIOR que a de `g` naquele trecho
 * (ou que `g` não tenha ouvido nada ali): aí entra o texto livre de `f`. Devolve o texto.
 */
export function mesclarFala(g, f, vocab = vocabNorm()) {
    const A = comoPalavras(g), B = comoPalavras(f);
    if (!B.length) return A.map((p) => p.w).join(' ');
    if (!A.length) return B.map((p) => p.w).join(' ');
    const n = A.length, m = B.length, L = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(0));
    for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) L[i][j] = chave(A[i].w) === chave(B[j].w) ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
    const saida = [];
    const lacuna = (gs, fs) => {
        const livre = fs.some((p) => !vocab.has(chave(p.w)));
        saida.push(...((livre && (!gs.length || media(fs) > media(gs))) ? fs : gs).map((p) => p.w));
    };
    let i = 0, j = 0;
    while (i < n || j < m) {
        const gs = [], fs = [];
        while ((i < n || j < m) && !(i < n && j < m && chave(A[i].w) === chave(B[j].w))) {
            if (i < n && j < m ? L[i + 1][j] >= L[i][j + 1] : i < n) { gs.push(A[i]); i += 1; } else { fs.push(B[j]); j += 1; }
        }
        lacuna(gs, fs);
        if (i < n && j < m) { saida.push(A[i].w); i += 1; j += 1; }
    }
    return saida.join(' ');
}

// ----- Siglas ditadas letra a letra ("tê ésse agá") -----
// O reconhecedor de vocabulário engole nomes de letras; um terceiro, só com letras e dígitos, acerta bem mais. Aqui usamos as PALAVRAS COM TEMPO
// ({w, c, s, e}) dos dois: onde o de letras ouviu uma sequência de 2+ letras com confiança razoável e o de vocabulário não ouviu um exame/número
// confiante no mesmo trecho, a sequência de letras entra no lugar.
const NOME_LETRA = new Set([...Object.keys(LETRAS), 'a', 'i', 'o', 'u', 'e'].map(chave0));
function chave0(w) { return semAcento(String(w).toLowerCase()); }
const ehNumero = (w) => w in UNID || w in ONZE || w in DEZ || w in CEM || w === 'mil' || w === 'virgula';

export function inserirSiglas(g, l) {
    const G = comoPalavras(g), Lp = (Array.isArray(l) ? l : []).map((p) => ({ w: chave0(p.w), c: p.c ?? 0.5, s: p.s, e: p.e }));
    if (!Lp.length || G.some((p) => typeof p.s !== 'number')) return G;
    // sequências de letras (sem dígitos) no reconhecedor de letras, com lacunas de até 0,6 s
    const corridas = []; let atual = [];
    for (const p of Lp) {
        const letra = NOME_LETRA.has(p.w) && p.c >= 0.45;
        if (letra && (!atual.length || p.s - atual[atual.length - 1].e < 0.6)) atual.push(p);
        else { if (atual.length) corridas.push(atual); atual = letra ? [p] : []; }
    }
    if (atual.length) corridas.push(atual);
    let saida = G.slice();
    for (const corrida of corridas) {
        // vogais soltas (a, i, e, o, u) nas pontas costumam ser o "e" de "quarenta e dois" ou ruído: tira
        while (corrida.length && ['a', 'i', 'e', 'o', 'u'].includes(corrida[corrida.length - 1].w)) corrida.pop();
        while (corrida.length && ['a', 'i', 'e', 'o', 'u'].includes(corrida[0].w) && corrida.length > 2) corrida.shift();
        // corta onde o vocabulário ouviu um número ou uma palavra confiante (não letra)
        const dura = (p) => Math.max(p.e - p.s, 0.01), sobre = (p, q) => Math.min(p.e, q.e) - Math.max(p.s, q.s);
        const conf = (q) => G.some((p) => !NOME_LETRA.has(chave0(p.w)) && p.c >= 0.6 && sobre(p, q) > 0.5 * dura(q) && (ehNumero(chave0(p.w)) || vocabNorm().has(chave0(p.w))));
        let ate = corrida.findIndex(conf); if (ate < 0) ate = corrida.length;
        const letras = corrida.slice(0, ate);
        if (letras.length < 2) continue;
        const ini = letras[0].s - 0.05, fim = letras[letras.length - 1].e + 0.05;
        const dentro = (p) => p.e > ini && p.s < fim && sobre(p, { s: ini, e: fim }) > 0.4 * dura(p);
        const pos = saida.findIndex(dentro);
        const resto = saida.filter((p) => !dentro(p));
        const ponto = pos < 0 ? resto.findIndex((p) => p.s >= fim) : saida.slice(0, pos).filter((p) => !dentro(p)).length;
        resto.splice(ponto < 0 ? resto.length : ponto, 0, ...letras.map((p) => ({ w: p.w, c: p.c, s: p.s, e: p.e })));
        saida = resto;
    }
    return saida;
}
