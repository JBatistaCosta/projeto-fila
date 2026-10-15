// functions/bulaPipeline.js
// Storage trigger: ao subir uma bula em bulas/{medId}/*.pdf, extrai texto via
// pdf-parse e dispara IA para sugerir clinical + treatment_protocols + refs.

const { onObjectFinalized } = require("firebase-functions/v2/storage");
const { onCall, HttpsError } = require("firebase-functions/v2/https");
const { getFirestore, FieldValue } = require("firebase-admin/firestore");
const { getStorage } = require("firebase-admin/storage");
const logger = require("firebase-functions/logger");
const {
    getAiSettings, calcCost, logUsage, resolveProvider,
    loadTargetContext, buildPrompt, callGemini, callAnthropic,
    FIELD_SCHEMA, geminiKey, anthropicKey, ALLOWED_CORS_ORIGINS,
} = require("./aiEnrichment.js");
const { fetchBulasmed, selectSensitiveSections } = require("./bulasmedFetch.js");


/** Núcleo comum: monta o prompt, chama a IA e grava o resultado em bula_extraction (para revisão). */
async function runExtraction({ db, profileRef, profileSnap, medId, text, taskType, source, forceProvider }) {
    const profile = profileSnap.data();
    const target  = profile.substance_group_id ? 'group' : 'profile';
    const targetId = profile.substance_group_id || medId;
    const ctx = await loadTargetContext(db, target, targetId);

    // Solicita um conjunto amplo de campos (extrair tudo da bula)
    const fields = Object.keys(FIELD_SCHEMA);
    const settings = await getAiSettings(db);
    // forceProvider (ex.: lote do GitHub) ignora o roteamento; sem ele vale o roteamento da configuração
    const provider = forceProvider || resolveProvider('auto', fields, settings);
    const providerCfg = settings.providers?.[provider];
    if (!providerCfg || providerCfg.enabled === false) {
        throw new Error(`Provedor ${provider} não habilitado.`);
    }

    const { sysPrompt, userPrompt } = buildPrompt({
        target, ctx, fields, bulaText: text,
    });

    // Chama o provedor que o roteamento escolheu (o modelo de um não existe no outro)
    const aiResult = provider === 'anthropic'
        ? await callAnthropic({ sysPrompt, userPrompt, model: providerCfg.model })
        : await callGemini({ sysPrompt, userPrompt, model: providerCfg.model });
    const cost = calcCost(providerCfg, aiResult.tokens_in, aiResult.tokens_out);

    await profileRef.set({
        bula_extraction: {
            status:        'ready_review',
            extracted_at:  FieldValue.serverTimestamp(),
            provider,
            model:         providerCfg.model,
            suggestions:   {
                clinical:            aiResult.suggestions || {},
                suggested_references: aiResult.suggested_references || [],
            },
            cost_brl:      cost,
            text_chars:    text.length,
            ...(source ? { source } : {}),
        },
    }, { merge: true });

    await logUsage(db, {
        med_id: medId,
        provider,
        model: providerCfg.model,
        tokens_in:  aiResult.tokens_in,
        tokens_out: aiResult.tokens_out,
        cost_brl_estimated: cost,
        task_type:  taskType,
        fields_count: fields.length,
        status: 'success',
    });

    logger.info(`[BulaPipeline] medId=${medId} extração concluída (${taskType}), cost=R$${cost}`);
    return { cost_brl: cost, text_chars: text.length };
}

const onBulaUpload = onObjectFinalized(
    {
        timeoutSeconds: 540,
        memory:        '1GiB',
        maxInstances:  3,
        secrets:       [geminiKey, anthropicKey],
    },
    async (event) => {
        const filePath = event.data.name || '';
        const match = filePath.match(/^bulas\/([^\/]+)\/(.+\.pdf)$/i);
        if (!match) return null;
        const medId = match[1];

        const db = getFirestore();
        const profileRef = db.collection('medication_profiles').doc(medId);

        const profileSnap = await profileRef.get();
        if (!profileSnap.exists) {
            logger.warn(`[BulaPipeline] medication_profiles/${medId} não existe — abortando.`);
            return null;
        }

        await profileRef.set({
            bula_extraction: {
                status:      'processing',
                started_at:  FieldValue.serverTimestamp(),
                source_path: filePath,
            },
        }, { merge: true });

        try {
            // ── Lê PDF do Storage ───────────────────────────────────────
            const bucket = getStorage().bucket();
            const file   = bucket.file(filePath);
            const [buffer] = await file.download();

            // pdf-parse
            const pdfParse = require('pdf-parse');
            const parsed = await pdfParse(buffer);
            const text = (parsed.text || '').replace(/\s+/g, ' ').trim();

            if (text.length < 200) {
                throw new Error(`PDF muito curto (${text.length} chars) — provavelmente imagem ou erro de extração.`);
            }
            await runExtraction({ db, profileRef, profileSnap, medId, text, taskType: 'bula_extraction', source: { type: 'pdf', path: filePath } });
            return null;
        } catch (err) {
            logger.error(`[BulaPipeline] erro em ${medId}:`, err);
            await profileRef.set({
                bula_extraction: {
                    status:        'error',
                    error_message: err.message?.slice(0, 500),
                    failed_at:     FieldValue.serverTimestamp(),
                },
            }, { merge: true }).catch(() => {});
            return null;
        }
    }
);


// ─────────────────────────────────────────────────────────────────────────────
// Bula do BulasMed: um clique de um SuperAdmin busca UMA página, a IA extrai e o resultado
// vai para revisão humana. O texto da bula não é guardado, só o link, a data e o que a IA extraiu.
// ─────────────────────────────────────────────────────────────────────────────
const extractBulaFromBulasMed = onCall(
    {
        region:         'southamerica-east1',
        cors:           ALLOWED_CORS_ORIGINS,
        timeoutSeconds: 300,
        memory:         '512MiB',
        secrets:        [geminiKey, anthropicKey],
    },
    async (request) => {
        if (!request.auth) throw new HttpsError('unauthenticated', 'Autenticação obrigatória.');
        const db = getFirestore();
        const user = await db.collection('user_profiles').doc(request.auth.uid).get();
        if (!user.exists || user.data().isSuperAdmin !== true) {
            throw new HttpsError('permission-denied', 'Apenas SuperAdmins podem extrair bulas.');
        }
        const { medId, url } = request.data || {};
        if (!medId || typeof medId !== 'string' || !url) {
            throw new HttpsError('invalid-argument', 'medId e url são obrigatórios.');
        }
        const profileRef = db.collection('medication_profiles').doc(medId);
        const profileSnap = await profileRef.get();
        if (!profileSnap.exists) throw new HttpsError('not-found', 'Medicamento não encontrado.');

        let page;
        try {
            page = await fetchBulasmed(url);
        } catch (err) {
            throw new HttpsError('failed-precondition', err.message);
        }
        if (page.text.length < 200) {
            throw new HttpsError('failed-precondition', `Texto da bula muito curto (${page.text.length} caracteres).`);
        }
        // Triagem: a IA só lê as seções clínicas sensíveis (menos custo e mais foco).
        const triage = selectSensitiveSections(page.text);

        await profileRef.set({
            bula_extraction: { status: 'processing', started_at: FieldValue.serverTimestamp(), source_path: page.url },
        }, { merge: true });
        try {
            const source = {
                type: 'bulasmed', url: page.url,
                bula_date: page.bulaDate, audience: page.audience,
                name: page.name, manufacturer: page.manufacturer,
                sections_sent: triage.sections, chars_full: triage.fullChars, chars_sent: triage.keptChars,
            };
            const out = await runExtraction({
                db, profileRef, profileSnap, medId, text: triage.text, taskType: 'bula_bulasmed', source,
            });
            return { success: true, ...out, chars_full: triage.fullChars, chars_sent: triage.keptChars, bula_date: page.bulaDate, audience: page.audience };
        } catch (err) {
            logger.error(`[BulaPipeline] BulasMed ${medId}:`, err);
            await profileRef.set({
                bula_extraction: { status: 'error', error_message: err.message?.slice(0, 500), failed_at: FieldValue.serverTimestamp() },
            }, { merge: true }).catch(() => {});
            throw new HttpsError('internal', `Falha na extração: ${err.message}`);
        }
    }
);

module.exports = { onBulaUpload, extractBulaFromBulasMed, runExtraction };
