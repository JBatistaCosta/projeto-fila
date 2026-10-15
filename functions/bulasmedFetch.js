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
    // A página do paciente traz uma aba "Bula do profissional" com outro endereço (outro número)
    const aba = html.match(/<a\s[^>]*href="([^"]+)"[^>]*class="tab tabProf"|<a\s[^>]*class="tab tabProf"[^>]*href="([^"]+)"/i);
    const proUrl = aba ? (aba[1] || aba[2]) : null;
    const titulo = html.match(/<h1[^>]*class="pHeader"[^>]*>([\s\S]*?)<div/i);
    const fab = html.match(/<h3[^>]*itemprop="manufacturer"[^>]*>([\s\S]*?)<\/h3>/i);
    return {
        text,
        bulaDate,
        name: titulo ? htmlToText(titulo[1]) : null,
        manufacturer: fab ? htmlToText(fab[1]) : null,
        professionalUrl: isBulasmedUrl(proUrl) ? proUrl : null,
        audience: /Bula do profissional/i.test(html.slice(0, html.indexOf('<article'))) &&
            /<span class="tab active tabProf">/i.test(html) ? 'profissional' : 'paciente',
    };
}


// ── Triagem: só as seções clínicas sensíveis vão para a IA ───────────────────────────────────
// A bula profissional segue o modelo da Anvisa, com títulos fixos em maiúsculas. O código recorta
// essas seções (barato e previsível); o que é conteúdo clínico crítico (doses, interações,
// contraindicações...) é lido e estruturado pela IA, depois revisado por uma pessoa.
const norm = (t) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/\s+/g, ' ').trim();

const SECOES_SENSIVEIS = [
    'IDENTIFICACAO DO MEDICAMENTO', 'INDICACOES', 'CARACTERISTICAS FARMACOLOGICAS', 'CONTRAINDICACOES',
    'ADVERTENCIAS E PRECAUCOES', 'INTERACOES MEDICAMENTOSAS', 'POSOLOGIA E MODO DE USAR',
    'REACOES ADVERSAS', 'SUPERDOSE',
    'CUIDADOS DE ARMAZENAMENTO DO MEDICAMENTO',   // alimenta product_specific.storage
];
// Títulos de nível 1 conhecidos, para saber onde cada seção termina.
const FIM_DE_SECAO = [
    ...SECOES_SENSIVEIS, 'INFORMACOES TECNICAS AOS PROFISSIONAIS DE SAUDE', 'RESULTADOS DE EFICACIA',
    'DIZERES LEGAIS',
];

/**
 * Devolve { text, sections, fullChars, keptChars }. Se menos de 3 seções forem reconhecidas
 * (ex.: bula do paciente, que tem outros títulos), devolve o texto inteiro: nada se perde.
 */
function selectSensitiveSections(fullText) {
    const lines = fullText.split('\n');
    const marcas = [];                      // { i, titulo }
    lines.forEach((l, i) => {
        const t = norm(l);
        if (FIM_DE_SECAO.includes(t)) marcas.push({ i, titulo: t });
    });
    const achadas = marcas.filter(m => SECOES_SENSIVEIS.includes(m.titulo));
    if (achadas.length < 3) {
        return { text: fullText, sections: [], fullChars: fullText.length, keptChars: fullText.length, filtered: false };
    }
    const partes = [];
    const nomes = [];
    marcas.forEach((m, k) => {
        if (!SECOES_SENSIVEIS.includes(m.titulo) || nomes.includes(m.titulo)) return;
        const fim = k + 1 < marcas.length ? marcas[k + 1].i : lines.length;
        partes.push(lines.slice(m.i, fim).join('\n').trim());
        nomes.push(m.titulo);
    });
    const text = partes.join('\n\n');
    return { text, sections: nomes, fullChars: fullText.length, keptChars: text.length, filtered: true };
}

/** Baixa e interpreta UMA página (ISO-8859-1). Lança erro com mensagem clara em português. */
async function fetchPage(url, fetchImpl) {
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

/**
 * Baixa a bula. Se o endereço for o da bula do PACIENTE e existir a do PROFISSIONAL (mais completa:
 * farmacocinética, superdose, interações), segue para ela com mais UM pedido. `url` no resultado é
 * o endereço realmente usado; se a do profissional falhar, fica com a do paciente.
 */
async function fetchBulasmed(url, fetchImpl = fetch, { preferProfessional = true } = {}) {
    if (!isBulasmedUrl(url)) throw new Error('Endereço não é de uma bula do BulasMed.');
    const page = await fetchPage(url, fetchImpl);
    if (preferProfessional && page.audience !== 'profissional' && page.professionalUrl && page.professionalUrl !== url) {
        try {
            const pro = await fetchPage(page.professionalUrl, fetchImpl);
            if (pro.audience === 'profissional') return { ...pro, requestedUrl: url };
        } catch { /* sem a do profissional: usa a do paciente */ }
    }
    return page;
}

module.exports = { PREFIXO, isBulasmedUrl, htmlToText, parseBulasmedHtml, selectSensitiveSections, fetchBulasmed };
