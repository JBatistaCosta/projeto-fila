// functions/bulaPipeline.js
// Storage trigger: ao subir uma bula em bulas/{medId}/*.pdf, extrai texto via
// pdf-parse e dispara IA para sugerir clinical + treatment_protocols + refs.

const { onObjectFinalized } = require("firebase-functions/v2/storage");
const { getFirestore, FieldValue } = require("firebase-admin/firestore");
const { getStorage } = require("firebase-admin/storage");
const logger = require("firebase-functions/logger");
const {
    getAiSettings, calcCost, logUsage, resolveProvider,
    loadTargetContext, buildPrompt, callGemini,
    FIELD_SCHEMA,
} = require("./aiEnrichment.js");

const onBulaUpload = onObjectFinalized(
    {
        timeoutSeconds: 540,
        memory:        '1GiB',
        maxInstances:  3,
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

            // ── Constrói prompt usando contexto do grupo ────────────────
            const profile = profileSnap.data();
            const target  = profile.substance_group_id ? 'group' : 'profile';
            const targetId = profile.substance_group_id || medId;
            const ctx = await loadTargetContext(db, target, targetId);

            // Solicita um conjunto amplo de campos (extrair tudo da bula)
            const fields = Object.keys(FIELD_SCHEMA);
            const settings = await getAiSettings(db);
            const provider = resolveProvider('auto', fields, settings);
            const providerCfg = settings.providers?.[provider];
            if (!providerCfg || providerCfg.enabled === false) {
                throw new Error(`Provedor ${provider} não habilitado.`);
            }

            const { sysPrompt, userPrompt } = buildPrompt({
                target, ctx, fields, bulaText: text,
            });

            // Apenas Gemini implementado por ora (Anthropic em fase posterior)
            const aiResult = await callGemini({ sysPrompt, userPrompt, model: providerCfg.model });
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
                },
            }, { merge: true });

            await logUsage(db, {
                med_id: medId,
                provider,
                model: providerCfg.model,
                tokens_in:  aiResult.tokens_in,
                tokens_out: aiResult.tokens_out,
                cost_brl_estimated: cost,
                task_type:  'bula_extraction',
                fields_count: fields.length,
                status: 'success',
            });

            logger.info(`[BulaPipeline] medId=${medId} extração concluída, cost=R$${cost}`);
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

module.exports = { onBulaUpload };
