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
// "(13,3 mg/gota)" escrito na composição (Tylenol Gotas) e faixa "cada mL (14 a 16 gotas)" (a faixa não dá conta exata: só avisa)
const EQ_MG_POR_GOTA = /(\d[\d.,]*)\s*(mg|mcg)\s*\/\s*gota\b/gi;
const EQ_FAIXA_GOTAS = /\b(?:cada\s*|1\s*)mL\s*\(\s*(\d{1,3})\s*(?:a|à|-|–)\s*(\d{1,3})\s*gotas\s*\)/gi;

/** Equivalências da bula: { gotas_por_ml, mg_por_gota, ambigua }. Valores diferentes no mesmo texto → ambígua (não converte). */
export function equivalenciasDoTexto(texto) {
    const t = norm(texto);
    const gotas = new Set();
    for (const re of EQ_GOTAS_ML) { re.lastIndex = 0; for (const m of t.matchAll(re)) gotas.add(Number(m[1])); }
    const mg = new Set();
    EQ_MG_GOTA.lastIndex = 0;
    for (const m of t.matchAll(EQ_MG_GOTA)) mg.add(m[2].toLowerCase() === 'mcg' ? n(m[1]) / 1000 : n(m[1]));
    EQ_MG_POR_GOTA.lastIndex = 0;
    for (const m of t.matchAll(EQ_MG_POR_GOTA)) mg.add(m[2].toLowerCase() === 'mcg' ? n(m[1]) / 1000 : n(m[1]));
    EQ_FAIXA_GOTAS.lastIndex = 0;
    const faixa = [...t.matchAll(EQ_FAIXA_GOTAS)].map((m) => [Number(m[1]), Number(m[2])]);
    return {
        gotas_faixa: faixa.length === 1 ? faixa[0] : null,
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
    const semEq = texto.replace(/\(\s*\d{1,3}\s*(?:a|à|-|–)\s*\d{1,3}\s*gotas\s*\)/gi, ' ').replace(/\d[\d.,]*\s*(?:mg|mcg)\s*\/\s*gota\b/gi, ' ').replace(/\(\s*(?:equivalente\s*a\s*|=\s*)?\d{1,3}\s*gotas\s*\)/gi, ' ').replace(/\b\d{1,3}\s*gotas\s*(?:=|equivalem?\s*a)\s*1\s*mL/gi, ' ').replace(/\b1\s*mL\s*(?:=|equivale\s*a)\s*\d{1,3}\s*gotas/gi, ' ');
    const acessorios = [...new Set([...semEq.matchAll(RE_ACESSORIO)].map((m) => m[1].toLowerCase()))];
    const semAcess = semEq.replace(RE_ACESSORIO, ' ');
    let forma = '';
    for (const [f, re] of FORMAS) if (re.test(semAcess)) { forma = f; break; }
    const gotejador = RE_GOTEJADOR.test(semAcess);
    const rec = semAcess.match(RE_RECIPIENTE);
    const textoMg = semEq; // sem "(13,3 mg/gota)" e sem faixa de gotas
    const mgMl = [...new Set([...textoMg.matchAll(/(\d[\d.,]*)\s*mg\s*(?:\/|por)\s*mL\b/gi)].map((m) => n(m[1])))];
    const mg = [...new Set([...textoMg.matchAll(/(\d[\d.,]*)\s*mg\b(?!\s*(?:\/|por)\s*mL)/gi)].map((m) => n(m[1])))];
    const mL = (semAcess.match(/\b(\d[\d.,]*)\s*mL\b(?!\s*\))/i) || [])[1];
    let unidade_dose = '';
    if (forma === 'solução oral (gotas)' || forma === 'gotas' || gotejador) unidade_dose = 'gotas';
    else if (LIQUIDAS.has(forma)) unidade_dose = forma === 'sachê' ? 'sachê' : 'mL';
    else if (/comprimido/.test(forma)) unidade_dose = 'comprimido';
    else if (forma === 'cápsula') unidade_dose = 'capsula';
    else if (forma === 'drágea') unidade_dose = 'comprimido';
    return { texto: texto.slice(0, 400), forma, unidade_dose, recipiente: gotejador ? 'frasco gotejador' : (rec ? rec[1].toLowerCase() : ''), acessorios, mg_ml: mgMl, mg, volume_ml: mL ? n(mL) : null };
}

// recipientes que SÃO a apresentação (canetas, seringas preenchidas, ampolas, bolsas, sachês); caixa/frasco sozinhos não contam
const DISPOSITIVO = /^(caneta|seringa preenchida|ampola|bolsa|sach[eê])/i;
const SEC_APRES = /apresenta|forma farmac|composi/i;

const RE_TITULO_APRES = /(?:^|\n)[ \t]*(?:FORMA\s+FARMAC[ÊE]UTICA\s+E\s+APRESENTA[ÇC][ÃA]O|FORMAS?\s+FARMAC[ÊE]UTICAS?(?:\s+(?:DE|E)\s+[^\n]{0,40})?|APRESENTA[ÇC][ÕO]ES?)[ \t]*:?/i;
const RE_FIM_APRES = /\n[ \t]*(?:INFORMA[ÇC][ÕO]ES\s+(?:AO|À|T[ÉE]CNICAS)|PARA\s+QUE\s+ESTE|1\.\s*INDICA|INDICA[ÇC][ÕO]ES\b|DIZERES|COMO\s+ESTE\s+MEDICAMENTO)/i;
const VIAS_DECL = [['oral', /ORAL/], ['intravenosa', /INTRAVENOS[AO]|ENDOVENOS[AO]/], ['intramuscular', /INTRAMUSCULAR/], ['subcutânea', /SUBCUT[ÂA]NE[AO]/], ['sublingual', /SUBLINGUAL/], ['tópica', /T[ÓO]PIC[AO]|DERMATOL[ÓO]GIC[AO]|CUT[ÂA]NE[AO]/], ['oftálmica', /OFT[ÁA]LMIC[AO]|OCULAR/], ['nasal', /NASAL/], ['retal', /RETAL/], ['vaginal', /VAGINAL/], ['inalatória', /INALAT[ÓO]RI[AO]|INALA[ÇC][ÃA]O/], ['otológica', /OTOL[ÓO]GIC[AO]|AURICULAR/]];

/** Trecho de apresentação + composição do texto da bula (o banco nem sempre separa essa seção). Inclui ~300 caracteres antes do título (produto e forma). */
export function recorteApresentacao(sections = []) {
    const todo = (sections || []).map((x) => String(x?.text || '')).join('\n');
    const m = RE_TITULO_APRES.exec(todo);
    if (!m) return '';
    const ini = Math.max(0, m.index - 300);
    const resto = todo.slice(m.index);
    const fim = resto.slice(20).search(RE_FIM_APRES);
    return todo.slice(ini, m.index + (fim > 0 ? fim + 20 : 2500)).slice(0, 4000);
}

/** Via DECLARADA no cabeçalho ("USO ORAL", "VIA INTRAVENOSA", "VIA DE ADMINISTRAÇÃO: USO ORAL"). Mais de uma → lista (não decide). */
export function viaDeclarada(sections = []) {
    const t = recorteApresentacao(sections) || (sections || []).map((x) => String(x?.text || '')).join('\n').slice(0, 2500);
    const achadas = new Set();
    for (const m of t.matchAll(/(?:^|\n)[ \t]*(?:VIA(?:\s+DE\s+ADMINISTRA[ÇC][ÃA]O)?|USO)\s*:?\s*([A-ZÁÉÍÓÚÂÊÔÃÕÇ ]{4,40})(?=\n|$)/g)) {
        const t2 = m[1].trim();
        if (/^(?:ADULTO|PEDI[ÁA]TRICO|ADULTO E PEDI|PEDIATRICO|RESTRITO|HOSPITALAR|PROFISSIONAL)/.test(t2)) continue;
        for (const [via, re] of VIAS_DECL) if (re.test(t2)) { achadas.add(via); break; }
    }
    return [...achadas];
}

/** Concentração pela composição: "Cada comprimido contém: … 500 mg" ou "Cada mL contém: … 20 mg" → { unidade, mgs } (vários valores = várias substâncias/ambíguo). */
export function composicaoDaBula(sections = []) {
    const t = recorteApresentacao(sections);
    const out = [];
    for (const m of t.matchAll(/Cada\s+(comprimido|c[aá]psula|dr[aá]gea|mL|ml|gota|caneta|seringa(?:\s+preenchida)?|ampola|frasco(?:-ampola)?|bolsa|sach[eê]|adesivo)\b[^:]{0,120}?cont[eé]m\s*:?([\s\S]{0,420}?)(?=Excipiente|excipiente|q\.s\.p|INFORMA|$)/gi)) {
        const un = m[1].toLowerCase();
        const mgs = [...new Set([...m[2].replace(/\d[\d.,]*\s*(?:mg|mcg)\s*\/\s*gota\b/gi, ' ').matchAll(/(\d[\d.,]*)\s*mg\b/gi)].map((k) => n(k[1])))];
        const por = un.startsWith('ml') ? 'mL' : /^c[aá]psula/.test(un) ? 'capsula' : un.startsWith('gota') ? 'gota' : /^(comprimido|dr[aá]gea)/.test(un) ? 'comprimido' : 'dispositivo';   // caneta, seringa, ampola…: dose em mg, nunca vira "unidades"
        if (mgs.length) out.push({ por, unidade: un, mgs });
    }
    return out;
}

/** Texto das seções de apresentação, em entradas curtas. */
export function entradasDeApresentacao(sections = []) {
    let t = (sections || []).filter((s) => SEC_APRES.test(String(s?.title || ''))).map((s) => String(s.text || '')).join('\n');
    if (!t.trim()) t = recorteApresentacao(sections);
    return t.split(/\n|;|(?<=\.)\s+(?=[A-ZÁÉÍÓÚ])/).map((x) => x.trim()).filter((x) => x.length >= 6);
}

/**
 * Análise completa. `entradas` = só as que têm forma reconhecida; `equivalencia` vem de TODO o texto da bula.
 * `conversaoLiquida` = { unidade, mg_ml, gotas_por_ml } só quando há UMA apresentação líquida com concentração única.
 */
export function analisarApresentacao(nome = '', sections = []) {
    const entradas = entradasDeApresentacao(sections).map(lerEntrada).filter((e) => e.forma || e.mg_ml.length || (DISPOSITIVO.test(e.recipiente) && !/^\s*cada\b/i.test(e.texto)));
    const nomeEntrada = lerEntrada(nome);
    if (nomeEntrada.forma && !entradas.some((e) => e.forma === nomeEntrada.forma)) entradas.unshift({ ...nomeEntrada, texto: `(nome) ${nomeEntrada.texto}` });
    const todo = (sections || []).map((s) => String(s?.text || '')).join(' ') + ' ' + nome;
    const equivalencia = equivalenciasDoTexto(todo);
    const declarada = viaDeclarada(sections);
    // composição: "Cada mL contém … 50 mg" vira concentração líquida; "Cada comprimido contém … 25 mg" vira concentração sólida
    for (const c of composicaoDaBula(sections)) {
        if (c.por === 'mL') for (const e of entradas) if (LIQUIDAS.has(e.forma) && !e.mg_ml.length) e.mg_ml = c.mgs.slice(0, 1).length === 1 ? c.mgs : e.mg_ml;
        if (c.por === 'comprimido' || c.por === 'capsula') for (const e of entradas) if ((e.unidade_dose === 'comprimido' || e.unidade_dose === 'capsula') && !e.mg.length) e.mg = c.mgs;
    }
    const liquidas = entradas.filter((e) => LIQUIDAS.has(e.forma) || e.unidade_dose === 'gotas');
    const concs = [...new Set(liquidas.flatMap((e) => e.mg_ml))];
    // "Solução oral" genérica ao lado de uma entrada explícita de gotas (mesma bula, ex.: "Tylenol Gotas / Solução oral 200 mg/mL") é o mesmo produto: vale gotas
    const temGotas = liquidas.some((e) => e.unidade_dose === 'gotas');
    const unidades = [...new Set(liquidas.filter((e) => !(temGotas && e.forma === 'solução oral')).map((e) => e.unidade_dose).filter(Boolean))];
    const conversaoLiquida = liquidas.length && concs.length === 1 && unidades.length === 1 && (unidades[0] === 'gotas' || unidades[0] === 'mL') && !entradas.some((e) => !liquidas.includes(e) && e.forma && e.forma !== 'solução injetável' && e.mg_ml.length)
        ? { unidade: unidades[0], mg_ml: concs[0], gotas_por_ml: equivalencia.ambigua ? null : (equivalencia.gotas_por_ml ?? (equivalencia.gotas_faixa && !equivalencia.mg_por_gota ? (equivalencia.gotas_faixa[0] + equivalencia.gotas_faixa[1]) / 2 : null)), gotas_faixa: !equivalencia.gotas_por_ml && !equivalencia.mg_por_gota ? equivalencia.gotas_faixa : null, mg_por_gota: equivalencia.ambigua ? null : equivalencia.mg_por_gota }
        : null;
    const textoAp = (sections || []).filter((s) => SEC_APRES.test(String(s?.title || ''))).map((s) => s.text).join(' | ') || recorteApresentacao(sections);
    // várias apresentações (um produto em N concentrações, ex.: 6 canetas): lista todas, sem converter nada
    const comp = composicaoDaBula(sections);
    const mgsTodos = [...new Set([...entradas.flatMap((e) => e.mg), ...comp.flatMap((c) => c.mgs)])].sort((x, y) => x - y);
    const disp = entradas.find((e) => DISPOSITIVO.test(e.recipiente));
    const embal = (entradas.map((e) => e.texto).join(' ').match(/embalagem\s+(?:com|contendo)\s+(\d+)\s+(?:caneta|seringa|ampola|bolsa|sach)/i) || [])[1];
    const varias = mgsTodos.length > 1 ? { mgs: mgsTodos, dispositivo: disp ? disp.recipiente : '', volume_ml: disp ? disp.volume_ml : null, por_embalagem: embal ? Number(embal) : null } : null;
    return { entradas, equivalencia, conversaoLiquida, varias, via_declarada: declarada, composicao: composicaoDaBula(sections), texto_completo: norm(textoAp).slice(0, 3000) };
}

/** Linha curta para a tela e a exportação. */
export function resumoDaAnalise(a) {
    if (!a?.entradas?.length && !a?.via_declarada?.length) return '';
    const itens = a.entradas.slice(0, 6).map((e) => {
        const partes = [e.forma || 'forma ?', e.mg_ml.length ? e.mg_ml.map((x) => `${String(x).replace('.', ',')} mg/mL`).join(' e ') : (e.mg.length ? e.mg.map((x) => `${String(x).replace('.', ',')} mg`).join(' e ') : ''), e.recipiente ? `recipiente: ${e.recipiente}` : '', e.acessorios.length ? `acessório: ${e.acessorios.join(', ')}` : '', e.unidade_dose ? `dose em ${e.unidade_dose === 'capsula' ? 'cápsulas' : e.unidade_dose === 'comprimido' ? 'comprimidos' : e.unidade_dose}` : ''];
        return partes.filter(Boolean).join(' · ');
    });
    const vd = a.via_declarada?.length ? `via declarada no cabeçalho: ${a.via_declarada.join(' e ')}` : '';
    const eq = a.equivalencia?.ambigua ? 'equivalência ambígua na bula' : [a.equivalencia?.gotas_por_ml ? `1 mL = ${a.equivalencia.gotas_por_ml} gotas (da bula)` : '', a.equivalencia?.mg_por_gota ? `1 gota = ${String(a.equivalencia.mg_por_gota).replace('.', ',')} mg (da bula)` : ''].filter(Boolean).join(' · ');
    const v = a.varias ? `${a.varias.mgs.length} concentrações: ${a.varias.mgs.map((x) => String(x).replace('.', ',')).join(' · ')} mg${a.varias.dispositivo ? ` (${a.varias.dispositivo}${a.varias.volume_ml ? ` de ${String(a.varias.volume_ml).replace('.', ',')} mL` : ''}${a.varias.por_embalagem ? `, ${a.varias.por_embalagem} por embalagem` : ''})` : ''}` : '';
    const forma = a.varias ? [...new Set(a.entradas.map((e) => e.forma).filter(Boolean))].join(' / ') : '';
    return [a.varias ? [forma, v].filter(Boolean).join(' · ') : [...new Set(itens)].join(' | '), vd, eq].filter(Boolean).join(' · ');
}
