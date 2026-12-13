// Ditado de resultados: transforma a fala reconhecida ("hemoglobina dez vírgula oito") no texto que a barra de digitação entende
// ("hemoglobina 10,8"). Só regras de texto (sem IA, sem rede). O reconhecimento em si fica em ui/DitadoVoz.js.
// Docs: docs/resultados-laboratoriais-plano.md ("Ditado por voz").

import { aplicarApelidos } from './apelidosVoz.js';
import { EXAMES_RESULTADO } from '../data/examesResultado.js';

const UNID = { zero: 0, um: 1, uma: 1, dois: 2, duas: 2, tres: 3, três: 3, quatro: 4, cinco: 5, seis: 6, sete: 7, oito: 8, nove: 9 };
const ONZE = { dez: 10, onze: 11, doze: 12, treze: 13, catorze: 14, quatorze: 14, quinze: 15, dezesseis: 16, dezeseis: 16, dezessete: 17, dezoito: 18, dezenove: 19, dezenove2: 19 };
const DEZ = { vinte: 20, trinta: 30, quarenta: 40, cinquenta: 50, sessenta: 60, setenta: 70, oitenta: 80, noventa: 90 };
const CEM = { cem: 100, cento: 100, duzentos: 200, duzentas: 200, trezentos: 300, trezentas: 300, quatrocentos: 400, quatrocentas: 400, quinhentos: 500, quinhentas: 500, seiscentos: 600, seiscentas: 600, setecentos: 700, setecentas: 700, oitocentos: 800, oitocentas: 800, novecentos: 900, novecentas: 900 };

/** Lê um número inteiro por extenso a partir de `i`: { valor, prox, digitoUnico } ou null. Respeita a ordem da gramática (centena, dezena, unidade). */
function lerInteiro(t, i) {
    let total = 0, grupo = 0, j = i, leu = false, nivel = 4;   // nivel: 3 = acabou de ler centena, 2 = dezena, 1 = unidade/teen, 4 = início de grupo
    let ult = i;
    const eh = (k) => t[k] !== undefined;
    while (eh(j)) {
        let w = t[j], ehE = false;
        if (w === 'e' && leu && eh(j + 1)) { ehE = true; w = t[j + 1]; }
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
const LETRAS = { be: 'b', ce: 'c', de: 'd', efe: 'f', ge: 'g', aga: 'h', jota: 'j', ca: 'k', ele: 'l', eme: 'm', ene: 'n', pe: 'p', que: 'q', erre: 'r', esse: 's', te: 't', ve: 'v', dablio: 'w', xis: 'x', ipsilon: 'y', ze: 'z' };
const VOGAIS = { a: 'a', i: 'i', o: 'o', u: 'u' };   // só contam dentro de uma sequência (ambíguas fora dela)
function juntarLetras(t) {
    const saida = [];
    for (let i = 0; i < t.length;) {
        const letra = (k) => LETRAS[t[k]];
        if (t[i] === 'te' && (t[i + 1] === 'tres' || t[i + 1] === 'quatro') && t[i + 2] !== 'e') { saida.push(`t${t[i + 1] === 'tres' ? 3 : 4}`); i += 2; continue; }
        if (letra(i)) {
            let j = i, sig = '';
            while (j < t.length && (LETRAS[t[j]] || (VOGAIS[t[j]] && sig))) { sig += LETRAS[t[j]] || VOGAIS[t[j]]; j += 1; }
            if (sig.length >= 2 && j - i >= 2) { saida.push(sig); i = j; continue; }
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
];

/**
 * Texto falado → texto da barra. Números por extenso viram dígitos ("dez vírgula oito" → "10,8"; "nove mil seiscentos e setenta" → "9670"),
 * unidades comuns viram a sigla ("miligramas por decilitro" → "mg/dl"). O resto fica como foi dito; o leitor da barra reconhece nomes e siglas.
 */
export function normalizarDitado(fala, apelidos = []) {
    let txt = semAcento(String(fala || '').toLowerCase()).replace(/[.,;:!?]/g, ' ').replace(/\s+/g, ' ').trim();
    if (apelidos.length) txt = aplicarApelidos(txt, apelidos);   // "tireoide" → "tsh t4 livre"
    for (const [de, para] of UNIDADES) txt = txt.replace(new RegExp(`\\b${de}\\b`, 'g'), para);
    const t = juntarLetras(txt.split(' ').filter(Boolean)).map((w) => (w === 'três' ? 'tres' : w));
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
    return saida.join(' ').replace(/ ([%])/g, '$1');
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
    ...Object.keys(UNID), ...Object.keys(ONZE), ...Object.keys(DEZ), ...Object.keys(CEM), 'mil', 'e', 'vírgula', 'ponto', 'por', 'cento', 'de', 'do', 'da', 'com', 'em', 'a', 'o',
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

// ----- Fala fora do vocabulário (português livre) -----
// Cada palavra vem como { w, c }: texto e confiança (0 a 1) do reconhecedor. Texto puro conta como confiança 0,5.
const comoPalavras = (x) => (Array.isArray(x) ? x : String(x || '').trim().split(/\s+/).filter(Boolean).map((w) => ({ w, c: 0.5 }))).map((p) => ({ w: String(p.w), c: typeof p.c === 'number' ? p.c : 0.5 }));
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
