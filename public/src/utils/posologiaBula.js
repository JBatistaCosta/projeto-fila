// Lê a seção de posologia de uma bula (texto já extraído) e propõe uma linha da barra de comando por frase.
// Só LISTA candidatos com o trecho original: nada é aplicado nem gravado; quem decide é a revisão humana ("a conferir").
// Sem IA: reaproveita o interpretador por extenso (interpretaPosologia.js). Frase que não for entendida fica marcada.
import { dividirSecoes } from './anvisaPdf.js';
import { interpretarPosologia } from './interpretaPosologia.js';

// Bula do profissional: "8. POSOLOGIA E MODO DE USAR"; bula do paciente: "6. COMO DEVO USAR ESTE MEDICAMENTO?"
const SECAO_POSOLOGIA = /posologia e modo de usar|como devo usar este medicamento/i;
const TEM_DOSE = /\b\d+(?:[.,]\d+)?\s*(?:mg|g|mcg|µg|ml|mL|ui|gotas?|comprimidos?|c[aá]psulas?|ampolas?|colher(?:es)?|aplica[cç][oõ]es|jatos?|cm)\b|\b(?:um|uma|dois|duas|meio|meia)\s+(?:comprimidos?|c[aá]psulas?|gotas?|colher)/i;
const TEM_FREQ = /\bvez(?:es)?\b|\bhoras?\b|\bdi[aá]ri|\bpor dia\b|\bao dia\b|\bsemana|\d\s*\/\s*\d+\s*h|\ba cada\b/i;

/** Divide em frases, juntando linhas quebradas pelo PDF. */
export function frasesDe(texto) {
    return String(texto || '').replace(/-\n(?=[a-zà-ú])/g, '').replace(/\s*\n\s*/g, ' ').replace(/\s+/g, ' ').trim()
        .split(/(?<=[.;:])\s+(?=[A-ZÀ-Ú•\d-])/).map((f) => f.trim()).filter(Boolean);
}

/**
 * @param {string} texto texto da bula (pdftotext ou texto colado)
 * @returns {{secao:string, publico:string, trecho:string, comando:string, frase:string, completo:boolean, desconhecidos:string[], avisos:string[]}[]}
 */
export function extrairPosologias(texto) {
    const secoes = dividirSecoes(texto).filter((s) => SECAO_POSOLOGIA.test(s.title));
    const base = secoes.length ? secoes : dividirSecoes(texto); // sem título reconhecível: tenta o texto todo
    const achados = [];
    for (const s of base) {
        for (const f of frasesDe(s.text)) {
            if (!TEM_DOSE.test(f) || !TEM_FREQ.test(f)) continue;
            // rótulo de público no começo ('Adultos: ...') não faz parte da posologia; fica no relatório
            const rot = f.match(/^([A-Za-zÀ-ú][A-Za-zÀ-ú ]{2,40}):\s+(?=\S)/);
            const r = interpretarPosologia(rot ? f.slice(rot[0].length) : f);
            achados.push({
                secao: s.title.trim(), publico: rot ? rot[1].trim() : '', trecho: f.slice(0, 500), comando: r.comando || '', frase: r.resultado?.frase || '',
                completo: !!r.completo, desconhecidos: r.desconhecidos || [], avisos: [...(r.avisos || []), ...(r.resultado?.erros || [])],
            });
        }
    }
    return achados;
}

/** Tabela em Markdown para o João conferir. */
export function relatorioMarkdown(nome, achados) {
    const linhas = [`## ${nome}`, '', `${achados.length} frase(s) com dose e frequência. Tudo **a conferir** contra a bula.`, ''];
    if (!achados.length) return linhas.concat(['(nada reconhecido)', '']).join('\n');
    linhas.push('| Situação | Público | Trecho da bula | Linha da barra | Frase gerada | Pendências |', '|---|---|---|---|---|---|');
    const cel = (t) => String(t || '').replace(/\|/g, '/').replace(/\n/g, ' ');
    for (const a of achados) {
        linhas.push(`| ${a.completo ? 'OK' : 'revisar'} | ${cel(a.publico)} | ${cel(a.trecho)} | \`${cel(a.comando)}\` | ${cel(a.frase)} | ${cel([...a.desconhecidos.map((d) => `não entendi: ${d}`), ...a.avisos].join('; '))} |`);
    }
    return linhas.concat(['']).join('\n');
}
