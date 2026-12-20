// Léxico de ultrassonografia da mama do ACR BI-RADS Atlas 5ª ed. (2013): descritores de massa, calcificações e vascularização.
// SÓ terminologia para o médico descrever cada lesão: nada é calculado, nenhuma categoria é sugerida e não há conduta.
// Fonte lida (PDF completo do Atlas, seção "Breast Imaging Lexicon — Ultrasound", itens B a D): ACR BI-RADS Atlas, 5th ed., 2013.
// Os nomes em português são tradução nossa ("a conferir"). Sem Firebase, para ter teste (lexicoBirads.test.mjs).

export const LEXICO_BIRADS = [
    { id: 'forma', nome: 'Forma', opcoes: [['oval', 'Oval'], ['redonda', 'Redonda'], ['irregular', 'Irregular']] },
    { id: 'orientacao', nome: 'Orientação', opcoes: [['paralela', 'Paralela (mais larga que alta)'], ['nao_paralela', 'Não paralela']] },
    { id: 'margem', nome: 'Margem', multi: true, opcoes: [
        ['circunscrita', 'Circunscrita'], ['indistinta', 'Indistinta'], ['angular', 'Angular'], ['microlobulada', 'Microlobulada'], ['espiculada', 'Espiculada'],
    ] },
    { id: 'eco', nome: 'Padrão do eco', opcoes: [
        ['anecoico', 'Anecoico'], ['hiperecoico', 'Hiperecoico'], ['complexo', 'Complexo, cístico e sólido'], ['hipoecoico', 'Hipoecoico'], ['isoecoico', 'Isoecoico'], ['heterogeneo', 'Heterogêneo'],
    ] },
    { id: 'posterior', nome: 'Características posteriores', opcoes: [
        ['nenhuma', 'Sem características posteriores'], ['reforco', 'Reforço acústico'], ['sombra', 'Sombra acústica'], ['combinado', 'Padrão combinado'],
    ] },
    { id: 'calc', nome: 'Calcificações', opcoes: [
        ['na_massa', 'Na massa'], ['fora_massa', 'Fora da massa'], ['intraductal', 'Intraductais'],
    ] },
    { id: 'vasc', nome: 'Vascularização', opcoes: [
        ['ausente', 'Ausente'], ['interna', 'Interna'], ['rim', 'Vasos na periferia (rim)'],
    ] },
];

export const REFERENCIA_LEXICO_BIRADS = 'birads2013';

/** O modelo (ou a estrutura) declara `lexico: 'birads'`? */
export const temLexico = (orgao) => orgao?.lexico === 'birads';

const rotuloDe = (campo, id) => (campo.opcoes.find(([v]) => v === id) || [])[1] || '';

/** Só ids conhecidos; "circunscrita" não convive com as outras margens (a norma diz: qualquer parte não circunscrita = não circunscrita). */
export function normalizarLexico(lex) {
    const out = {};
    if (!lex || typeof lex !== 'object') return out;
    for (const c of LEXICO_BIRADS) {
        if (c.multi) {
            let v = (Array.isArray(lex[c.id]) ? lex[c.id] : []).filter((x, i, a) => c.opcoes.some(([id]) => id === x) && a.indexOf(x) === i);
            if (v.length > 1 && v.includes('circunscrita')) v = v.filter((x) => x !== 'circunscrita');
            if (v.length) out[c.id] = v;
        } else if (c.opcoes.some(([id]) => id === lex[c.id])) out[c.id] = lex[c.id];
    }
    return out;
}

export const lexicoVazio = (lex) => Object.keys(normalizarLexico(lex)).length === 0;

/** "forma oval, orientação paralela, margem circunscrita, …" (só o que o médico marcou, na ordem do léxico). */
export function textoLexico(lex) {
    const n = normalizarLexico(lex);
    const partes = [];
    for (const c of LEXICO_BIRADS) {
        if (!n[c.id]) continue;
        const v = c.multi ? n[c.id].map((id) => rotuloDe(c, id).toLowerCase()).join(' e ') : rotuloDe(c, n[c.id]).toLowerCase();
        partes.push(`${c.nome.toLowerCase()} ${v}`);
    }
    return partes.join(', ');
}
