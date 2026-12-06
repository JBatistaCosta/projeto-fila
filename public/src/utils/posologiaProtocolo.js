// Posologias de PROTOCOLOS e CONSENSOS (PCDT do Ministério da Saúde/Conitec, diretrizes e consensos de sociedades médicas).
// Mesmo leitor das bulas (utils/posologiaBula.js), mas o texto é organizado por CONDIÇÃO/TÓPICO (títulos do documento) e
// cada item guarda de qual documento veio. Só regras de texto, sem IA e sem Firebase. Tudo "a conferir". Ver docs/bulasmed-bulas.md.
import { lerSecoes, semEntidades } from './posologiaBula.js';
import { mesclarBula, idItem } from './posologiasBula.js';
import { impressao } from './revisaoCalculadoras.js';

const RE_NUMERADO = /^\s*(\d{1,2}(?:\.\d{1,2}){0,3})[.)]?\s+([A-ZÀ-Ú][^\n]{2,90})$/;
const RE_CAIXA_ALTA = /^[A-ZÀ-Ú0-9 ,.:;()\/ªº–-]{5,90}$/;
const SO_NUMERO_OU_PAGINA = /^\s*(?:p[aá]gina|\d+\s*(?:\/|de)\s*\d+|\d{1,3})\s*$/i;

/** Linha que parece título de seção (numerada "4.2 Tratamento da crise" ou toda em maiúsculas), sem ponto final e curta. */
export function ehTitulo(linha) {
    const l = String(linha || '').trim();
    if (l.length < 5 || l.length > 95 || /[.;]$/.test(l) || SO_NUMERO_OU_PAGINA.test(l)) return false;
    if (RE_NUMERADO.test(l) && !/\d\s*(?:mg|mcg|g|ml|mL|ui|%)\b/.test(l)) return true;
    return RE_CAIXA_ALTA.test(l) && /[A-ZÀ-Ú]{4}/.test(l) && !/\d\s*(?:MG|MCG|ML|UI)\b/.test(l);
}

export const tituloCurto = (t) => String(t || '').replace(/^\s*\d{1,2}(?:\.\d{1,2}){0,3}[.)]?\s+/, '').replace(/\s+/g, ' ').trim().replace(/^(.)(.*)$/, (m, a, b) => (b === b.toUpperCase() ? a + b.toLowerCase() : m)).slice(0, 70);

/** Divide o texto do documento em tópicos pelos títulos. Texto antes do primeiro título entra como "Início". */
export function dividirProtocolo(texto) {
    const linhas = semEntidades(texto).split('\n');
    const secoes = [];
    let atual = { title: 'Início', text: [] };
    for (const l of linhas) {
        if (ehTitulo(l)) { secoes.push(atual); atual = { title: l.trim(), text: [] }; } else atual.text.push(l);
    }
    secoes.push(atual);
    return secoes.map((s) => ({ title: s.title, text: s.text.join('\n').trim() })).filter((s) => s.text);
}

/**
 * Lê as posologias do texto de um protocolo/consenso. O rótulo ganha o tópico do documento ("Tratamento da crise · adultos").
 * @returns mesma forma de `extrairPosologias` (bulas): lista de achados.
 */
export function extrairPosologiasDeProtocolo(texto, { titulo = '' } = {}) {
    // 1) Identifica os medicamentos do documento (e suas siglas) ANTES de ler as doses.
    const { nomes, siglas } = medicamentosDoDocumento(texto);
    const expandido = expandirSiglas(texto, siglas);
    const secoes = dividirProtocolo(expandido)
        .filter((s) => !TOPICO_IGNORADO.test(tituloCurto(s.title)))
        .map((s) => ({ ...s, contexto: s.title === 'Início' ? '' : tituloCurto(s.title) }));
    const out = [];
    for (const a of lerSecoes(secoes, { nome: '', via: '' })) {
        const frase = String(a.trecho || '');
        if (!ehPosologiaReal(frase)) continue;
        // 2) A frase só vira posologia se nomeia um medicamento (do documento ou escrito como "Nome: dose").
        const med = medicamentoNaFrase(frase, nomes);
        if (!med) continue;
        const jaTem = String(a.label || '').toLowerCase().includes(med.toLowerCase());
        out.push({ ...a, medicamento: med, label: jaTem ? a.label : `${med} · ${a.label || ''}`.replace(/ · $/, '') });
    }
    return out;
}

const PALAVRA = '[A-Za-zÀ-ÿ-]';
const UNID_DOSE = '(?:mg|mcg|µg|μg|g|ml|mL|UI|unidades?|gotas?|comprimidos?)';

/**
 * Medicamentos do documento: "Nome (SIGLA)" (ex.: "Rituximabe (RTX)" → RTX = Rituximabe), "Nome: 5 mg" e "A dose de Nome é 5 mg".
 * Só conta o nome que aparece junto de uma dose em algum ponto do texto (evita "Anemia hemolítica (AHAI)").
 * @returns {{ nomes: string[], siglas: Record<string,string> }}
 */
export function medicamentosDoDocumento(texto) {
    const t = semEntidades(String(texto || '')).replace(/\s+/g, ' ');
    const nomes = new Map(); // minúsculo → forma escrita
    const siglas = {};
    const comDose = (nome) => new RegExp(`${nome.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}[^.;]{0,90}?\\d[\\d.,]*\\s*${UNID_DOSE}`, 'i').test(t);
    for (const m of t.matchAll(new RegExp(`([A-ZÁÉÍÓÚÂÊÔÃÕÇ]${PALAVRA}{3,}(?: (?:de |do |da )?${PALAVRA}{3,}){0,3}) \\(([A-Z][A-Z0-9]{1,6})\\)`, 'g'))) {
        const nome = m[1].trim();
        if (PALAVRAS_NAO_MED.test(nome.split(' ')[0]) || !comDose(nome) && !comDose(m[2])) continue;
        nomes.set(nome.toLowerCase(), nome); siglas[m[2]] = nome;
    }
    // Legendas: "SMX+TMP: Sulfametoxazol + Trimetoprima", "RTX = rituximabe", "SMX+TMP - sulfametoxazol + trimetoprima".
    const SIG = '[A-Z][A-Z0-9]{1,6}(?:\\s?[+/-]\\s?[A-Z][A-Z0-9]{1,6})*';
    const NM = `[A-Za-zÀ-ÿ]{4,}(?: (?:de |do |da )?[a-zà-ÿ-]{3,}){0,2}`;
    for (const m of t.matchAll(new RegExp(`(?<![A-Za-z0-9])(${SIG})\\s*[:=–-]\\s*(${NM}(?:\\s?\\+\\s?${NM})?)(?=[;.,)]|\\s[A-Z(]|$)`, 'g'))) {
        const sigla = m[1].replace(/\s+/g, ''); const nome = m[2].trim().replace(/\s*\+\s*/g, ' + ');
        if (siglas[sigla] || PALAVRAS_NAO_MED.test(nome.split(' ')[0]) || !comDose(sigla)) continue;
        nomes.set(nome.toLowerCase(), nome.replace(/^(.)/, (c) => c.toUpperCase())); siglas[sigla] = nome.replace(/^(.)/, (c) => c.toUpperCase());
    }
    for (const f of String(texto || '').split(/(?<=[.;])\s+|\n/)) {
        if (!ehPosologiaReal(f)) continue;
        const n = medicamentoDe(f);
        if (n) nomes.set(n.toLowerCase(), n);
    }
    return { nomes: [...nomes.values()].sort((x, y) => y.length - x.length), siglas };
}

/** Troca a sigla pelo nome ("RTX – 375 mg" → "Rituximabe – 375 mg"); a definição "Nome (SIGLA)" fica só com o nome. */
export function expandirSiglas(texto, siglas) {
    let t = String(texto || '');
    for (const [sigla, nome] of Object.entries(siglas || {})) {
        t = t.split(`${nome} (${sigla})`).join(nome);
        t = t.replace(new RegExp(`(?<![A-Za-z0-9])${sigla.replace(/[+/\\-]/g, (c) => `\\s?\\${c}\\s?`)}(?![A-Za-z0-9])`, 'g'), nome);
    }
    return t;
}

/** Nome do medicamento da frase: um dos nomes já identificados no documento (o mais longo vence) ou o escrito como "Nome: dose". */
export function medicamentoNaFrase(frase, nomes = []) {
    const f = String(frase || '').toLowerCase();
    for (const n of nomes) if (f.includes(n.toLowerCase())) return n;
    return medicamentoDe(frase);
}

// Tópicos que descrevem a doença, não o tratamento: nunca viram posologia.
const TOPICO_IGNORADO = /^(?:introdu[cç][aã]o|epidemiolog|metodolog|hist[oó]ria|fisiopatolog|diagn[oó]stic|rastreamento|crit[eé]rios? de (?:inclus|exclus|diagn)|classifica|apresenta[cç][aã]o cl[ií]nica|refer[eê]ncias|anexo|justificativa|evid[eê]ncia|busca|an[aá]lise|resultados?|limita[cç][oõ]es|discuss[aã]o|conclus[oõ]es?|desfechos?|estudos? )/i;
const DOSE = /\d[\d.,]*\s*(?:a|à|-|–)?\s*[\d.,]*\s*(?:mg|mcg|µg|μg|g|ml|mL|UI|unidades?|gotas?|comprimidos?|c[aá]psulas?|ampolas?)(?:\/(?:kg|m2|m²|dia|h|hora|semana))*\b/i;
const USO = /(?:via\s+(?:oral|intravenosa|subcut[aâ]nea|intramuscular|t[oó]pica|inalat[oó]ria)|\bvo\b|\biv\b|\bsc\b|\bim\b|ao dia|por dia|\d\s*(?:x|vez(?:es)?)\s*(?:\/|ao|por|na|no)?\s*(?:dia|semana|m[eê]s)|a cada\s+\d|\d+\s*\/\s*\d+\s*h|\/dia\b|dose [uú]nica|mensal|semanal|di[aá]ri[ao])/i;
const RUIDO = /(?:\d\s*%|\bp\s*[<=>]|\bn\s*=|estudo|ensaio|grupo (?:placebo|controle|interven)|pacientes do grupo|coorte|valores? (?:maiores|menores|de refer)|considerad[oa]s? normais|n[ií]veis? s[eé]ricos? (?:de|acima|abaixo)|sensibilidade|especificidade|prevalência|incid[eê]ncia|odds|hazard|IC ?95|mediana)/i;

/** Frase de posologia de verdade: dose com unidade + via/frequência, e sem cara de estudo/epidemiologia/exame. */
export function ehPosologiaReal(frase) {
    const f = String(frase || '');
    return DOSE.test(f) && USO.test(f) && !RUIDO.test(f);
}

const NOME = "[A-ZÁÉÍÓÚÂÊÔÃÕÇ][A-Za-zÀ-ÿ-]{2,}(?: (?:de |do |da |e )?[A-Za-zÀ-ÿ-]{2,}){0,3}";
const PALAVRAS_NAO_MED = /^(?:dose|esquema|esquemas|tratamento|adultos?|crian[cç]as?|pacientes?|doses?|manuten[cç][aã]o|inicial|usual|di[aá]ria|recomendada|total|m[aá]xima|primeira|segunda|terceira|quarta|ap[oó]s|caso|se|quando|ent[aã]o|nota|notas|obs|observa[cç][aã]o|iniciar|manter|administrar|usar|utilizar|via|vo|iv|sc|im)$/i;

/** Nome do medicamento tirado da própria frase ("Ácido Fólico: 5 a 10 mg", "A dose de abiraterona é 1.000 mg"). Vazio se não achar com segurança. */
export function medicamentoDe(frase) {
    const f = String(frase || '').replace(/^[\s\-−–•*\d.)]+/, '').replace(/^(?:esquemas? de administra[cç][aã]o|esquema)\s*[-:–]?\s*/i, '').trim();
    const limpar = (n) => {
        const t = n.trim().replace(/\s+(?:na|no|em|para|por|via)$/i, '');
        if (!t || PALAVRAS_NAO_MED.test(t.split(' ')[0])) return '';
        return t.replace(/^(.)/, (c) => c.toUpperCase());
    };
    let m = f.match(new RegExp(`^(${NOME})\\s*[:(]`)); if (m && limpar(m[1])) return limpar(m[1]);
    m = f.match(/\bdose\s+(?:usual|recomendada|inicial|di[aá]ria|m[aá]xima|sugerida)?\s*(?:de|do|da)\s+([A-Za-zÀ-ÿ-]{4,}(?: (?:de |do |da )?[A-Za-zÀ-ÿ-]{3,}){0,2})\s+(?:[eé]|:|\()/i); if (m && limpar(m[1])) return limpar(m[1]);
    m = f.match(new RegExp(`^(${NOME})\\s+\\d`)); if (m && limpar(m[1])) return limpar(m[1]);
    return '';
}

export const MAX_ITENS_PROTOCOLO = 300;

/** Documento `posologias_bula/{id}` do protocolo: mescla com o que já existe (decisões e comandos editados ficam). */
export function montarDocProtocolo(meta, achados, existente = null) {
    const titulo = String(meta.titulo || '').trim();
    const id = `protocolo_${impressao(`${titulo}|${meta.ano || ''}`)}`;
    const cortados = Math.max(0, achados.length - MAX_ITENS_PROTOCOLO);
    const doc = mesclarBula(existente, { id, name: titulo, source: 'protocolo', audience: String(meta.entidade || '').trim(), bula_date: String(meta.ano || '').trim() }, achados.slice(0, MAX_ITENS_PROTOCOLO));
    if (meta.link) doc.link = String(meta.link).trim();
    doc.tipo_fonte = 'protocolo';
    return { id, doc, cortados };
}

export { idItem };
