// Exames de imagem cujo nome junta alternativas ("Mão ou quirodáctilo", "Crânio ou sela túrcica ou órbitas")
// viram um item por alternativa, todos com o MESMO código TUSS/SUS. A busca também acha pelo nome completo e por sinônimos.
import { nomeCompletoExame } from './nomeExame.js';

const norm = (t) => String(t || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
const MODALIDADES_COM_PREFIXO = /^(RX|US|TC|RM)\s*-\s*/;
const NAO_DIVIDIR = /ou mais|ou igual|ou fra|com ou sem|ou inferior|ou superior|\be\/ou\b|puncao|punção|biópsia|biopsia|aspirativa|acrescentar|qualquer|não inclui|nao inclui/i;

// palavras que o médico usa para a mesma modalidade (entram só na busca)
const SINONIMOS = {
    RX: 'rx raio x raio-x raiox radiografia radiologia',
    USG: 'usg us ultrassom ultrassonografia ultra-sonografia ultra-som ultrasom ecografia eco',
    TC: 'tc tomografia computadorizada tomo',
    RNM: 'rnm rm rmn ressonancia ressonancia magnetica nuclear magnetica',
    MMG: 'mamografia mmg',
    ECG: 'ecg eletrocardiograma',
    MN: 'medicina nuclear cintilografia',
};

/** Parte de "A ou B ou C" fora de parênteses; vírgulas também separam quando há "ou" (ex.: "Orelha, mastóides ou rochedos"). */
function dividirTopo(texto) {
    let prof = 0, atual = '';
    const partes = [];
    const t = ` ${texto} `;
    for (let i = 0; i < t.length; i++) {
        const c = t[i];
        if (c === '(') prof++;
        if (c === ')') prof = Math.max(0, prof - 1);
        if (prof === 0) {
            if (t.startsWith(' ou ', i)) { partes.push(atual); atual = ''; i += 3; continue; }
            if (t.startsWith(' / ', i)) { partes.push(atual); atual = ''; i += 2; continue; }
        }
        atual += c;
    }
    partes.push(atual);
    return partes.map((p) => p.trim()).filter(Boolean);
}

/** "Planigrafia linear de crânio ou face" → prefixo comum "Planigrafia linear de". */
function prefixoComum(primeira) {
    const i = primeira.toLowerCase().lastIndexOf(' de ');
    return i > 0 ? primeira.slice(0, i + 4) : '';
}

/** Alternativas de um nome já sem o "TC - ": lista de nomes, ou [] se não é para dividir. */
export function alternativas(nome) {
    const original = String(nome || '').trim();
    if (!original || NAO_DIVIDIR.test(original)) return [];
    // sufixo comum depois do último " - " (ex.: "- bilateral"), só se a parte inicial tiver alternativas
    let corpo = original, sufixo = '';
    const k = original.lastIndexOf(' - ');
    if (k > 0 && /^[a-zà-ÿ0-9 ]+$/i.test(original.slice(k + 3)) && dividirTopo(original.slice(0, k)).length > 1) { corpo = original.slice(0, k); sufixo = original.slice(k); }
    // "Base (a ou b ou c)": a única alternativa está dentro do parêntese final
    const par = corpo.match(/^(.*?)\s*\(([^()]*)\)\s*$/);
    let partes = dividirTopo(corpo);
    if (partes.length < 2 && par) {
        const dentro = dividirTopo(par[2]);
        if (dentro.length > 1 && !/\bde\b|\bpor\b|\binclui/i.test(par[2].replace(/ou/g, ''))) return dentro.map((d) => `${par[1]} (${d})${sufixo}`);
        return [];
    }
    if (partes.length < 2) return [];
    // vírgulas viram alternativas quando há "ou": "Orelha, mastóides ou rochedos"
    partes = partes.flatMap((p) => (p.includes(',') && !/\(/.test(p) ? p.split(/,\s*/) : [p])).map((p) => p.trim()).filter(Boolean);
    if (partes.length < 2 || partes.some((p) => p.length < 3 || /^\d/.test(p))) return [];
    const palavras = (x) => x.replace(/\([^)]*\)/g, '').trim().split(/\s+/).filter(Boolean);
    if (!/\bde\b/i.test(partes[0]) && partes.slice(1).some((p) => /\bde\b/i.test(p))) return [];   // "Ampliação ou magnificação de lesão mamária": o resto da frase é de todos
    if (palavras(partes[0]).length >= 2 && partes.slice(1).every((p) => palavras(p).length === 1)) {   // "Coluna cervical ou dorsal ou lombar": o substantivo é de todos
        const base = palavras(partes[0]).slice(0, -1).join(' ');
        return partes.map((p, i) => (i === 0 ? p : `${base} ${p}`) + sufixo).map((p) => p.charAt(0).toUpperCase() + p.slice(1));
    }
    const pre = prefixoComum(partes[0]);
    return partes.map((p, i) => (i === 0 || !pre || /\bde\b/i.test(p) ? p : pre + p) + sufixo)
        .map((p) => p.charAt(0).toUpperCase() + p.slice(1));
}

/**
 * Tuplas do catálogo [tuss, nome, sus, susNome, modalidade, apelidos?] → mesmas tuplas, uma por alternativa.
 * Só divide nomes com prefixo de modalidade ("RX - ", "US - ", "TC - ", "RM - "); o resto fica como está.
 */
export function expandirImagem(tuplas = []) {
    const out = [];
    for (const t of tuplas) {
        const [tuss, nome, sus, susNome, mod, apelidos = ''] = t;
        const m = String(nome || '').match(MODALIDADES_COM_PREFIXO);
        const alts = m ? alternativas(String(nome).slice(m[0].length)) : [];
        if (!alts.length) { out.push(t); continue; }
        for (const a of alts) out.push([tuss, `${m[0]}${a}`, sus, susNome, mod, apelidos, nome]);   // 7º: nome original (só para a busca)
    }
    return out;
}

/** Texto da busca de um item: nome, nome completo, nome original, apelidos, sinônimos da modalidade, nome SUS e códigos. */
export function chaveBusca(t) {
    const [tuss, nome, sus, susNome, mod, apelidos = '', original = ''] = t;
    const bodyPart = String(nome || '').replace(MODALIDADES_COM_PREFIXO, '');
    return [norm(nome), norm(nomeCompletoExame({ modality: mod, bodyPart })), norm(original), norm(apelidos), SINONIMOS[mod] || '', norm(susNome), tuss, sus].join(' ');
}
