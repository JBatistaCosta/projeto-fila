// Baixa de novo as bulas profissionais (PDF) listadas em docs/bulas-profissionais-links.json.
// Uso: node scripts/baixarBulasProfissionais.mjs <pasta-destino> [Pfizer|"ABL Brasil"|Hypofarma]
// Só sites que permitem (robots.txt livre; ver docs/dose-maxima-hospitalar.md). Pausa entre pedidos; nunca contorna bloqueio.
// Depois: node scripts/doseMaximaPdf.mjs <pasta>/*.pdf   e   node scripts/farmacologiaPdf.mjs <pasta>/*.pdf
import { readFileSync, mkdirSync, writeFileSync, existsSync } from 'node:fs';
import { join, basename } from 'node:path';

const LINKS = new URL('../docs/bulas-profissionais-links.json', import.meta.url);

export function listaDeLinks(filtroFonte) {
    const todos = JSON.parse(readFileSync(LINKS, 'utf8'));
    return filtroFonte ? todos.filter((x) => x.fonte.toLowerCase() === filtroFonte.toLowerCase()) : todos;
}

/** Nome de arquivo único: fonte + caminho final da URL. */
export function nomeDoArquivo(item) {
    const fim = decodeURIComponent(new URL(item.url).pathname.split('/uploads/').pop().split('/files/').pop()).replace(/[\/\\]+/g, '_');
    return `${item.fonte.replace(/\W+/g, '')}_${basename(fim)}`;
}

if (import.meta.url === `file://${process.argv[1]}`) {
    const [destino, filtro] = process.argv.slice(2);
    if (!destino) { console.error('Uso: node scripts/baixarBulasProfissionais.mjs <pasta-destino> [fonte]'); process.exit(1); }
    mkdirSync(destino, { recursive: true });
    let ok = 0, falhas = 0;
    for (const item of listaDeLinks(filtro)) {
        const arq = join(destino, nomeDoArquivo(item));
        if (existsSync(arq)) { ok++; continue; }
        try {
            const r = await fetch(item.url);
            if (!r.ok) throw new Error(`HTTP ${r.status}`);
            const buf = Buffer.from(await r.arrayBuffer());
            if (buf.subarray(0, 4).toString() !== '%PDF') throw new Error('não é PDF (o site mostrou uma página de verificação)');
            writeFileSync(arq, buf);
            ok++;
        } catch (e) {
            falhas++;
            console.error(`FALHOU ${item.url}: ${e.message}`);
            // Site bloqueou o programa: parar. Não trocar identidade nem resolver captcha; baixar à mão pelo navegador.
            console.error(`O site de "${item.fonte}" não aceitou o download automático. Pare aqui e baixe os PDFs pelo navegador (links no JSON).`);
            break;
        }
        await new Promise((res) => setTimeout(res, 500));
    }
    console.log(`${ok} arquivo(s) na pasta, ${falhas} falha(s).`);
}
