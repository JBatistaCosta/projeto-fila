// functions-bulas/anvisaBulario.js
//
// Busca da bula profissional no Bulário da Anvisa (API pública, sem login).
// Cópia enxuta de httpsGet/_findDoc de functions/fetchBulaAnvisa.js: este pacote
// é um "codebase" separado (ver firebase.json) e não pode importar de ../functions.
// Se mudar a lógica de busca lá, mude aqui também.

'use strict';

const logger = require("firebase-functions/logger");
const https  = require("https");
const http   = require("http");

const ANVISA_SEARCH = "https://consultas.anvisa.gov.br/api/consulta/bulario/palavras/";
const ANVISA_PDF    = "https://consultas.anvisa.gov.br/api/consulta/medicamentos/registro/PDF/";

// ── HTTP helper com follow de redirects ───────────────────────────────────────
function httpsGet(urlStr, extraHeaders = {}, maxRedirects = 6) {
    return new Promise((resolve, reject) => {
        const url = new URL(urlStr);
        const lib = url.protocol === 'https:' ? https : http;
        const req = lib.get(url, {
            headers: {
                'User-Agent': 'Mozilla/5.0 (compatible; RegexMed/1.0)',
                'Accept':     'application/json, application/pdf, */*',
                ...extraHeaders,
            },
            timeout: 60000,
        }, (res) => {
            if ([301, 302, 303, 307, 308].includes(res.statusCode) &&
                res.headers.location && maxRedirects > 0) {
                const next = res.headers.location.startsWith('http')
                    ? res.headers.location
                    : new URL(res.headers.location, urlStr).href;
                res.resume();
                return resolve(httpsGet(next, extraHeaders, maxRedirects - 1));
            }
            const chunks = [];
            res.on('data',  c => chunks.push(c));
            res.on('end',   () => resolve({
                status:  res.statusCode,
                headers: res.headers,
                body:    Buffer.concat(chunks),
            }));
            res.on('error', reject);
        });
        req.on('error',   reject);
        req.on('timeout', () => { req.destroy(); reject(new Error('ANVISA request timeout')); });
    });
}

// ── Passo 1 compartilhado: busca doc mais recente na API ANVISA ───────────────
async function _findDoc(registro, nomeBusca, medId) {
    const params = new URLSearchParams({
        tipoBula: 'PROFISSIONAL',
        page:     '0',
        pageSize: '10',
    });
    if (registro)  params.set('numRegistro', registro);
    else           params.set('nomeProduto', nomeBusca);

    const searchUrl = `${ANVISA_SEARCH}?${params}`;
    logger.info(`[FetchBulaAnvisa] medId=${medId} GET ${searchUrl}`);

    const res = await httpsGet(searchUrl, { 'Accept': 'application/json' });
    if (res.status !== 200) throw new Error(`API ANVISA retornou HTTP ${res.status}`);

    const json = JSON.parse(res.body.toString('utf8'));
    const docs = Array.isArray(json) ? json : (json.content || []);
    if (!docs.length) return null;

    docs.sort((a, b) => new Date(b.dataPublicacao || 0) - new Date(a.dataPublicacao || 0));
    const doc    = docs[0];
    const idDoc  = String(doc.idDocumento || doc.id || '');
    if (!idDoc) throw new Error('Documento ANVISA sem idDocumento no retorno.');

    return {
        idDoc,
        nomeProd:  doc.nomeProduto || nomeBusca,
        dataPubl:  (doc.dataPublicacao || '').slice(0, 10),
        totalDocs: docs.length,
        pdfUrl:    `${ANVISA_PDF}${idDoc}`,
    };
}

module.exports = { _findDoc };
