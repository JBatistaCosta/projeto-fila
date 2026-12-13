// Ditado de resultados: transforma a fala reconhecida ("hemoglobina dez vírgula oito") no texto que a barra de digitação entende
// ("hemoglobina 10,8"). Só regras de texto (sem IA, sem rede). O reconhecimento em si fica em ui/DitadoVoz.js.
// Docs: docs/resultados-laboratoriais-plano.md ("Ditado por voz").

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
export function normalizarDitado(fala) {
    let txt = semAcento(String(fala || '').toLowerCase()).replace(/[.,;:!?]/g, ' ').replace(/\s+/g, ' ').trim();
    for (const [de, para] of UNIDADES) txt = txt.replace(new RegExp(`\\b${de}\\b`, 'g'), para);
    const t = txt.split(' ').filter(Boolean).map((w) => (w === 'três' ? 'tres' : w));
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
