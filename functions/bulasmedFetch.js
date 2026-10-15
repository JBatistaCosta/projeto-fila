// functions/bulasmedFetch.js
// Busca UMA bula no BulasMed, sob demanda (um clique de um SuperAdmin), e devolve o texto limpo
// só para a IA ler. O texto não é guardado: grava-se apenas o que a IA extrair, o link e a data.
// Sem varredura em massa: um pedido por clique, identificando o projeto no User-Agent.

const PREFIXO = 'https://www.bulas.med.br/p/bulas-de-medicamentos/bula/';
const USER_AGENT = 'projeto-fila (revisao clinica interna; contato: headneurotico@gmail.com)';

/** Só aceita endereços da própria bula do BulasMed (evita usar a função para abrir outros sites). */
function isBulasmedUrl(url) {
    return typeof url === 'string'
        && url.startsWith(PREFIXO)
        && /^[0-9]+\/[a-z0-9-]+\.htm$/i.test(url.slice(PREFIXO.length));
}

const ENTIDADES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };

function decodeEntities(s) {
    return s
        .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
        .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
        .replace(/&([a-z]+);/gi, (m, nome) => {
            const k = nome.toLowerCase();
            if (ENTIDADES[k] !== undefined) return ENTIDADES[k];
            // entidades acentuadas (&ccedil;, &atilde;...) via tabela mínima
            const base = { ccedil: 'ç', Ccedil: 'Ç', atilde: 'ã', Atilde: 'Ã', otilde: 'õ', Otilde: 'Õ', aacute: 'á', Aacute: 'Á', eacute: 'é', Eacute: 'É', iacute: 'í', Iacute: 'Í', oacute: 'ó', Oacute: 'Ó', uacute: 'ú', Uacute: 'Ú', acirc: 'â', Acirc: 'Â', ecirc: 'ê', Ecirc: 'Ê', ocirc: 'ô', Ocirc: 'Ô', agrave: 'à', Agrave: 'À', uuml: 'ü', ordm: 'º', ordf: 'ª', deg: '°', micro: 'µ', plusmn: '±', times: '×', ndash: '–', mdash: '—', bull: '•', rsquo: '’', lsquo: '‘', ldquo: '“', rdquo: '”', hellip: '…', ge: '≥', le: '≤' };
            return base[nome] ?? m;
        });
}

function htmlToText(html) {
    return decodeEntities(
        html
            .replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ')
            .replace(/<\/(p|div|h[1-6]|li|tr|table|ul|ol)>|<br\s*\/?>/gi, '\n')
            .replace(/<[^>]+>/g, ' ')
    )
        .replace(/[ \t\f\v]+/g, ' ')
        .replace(/ ?\n ?/g, '\n')
        .replace(/\n{3,}/g, '\n\n')
        .trim();
}

/**
 * Do HTML da página tira: nome, fabricante, "Atualizado em", tipo (paciente/profissional) e o texto.
 * Devolve null se a estrutura da página não for a esperada.
 */
function parseBulasmedHtml(html) {
    const art = html.match(/<article[^>]*itemprop="articleBody"[^>]*>([\s\S]*?)<\/article>/i);
    if (!art) return null;
    const text = htmlToText(art[1]);
    if (!text) return null;

    const dataBr = (html.match(/<div class="date">\s*Atualizado em\s*(\d{2})\/(\d{2})\/(\d{4})/i) || []);
    const bulaDate = dataBr[3] ? `${dataBr[3]}-${dataBr[2]}-${dataBr[1]}` : null;
    const titulo = html.match(/<h1[^>]*class="pHeader"[^>]*>([\s\S]*?)<div/i);
    const fab = html.match(/<h3[^>]*itemprop="manufacturer"[^>]*>([\s\S]*?)<\/h3>/i);
    return {
        text,
        bulaDate,
        name: titulo ? htmlToText(titulo[1]) : null,
        manufacturer: fab ? htmlToText(fab[1]) : null,
        audience: /Bula do profissional/i.test(html.slice(0, html.indexOf('<article'))) &&
            /<span class="tab active tabProf">/i.test(html) ? 'profissional' : 'paciente',
    };
}

/** Baixa e interpreta a página (ISO-8859-1). Lança erro com mensagem clara em português. */
async function fetchBulasmed(url, fetchImpl = fetch) {
    if (!isBulasmedUrl(url)) throw new Error('Endereço não é de uma bula do BulasMed.');
    const res = await fetchImpl(url, {
        headers: { 'User-Agent': USER_AGENT, 'Accept-Language': 'pt-BR' },
        redirect: 'error',
    });
    if (!res.ok) throw new Error(`BulasMed respondeu HTTP ${res.status}.`);
    const buf = Buffer.from(await res.arrayBuffer());
    const charset = /charset=([^;]+)/i.exec(res.headers.get('content-type') || '')?.[1]?.trim().toLowerCase();
    const html = new TextDecoder(charset && charset.includes('utf') ? 'utf-8' : 'windows-1252').decode(buf);
    const parsed = parseBulasmedHtml(html);
    if (!parsed) throw new Error('Não consegui ler o texto da bula (a página mudou de formato?).');
    return { ...parsed, url };
}

module.exports = { PREFIXO, isBulasmedUrl, htmlToText, parseBulasmedHtml, fetchBulasmed };
