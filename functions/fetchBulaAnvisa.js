// functions/fetchBulaAnvisa.js
//
// Callable com dois modos:
//
//   linkOnly: false (padrão) — baixa o PDF da ANVISA, faz upload para
//     Storage (dispara onBulaUpload → IA), salva bula_url no profile.
//
//   linkOnly: true — apenas consulta a API ANVISA, obtém a URL direta do
//     PDF mais recente e salva em bula_anvisa_url. Nenhum download nem
//     Storage envolvidos.
//
// Independente do modo, o modal sempre exibe um link estático para o
// Bulário Eletrônico ANVISA construído a partir de registro_anvisa (sem
// qualquer chamada de backend).

'use strict';

const { onCall, HttpsError } = require("firebase-functions/v2/https");
const { getFirestore, FieldValue } = require("firebase-admin/firestore");
const { getStorage } = require("firebase-admin/storage");
const logger = require("firebase-functions/logger");
const https  = require("https");
const http   = require("http");
const crypto = require("crypto");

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

// ── Callable ──────────────────────────────────────────────────────────────────
const fetchBulaAnvisa = onCall(
    { region: 'us-central1', timeoutSeconds: 300, memory: '512MiB' },
    async (req) => {
        if (!req.auth) throw new HttpsError('unauthenticated', 'Login necessário.');

        const { medId, linkOnly = false } = req.data || {};
        if (!medId) throw new HttpsError('invalid-argument', 'medId é obrigatório.');

        const db = getFirestore();
        const profileSnap = await db.collection('medication_profiles').doc(medId).get();
        if (!profileSnap.exists) throw new HttpsError('not-found', `Medicamento ${medId} não encontrado.`);

        const profile   = profileSnap.data();
        const cmed      = profile.cmed || {};
        const registro  = (cmed.registro_anvisa || '').replace(/[^0-9]/g, '');
        const nomeBusca = cmed.trade_name || cmed.name || '';

        if (!registro && !nomeBusca) {
            throw new HttpsError(
                'failed-precondition',
                'Produto sem registro ANVISA e sem nome comercial para busca.'
            );
        }

        // ── Passo 1: localiza doc na API ──────────────────────────────────────
        let found;
        try {
            found = await _findDoc(registro, nomeBusca, medId);
        } catch (err) {
            logger.error('[FetchBulaAnvisa] erro na busca:', err.message);
            throw new HttpsError('unavailable', `Falha ao consultar ANVISA: ${err.message}`);
        }

        if (!found) {
            return {
                found:   false,
                message: registro
                    ? `Nenhuma bula encontrada para o registro ${registro}.`
                    : `Nenhuma bula encontrada para "${nomeBusca}".`,
            };
        }

        const { idDoc, nomeProd, dataPubl, totalDocs, pdfUrl } = found;
        const displayName = `Bula Profissional ANVISA — ${nomeProd}${dataPubl ? ` (${dataPubl})` : ''}`;

        // ── Modo linkOnly: salva URL direta, sem download nem Storage ─────────
        if (linkOnly) {
            await db.collection('medication_profiles').doc(medId).update({
                'product_specific.bula_anvisa_url':        pdfUrl,
                'product_specific.bula_anvisa_name':       displayName,
                'product_specific.bula_anvisa_fetched_at': FieldValue.serverTimestamp(),
            });

            logger.info(`[FetchBulaAnvisa] linkOnly medId=${medId} doc=${idDoc}`);
            return {
                found:          true,
                linkOnly:       true,
                url:            pdfUrl,
                filename:       displayName,
                idDocumento:    idDoc,
                dataPublicacao: dataPubl,
                nomeProduto:    nomeProd,
                totalDocs,
                message:        `Link obtido: ${displayName}`,
            };
        }

        // ── Modo padrão: baixa PDF e faz upload para Storage ──────────────────
        logger.info(`[FetchBulaAnvisa] baixando PDF id=${idDoc}: ${pdfUrl}`);
        let pdfBuffer;
        try {
            const res = await httpsGet(pdfUrl);
            if (res.status !== 200) throw new Error(`HTTP ${res.status} ao baixar PDF`);
            if (!res.body.slice(0, 5).toString().startsWith('%PDF')) {
                throw new Error('Resposta não é um PDF válido (header inválido).');
            }
            pdfBuffer = res.body;
        } catch (err) {
            logger.error('[FetchBulaAnvisa] erro no download do PDF:', err.message);
            throw new HttpsError('unavailable', `Falha ao baixar PDF: ${err.message}`);
        }

        // Upload → dispara onBulaUpload → extração IA automática
        const bucket   = getStorage().bucket();
        const safeDate = dataPubl.replace(/-/g, '') || 'nodate';
        const filePath = `bulas/${medId}/anvisa_profissional_${safeDate}_${idDoc}.pdf`;
        const file     = bucket.file(filePath);
        const token    = crypto.randomUUID();

        await file.save(pdfBuffer, {
            contentType: 'application/pdf',
            metadata: {
                metadata: {
                    firebaseStorageDownloadTokens: token,
                    medId,
                    source:      'anvisa_auto',
                    idDocumento: idDoc,
                    numRegistro: registro,
                    nomeProduto: nomeProd,
                },
            },
        });

        const downloadUrl = [
            `https://firebasestorage.googleapis.com/v0/b/${bucket.name}/o/`,
            encodeURIComponent(filePath),
            `?alt=media&token=${token}`,
        ].join('');

        await db.collection('medication_profiles').doc(medId).update({
            'product_specific.bula_url':            downloadUrl,
            'product_specific.bula_filename':       displayName,
            'product_specific.bula_source':         'anvisa_auto',
            'product_specific.bula_fetched_at':     FieldValue.serverTimestamp(),
            // Também salva a URL direta para exibição (sem depender do Storage)
            'product_specific.bula_anvisa_url':     pdfUrl,
            'product_specific.bula_anvisa_name':    displayName,
        });

        logger.info(
            `[FetchBulaAnvisa] sucesso medId=${medId} doc=${idDoc} ` +
            `size=${pdfBuffer.length}B → onBulaUpload vai disparar IA.`
        );

        return {
            found:          true,
            linkOnly:       false,
            url:            downloadUrl,
            anvisaUrl:      pdfUrl,
            filename:       displayName,
            idDocumento:    idDoc,
            dataPublicacao: dataPubl,
            nomeProduto:    nomeProd,
            totalDocs,
            message: `Bula salva (${(pdfBuffer.length / 1024).toFixed(0)} KB). A IA irá extrair os campos clínicos automaticamente.`,
        };
    }
);

module.exports = { fetchBulaAnvisa, _findDoc };
