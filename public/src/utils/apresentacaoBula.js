// utils/apresentacaoBula.js
// Lê a APRESENTAÇÃO da bula por inteiro: cada apresentação (forma, concentração, recipiente, acessórios de medida) e a
// EQUIVALÊNCIA gota↔mL escrita na bula ("1 mL = 20 gotas"). Distingue "solução oral gotas" (frasco gotejador, dose em GOTAS)
// de "solução oral" com seringa/copo dosador (dose em mL): a seringa dosadora é ACESSÓRIO, não o recipiente.
// Só regras de texto, sem IA. Nada é assumido em silêncio: sem equivalência escrita, não se converte mL em gotas. Ver docs/bulasmed-bulas.md.
const norm = (t) => String(t || '').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();
const n = (v) => Number(String(v).replace(/\./g, (m, i, s) => (/,/.test(s) ? '' : m)).replace(',', '.'));

// Dispositivos que medem a dose (acessórios). Nunca definem sozinhos a unidade da dose.
const RE_ACESSORIO = /(seringa(?:s)? dosadora(?:s)?|seringa(?:s)? (?:oral|para uso oral|graduada)|copo(?:s)?(?:-| )(?:dosador|medida)|colher(?:es)?(?:-| )(?:medida|dosadora)|dosador oral|pipeta(?:s)?(?: dosadora)?|c[oó]pia dosadora)/gi;
// Recipientes que já entregam a dose em gotas.
const RE_GOTEJADOR = /(frasco(?:s)? gotejador(?:es)?|frasco(?:s)?(?:-| )conta(?:-| )gotas|conta(?:-| )gotas|gotejador(?:es)?|tampa gotejadora)/i;
const RE_RECIPIENTE = /(frasco(?:s)? gotejador(?:es)?|frasco(?:s)?(?:-| )conta(?:-| )gotas|frasco(?:s)?(?:-| )ampola|frasco(?:s)? de (?:vidro|pl[aá]stico)(?: [a-zà-ú]+)?|frasco(?:s)?|bisnaga(?:s)?|tubo(?:s)?|blister(?:s)?|cartela(?:s)?|ampola(?:s)?|sach[eê](?:s)?|caneta(?:s)?|seringa(?:s)? preenchida(?:s)?|bolsa(?:s)?|caixa(?:s)?)/i;

// Equivalências escritas na bula. gotas por mL e/ou mg por gota.
const EQ_GOTAS_ML = [
    /\b1\s*mL\s*(?:=|equivale\s*(?:a|à)?|corresponde\s*(?:a|à)?|igual\s*(?:a|à)?|\()\s*(?:a\s*)?(\d{1,3})\s*gotas\b/gi,
    /\b(\d{1,3})\s*gotas\s*(?:=|equivalem?\s*(?:a|à)?|correspondem?\s*(?:a|à)?|\()\s*(?:a\s*)?1\s*mL\b/gi,
    /\bcada\s*mL\s*\(\s*(?:equivalente\s*a\s*|=\s*)?(\d{1,3})\s*gotas\s*\)/gi,
    /\b1\s*mL\s*\(\s*(?:equivalente\s*a\s*|=\s*)?(\d{1,3})\s*gotas\s*\)/gi,
    /\b(\d{1,3})\s*gotas\s*\(\s*1\s*mL\s*\)/gi,
];
const EQ_MG_GOTA = /\b1\s*gota\s*(?:=|equivale\s*(?:a|à)?|corresponde\s*(?:a|à)?|cont[eé]m)\s*(?:a\s*)?(\d[\d.,]*)\s*(mg|mcg)\b/gi;

/** Equivalências da bula: { gotas_por_ml, mg_por_gota, ambigua }. Valores diferentes no mesmo texto → ambígua (não converte). */
export function equivalenciasDoTexto(texto) {
    const t = norm(texto);
    const gotas = new Set();
    for (const re of EQ_GOTAS_ML) { re.lastIndex = 0; for (const m of t.matchAll(re)) gotas.add(Number(m[1])); }
    const mg = new Set();
    EQ_MG_GOTA.lastIndex = 0;
    for (const m of t.matchAll(EQ_MG_GOTA)) mg.add(m[2].toLowerCase() === 'mcg' ? n(m[1]) / 1000 : n(m[1]));
    return {
        gotas_por_ml: gotas.size === 1 ? [...gotas][0] : null,
        mg_por_gota: mg.size === 1 ? [...mg][0] : null,
        ambigua: gotas.size > 1 || mg.size > 1,
    };
}

const FORMAS = [
    ['solução oral (gotas)', /(?:solu[cç][aã]o|gotas)\s*(?:oral\s*)?\(?\s*gotas\)?|gotas\s+orais|solu[cç][aã]o\s+oral\s+em\s+gotas/i],
    ['gotas', /\bgotas\b/i],
    ['solução oral', /solu[cç][aã]o\s+oral/i],
    ['xarope', /xarope/i],
    ['suspensão oral', /suspens[aã]o\s+oral|p[oó]\s+para\s+suspens/i],
    ['elixir', /elixir/i],
    ['comprimido sublingual', /comprimidos?\s+sublingua(?:l|is)/i],
    ['comprimido revestido', /comprimidos?\s+revestidos?/i],
    ['comprimido', /comprimidos?/i],
    ['cápsula', /c[aá]psulas?/i],
    ['drágea', /dr[aá]geas?/i],
    ['colírio', /col[ií]rio/i],
    ['solução injetável', /injet|ampola/i],
    ['pomada', /pomada/i], ['creme', /\bcreme\b/i], ['gel', /\bgel\b/i],
    ['spray', /spray|aerossol/i], ['supositório', /supositor/i], ['óvulo', /[oó]vulo/i], ['adesivo', /adesivo|transd[eé]rmic/i],
    ['sachê', /sach[eê]/i],
];
const LIQUIDAS = new Set(['solução oral (gotas)', 'gotas', 'solução oral', 'xarope', 'suspensão oral', 'elixir', 'sachê']);

/** Uma apresentação (um trecho curto do texto). */
export function lerEntrada(trecho) {
    const texto = norm(trecho);
    // a equivalência ("cada mL (20 gotas)") não é a forma: tira antes de decidir se a forma é "gotas"
    const semEq = texto.replace(/\(\s*(?:equivalente\s*a\s*|=\s*)?\d{1,3}\s*gotas\s*\)/gi, ' ').replace(/\b\d{1,3}\s*gotas\s*(?:=|equivalem?\s*a)\s*1\s*mL/gi, ' ').replace(/\b1\s*mL\s*(?:=|equivale\s*a)\s*\d{1,3}\s*gotas/gi, ' ');
    const acessorios = [...new Set([...semEq.matchAll(RE_ACESSORIO)].map((m) => m[1].toLowerCase()))];
    const semAcess = semEq.replace(RE_ACESSORIO, ' ');
    let forma = '';
    for (const [f, re] of FORMAS) if (re.test(semAcess)) { forma = f; break; }
    const gotejador = RE_GOTEJADOR.test(semAcess);
    const rec = semAcess.match(RE_RECIPIENTE);
    const mgMl = [...new Set([...texto.matchAll(/(\d[\d.,]*)\s*mg\s*(?:\/|por)\s*mL\b/gi)].map((m) => n(m[1])))];
    const mg = [...new Set([...texto.matchAll(/(\d[\d.,]*)\s*mg\b(?!\s*(?:\/|por)\s*mL)/gi)].map((m) => n(m[1])))];
    const mL = (semAcess.match(/\b(\d[\d.,]*)\s*mL\b(?!\s*\))/i) || [])[1];
    let unidade_dose = '';
    if (forma === 'solução oral (gotas)' || forma === 'gotas' || gotejador) unidade_dose = 'gotas';
    else if (LIQUIDAS.has(forma)) unidade_dose = forma === 'sachê' ? 'sachê' : 'mL';
    else if (/comprimido/.test(forma)) unidade_dose = 'comprimido';
    else if (forma === 'cápsula') unidade_dose = 'capsula';
    else if (forma === 'drágea') unidade_dose = 'comprimido';
    return { texto: texto.slice(0, 400), forma, unidade_dose, recipiente: gotejador ? 'frasco gotejador' : (rec ? rec[1].toLowerCase() : ''), acessorios, mg_ml: mgMl, mg, volume_ml: mL ? n(mL) : null };
}

const SEC_APRES = /apresenta|forma farmac|composi/i;

/** Texto das seções de apresentação, em entradas curtas. */
export function entradasDeApresentacao(sections = []) {
    const t = (sections || []).filter((s) => SEC_APRES.test(String(s?.title || ''))).map((s) => String(s.text || '')).join('\n');
    return t.split(/\n|;|(?<=\.)\s+(?=[A-ZÁÉÍÓÚ])/).map((x) => x.trim()).filter((x) => x.length >= 6);
}

/**
 * Análise completa. `entradas` = só as que têm forma reconhecida; `equivalencia` vem de TODO o texto da bula.
 * `conversaoLiquida` = { unidade, mg_ml, gotas_por_ml } só quando há UMA apresentação líquida com concentração única.
 */
export function analisarApresentacao(nome = '', sections = []) {
    const entradas = entradasDeApresentacao(sections).map(lerEntrada).filter((e) => e.forma || e.mg_ml.length);
    const nomeEntrada = lerEntrada(nome);
    if (nomeEntrada.forma && !entradas.some((e) => e.forma === nomeEntrada.forma)) entradas.unshift({ ...nomeEntrada, texto: `(nome) ${nomeEntrada.texto}` });
    const todo = (sections || []).map((s) => String(s?.text || '')).join(' ') + ' ' + nome;
    const equivalencia = equivalenciasDoTexto(todo);
    const liquidas = entradas.filter((e) => LIQUIDAS.has(e.forma) || e.unidade_dose === 'gotas');
    const concs = [...new Set(liquidas.flatMap((e) => e.mg_ml))];
    const unidades = [...new Set(liquidas.map((e) => e.unidade_dose).filter(Boolean))];
    const conversaoLiquida = liquidas.length && concs.length === 1 && unidades.length === 1 && (unidades[0] === 'gotas' || unidades[0] === 'mL') && !entradas.some((e) => !liquidas.includes(e) && e.forma && e.forma !== 'solução injetável' && e.mg_ml.length)
        ? { unidade: unidades[0], mg_ml: concs[0], gotas_por_ml: equivalencia.ambigua ? null : equivalencia.gotas_por_ml, mg_por_gota: equivalencia.ambigua ? null : equivalencia.mg_por_gota }
        : null;
    return { entradas, equivalencia, conversaoLiquida, texto_completo: norm((sections || []).filter((s) => SEC_APRES.test(String(s?.title || ''))).map((s) => s.text).join(' | ')).slice(0, 3000) };
}

/** Linha curta para a tela e a exportação. */
export function resumoDaAnalise(a) {
    if (!a?.entradas?.length) return '';
    const itens = a.entradas.slice(0, 6).map((e) => {
        const partes = [e.forma || 'forma ?', e.mg_ml.length ? e.mg_ml.map((x) => `${String(x).replace('.', ',')} mg/mL`).join(' e ') : (e.mg.length ? e.mg.map((x) => `${String(x).replace('.', ',')} mg`).join(' e ') : ''), e.recipiente ? `recipiente: ${e.recipiente}` : '', e.acessorios.length ? `acessório: ${e.acessorios.join(', ')}` : '', e.unidade_dose ? `dose em ${e.unidade_dose === 'capsula' ? 'cápsulas' : e.unidade_dose === 'comprimido' ? 'comprimidos' : e.unidade_dose}` : ''];
        return partes.filter(Boolean).join(' · ');
    });
    const eq = a.equivalencia?.ambigua ? 'equivalência ambígua na bula' : [a.equivalencia?.gotas_por_ml ? `1 mL = ${a.equivalencia.gotas_por_ml} gotas (da bula)` : '', a.equivalencia?.mg_por_gota ? `1 gota = ${String(a.equivalencia.mg_por_gota).replace('.', ',')} mg (da bula)` : ''].filter(Boolean).join(' · ');
    return [itens.join(' | '), eq].filter(Boolean).join(' · ');
}
