// Baixa PCDTs do Ministério da Saúde (gov.br/saude/pt-br/assuntos/pcdt) para uma pasta, com limite e pausa entre pedidos.
// Uso: node scripts/baixarPcdts.mjs <pasta> [letras=a,b,c] [limite=20] [nome=filtro]
// Só fonte aberta (robots.txt do gov.br permite). Se o site bloquear (403/429/captcha), PARA e avisa: nunca contornar.
import { mkdirSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const [pasta = 'pcdts', letrasArg = 'a', limiteArg = '20', filtro = ''] = process.argv.slice(2);
const BASE = 'https://www.gov.br/saude/pt-br/assuntos/pcdt';
const UA = 'Mozilla/5.0 (compatible; projeto-fila-leitor-de-protocolos; uso manual e lento)';
const limite = Math.max(1, Number(limiteArg) || 20);
const pausa = (ms) => new Promise((r) => setTimeout(r, ms));
const SEM = (t) => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
let bloqueado = false;

async function pegar(url, binario = false) {
    const r = await fetch(url, { headers: { 'User-Agent': UA }, redirect: 'follow' });
    if ([401, 403, 407, 429].includes(r.status)) { bloqueado = true; throw new Error(`bloqueado (${r.status}) em ${url}`); }
    if (!r.ok) throw new Error(`HTTP ${r.status} em ${url}`);
    return binario ? Buffer.from(await r.arrayBuffer()) : r.text();
}
const links = (html, prefixo) => [...new Set([...html.matchAll(/href="([^"#]+)"/g)].map((m) => m[1]).filter((h) => h.startsWith(prefixo)))];

mkdirSync(pasta, { recursive: true });
const indice = [];
let baixados = 0;
for (const letra of letrasArg.split(',').map((l) => l.trim()).filter(Boolean)) {
    if (bloqueado || baixados >= limite) break;
    const pag = `${BASE}/${letra}`;
    let html; try { html = await pegar(pag); } catch (e) { console.log('ERRO', e.message); continue; }
    const itens = links(html, `${pag}/`).filter((h) => !/\/(a|RSS|atom\.xml|rss\.xml)$/.test(h.replace(`${pag}/`, '/') ) && !/RSS|atom|rss\.xml/.test(h));
    const pdfs = new Set();
    for (const h of itens) {
        if (/\.pdf(\/view)?$/i.test(h)) { pdfs.add(h.replace(/\/view$/, '')); continue; }
        await pausa(1500);
        try { const sub = await pegar(h.replace(/\/view$/, '')); for (const x of links(sub, `${pag}/`)) if (/\.pdf(\/view)?$/i.test(x)) pdfs.add(x.replace(/\/view$/, '')); }
        catch (e) { console.log('ERRO', e.message); if (bloqueado) break; }
    }
    for (const url of pdfs) {
        if (bloqueado || baixados >= limite) break;
        const nome = decodeURIComponent(url.split('/').pop());
        if (filtro && !SEM(nome).includes(SEM(filtro))) continue;
        const destino = join(pasta, nome);
        if (existsSync(destino)) { console.log('já existe', nome); continue; }
        await pausa(2000);
        try {
            const buf = await pegar(`${url}/@@display-file/file`, true);
            if (buf.subarray(0, 5).toString() !== '%PDF-') { console.log('não é PDF:', url); continue; }
            writeFileSync(destino, buf); baixados++;
            indice.push({ arquivo: nome, link: url, bytes: buf.length });
            console.log('baixado', nome, buf.length);
        } catch (e) { console.log('ERRO', e.message); }
    }
}
writeFileSync(join(pasta, '_indice.json'), JSON.stringify(indice, null, 2));
console.log(`${baixados} PDF(s) baixado(s).${bloqueado ? ' PAROU: o site bloqueou; não insisto.' : ''}`);
