// utils/apresentacaoCmed.js
// Cruza a bula com as linhas do catálogo CMED (medication_profiles) quando o TEXTO da bula não declara a apresentação.
// O CMED traz forma farmacêutica, concentração e via já estruturadas (cmed.parsed). Só vira CANDIDATO "a conferir":
// nunca grava no cadastro e nunca vale mais que o texto da bula. Funções puras; a consulta ao banco fica no service.
// Regras: formas diferentes entre os perfis = não decide; concentração em mais de uma = só lista (não converte mg em comprimidos);
// concentração do CMED que contradiz os mg que a bula cita = descarta a concentração (mantém a forma). Ver docs/bulasmed-bulas.md.
const num = (t) => Number(String(t).replace(',', '.'));
const semAcento = (t) => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();

const UNID_SOLIDA = { comprimido: 'comprimido', capsula: 'capsula', dragea: 'comprimido', pastilha: null };
const VIA_CMED = { oral: 'oral', 'cutânea': 'tópica', cutanea: 'tópica', oftálmica: 'oftálmica', oftalmica: 'oftálmica', vaginal: 'vaginal', retal: 'retal', nasal: 'nasal', sublingual: 'sublingual', inalatória: 'inalatória', inalatoria: 'inalatória', otológica: 'otológica', otologica: 'otológica' };

/** "500mg" → [500]; "250mg + 5mg" ou "5mg/mL", "20.000UI" → null (não é concentração simples em mg por unidade). */
export function mgSimples(conc) {
    const m = /^(\d[\d.,]*)\s*mg$/i.exec(String(conc || '').trim());
    return m ? num(m[1]) : null;
}

/**
 * @param {Array<{forma?:string, conc?:string, via?:string, presentation?:string}>} perfis linhas CMED ligadas à bula
 * @param {{mgsBula?:number[]}} bula mg que a bula cita (nome/texto); vazio = a bula não diz
 * @returns {null | {forma:string, concentracoes:string[], via:string, unidade_dose:string, mg:number|null, unico:boolean, n:number, exemplo:string, resumo:string}}
 */
export function candidatoCmed(perfis = [], { mgsBula = [] } = {}) {
    const lista = (perfis || []).filter(Boolean);
    if (!lista.length) return null;
    const formas = [...new Set(lista.map((p) => String(p.forma || '').trim()).filter(Boolean))];
    if (formas.length !== 1) return null;                          // sem forma ou formas diferentes: não decide
    const forma = formas[0];
    let concs = [...new Set(lista.map((p) => String(p.conc || '').trim()).filter(Boolean))];
    // a bula cita mg e o CMED traz outro valor simples → não se pode confiar na concentração do CMED
    const citados = new Set((mgsBula || []).map(Number));
    if (citados.size) concs = concs.filter((c) => { const mg = mgSimples(c); return mg === null || citados.has(mg); });
    const vias = [...new Set(lista.map((p) => VIA_CMED[semAcento(p.via)] || '').filter(Boolean))];
    const via = vias.length === 1 ? vias[0] : '';
    const unidade_dose = UNID_SOLIDA[semAcento(forma)] || '';
    const mg = concs.length === 1 ? mgSimples(concs[0]) : null;
    const unico = concs.length === 1;
    const resumo = ['CMED: ' + forma.toLowerCase(), concs.length ? concs.map((c) => c.replace('.', ',')).join(' ou ') : '', via ? `via ${via}` : ''].filter(Boolean).join(' · ') + ' (candidato, confira)';
    return { forma, concentracoes: concs, via, unidade_dose, mg, unico, n: lista.length, exemplo: String(lista[0].presentation || '').slice(0, 90), resumo };
}

/** Para a conversão mg→comprimidos: só com UMA concentração simples e forma sólida; senão null. Mesmo formato de forcasDaApresentacao. */
export function forcasDoCmed(c) {
    return c && c.unico && c.mg && c.unidade_dose ? { unidade: c.unidade_dose, mgs: [c.mg] } : null;
}

/** Linha CMED do documento de perfil (já estruturado ou só com os campos soltos). */
export function linhaDoPerfil(cmed = {}) {
    const p = cmed.parsed || {};
    return { forma: p.form_base || cmed.form || '', conc: cmed.concentration || '', via: p.implicit_route || '', presentation: cmed.presentation || '' };
}
