// Extrai frases de "dose máxima" de bulas profissionais em PDF, sem IA (regras de texto).
// Uso: node scripts/doseMaximaPdf.mjs bula1.pdf [bula2.pdf ...]   (precisa do pdftotext)
// Só LISTA candidatos com o trecho exato; quem decide o valor é a revisão humana (status 'a_conferir').
import { execFileSync } from 'node:child_process';
import { basename } from 'node:path';

const GATILHOS = /\b(dose m[aá]xima|dose di[aá]ria m[aá]xima|dose m[aá]xima di[aá]ria|m[aá]ximo de|m[aá]xima de|n[aã]o (?:deve|devem|deveria) exceder|n[aã]o exceder|n[aã]o ultrapassar|limite m[aá]ximo|limite de dose|at[eé] um m[aá]ximo)\b/i;
// Excluídos: concentração máxima no sangue e velocidade de infusão não são dose.
const RUIDO = /(concentra[cç][aã]o plasm[aá]tica m[aá]xima|concentra[cç][oõ]es? m[aá]xim|pico|Cmax|tempo para|efeito m[aá]ximo|estabilidade|dilui[cç][aã]o|temperatura)/i;
const VALOR = /(\d{1,3}(?:\.\d{3})*(?:,\d+)?|\d+(?:[.,]\d+)?)\s*(mg|g|mcg|µg|ug|mL|ml|UI|U|mEq)(?:\s*\/\s*(kg|m2|m²))?(?:\s*(?:\/|por|ao|a cada)\s*(dia|dose|hora|h|semana|\d+\s*(?:h|horas)))?/gi;

export function normalizar(texto) {
    return String(texto || '')
        .replace(/-\n(?=[a-zà-ú])/g, '')
        .replace(/\f/g, '\n')
        .replace(/[ \t]+/g, ' ')
        .replace(/\n{2,}/g, '\n');
}

function publicoDe(s) {
    const t = s.toLowerCase();
    const ped = /(crian[cç]a|pedi[aá]tric|neonat|lactente|infantil|< ?\d+ anos|menores de)/.test(t);
    const adu = /(adulto|idoso)/.test(t);
    if (ped && adu) return 'adulto e pediátrico';
    if (ped) return 'pediátrico';
    if (adu) return 'adulto';
    return 'não indicado';
}

function viaDe(s) {
    const t = s.toLowerCase();
    const vias = [];
    if (/\b(intravenos|endovenos|\biv\b|\bev\b)/.test(t)) vias.push('EV');
    if (/\b(intramuscular|\bim\b)/.test(t)) vias.push('IM');
    if (/\b(subcut[aâ]ne|\bsc\b)/.test(t)) vias.push('SC');
    if (/\b(oral|\bvo\b|comprimid|c[aá]psula)/.test(t)) vias.push('VO');
    return vias.length ? vias.join('/') : 'não indicada';
}

export function valoresDe(s) {
    const out = [];
    for (const m of s.matchAll(VALOR)) {
        out.push({ texto: m[0].trim(), numero: m[1], unidade: m[2], por: m[3] || null, periodo: m[4] || null });
    }
    return out;
}

// Devolve [{secao, trecho, publico, via, valores}]; 'secao' é o último título numerado visto.
export function extrairDoseMaxima(texto) {
    const linhas = normalizar(texto).split('\n');
    const achados = [];
    let secao = '';
    let buf = '';
    const fechar = () => {
        const frases = buf.replace(/\s+/g, ' ').split(/(?<=[.;])\s+(?=[A-ZÀ-Ú0-9•-])/);
        for (const f of frases) {
            if (!GATILHOS.test(f) || RUIDO.test(f)) continue;
            const valores = valoresDe(f);
            if (!valores.length) continue;
            achados.push({ secao, trecho: f.trim().slice(0, 500), publico: publicoDe(f), via: viaDe(f), valores });
        }
        buf = '';
    };
    for (const l of linhas) {
        const titulo = l.match(/^\s*(\d{1,2})\.\s+([A-ZÀ-Ú][A-ZÀ-Ú ,\/-]{6,})\s*$/);
        if (titulo) { fechar(); secao = `${titulo[1]}. ${titulo[2].trim()}`; continue; }
        buf += ' ' + l;
    }
    fechar();
    return achados;
}

export function pdfParaTexto(caminho) {
    return execFileSync('pdftotext', ['-layout', caminho, '-'], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
}

if (import.meta.url === `file://${process.argv[1]}`) {
    const arquivos = process.argv.slice(2);
    if (!arquivos.length) { console.error('Uso: node scripts/doseMaximaPdf.mjs bula.pdf [...]'); process.exit(1); }
    for (const a of arquivos) {
        const texto = pdfParaTexto(a);
        const achados = extrairDoseMaxima(texto);
        console.log(`\n## ${basename(a)} — ${achados.length} candidato(s)${texto.trim().length < 500 ? ' (POUCO TEXTO: PDF escaneado?)' : ''}`);
        for (const x of achados) {
            console.log(`- [${x.secao || 'sem seção'}] público: ${x.publico}; via: ${x.via}; valores: ${x.valores.map(v => v.texto).join(' | ')}\n  "${x.trecho}"`);
        }
    }
}
