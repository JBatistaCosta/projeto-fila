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
    const secoes = dividirProtocolo(texto).map((s) => ({ ...s, contexto: s.title === 'Início' ? '' : tituloCurto(s.title) }));
    return lerSecoes(secoes, { nome: '', via: '' });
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
