// functions/bulasmedFetch.js
// Busca UMA bula no BulasMed, sob demanda (um clique de um SuperAdmin), e devolve o texto limpo
// só para a IA ler. O texto não é guardado: grava-se apenas o que a IA extrair, o link e a data.
// Sem varredura em massa: um pedido por clique, identificando o projeto no User-Agent.

const PREFIXO = 'https://www.bulas.med.br/p/bulas-de-medicamentos/bula/';   // endereço ANTIGO (o índice ainda usa); hoje redireciona
const PREFIXO_NOVO = 'https://www.bulas.med.br/bula/';                      // site novo (dez/2026): /bula/<nome> e /bula/<nome>-profissional
// Identifica o projeto SEM e-mail (privacidade). Se o site pedir contato, o João define BULASMED_CONTATO no ambiente.
const USER_AGENT = 'projeto-fila (revisao clinica interna)' + (process.env.BULASMED_CONTATO ? `; contato: ${process.env.BULASMED_CONTATO}` : '');

/** Só aceita endereços da própria bula do BulasMed (evita usar a função para abrir outros sites). */
function isBulasmedUrl(url) {
    return typeof url === 'string' && (
        (url.startsWith(PREFIXO) && /^[0-9]+\/[a-z0-9-]+\.htm$/i.test(url.slice(PREFIXO.length)))
        || (url.startsWith(PREFIXO_NOVO) && /^[a-z0-9-]+$/i.test(url.slice(PREFIXO_NOVO.length))));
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
            // número do glossário do BulasMed (<sup class="tip">2</sup> depois da palavra explicada): sem o balão
            // ele não tem sentido e virava "célula 2"; outros sobrescritos (m², 10⁹) ficam
            .replace(/<sup\b[^>]*\bclass="[^"]*\btip\b[^"]*"[^>]*>[\s\S]*?<\/sup>/gi, '')
            // tabela: células da mesma linha separadas por " | " (sem isso "Dose 400 mg 20 mg" perde as colunas)
            .replace(/<\/t[dh]>\s*(?=<t[dh]\b)/gi, ' | ')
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
function parseBulasmedHtmlNovo(html, url = '') {
    const corpo = html.match(/<div class="bula-body[^"]*">([\s\S]*?)<\/div><\/article>/i);
    if (!corpo) return null;
    const text = htmlToText(corpo[1]);
    if (!text) return null;
    const dt = html.match(/<time dateTime="(\d{4}-\d{2}-\d{2})"/i);
    const titulo = html.match(/<h1 id="bula-titulo">([\s\S]*?)<\/h1>/i);
    const fab = html.match(/<p class="lab">([\s\S]*?)<\/p>/i);
    const cod = html.match(/<div class="code">[\s\S]*?<span>L(\d+)<\/span>/i);
    const prof = /<div class="band pro">/i.test(html);
    // a bula do profissional é o mesmo endereço + "-profissional" (consta no sitemap do site; nem toda página do paciente traz o link).
    // Se não existir, o pedido dá 404 e fica a do paciente. Links de outras apresentações parecidas (cápsula, gotas…) nunca servem.
    const slug = String(url).startsWith(PREFIXO_NOVO) ? String(url).slice(PREFIXO_NOVO.length) : '';
    const proUrl = slug && !slug.endsWith('-profissional') ? `${PREFIXO_NOVO}${slug}-profissional` : null;
    return {
        text, bulaDate: dt ? dt[1] : null,
        name: titulo ? htmlToText(titulo[1]) : null,
        manufacturer: fab ? htmlToText(fab[1]) : null,
        code: cod ? cod[1] : null,
        professionalUrl: !prof && isBulasmedUrl(proUrl) ? proUrl : null,
        audience: prof ? 'profissional' : 'paciente',
    };
}

function parseBulasmedHtml(html, url = '') {
    if (/<div class="bula-body/i.test(html)) return parseBulasmedHtmlNovo(html, url);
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


// ── Banco de bulas: o texto inteiro, dividido por seções, para exibir na receita ───────────────
/** Número da bula no endereço ("…/bula/1496990/toragesic-sublingual.htm" → "1496990"); null se não for de bula. */
function bulaIdFromUrl(url) {
    return typeof url === 'string' && url.startsWith(PREFIXO) && isBulasmedUrl(url) ? url.slice(PREFIXO.length).split('/')[0] : null;
}

/**
 * Divide o texto inteiro nas seções de título conhecido (modelo da Anvisa). Texto antes da primeira seção
 * fica em "Início"; se menos de 3 títulos forem reconhecidos (bula do paciente, outro modelo), devolve
 * uma seção só ("Bula") com o texto todo. Nada do texto se perde.
 */
function splitSections(fullText) {
    const lines = fullText.split('\n');
    const marcas = [];
    lines.forEach((l, i) => { const t = norm(l); if (FIM_DE_SECAO.includes(t)) marcas.push({ i, titulo: l.trim() }); });
    if (marcas.length < 3) return [{ title: 'Bula', text: fullText.trim() }];
    const out = [];
    const inicio = lines.slice(0, marcas[0].i).join('\n').trim();
    if (inicio) out.push({ title: 'Início', text: inicio });
    marcas.forEach((m, k) => {
        const fim = k + 1 < marcas.length ? marcas[k + 1].i : lines.length;
        const corpo = lines.slice(m.i + 1, fim).join('\n').trim();
        out.push({ title: m.titulo, text: corpo });
    });
    return out;
}

/** Documento do banco de bulas (coleção bula_texts), a partir do resultado de fetchBulasmed. */
// Versão da limpeza do texto: 2 = sem o número do glossário (25/10/2026). O lote "recoletar" refaz as menores.
const TEXT_VERSION = 2;

function buildBulaDocument(page, requestedUrl) {
    const id = page.code || bulaIdFromUrl(page.url);   // site novo: o número vem do código "L1496990" da página (o mesmo do endereço antigo)
    const reqId = bulaIdFromUrl(requestedUrl || page.requestedUrl || page.url);
    const sections = splitSections(page.text);
    return {
        id,
        data: {
            source: 'bulasmed',
            url: page.url,
            name: page.name || null,
            manufacturer: page.manufacturer || null,
            audience: page.audience,
            bula_date: page.bulaDate || null,
            sections,
            chars: sections.reduce((n, x) => n + x.text.length, 0),
            aliases: reqId && reqId !== id ? [reqId] : [],
            text_version: TEXT_VERSION,
        },
    };
}

/** Baixa e interpreta UMA página (ISO-8859-1). Lança erro com mensagem clara em português. */
async function fetchPage(url, fetchImpl) {
    // O endereço antigo (/p/bulas-de-medicamentos/bula/<n>/<nome>.htm) agora redireciona para /bula/<nome>: segue UM redirecionamento,
    // só se o destino também for uma bula do BulasMed (nunca outro site).
    const pedido = (u) => fetchImpl(u, { headers: { 'User-Agent': USER_AGENT, 'Accept-Language': 'pt-BR' }, redirect: 'manual' });
    let res = await pedido(url);
    if ([301, 302, 307, 308].includes(res.status)) {
        const destino = new URL(res.headers.get('location') || '', url).href;
        if (!isBulasmedUrl(destino)) throw new Error('BulasMed redirecionou para fora das bulas.');
        url = destino;
        res = await pedido(url);
    }
    if (!res.ok) throw new Error(`BulasMed respondeu HTTP ${res.status}.`);
    const buf = Buffer.from(await res.arrayBuffer());
    const charset = /charset=([^;]+)/i.exec(res.headers.get('content-type') || '')?.[1]?.trim().toLowerCase();
    const html = new TextDecoder(charset && charset.includes('utf') ? 'utf-8' : 'windows-1252').decode(buf);
    const parsed = parseBulasmedHtml(html, url);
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

module.exports = { PREFIXO, PREFIXO_NOVO, TEXT_VERSION, isBulasmedUrl, htmlToText, parseBulasmedHtml, selectSensitiveSections, fetchBulasmed, bulaIdFromUrl, splitSections, buildBulaDocument };
