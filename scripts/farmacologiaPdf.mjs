// Extrai dados farmacológicos (seção 3 da bula profissional) em PDF, sem IA (regras de texto).
// Uso: node scripts/farmacologiaPdf.mjs bula1.pdf [bula2.pdf ...]   (precisa do pdftotext)
// Só LISTA candidatos com o trecho exato; quem decide o valor é a revisão humana (status 'a_conferir').
import { basename } from 'node:path';
import { normalizar, pdfParaTexto } from './doseMaximaPdf.mjs';

// Parâmetros farmacocinéticos: nome → gatilho na frase.
export const PARAMETROS = {
    meia_vida: /meia[- ]vida/i,
    biodisponibilidade: /biodisponibilidade/i,
    ligacao_proteica: /liga[cç][aã]o (?:[àa]s? )?(?:prote[ií]nas?|albumina)|ligado[as]? [àa]s? prote[ií]nas?/i,
    volume_distribuicao: /volume (?:m[eé]dio )?de distribui[cç][aã]o|\bVd?ss?\b/i,
    clearance: /clearance|depura[cç][aã]o/i,
    pico: /\bCmax\b|concentra[cç][aã]o (?:plasm[aá]tica )?m[aá]xima|pico (?:de )?(?:concentra|plasm)/i,
    tempo_pico: /\bTmax\b|tempo (?:para|at[eé]) (?:atingir )?(?:o )?pico|tempo para (?:a )?concentra[cç][aã]o m[aá]xima/i,
    excrecao: /excre[cç][aã]o|eliminad[oa]s? (?:pela|na|por)|recupera[cç][aã]o urin[aá]ria|inalterad[oa]/i,
    metabolismo: /metaboliz|metabolismo|metab[oó]lit/i,
};

const POPULACAO = /(idosos?|crian[cç]as?|pedi[aá]tric\w*|neonat\w*|recém-nascid\w*|lactentes?|insufici[eê]ncia (?:renal|hep[aá]tica)|disfun[cç][aã]o (?:renal|hep[aá]tica)|hemodi[aá]lise|di[aá]lise|gestantes?)/i;

/** Texto da seção "3. CARACTERÍSTICAS FARMACOLÓGICAS" (até o título numerado seguinte). */
export function secaoFarmacologica(texto) {
    const linhas = normalizar(texto).split('\n');
    const out = [];
    let dentro = false;
    for (const l of linhas) {
        const t = l.match(/^\s*(\d{1,2})\.\s+([A-ZÀ-Ú][A-ZÀ-Ú ,\/-]{6,})\s*$/);
        if (t) {
            if (dentro) break;
            if (/CARACTER[IÍ]STICAS FARMACOL[OÓ]GICAS/.test(t[2])) { dentro = true; continue; }
        }
        if (dentro) out.push(l);
    }
    if (out.length) return out.join('\n');
    // Bulas sem o título numerado "3.": começa no primeiro subtítulo de farmacologia e vai até a seção 4.
    let achou = false;
    for (const l of linhas) {
        if (/^\s*4\.\s+[A-ZÀ-Ú]{5,}/.test(l)) { if (achou) break; continue; }
        if (!achou && /^\s*(?:propriedades\s+)?farmaco(?:cin[eé]tic|din[aâ]mic)[a-zéâ ]*:?\s*$/i.test(l.trim() ? l : '')) achou = true;
        if (achou) out.push(l);
    }
    return out.join('\n');
}

/** Valores de farmacocinética (tempo, depuração, volume, %, concentração). */
const VALOR_PK = /\d+(?:[.,]\d+)?(?:\s*(?:a|-|–)\s*\d+(?:[.,]\d+)?)?\s*(?:horas?|\bh\b|min(?:utos?)?\b|mL\/min(?:\/kg|\/1,73 ?m[2²])?|L\/(?:kg|h)|mcg\/m?L|µg\/m?L|mg\/L|%|mg|\bg\b)/gi;

/** Separa a seção em mecanismo/farmacodinâmica e farmacocinética pelos subtítulos; guarda a população do último subtítulo. */
export function dividirSecao(secao) {
    const linhas = secao.split('\n');
    let atual = 'farmacodinamica';
    let pop = 'geral';
    const blocos = { farmacodinamica: [], farmacocinetica: [] };
    for (const l of linhas) {
        const s = l.trim();
        if (/^(?:Propriedades )?Farmacocin[eé]ticas?:?$/i.test(s)) { atual = 'farmacocinetica'; pop = 'geral'; continue; }
        if (/^(?:Propriedades )?Farmacodin[aâ]micas?:?$|^Mecanismo de a[cç][aã]o:?$/i.test(s)) { atual = 'farmacodinamica'; continue; }
        if (atual === 'farmacocinetica' && s.length < 45 && /^[A-ZÀ-Ú]/.test(s) && !/[.;:]$/.test(s)) {
            const m = s.match(POPULACAO);
            if (m) pop = m[1].toLowerCase();
            else if (/^(Absor[cç][aã]o|Distribui[cç][aã]o|Metabolismo|Elimina[cç][aã]o|Excre[cç][aã]o|Popula[cç][oõ]es especiais)/i.test(s)) pop = 'geral';
        }
        blocos[atual].push(atual === 'farmacocinetica' ? `\u0001${pop}\u0001${l}` : l);
    }
    return {
        farmacodinamica: blocos.farmacodinamica.join(' ').replace(/\s+/g, ' ').trim(),
        farmacocinetica: blocos.farmacocinetica.join(' ').replace(/\s+/g, ' ').trim(),
    };
}

/** [{parametro, trecho, populacao, valores}] das frases da farmacocinética que citam um parâmetro. */
export function extrairFarmacocinetica(texto) {
    const { farmacocinetica } = dividirSecao(secaoFarmacologica(texto));
    const achados = [];
    const frases = farmacocinetica.split(/(?<=[.;])\s+(?=[\u0001A-ZÀ-Ú0-9•-])/);
    let corrente = 'geral';
    for (const bruta of frases) {
        const marcas = [...bruta.matchAll(/\u0001([^\u0001]*)\u0001/g)];
        const popTitulo = bruta.startsWith('\u0001') && marcas.length ? marcas[0][1] : corrente;
        if (marcas.length) corrente = marcas[marcas.length - 1][1];
        const f = bruta.replace(/\u0001[^\u0001]*\u0001/g, '').trim();
        if (/^Tabela \d/i.test(f)) continue;
        const valores = [...f.matchAll(VALOR_PK)].map((m) => m[0].trim());
        if (!valores.length) continue;
        const pop = f.match(POPULACAO);
        const populacao = pop ? pop[1].toLowerCase() : popTitulo;
        for (const [parametro, re] of Object.entries(PARAMETROS)) {
            if (re.test(f)) achados.push({ parametro, trecho: f.slice(0, 500), populacao, valores });
        }
    }
    return achados;
}

if (import.meta.url === `file://${process.argv[1]}`) {
    const arquivos = process.argv.slice(2);
    if (!arquivos.length) { console.error('Uso: node scripts/farmacologiaPdf.mjs bula.pdf [...]'); process.exit(1); }
    for (const a of arquivos) {
        const texto = pdfParaTexto(a);
        const farmacodinamica = dividirSecao(secaoFarmacologica(texto)).farmacodinamica;
        const pk = extrairFarmacocinetica(texto);
        console.log(`\n## ${basename(a)} — ${pk.length} candidato(s) de farmacocinética${texto.trim().length < 500 ? ' (POUCO TEXTO: PDF escaneado?)' : ''}`);
        console.log(`Mecanismo/farmacodinâmica: ${farmacodinamica ? '"' + farmacodinamica.slice(0, 300) + (farmacodinamica.length > 300 ? '…"' : '"') : '(não encontrado)'}`);
        for (const x of pk) console.log(`- [${x.parametro}] população: ${x.populacao}; valores: ${x.valores.join(' | ')}\n  "${x.trecho}"`);
    }
}
