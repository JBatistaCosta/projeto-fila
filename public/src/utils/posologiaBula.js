// Lê a seção de posologia de uma bula (texto já extraído) e propõe uma linha da barra de comando por frase.
// Só LISTA candidatos com o trecho original: nada é aplicado nem gravado; quem decide é a revisão humana ("a conferir").
// Sem IA: reaproveita o interpretador por extenso (interpretaPosologia.js). Frase que não for entendida fica marcada.
import { dividirSecoes } from './anvisaPdf.js';
import { interpretarPosologia } from './interpretaPosologia.js';
import { describeCondition } from './caseLogic.js';

// Bula do profissional: "8. POSOLOGIA E MODO DE USAR"; bula do paciente: "6. COMO DEVO USAR ESTE MEDICAMENTO?"
const SECAO_POSOLOGIA = /posologia e modo de usar|como devo usar este medicamento|^\W*posologia\W*$|modo de usar/i;
const TEM_DOSE = /\b\d+(?:[.,]\d+)?\s*(?:mg|g|mcg|µg|ml|mL|ui|gotas?|comprimidos?|c[aá]psulas?|ampolas?|colher(?:es)?|aplica[cç][oõ]es|jatos?|cm)\b|\b(?:um|uma|dois|duas|meio|meia)\s+(?:comprimidos?|c[aá]psulas?|gotas?|colher)/i;
const TEM_FREQ = /\bvez(?:es)?\b|\bhoras?\b|\bdi[aá]ri|\bpor dia\b|\bao dia\b|\bsemana|\d\s*\/\s*\d+\s*h|\ba cada\b/i;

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
    return String(texto || '').replace(/-\n(?=[a-zà-ú])/g, '').replace(/\s*\n\s*/g, ' ').replace(/\s+/g, ' ').trim()
        .split(/(?<=[.;])\s+(?=[A-ZÀ-Ú•\d-])/).map((f) => f.trim()).filter(Boolean);
}

/**
 * @param {string} texto texto da bula (pdftotext ou texto colado)
 * @returns {{secao:string, label:string, publico:string, faixa:{cond:object,texto:string}|null, trecho:string, comando:string, frase:string, completo:boolean, desconhecidos:string[], avisos:string[]}[]}
 */
export function extrairPosologias(texto) {
    const secoes = dividirSecoes(texto).filter((s) => SECAO_POSOLOGIA.test(s.title));
    return daSecoes(secoes.length ? secoes : dividirSecoes(texto)); // sem título reconhecível: tenta o texto todo
}

/**
 * Mesmo leitor, para bulas já separadas em seções (documento `bula_texts` do banco: `sections: [{title, text}]`).
 * Só as seções de posologia entram; sem seção reconhecida, devolve lista vazia (não chuta).
 */
export function extrairPosologiasDeSecoes(sections = []) {
    return daSecoes((sections || []).filter((s) => SECAO_POSOLOGIA.test(String(s?.title || ''))).map((s) => ({ title: String(s.title), text: String(s.text || '') })));
}

function daSecoes(base) {
    const achados = [];
    for (const s of base) {
        for (const f of frasesDe(s.text)) {
            if (!TEM_DOSE.test(f) || !TEM_FREQ.test(f)) continue;
            // rótulo de público no começo ('Adultos: ...') não faz parte da posologia; fica no relatório
            const rot = f.match(/^([A-Za-zÀ-ú][A-Za-zÀ-ú ]{2,40}):\s+(?=\S)/);
            const semRot = rot ? f.slice(rot[0].length) : f;
            const fx = extrairFaixa(semRot);
            const r = interpretarPosologia(fx ? fx.resto : semRot);
            achados.push({
                secao: s.title.trim(), publico: rot ? rot[1].trim() : '', faixa: fx ? { cond: fx.cond, texto: describeCondition(fx.cond) } : null,
                label: [rot ? rot[1].trim() : '', fx ? rotuloFaixa(fx.cond) : ''].filter(Boolean).join(' · '),
                trecho: f.slice(0, 500), comando: r.comando || '', frase: r.resultado?.frase || '',
                completo: !!r.completo, desconhecidos: r.desconhecidos || [], avisos: [...(r.avisos || []), ...(r.resultado?.erros || [])],
            });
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
        linhas.push(`| ${a.completo ? 'OK' : 'revisar'} | ${cel(a.label)} | ${cel(a.trecho)} | \`${cel(a.comando)}\` | ${cel(a.frase)} | ${cel([...a.desconhecidos.map((d) => `não entendi: ${d}`), ...a.avisos].join('; '))} |`);
    }
    return linhas.concat(['']).join('\n');
}
