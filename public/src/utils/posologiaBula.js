// Lê a seção de posologia de uma bula (texto já extraído) e propõe uma linha da barra de comando por frase.
// Só LISTA candidatos com o trecho original: nada é aplicado nem gravado; quem decide é a revisão humana ("a conferir").
// Sem IA: reaproveita o interpretador por extenso (interpretaPosologia.js). Frase que não for entendida fica marcada.
import { forcasDaApresentacao, converterParaUnidades, converterLiquido } from './dosePorApresentacao.js';
import { forcasDoCmed } from './apresentacaoCmed.js';
import { analisarApresentacao, resumoDaAnalise, viaDeclarada } from './apresentacaoBula.js';
import { limitesDaFrase, resumoLimites } from './limitesBula.js';
import { dividirSecoes } from './anvisaPdf.js';
import { semanasSeparadas, interpretarPosologia } from './interpretaPosologia.js';
import { describeCondition } from './caseLogic.js';

// Bula do profissional: "8. POSOLOGIA E MODO DE USAR"; bula do paciente: "6. COMO DEVO USAR ESTE MEDICAMENTO?"
export const SECAO_POSOLOGIA = /posologia e modo de usar|como devo usar este medicamento|^\W*posologia\W*$|modo de usar/i;
export const TEM_DOSE = /\b\d+(?:[.,]\d+)?\s*(?:mg|g|mcg|µg|ml|mL|ui|gotas?|comprimidos?|c[aá]psulas?|dr[aá]geas?|ampolas?|sach[eê]s?|envelopes?|supositórios?|[oó]vulos?|adesivos?|colher(?:es)?|aplica[cç][oõ]es|jatos?|cm)\b|\b(?:um|uma|dois|duas|meio|meia)\s+(?:comprimidos?|c[aá]psulas?|dr[aá]geas?|ampolas?|sach[eê]s?|envelopes?|supositórios?|[oó]vulos?|adesivos?|gotas?|colher|aplica[cç][aã]o)/i;
export const TEM_FREQ = /\bvez(?:es)?\b|\bhoras?\b|\bdi[aá]ri|\bpor dia\b|\bao dia\b|\bsemana|\d\s*\/\s*\d+\s*h|\ba cada\b/i;

const N = '(\\d+(?:[.,]\\d+)?)';
const PREF = '(?:(?:para\\s+)?(?:crian[cç]as?|pacientes?|adultos?|lactentes?|adolescentes?)\\s+)?(?:com\\s+)?(?:(?:peso|idade)(?:\\s+corporal)?\\s+)?';
const UNI = '(kg|anos?|meses|m[eê]s)';
const nume = (x) => Number(String(x).replace(',', '.'));
const emAnos = (v, u) => (/^m/i.test(u) ? v / 12 : v);

/**
 * Faixa de peso ou de idade no começo ou no meio da frase ("10 a 15 kg", "acima de 30 kg", "de 2 a 6 anos").
 * Cada faixa é uma prescrição distinta (decisão do João): devolve a condição no formato de caseLogic.js e a frase sem a faixa.
 * @returns {{cond:object, resto:string}|null}
 */
export function extrairFaixa(frase) {
    const f = String(frase);
    const tenta = (re, montar) => {
        const m = f.match(re);
        if (!m) return null;
        const cond = montar(m);
        return cond ? { cond, resto: (f.slice(0, m.index) + ' ' + f.slice(m.index + m[0].length)).replace(/\s+/g, ' ').replace(/^[\s:,;–-]+/, '').trim() } : null;
    };
    const asp = (u) => (/kg/i.test(u) ? 'peso' : 'idade');
    return tenta(new RegExp(`${PREF}(?:de\\s+|entre\\s+)?${N}\\s*(?:a|e|-|–|at[eé])\\s*${N}\\s*${UNI}\\b\\s*[:,-]?`, 'i'), (m) => {
            const a = asp(m[3]); const lo = emAnos(nume(m[1]), m[3]), hi = emAnos(nume(m[2]), m[3]);
            return lo < hi ? { type: 'between', aspect: a, lo: Math.round(lo * 1000) / 1000, hi: Math.round(hi * 1000) / 1000 } : null;
        })
        || tenta(new RegExp(`${PREF}(?:acima de|mais de|maior(?:es)? que|superior a|>)\\s*${N}\\s*${UNI}\\b\\s*[:,-]?`, 'i'), (m) => ({ type: 'cmp', aspect: asp(m[2]), op: '>', value: emAnos(nume(m[1]), m[2]) }))
        || tenta(new RegExp(`${PREF}(?:a\\s+partir\\s+d[eo]s?|a\\s+contar\\s+d[eo]s?)\\s*${N}\\s*${UNI}\\b\\s*[:,-]?`, 'i'), (m) => ({ type: 'cmp', aspect: asp(m[2]), op: '>=', value: emAnos(nume(m[1]), m[2]) }))
        || tenta(new RegExp(`${PREF}${N}\\s*${UNI}\\s+ou\\s+mais\\b\\s*[:,-]?`, 'i'), (m) => ({ type: 'cmp', aspect: asp(m[2]), op: '>=', value: emAnos(nume(m[1]), m[2]) }))
        || tenta(new RegExp(`${PREF}(?:abaixo de|menos de|menor(?:es)? que|inferior a|<)\\s*${N}\\s*${UNI}\\b\\s*[:,-]?`, 'i'), (m) => ({ type: 'cmp', aspect: asp(m[2]), op: '<', value: emAnos(nume(m[1]), m[2]) }))
        || tenta(new RegExp(`${PREF}at[eé]\\s+${N}\\s*${UNI}\\b\\s*[:,-]?`, 'i'), (m) => ({ type: 'cmp', aspect: asp(m[2]), op: '<=', value: emAnos(nume(m[1]), m[2]) }));
}

const f1 = (n) => new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2, useGrouping: false }).format(n);
/** Rótulo curto da faixa, para nomear a prescrição: "10 a 20 kg", "acima de 20 kg", "até 10 kg", "6 a 12 meses". */
export function rotuloFaixa(cond) {
    if (!cond) return '';
    const idade = cond.aspect === 'idade';
    const meses = idade && [cond.lo, cond.hi, cond.value].filter((x) => x !== undefined).every((x) => x < 2);
    const v = (x) => (idade ? (meses ? f1(Math.round(x * 12 * 100) / 100) : f1(x)) : f1(x));
    const un = idade ? (meses ? 'meses' : 'anos') : 'kg';
    if (cond.type === 'between') return `${v(cond.lo)} a ${v(cond.hi)} ${un}`;
    return `${{ '>': 'acima de', '>=': 'a partir de', '<': 'abaixo de', '<=': 'até' }[cond.op] || cond.op} ${v(cond.value)} ${un}`;
}

/** Divide em frases, juntando linhas quebradas pelo PDF. */
export function frasesDe(texto) {
    // linhas que são só subtítulo ("Posologia", "Modo de uso", "Posologia baseada em área…", sem ponto nem número) não fazem parte da frase seguinte
    return String(texto || '').replace(/^[ \t]*(?:posologia|modo de (?:uso|usar)|forma de uso|dosagem)\b[^.:;\d\n]{0,80}$/gim, ' ').replace(/-\n(?=[a-zà-ú])/g, '').replace(/\s*\n\s*/g, ' ').replace(/\s+/g, ' ').trim()
        .split(/(?<=[.;])\s+(?=[A-ZÀ-Ú•\d-])/).map((f) => f.trim()).filter(Boolean)
        // esquema por semana ("1ª semana: …; 2ª semana: …") é uma frase só: as semanas seguintes voltam para a anterior
        .reduce((acc, f) => {
            if (acc.length && RE_INICIO_SEMANA.test(f) && RE_TEM_SEMANA.test(acc[acc.length - 1])) acc[acc.length - 1] += ` ${f}`; else acc.push(f);
            return acc;
        }, []);
}
const RE_INICIO_SEMANA = /^(?:(?:a partir d[aoe]s?\s+|na |nas |da |das )?(?:\d{1,2}\s*[ªa°o]?\s*(?:(?:a|à|e|-|–)\s*\d{1,2}\s*[ªa°o]?\s*)?semanas?|semanas?\s+\d{1,2}|(?:primeira|segunda|terceira|quarta|quinta|sexta|s[eé]tima|oitava)\s+semana))/i;
const RE_TEM_SEMANA = /(?:\d\s*[ªa°o]?\s*semanas?|semanas?\s+\d|(?:primeira|segunda|terceira|quarta|quinta|sexta)\s+semana)/i;

/**
 * @param {string} texto texto da bula (pdftotext ou texto colado)
 * @returns {{secao:string, label:string, publico:string, faixa:{cond:object,texto:string}|null, trecho:string, comando:string, frase:string, completo:boolean, desconhecidos:string[], avisos:string[]}[]}
 */
export function extrairPosologias(texto, opcoes = {}) {
    const todas = dividirSecoes(semEntidades(texto));
    let secoes = todas.filter((s) => SECAO_POSOLOGIA.test(s.title));
    if (!secoes.length) secoes = recortePosologia(todas);
    return daSecoes(secoes.length ? secoes : todas, opcoes); // sem título reconhecível: tenta o texto todo
}

/**
 * Mesmo leitor, para bulas já separadas em seções (documento `bula_texts` do banco: `sections: [{title, text}]`).
 * Só as seções de posologia entram; sem seção reconhecida, devolve lista vazia (não chuta).
 */
export function extrairPosologiasDeSecoes(sections = [], { nome = '', cmed = null } = {}) {
    const lista = (sections || []).map((s) => ({ title: String(s?.title || ''), text: semEntidades(s?.text) }));
    let alvo = lista.filter((s) => SECAO_POSOLOGIA.test(s.title));
    // bula do paciente: o banco nem sempre separa "Como devo usar este medicamento?"; procura a linha do título dentro do texto todo
    if (!alvo.length) alvo = recortePosologia(lista);
    // `cmed` = candidato do catálogo CMED (apresentacaoCmed.js): só preenche o que o TEXTO da bula não diz (concentração única e via)
    const decl = viaDeclarada(lista);
    return daSecoes(alvo, { nome, via: viaDaApresentacao(lista), forcas: forcasDaApresentacao(nome, lista) || forcasDoCmed(cmed), liquido: analisarApresentacao(nome, lista).conversaoLiquida, viaDecl: !decl.length && cmed?.via && !viaDoNome(nome) ? [cmed.via] : decl });
}

const MAPA_ENTIDADES = { reg: '', trade: '', copy: '', sup2: '²', sup3: '³', micro: 'µ', plusmn: '±', ge: '≥', le: '≤', times: '×', deg: '°', ordm: 'º', ordf: 'ª', ndash: '–', mdash: '—', amp: '&', lt: '<', gt: '>', quot: '"', nbsp: ' ', hellip: '…', bull: '•' };
/** Entidades HTML que sobraram no texto do banco (ex.: "Nausedron&reg;", "5 mg/m&sup2;") viram o caractere; as desconhecidas somem. */
export function semEntidades(t) {
    return String(t ?? '').replace(/&#(\d+);/g, (m, n) => String.fromCodePoint(Number(n))).replace(/&([a-zA-Z][a-zA-Z0-9]*);/g, (m, k) => (k in MAPA_ENTIDADES ? MAPA_ENTIDADES[k] : ''));
}

const RE_TITULO_USO = /^\s*(?:\d{1,2}\s*[.)-]?\s*)?(?:como\s+devo\s+usar\s+este\s+medicamento\s*\??|posologia\s+e\s+modo\s+de\s+usar)\s*$/i;
const RE_TITULO_SEGUINTE = /^\s*(?:\d{1,2}\s*[.)-]?\s*)?(?:o\s+que\s+devo\s+fazer|quais\s+os\s+males|o\s+que\s+acontece\s+se|rea[cç][oõ]es\s+adversas|superdose|dizeres\s+legais|onde,?\s+como|para\s+que\s+este|como\s+este\s+medicamento\s+funciona|quando\s+n[aã]o\s+devo|o\s+que\s+devo\s+saber)/i;
/** Recorta, do texto todo, o trecho entre a linha "COMO DEVO USAR ESTE MEDICAMENTO?" (ou "POSOLOGIA E MODO DE USAR") e o próximo título. */
export function recortePosologia(secoes) {
    const linhas = secoes.flatMap((s) => String(s.text || '').split('\n'));
    const out = [];
    for (let i = 0; i < linhas.length; i++) {
        if (!RE_TITULO_USO.test(linhas[i])) continue;
        let j = i + 1;
        while (j < linhas.length && !RE_TITULO_SEGUINTE.test(linhas[j])) j++;
        const texto = linhas.slice(i + 1, j).join('\n').trim();
        if (texto) out.push({ title: linhas[i].trim(), text: texto });
        i = j - 1;
    }
    return out.length ? out : recorteEmLinha(secoes);
}

// Bula do paciente do BulasMed: muitas vezes o título vem NO MEIO do texto, na mesma linha ("…DAS CRIANÇAS. COMO DEVO USAR ESTE MEDICAMENTO? Deve-se…"
// ou "Posologia de Climene Uma drágea…") e o banco guardou tudo numa seção só (ex.: "dizeres legais"). Só o título em MAIÚSCULAS
// (a remissão "vide item Como devo usar este medicamento?" vem em minúsculas e fica de fora) ou "Posologia de/e Modo de Usar de <Nome>".
const RE_USO_EM_LINHA = /COMO DEVO USAR ESTE MEDICAMENTO\s*\?|Posologia e Modo de Usar de\s+[A-ZÁÉÍÓÚÂÊÔÃÕÇ][\wÀ-ÿ®]*|Posologia de\s+[A-ZÁÉÍÓÚÂÊÔÃÕÇ][\wÀ-ÿ®]*/g;
const RE_FIM_EM_LINHA = /O QUE DEVO FAZER|QUAIS OS MALES|O QUE ACONTECE SE|ONDE, COMO E POR QUANTO|SUPERDOSE|REAÇÕES ADVERSAS|DIZERES LEGAIS|ADVERTÊNCIAS E PRECAUÇÕES|INTERAÇÕES MEDICAMENTOSAS|(?:Rea[cç][õo]es adversas|Superdose|Superdosagem|Intera[cç][õo]es medicamentosas|Contraindica[cç][õo]es|Precau[cç][õo]es|Advert[eê]ncias|Armazenamento|Dizeres legais)\s+de\s+[A-ZÁÉÍÓÚÂÊÔÃÕÇ]/;
const MAX_EM_LINHA = 4000;
export function recorteEmLinha(secoes) {
    const out = [];
    for (const sec of secoes) {
        const t = String(sec.text || '');
        for (const m of t.matchAll(RE_USO_EM_LINHA)) {
            const ini = m.index + m[0].length;
            const resto = t.slice(ini, ini + MAX_EM_LINHA);
            const f = resto.search(RE_FIM_EM_LINHA);
            const texto = (f >= 0 ? resto.slice(0, f) : resto).trim();
            if (texto.length > 15) out.push({ title: m[0].trim(), text: texto });
        }
        if (out.length) break;
    }
    return out;
}

// Tipos de frase da seção de posologia. Só "posologia" vira comando da barra; os outros são mostrados com o trecho e uma nota,
// porque virar frase de prescrição seria enganoso (ex.: "caso necessário, a dose pode ser aumentada para 10 mg").
const RE_AJUSTE = /insufici[eê]ncia\s+(?:renal|hep[aá]tica)|clearance|depura[cç][aã]o\s+da\s+creatinina|fun[cç][aã]o\s+(?:renal|hep[aá]tica)|hemodi[aá]lise|disfun[cç][aã]o\s+(?:renal|hep[aá]tica)/i;
const RE_LIMITE = /\bdose\s+(?:di[aá]ria\s+)?m[aá]xima\b|\bm[aá]ximo\s+de\b|\bn[aã]o\s+(?:se\s+)?(?:deve\s+|devem\s+)?exceder\b|\bat[eé]\s+(?:um\s+|a\s+dose\s+)?m[aá]xim[oa]\b|\bexceder\b/i;
const RE_TITULACAO = /\baument(?:ad|ar|o)|\bincremento|\bgradualmente|\bap[oó]s\s+(?:uma|1|\d+)\s+semanas?\b|\bescalon|\b\d+[ªa]\s+(?:a\s+\d+[ªa]\s+)?semana\b|\bcaso\s+(?:seja\s+)?necess[aá]rio\b/i;
const RE_EXCECAO = /\bexceto\b|\bsalvo\b|\bcom\s+exce[cç][aã]o\b/i;
const NOTAS = {
    excecao: 'Frase com exceção ("exceto…"): estruture à mão, uma posologia por situação.',
    limite: 'Limite de dose (dose máxima): não é uma prescrição; serve para o aviso de dose máxima.',
    ajuste: 'Ajuste por função renal ou hepática: não é uma prescrição geral; estruture à mão.',
    titulacao: 'Aumento ou titulação de dose: estruture em fases à mão (ex.: 1,25mg 1x/dia 1s > 2,5mg 1x/dia 1s).',
};
export const TIPOS = { posologia: 'Posologia', excecao: 'Com exceção', titulacao: 'Titulação', limite: 'Limite de dose', ajuste: 'Ajuste renal/hepático' };

/** ajuste | limite | excecao | titulacao | posologia (nesta ordem de prioridade). */
export function tipoDaFrase(f) {
    if (RE_AJUSTE.test(f)) return 'ajuste';
    if (RE_LIMITE.test(f)) return 'limite';
    if (RE_EXCECAO.test(f)) return 'excecao';
    if (RE_TITULACAO.test(f)) return 'titulacao';
    return 'posologia';
}

/** Tira o enfeite que não é posologia ("a dose recomendada é de", "recomenda-se", nome do medicamento). */
function limpaFrase(f, nome = '') {
    let t = f;
    // forma e unidade que fazem parte do nome ("Tylenol Gotas", "Dipirona Comprimido") não podem sumir da frase: "20 gotas" viraria "20"
    const FORMA_NO_NOME = /^(?:gotas?|comprimidos?|c[aá]psulas?|dr[aá]geas?|ampolas?|sach[eê]s?|solu[cç][aã]o|suspens[aã]o|xarope|oral|injet[aá]vel|sublingual)$/i;
    for (const w of String(nome || '').split(/\s+/).filter((x) => x.length >= 4 && !FORMA_NO_NOME.test(x.replace(/[()]/g, '')))) t = t.replace(new RegExp(`\\b${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'gi'), ' ');
    return t
        .replace(/\b(?:a\s+)?(?:dose|dosagem)(?:\s+(?:inicial|recomendada|usual|habitual|di[aá]ria|de\s+manuten[cç][aã]o))*\s+(?:[eé]|ser[aá]|deve\s+ser)(?:\s+de)?\s*/gi, ' ')
        .replace(/\b(?:deve|devem|pode|podem)\s+ser\s+(?:tomad|administrad|utilizad|ingerid)[oa]s?\b/gi, ' ')
        .replace(/\bfase\s+de\s+titula[cç][aã]o\b/gi, ' ')
        .replace(/\b(?:a\s+)?(?:dose|posologia)\s+(?:total\s+)?di[aá]ria(?:\s+recomendada)?\s+(?:[eé]|ser[aá])?(?:\s+de)?\s*/gi, ' ')
        .replace(/\b(?:os\s+)?pacientes(?:\s+com\s+[^,.;:\d]{3,60}?)?\s+(?:devem|dever[aã]o)\s+(?:ser\s+tratados\s+com|tomar|prosseguir\s+com|receber|utilizar)\s*/gi, ' ')
        .replace(/\b(?:voc[eê]|o\s+paciente)\s+deve\s+(?:tomar|usar|ingerir)\s*/gi, ' ')
        .replace(/\b(?:recomenda-se|recomendam-se)\s+(?:utilizar|usar|tomar|administrar)?\s*/gi, ' ')
        .replace(/\b(?:utilizar|administrar)\s+(?=\d)/gi, ' ')
        .replace(/\(\s*\d+(?:[.,]\d+)?\s*(?:mg|mcg|g|ui)\s*\)/gi, ' ')
        .replace(/\(\s*(?:um|uma|dois|duas|tr[eê]s|quatro|cinco|seis|sete|oito|nove|dez|onze|doze|vinte(?:\s+e\s+quatro)?|quarenta\s+e\s+oito|setenta\s+e\s+duas|meio|meia)\s*\)/gi, ' ') // número por extenso entre parênteses: "1 (um)", "12 (doze)"
        .replace(/\(\s*(?:comprimidos?|c[aá]psulas?|dr[aá]geas?|sach[eê]s?|ampolas?)\s+(?:de\s+)?\d+(?:[.,]\d+)?\s*(?:mg|mcg|g|ui)\s*\)/gi, ' ') // "(comprimido de 50 mg)": só descreve a apresentação
        .replace(/(\b\d+(?:[.,]\d+)?\s*(?:comprimidos?|c[aá]psulas?|dr[aá]geas?))\s+(?:de\s+)?\d+(?:[.,]\d+)?\s*(?:mg|mcg|g|ui)\b/gi, '$1') // "1 comprimido de 100 mg": a concentração é da apresentação
        .replace(/\brecomenda-se\b|\bpara\s+(?:ambas|todas)\s+as\s+indica[cç][oõ]es,?/gi, ' ')
        .replace(/\s+/g, ' ').replace(/\s+([,.;:])/g, '$1').trim();
}

/** Indicação no começo ("Para dor pós-operatória, ..."; "Em crises agudas de gota a dose..."): vira rótulo. */
function indicacaoDe(f) {
    const tr = f.match(/^Para\s+(?:o\s+)?tratamento\s+(?:d[aeo]s?|de)\s+([^,:\d(]{3,80}?)\s*[:,]\s*/i);
    if (tr) return { rotulo: tr[1].trim(), resto: f.slice(tr[0].length) };
    const m = f.match(/^(?:Para|Em|No|Na|Nos|Nas)\s+([^,\d(]{3,80}?)(?:,\s*|\s+(?=a\s+(?:dose|dosagem)\b))/i);
    return m && !/^(?:todas|ambas)\b/i.test(m[1]) ? { rotulo: m[1].trim(), resto: f.slice(m[0].length) } : null;
}

const RE_NAO_ORAL = /injet|intraven|intramusc|subcut[aâ]ne|infus|aplicador|pomada|creme|gel\b|col[ií]rio|oft[aá]lmic|\bolhos?\b|\bouvidos?\b|otol[oó]gic|supositor|inala|spray|adesivo|transd[eé]rmic|nasal|narina|vaginal|retal|t[oó]pic|dermat|sublingual|\bpele\b|\bnebuliz/i;
/** 'vo' quando o próprio texto mostra que é de engolir (comprimido, cápsula, "uso oral"…) e nada indica outra via. Sempre "a conferir". */
export function viaEvidente(texto) {
    const t = String(texto || '');
    if (RE_NAO_ORAL.test(t)) return '';
    return /\b(?:comprimidos?|c[aá]psulas?|dr[aá]geas?|uso\s+oral|via\s+oral|ingerir|engolir)\b/i.test(t) ? 'vo' : '';
}

/** 'vo' só quando a apresentação é claramente oral (comprimido, cápsula, solução oral…) e nada indica outra via. */
export function viaDaApresentacao(sections = []) {
    const t = (sections || []).filter((s) => /apresenta|forma farmac|composi/i.test(String(s?.title || ''))).map((s) => String(s.text || '')).join(' ');
    if (!t) return '';
    if (/injet|ampola|frasco-ampola|pomada|creme|gel\b|col[ií]rio|oft[aá]lmic|otol[oó]gic|supositor|inalat|spray|adesivo|transd[eé]rmic|nasal/i.test(t)) return '';
    return /comprimid|c[aá]psula|dr[aá]gea|solu[cç][aã]o\s+oral|suspens[aã]o\s+oral|xarope|gotas\s+orais/i.test(t) ? 'vo' : '';
}

/** Via que o NOME da bula já diz pela forma farmacêutica ("Rivotril (Comprimido sublingual)", "Colírio…"). Devolve a palavra da frase ("oral", "sublingual"…) ou ''. */
export function viaDoNome(nome) {
    const n = String(nome || '');
    if (/sublingual/i.test(n)) return 'sublingual';
    if (/col[ií]rio|oft[aá]lmic/i.test(n)) return 'oftálmica';
    if (/otol[oó]gic|gotas auriculares/i.test(n)) return 'otológica';
    if (/spray nasal|solu[cç][aã]o nasal|nasal/i.test(n)) return 'nasal';
    if (/supositor|retal/i.test(n)) return 'retal';
    if (/[oó]vulo|vaginal|creme vaginal/i.test(n)) return 'vaginal';
    if (/inalat|aerossol|p[oó] para inala|c[aá]psula inalat/i.test(n)) return 'inalatória';
    if (/adesivo|transd[eé]rmic/i.test(n)) return 'transdérmica';
    if (/pomada|creme|gel\b|loç[aã]o|t[oó]pic/i.test(n)) return 'tópica';
    if (/injet|ampola|frasco-ampola/i.test(n)) return '';
    if (/comprimid|c[aá]psula|dr[aá]gea|xarope|suspens[aã]o oral|solu[cç][aã]o oral|gotas orais|sach[eê]|p[oó] para suspens/i.test(n)) return 'oral';
    return '';
}

const FORMAS = [['comprimido revestido', /comprimidos? revestidos?/i], ['comprimido sublingual', /comprimidos? sublingua(?:l|is)/i], ['comprimido', /comprimidos?/i], ['cápsula', /c[aá]psulas?/i], ['drágea', /dr[aá]geas?/i], ['xarope', /xarope/i], ['solução oral', /solu[cç][aã]o oral/i], ['suspensão oral', /suspens[aã]o oral|p[oó] para suspens/i], ['gotas', /\bgotas\b/i], ['colírio', /col[ií]rio/i], ['pomada', /pomada/i], ['creme', /\bcreme\b/i], ['gel', /\bgel\b/i], ['spray', /spray|aerossol/i], ['injetável', /injet|ampola|frasco-ampola/i], ['supositório', /supositor/i], ['óvulo', /[oó]vulo/i], ['adesivo', /adesivo|transd[eé]rmic/i], ['pó/sachê', /sach[eê]/i]];
const VIA_DA_FORMA = { 'comprimido sublingual': 'sublingual', colírio: 'oftálmica', pomada: 'tópica', creme: 'tópica', gel: 'tópica', supositório: 'retal', óvulo: 'vaginal', adesivo: 'transdérmica', 'comprimido': 'oral', 'comprimido revestido': 'oral', cápsula: 'oral', drágea: 'oral', xarope: 'oral', 'solução oral': 'oral', 'suspensão oral': 'oral', 'pó/sachê': 'oral' };

/**
 * Rastreio da apresentação da bula: formas farmacêuticas, concentrações (mg) e a via que se deduz delas, dizendo DE ONDE veio
 * (nome da bula, seção de apresentações ou texto). Só informa; a via só entra no comando quando a frase não a declara.
 * @returns {{formas:string[], mgs:number[], via:string, origem:string, resumo:string}}
 */
export function rastrearApresentacao(nome = '', sections = [], cmed = null) {
    const apres = (sections || []).filter((x) => /apresenta|forma farmac|composi/i.test(String(x?.title || ''))).map((x) => String(x.text || '')).join(' ');
    const nomeStr = String(nome || '');
    const formas = [];
    for (const [f, re] of FORMAS) if ((re.test(nomeStr) || re.test(apres)) && !formas.some((g) => g.startsWith(f) || f.startsWith(g))) formas.push(f);
    const forc = forcasDaApresentacao(nome, sections);
    const decl = viaDeclarada(sections);
    let via = decl.length === 1 ? decl[0] : '', origem = via ? 'cabeçalho da bula (via declarada)' : '';
    if (!via && decl.length === 0) { via = viaDoNome(nomeStr); origem = via ? 'nome da bula' : ''; }
    if (!via) { const v = viaDaApresentacao(sections); if (v) { via = 'oral'; origem = 'seção de apresentações'; } }
    if (!via) { const v = FORMAS.map(([f, re]) => (re.test(apres) ? VIA_DA_FORMA[f] : '')).filter(Boolean); const u = [...new Set(v)]; if (u.length === 1 && !/injet|ampola/i.test(apres)) { via = u[0]; origem = 'seção de apresentações'; } }
    if (!via) { const v = viaEvidente((sections || []).map((x) => String(x?.text || '')).join(' ').slice(0, 20000)); if (v) { via = 'oral'; origem = 'texto da bula'; } }
    const mgs = forc?.mgs || [];
    const analise = analisarApresentacao(nome, sections);
    const formasAn = [...new Set(analise.entradas.map((e) => e.forma).filter(Boolean))];
    const resumo = [formas.length ? formas.join(' / ') : (formasAn.length ? formasAn.join(' / ') : 'forma não identificada'), mgs.length ? mgs.map((n) => String(n).replace('.', ',') + ' mg').join(', ') : '', via ? `via deduzida: ${via} (${origem})` : 'via não deduzida'].filter(Boolean).join(' · ');
    const detalhe = resumoDaAnalise(analise);
    const base = detalhe ? `${resumo} — ${detalhe}` : resumo;
    const comCmed = cmed?.resumo ? `${base} · ${cmed.resumo}` : base;
    return { formas, mgs, via, origem, cmed: cmed ? { forma: cmed.forma, concentracoes: cmed.concentracoes, via: cmed.via, n: cmed.n, exemplo: cmed.exemplo } : null, resumo: comCmed, entradas: analise.entradas.slice(0, 12), equivalencia: analise.equivalencia, texto_completo: analise.texto_completo };
}

const resumoDesconhecidos = (d) => (d.length > 6 ? [...d.slice(0, 6).map((x) => `não entendi: ${x}`), `… e mais ${d.length - 6} palavra(s) não entendida(s)`] : d.map((x) => `não entendi: ${x}`));

export function lerSecoes(base, { nome = '', via = '' } = {}) { return daSecoes(base, { nome, via }); }

function daSecoes(base, { nome = '', via = '', forcas = null, liquido = null, viaDecl = [] } = {}) {
    const viaNome = viaDecl.length === 1 ? viaDecl[0] : (viaDecl.length === 0 ? viaDoNome(nome) : ''); // via escrita no cabeçalho vale mais que a do nome; várias declaradas = não deduz
    const achados = [];
    for (const s of base) {
        for (const f of frasesDe(s.text)) {
            if (!TEM_DOSE.test(f) || !TEM_FREQ.test(f)) continue;
            // rótulo de público no começo ('Adultos: ...') não faz parte da posologia; fica no relatório
            const rot = f.match(/^(?!(?:Para|Em|No|Na|Nos|Nas)\s)([A-Za-zÀ-ú][A-Za-zÀ-ú ]{2,40}):\s+(?=\S)/);
            const semRot = rot ? f.slice(rot[0].length) : f;
            let tipo = tipoDaFrase(semRot);
            // titulação escrita por semana ("1ª semana … 2ª semana …") vira fases; se não virar, continua como titulação
            const porSemana = tipo === 'titulacao' && /semana/i.test(semRot) && / > /.test(interpretarPosologia(limpaFrase(semRot, nome)).comando);
            if (porSemana) tipo = 'posologia';
            const base0 = { secao: s.title.trim(), tipo, publico: rot ? rot[1].trim() : '', trecho: f.slice(0, 500) };
            if (tipo !== 'posologia') {
                achados.push({ ...base0, faixa: null, label: [s.contexto || '', base0.publico, TIPOS[tipo]].filter(Boolean).join(' · '), comando: '', frase: '', completo: false, desconhecidos: [], avisos: [], nota: NOTAS[tipo], viaInferida: false });
                continue;
            }
            const ind = indicacaoDe(semRot);
            const limpa = limpaFrase(ind ? ind.resto : semRot, nome);
            const fx = extrairFaixa(limpa);
            const alvo = fx ? fx.resto : limpa;
            let r = interpretarPosologia(alvo);
            let viaInferida = false;
            const viaUso = viaNome || (via || viaEvidente(alvo) || viaEvidente(s.text) ? 'oral' : '');
            if (viaUso && /Falta a via/.test((r.resultado?.erros || []).join(' '))) { const r2 = interpretarPosologia(`por via ${viaUso} ${alvo.replace(/[.;]\s*$/, '')}`); if (r2.resultado?.frase) { r = r2; viaInferida = true; } }
            // 50 mg ao dia numa bula de comprimido de 25 mg → 2 comprimidos (só com concentração única e conta exata)
            let notaConversao = '';
            const conv = (forcas ? converterParaUnidades(r.comando, forcas) : null) || (liquido ? converterLiquido(r.comando, liquido) : null);
            if (conv) { const r3 = interpretarPosologia(conv.comando); if (r3.resultado?.frase && !(r3.desconhecidos || []).length) { r = r3; notaConversao = conv.nota; } }
            const desconhecidos = r.desconhecidos || [];
            // limites escritos na bula (dose mín./máx., vezes ao dia, intervalo): só guardados para uso clínico futuro; a frase não muda
            const limites = limitesDaFrase(semRot);
            const avisoFaixa = limites?.faixa ? `A bula dá intervalo (${resumoLimites(limites)}): a frase usa o valor maior; o médico decide e edita o texto.` : '';
            achados.push({
                ...base0, limites, faixa: fx ? { cond: fx.cond, texto: describeCondition(fx.cond) } : null,
                label: [s.contexto || '', base0.publico, ind?.rotulo || '', fx ? rotuloFaixa(fx.cond) : '', !porSemana && /\bdose\s+inicial\b/i.test(semRot) ? 'Dose inicial' : '', !porSemana && /\bmanuten[cç][aã]o\b/i.test(semRot) ? 'Manutenção' : ''].filter(Boolean).join(' · ') || 'Geral',
                comando: r.comando || '', frase: r.resultado?.frase || '', completo: !!r.completo, desconhecidos,
                avisos: [...resumoDesconhecidos(desconhecidos), ...(r.avisos || []), ...(r.resultado?.erros || []), ...(avisoFaixa ? [avisoFaixa] : [])], viaInferida,
                nota: porSemana ? 'Esquema por semana convertido em fases (uma por semana): confira as durações.' + (viaInferida ? ' Via oral inferida da apresentação.' : '') : viaInferida ? 'Via inferida do nome/texto da bula (comprimido, cápsula, uso oral…): confira.' : '',
                convertida: !!notaConversao,
            });
            if (notaConversao) { const u = achados[achados.length - 1]; u.nota = [u.nota, notaConversao].filter(Boolean).join(' '); }
            if (porSemana) {
                // cada título de semana também vira uma posologia própria, com o título como rótulo
                const ultimo = achados[achados.length - 1];
                ultimo.label = [ultimo.label === 'Geral' ? '' : ultimo.label, 'Esquema completo'].filter(Boolean).join(' · ');
                for (const w of semanasSeparadas(alvo) || []) {
                    let rw = w;
                    let viaW = false;
                    if ((viaNome || via) && /Falta a via/.test((rw.resultado?.erros || []).join(' '))) { const r2 = interpretarPosologia(`por via ${viaNome || 'oral'} ${w.comando}`); if (r2.resultado?.frase) { rw = { ...w, ...r2 }; viaW = true; } }
                    const desc = rw.desconhecidos || [];
                    achados.push({
                        ...base0, trecho: `${base0.trecho.slice(0, 460)} [${w.rotulo}]`, faixa: null,
                        label: [ultimo.label.replace(/ · Esquema completo$/, '').replace(/^Esquema completo$/, ''), w.rotulo].filter(Boolean).join(' · '),
                        comando: rw.comando || '', frase: rw.resultado?.frase || '', completo: !!rw.completo, desconhecidos: desc,
                        avisos: [...resumoDesconhecidos(desc), ...(rw.resultado?.erros || [])], viaInferida: viaW,
                        nota: `Uma semana do esquema (${w.rotulo}), como posologia própria.${viaW ? ' Via oral inferida da apresentação.' : ''}`,
                    });
                }
            }
        }
    }
    return achados;
}

/** Tabela em Markdown para o João conferir. */
export function relatorioMarkdown(nome, achados) {
    const linhas = [`## ${nome}`, '', `${achados.length} frase(s) com dose e frequência. Tudo **a conferir** contra a bula. Cada faixa de peso ou de idade é uma prescrição distinta (uma linha cada), com um rótulo (label) para nomear a prescrição.`, ''];
    if (!achados.length) return linhas.concat(['(nada reconhecido)', '']).join('\n');
    linhas.push('| Situação | Rótulo (label) | Trecho da bula | Linha da barra | Frase gerada | Pendências |', '|---|---|---|---|---|---|');
    const cel = (t) => String(t || '').replace(/\|/g, '/').replace(/\n/g, ' ');
    for (const a of achados) {
        linhas.push(`| ${a.tipo && a.tipo !== 'posologia' ? TIPOS[a.tipo] : a.completo ? 'OK' : 'revisar'} | ${cel(a.label)} | ${cel(a.trecho)} | ${a.comando ? `\`${cel(a.comando)}\`` : '—'} | ${cel(a.frase)} | ${cel([...a.avisos, a.nota].filter(Boolean).join('; '))} |`);
    }
    return linhas.concat(['']).join('\n');
}
