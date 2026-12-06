// functions/protocolosGov.js
// Lista e baixa PCDTs do Ministério da Saúde (gov.br) para o leitor de protocolos. Só Super Admin, só hosts e caminhos
// permitidos (o robots.txt do gov.br permite), ritmo lento, e PARA se o site bloquear: nunca contorna. Ver docs/bulasmed-bulas.md.
const BASE = 'https://www.gov.br/saude/pt-br/assuntos/pcdt';
const PERMITIDOS = [/^https:\/\/www\.gov\.br\/saude\/pt-br\/assuntos\/pcdt\/[^?#]+\.pdf$/i, /^https:\/\/www\.gov\.br\/conitec\/pt-br\/midias\/[^?#]+\.pdf$/i];
const MAX_BYTES = 7 * 1024 * 1024;
const UA = 'Mozilla/5.0 (compatible; projeto-fila-leitor-de-protocolos; uso manual e lento)';
const LETRAS = 'abcdefghijlmnopqrstuvxz'.split('');

const urlPermitida = (u) => PERMITIDOS.some((re) => re.test(String(u || '')));
const pausa = (ms) => new Promise((r) => setTimeout(r, ms));

class Bloqueio extends Error {}
async function pegar(url, binario, fetchFn) {
    const r = await fetchFn(url, { headers: { 'User-Agent': UA }, redirect: 'follow' });
    if ([401, 403, 407, 429].includes(r.status)) throw new Bloqueio(`O site recusou o pedido (${r.status}). Baixe o PDF à mão.`);
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return binario ? Buffer.from(await r.arrayBuffer()) : r.text();
}
const links = (html, prefixo) => [...new Set([...String(html).matchAll(/href="([^"#?]+)"/g)].map((m) => m[1]).filter((h) => h.startsWith(prefixo)))];
const nomeDe = (url) => decodeURIComponent(url.split('/').pop()).replace(/\.pdf$/i, '').replace(/[_-]+/g, ' ');

/** Lista os PDFs de uma letra do índice de PCDTs (inclui os dentro de pastas, até 25 pastas). */
async function listar({ letra }, { fetchFn = fetch, espera = 400 } = {}) {
    const l = String(letra || '').toLowerCase();
    if (!LETRAS.includes(l)) throw new Error('Letra inválida.');
    const pag = `${BASE}/${l}`;
    const html = await pegar(pag, false, fetchFn);
    const itens = links(html, `${pag}/`).filter((h) => !/\/(RSS|atom\.xml|rss\.xml)$/i.test(h) && h !== `${pag}/${l}` && !/\/${l}\/(RSS|atom|rss)/i.test(h));
    const pdfs = new Map();
    let pastas = 0, avisos = 0;
    for (const h of itens) {
        const limpo = h.replace(/\/view$/, '');
        if (/\.pdf$/i.test(limpo)) { pdfs.set(limpo, { nome: nomeDe(limpo), url: limpo }); continue; }
        if (pastas >= 25) { avisos++; continue; }
        pastas++; await pausa(espera);
        try { for (const x of links(await pegar(limpo, false, fetchFn), `${pag}/`)) { const y = x.replace(/\/view$/, ''); if (/\.pdf$/i.test(y)) pdfs.set(y, { nome: nomeDe(y), url: y }); } }
        catch (e) { if (e instanceof Bloqueio) throw e; avisos++; }
    }
    return { itens: [...pdfs.values()].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')), avisos };
}

/** Baixa um PDF permitido; devolve base64. */
async function baixar({ url }, { fetchFn = fetch } = {}) {
    if (!urlPermitida(url)) throw new Error('Endereço não permitido: só PDFs do gov.br (Ministério da Saúde / Conitec).');
    const buf = await pegar(`${url}/@@display-file/file`, true, fetchFn);
    if (buf.subarray(0, 5).toString() !== '%PDF-') throw new Error('O endereço não devolveu um PDF.');
    if (buf.length > MAX_BYTES) throw new Error(`PDF grande demais (${Math.round(buf.length / 1048576)} MB; limite 7 MB). Baixe à mão.`);
    return { nome: nomeDe(url), bytes: buf.length, base64: buf.toString('base64') };
}

module.exports = { listar, baixar, urlPermitida, Bloqueio, LETRAS, BASE };
