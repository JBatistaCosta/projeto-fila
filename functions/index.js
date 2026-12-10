const { onDocumentUpdated, onDocumentCreated, onDocumentWritten } = require("firebase-functions/v2/firestore");
const { onObjectFinalized } = require("firebase-functions/v2/storage");
const { onRequest, onCall, HttpsError } = require("firebase-functions/v2/https");
const { initializeApp } = require("firebase-admin/app");
const { getFirestore, FieldValue, Timestamp } = require("firebase-admin/firestore");
const { getStorage } = require("firebase-admin/storage");
const textToSpeech = require('@google-cloud/text-to-speech');
const logger = require("firebase-functions/logger");
const { archivePatientData } = require("./history.js");
const { getAuth } = require("firebase-admin/auth");
const { transformRows, loadToFirestore, applyGovPrices, reprocessRegexFields, normalizeSearch, enrichDocument, initHighAlertRules } = require("./cmedTransform.js");
const { syncMedicationProfiles, runSync: runProfilesSync } = require("./medicationProfiles.js");
const { enrichMedicationProfile, enrichBatch, saveAiSuggestions, geminiKey: posologiaGeminiKey, getAiSettings: posologiaGetAiSettings } = require("./aiEnrichment.js");
const posologiaIA = require("./posologiaIA.js");
const { onBulaUpload, extractBulaFromBulasMed } = require("./bulaPipeline.js");
const { reparseCmedPresentations, markUnknownTokenResolved } = require("./cmedReparse.js");
const { fetchBulaAnvisa } = require("./fetchBulaAnvisa.js");
const crypto = require('crypto');
const envioLinks = require("./envioLinks.js");
const { Resend } = require("resend");
const { defineSecret } = require("firebase-functions/params");
const cors = require('cors');
const { gerarPDF } = require("./generateAIH.js");

// Domínios autorizados para CORS — inclui hosting principal, canais de preview e domínios customizados
const ALLOWED_CORS_ORIGINS = [
    'https://fila-atendimento-472912.firebaseapp.com',
    'https://fila-atendimento-472912.web.app',
    /https:\/\/fila-atendimento-472912--[^.]+\.web\.app/,
    'https://sistema.regexmed.com.br',
    'https://regexmed.com.br',
    'http://localhost:5000',
    'http://localhost:3000',
];

initializeApp();

// Carrega regras de alto risco do Firestore na inicialização da Cloud Function.
// Cache em memória por toda a vida do container (cold-start recarrega automaticamente).
(async () => {
    try {
        const db = getFirestore();
        const snap = await db.collection('high_alert_rules').where('active', '==', true).get();
        if (!snap.empty) {
            const rules = snap.docs.map(d => ({ id: d.id, ...d.data() }));
            initHighAlertRules(rules);
            logger.info(`[HighAlert] ${rules.length} regras carregadas do Firestore.`);
        }
    } catch (err) {
        logger.warn('[HighAlert] Falha ao carregar regras do Firestore — usando JSON estático.', err.message);
    }
})();

const resendKey    = defineSecret("RESEND_API_KEY");
const geminiKey    = defineSecret("GEMINI_API_KEY");
// Certillion DESLIGADA por enquanto (sem chave): o segredo não é vinculado às funções, então o deploy
// não exige CERTILLION_CLIENT_SECRET e certillionClient() devolve null ("não configurada").
// Quando houver chave: criar o segredo (firebase functions:secrets:set CERTILLION_CLIENT_SECRET) e trocar
// declarar `const certillionSecret = defineSecret("CERTILLION_CLIENT_SECRET")`, usar CERTILLION_SECRETS = [certillionSecret]
// e, em certillionClient(), certillionSecret.value().
// (NÃO declarar defineSecret aqui enquanto não houver chave: segredo declarado, mesmo sem uso, o deploy exige.)
const CERTILLION_SECRETS = []; // = [certillionSecret] quando a chave existir
const certKey      = defineSecret("CERT_SESSION_KEY"); // chave AES-256 (base64) que cifra o token da sessão do certificado ativo
const getResendKey = () => process.env.RESEND_API_KEY || resendKey.value();
const getGeminiKey = () => process.env.GEMINI_API_KEY || process.env.GOOGLE_AI_API_KEY || geminiKey.value();
/**
 * Updates system_configs/general_settings.
 * Validates isSuperAdmin, merges per-category settings, writes atomic audit log.
 */
exports.updateSystemSettings = onCall({ region: 'southamerica-east1', cors: ALLOWED_CORS_ORIGINS }, async (request) => {
    if (!request.auth) {
        throw new HttpsError('unauthenticated', 'Acesso negado.');
    }

    const db = getFirestore();
    const uid = request.auth.uid;

    const userSnap = await db.collection('user_profiles').doc(uid).get();
    if (!userSnap.exists || userSnap.data().isSuperAdmin !== true) {
        throw new HttpsError('permission-denied', 'Apenas Super Admins podem alterar estas configurações.');
    }

    const { settings, category } = request.data;
    if (!settings || !category) {
        throw new HttpsError('invalid-argument', 'settings e category são obrigatórios.');
    }

    try {
        const batch = db.batch();
        const configRef = db.collection('system_configs').doc('general_settings');
        const logRef = db.collection('audit_logs').doc();

        batch.set(configRef, {
            [category]: settings,
            metadata: {
                last_updated: FieldValue.serverTimestamp(),
                updated_by: uid,
                version: 1.0
            }
        }, { merge: true });

        batch.set(logRef, {
            type: 'SYSTEM_CONFIG_CHANGE',
            action_type: 'SYSTEM_CONFIG_CHANGE',
            category: category,
            admin_id: uid,
            actor_uid: uid,
            actor_email: request.auth.token.email || 'N/A',
            admin_name: userSnap.data().name || 'Super Admin',
            establishment_id: 'SAAS_GLOBAL',
            timestamp: FieldValue.serverTimestamp(),
            created_at: new Date(),
            changes: settings,
            details: `Configuração "${category}" atualizada pelo Super Admin.`,
            ip: request.rawRequest?.ip || 'N/A'
        });

        await batch.commit();
        return { success: true };
    } catch (error) {
        logger.error('Erro ao atualizar configurações do sistema:', error);
        throw new HttpsError('internal', 'Erro ao salvar no banco de dados.');
    }
});

// ─── Resend E-mail Helper ────────────────────────────────────────
/**
 * Sends an invite e-mail via the Resend API.
 * Requires the RESEND_API_KEY environment variable.
 * @param {string} email
 * @param {string} fullName
 * @param {string} resetLink - Firebase password reset link
 * @returns {Promise<{ok: boolean}>}
 */
async function sendViaResend(email, fullName, resetLink, apiKey) {
    // const apiKey = process.env.RESEND_API_KEY;
    if (!apiKey) throw new Error('API Key do Resend ausente no envio.');

    const htmlBody = `
    <!DOCTYPE html>
    <html lang="pt-BR">
    <head><meta charset="UTF-8"><style>
        body { font-family: 'Inter', sans-serif; background:#f3f4f6; margin:0; padding:40px 20px; }
        .card { background:#ffffff; border-radius:12px; max-width:520px; margin:0 auto; overflow:hidden; box-shadow:0 4px 24px rgba(0,0,0,0.08); }
        .header { background:#294d93; padding:32px; text-align:center; }
        .header h1 { color:#ffffff; margin:0; font-size:22px; font-weight:700; letter-spacing:-0.5px; }
        .header p { color:#a8bde0; margin:6px 0 0; font-size:13px; }
        .body { padding:32px; }
        .body p { color:#374151; font-size:15px; line-height:1.6; margin:0 0 16px; }
        .btn { display:inline-block; background:#294d93; color:#ffffff !important; text-decoration:none; padding:14px 32px; border-radius:8px; font-weight:600; font-size:15px; }
        .footer { padding:20px 32px; border-top:1px solid #e5e7eb; font-size:12px; color:#9ca3af; }
    </style></head>
    <body>
        <div class="card">
            <div class="header">
                <h1>Bem-vindo(a) ao RegexMed</h1>
                <p>Sistema de Gest\u00e3o de Atendimento</p>
            </div>
            <div class="body">
                <p>Ol\u00e1, <strong>${fullName}</strong>!</p>
                <p>Voc\u00ea foi convidado(a) para aceder ao <strong>RegexMed</strong>. Clique no bot\u00e3o abaixo para definir a sua senha e ativar o acesso:</p>
                <p style="text-align:center; margin:28px 0;">
                    <a class="btn" href="${resetLink}">Ativar Conta e Definir Senha</a>
                </p>
                <p>Este link \u00e9 v\u00e1lido por 24 horas. Ap\u00f3s expirar, solicite um novo convite ao seu administrador.</p>
            </div>
            <div class="footer">Se n\u00e3o esperava este e-mail, pode ignor\u00e1-lo com seguran\u00e7a. &copy; RegexMed.</div>
        </div>
    </body>
    </html>`;

    let fromEmail = 'RegexMed <noreply@mail.regexmed.com.br>';
    try {
        const { getFirestore } = require("firebase-admin/firestore");
        const configSnap = await getFirestore().doc('settings/resendConfig').get();
        if (configSnap.exists && configSnap.data().from_email) {
            fromEmail = configSnap.data().from_email;
        }
    } catch (e) {
        console.warn('Could not read settings/resendConfig for from_email.');
    }

    console.log(`[Resend Debug] Tentando enviar e-mail utilizando o remetente: "${fromEmail}"`);

    const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
            'Authorization': `Bearer ${apiKey}`,
            'Content-Type': 'application/json',
        },
        body: JSON.stringify({
            from: fromEmail,
            to: [email],
            subject: 'Voc\u00ea foi convidado(a) para o RegexMed',
            html: htmlBody,
        })
    });

    if (res.status === 429) {
        // Quota atingida — retorna flag para fallback
        return { ok: false, quotaExceeded: true };
    }
    if (!res.ok) {
        const errBody = await res.text();
        throw new Error(`Resend API error ${res.status}: ${errBody}`);
    }
    return { ok: true };
}

// Initialize Text-to-Speech client
const ttsClient = new textToSpeech.TextToSpeechClient();

/**
 * Creates an Institution. Restricted to SuperAdmin.
 */
exports.createInstitution = onCall({ region: 'southamerica-east1', cors: ALLOWED_CORS_ORIGINS }, async (request) => {
    if (!request.auth) {
        throw new HttpsError('unauthenticated', 'The function must be called while authenticated.');
    }

    const { getFirestore, FieldValue } = require("firebase-admin/firestore");
    const db = getFirestore();

    // Check if caller is Super Admin
    const profileSnap = await db.collection('user_profiles').doc(request.auth.uid).get();
    if (!profileSnap.exists || profileSnap.data().isSuperAdmin !== true) {
        throw new HttpsError('permission-denied', 'Apenas Super Administradores podem criar instituições.');
    }

    const { name, adminEmail, adminPassword, slug } = request.data;
    if (!name || !adminEmail || !adminPassword) {
        throw new HttpsError('invalid-argument', 'Nome, Email e Senha Administrativa são obrigatórios.');
    }

    try {
        const instRef = await db.collection('institutions').add({
            name: name,
            slug: slug || null,
            adminEmail: adminEmail,
            adminName: 'Administrador Local',
            status: 'ACTIVE',
            createdAt: new Date(),
            createdBy: request.auth.uid
        });
        const institutionId = instRef.id;

        // Ensure the admin user exists in Firebase Auth
        const authAction = getAuth();
        let userRecord;
        try {
            userRecord = await authAction.getUserByEmail(adminEmail);
        } catch (e) {
            if (e.code === 'auth/user-not-found') {
                userRecord = await authAction.createUser({
                    email: adminEmail,
                    password: adminPassword,
                    displayName: 'Administrador Local'
                });
            } else {
                throw e; // Rethrow unexpected auth errors
            }
        }

        // Link the user to the newly created institution globally
        await db.collection('user_profiles').doc(userRecord.uid).set({
            email: adminEmail,
            activeInstitutionId: institutionId,
            institutions: FieldValue.arrayUnion(institutionId)
        }, { merge: true });

        // Link the user inside the institution's scope as 'ADM'
        await db.collection('institutions').doc(institutionId).collection('users').doc(userRecord.uid).set({
            fullName: 'Administrador Local',
            roles: ['ADM'],
            userId: userRecord.uid,
            email: adminEmail,
            status: 'ACTIVE',
            gender: 'M',
            createdAt: new Date()
        });

        return { success: true, institutionId };
    } catch (error) {
        logger.error("Error creating institution:", error);
        throw new HttpsError('internal', error.message);
    }
});

/**
 * Creates or updates a user in Firebase Auth and Firestore, and logs the action.
 * Callable function for the frontend 'users.js' and 'SaasStaffManager'.
 */
// Whitelist de origens permitidas para secureInviteUser e resendInviteEmail
// [FIX-4] Inclui localhost para não quebrar o desenvolvimento local.
// ALLOWED_CORS_ORIGINS geral já os tinha; INVITE_ALLOWED_ORIGINS estava incompleto.
const INVITE_ALLOWED_ORIGINS = [
    'https://sistema.regexmed.com.br',
    'https://fila-atendimento-472912.web.app',
    'https://fila-atendimento-472912.firebaseapp.com',
    'http://localhost:5000',
    'http://localhost:3000',
];

// Handler CORS explícito — resolve preflight OPTIONS de forma confiável
const inviteCorsHandler = cors({
    origin: INVITE_ALLOWED_ORIGINS,
    methods: ['POST', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
    optionsSuccessStatus: 204,
});

exports.secureInviteUser = onRequest({ secrets: [resendKey], region: 'southamerica-east1', invoker: 'public' }, (req, res) => {
    return inviteCorsHandler(req, res, async () => {
        if (req.method !== 'POST') return res.status(405).send({ error: 'Método não permitido.' });

        // Verificação de identidade via Bearer token
        const authHeader = req.headers.authorization || '';
        if (!authHeader.startsWith('Bearer ')) return res.status(403).send({ error: 'Token de autenticação ausente.' });
        let decodedToken;
        try {
            decodedToken = await getAuth().verifyIdToken(authHeader.split('Bearer ')[1]);
        } catch (_) {
            return res.status(401).send({ error: 'Token inválido ou expirado.' });
        }

        const { email, fullName, roles, observation, cpf, gender, establishmentId, customFields, councilNumber, councilUF, councilAcronym, councilCustomAcronym } = req.body;

        // Campos de conselho: aceita top-level OU via customFields (institution_dashboard envia via customFields)
        const resolvedCouncilNumber = councilNumber || customFields?.councilNumber || null;
        const resolvedCouncilUF = councilUF || customFields?.councilUF || null;
        const resolvedCouncilAcronym = councilAcronym || customFields?.councilAcronym || null;
        const resolvedCouncilCustomAcronym = councilCustomAcronym || customFields?.councilCustomAcronym || null;

        // Auditoria: registra quem convidou quem
        logger.info('[secureInviteUser] Convite iniciado', {
            callerUid: decodedToken.uid,
            callerEmail: decodedToken.email || 'desconhecido',
            invitedEmail: email,
            invitedFullName: fullName,
            establishmentId: establishmentId || 'global',
            roles: roles || [],
            timestamp: new Date().toISOString(),
        });

        // For SaaS super admin, establishmentId might be null.
        // We adjust the rule: if creating a global SaaS user, only SuperAdmins can do it.
        // If creating a local user, local admins can do it.

        const db = getFirestore();
        const auth = getAuth();

        let isSuperAdmin = false;
        const profileSnap = await db.collection('user_profiles').doc(decodedToken.uid).get();
        if (profileSnap.exists && profileSnap.data().isSuperAdmin === true) {
            isSuperAdmin = true;
        }

        if (!establishmentId && !isSuperAdmin) {
            return res.status(403).send({ error: 'Apenas SuperAdmins podem convidar usuários globais SaaS.' });
        }

        if (establishmentId && !isSuperAdmin) {
            const callerDoc = await db.doc(`institutions/${establishmentId}/users/${decodedToken.uid}`).get();
            const callerData = callerDoc.data();
            // [FIX-3] Usar estritamente 'ADM' (padrão das Firestore Rules). 'admin' era legado.
            const isAdmin = callerData && callerData.roles && callerData.roles.includes('ADM');
            if (!isAdmin) {
                return res.status(403).send({ error: 'Apenas administradores locais podem gerenciar usuários nesta instituição.' });
            }
        }

        // Default password for new invites
        const tempPassword = Math.random().toString(36).slice(-8) + 'A1!';

        try {
            let uid;
            let isNewUser = false;
            try {
                const existingUser = await auth.getUserByEmail(email);
                uid = existingUser.uid;
            } catch (e) {
                if (e.code === 'auth/user-not-found') {
                    const userRecord = await auth.createUser({
                        email: email,
                        password: tempPassword,
                        displayName: fullName
                    });
                    uid = userRecord.uid;
                    isNewUser = true;
                } else {
                    throw e;
                }
            }

            const now = new Date();

            // 1. Perfil Global do Usuário (user_profiles/{uid})
            const profileRef = db.doc(`user_profiles/${uid}`);
            const userProfileSnap = await profileRef.get();
            let institutionsArray = establishmentId ? [establishmentId] : [];
            let activeInstId = establishmentId || null;

            if (userProfileSnap.exists) {
                const data = userProfileSnap.data();
                institutionsArray = data.institutions || [];
                if (establishmentId && !institutionsArray.includes(establishmentId)) {
                    institutionsArray.push(establishmentId);
                }
                activeInstId = data.activeInstitutionId || activeInstId;
            }

            const userGlobalData = {
                email,
                name: fullName,
                cpf: cpf || null,
                gender: gender || null,
                councilNumber: resolvedCouncilNumber,
                councilUF: resolvedCouncilUF,
                councilAcronym: resolvedCouncilAcronym,
                councilCustomAcronym: resolvedCouncilCustomAcronym,
                activeInstitutionId: activeInstId,
                institutions: institutionsArray,
                updatedAt: now
            };

            // If it's a SaaS invite (no establishmentId), we might flag them or add SaaS roles
            if (!establishmentId) {
                userGlobalData.saasRoles = roles;
                userGlobalData.status = 'ACTIVE';
                userGlobalData.observation = observation;
                if (isNewUser) userGlobalData.createdAt = now;
            }

            await profileRef.set(userGlobalData, { merge: true });

            // 2. Dados locais na Instituição
            if (establishmentId) {
                const userInstData = {
                    fullName,
                    email,
                    roles, // Array of role strings
                    cpf: cpf || null,
                    gender: gender || null,
                    councilNumber: resolvedCouncilNumber,
                    councilUF: resolvedCouncilUF,
                    councilAcronym: resolvedCouncilAcronym,
                    councilCustomAcronym: resolvedCouncilCustomAcronym,
                    status: 'ACTIVE',
                    customFields: customFields || {},
                    updatedAt: now,
                    createdAt: isNewUser ? now : undefined
                };
                Object.keys(userInstData).forEach(key => userInstData[key] === undefined && delete userInstData[key]);
                await db.doc(`institutions/${establishmentId}/users/${uid}`).set(userInstData, { merge: true });
            }

            // 3. Auditoria
            await db.collection('audit_logs').add({
                action_type: 'INVITE',
                actor_uid: decodedToken.uid,
                actor_email: decodedToken.email,
                target_uid: uid,
                target_email: email,
                establishment_id: establishmentId || 'SAAS_GLOBAL',
                details: `Convite enviado/atualizado. Cargos: ${roles.join(', ')}`,
                created_at: now
            });

            // 4. E-mail de convite — RESEND é o provider padrão; FIREBASE Trigger Email como fallback
            let emailProvider = 'RESEND'; // default de produção
            try {
                const emailSettingsSnap = await db.doc('system_configs/general_settings').get();
                if (emailSettingsSnap.exists) {
                    const d = emailSettingsSnap.data();
                    emailProvider = d.communication?.active_provider ||
                        d.active_email_provider ||
                        d.active_provider || 'RESEND';
                }
            } catch (cfgErr) {
                logger.warn('Não foi possível ler system_configs/general_settings. Usando Resend como padrão.', cfgErr);
            }

            // Link de ativação gerido pelo Firebase (24h, seguro, sem tokens manuais)
            let resetLink = null;
            try {
                resetLink = await auth.generatePasswordResetLink(email);
            } catch (linkErr) {
                logger.warn('Não foi possível gerar link de ativação:', linkErr.message);
            }

            if (emailProvider === 'RESEND' && resetLink) {
                try {
                    const resendResult = await sendViaResend(email, fullName, resetLink, getResendKey());
                    if (resendResult.ok) {
                        logger.info(`Convite enviado via Resend para ${email}`);
                    } else if (resendResult.quotaExceeded) {
                        logger.warn(`Resend quota atingida (429). Usando Firebase Trigger Email como fallback para ${email}`);
                        emailProvider = 'FIREBASE';
                    }
                } catch (resendErr) {
                    logger.error(`Falha no Resend (${resendErr.message}). Tentando Firebase fallback para ${email}`);
                    emailProvider = 'FIREBASE';
                }
            }

            // Fallback: Firebase Trigger Email Extension — usa o mesmo resetLink, sem tokens manuais
            if (emailProvider === 'FIREBASE' && resetLink && isNewUser) {
                try {
                    const instSnap = establishmentId ? await db.doc(`institutions/${establishmentId}`).get() : null;
                    const instName = instSnap?.exists ? (instSnap.data().name || '') : '';
                    await _sendInviteEmail(db, {
                        to: email,
                        subject: `Convite de acesso${instName ? ` — ${instName}` : ''}`,
                        html: _buildInviteEmailHtml({ fullName, institutionName: instName, inviteLink: resetLink })
                    });
                } catch (emailErr) {
                    logger.warn('Falha ao enviar email de convite via Trigger Email extension:', emailErr.message);
                }
            }

            const responsePayload = { success: true, uid, isNewUser, emailProvider, resetLink };

            // Se usou o Firebase Trigger Email, adicionar um aviso de que a entrega depende da extensão estar ativa
            if (emailProvider === 'FIREBASE') {
                responsePayload.warning = "O convite foi enviado via sistema de fallback interno. Certifique-se de que a extensão 'Trigger Email' está configurada, ou copie o link de ativação manualmente.";
            }

            return res.status(200).send({ data: responsePayload });

        } catch (error) {
            logger.error("Error managing user:", error);
            return res.status(500).send({ error: error.message });
        }
    });
});

// ─────────────────────────────────────────────────────────────────────────────
// HELPERS INTERNOS — Email de Convite
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Adiciona um documento na coleção `mail` para disparo pelo Firebase Trigger Email Extension.
 */
async function _sendInviteEmail(db, { to, subject, html }) {
    await db.collection('mail').add({
        to: [to],
        message: { subject, html }
    });
}

/**
 * Constrói o HTML do email de convite com inline styles.
 */
function _buildInviteEmailHtml({ fullName, institutionName, inviteLink }) {
    const contextLine = institutionName
        ? `Você foi convidado(a) para acessar o sistema <strong style="color:#fff;">${institutionName}</strong> na plataforma RegexMed.`
        : `Você foi convidado(a) para ingressar na plataforma <strong style="color:#fff;">RegexMed</strong>.`;
    return `<!DOCTYPE html>
<html lang="pt-BR">
<head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"></head>
<body style="margin:0;padding:0;background:#0f172a;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Arial,sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" style="min-height:100vh;background:#0f172a;">
    <tr><td align="center" style="padding:40px 16px;">
      <table width="100%" style="max-width:520px;background:#1e293b;border-radius:16px;overflow:hidden;border:1px solid #334155;">
        <!-- Header -->
        <tr><td style="background:linear-gradient(135deg,#1e3a5f,#1e2a4a);padding:32px 40px;text-align:center;">
          <div style="display:inline-block;width:56px;height:56px;background:#4f46e5;border-radius:14px;line-height:56px;font-size:28px;margin-bottom:16px;">🏥</div>
          <h1 style="margin:0;color:#fff;font-size:22px;font-weight:800;letter-spacing:-0.5px;">RegexMed</h1>
          <p style="margin:6px 0 0;color:#94a3b8;font-size:13px;">Gestão Hospitalar Integrada</p>
        </td></tr>
        <!-- Body -->
        <tr><td style="padding:36px 40px;">
          <p style="margin:0 0 8px;color:#94a3b8;font-size:13px;font-weight:600;text-transform:uppercase;letter-spacing:1px;">Convite de Acesso</p>
          <h2 style="margin:0 0 20px;color:#f1f5f9;font-size:20px;font-weight:700;">Olá, ${fullName}!</h2>
          <p style="margin:0 0 20px;color:#cbd5e1;font-size:14px;line-height:1.7;">${contextLine}</p>
          <p style="margin:0 0 28px;color:#cbd5e1;font-size:14px;line-height:1.7;">
            Clique no botão abaixo para definir sua senha e ativar seu acesso:
          </p>
          <!-- CTA Button -->
          <div style="text-align:center;margin-bottom:28px;">
            <a href="${inviteLink}" style="display:inline-block;background:#4f46e5;color:#fff;text-decoration:none;font-size:15px;font-weight:700;padding:14px 36px;border-radius:10px;letter-spacing:0.2px;">
              Ativar Conta
            </a>
          </div>
          <!-- Expiry notice -->
          <div style="background:#0f172a;border:1px solid #334155;border-radius:10px;padding:14px 18px;margin-bottom:24px;">
            <p style="margin:0;color:#94a3b8;font-size:12px;line-height:1.6;">
              ⏰ <strong style="color:#f59e0b;">Atenção:</strong> Este link expira em <strong style="color:#fbbf24;">24 horas</strong>.
              Após esse prazo, solicite um novo convite ao administrador.
            </p>
          </div>
          <!-- Link fallback -->
          <p style="margin:0;color:#64748b;font-size:11px;line-height:1.6;">
            Se o botão não funcionar, copie e cole este link no navegador:<br>
            <a href="${inviteLink}" style="color:#818cf8;word-break:break-all;">${inviteLink}</a>
          </p>
        </td></tr>
        <!-- Footer -->
        <tr><td style="padding:20px 40px;border-top:1px solid #1e293b;text-align:center;">
          <p style="margin:0;color:#475569;font-size:11px;">© ${new Date().getFullYear()} RegexMed · Este é um email automático, não responda.</p>
        </td></tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`;
}


// ─────────────────────────────────────────────────────────────────────────────
// CLOUD FUNCTION: resendInviteEmail
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Reenvia o email de convite para um usuário já cadastrado.
 * Parâmetros: { uid, institutionId }
 */
exports.resendInviteEmail = onRequest({ secrets: [resendKey], region: 'southamerica-east1', invoker: 'public' }, (req, res) => {
    return inviteCorsHandler(req, res, async () => {
        if (req.method !== 'POST') return res.status(405).send({ error: 'Método não permitido.' });

        // Verificação de identidade via Bearer token
        const authHeader = req.headers.authorization || '';
        if (!authHeader.startsWith('Bearer ')) return res.status(403).send({ error: 'Token de autenticação ausente.' });
        let decodedToken;
        try {
            decodedToken = await getAuth().verifyIdToken(authHeader.split('Bearer ')[1]);
        } catch (_) {
            return res.status(401).send({ error: 'Token inválido ou expirado.' });
        }

        const { uid, institutionId } = req.body;
        if (!uid) return res.status(400).send({ error: 'uid é obrigatório.' });

        const db = getFirestore();

        // Verificar permissão: SuperAdmin ou ADM local da instituição
        let isSuperAdmin = false;
        const callerProfile = await db.collection('user_profiles').doc(decodedToken.uid).get();
        if (callerProfile.exists && callerProfile.data().isSuperAdmin === true) isSuperAdmin = true;

        if (!isSuperAdmin && institutionId) {
            const callerDoc = await db.doc(`institutions/${institutionId}/users/${decodedToken.uid}`).get();
            const callerData = callerDoc.data();
            // [FIX-3] Usar estritamente 'ADM' (padrão das Firestore Rules). 'admin' era legado.
            const isAdmin = callerData && callerData.roles && callerData.roles.includes('ADM');
            if (!isAdmin) return res.status(403).send({ error: 'Apenas administradores podem reenviar convites.' });
        } else if (!isSuperAdmin) {
            return res.status(403).send({ error: 'Permissão negada.' });
        }

        // Buscar dados do usuário convidado
        const targetProfile = await db.collection('user_profiles').doc(uid).get();
        if (!targetProfile.exists) return res.status(404).send({ error: 'Usuário não encontrado.' });
        const { email, name: fullName } = targetProfile.data();
        if (!email) return res.status(500).send({ error: 'Email do usuário não encontrado.' });

        // Buscar nome da instituição
        let instName = '';
        if (institutionId) {
            const instSnap = await db.doc(`institutions/${institutionId}`).get();
            if (instSnap.exists) instName = instSnap.data().name || '';
        }

        const auth = getAuth();
        let resetLink = null;
        try {
            resetLink = await auth.generatePasswordResetLink(email);
        } catch (linkErr) {
            return res.status(500).send({ error: 'Não foi possível gerar o link de redefinição de senha para este convite.' });
        }
        try {
            await sendViaResend(email, fullName || email, resetLink, getResendKey());
        } catch (err) {
            return res.status(500).send({ error: 'Falha ao reenviar e-mail: ' + err.message });
        }














        // Auditoria
        await db.collection('audit_logs').add({
            action_type: 'RESEND_INVITE',
            actor_uid: decodedToken.uid,
            actor_email: decodedToken.email,
            target_uid: uid,
            target_email: email,
            establishment_id: institutionId || 'SAAS_GLOBAL',
            details: `Convite reenviado para ${email}`,
            created_at: new Date()
        });

        return res.status(200).send({ data: { success: true } });
    });
});

// ─────────────────────────────────────────────────────────────────────────────
// CLOUD FUNCTION: acceptInvite
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Valida um token de convite e retorna um customToken para sign-in.
 * Não requer autenticação prévia (request.auth pode ser null).
 * Parâmetros: { token }
 */
exports.acceptInvite = onCall({ region: 'southamerica-east1', cors: ALLOWED_CORS_ORIGINS }, async (request) => {
    const { token } = request.data;
    if (!token || typeof token !== 'string' || token.length !== 64) {
        throw new HttpsError('invalid-argument', 'Token inválido.');
    }

    const db = getFirestore();
    const auth = getAuth();

    const tokenDoc = await db.collection('invite_tokens').doc(token).get();
    if (!tokenDoc.exists) {
        throw new HttpsError('not-found', 'Token de convite não encontrado.');
    }

    const data = tokenDoc.data();

    if (data.used) {
        throw new HttpsError('failed-precondition', 'Este convite já foi utilizado (used).');
    }

    const now = new Date();
    const expiresAt = data.expiresAt instanceof Date ? data.expiresAt : data.expiresAt.toDate();
    if (now > expiresAt) {
        throw new HttpsError('deadline-exceeded', 'Este convite expirou (expired).');
    }

    // Marcar como usado
    await tokenDoc.ref.update({ used: true, usedAt: now });

    // Criar custom token para sign-in no cliente
    const customToken = await auth.createCustomToken(data.uid);

    return { customToken, email: data.email };
});

/**
 * Revokes or Restores user access and logs it.
 */
exports.manageStaffStatus = onCall({ region: 'southamerica-east1', cors: ALLOWED_CORS_ORIGINS }, async (request) => {
    if (!request.auth) {
        throw new HttpsError('unauthenticated', 'The function must be called while authenticated.');
    }

    const { action, userId, targetEmail, reason, establishmentId } = request.data;

    if (action !== 'REVOKE' && action !== 'RESTORE') {
        throw new HttpsError('invalid-argument', 'Invalid action.');
    }

    const db = getFirestore();
    const auth = getAuth();

    let isSuperAdmin = false;
    const profileSnap = await db.collection('user_profiles').doc(request.auth.uid).get();
    if (profileSnap.exists && profileSnap.data().isSuperAdmin === true) {
        isSuperAdmin = true;
    }

    if (!establishmentId && !isSuperAdmin) {
        throw new HttpsError('permission-denied', 'Apenas SuperAdmins podem alterar status de usuários globais SaaS.');
    }

    if (establishmentId && !isSuperAdmin) {
        const callerDoc = await db.doc(`institutions/${establishmentId}/users/${request.auth.uid}`).get();
        const callerData = callerDoc.data();
        // [FIX-3] Usar estritamente 'ADM' (padrão das Firestore Rules). 'admin' era legado.
        const isAdmin = callerData && callerData.roles && callerData.roles.includes('ADM');
        if (!isAdmin) {
            throw new HttpsError('permission-denied', 'Only admins can manage users within the institution.');
        }
    }

    try {
        const newStatus = action === 'REVOKE' ? 'REVOKED' : 'ACTIVE';
        const now = new Date();

        if (establishmentId) {
            await db.doc(`institutions/${establishmentId}/users/${userId}`).update({
                status: newStatus,
                status_reason: reason || null,
                updatedAt: now
            });
        } else {
            // Se for SaaS Global
            await db.doc(`user_profiles/${userId}`).update({
                status: newStatus,
                status_reason: reason || null,
                updatedAt: now
            });

            // Opcional: Revogar os tokens no Auth para deslogar imediatamente
            if (action === 'REVOKE') {
                await auth.revokeRefreshTokens(userId);
            }
        }

        // Auditoria
        await db.collection('audit_logs').add({
            action_type: action,
            actor_uid: request.auth.uid,
            actor_email: request.auth.token.email,
            target_uid: userId,
            target_email: targetEmail,
            establishment_id: establishmentId || 'SAAS_GLOBAL',
            details: `Acesso ${action === 'REVOKE' ? 'revogado' : 'restaurado'}. Motivo: ${reason || 'Não informado'}`,
            created_at: now
        });

        return { success: true };
    } catch (error) {
        logger.error(`Error ${action} user:`, error);
        throw new HttpsError('internal', error.message);
    }
});

/**
 * Assigns or removes the ADM role for a user within an institution.
 * Used by SuperAdmin (and local ADMs) for delegation of local administration.
 */
exports.assignInstitutionAdmin = onCall({ region: 'southamerica-east1', cors: ALLOWED_CORS_ORIGINS }, async (request) => {
    if (!request.auth) {
        throw new HttpsError('unauthenticated', 'The function must be called while authenticated.');
    }

    const { institutionId, userId, action } = request.data;

    if (!institutionId || !userId || !action) {
        throw new HttpsError('invalid-argument', 'institutionId, userId e action são obrigatórios.');
    }

    if (action !== 'PROMOTE' && action !== 'DEMOTE') {
        throw new HttpsError('invalid-argument', 'action deve ser PROMOTE ou DEMOTE.');
    }

    const db = getFirestore();
    const { FieldValue } = require("firebase-admin/firestore");

    // --- Permission Check ---
    let isSuperAdmin = false;
    const profileSnap = await db.collection('user_profiles').doc(request.auth.uid).get();
    if (profileSnap.exists && profileSnap.data().isSuperAdmin === true) {
        isSuperAdmin = true;
    }

    if (!isSuperAdmin) {
        // Check if caller is a local ADM of this institution
        const callerDoc = await db.doc(`institutions/${institutionId}/users/${request.auth.uid}`).get();
        const callerData = callerDoc.exists ? callerDoc.data() : null;
        const isLocalAdmin = callerData && callerData.roles && callerData.roles.includes('ADM');
        if (!isLocalAdmin) {
            throw new HttpsError('permission-denied', 'Apenas SuperAdmins ou Administradores Locais podem delegar permissões.');
        }
    }

    try {
        const userInstRef = db.doc(`institutions/${institutionId}/users/${userId}`);
        const userInstSnap = await userInstRef.get();

        if (!userInstSnap.exists) {
            throw new HttpsError('not-found', 'Usuário não encontrado nesta instituição.');
        }

        const userData = userInstSnap.data();
        const now = new Date();

        if (action === 'PROMOTE') {
            // Add ADM role if not already present
            const currentRoles = userData.roles || [];
            if (!currentRoles.includes('ADM')) {
                await userInstRef.update({
                    roles: FieldValue.arrayUnion('ADM'),
                    updatedAt: now
                });
            }

            // [FIX-5] Apenas garante que a instituição está no array do perfil global.
            // Removido activeInstitutionId para não forçar troca de unidade ativa e
            // quebrar a sessão corrente do utilizador em outra instituição.
            await db.doc(`user_profiles/${userId}`).set({
                institutions: FieldValue.arrayUnion(institutionId)
            }, { merge: true });

        } else {
            // DEMOTE: Remove ADM role
            await userInstRef.update({
                roles: FieldValue.arrayRemove('ADM'),
                updatedAt: now
            });
        }

        // Audit log
        await db.collection('audit_logs').add({
            action_type: action === 'PROMOTE' ? 'ADMIN_PROMOTE' : 'ADMIN_DEMOTE',
            actor_uid: request.auth.uid,
            actor_email: request.auth.token.email,
            target_uid: userId,
            target_email: userData.email || 'N/A',
            establishment_id: institutionId,
            details: `Usuário ${action === 'PROMOTE' ? 'promovido a' : 'removido de'} Administrador Local.`,
            created_at: now
        });

        return { success: true, action, userId };
    } catch (error) {
        if (error instanceof HttpsError) throw error;
        logger.error("Error assigning institution admin:", error);
        throw new HttpsError('internal', error.message);
    }
});

/**
 * Archives patient data when their status is finalized.
 * This function is triggered when a document in a 'patients' collection is updated.
 */
exports.onPatientStatusChange = onDocumentUpdated(
    "institutions/{establishmentId}/patients/{patientId}",
    (event) => {
        // The event.data object contains the before and after states of the document.
        // The event.params object contains the wildcard values from the path.
        logger.info(`Detectada alteração no paciente: ${event.params.patientId} no estabelecimento ${event.params.establishmentId}`);

        // The archivePatientData function from history.js will handle the logic.
        // It needs the full change event and context parameters.
        return archivePatientData(event.data, event);
    }
);

/**
 * extractMedicationFields — Extração IA de campos farmacêuticos via Gemini Flash 2.0
 *
 * Processa medicamentos de uma versão do catálogo CMED usando Gemini para extrair
 * forma farmacêutica, concentração, fator de embalagem e volume com score de confiança.
 *
 * Params: { versionId, confidenceThreshold?, onlyBelowThreshold?, onlyAiRequired? }
 */
exports.extractMedicationFields = onCall(
    {
        timeoutSeconds: 540,
        memory: '512MiB',
        maxInstances: 2,
        region: 'southamerica-east1',
        cors: ALLOWED_CORS_ORIGINS,
        secrets: [geminiKey],
    },
    async (request) => {
        if (!request.auth) {
            throw new HttpsError('unauthenticated', 'Autenticação obrigatória.');
        }

        // Permissão: apenas SuperAdmin
        const db = getFirestore();
        const profileSnap = await db.collection('user_profiles').doc(request.auth.uid).get();
        if (!profileSnap.exists || profileSnap.data().isSuperAdmin !== true) {
            throw new HttpsError('permission-denied', 'Apenas SuperAdmins podem executar a extração IA.');
        }

        const {
            versionId, confidenceThreshold, onlyBelowThreshold, onlyAiRequired,
            onlyUnapproved, onlyErrors, medIds,
            runId: clientRunId, startOffset = 0,
        } = request.data;
        if (!versionId) {
            throw new HttpsError('invalid-argument', 'versionId é obrigatório.');
        }

        // Verifica que a versão existe
        const versionRef = db.doc(`catalog_versions/${versionId}`);
        const versionSnap = await versionRef.get();
        if (!versionSnap.exists) {
            throw new HttpsError('not-found', `Versão ${versionId} não encontrada.`);
        }

        // ── Tracking via etl_runs (fire-and-forget friendly) ───────────
        const runId = clientRunId || `ai_${Date.now()}`;
        const runRef = db.collection('etl_runs').doc(runId);
        await runRef.set({
            type: 'ai_extraction',
            version_id: versionId,
            status: 'running',
            total: 0,
            processed: 0,
            errors: 0,
            started_at: new Date(),
        }, { merge: true });

        // Marca status como "running" e registra active_run_id para UI reconectar
        await versionRef.update({
            ai_extraction_status: 'running',
            'ai_extraction_progress.processed': 0,
            'ai_extraction_progress.below_threshold': 0,
            'ai_extraction_progress.active_run_id': runId,
            'ai_extraction_progress.last_progress_at': new Date(),
        });

        let totalProcessed = 0;

        try {
            const medsRef = db.collection(`catalog_versions/${versionId}/medications`);
            let allMeds = [];

            // medIds: lista explícita de IDs enviada pelo cliente (pipeline em etapas)
            if (Array.isArray(medIds) && medIds.length > 0) {
                const { FieldPath } = require('firebase-admin/firestore');
                const CHUNK = 30; // Firestore 'in' limit
                for (let i = 0; i < medIds.length; i += CHUNK) {
                    const chunk = medIds.slice(i, i + CHUNK);
                    const snap = await medsRef.where(FieldPath.documentId(), 'in', chunk).get();
                    snap.forEach(doc => {
                        const data = doc.data();
                        allMeds.push({
                            docId: doc.id,
                            name: data.name || data.substancia || '',
                            presentation: data.presentation || data.apresentacao || '',
                        });
                    });
                }
            } else {
                // Query: filtros de escopo (modo legado)
                let medsQuery;
                if (onlyAiRequired === true) {
                    medsQuery = medsRef.where('ai_required', '==', true);
                } else if (onlyBelowThreshold && typeof onlyBelowThreshold === 'number') {
                    medsQuery = medsRef.where('ai_extraction.overall_confidence', '<', onlyBelowThreshold);
                } else if (onlyUnapproved === true) {
                    medsQuery = medsRef.where('ai_extraction.approved', '!=', true);
                } else if (onlyErrors === true) {
                    medsQuery = medsRef.where('ai_extraction.source', '==', 'parse_error');
                } else {
                    medsQuery = medsRef;
                }
                const medsSnap = await medsQuery.get();
                medsSnap.forEach(doc => {
                    const data = doc.data();
                    allMeds.push({
                        docId: doc.id,
                        name: data.name || data.substancia || '',
                        presentation: data.presentation || data.apresentacao || '',
                    });
                });
            }

            // Aplica startOffset para retoma
            if (startOffset > 0 && startOffset < allMeds.length) {
                allMeds = allMeds.slice(startOffset);
            }

            const totalMeds = allMeds.length;
            await versionRef.update({
                'ai_extraction_progress.total': totalMeds,
            });
            await runRef.update({ total: totalMeds + startOffset, processed: startOffset }).catch(() => { });

            if (totalMeds === 0) {
                await versionRef.update({
                    ai_extraction_status: 'completed',
                    'ai_extraction_progress.processed': 0,
                    'ai_extraction_progress.below_threshold': 0,
                });
                await runRef.update({ status: 'completed', completed_at: new Date() }).catch(() => { });
                return { success: true, processed: 0, total: 0, runId };
            }

            // Inicializa Gemini
            const { GoogleGenerativeAI } = require('@google/generative-ai');
            const genAI = new GoogleGenerativeAI(getGeminiKey());

            const model = genAI.getGenerativeModel({
                model: 'gemini-3.1-flash-lite-preview',
                generationConfig: {
                    temperature: 0.1,
                    maxOutputTokens: 4096,
                    responseMimeType: 'application/json',
                },
            });

            const SYSTEM_PROMPT = `Você é um farmacêutico especialista em nomenclatura ANVISA/CMED.
Sua tarefa: analisar apresentações farmacêuticas brasileiras e extrair campos estruturados.

REGRAS OBRIGATÓRIAS:
1. form: Nome COMPLETO da forma farmacêutica em português
   Exemplos válidos: "Comprimido Revestido", "Solução Oral",
   "Pó Liofilizado para Solução Injetável", "Creme Dérmico",
   "Aerossol Oral", "Suspensão Oral", "Colírio Solução",
   "Supositório", "Gel Tópico", "Adesivo Transdérmico",
   "Cápsula Gelatinosa Dura", "Pomada Oftálmica"
2. concentration: Dosagem principal como aparece (ex: "500MG + 125MG")
3. concentration_list: Array com cada dosagem individual ["500MG", "125MG"]
4. unit_volume: Volume em ML ou L se a apresentação mencionar volume.
   null se não houver indicação de volume.
5. package_factor: Número INTEIRO de unidades na embalagem.
   Se a apresentação diz "X30" ou "C/30", package_factor = 30.
   Se diz "1 FA" ou "1 AMP", package_factor = 1.
   Se não houver indicação clara, package_factor = 1.
6. confidence: Inteiro 0-100 indicando sua certeza na extração.
   - 90-100: Todos os campos claramente identificáveis
   - 70-89: Alguns campos ambíguos mas provável
   - 50-69: Significativa incerteza em 1+ campos
   - 0-49: Apresentação muito ambígua ou incompleta
7. substances: Array de objetos com cada princípio ativo decomposto.
   Cada objeto: { "name": "Nome Completo", "dosage": "500mg" }
   - Separe substâncias compostas (ex: "Amoxicilina + Clavulanato")
   - Pareie cada substância com sua dosagem correspondente
   - Se a dosagem não for identificável, use null
   - Use casing farmacêutico: mg (minúscula), mL (especial), UI (maiúscula)
8. reason: String curta (máx 15 palavras) explicando por que a confiança é < 70.
   null se confidence >= 70.
   Exemplos: "Sigla XR ambígua, pode ser liberação prolongada ou outra forma"
             "Quantidade de unidades não declarada na embalagem"
             "Substância composta sem dosagem individual identificável"
9. route: Via de administração. Valores permitidos (usar exatamente):
   "oral" | "injetável" | "tópico" | "inalatório" | "retal" | "oftálmico" |
   "otológico" | "nasal" | "sublingual" | "transdérmico" | "vaginal" | "bucal"
   null se não identificável.

FORMATO DE RESPOSTA: JSON array puro, sem markdown, sem explicações.
ATENÇÃO: retorne EXATAMENTE um objeto por item recebido, na mesma ordem, com o mesmo "id".`;

            // Batches de 10 itens — lotes menores eliminam troca de ID e output truncado
            const BATCH_SIZE = 10;
            const PARALLEL_CALLS = 8;
            const batches = [];
            for (let i = 0; i < allMeds.length; i += BATCH_SIZE) {
                batches.push(allMeds.slice(i, i + BATCH_SIZE));
            }

            totalProcessed = 0;
            let totalBelowThreshold = 0;
            const threshold = confidenceThreshold || 80;

            // Processa batches em grupos paralelos
            for (let g = 0; g < batches.length; g += PARALLEL_CALLS) {
                // ── Check de cancelamento ──────────────────────────────
                const cancelSnap = await runRef.get();
                if (cancelSnap.data()?.cancel_requested === true) {
                    await versionRef.update({
                        ai_extraction_status: 'cancelled',
                        'ai_extraction_progress.active_run_id': null,
                        'ai_extraction_progress.last_progress_at': new Date(),
                    });
                    await runRef.update({
                        status: 'cancelled',
                        processed: startOffset + totalProcessed,
                        last_processed_offset: startOffset + totalProcessed,
                        cancelled_at: new Date(),
                    });
                    logger.info(`[AI Extraction] Cancelado pelo utilizador — ${totalProcessed}/${totalMeds}`);
                    return { success: false, runId, total: totalMeds, processed: totalProcessed, cancelled: true };
                }

                const group = batches.slice(g, g + PARALLEL_CALLS);

                const results = await Promise.allSettled(
                    group.map(async (batch) => {
                        const items = batch.map(m => ({
                            id: m.docId,
                            name: m.name,
                            p: m.presentation,
                        }));

                        const userPrompt = JSON.stringify(items);

                        let parsed = null;
                        for (let attempt = 0; attempt < 2; attempt++) {
                            try {
                                const result = await model.generateContent({
                                    contents: [
                                        { role: 'user', parts: [{ text: SYSTEM_PROMPT + '\n\n' + userPrompt }] },
                                    ],
                                    ...(attempt === 1 ? { generationConfig: { temperature: 0, maxOutputTokens: 4096, responseMimeType: 'application/json' } } : {}),
                                });

                                const text = result.response.text();
                                parsed = JSON.parse(text);

                                if (Array.isArray(parsed)) break;
                                parsed = null;
                            } catch (parseErr) {
                                logger.warn(`[AI] Parse error attempt ${attempt + 1}:`, parseErr.message);
                                if (attempt === 1) parsed = null;
                            }
                        }

                        return { batch, parsed };
                    })
                );

                // Escreve resultados no Firestore via batch writes
                // Collect all updates first, then write in batches of 450
                const updates = [];

                for (const r of results) {
                    if (r.status !== 'fulfilled') continue;
                    const { batch, parsed } = r.value;

                    // Cria mapa de resultados IA
                    const aiMap = {};
                    if (Array.isArray(parsed)) {
                        for (const item of parsed) {
                            if (item && item.id) {
                                aiMap[item.id] = item;
                            }
                        }
                    }

                    for (const med of batch) {
                        const aiResult = aiMap[med.docId];
                        const medRef = db.doc(`catalog_versions/${versionId}/medications/${med.docId}`);

                        if (aiResult) {
                            const confidence = Math.max(0, Math.min(100, parseInt(aiResult.confidence) || 0));
                            const packageFactor = Math.max(1, parseInt(aiResult.package_factor) || 1);

                            updates.push({
                                ref: medRef,
                                data: {
                                    ai_extraction: {
                                        form: { value: aiResult.form || null, confidence, source: 'gemini-3.1-flash-lite-preview' },
                                        concentration: { value: aiResult.concentration || null, confidence, source: 'gemini-3.1-flash-lite-preview' },
                                        concentration_list: Array.isArray(aiResult.concentration_list) ? aiResult.concentration_list : [],
                                        unit_volume: { value: aiResult.unit_volume || null, confidence, source: 'gemini-3.1-flash-lite-preview' },
                                        package_factor: { value: packageFactor, confidence, source: 'gemini-3.1-flash-lite-preview' },
                                        substances: Array.isArray(aiResult.substances) ? aiResult.substances : [],
                                        route: aiResult.route || null,
                                        reason: confidence < 70 ? (aiResult.reason || null) : null,
                                        overall_confidence: confidence,
                                        approved: false,
                                        extracted_at: new Date(),
                                    },
                                },
                            });

                            if (confidence < threshold) totalBelowThreshold++;
                        } else {
                            updates.push({
                                ref: medRef,
                                data: {
                                    ai_extraction: {
                                        form: { value: null, confidence: 0, source: 'parse_error' },
                                        concentration: { value: null, confidence: 0, source: 'parse_error' },
                                        concentration_list: [],
                                        unit_volume: { value: null, confidence: 0, source: 'parse_error' },
                                        package_factor: { value: 1, confidence: 0, source: 'parse_error' },
                                        overall_confidence: 0,
                                        approved: false,
                                        extracted_at: new Date(),
                                    },
                                },
                            });
                            totalBelowThreshold++;
                        }

                        totalProcessed++;
                    }
                }

                // Write updates in batches of 450
                for (let i = 0; i < updates.length; i += 450) {
                    const chunk = updates.slice(i, i + 450);
                    const writeBatch = db.batch();
                    for (const u of chunk) {
                        writeBatch.update(u.ref, u.data);
                    }
                    await writeBatch.commit();
                }

                // Atualiza progresso (versão + etl_runs)
                await versionRef.update({
                    'ai_extraction_progress.processed': totalProcessed,
                    'ai_extraction_progress.below_threshold': totalBelowThreshold,
                    'ai_extraction_progress.active_run_id': runId,
                    'ai_extraction_progress.last_progress_at': new Date(),
                });
                await runRef.update({ processed: startOffset + totalProcessed, updated: totalProcessed }).catch(() => { });
            }

            // Marca como concluído (limpa active_run_id)
            await versionRef.update({
                ai_extraction_status: 'completed',
                'ai_extraction_progress.processed': totalProcessed,
                'ai_extraction_progress.below_threshold': totalBelowThreshold,
                'ai_extraction_progress.active_run_id': null,
                'ai_extraction_progress.last_progress_at': new Date(),
            });

            logger.info(`[AI Extraction] Concluída: ${totalProcessed}/${totalMeds} processados, ${totalBelowThreshold} abaixo do threshold (${threshold}%)`);

            await runRef.update({
                status: 'completed',
                processed: startOffset + totalProcessed,
                updated: totalProcessed,
                last_processed_offset: startOffset + totalProcessed,
                completed_at: new Date(),
            }).catch(() => { });

            return {
                success: true,
                runId,
                total: totalMeds,
                processed: totalProcessed,
                belowThreshold: totalBelowThreshold,
                threshold,
            };

        } catch (err) {
            logger.error('[AI Extraction] Erro fatal:', err);
            await versionRef.update({
                ai_extraction_status: 'error',
                'ai_extraction_progress.active_run_id': null,
                'ai_extraction_progress.last_progress_at': new Date(),
                'ai_extraction_progress.last_error': err.message?.substring(0, 500) || 'erro desconhecido',
            }).catch(() => { });
            await runRef.update({
                status: 'failed',
                error_message: err.message,
                last_processed_offset: startOffset + (totalProcessed || 0),
                failed_at: new Date(),
            }).catch(() => { });
            throw new HttpsError('internal', `Erro na extração IA: ${err.message}`);
        }
    }
);

/**
 * extractSingleMedication — Reinterpretação IA unitária de um medicamento
 *
 * Processa um único medicamento via Gemini Flash 2.0 para extração/reinterpretação
 * de campos farmacêuticos. Permite feedback instantâneo no UI.
 *
 * Params: { versionId, medicationId }
 */
exports.extractSingleMedication = onCall(
    {
        timeoutSeconds: 30,
        memory: '256MiB',
        maxInstances: 5,
        region: 'southamerica-east1',
        cors: ALLOWED_CORS_ORIGINS,
        secrets: [geminiKey],
    },
    async (request) => {
        if (!request.auth) {
            throw new HttpsError('unauthenticated', 'Autenticação obrigatória.');
        }

        const db = getFirestore();
        const profileSnap = await db.collection('user_profiles').doc(request.auth.uid).get();
        if (!profileSnap.exists || profileSnap.data().isSuperAdmin !== true) {
            throw new HttpsError('permission-denied', 'Apenas SuperAdmins podem executar a extração IA.');
        }

        const { versionId, medicationId } = request.data;
        if (!versionId || !medicationId) {
            throw new HttpsError('invalid-argument', 'versionId e medicationId são obrigatórios.');
        }

        const medRef = db.doc(`catalog_versions/${versionId}/medications/${medicationId}`);
        const medSnap = await medRef.get();
        if (!medSnap.exists) {
            throw new HttpsError('not-found', `Medicamento ${medicationId} não encontrado na versão ${versionId}.`);
        }

        const medData = medSnap.data();
        const presentation = medData.presentation || medData.apresentacao || '';
        const name = medData.name || medData.substancia || '';

        try {
            const { GoogleGenerativeAI } = require('@google/generative-ai');
            const genAI = new GoogleGenerativeAI(getGeminiKey());

            const model = genAI.getGenerativeModel({
                model: 'gemini-3.1-flash-lite-preview',
                generationConfig: {
                    temperature: 0.1,
                    maxOutputTokens: 2048,
                    responseMimeType: 'application/json',
                },
            });

            const SYSTEM_PROMPT = `Você é um farmacêutico especialista em nomenclatura ANVISA/CMED.
Sua tarefa: analisar UMA apresentação farmacêutica brasileira e extrair campos estruturados.

REGRAS OBRIGATÓRIAS:
1. form: Nome COMPLETO da forma farmacêutica em português
2. concentration: Dosagem principal como aparece (ex: "500mg + 125mg")
3. concentration_list: Array com cada dosagem individual ["500mg", "125mg"]
4. unit_volume: Volume em mL ou L se a apresentação mencionar volume. null se não houver.
5. package_factor: Número INTEIRO de unidades na embalagem. Default = 1.
6. confidence: Inteiro 0-100 indicando sua certeza na extração.
7. substances: Array de objetos com cada princípio ativo decomposto.
   Cada objeto: { "name": "Nome Completo", "dosage": "500mg" }
   Use casing farmacêutico: mg (minúscula), mL (especial), UI (maiúscula)

FORMATO DE RESPOSTA: JSON objeto único, sem markdown, sem explicações.`;

            const userPrompt = JSON.stringify({ id: medicationId, name, p: presentation });

            let parsed = null;
            for (let attempt = 0; attempt < 2; attempt++) {
                try {
                    const result = await model.generateContent({
                        contents: [
                            { role: 'user', parts: [{ text: SYSTEM_PROMPT + '\n\n' + userPrompt }] },
                        ],
                        ...(attempt === 1 ? { generationConfig: { temperature: 0, maxOutputTokens: 2048, responseMimeType: 'application/json' } } : {}),
                    });

                    const text = result.response.text();
                    parsed = JSON.parse(text);
                    if (parsed && (parsed.form || parsed.concentration)) break;
                    parsed = null;
                } catch (parseErr) {
                    logger.warn(`[AI Single] Parse error attempt ${attempt + 1}:`, parseErr.message);
                    if (attempt === 1) parsed = null;
                }
            }

            if (!parsed) {
                throw new HttpsError('internal', 'Falha na extração IA após 2 tentativas.');
            }

            const confidence = Math.max(0, Math.min(100, parseInt(parsed.confidence) || 0));
            const packageFactor = Math.max(1, parseInt(parsed.package_factor) || 1);

            await medRef.update({
                ai_extraction: {
                    form: { value: parsed.form || null, confidence, source: 'gemini-3.1-flash-lite-preview' },
                    concentration: { value: parsed.concentration || null, confidence, source: 'gemini-3.1-flash-lite-preview' },
                    concentration_list: Array.isArray(parsed.concentration_list) ? parsed.concentration_list : [],
                    unit_volume: { value: parsed.unit_volume || null, confidence, source: 'gemini-3.1-flash-lite-preview' },
                    package_factor: { value: packageFactor, confidence, source: 'gemini-3.1-flash-lite-preview' },
                    substances: Array.isArray(parsed.substances) ? parsed.substances : [],
                    overall_confidence: confidence,
                    approved: false,
                    extracted_at: new Date(),
                },
            });

            logger.info(`[AI Single] Medicamento ${medicationId} processado com confiança ${confidence}%`);

            return {
                success: true,
                medicationId,
                confidence,
                form: parsed.form || null,
                concentration: parsed.concentration || null,
                substances: Array.isArray(parsed.substances) ? parsed.substances : [],
                package_factor: packageFactor,
            };

        } catch (err) {
            if (err instanceof HttpsError) throw err;
            logger.error('[AI Single] Erro:', err);
            throw new HttpsError('internal', `Erro na extração IA unitária: ${err.message}`);
        }
    }
);

// Sincroniza o status de SuperAdmin com o Token de Autenticação (Custom Claims)
exports.syncSuperAdminClaim = onDocumentUpdated(
    "user_profiles/{userId}",
    async (event) => {
        const newValue = event.data.after.data();
        const previousValue = event.data.before.data();

        // Se o campo isSuperAdmin mudou
        if (newValue.isSuperAdmin !== previousValue.isSuperAdmin) {
            const auth = getAuth();
            try {
                await auth.setCustomUserClaims(event.params.userId, {
                    isSuperAdmin: newValue.isSuperAdmin === true
                });
                logger.info(`Custom Claim isSuperAdmin atualizado para o usuário: ${event.params.userId}`);
            } catch (error) {
                logger.error(`Erro ao definir Custom Claim para ${event.params.userId}:`, error);
            }
        }
    }
);

/**
 * onSuperAdminProfileCreated — Define Custom Claim na criação de novos perfis SuperAdmin.
 *
 * Complementa syncSuperAdminClaim (que só dispara em update) para garantir
 * que novos administradores master recebam permissões sem atraso.
 */
exports.onSuperAdminProfileCreated = onDocumentCreated(
    "user_profiles/{userId}",
    async (event) => {
        const newValue = event.data.data();
        if (newValue.isSuperAdmin === true) {
            try {
                const auth = getAuth();
                await auth.setCustomUserClaims(event.params.userId, {
                    isSuperAdmin: true,
                });
                logger.info(`Custom Claim isSuperAdmin definido na criação do perfil: ${event.params.userId}`);
            } catch (error) {
                logger.error(`Erro ao definir Custom Claim na criação para ${event.params.userId}:`, error);
            }
        }
    }
);

/**
 * onCmedFileUpload — Storage trigger para o pipeline ETL CMED.
 *
 * Disparado quando o cliente faz upload do raw backup JSON para:
 *   official_data/cmed/raw/{runId}.json
 *
 * Executa Transform + Load + Register de forma assíncrona no backend,
 * sem bloquear o browser. O cliente usa onSnapshot em etl_runs/{runId}
 * para acompanhar o progresso.
 */
exports.onCmedFileUpload = onObjectFinalized(
    {
        timeoutSeconds: 540,
        memory: '1GiB',
        maxInstances: 2,
    },
    async (event) => {
        const filePath = event.data.name;

        // Só processa arquivos na rota esperada
        if (!filePath || !filePath.startsWith('official_data/cmed/raw/') || !filePath.endsWith('.json')) {
            return null;
        }

        const runId = filePath.replace('official_data/cmed/raw/', '').replace('.json', '');
        const db = getFirestore();
        const runRef = db.collection('etl_runs').doc(runId);

        logger.info(`[ETL CF] Iniciando processamento do runId: ${runId}`);

        // Marca como em execução
        try {
            await runRef.update({ status: 'running', started_at: new Date() });
        } catch (err) {
            // O doc pode não existir ainda em edge cases — cria se necessário
            logger.warn(`[ETL CF] etl_runs/${runId} não encontrado, criando...`);
            await runRef.set({
                raw_path: filePath,
                status: 'running',
                started_at: new Date(),
            }, { merge: true });
        }

        // ── Lê metadados do Storage (customMetadata enviado pelo browser) ─────
        const storageMetadata = event.data.metadata || {};
        // catalogType: 'site' (PMC — padrão) ou 'gov' (PMVG — pipeline isolado)
        const catalogType = storageMetadata.catalog_type || 'site';
        // Modo gov linked: se definido, aplica preços gov nos meds PMC existentes
        const pmcPairVersionId = storageMetadata.pmc_pair_version_id || null;
        const isGovLinked = catalogType === 'gov' && !!pmcPairVersionId;
        const targetCollection = catalogType === 'gov' ? 'catalog_versions_gov' : 'catalog_versions';

        logger.info(`[ETL CF] catalogType=${catalogType}, govLinked=${isGovLinked}, pmcPair=${pmcPairVersionId || 'N/A'}, coleção=${targetCollection}`);

        try {
            // ── [0] Lê raw JSON do Storage ────────────────────────────────
            const bucket = getStorage().bucket();
            const file = bucket.file(filePath);
            const [contents] = await file.download();
            const rawJson = JSON.parse(contents.toString('utf8'));

            if (!rawJson?.length) throw new Error('Raw JSON vazio ou inválido.');
            logger.info(`[ETL CF] ${rawJson.length} linhas lidas do Storage`);

            await runRef.update({ status: 'transforming', row_count_raw: rawJson.length });

            // ── [1] Transform ─────────────────────────────────────────────
            const validRows = transformRows(rawJson);
            if (!validRows.length) throw new Error('Nenhum medicamento válido após transformação.');

            logger.info(`[ETL CF] Transform: ${validRows.length} válidos`);

            // ══════════════════════════════════════════════════════════════
            // MODO GOV LINKED: arquivo PMVG com par PMC já importado.
            // Apenas aplica preços PMVG + flags regulatórias nos docs PMC.
            // Nenhuma nova versão é criada em catalog_versions_gov.
            // ══════════════════════════════════════════════════════════════
            if (isGovLinked) {
                await runRef.update({ status: 'applying_gov_prices', catalog_type: catalogType, pmc_pair_version_id: pmcPairVersionId });
                logger.info(`[ETL CF] Modo gov linked — aplicando preços PMVG em ${pmcPairVersionId}`);

                // Throttle: atualiza Firestore a cada 2 lotes (evita 1 write/100ms)
                let lastReported = 0;
                const govProgress = async (p) => {
                    if (p.loaded_chunks - lastReported >= 2 || p.loaded_chunks === p.total_chunks) {
                        lastReported = p.loaded_chunks;
                        await runRef.update({
                            loaded_chunks: p.loaded_chunks,
                            total_chunks:  p.total_chunks,
                            loaded_count:  p.loaded_count,
                        });
                    }
                };
                const { updated, missing } = await applyGovPrices(validRows, pmcPairVersionId, runId, db, govProgress);
                logger.info(`[ETL CF] Gov linked concluído: ${updated} atualizados, ${missing} não encontrados no PMC`);

                await runRef.update({
                    status: 'completed',
                    gov_updated_count: updated,
                    gov_missing_count: missing,
                    pmc_pair_version_id: pmcPairVersionId,
                    completed_at: new Date(),
                });
                return null;
            }

            // ══════════════════════════════════════════════════════════════
            // MODO NORMAL (PMC) ou GOV ISOLADO: pipeline completo.
            // ══════════════════════════════════════════════════════════════
            const aiRequiredCount = validRows.filter(r => r.data.ai_required).length;
            const compoundCount = validRows.filter(r => r.data.is_compound).length;

            // ── [2] Cria versão INATIVA na coleção correta ────────────────
            // Recupera metadados ANVISA — prioriza customMetadata do Storage,
            // fallback para etl_runs (gravado pelo browser lado a lado com o upload)
            const runSnap = await runRef.get();
            const runData = runSnap.data() || {};

            const publicationDatetimeIso = storageMetadata.publication_datetime_iso
                || runData.publication_datetime_iso || null;
            const publicationDate = storageMetadata.publication_date
                || runData.publication_date || null;
            const publicationTime = storageMetadata.publication_time
                || runData.publication_time || null;
            const fileIdentifier = storageMetadata.file_identifier
                || runData.file_identifier || null;
            const rawHeaderBlock = runData.raw_header_block || [];

            // versionId canônico: usa runId se já tem o formato cmed_{type}_v_* (gerado pelo browser),
            // caso contrário gera baseado em publicationDatetimeIso ou timestamp
            let versionId;
            if (/^cmed_(site|gov)_v_\d{8}_\d{4}/.test(runId)) {
                versionId = runId; // já é canônico
            } else if (publicationDatetimeIso) {
                const dtStr = publicationDatetimeIso.replace(/[-:T]/g, '').substring(0, 12);
                versionId = `cmed_${catalogType}_v_${dtStr.substring(0, 8)}_${dtStr.substring(8, 12)}`;
            } else {
                // Fallback legado: número sequencial
                let currentVersion = 0;
                try {
                    const vSnap = await db.collection(targetCollection)
                        .orderBy('version', 'desc').limit(1).get();
                    if (!vSnap.empty) currentVersion = vSnap.docs[0].data().version || 0;
                } catch (_) { /* primeira versão */ }
                versionId = `cmed_${catalogType}_v${currentVersion + 1}_${Date.now()}`;
            }

            // Número de versão sequencial (mantido para retrocompatibilidade)
            let currentVersion = 0;
            try {
                const vSnap = await db.collection(targetCollection)
                    .orderBy('version', 'desc').limit(1).get();
                if (!vSnap.empty) currentVersion = vSnap.docs[0].data().version || 0;
            } catch (_) { /* primeira versão */ }
            const newVersion = currentVersion + 1;

            const sourceFile = storageMetadata.source_file || runData.source_file || 'desconhecido.xlsx';
            const rawStoragePath = runData.raw_path || filePath;
            const rawDownloadUrl = runData.raw_download_url || null;

            const versionRef = db.collection(targetCollection).doc(versionId);
            await versionRef.set({
                version_id:               versionId,
                catalog_type:             catalogType,
                status:                   'inactive',
                version:                  newVersion,
                source_file:              sourceFile,
                row_count:                validRows.length,
                etl_run_id:               runId,
                raw_storage_path:         rawStoragePath,
                raw_download_url:         rawDownloadUrl,
                // Metadados ANVISA — chave canônica de versão
                file_identifier:          fileIdentifier,
                publication_date:         publicationDate,
                publication_time:         publicationTime,
                publication_datetime_iso: publicationDatetimeIso,
                raw_header_block:         rawHeaderBlock,
                created_at:               new Date(),
                imported_at:              new Date(),
                activated_at:             null,
                ai_extraction_status:     'pending',
                ai_extraction_progress:   { total: validRows.length, processed: 0, below_threshold: 0 },
                ai_required_count:        aiRequiredCount,
                compound_count:           compoundCount,
            }, { merge: true }); // merge:true para idempotência (reimportação do mesmo runId)
            logger.info(`[ETL CF] Versão ${versionId} (v${newVersion}, ${catalogType}) criada como INATIVA`);

            await runRef.update({ status: 'loading', version_id: versionId, catalog_type: catalogType });

            // ── [3] Load — escreve medicamentos na subcoleção ─────────────
            // Throttle: atualiza etl_runs a cada 2 lotes (evita 1 write a cada ~10s desnecessário)
            let lastReportedLoad = 0;
            const loadProgress = async (p) => {
                if (p.loaded_chunks - lastReportedLoad >= 2 || p.loaded_chunks === p.total_chunks) {
                    lastReportedLoad = p.loaded_chunks;
                    await runRef.update({
                        loaded_chunks: p.loaded_chunks,
                        total_chunks:  p.total_chunks,
                        loaded_count:  p.loaded_count,
                    });
                }
            };
            const totalSaved = await loadToFirestore(validRows, versionId, db, targetCollection, loadProgress);
            await versionRef.update({ row_count: totalSaved });
            logger.info(`[ETL CF] Load: ${totalSaved} medicamentos gravados em ${targetCollection}/${versionId}`);

            // ── [4] Regista em official_table_versions ─────────────────────
            try {
                await db.collection('official_table_versions').add({
                    type: catalogType === 'gov' ? 'cmed_gov' : 'cmed',
                    catalog_type: catalogType,
                    url: rawDownloadUrl || '',
                    storagePath: rawStoragePath,
                    updatedAt: new Date(),
                    version: newVersion,
                    row_count: totalSaved,
                    source_file: sourceFile,
                    etl_run_id: runId,
                    catalog_version_id: versionId,
                    publication_datetime_iso: publicationDatetimeIso,
                });
            } catch (err) {
                logger.warn('[ETL CF] Falha ao registar em official_table_versions (não crítico):', err.message);
            }

            // ── Conclui ───────────────────────────────────────────────────
            await runRef.update({
                status: 'completed',
                saved_count: totalSaved,
                version_id: versionId,
                completed_at: new Date(),
            });

            logger.info(`[ETL CF] Concluído: runId=${runId}, versão=${versionId}, ${totalSaved} docs`);

            // ── Auto-sync medication_profiles (best-effort) ──────────────
            // IMPORTANTE: sync de profiles só ocorre para catálogos PMC (site).
            // Catálogos gov isolados não criam/atualizam medication_profiles.
            if (catalogType === 'gov') {
                logger.info(`[ETL CF] catalogType=gov isolado — auto-sync de profiles DESABILITADO para ${versionId}`);
            } else {
                try {
                    logger.info(`[ETL CF] Disparando auto-sync de medication_profiles para versão ${versionId}…`);
                    const syncResult = await runProfilesSync({
                        versionId,
                        runId: `profsync_auto_${runId}`,
                        triggeredBy: 'auto:onCmedFileUpload',
                    });
                    logger.info(`[ETL CF] Auto-sync OK — ${syncResult.processed} profiles, ${syncResult.groups} grupos`);
                } catch (err) {
                    logger.warn('[ETL CF] Auto-sync de profiles falhou (não bloqueante):', err.message);
                }
            }
            return null;

        } catch (err) {
            logger.error('[ETL CF] Erro fatal:', err);
            await runRef.update({
                status: 'failed',
                error_message: err.message,
                failed_at: new Date(),
            }).catch(() => { });
            return null; // Não relança — evita retry automático em falhas determinísticas
        }
    }
);

// ═══════════════════════════════════════════════════════════════════════════════
// CID-10: Pipeline ETL assíncrono (Storage trigger)
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Transforma um array JSON bruto do CSV DATASUS CID-10 nos campos estruturados.
 *
 * Mapeamento:
 *  SUBCAT     → code (com ponto decimal: 'A000' → 'A00.0')
 *  DESCRICAO  → name
 *  RESTRSEXO  → gender_restriction ('M', 'F' ou null)
 *  CAUSAOBITO → is_death_cause (false se 'N', true se vazio)
 *  CLASSIF    → classification_type ('+', '*' ou null)
 *  search_terms: palavras individuais do nome + nome completo normalizado + código normalizado
 */
function transformCid10Rows(rawJson) {
    const validRows = [];

    for (const row of rawJson) {
        const subcat = (row.SUBCAT || '').trim();
        if (!subcat) continue; // pula linhas sem código

        // Inserir ponto decimal: 'A000' → 'A00.0'
        const code = subcat.length >= 4
            ? subcat.slice(0, 3) + '.' + subcat.slice(3)
            : subcat;

        const name = (row.DESCRICAO || '').trim().toUpperCase();
        if (!name) continue; // pula linhas sem descrição

        // Restrição de sexo: M, F ou null
        const restrsexo = (row.RESTRSEXO || '').trim().toUpperCase();
        const gender_restriction = (restrsexo === 'M' || restrsexo === 'F') ? restrsexo : null;

        // Causa de óbito: false se 'N', true se vazio/outro
        const causaobito = (row.CAUSAOBITO || '').trim().toUpperCase();
        const is_death_cause = causaobito !== 'N';

        // Tipo de classificação: '+', '*' ou null
        const classif = (row.CLASSIF || '').trim();
        const classification_type = (classif === '+' || classif === '*') ? classif : null;

        // Índice de busca — inclui palavras individuais + prefixos (3..8 chars) para suportar
        // array-contains com digitação parcial (ex: "pne" → encontra "pneumonia")
        const search_name = normalizeSearch(name);
        const search_code = normalizeSearch(code);
        const termSet = new Set();
        if (search_name.length >= 2) termSet.add(search_name);            // nome completo normalizado
        name.split(/[\s,\-\/\(\)]+/).forEach(w => {                       // palavras individuais + prefixos
            const nw = normalizeSearch(w);
            if (nw.length >= 3) {
                termSet.add(nw);                                           // palavra completa
                // Prefixos de 3 até min(tamanho, 8) para suportar busca parcial
                const maxLen = Math.min(nw.length, 8);
                for (let len = 3; len < maxLen; len++) {
                    termSet.add(nw.substring(0, len));
                }
            }
        });
        if (search_code.length >= 1) termSet.add(search_code);            // código normalizado (ex: "j181")
        const search_terms = [...termSet];

        validRows.push({
            id: code,
            data: {
                code,
                name,
                gender_restriction,
                is_death_cause,
                classification_type,
                search_terms,
                search_name_index: search_name,
                updated_at: new Date(),
            },
        });
    }

    logger.info(`[CID-10 ETL] Transform: ${validRows.length} válidos / ${rawJson.length - validRows.length} ignorados`);
    return validRows;
}

/**
 * Grava os CID-10 transformados na coleção official_cid10_catalog em lotes de 500.
 * Atualiza etl_runs/{runId} com progresso a cada lote.
 */
async function loadCid10ToFirestore(validRows, db, runRef) {
    const CHUNK = 500;
    let totalSaved = 0;
    const totalChunks = Math.ceil(validRows.length / CHUNK);
    const col = db.collection('official_cid10_catalog');

    for (let i = 0; i < validRows.length; i += CHUNK) {
        const chunk = validRows.slice(i, i + CHUNK);
        const batch = db.batch();

        for (const { id, data } of chunk) {
            batch.set(col.doc(id), data);
        }
        await batch.commit();

        totalSaved += chunk.length;
        const chunkNum = Math.floor(i / CHUNK) + 1;
        logger.info(`[CID-10 ETL] Lote ${chunkNum}/${totalChunks} — ${totalSaved}/${validRows.length}`);

        // Atualiza progresso no etl_runs
        await runRef.update({
            processed: totalSaved,
            total: validRows.length,
            status: 'loading',
        }).catch(() => { });
    }

    return totalSaved;
}

/**
 * onCid10RawUpload — Disparada quando um JSON bruto é enviado para
 * official_data/cid10/raw/{runId}.json.
 *
 * Pipeline: Extract (Storage) → Transform (mapeamento DATASUS) → Load (Firestore) → Register.
 */
exports.onCid10RawUpload = onObjectFinalized(
    {
        timeoutSeconds: 540,
        memory: '1GiB',
        maxInstances: 2,
    },
    async (event) => {
        const filePath = event.data.name;

        // Só processar ficheiros no path esperado
        if (!filePath || !filePath.startsWith('official_data/cid10/raw/') || !filePath.endsWith('.json')) {
            return null;
        }

        const runId = filePath.replace('official_data/cid10/raw/', '').replace('.json', '');
        const db = getFirestore();
        const runRef = db.collection('etl_runs').doc(runId);

        logger.info(`[CID-10 ETL] Iniciando processamento — runId: ${runId}`);

        // Marca como running
        try {
            await runRef.update({ status: 'running', started_at: new Date() });
        } catch (err) {
            logger.warn(`[CID-10 ETL] etl_runs/${runId} não encontrado, criando…`);
            await runRef.set({
                raw_path: filePath,
                status: 'running',
                started_at: new Date(),
            }, { merge: true });
        }

        try {
            // ── [0] Extract: ler JSON bruto do Storage ────────────────────
            const bucket = getStorage().bucket();
            const file = bucket.file(filePath);
            const [contents] = await file.download();
            const rawJson = JSON.parse(contents.toString('utf8'));

            logger.info(`[CID-10 ETL] Raw JSON: ${rawJson.length} linhas`);
            await runRef.update({ status: 'transforming', row_count_raw: rawJson.length });

            // ── [1] Transform: mapeamento DATASUS → campos estruturados ──
            const validRows = transformCid10Rows(rawJson);

            if (validRows.length === 0) {
                logger.warn('[CID-10 ETL] Nenhuma linha válida após transform. Verifique colunas SUBCAT/DESCRICAO.');
                await runRef.update({
                    status: 'failed',
                    error_message: 'Nenhuma linha válida — verifique se o CSV contém as colunas SUBCAT e DESCRICAO.',
                    failed_at: new Date(),
                });
                return null;
            }

            // ── [2] Load: gravar em official_cid10_catalog ───────────────
            await runRef.update({ status: 'loading', total: validRows.length, processed: 0 });
            const totalSaved = await loadCid10ToFirestore(validRows, db, runRef);

            // ── [3] Register: criar entrada em official_table_versions ────
            const runData = (await runRef.get()).data() || {};
            const isReactivation = runData.type === 'cid10_reactivate';

            // Se for reativação: desativar todas as versões anteriores antes de registar a nova
            if (isReactivation) {
                const prevVersions = await db.collection('official_table_versions')
                    .where('type', '==', 'cid_10')
                    .where('is_active', '==', true)
                    .get();
                const batch = db.batch();
                prevVersions.docs.forEach(d => batch.update(d.ref, { is_active: false }));
                if (!prevVersions.empty) await batch.commit();
            }

            await db.collection('official_table_versions').add({
                type: 'cid_10',
                url: runData.raw_download_url || '',
                storagePath: runData.raw_path || filePath,
                updatedAt: new Date(),
                row_count: totalSaved,
                source_file: runData.source_file || 'unknown.csv',
                etl_run_id: runId,
                // Reativações ficam marcadas como ativas automaticamente
                is_active: isReactivation,
            });

            // ── Completar ────────────────────────────────────────────────
            await runRef.update({
                status: 'completed',
                saved_count: totalSaved,
                completed_at: new Date(),
            });

            logger.info(`[CID-10 ETL] Concluído: runId=${runId}, ${totalSaved} códigos gravados em official_cid10_catalog`);
            return null;

        } catch (err) {
            logger.error('[CID-10 ETL] Erro fatal:', err);
            await runRef.update({
                status: 'failed',
                error_message: err.message,
                failed_at: new Date(),
            }).catch(() => { });
            return null;
        }
    }
);

/**
 * reprocessRegex — Reprocessa campos regex em todos os medicamentos de uma versão.
 *
 * Recalcula: form, concentration, substances_detailed, regex_confidence, ai_required,
 * search_terms, search_name_index, e reformata nomes com casing farmacêutico.
 *
 * Chamável via httpsCallable(functions, 'reprocessRegex').
 * Requer SuperAdmin (custom claim isSuperAdmin = true).
 */
exports.reprocessRegex = onCall(
    { timeoutSeconds: 540, memory: '1GiB', region: 'southamerica-east1', cors: ALLOWED_CORS_ORIGINS },
    async (request) => {
        // ── Auth check ─────────────────────────────────────────────────
        if (!request.auth) {
            throw new HttpsError('unauthenticated', 'Autenticação obrigatória.');
        }

        const db = getFirestore();
        const profileSnap = await db.collection('user_profiles').doc(request.auth.uid).get();
        if (!profileSnap.exists || profileSnap.data().isSuperAdmin !== true) {
            throw new HttpsError('permission-denied', 'Apenas SuperAdmins podem reprocessar regex.');
        }

        const {
            versionId,
            runId: clientRunId,
            startOffset = 0,
            filters = {},
            medIds = null,
        } = request.data;

        if (!versionId) {
            throw new HttpsError('invalid-argument', 'versionId é obrigatório.');
        }

        // ── Tracking via etl_runs ──────────────────────────────────────
        const runId = clientRunId || `regex_${Date.now()}`;
        const runRef = db.collection('etl_runs').doc(runId);
        await runRef.set({
            type: 'regex_reprocess',
            version_id: versionId,
            status: 'running',
            total: 0,
            processed: 0,
            updated: 0,
            errors: 0,
            filters: filters,
            start_offset: startOffset,
            started_at: new Date(),
        }, { merge: true });

        logger.info(`[Regex Reprocess] Iniciando para versão: ${versionId}, runId: ${runId}, offset: ${startOffset}, filters: ${JSON.stringify(filters)}`);

        try {
            // ── Lê medicamentos da versão (com filtros opcionais) ───────
            const medsCol = db.collection('catalog_versions').doc(versionId).collection('medications');
            let snap;

            // Firestore query-level filters (single field — evita composite index)
            if (filters.aiRequired === true) {
                snap = await medsCol.where('ai_required', '==', true).get();
            } else if (typeof filters.maxConfidence === 'number') {
                snap = await medsCol.where('regex_confidence', '<', filters.maxConfidence).get();
            } else if (filters.isCompound === true) {
                snap = await medsCol.where('is_compound', '==', true).get();
            } else {
                snap = await medsCol.get();
            }

            if (snap.empty) {
                await runRef.update({ status: 'completed', completed_at: new Date(), processed: 0, total: 0 });
                return { runId, total: 0, processed: 0, updated: 0, errors: 0 };
            }

            // Filtragem in-memory para medIds ou filtros compostos
            let docs = snap.docs;
            if (Array.isArray(medIds) && medIds.length > 0) {
                const idSet = new Set(medIds);
                docs = docs.filter(d => idSet.has(d.id));
            }

            // Aplica startOffset (para retoma)
            if (startOffset > 0 && startOffset < docs.length) {
                docs = docs.slice(startOffset);
            }

            const totalDocs = docs.length;
            let processed = 0;
            let updated = 0;
            let errors = 0;
            let aiRequiredCount = 0;
            let compoundCount = 0;
            const CHUNK = 450;

            await runRef.update({ total: totalDocs + startOffset, processed: startOffset });

            // ── Processa em batches de 450 ─────────────────────────────
            for (let i = 0; i < docs.length; i += CHUNK) {
                // ── Check de cancelamento ──────────────────────────────
                const runSnap = await runRef.get();
                if (runSnap.data()?.cancel_requested === true) {
                    await runRef.update({
                        status: 'cancelled',
                        processed: startOffset + processed,
                        updated,
                        errors,
                        last_processed_offset: startOffset + processed,
                        cancelled_at: new Date(),
                    });
                    logger.info(`[Regex Reprocess] Cancelado pelo utilizador — ${processed}/${totalDocs}`);
                    return { runId, total: totalDocs, processed, updated, errors, cancelled: true };
                }

                const chunk = docs.slice(i, i + CHUNK);
                const batch = db.batch();
                let batchHasWrites = false;

                for (const docSnap of chunk) {
                    try {
                        const medData = docSnap.data();
                        const updatedFields = reprocessRegexFields(medData);

                        // Contagem incremental — evita segundo full-scan após o loop
                        const merged = updatedFields ? { ...medData, ...updatedFields } : medData;
                        if (merged.ai_required) aiRequiredCount++;
                        if (merged.is_compound) compoundCount++;

                        if (updatedFields) {
                            batch.update(docSnap.ref, updatedFields);
                            batchHasWrites = true;
                            updated++;
                        }
                    } catch (err) {
                        logger.warn(`[Regex Reprocess] Erro no doc ${docSnap.id}:`, err.message);
                        errors++;
                    }
                    processed++;
                }

                if (batchHasWrites) {
                    await batch.commit();
                }

                // Atualiza progresso em tempo real para o browser
                await runRef.update({
                    processed: startOffset + processed,
                    updated,
                    errors,
                }).catch(() => { });

                const chunkNum = Math.floor(i / CHUNK) + 1;
                const totalChunks = Math.ceil(docs.length / CHUNK);
                logger.info(`[Regex Reprocess] Lote ${chunkNum}/${totalChunks} — ${processed}/${totalDocs}`);
            }

            // ── Atualiza contadores na versão (calculados durante o loop, sem segundo full-scan) ──
            try {
                await db.collection('catalog_versions').doc(versionId).update({
                    ai_required_count: aiRequiredCount,
                    compound_count: compoundCount,
                    regex_reprocessed_at: new Date(),
                });
            } catch (err) {
                logger.warn('[Regex Reprocess] Falha ao atualizar contadores (não crítico):', err.message);
            }

            // ── Conclui ────────────────────────────────────────────────
            await runRef.update({
                status: 'completed',
                processed: startOffset + processed,
                updated,
                errors,
                last_processed_offset: startOffset + processed,
                completed_at: new Date(),
            });

            const result = { runId, total: totalDocs, processed, updated, errors };
            logger.info(`[Regex Reprocess] Concluído:`, result);
            return result;

        } catch (err) {
            const snap = await runRef.get();
            if (snap.exists && !['failed', 'cancelled'].includes(snap.data().status)) {
                await runRef.update({
                    status: 'failed',
                    error_message: err.message,
                    last_processed_offset: startOffset,
                    failed_at: new Date(),
                }).catch(() => { });
            }
            throw err;
        }
    }
);

// ─── ANTIGRAVITY RESEND DISPATCH ────────────────────────────────────────
exports.antigravitySendEmail = onCall({ secrets: [resendKey], region: 'southamerica-east1', cors: ALLOWED_CORS_ORIGINS }, async (request) => {
    // Validação estrita de Super Admin
    if (!request.auth || !request.auth.token || !request.auth.token.isSuperAdmin) {
        throw new HttpsError('permission-denied', 'Acesso restrito ao Super Administrador.');
    }

    const resend = new Resend(getResendKey());
    const { to, subject, html, templateId } = request.data;

    if (!to || !subject || !html) {
        throw new HttpsError('invalid-argument', 'Destinatário (to), assunto (subject) e conteúdo (html) são obrigatórios.');
    }

    try {
        const response = await resend.emails.send({
            from: 'Sistema <noreply@send.mail.regexmed.com.br>',
            to,
            subject,
            html,
            headers: templateId ? { 'X-Entity-Ref-ID': templateId } : undefined
        });

        if (response.error) {
            throw new Error(response.error.message);
        }

        return { success: true, messageId: response.data?.id };
    } catch (error) {
        logger.error('Erro no disparo Resend via Antigravity:', error);
        throw new HttpsError('internal', error.message);
    }
});

// ─── GESTÃO DE SEGREDOS DE UNIDADE ────────────────────────────────────────────
//
// ═══════════════════════════════════════════════════════════════════════════════
//  TÚNEL PRIVADO DE SEGURANÇA — Cloud Callable Function (onCall)
// ═══════════════════════════════════════════════════════════════════════════════
//
// A função getUnitSecret utiliza `onCall` (Firebase Callable) em vez de `onRequest`.
// Isso cria um **túnel privado autenticado** entre o Client SDK e o Cloud Functions:
//
//  1. O Client SDK (httpsCallable) envia automaticamente o ID Token do usuário
//     no header Authorization — sem configuração manual.
//
//  2. O Firebase desserializa e valida o token ANTES de chamar a função.
//     Se o token for inválido ou expirado, a requisição é rejeitada com 401
//     antes mesmo de chegar ao nosso código.
//
//  3. CORS é resolvido automaticamente pelo SDK — não existe URL pública
//     que possa ser chamada por terceiros via fetch/curl sem token válido.
//
//  4. O objeto `request.auth` contém o UID verificado do usuário — jamais
//     pode ser falsificado pelo cliente.
//
// A coleção `unit_secrets` é invisível para o Client SDK (regra: allow read,write: if false).
// Apenas o Admin SDK (Cloud Functions) consegue ler/escrever nela.
//
// Estrutura de cada documento:
//   unit_secrets/{unitId} → { encryption_key: string, created_at, created_by, rotated_at }
//
// Fluxo seguro:
//   1. SuperAdmin chama provisionUnitSecret para gerar a chave da unidade.
//   2. Após login, o cliente chama getUnitSecret via httpsCallable (túnel privado).
//   3. A chave retornada é armazenada em closure JS (nunca em localStorage/sessionStorage).
//   4. Toda requisição de chave é registrada no Cloud Logging para auditoria LGPD.
//   5. No Hard Timeout (3h), a chave é expurgada da memória e só é restaurada
//      após revalidação via PIN + nova chamada a getUnitSecret.
// ──────────────────────────────────────────────────────────────────────────────

/**
 * getUnitSecret — retorna a chave de criptografia AES-256 da unidade do usuário.
 *
 * Tipo: Callable Function (onCall) — túnel privado autenticado pelo Firebase SDK.
 *
 * Requisitos:
 *   • Usuário autenticado (Firebase Auth — validado automaticamente pelo SDK)
 *   • unitId informado deve constar nas instituições do perfil do usuário
 *
 * Segurança:
 *   • context.auth é injetado e verificado pelo Firebase antes da execução.
 *   • Sem token válido, a requisição nunca chega aqui (401 automático).
 *   • A chave é retornada no campo `secret` — armazenada exclusivamente
 *     em variável volátil (closure JS) no cliente, nunca persistida.
 *
 * Auditoria: cada chamada gera entrada em Cloud Logging com uid para conformidade LGPD.
 */
exports.getUnitSecret = onCall({ region: 'southamerica-east1', cors: ALLOWED_CORS_ORIGINS }, async (request) => {
    // ── Verificação de autenticação ─────────────────────────────────────
    // Em onCall, request.auth é populado automaticamente pelo Firebase SDK.
    // Se o token for inválido/expirado, o SDK rejeita antes de chegar aqui.
    // Esta verificação é uma segunda camada de defesa (defense-in-depth).
    if (!request.auth) {
        throw new HttpsError('unauthenticated', 'Autenticação obrigatória. Faça login novamente.');
    }

    const db = getFirestore();
    const uid = request.auth.uid;
    const unitId = request.data?.unitId;

    if (!unitId || typeof unitId !== 'string') {
        throw new HttpsError('invalid-argument', 'unitId é obrigatório e deve ser uma string.');
    }

    // ── Verificação de pertencimento à unidade ──────────────────────────
    // 1. Verifica se é Super Administrador via Token (Custom Claim)
    const isSuperAdmin = request.auth.token.isSuperAdmin === true;

    // 2. Se não for Super Administrador, valida se pertence à instituição
    if (!isSuperAdmin) {
        const instUserSnap = await db
            .collection(`institutions/${unitId}/users`)
            .doc(uid)
            .get();

        if (!instUserSnap.exists) {
            logger.warn('unit_secret_denied', { uid, unitId, reason: 'user_not_in_institution' });
            throw new HttpsError('permission-denied', 'Acesso negado: o utilizador não pertence à unidade.');
        }
    }

    // ── Buscar o segredo na coleção privada ──────────────────────────────
    // A coleção unit_secrets é protegida por regras Firestore (allow: if false).
    // Somente o Admin SDK (backend) pode acessá-la — nunca o Client SDK.
    const secretSnap = await db.collection('unit_secrets').doc(unitId).get();

    if (!secretSnap.exists) {
        logger.warn('unit_secret_not_found', { uid, unitId });
        throw new HttpsError('not-found', `Chave de criptografia não configurada para a unidade ${unitId}. Contate o Suporte.`);
    }

    const encryptionKey = secretSnap.data().encryption_key;

    // ── Auditoria LGPD ──────────────────────────────────────────────────
    // Registra cada acesso à chave com UID para conformidade legal.
    logger.info('unit_secret_accessed', {
        event: 'QR_KEY_FETCH',
        uid,
        unitId,
        timestamp: new Date().toISOString()
    });

    // ── Resposta: campo `secret` ────────────────────────────────────────
    // Retorna a chave no campo `secret`. O frontend lê `result.data.secret`.
    // A chave é armazenada APENAS em variável volátil (_unitEncryptionKey)
    // no closure do main.js — nunca em localStorage, sessionStorage ou cookie.
    return { secret: encryptionKey };
});

/**
 * provisionUnitSecret — gera e armazena uma chave AES-256 aleatória para uma unidade.
 * Exclusivo de SuperAdmins. Deve ser chamado uma vez por instituição (ou na rotação de chave).
 *
 * ATENÇÃO: rotacionar a chave invalida todos os QR Codes já gerados com a chave anterior.
 */
exports.provisionUnitSecret = onCall({ region: 'southamerica-east1', cors: ALLOWED_CORS_ORIGINS }, async (request) => {
    if (!request.auth) {
        throw new HttpsError('unauthenticated', 'Autenticação obrigatória.');
    }

    const db = getFirestore();
    const uid = request.auth.uid;

    // Somente SuperAdmins podem provisionar segredos
    const userSnap = await db.collection('user_profiles').doc(uid).get();
    if (!userSnap.exists || userSnap.data().isSuperAdmin !== true) {
        throw new HttpsError('permission-denied', 'Apenas Super Admins podem provisionar segredos de unidade.');
    }

    const unitId = request.data?.unitId;
    if (!unitId || typeof unitId !== 'string') {
        throw new HttpsError('invalid-argument', 'unitId é obrigatório.');
    }

    // Verificar se a unidade existe
    const instSnap = await db.collection('institutions').doc(unitId).get();
    if (!instSnap.exists) {
        throw new HttpsError('not-found', `Instituição ${unitId} não encontrada.`);
    }

    // Gerar chave aleatória de 32 bytes (256 bits) em hex (64 caracteres)
    const newKey = crypto.randomBytes(32).toString('hex');

    const existingSnap = await db.collection('unit_secrets').doc(unitId).get();
    const isRotation = existingSnap.exists;

    await db.collection('unit_secrets').doc(unitId).set({
        encryption_key: newKey,
        created_at: isRotation ? existingSnap.data().created_at : FieldValue.serverTimestamp(),
        created_by: isRotation ? existingSnap.data().created_by : uid,
        rotated_at: isRotation ? FieldValue.serverTimestamp() : null,
        rotated_by: isRotation ? uid : null
    });

    logger.info('unit_secret_provisioned', {
        event: isRotation ? 'QR_KEY_ROTATED' : 'QR_KEY_CREATED',
        uid,
        unitId,
        timestamp: new Date().toISOString()
    });

    return {
        success: true,
        message: isRotation
            ? `Chave rotacionada com sucesso para ${unitId}. QR Codes anteriores foram invalidados.`
            : `Chave criada com sucesso para ${unitId}.`
    };
});


// ─── GERAR LAUDO AIH (PDF) ───────────────────────────────────────────────────
// POST /gerarLaudoAIH
// Body: objeto com os campos do laudo (ver generateAIH.js para mapeamento completo)
// Headers: Authorization: Bearer <Firebase ID Token>
// Resposta: application/pdf
exports.gerarLaudoAIH = onRequest(
    { memory: '1GiB', timeoutSeconds: 120, cors: true },
    async (req, res) => {
        if (req.method !== 'POST') {
            return res.status(405).send('Method Not Allowed');
        }

        const authHeader = req.headers.authorization || '';
        if (!authHeader.startsWith('Bearer ')) {
            return res.status(401).json({ error: 'Não autorizado: token ausente.' });
        }

        // Valida o Firebase ID Token
        try {
            const token = authHeader.replace('Bearer ', '');
            await getAuth().verifyIdToken(token);
        } catch (authErr) {
            logger.warn('gerarLaudoAIH: token inválido', authErr);
            return res.status(401).json({ error: 'Token inválido ou expirado.' });
        }

        try {
            const dados = req.body;
            if (!dados || typeof dados !== 'object') {
                return res.status(400).json({ error: 'Body inválido. Envie um objeto JSON.' });
            }

            const pdfBuffer = await gerarPDF(dados);

            const nomeArquivo = `laudo-aih-${dados.pacProntuario || 'paciente'}.pdf`;
            res.set('Content-Type', 'application/pdf');
            res.set('Content-Disposition', `inline; filename="${nomeArquivo}"`);
            res.send(pdfBuffer);
        } catch (err) {
            logger.error('Erro ao gerar PDF AIH:', err);
            res.status(500).json({ error: 'Erro interno ao gerar o PDF.' });
        }
    }
);


// ─── PHASE 4 — DETECT DUPLICATES ─────────────────────────────────────────────
// Callable: detectDuplicates({ versionId })
// Finds medications with identical (name+concentration+form+manufacturer) keys,
// groups them, and writes duplicate_groups subcollection + summary.
exports.detectDuplicates = onCall(
    { timeoutSeconds: 540, memory: '1GiB', region: 'southamerica-east1', cors: ALLOWED_CORS_ORIGINS },
    async (request) => {
        // ── Auth check ─────────────────────────────────────────────────
        if (!request.auth) {
            throw new HttpsError('unauthenticated', 'Autenticação obrigatória.');
        }

        const db = getFirestore();
        const profileSnap = await db.collection('user_profiles').doc(request.auth.uid).get();
        if (!profileSnap.exists || profileSnap.data().isSuperAdmin !== true) {
            throw new HttpsError('permission-denied', 'Apenas SuperAdmins podem detectar duplicatas.');
        }

        const { versionId } = request.data;
        if (!versionId) {
            throw new HttpsError('invalid-argument', 'versionId é obrigatório.');
        }

        // ── Simple stable hash: combines djb2 hash + positional char-code sum ──
        function stableId(key) {
            let hash = 0;
            for (let i = 0; i < key.length; i++) {
                hash = ((hash << 5) - hash + key.charCodeAt(i)) >>> 0;
            }
            let sum = 0;
            for (let i = 0; i < key.length; i++) {
                sum += key.charCodeAt(i) * (i + 1);
            }
            return (hash.toString(16).padStart(8, '0') + sum.toString(16).padStart(12, '0')).slice(0, 20);
        }

        const runId = `dup_${Date.now()}`;
        const runRef = db.collection('etl_runs').doc(runId);
        await runRef.set({
            type: 'detect_duplicates',
            version_id: versionId,
            status: 'running',
            started_at: new Date(),
        });

        logger.info(`[DetectDuplicates] Iniciando para versão: ${versionId}, runId: ${runId}`);

        try {
            // 1. Fetch all medications
            const medsCol = db.collection('catalog_versions').doc(versionId).collection('medications');
            const snap = await medsCol.get();

            if (snap.empty) {
                await runRef.update({ status: 'completed', completed_at: new Date(), total_groups: 0, total_affected_meds: 0 });
                return { runId, totalGroups: 0, totalAffectedMeds: 0, versionId };
            }

            // 2. Compute duplicate key per medication and group
            const groups = new Map(); // key -> [{ id, name }]

            for (const docSnap of snap.docs) {
                const d = docSnap.data();
                const dupKey = [
                    normalizeSearch(d.name || ''),
                    normalizeSearch(d.concentration || ''),
                    normalizeSearch(d.form || ''),
                    normalizeSearch(d.manufacturer || ''),
                ].join('_');

                if (!groups.has(dupKey)) {
                    groups.set(dupKey, []);
                }
                groups.get(dupKey).push({ id: docSnap.id, name: d.name || '' });
            }

            // 3. Filter to groups with >1 member
            const dupGroups = [];
            for (const [key, members] of groups.entries()) {
                if (members.length > 1) {
                    dupGroups.push({ key, members });
                }
            }

            const totalGroups = dupGroups.length;
            const totalAffectedMeds = dupGroups.reduce((acc, g) => acc + g.members.length, 0);
            const now = new Date();

            // 4. Write duplicate_groups subcollection + update each affected medication
            const dupGroupsCol = db.collection('catalog_versions').doc(versionId).collection('duplicate_groups');
            const CHUNK = 400;

            for (let i = 0; i < dupGroups.length; i += CHUNK) {
                const chunk = dupGroups.slice(i, i + CHUNK);
                const batch = db.batch();

                for (const { key, members } of chunk) {
                    const groupId = stableId(key);
                    const groupRef = dupGroupsCol.doc(groupId);

                    batch.set(groupRef, {
                        key,
                        medication_ids: members.map(m => m.id),
                        medication_names: members.map(m => m.name),
                        count: members.length,
                        status: 'pending',
                        detected_at: now,
                        resolved_at: null,
                        resolved_by: null,
                    });

                    // Update each duplicate medication with its group ID
                    for (const { id } of members) {
                        const medRef = medsCol.doc(id);
                        batch.update(medRef, { duplicate_group_id: groupId });
                    }
                }

                await batch.commit();
            }

            // 5. Write summary to version doc
            const versionRef = db.collection('catalog_versions').doc(versionId);
            await versionRef.update({
                duplicate_count: totalGroups,
                duplicates_detected_at: now,
            });

            // 6. Finalize etl_run
            await runRef.update({
                status: 'completed',
                total_groups: totalGroups,
                total_affected_meds: totalAffectedMeds,
                completed_at: now,
            });

            logger.info(`[DetectDuplicates] Concluído — ${totalGroups} grupos, ${totalAffectedMeds} medicamentos afetados.`);
            return { runId, totalGroups, totalAffectedMeds, versionId };

        } catch (err) {
            logger.error('[DetectDuplicates] Erro:', err);
            await runRef.update({ status: 'error', error: err.message, completed_at: new Date() });
            throw new HttpsError('internal', `Erro ao detectar duplicatas: ${err.message}`);
        }
    }
);


// ─── PHASE 5 — MARK DISCONTINUED ─────────────────────────────────────────────
// Callable: markDiscontinued({ newVersionId, oldVersionId })
// Compares two catalog versions; medications in oldVersion absent from newVersion
// are marked is_discontinued=true. Medications new in newVersion get is_new=true.
exports.markDiscontinued = onCall(
    { timeoutSeconds: 540, memory: '1GiB', region: 'southamerica-east1', cors: ALLOWED_CORS_ORIGINS },
    async (request) => {
        // ── Auth check ─────────────────────────────────────────────────
        if (!request.auth) {
            throw new HttpsError('unauthenticated', 'Autenticação obrigatória.');
        }

        const db = getFirestore();
        const profileSnap = await db.collection('user_profiles').doc(request.auth.uid).get();
        if (!profileSnap.exists || profileSnap.data().isSuperAdmin !== true) {
            throw new HttpsError('permission-denied', 'Apenas SuperAdmins podem marcar medicamentos descontinuados.');
        }

        const { newVersionId, oldVersionId } = request.data;
        if (!newVersionId || !oldVersionId) {
            throw new HttpsError('invalid-argument', 'newVersionId e oldVersionId são obrigatórios.');
        }
        if (newVersionId === oldVersionId) {
            throw new HttpsError('invalid-argument', 'newVersionId e oldVersionId não podem ser iguais.');
        }

        const runId = `discontinued_${Date.now()}`;
        const runRef = db.collection('etl_runs').doc(runId);
        await runRef.set({
            type: 'mark_discontinued',
            new_version_id: newVersionId,
            old_version_id: oldVersionId,
            status: 'running',
            started_at: new Date(),
        });

        logger.info(`[MarkDiscontinued] Iniciando — newVersionId: ${newVersionId}, oldVersionId: ${oldVersionId}, runId: ${runId}`);

        try {
            const newMedsCol = db.collection('catalog_versions').doc(newVersionId).collection('medications');
            const oldMedsCol = db.collection('catalog_versions').doc(oldVersionId).collection('medications');

            // 1. Fetch all IDs from new version
            const newSnap = await newMedsCol.get();
            const newIdSet = new Set(newSnap.docs.map(d => d.id));

            // 2. Fetch all medications from old version
            const oldSnap = await oldMedsCol.get();

            // 3. Classify and mark discontinued: present in old, absent in new
            let discontinuedCount = 0;
            let newCount = 0;
            const now = new Date();
            const CHUNK = 400;

            const discontinuedDocs = oldSnap.docs.filter(d => !newIdSet.has(d.id));
            for (let i = 0; i < discontinuedDocs.length; i += CHUNK) {
                const chunk = discontinuedDocs.slice(i, i + CHUNK);
                const batch = db.batch();
                for (const docSnap of chunk) {
                    batch.update(docSnap.ref, {
                        is_discontinued: true,
                        discontinued_at: now,
                        discontinued_in_version: newVersionId,
                    });
                }
                await batch.commit();
                discontinuedCount += chunk.length;
            }

            // 4. Mark new: present in new, absent in old
            const oldIdSet = new Set(oldSnap.docs.map(d => d.id));
            const newDocs = newSnap.docs.filter(d => !oldIdSet.has(d.id));
            for (let i = 0; i < newDocs.length; i += CHUNK) {
                const chunk = newDocs.slice(i, i + CHUNK);
                const batch = db.batch();
                for (const docSnap of chunk) {
                    batch.update(docSnap.ref, {
                        is_new: true,
                        introduced_in_version: newVersionId,
                    });
                }
                await batch.commit();
                newCount += chunk.length;
            }

            // 5. Write summary to both version docs
            await Promise.all([
                db.collection('catalog_versions').doc(newVersionId).update({
                    new_count: newCount,
                    discontinued_count: discontinuedCount,
                    compared_with: oldVersionId,
                    compared_at: now,
                }),
                db.collection('catalog_versions').doc(oldVersionId).update({
                    discontinued_count: discontinuedCount,
                    new_count: newCount,
                    compared_with: newVersionId,
                    compared_at: now,
                }),
            ]);

            // 6. Finalize etl_run
            await runRef.update({
                status: 'completed',
                discontinued_count: discontinuedCount,
                new_count: newCount,
                completed_at: now,
            });

            logger.info(`[MarkDiscontinued] Concluído — ${discontinuedCount} descontinuados, ${newCount} novos.`);
            return { runId, discontinuedCount, newCount, newVersionId, oldVersionId };

        } catch (err) {
            logger.error('[MarkDiscontinued] Erro:', err);
            await runRef.update({ status: 'error', error: err.message, completed_at: new Date() });
            throw new HttpsError('internal', `Erro ao marcar descontinuados: ${err.message}`);
        }
    }
);

// ─────────────────────────────────────────────────────────────────────────────
// MEDICATION PROFILES — camada de enriquecimento clínico (v2)
// ─────────────────────────────────────────────────────────────────────────────
// Posologias das bulas com IA (saída estruturada): só Super Admin, só texto público de bula. Ver functions/posologiaIA.js.
exports.interpretarPosologiasIA = onCall({ secrets: [posologiaGeminiKey], region: 'southamerica-east1', cors: ALLOWED_CORS_ORIGINS, memory: '512MiB', timeoutSeconds: 120 }, async (request) => {
    if (!request.auth) throw new HttpsError('unauthenticated', 'Autenticação obrigatória.');
    const db = getFirestore();
    const perfil = await db.collection('user_profiles').doc(request.auth.uid).get();
    if (!perfil.exists || perfil.data().isSuperAdmin !== true) throw new HttpsError('permission-denied', 'Apenas Super Admin pode usar a IA nas posologias das bulas.');
    const pedido = posologiaIA.validarPedido(request.data);
    if (pedido.erro) throw new HttpsError('invalid-argument', pedido.erro);
    const settings = await posologiaGetAiSettings(db);
    const cfg = settings.providers?.gemini;
    if (!cfg || cfg.enabled === false) throw new HttpsError('failed-precondition', 'O provedor Gemini não está habilitado.');
    const chave = process.env.GEMINI_API_KEY || process.env.GOOGLE_AI_API_KEY || posologiaGeminiKey.value();
    try {
        const r = await posologiaIA.interpretarTrechos({ ...pedido, model: cfg.model, chamar: (a) => posologiaIA.chamarGemini({ ...a, chave }) });
        return { itens: r.itens, tokens_in: r.tokens_in, tokens_out: r.tokens_out, modelo: cfg.model || '' };
    } catch (e) {
        logger.error('interpretarPosologiasIA falhou', e?.message);
        throw new HttpsError('internal', 'A IA não respondeu: ' + String(e?.message || e).slice(0, 160));
    }
});
// Protocolos do Ministério da Saúde (gov.br): lista e baixa PDFs para o leitor de protocolos. Só Super Admin; ver functions/protocolosGov.js.
const protocolosGov = require('./protocolosGov');
async function exigirSuperAdminProtocolos(request) {
    if (!request.auth) throw new HttpsError('unauthenticated', 'Autenticação obrigatória.');
    const perfil = await getFirestore().collection('user_profiles').doc(request.auth.uid).get();
    if (!perfil.exists || perfil.data().isSuperAdmin !== true) throw new HttpsError('permission-denied', 'Apenas Super Admin.');
}
exports.listarProtocolosGov = onCall({ region: 'southamerica-east1', cors: ALLOWED_CORS_ORIGINS, memory: '256MiB', timeoutSeconds: 120 }, async (request) => {
    await exigirSuperAdminProtocolos(request);
    try { return await protocolosGov.listar({ letra: request.data?.letra }); }
    catch (e) { throw new HttpsError(e instanceof protocolosGov.Bloqueio ? 'unavailable' : 'internal', String(e?.message || e).slice(0, 200)); }
});
exports.baixarProtocoloGov = onCall({ region: 'southamerica-east1', cors: ALLOWED_CORS_ORIGINS, memory: '512MiB', timeoutSeconds: 120 }, async (request) => {
    await exigirSuperAdminProtocolos(request);
    try { return await protocolosGov.baixar({ url: request.data?.url }); }
    catch (e) { throw new HttpsError(e instanceof protocolosGov.Bloqueio ? 'unavailable' : 'invalid-argument', String(e?.message || e).slice(0, 200)); }
});
exports.syncMedicationProfiles  = syncMedicationProfiles;
exports.enrichMedicationProfile = enrichMedicationProfile;
exports.enrichBatch             = enrichBatch;
exports.saveAiSuggestions       = saveAiSuggestions;
exports.onBulaUpload            = onBulaUpload;
exports.extractBulaFromBulasMed = extractBulaFromBulasMed;
exports.reparseCmedPresentations = reparseCmedPresentations;
exports.markUnknownTokenResolved = markUnknownTokenResolved;
exports.fetchBulaAnvisa          = fetchBulaAnvisa;

// ─────────────────────────────────────────────────────────────────────────────
// SEGURANÇA — Exceções de alto risco (medication_safety_overrides)
// ─────────────────────────────────────────────────────────────────────────────

/**
 * applySafetyOverride — cria ou atualiza uma exceção de segurança para um profile.
 *
 * Parâmetros:
 *   medId               {string}  ID do medication_profile
 *   is_high_alert_override {boolean} true = forçar alto risco; false = remover marcação
 *   reason              {string}  Justificativa obrigatória (min 10 chars)
 *
 * Efeitos:
 *   1. Cria/atualiza `medication_safety_overrides/{medId}` com auditoria.
 *   2. Atualiza `medication_profiles/{medId}`:
 *        cmed.is_high_alert = is_high_alert_override
 *        safety_override = { active: true, is_high_alert: ..., reason: ..., by, at }
 */
exports.applySafetyOverride = onCall(
    { region: 'southamerica-east1', cors: ALLOWED_CORS_ORIGINS },
    async (request) => {
        if (!request.auth) {
            throw new HttpsError('unauthenticated', 'Autenticação necessária.');
        }

        const { medId, is_high_alert_override, reason } = request.data || {};

        if (!medId || typeof medId !== 'string') {
            throw new HttpsError('invalid-argument', 'medId obrigatório.');
        }
        if (typeof is_high_alert_override !== 'boolean') {
            throw new HttpsError('invalid-argument', 'is_high_alert_override deve ser boolean.');
        }
        if (!reason || typeof reason !== 'string' || reason.trim().length < 10) {
            throw new HttpsError('invalid-argument', 'reason deve ter pelo menos 10 caracteres.');
        }

        const db         = getFirestore();
        const FieldValue = require('firebase-admin/firestore').FieldValue;
        const userUid    = request.auth.uid;
        const userName   = request.auth.token?.name || request.auth.token?.email || userUid;

        // Verifica se é SuperAdmin (lê user_profiles)
        const profileSnap = await db.collection('user_profiles').doc(userUid).get();
        if (!profileSnap.exists || profileSnap.data()?.isSuperAdmin !== true) {
            throw new HttpsError('permission-denied', 'Apenas SuperAdmins podem criar exceções de segurança.');
        }

        // Verifica se o profile existe
        const profileRef = db.collection('medication_profiles').doc(medId);
        const profileDoc = await profileRef.get();
        if (!profileDoc.exists) {
            throw new HttpsError('not-found', `Profile ${medId} não encontrado.`);
        }

        const now = new Date();
        const overrideRef = db.collection('medication_safety_overrides').doc(medId);

        const overrideData = {
            med_id:                medId,
            is_high_alert_override,
            reason:                reason.trim(),
            created_by_uid:        userUid,
            created_by_name:       userName,
            created_at:            FieldValue.serverTimestamp(),
            updated_at:            FieldValue.serverTimestamp(),
            history: FieldValue.arrayUnion({
                action:              is_high_alert_override ? 'mark_high_alert' : 'remove_high_alert',
                reason:              reason.trim(),
                by_uid:              userUid,
                by_name:             userName,
                at:                  now,
            }),
        };

        const profileUpdate = {
            'cmed.is_high_alert': is_high_alert_override,
            'safety_override': {
                active:        true,
                is_high_alert: is_high_alert_override,
                reason:        reason.trim(),
                by_uid:        userUid,
                by_name:       userName,
                at:            FieldValue.serverTimestamp(),
            },
            updated_at: FieldValue.serverTimestamp(),
        };

        const batch = db.batch();
        batch.set(overrideRef, overrideData, { merge: true });
        batch.update(profileRef, profileUpdate);
        await batch.commit();

        logger.info(`[SafetyOverride] ${userUid} → ${medId}: is_high_alert=${is_high_alert_override}`);

        return {
            success: true,
            medId,
            is_high_alert_override,
        };
    }
);

// ─── updateDcbData ────────────────────────────────────────────────────────────
/**
 * Callable CF — atualiza a coleção `substances/` com entradas DCB fornecidas pelo front.
 *
 * Payload: {
 *   entries: Array<{ code: string, name: string }>,
 *   force?: boolean   — se true, sobrescreve inclusive source:'manual'
 * }
 *
 * Retorna: { processed, created, updated, skipped }
 */
exports.updateDcbData = onCall(
    { region: 'southamerica-east1', cors: ALLOWED_CORS_ORIGINS },
    async (request) => {
        if (!request.auth) {
            throw new HttpsError('unauthenticated', 'Autenticação necessária.');
        }

        const db  = getFirestore();
        const uid = request.auth.uid;

        // Verifica Super Admin
        const userSnap = await db.collection('user_profiles').doc(uid).get();
        if (!userSnap.exists || userSnap.data().isSuperAdmin !== true) {
            throw new HttpsError('permission-denied', 'Apenas Super Admins podem atualizar o DCB.');
        }

        const { entries, force = false } = request.data || {};

        if (!Array.isArray(entries) || entries.length === 0) {
            throw new HttpsError('invalid-argument', 'entries deve ser um array não vazio.');
        }

        // Importa helpers de transformação (já carregados no módulo)
        const { normalizeSearch, checkIsmpHighAlert } = require('./cmedTransform.js');

        const BATCH_SIZE = 400;
        let created = 0, updated = 0, skipped = 0;

        for (let i = 0; i < entries.length; i += BATCH_SIZE) {
            const chunk = entries.slice(i, i + BATCH_SIZE);
            const batch = db.batch();

            for (const entry of chunk) {
                const code = String(entry.code ?? '').trim().replace(/^0+/, '').padStart(4, '0');
                const name = String(entry.name ?? '').trim();
                if (!code || !name) { skipped++; continue; }

                const substanceId  = `dcb_${code}`;
                const substanceRef = db.collection('substances').doc(substanceId);

                // Lê o doc atual para decidir se atualiza ou pula
                const existing = await substanceRef.get();

                if (existing.exists && existing.data().source === 'manual' && !force) {
                    skipped++;
                    continue;
                }

                const ismpResult = checkIsmpHighAlert({ name }) || {};

                const nameNorm = normalizeSearch(name);

                const payload = {
                    dcb_code:             code,
                    name_canonical:       name,
                    name_lower:           nameNorm,
                    is_high_alert:        ismpResult.matched       ?? false,
                    high_alert_rule_ids:  ismpResult.matched_rules ?? [],
                    is_compound:          /\s\+\s/.test(name),
                    source:               existing.exists ? (existing.data().source ?? 'dcb') : 'dcb',
                    source_confidence:    1.0,
                    updated_at:           FieldValue.serverTimestamp(),
                };

                if (!existing.exists) {
                    payload.created_at    = FieldValue.serverTimestamp();
                    payload.aliases       = [name.toUpperCase()];
                    payload.composition   = [];
                    payload.atc_code      = null;
                    payload.edit_history  = [];
                    created++;
                } else {
                    // Adiciona o nome atual como alias se ainda não estiver
                    payload.aliases = FieldValue.arrayUnion(name.toUpperCase());
                    updated++;
                }

                batch.set(substanceRef, payload, { merge: true });
            }

            await batch.commit();
        }

        const processed = created + updated + skipped;
        logger.info(`[updateDcbData] uid=${uid} — ${processed} processadas, ${created} criadas, ${updated} atualizadas, ${skipped} ignoradas`);

        return { processed, created, updated, skipped };
    }
);

// ─────────────────────────────────────────────────────────────────────────────
// Receita com QR — Fase 2: emissão dos documentos de uma prescrição
// Registra cada documento (um por receituário) em `receita_documentos/{doc_id}` (coleção só do servidor)
// e devolve doc_id, código curto, hash e validade para o cliente imprimir o QR. Ver docs/receita-qrcode-validacao.md.
// Idempotente: reimprimir a mesma prescrição com o mesmo conteúdo devolve os mesmos códigos.
// ─────────────────────────────────────────────────────────────────────────────
const receitaDocs = require("./receitaDocs.js");

exports.emitirDocumentosReceita = onCall({ region: 'southamerica-east1', cors: ALLOWED_CORS_ORIGINS }, async (request) => {
    if (!request.auth) throw new HttpsError('unauthenticated', 'Autenticação obrigatória. Faça login novamente.');
    const data = request.data || {};
    const problems = receitaDocs.validateEmissionRequest(data);
    if (problems.length) throw new HttpsError('invalid-argument', problems[0]);

    const db = getFirestore();
    const uid = request.auth.uid;
    const institutionId = String(data.institutionId);

    // Vínculo com a instituição (Super Admin dispensa), como em getUnitSecret
    if (request.auth.token.isSuperAdmin !== true) {
        const member = await db.collection(`institutions/${institutionId}/users`).doc(uid).get();
        if (!member.exists) {
            logger.warn('emitir_receita_denied', { uid, institutionId });
            throw new HttpsError('permission-denied', 'Acesso negado: o utilizador não pertence à unidade.');
        }
    }

    const instSnap = await db.collection('institutions').doc(institutionId).get();
    const validityConfig = instSnap.exists ? (instSnap.data().receita_validade || {}) : {};
    const emitente = {
        nome: String(data.emitente?.nome || '').slice(0, 120),
        conselho: String(data.emitente?.conselho || '').slice(0, 20),
        numero: String(data.emitente?.numero || '').slice(0, 20),
        uf: String(data.emitente?.uf || '').slice(0, 2),
    };
    const iniciais = receitaDocs.patientInitials(data.paciente?.nome);
    const identificacao = receitaDocs.normalizeIdentification(data.paciente || {});
    const prescricaoId = String(data.prescricaoId).slice(0, 80);
    const year = new Date().getFullYear();
    const out = [];

    for (const d of data.documentos) {
        const itens = d.itens.map(receitaDocs.sanitizeSummary);
        const content = receitaDocs.canonicalContent({ grupo: d.grupo, itens, emitente, iniciais });
        const hash = receitaDocs.sha256Hex(content);
        const chave = receitaDocs.sha256Hex(`${institutionId}|${prescricaoId}|${d.grupo}|${hash}`);

        // Reaproveita só documento ainda válido: cancelado, substituído ou expirado ⇒ emite um novo
        const existing = await db.collection('receita_documentos').where('chave', '==', chave).limit(10).get();
        const reusable = existing.docs.find(x => receitaDocs.effectiveStatus(x.data()) === 'valida');
        if (reusable) {
            const doc = reusable;
            const x = doc.data();
            await doc.ref.update({ impressoes: FieldValue.increment(1) });
            out.push({ ref: d.ref || d.grupo, grupo: d.grupo, doc_id: doc.id, codigoCurto: x.codigoCurto, hash8: x.hash.slice(0, 8), url: receitaDocs.verificationUrl(doc.id), assinatura: receitaDocs.signatureInfo(x), validoAte: x.validoAte.toDate().toISOString(), numero: x.numero });
            continue;
        }

        const now = new Date();
        const validoAte = receitaDocs.computeValidoAte(now, d.grupo, validityConfig);
        const docId = receitaDocs.makeDocId();
        const codigoCurto = receitaDocs.makeShortCode();
        const counterRef = db.collection('receita_contadores').doc(`${institutionId}_${year}`);
        const numero = await db.runTransaction(async (tx) => {
            const snap = await tx.get(counterRef);
            const next = (snap.exists ? snap.data().ultimo : 0) + 1;
            tx.set(counterRef, { ultimo: next, institutionId, year }, { merge: true });
            return next;
        });

        await db.collection('receita_documentos').doc(docId).set({
            status: 'valida',
            assinatura: receitaDocs.SIGNATURE_NONE,
            grupo: d.grupo,
            chave, hash, codigoCurto, numero,
            emitidoEm: FieldValue.serverTimestamp(),
            validoAte,
            prescricaoId, instituicaoId: institutionId, emitidoPor: uid,
            pacienteId: String(data.paciente?.id || '').slice(0, 80),
            identificacao,
            resumo: { itens, emitente, unidade: instSnap.exists ? String(instSnap.data().name || instSnap.data().nome || '') : '', pacienteIniciais: iniciais },
            impressoes: 1,
            dispensacoes: [],
        });
        // Fase 4: versões anteriores do mesmo grupo desta prescrição passam a "substituída" (outros grupos não são tocados)
        const previous = await db.collection('receita_documentos')
            .where('prescricaoId', '==', prescricaoId).where('grupo', '==', d.grupo).where('status', '==', 'valida').get();
        const toReplace = receitaDocs.planSupersede(
            previous.docs.filter(x => x.data().instituicaoId === institutionId).map(x => ({ id: x.id, grupo: x.data().grupo, status: x.data().status })),
            { id: docId, grupo: d.grupo });
        if (toReplace.length) {
            const batch = db.batch();
            toReplace.forEach(id => batch.update(db.collection('receita_documentos').doc(id), { status: 'substituida', substituidoPor: docId, substituidoEm: FieldValue.serverTimestamp() }));
            await batch.commit();
        }
        out.push({ ref: d.ref || d.grupo, grupo: d.grupo, doc_id: docId, codigoCurto, hash8: hash.slice(0, 8), url: receitaDocs.verificationUrl(docId), assinatura: receitaDocs.signatureInfo({}), validoAte: validoAte.toISOString(), numero, substituidos: toReplace.length });
    }
    return { documentos: out };
});

// ─────────────────────────────────────────────────────────────────────────────
// Receita com QR — Fase 4: cancelar os documentos de uma prescrição (só o médico que emitiu, com motivo)
// O motivo fica no registro (auditoria) e NÃO aparece na página pública. Idempotente.
// ─────────────────────────────────────────────────────────────────────────────
exports.cancelarDocumentosReceita = onCall({ region: 'southamerica-east1', cors: ALLOWED_CORS_ORIGINS }, async (request) => {
    if (!request.auth) throw new HttpsError('unauthenticated', 'Autenticação obrigatória. Faça login novamente.');
    const data = request.data || {};
    const problems = receitaDocs.validateCancelRequest(data);
    if (problems.length) throw new HttpsError('invalid-argument', problems[0]);

    const db = getFirestore();
    const uid = request.auth.uid;
    const institutionId = String(data.institutionId);
    const prescricaoId = String(data.prescricaoId).slice(0, 80);
    const motivo = String(data.motivo).replace(/\s+/g, ' ').trim().slice(0, receitaDocs.CANCEL_REASON_MAX);

    if (request.auth.token.isSuperAdmin !== true) {
        const member = await db.collection(`institutions/${institutionId}/users`).doc(uid).get();
        if (!member.exists) throw new HttpsError('permission-denied', 'Acesso negado: o utilizador não pertence à unidade.');
    }

    const snap = await db.collection('receita_documentos').where('prescricaoId', '==', prescricaoId).get();
    const mine = snap.docs.filter(x => x.data().instituicaoId === institutionId);
    if (!mine.length) throw new HttpsError('not-found', 'Nenhum documento com QR foi encontrado para esta receita.');

    const plan = receitaDocs.planCancel(mine.map(x => ({ id: x.id, emitidoPor: x.data().emitidoPor, status: x.data().status })), uid);
    if (!plan.cancelar.length && !plan.jaCancelados.length && plan.negados.length) {
        logger.warn('cancelar_receita_negado', { uid, institutionId, prescricaoId });
        throw new HttpsError('permission-denied', 'Só o médico que emitiu o documento pode cancelá-lo.');
    }
    if (plan.cancelar.length) {
        const batch = db.batch();
        plan.cancelar.forEach(id => batch.update(db.collection('receita_documentos').doc(id), {
            status: 'cancelada', canceladoEm: FieldValue.serverTimestamp(), canceladoPor: uid, motivoCancelamento: motivo,
        }));
        await batch.commit();
    }
    return { cancelados: plan.cancelar.length, jaCancelados: plan.jaCancelados.length, ignorados: plan.ignorados.length, negados: plan.negados.length };
});

// ─────────────────────────────────────────────────────────────────────────────
// Receita com QR — Fase 3: verificação pública (GET /api/verificarReceita?id=... | ?codigo=...)
// Resposta mínima (autenticidade + resumo conferível); inexistente/inválido devolve sempre a mesma resposta (sem
// permitir enumeração); limite de consultas por IP; cada consulta é contada no documento (auditoria).
// Nunca devolve CPF, endereço, CID, posologia nem ids internos (lista fechada em receitaDocs.toPublicView).
// ─────────────────────────────────────────────────────────────────────────────
exports.verificarReceita = onRequest({ region: 'southamerica-east1', invoker: 'public', cors: false }, async (req, res) => {
    res.set('Cache-Control', 'no-store');
    res.set('X-Content-Type-Options', 'nosniff');
    res.set('Referrer-Policy', 'no-referrer');
    if (req.method !== 'GET') { res.status(405).json({ error: 'Método não permitido.' }); return; }

    const db = getFirestore();
    try {
        // Limite por IP (janela de 1 minuto), em transação
        const ipHash = receitaDocs.sha256Hex(receitaDocs.clientIp(req)).slice(0, 24);
        const bucketRef = db.collection('receita_consultas_ip').doc(`${ipHash}_${receitaDocs.minuteBucket()}`);
        const allowed = await db.runTransaction(async (tx) => {
            const snap = await tx.get(bucketRef);
            const n = (snap.exists ? snap.data().n : 0) + 1;
            tx.set(bucketRef, { n, ate: new Date(Date.now() + 10 * 60 * 1000) });
            return n <= receitaDocs.RATE_LIMIT_PER_MINUTE;
        });
        if (!allowed) { res.status(429).json({ error: 'Muitas consultas. Aguarde um minuto e tente de novo.' }); return; }

        let snapDoc = null;
        const id = String(req.query.id || '');
        const codigo = receitaDocs.normalizeShortCode(req.query.codigo);
        if (receitaDocs.isValidDocId(id)) {
            const s = await db.collection('receita_documentos').doc(id).get();
            if (s.exists) snapDoc = s;
        } else if (codigo) {
            const q = await db.collection('receita_documentos').where('codigoCurto', '==', codigo).limit(1).get();
            if (!q.empty) snapDoc = q.docs[0];
        }
        if (!snapDoc) { res.status(404).json({ found: false }); return; }

        await snapDoc.ref.update({ consultas: FieldValue.increment(1), ultimaConsultaEm: FieldValue.serverTimestamp() }).catch(() => {});
        res.status(200).json(receitaDocs.toPublicView(snapDoc.data()));
    } catch (err) {
        logger.error('verificarReceita falhou', { message: err.message });
        res.status(500).json({ error: 'Não foi possível verificar agora. Tente novamente.' });
    }
});

// Conferir o PDF recebido (página /v): POST ?id=|?codigo= com o PDF no corpo. Compara o SHA-256 com o do PDF assinado e
// verificado guardado no documento; o arquivo é processado em memória e descartado. Resposta mínima, sem hash esperado.
exports.conferirPdfReceita = onRequest({ region: 'southamerica-east1', invoker: 'public', cors: false, memory: '256MiB' }, async (req, res) => {
    res.set('Cache-Control', 'no-store');
    res.set('X-Content-Type-Options', 'nosniff');
    res.set('Referrer-Policy', 'no-referrer');
    if (req.method !== 'POST') { res.status(405).json({ error: 'Método não permitido.' }); return; }
    const body = req.rawBody;
    if (!body || !body.length) { res.status(400).json({ error: 'Envie o arquivo PDF.' }); return; }
    if (body.length > 5 * 1024 * 1024) { res.status(413).json({ error: 'Arquivo maior que 5 MB.' }); return; }
    if (body.subarray(0, 5).toString('latin1') !== '%PDF-') { res.status(400).json({ error: 'O arquivo não é um PDF.' }); return; }

    const db = getFirestore();
    try {
        const ipHash = receitaDocs.sha256Hex(receitaDocs.clientIp(req)).slice(0, 24);
        const bucketRef = db.collection('receita_consultas_ip').doc(`conf_${ipHash}_${receitaDocs.minuteBucket()}`);
        const allowed = await db.runTransaction(async (tx) => {
            const snap = await tx.get(bucketRef);
            const n = (snap.exists ? snap.data().n : 0) + 1;
            tx.set(bucketRef, { n, ate: new Date(Date.now() + 10 * 60 * 1000) });
            return n <= receitaDocs.RATE_LIMIT_PER_MINUTE;
        });
        if (!allowed) { res.status(429).json({ error: 'Muitas consultas. Aguarde um minuto e tente de novo.' }); return; }

        let snapDoc = null;
        const id = String(req.query.id || '');
        const codigo = receitaDocs.normalizeShortCode(req.query.codigo);
        if (receitaDocs.isValidDocId(id)) {
            const sn = await db.collection('receita_documentos').doc(id).get();
            if (sn.exists) snapDoc = sn;
        } else if (codigo) {
            const q = await db.collection('receita_documentos').where('codigoCurto', '==', codigo).limit(1).get();
            if (!q.empty) snapDoc = q.docs[0];
        }
        if (!snapDoc) { res.status(404).json({ found: false }); return; }

        const out = receitaDocs.checkPdfAgainstDoc(snapDoc.data(), receitaDocs.sha256Hex(body));
        await snapDoc.ref.update({ conferenciasPdf: FieldValue.increment(1), ultimaConferenciaPdfEm: FieldValue.serverTimestamp() }).catch(() => {});
        res.status(200).json(out);
    } catch (err) {
        logger.error('conferirPdfReceita falhou', { message: err.message });
        res.status(500).json({ error: 'Não foi possível conferir agora. Tente novamente.' });
    }
});

// ─────────────────────────────────────────────────────────────────────────────
// Receita — assinatura digital ICP-Brasil (Fase 6, Etapa A). Tudo atrás da flag da instituição
// `receita_assinatura_habilitada`. A chave privada NUNCA passa pelo servidor: o médico assina em outro
// programa (via 1) ou autoriza no provedor em nuvem (via 3). `assinatura.verificada=true` só é gravado
// depois do verificador (signing/verify.js) aprovar contra as raízes ICP-Brasil (signing/icp-roots/).
// ─────────────────────────────────────────────────────────────────────────────
const signingSvc = require('./signing/service');
const pades = require('./signing/pades');
const signingPkce = require('./signing/pkce');
const { IntegraIcpClient, IntegraIcpError } = require('./signing/integraicp');
const { CertillionClient, CertillionError, AVISO_CHAVE_TESTE } = require('./signing/certillion');
const certSession = require('./signing/certSession');
const tokenCrypto = require('./signing/tokenCrypto');
const { resolveCredentials: resolveCertillionCredentials } = require('./signing/certillionConfig');
const sessionAad = (uid, institutionId) => `${uid}|${institutionId}`;
/** Chave de proteção da sessão (Secret Manager). Sem ela o token NÃO é gravado: nada de fallback em texto. */
function chaveSessao() {
    try { const v = certKey.value(); tokenCrypto.parseKey(v); return v; } catch (e) {
        logger.error('cert_session_key_indisponivel', { motivo: e.code || e.message });
        throw new HttpsError('failed-precondition', 'Proteção da sessão do certificado não configurada. Avise o administrador do sistema.');
    }
}
const { loadRoots: loadIcpRoots } = require('./signing/trustStore');

/** Valida login, vínculo, flag da instituição, e que o chamador é o emitente de um documento ainda válido. */
async function loadSignableDoc(request, data) {
    if (!request.auth) throw new HttpsError('unauthenticated', 'Autenticação obrigatória. Faça login novamente.');
    const db = getFirestore();
    const uid = request.auth.uid;
    const institutionId = String(data.institutionId || '');
    const docId = String(data.docId || '');
    if (!institutionId || !receitaDocs.isValidDocId(docId)) throw new HttpsError('invalid-argument', 'Documento inválido.');
    if (request.auth.token.isSuperAdmin !== true) {
        const member = await db.collection(`institutions/${institutionId}/users`).doc(uid).get();
        if (!member.exists) throw new HttpsError('permission-denied', 'Acesso negado: o utilizador não pertence à unidade.');
    }
    const inst = await db.collection('institutions').doc(institutionId).get();
    if (!inst.exists || inst.data().receita_assinatura_habilitada !== true) {
        throw new HttpsError('failed-precondition', 'A assinatura digital não está habilitada nesta unidade.');
    }
    const ref = db.collection('receita_documentos').doc(docId);
    const snap = await ref.get();
    if (!snap.exists || snap.data().instituicaoId !== institutionId) throw new HttpsError('not-found', 'Documento não encontrado.');
    const d = snap.data();
    if (d.emitidoPor !== uid) throw new HttpsError('permission-denied', 'Só o médico que emitiu o documento pode assiná-lo.');
    if (receitaDocs.effectiveStatus(d, new Date()) !== 'valida') throw new HttpsError('failed-precondition', 'Só documentos válidos podem ser assinados.');
    return { db, ref, d, docId, institutionId, uid };
}

const signedPdfPath = (institutionId, docId) => `receitas_assinadas/${institutionId}/${docId}.pdf`;

async function saveSignedResult({ ref, d, docId, institutionId, pdf, verification }) {
    const pdfPath = signedPdfPath(institutionId, docId);
    await getStorage().bucket().file(pdfPath).save(pdf, { contentType: 'application/pdf', resumable: false });
    await ref.update({ assinatura: signingSvc.signatureRecord(verification, { pdfPath, assinadoEm: FieldValue.serverTimestamp() }) });
    return { assinado: true, signatario: verification.info.signatario };
}

// Via 1a — o PDF a ser assinado em outro programa (token A3, nuvem, Assinador do ITI, Adobe...)
exports.baixarPdfReceita = onCall({ region: 'southamerica-east1', cors: ALLOWED_CORS_ORIGINS }, async (request) => {
    const { docId, d } = await loadSignableDoc(request, request.data || {});
    const pdf = await signingSvc.buildReceitaPdf(docId, d, receitaDocs.verificationUrl(docId));
    return { pdfBase64: pdf.toString('base64'), nome: `receita-${d.codigoCurto || docId}.pdf` };
});

// Via 1b — o médico envia o PDF assinado; só vale se o verificador aprovar
exports.enviarPdfAssinadoReceita = onCall({ region: 'southamerica-east1', cors: ALLOWED_CORS_ORIGINS, memory: '512MiB' }, async (request) => {
    const data = request.data || {};
    const ctx = await loadSignableDoc(request, data);
    const pdf = Buffer.from(String(data.pdfBase64 || ''), 'base64');
    const v = await signingSvc.checkUploadedPdf({
        pdf, docId: ctx.docId, hash: ctx.d.hash, expectedCpf: data.cpfMedico, trustRoots: loadIcpRoots(), now: new Date(),
    });
    if (!v.verified) {
        logger.warn('assinatura_recusada', { uid: ctx.uid, docId: ctx.docId, motivo: v.reason });
        throw new HttpsError('failed-precondition', v.reason || 'Assinatura não verificada.');
    }
    return saveSignedResult({ ...ctx, pdf, verification: v });
});

// Baixar o PDF assinado (só quem emitiu)
exports.baixarReceitaAssinada = onCall({ region: 'southamerica-east1', cors: ALLOWED_CORS_ORIGINS }, async (request) => {
    const { d, docId, institutionId } = await loadSignableDoc(request, request.data || {});
    if (!d.assinatura || d.assinatura.verificada !== true) throw new HttpsError('failed-precondition', 'Este documento não está assinado.');
    const [buf] = await getStorage().bucket().file(signedPdfPath(institutionId, docId)).download();
    return { pdfBase64: buf.toString('base64'), nome: `receita-${d.codigoCurto || docId}-assinada.pdf` };
});

// Via A1 (navegador): a unidade precisa ter também `receita_assinatura_a1_habilitada`. O servidor só entrega o PDF
// preparado e recebe o CMS; a chave do médico não passa por aqui.
async function requireA1(ctx) {
    const inst = await ctx.db.collection('institutions').doc(ctx.institutionId).get();
    if (inst.data()?.receita_assinatura_a1_habilitada !== true) {
        throw new HttpsError('failed-precondition', 'A assinatura com certificado A1 não está habilitada nesta unidade.');
    }
}
async function preparedPdfFor(ctx) {
    const base = await signingSvc.buildReceitaPdf(ctx.docId, ctx.d, receitaDocs.verificationUrl(ctx.docId));
    return pades.prepareForSigning(await pades.addSignaturePlaceholder(base)).pdf;
}

// Diz à tela quais vias de assinatura a unidade habilitou (não exige documento)
exports.statusAssinatura = onCall({ region: 'southamerica-east1', cors: ALLOWED_CORS_ORIGINS, secrets: [...CERTILLION_SECRETS] }, async (request) => {
    if (!request.auth) throw new HttpsError('unauthenticated', 'Autenticação obrigatória. Faça login novamente.');
    const db = getFirestore();
    const institutionId = String(request.data?.institutionId || '');
    if (!institutionId) throw new HttpsError('invalid-argument', 'Unidade inválida.');
    if (request.auth.token.isSuperAdmin !== true) {
        const member = await db.collection(`institutions/${institutionId}/users`).doc(request.auth.uid).get();
        if (!member.exists) throw new HttpsError('permission-denied', 'Acesso negado: o utilizador não pertence à unidade.');
    }
    const inst = await db.collection('institutions').doc(institutionId).get();
    const d = inst.exists ? inst.data() : {};
    const habilitada = d.receita_assinatura_habilitada === true;
    let certificado = { ativo: false };
    let nuvem = false;
    let ambienteTeste = false;
    if (habilitada) {
        const cc = await certillionClient(db);
        nuvem = !!cc;
        ambienteTeste = !!(cc && cc.ambienteTeste);
        const cs = await db.collection('receita_certificados').doc(request.auth.uid).get();
        if (cs.exists && cs.data().institutionId === institutionId) certificado = certSession.publicView(cs.data(), new Date());
    }
    return { habilitada, a1: habilitada && d.receita_assinatura_a1_habilitada === true, nuvem, certificado, ambienteTeste, ...(ambienteTeste ? { avisoTeste: AVISO_CHAVE_TESTE } : {}) };
});

exports.prepararAssinaturaA1 = onCall({ region: 'southamerica-east1', cors: ALLOWED_CORS_ORIGINS, memory: '512MiB' }, async (request) => {
    const ctx = await loadSignableDoc(request, request.data || {});
    await requireA1(ctx);
    return { pdfBase64: (await preparedPdfFor(ctx)).toString('base64') };
});

exports.concluirAssinaturaA1 = onCall({ region: 'southamerica-east1', cors: ALLOWED_CORS_ORIGINS, memory: '512MiB' }, async (request) => {
    const data = request.data || {};
    const ctx = await loadSignableDoc(request, data);
    await requireA1(ctx);
    const cms = Buffer.from(String(data.cmsBase64 || ''), 'base64');
    if (!cms.length || cms.length > 64 * 1024) throw new HttpsError('invalid-argument', 'Assinatura inválida.');
    let signed;
    try { signed = pades.embedCms(await preparedPdfFor(ctx), cms); } catch (e) { throw new HttpsError('failed-precondition', e.message); }
    const v = await signingSvc.checkUploadedPdf({
        pdf: signed, docId: ctx.docId, hash: ctx.d.hash, expectedCpf: data.cpfMedico, trustRoots: loadIcpRoots(), now: new Date(),
    });
    if (!v.verified) {
        logger.warn('assinatura_a1_recusada', { uid: ctx.uid, docId: ctx.docId, motivo: v.reason });
        throw new HttpsError('failed-precondition', v.reason || 'Assinatura não verificada.');
    }
    return saveSignedResult({ ...ctx, pdf: signed, verification: v });
});

/** Certillion configurada? client_secret só pelo Secret Manager (CERTILLION_CLIENT_SECRET); client_id/ambiente por variável de ambiente ou `config_servidor/certillion`. */
let certillionAvisouTeste = false;
let certillionAvisouSegredoNoFirestore = false;
async function certillionClient(db) {
    let secret = '';
    try { secret = process.env.CERTILLION_CLIENT_SECRET || ''; } catch (e) { /* segredo não vinculado/ausente: tratado como não configurada */ }
    const cfg = await db.collection('config_servidor').doc('certillion').get();
    const r = resolveCertillionCredentials({ secret, env: process.env, doc: cfg.exists ? cfg.data() : {} });
    if (r.avisos.length && !certillionAvisouSegredoNoFirestore) { certillionAvisouSegredoNoFirestore = true; r.avisos.forEach(a => logger.warn('certillion_config', { aviso: a })); }
    const c = r.credentials;
    if (!c) return null;
    const client = new CertillionClient(c);
    if (client.ambienteTeste && !certillionAvisouTeste) { certillionAvisouTeste = true; logger.warn('certillion_chave_de_teste', { aviso: AVISO_CHAVE_TESTE }); } // R1 do kit (uma vez por instância)
    return client;
}

// ── Certificado ATIVO (sessão do provedor, Certillion): o médico autoriza uma vez e assina várias receitas sem reautenticar.
// Fica só no servidor (receita_certificados/{uid}, fechada ao cliente); a duração real é a do provedor (expires_in, máx. 24 h).
async function requireSigningUser(request, data) {
    if (!request.auth) throw new HttpsError('unauthenticated', 'Autenticação obrigatória. Faça login novamente.');
    const db = getFirestore();
    const uid = request.auth.uid;
    const institutionId = String(data.institutionId || '');
    if (!institutionId) throw new HttpsError('invalid-argument', 'Unidade inválida.');
    if (request.auth.token.isSuperAdmin !== true) {
        const member = await db.collection(`institutions/${institutionId}/users`).doc(uid).get();
        if (!member.exists) throw new HttpsError('permission-denied', 'Acesso negado: o utilizador não pertence à unidade.');
    }
    const inst = await db.collection('institutions').doc(institutionId).get();
    if (!inst.exists || inst.data().receita_assinatura_habilitada !== true) {
        throw new HttpsError('failed-precondition', 'A assinatura digital não está habilitada nesta unidade.');
    }
    return { db, uid, institutionId };
}

exports.iniciarAtivacaoCertificado = onCall({ region: 'southamerica-east1', cors: ALLOWED_CORS_ORIGINS, secrets: [...CERTILLION_SECRETS] }, async (request) => {
    const data = request.data || {};
    const { db, uid, institutionId } = await requireSigningUser(request, data);
    const cpf = signingSvc.onlyDigits(data.cpfMedico);
    if (cpf.length !== 11) throw new HttpsError('invalid-argument', 'Informe o CPF do médico em "Dados do profissional".');
    const callback = String(data.callbackUri || '');
    if (!ALLOWED_CORS_ORIGINS.some(o => typeof o === 'string' && callback.startsWith(`${o}/`))) throw new HttpsError('invalid-argument', 'Endereço de retorno não permitido.');
    const cert = await certillionClient(db);
    if (!cert) throw new HttpsError('failed-precondition', 'O certificado ativo ainda não está disponível (assinatura em nuvem não configurada).');
    let contas;
    try { contas = certSession.summarizeAccounts(await cert.findPscAccountsDetailed(cpf)); } catch (e) {
        if (e instanceof CertillionError) { logger.warn('certificado_ativar_falhou', { passo: e.passo, http: e.http, certillion: e.certillion }); throw new HttpsError('unavailable', e.message); }
        throw e;
    }
    if (!contas.length) throw new HttpsError('failed-precondition', 'Nenhum certificado em nuvem foi encontrado para este CPF.');
    const pkce = signingPkce.newPkce();
    const sessRef = db.collection('receita_assinaturas').doc();
    const sep = callback.includes('?') ? '&' : '?';
    await sessRef.set({
        provider: 'certillion', tipo: 'ativacao', institutionId, uid, cpf, verifier: pkce.verifier, callback, contas,
        criadoEm: FieldValue.serverTimestamp(), expiraEm: new Date(Date.now() + 30 * 60 * 1000),
    });
    return {
        sessao: sessRef.id,
        provedores: contas.map((c) => ({
            psc: c.psc, certificados: c.certificados,
            endpoint: cert.authorizeUrl({
                challenge: pkce.challenge, psc: c.psc, state: sessRef.id, cpf, scope: 'signature_session', lifetime: certSession.REQUESTED_LIFETIME_SECONDS,
                redirectUri: `${callback}${sep}sessao=${sessRef.id}&psc=${encodeURIComponent(c.psc)}`,
            }),
        })),
    };
});

exports.concluirAtivacaoCertificado = onCall({ region: 'southamerica-east1', cors: ALLOWED_CORS_ORIGINS, secrets: [certKey, ...CERTILLION_SECRETS] }, async (request) => {
    const data = request.data || {};
    const { db, uid, institutionId } = await requireSigningUser(request, data);
    const chave = chaveSessao(); // antes de consumir a sessão de uso único
    const sessRef = db.collection('receita_assinaturas').doc(String(data.sessao || '_'));
    const sess = await sessRef.get();
    const s = sess.exists ? sess.data() : null;
    if (!s || s.tipo !== 'ativacao' || s.uid !== uid || s.institutionId !== institutionId) throw new HttpsError('not-found', 'Sessão de ativação não encontrada. Comece de novo.');
    if (s.expiraEm.toDate() < new Date()) { await sessRef.delete(); throw new HttpsError('deadline-exceeded', 'A ativação expirou. Comece de novo.'); }
    await sessRef.delete(); // uso único
    const psc = String(data.psc || '');
    const conta = (s.contas || []).find(c => c.psc === psc);
    if (!conta) throw new HttpsError('invalid-argument', 'Provedor inválido.');
    const alias = data.alias ? String(data.alias) : null;
    const slot = alias ? conta.certificados.find(c => c.alias === alias) : null;
    if (alias && !slot) throw new HttpsError('invalid-argument', 'Certificado inválido.');
    const code = String(data.credentialId || '');
    if (!code) throw new HttpsError('invalid-argument', 'Retorno do provedor sem código.');
    const cert = await certillionClient(db);
    if (!cert) throw new HttpsError('failed-precondition', 'Assinatura em nuvem ainda não configurada.');
    const sep = s.callback.includes('?') ? '&' : '?';
    let tk;
    try { tk = await cert.token({ code, verifier: s.verifier, psc, redirectUri: `${s.callback}${sep}sessao=${data.sessao}&psc=${encodeURIComponent(psc)}` }); } catch (e) {
        if (e instanceof CertillionError) { logger.warn('certificado_ativar_token_falhou', { uid, passo: e.passo, http: e.http, certillion: e.certillion }); throw new HttpsError('unavailable', e.message); }
        throw e;
    }
    if (tk.cpf && signingSvc.onlyDigits(tk.cpf) !== s.cpf) throw new HttpsError('failed-precondition', 'O certificado autorizado não pertence ao médico (CPF diferente do cadastrado).');
    const record = {
        provider: 'certillion', psc, alias: alias || null, aliasLabel: slot ? slot.rotulo : null, tokenCifrado: tokenCrypto.encryptToken(tk.accessToken, chave, sessionAad(uid, institutionId)), cpf: s.cpf,
        institutionId, uid, expiraEm: certSession.computeExpiry(tk.expiresIn, new Date()), ativadoEm: FieldValue.serverTimestamp(),
    };
    if (record.expiraEm.getTime() <= Date.now()) throw new HttpsError('failed-precondition', 'O provedor devolveu uma sessão já expirada. Tente de novo.');
    await db.collection('receita_certificados').doc(uid).set(record);
    return certSession.publicView(record, new Date());
});

exports.encerrarCertificado = onCall({ region: 'southamerica-east1', cors: ALLOWED_CORS_ORIGINS }, async (request) => {
    const { db, uid } = await requireSigningUser(request, request.data || {});
    await db.collection('receita_certificados').doc(uid).delete();
    return { ativo: false };
});

// Assina com o certificado ativo (sem nova autorização no app do provedor)
exports.assinarComCertificadoAtivo = onCall({ region: 'southamerica-east1', cors: ALLOWED_CORS_ORIGINS, memory: '512MiB', secrets: [certKey, ...CERTILLION_SECRETS] }, async (request) => {
    const ctx = await loadSignableDoc(request, request.data || {});
    const ref = ctx.db.collection('receita_certificados').doc(ctx.uid);
    const snap = await ref.get();
    const sess = snap.exists ? snap.data() : null;
    if (!certSession.isActive(sess, new Date(), { institutionId: ctx.institutionId })) {
        if (sess && !sess.tokenCifrado && snap.exists) await ref.delete(); // sessão antiga com token em texto: descartada
        throw new HttpsError('failed-precondition', 'Nenhum certificado ativo. Ative o certificado no topo da tela.');
    }
    let signingToken;
    try { signingToken = tokenCrypto.decryptToken(sess.tokenCifrado, chaveSessao(), sessionAad(ctx.uid, ctx.institutionId)); } catch (e) {
        if (e instanceof HttpsError) throw e;
        logger.warn('cert_session_decifrar_falhou', { uid: ctx.uid, motivo: e.code });
        await ref.delete();
        throw new HttpsError('failed-precondition', 'Sua sessão do certificado não pôde ser aberta. Ative o certificado novamente.');
    }
    const cert = await certillionClient(ctx.db);
    if (!cert) throw new HttpsError('failed-precondition', 'Assinatura em nuvem ainda não configurada.');
    const basePdf = await signingSvc.buildReceitaPdf(ctx.docId, ctx.d, receitaDocs.verificationUrl(ctx.docId));
    let r;
    try {
        r = await signingSvc.signWithCertillionToken({
            client: cert, signingToken, authorizedCpf: sess.cpf, certificateAlias: sess.alias || undefined, basePdf,
            expectedCpf: sess.cpf, trustRoots: loadIcpRoots(), now: new Date(), docId: ctx.docId, hash: ctx.d.hash,
        });
    } catch (e) {
        if (e instanceof CertillionError) {
            logger.warn('assinar_certificado_ativo_falhou', { uid: ctx.uid, docId: ctx.docId, passo: e.passo, http: e.http, certillion: e.certillion });
            const c = e.certillion && e.certillion.code;
            if (c === 249 || c === 250 || (e.http === 401 && e.passo === 'signature')) {
                await ref.delete(); // o provedor encerrou a sessão antes do prazo (R5): volta a inativo
                throw new HttpsError('failed-precondition', 'Sua sessão do certificado expirou. Ative o certificado novamente.');
            }
            throw new HttpsError('unavailable', e.message);
        }
        throw e;
    }
    if (!r.verified) {
        logger.warn('assinatura_ativa_recusada', { uid: ctx.uid, docId: ctx.docId, motivo: r.reason });
        throw new HttpsError('failed-precondition', r.reason || 'Assinatura não verificada.');
    }
    return saveSignedResult({ ...ctx, pdf: r.pdf, verification: r });
});

async function integraIcpClient(db) {
    const cfg = await db.collection('config_servidor').doc('integraicp').get();
    const c = cfg.exists ? cfg.data() : {};
    try { return new IntegraIcpClient({ channelId: c.channelId, baseUrl: c.baseUrl || undefined }); } catch (e) {
        throw new HttpsError('failed-precondition', 'Assinatura em nuvem ainda não configurada.');
    }
}

// Via 3a — lista os provedores em nuvem do médico e abre a sessão PKCE
exports.iniciarAssinaturaNuvem = onCall({ region: 'southamerica-east1', cors: ALLOWED_CORS_ORIGINS, secrets: [...CERTILLION_SECRETS] }, async (request) => {
    const data = request.data || {};
    const ctx = await loadSignableDoc(request, data);
    const cpf = signingSvc.onlyDigits(data.cpfMedico);
    if (cpf.length !== 11) throw new HttpsError('invalid-argument', 'Informe o CPF do médico em "Dados do profissional".');
    const callback = String(data.callbackUri || '');
    if (!ALLOWED_CORS_ORIGINS.some(o => typeof o === 'string' && callback.startsWith(`${o}/`))) {
        throw new HttpsError('invalid-argument', 'Endereço de retorno não permitido.');
    }
    const cert = await certillionClient(ctx.db);
    if (cert) {
        // Certillion: lista os provedores em que o CPF tem certificado e devolve uma URL de autorização por provedor
        const pkce = signingPkce.newPkce();
        const sessRef = ctx.db.collection('receita_assinaturas').doc();
        const sep = callback.includes('?') ? '&' : '?';
        let pscs;
        try { pscs = await cert.findPscAccounts(cpf); } catch (e) {
            if (e instanceof CertillionError) { logger.warn('certillion_iniciar_falhou', { passo: e.passo, http: e.http, certillion: e.certillion }); throw new HttpsError('unavailable', e.message); }
            throw e;
        }
        if (!pscs.length) throw new HttpsError('failed-precondition', 'Nenhum certificado em nuvem foi encontrado para este CPF.');
        await sessRef.set({
            provider: 'certillion', docId: ctx.docId, institutionId: ctx.institutionId, uid: ctx.uid, cpf, verifier: pkce.verifier, callback,
            criadoEm: FieldValue.serverTimestamp(), expiraEm: new Date(Date.now() + 30 * 60 * 1000),
        });
        return {
            sessao: sessRef.id,
            provedores: pscs.map((psc) => ({
                produto: psc, provedor: 'Certillion',
                endpoint: cert.authorizeUrl({ challenge: pkce.challenge, psc, redirectUri: `${callback}${sep}sessao=${sessRef.id}&psc=${encodeURIComponent(psc)}`, state: sessRef.id, cpf }),
            })),
        };
    }
    const client = await integraIcpClient(ctx.db);
    const pkce = signingPkce.newPkce();
    const sessRef = ctx.db.collection('receita_assinaturas').doc();
    const sep = callback.includes('?') ? '&' : '?';
    let res;
    try {
        res = await client.authentications({
            cpf, challenge: pkce.challenge, callbackUri: `${callback}${sep}sessao=${sessRef.id}`, credentialLifetime: 1800, clearanceLifetime: 900,
        });
    } catch (e) {
        if (e instanceof IntegraIcpError) throw new HttpsError('unavailable', e.message);
        throw e;
    }
    if (res.unavailable) throw new HttpsError('failed-precondition', 'Nenhum provedor de certificado em nuvem foi encontrado para este CPF.');
    await sessRef.set({
        docId: ctx.docId, institutionId: ctx.institutionId, uid: ctx.uid, cpf, verifier: pkce.verifier,
        criadoEm: FieldValue.serverTimestamp(), expiraEm: new Date(Date.now() + 30 * 60 * 1000),
    });
    return { sessao: sessRef.id, provedores: res.clearances };
});

// Via 3b — depois do retorno (?code=<credentialId>), assina o hash, embute, verifica e grava
exports.concluirAssinaturaNuvem = onCall({ region: 'southamerica-east1', cors: ALLOWED_CORS_ORIGINS, memory: '512MiB', secrets: [...CERTILLION_SECRETS] }, async (request) => {
    const data = request.data || {};
    const ctx = await loadSignableDoc(request, data);
    const sessRef = ctx.db.collection('receita_assinaturas').doc(String(data.sessao || '_'));
    const sess = await sessRef.get();
    const s = sess.exists ? sess.data() : null;
    if (!s || s.uid !== ctx.uid || s.docId !== ctx.docId) throw new HttpsError('not-found', 'Sessão de assinatura não encontrada. Comece de novo.');
    if (s.expiraEm.toDate() < new Date()) { await sessRef.delete(); throw new HttpsError('deadline-exceeded', 'A sessão de assinatura expirou. Comece de novo.'); }
    await sessRef.delete(); // uso único: o verifier não fica guardado
    const credentialId = String(data.credentialId || '');
    if (!credentialId) throw new HttpsError('invalid-argument', 'Retorno do provedor sem credencial.');
    if (s.provider === 'certillion') {
        const psc = String(data.psc || '');
        if (!/^[A-Z0-9_]{2,30}$/.test(psc)) throw new HttpsError('invalid-argument', 'Provedor inválido.');
        const cert = await certillionClient(ctx.db);
        if (!cert) throw new HttpsError('failed-precondition', 'Assinatura em nuvem ainda não configurada.');
        const sep = s.callback.includes('?') ? '&' : '?';
        const basePdfC = await signingSvc.buildReceitaPdf(ctx.docId, ctx.d, receitaDocs.verificationUrl(ctx.docId));
        let rc;
        try {
            rc = await signingSvc.signWithCertillion({
                client: cert, code: credentialId, verifier: s.verifier, psc, redirectUri: `${s.callback}${sep}sessao=${data.sessao}&psc=${encodeURIComponent(psc)}`,
                basePdf: basePdfC, expectedCpf: s.cpf, trustRoots: loadIcpRoots(), now: new Date(), docId: ctx.docId, hash: ctx.d.hash,
            });
        } catch (e) {
            if (e instanceof CertillionError) { logger.warn('certillion_concluir_falhou', { uid: ctx.uid, docId: ctx.docId, passo: e.passo, http: e.http, certillion: e.certillion }); throw new HttpsError('unavailable', e.message); }
            throw e;
        }
        if (!rc.verified) {
            logger.warn('assinatura_certillion_recusada', { uid: ctx.uid, docId: ctx.docId, motivo: rc.reason });
            throw new HttpsError('failed-precondition', rc.reason || 'Assinatura não verificada.');
        }
        return saveSignedResult({ ...ctx, pdf: rc.pdf, verification: rc });
    }
    const client = await integraIcpClient(ctx.db);
    const basePdf = await signingSvc.buildReceitaPdf(ctx.docId, ctx.d, receitaDocs.verificationUrl(ctx.docId));
    let r;
    try {
        r = await signingSvc.signWithCloud({
            basePdf, client, credentialId, verifier: s.verifier, expectedCpf: s.cpf, trustRoots: loadIcpRoots(), now: new Date(), docId: ctx.docId, hash: ctx.d.hash,
        });
    } catch (e) {
        if (e instanceof IntegraIcpError) throw new HttpsError('unavailable', e.message);
        throw e;
    }
    if (!r.verified) {
        logger.warn('assinatura_nuvem_recusada', { uid: ctx.uid, docId: ctx.docId, motivo: r.reason });
        throw new HttpsError('failed-precondition', r.reason || 'Assinatura não verificada.');
    }
    return saveSignedResult({ ...ctx, pdf: r.pdf, verification: r });
});

// ─── ENVIO DE DOCUMENTOS AO PACIENTE POR LINK SEGURO (módulo Prescrição do médico) ───────────────────────────────────
// O PDF fica em `envios/{uid}/{id}.pdf` (Storage, sem regra de leitura: só este servidor lê). O link leva um token de 256 bits
// (no banco só o hash) e exige uma senha de 4 caracteres (só o hash), enviada junto do link. Expira (7 dias por padrão), pode ser revogado e é apagado
// pela limpeza de links vencidos. Ver docs/envio-digital-documentos.md.
/** Apaga o PDF de links vencidos (de qualquer médico) e o registro dos vencidos há mais de 30 dias. Roda a cada link criado:
 *  não usa o Cloud Scheduler (a conta de deploy não tem permissão para criá-lo). Falha aqui nunca atrapalha o envio. */
async function limparLinksVencidos(db, limite = 50) {
    try {
        const agora = Date.now();
        const vencidos = await db.collection('envio_links').where('expiraEm_ms', '<', agora).limit(limite).get();
        for (const docSnap of vencidos.docs) {
            const d = docSnap.data();
            if (d.expiraEm_ms < agora - 30 * 86400000) { await docSnap.ref.delete(); continue; }
            if (d.storagePath) {
                await getStorage().bucket().file(d.storagePath).delete({ ignoreNotFound: true }).catch(() => {});
                await docSnap.ref.update({ arquivoApagado: true, storagePath: FieldValue.delete(), resumo: FieldValue.delete() });
            }
        }
    } catch (e) { logger.warn('limpeza_links_falhou', { message: e.message }); }
}

/** No máximo 10 links criados (ou reenviados) por minuto por médico. */
async function limiteEnvios(db, uid) {
    const bucketRef = db.collection('envio_limites').doc(`${uid}_${receitaDocs.minuteBucket()}`);
    const allowed = await db.runTransaction(async (tx) => {
        const snap = await tx.get(bucketRef);
        const n = (snap.exists ? snap.data().n : 0) + 1;
        tx.set(bucketRef, { n, ate: new Date(Date.now() + 10 * 60 * 1000) });
        return n <= 10;
    });
    if (!allowed) throw new HttpsError('resource-exhausted', 'Muitos envios seguidos. Aguarde um minuto.');
}

/** Reserva um token novo e grava o registro do link. create() falha se o id já existir: com token curto, uma colisão (muito rara) nunca sobrescreve outro link. */
async function reservarLink(db, uid, { tipo, pacienteId, dias, resumo = null }) {
    const senha = envioLinks.novaSenha();
    const agora = Date.now();
    const expira = envioLinks.expiraEm(dias, agora);
    for (let i = 0; i < 5; i++) {
        const token = envioLinks.novoToken();
        const id = envioLinks.idDoToken(token);
        const storagePath = `envios/${uid}/${id}.pdf`;
        try {
            await db.collection('envio_links').doc(id).create({
                uid, tipo, pacienteId: String(pacienteId || '').slice(0, 80), storagePath,
                senha: envioLinks.hashCodigo(senha), criadoEm: FieldValue.serverTimestamp(), criadoEm_ms: agora, expiraEm_ms: expira,
                tentativasErradas: 0, acessos: 0, revogado: false,
                ...(resumo ? { resumo } : {}),
            });
            return { token, id, storagePath, senha, expira };
        } catch (e) {
            if (e.code !== 6 && !/already exists/i.test(String(e.message))) throw e;
        }
    }
    throw new HttpsError('internal', 'Não foi possível criar o link. Tente novamente.');
}

/** Envia o link e a senha por e-mail (Resend). Nunca lança: devolve `{ enviado }` ou `{ enviado:false, erro }`. */
async function enviarEmailDoLink(uid, { email, tipo, pacienteNome, medicoNome, link, senha, expira }) {
    if (!email) return { enviado: false };
    try {
        const m = envioLinks.montarEmail({ tipo, pacienteNome, medicoNome, link, senha, expiraEm_ms: expira });
        const r = await new Resend(getResendKey()).emails.send({ from: 'RegexMed <noreply@mail.regexmed.com.br>', to: String(email).trim(), subject: m.assunto, html: m.html, text: m.texto });
        if (r.error) throw new Error(`${r.error.name ? r.error.name + ': ' : ''}${r.error.message}`);
        return { enviado: true };
    } catch (e) {
        logger.warn('envio_email_falhou', { uid, message: e.message });
        // O motivo do provedor (ex.: chave inválida, domínio não verificado) ajuda o médico e o suporte; não contém dados do paciente nem a chave.
        return { enviado: false, erro: 'Não foi possível enviar o e-mail agora. Use o link por outro meio.', motivo: String(e.message || '').slice(0, 200) };
    }
}

exports.criarLinkDocumento = onCall({ secrets: [resendKey], region: 'southamerica-east1', cors: ALLOWED_CORS_ORIGINS, memory: '512MiB' }, async (request) => {
    if (!request.auth) throw new HttpsError('unauthenticated', 'Autenticação obrigatória. Faça login novamente.');
    const data = request.data || {};
    const problems = envioLinks.validarCriacao(data);
    if (problems.length) throw new HttpsError('invalid-argument', problems[0]);
    const db = getFirestore();
    const uid = request.auth.uid;
    await limiteEnvios(db, uid);

    const { token, id, storagePath, senha, expira } = await reservarLink(db, uid, { ...data, resumo: envioLinks.validarResumo(data.resumo) });
    try {
        await getStorage().bucket().file(storagePath).save(Buffer.from(data.pdfBase64, 'base64'), { contentType: 'application/pdf', resumable: false });
    } catch (e) {
        await db.collection('envio_links').doc(id).delete().catch(() => {});
        throw e;
    }
    const link = envioLinks.linkDoToken(token);
    const email = await enviarEmailDoLink(uid, { email: data.email, tipo: data.tipo, pacienteNome: data.pacienteNome, medicoNome: data.medicoNome, link, senha, expira });
    await limparLinksVencidos(db);
    return { id, link, senha, expiraEm_ms: expira, email };
});

// Reenvio: a partir de um link ainda válido, cria um link NOVO (token e senha novos) com o mesmo PDF guardado no servidor, sem o médico gerar o PDF de novo.
// O token antigo não é guardado (só o hash), por isso o reenvio é um link novo; por padrão o antigo é cancelado.
exports.reenviarLinkDocumento = onCall({ secrets: [resendKey], region: 'southamerica-east1', cors: ALLOWED_CORS_ORIGINS, memory: '512MiB' }, async (request) => {
    if (!request.auth) throw new HttpsError('unauthenticated', 'Autenticação obrigatória. Faça login novamente.');
    const data = request.data || {};
    const antigoId = String(data.id || '');
    if (!/^[0-9a-f]{64}$/.test(antigoId)) throw new HttpsError('invalid-argument', 'Link inválido.');
    if (data.email && !/^[^@\s,;]+@[^@\s,;]+\.[^@\s,;]{2,}$/.test(String(data.email).trim())) throw new HttpsError('invalid-argument', 'E-mail inválido.');
    const db = getFirestore();
    const uid = request.auth.uid;
    const antigoRef = db.collection('envio_links').doc(antigoId);
    const snap = await antigoRef.get();
    if (!snap.exists || snap.data().uid !== uid) throw new HttpsError('not-found', 'Link não encontrado.');
    const antigo = snap.data();
    const sit = envioLinks.situacao(antigo);
    if ((sit !== 'ok' && sit !== 'bloqueado') || !antigo.storagePath) {
        throw new HttpsError('failed-precondition', 'Este link já venceu ou foi cancelado e o PDF não está mais no servidor. Reenvie pelo histórico do documento (Reimprimir › Enviar).');
    }
    await limiteEnvios(db, uid);

    const { token, id, storagePath, senha, expira } = await reservarLink(db, uid, { tipo: antigo.tipo, pacienteId: antigo.pacienteId, dias: data.dias, resumo: antigo.resumo || null });
    try {
        await getStorage().bucket().file(antigo.storagePath).copy(getStorage().bucket().file(storagePath));
    } catch (e) {
        await db.collection('envio_links').doc(id).delete().catch(() => {});
        throw new HttpsError('failed-precondition', 'O PDF deste link não foi encontrado no servidor.');
    }
    const link = envioLinks.linkDoToken(token);
    const email = await enviarEmailDoLink(uid, { email: data.email, tipo: antigo.tipo, pacienteNome: data.pacienteNome, medicoNome: data.medicoNome, link, senha, expira });
    if (data.cancelarAntigo !== false) {
        await getStorage().bucket().file(antigo.storagePath).delete({ ignoreNotFound: true }).catch(() => {});
        await antigoRef.update({ revogado: true, arquivoApagado: true, storagePath: FieldValue.delete(), resumo: FieldValue.delete(), revogadoEm: FieldValue.serverTimestamp() });
    }
    return { id, link, senha, expiraEm_ms: expira, email, tipo: antigo.tipo, pacienteId: antigo.pacienteId || '' };
});

exports.revogarLinkDocumento = onCall({ region: 'southamerica-east1', cors: ALLOWED_CORS_ORIGINS }, async (request) => {
    if (!request.auth) throw new HttpsError('unauthenticated', 'Autenticação obrigatória. Faça login novamente.');
    const id = String(request.data?.id || '');
    if (!/^[0-9a-f]{64}$/.test(id)) throw new HttpsError('invalid-argument', 'Link inválido.');
    const ref = getFirestore().collection('envio_links').doc(id);
    const snap = await ref.get();
    if (!snap.exists || snap.data().uid !== request.auth.uid) throw new HttpsError('not-found', 'Link não encontrado.');
    const d = snap.data();
    if (d.storagePath) await getStorage().bucket().file(d.storagePath).delete({ ignoreNotFound: true }).catch(() => {});
    await ref.update({ revogado: true, arquivoApagado: true, storagePath: FieldValue.delete(), resumo: FieldValue.delete(), revogadoEm: FieldValue.serverTimestamp() });
    return { ok: true };
});

// Situação dos links do médico (aba "Envios"): só dos links dele; devolve estado, aberturas e último acesso. Nunca devolve token, senha nem conteúdo.
exports.statusLinksDocumento = onCall({ region: 'southamerica-east1', cors: ALLOWED_CORS_ORIGINS }, async (request) => {
    if (!request.auth) throw new HttpsError('unauthenticated', 'Autenticação obrigatória. Faça login novamente.');
    const ids = (Array.isArray(request.data?.ids) ? request.data.ids : []).map(String).filter((i) => /^[0-9a-f]{64}$/.test(i)).slice(0, 100);
    const db = getFirestore();
    const snaps = ids.length ? await db.getAll(...ids.map((i) => db.collection('envio_links').doc(i))) : [];
    const status = {};
    snaps.forEach((sn) => {
        if (!sn.exists || sn.data().uid !== request.auth.uid) return;
        const d = sn.data();
        status[sn.id] = {
            situacao: envioLinks.situacao(d),
            acessos: d.acessos || 0,
            tentativasErradas: d.tentativasErradas || 0,
            ultimoAcesso_ms: d.ultimoAcessoEm?.toMillis ? d.ultimoAcessoEm.toMillis() : 0,
        };
    });
    return { status };
});

// Página pública do paciente (/d/{token}): GET ?token= → situação do link; POST {token, senha} → o PDF, se a senha confere.
exports.abrirDocumento = onRequest({ region: 'southamerica-east1', invoker: 'public', cors: false }, async (req, res) => {
    res.set('Cache-Control', 'no-store');
    res.set('X-Content-Type-Options', 'nosniff');
    res.set('Referrer-Policy', 'no-referrer');
    const db = getFirestore();
    try {
        const ipHash = receitaDocs.sha256Hex(receitaDocs.clientIp(req)).slice(0, 24);
        const bucketRef = db.collection('receita_consultas_ip').doc(`env_${ipHash}_${receitaDocs.minuteBucket()}`);
        const allowed = await db.runTransaction(async (tx) => {
            const snap = await tx.get(bucketRef);
            const n = (snap.exists ? snap.data().n : 0) + 1;
            tx.set(bucketRef, { n, ate: new Date(Date.now() + 10 * 60 * 1000) });
            return n <= envioLinks.RATE_LIMIT_PER_MINUTE;
        });
        if (!allowed) { res.status(429).json({ erro: 'Muitas tentativas. Aguarde um minuto.' }); return; }

        const body = req.method === 'POST' ? (typeof req.body === 'object' && req.body ? req.body : {}) : {};
        const token = String(req.method === 'POST' ? body.token : req.query.token || '');
        if (!envioLinks.tokenValido(token)) { res.status(404).json({ situacao: 'inexistente' }); return; }
        const ref = db.collection('envio_links').doc(envioLinks.idDoToken(token));
        const snap = await ref.get();
        const d = snap.exists ? snap.data() : null;
        if (req.method === 'GET') { res.status(d ? 200 : 404).json(envioLinks.vistaPublica(d)); return; }
        if (req.method !== 'POST') { res.status(405).json({ erro: 'Método não permitido.' }); return; }

        const sit = envioLinks.situacao(d);
        if (sit !== 'ok') {
            if (sit === 'expirado' && d.storagePath) {   // vencido: apaga o PDF já na primeira visita
                await getStorage().bucket().file(d.storagePath).delete({ ignoreNotFound: true }).catch(() => {});
                await ref.update({ arquivoApagado: true, storagePath: FieldValue.delete(), resumo: FieldValue.delete() }).catch(() => {});
            }
            res.status(sit === 'inexistente' ? 404 : 410).json({ situacao: sit }); return;
        }
        if (!envioLinks.conferirCodigo(body.senha, d.senha)) {
            const errou = await db.runTransaction(async (tx) => {
                const cur = (await tx.get(ref)).data();
                const n = (cur.tentativasErradas || 0) + 1;
                tx.update(ref, { tentativasErradas: n });
                return n;
            });
            const restantes = Math.max(0, envioLinks.MAX_TENTATIVAS - errou);
            res.status(403).json({ situacao: restantes ? 'codigo-errado' : 'bloqueado', restantes });
            return;
        }
        const [buf] = await getStorage().bucket().file(d.storagePath).download();
        await ref.update({ acessos: FieldValue.increment(1), ultimoAcessoEm: FieldValue.serverTimestamp(), tentativasErradas: 0 }).catch(() => {});
        if (body.resumo === true) {   // página nova: PDF (base64) + lista estruturada na mesma resposta (um só acesso contado)
            res.status(200).json({ pdf: buf.toString('base64'), resumo: d.resumo || null });
            return;
        }
        res.set('Content-Type', 'application/pdf');
        res.set('Content-Disposition', 'inline; filename="documento.pdf"');
        res.status(200).send(buf);
    } catch (err) {
        logger.error('abrirDocumento falhou', { message: err.message });
        res.status(500).json({ erro: 'Não foi possível abrir agora. Tente novamente.' });
    }
});

// ─────────────────────────────────────────────────────────────────────────────
// CLÍNICA PARTICULAR (etapa 1): criar clínica e gerenciar membros.
// Cliente nunca escreve em clinicas/{id}/membros (ver firestore.rules). Lógica em clinicaMembros.js.
// ─────────────────────────────────────────────────────────────────────────────
const clinicaMembros = require("./clinicaMembros.js");

async function ehSuperAdminUid(db, uid) {
    const s = await db.collection('user_profiles').doc(uid).get();
    return s.exists && s.data().isSuperAdmin === true;
}

// Só SuperAdmin cria clínica. { nome, emailAdmin, registro?, papeis? } -> o dono vira admin (e médico, se informado).
exports.criarClinica = onCall({ region: 'southamerica-east1', cors: ALLOWED_CORS_ORIGINS }, async (request) => {
    if (!request.auth) throw new HttpsError('unauthenticated', 'Entre na sua conta.');
    const db = getFirestore();
    if (!(await ehSuperAdminUid(db, request.auth.uid))) throw new HttpsError('permission-denied', 'Só o SuperAdmin cria clínicas.');
    const nome = String(request.data?.nome || '').trim().slice(0, 120);
    const email = String(request.data?.emailAdmin || '').trim().toLowerCase();
    if (!nome || !email) throw new HttpsError('invalid-argument', 'Informe nome da clínica e e-mail do administrador.');
    let user;
    try { user = await getAuth().getUserByEmail(email); }
    catch (e) { throw new HttpsError('not-found', 'Esse e-mail ainda não tem conta. A pessoa precisa entrar uma vez no sistema.'); }
    const v = clinicaMembros.validarMembro({ papeis: request.data?.papeis || ['admin'], registros: request.data?.registros, registro: request.data?.registro });
    if (!v.ok || !v.membro.papeis.includes('admin')) throw new HttpsError('invalid-argument', v.erro || 'O dono precisa ser admin.');
    const ref = db.collection('clinicas').doc();
    const batch = db.batch();
    batch.set(ref, { nome, dono: user.uid, fusoHorario: 'America/Sao_Paulo', criadoEm: FieldValue.serverTimestamp(), criadoPor: request.auth.uid });
    batch.set(ref.collection('membros').doc(user.uid), { ...v.membro, email, desde: FieldValue.serverTimestamp() });
    batch.set(db.collection('user_profiles').doc(user.uid), { clinicaId: ref.id }, { merge: true });   // atalho para a tela achar a clínica; quem manda é o vínculo em membros
    await batch.commit();
    return { clinicaId: ref.id };
});

// Admin da clínica (ou SuperAdmin) adiciona/atualiza/desativa membros.
// { clinicaId, acao:'adicionar'|'atualizar'|'desativar'|'reativar', email?, uid?, papeis, registros, procedimentosHabilitados, especialidade }
exports.gerenciarMembroClinica = onCall({ region: 'southamerica-east1', cors: ALLOWED_CORS_ORIGINS }, async (request) => {
    if (!request.auth) throw new HttpsError('unauthenticated', 'Entre na sua conta.');
    const d = request.data || {};
    const clinicaId = String(d.clinicaId || '');
    const acao = d.acao;
    if (!clinicaId || !['adicionar', 'atualizar', 'desativar', 'reativar'].includes(acao)) throw new HttpsError('invalid-argument', 'Pedido inválido.');
    const db = getFirestore();
    const base = db.collection('clinicas').doc(clinicaId);
    if (!(await base.get()).exists) throw new HttpsError('not-found', 'Clínica não encontrada.');
    const superAdmin = await ehSuperAdminUid(db, request.auth.uid);
    if (!superAdmin) {
        const eu = await base.collection('membros').doc(request.auth.uid).get();
        if (!eu.exists || eu.data().ativo !== true || !(eu.data().papeis || []).includes('admin')) throw new HttpsError('permission-denied', 'Só administradores da clínica gerenciam a equipe.');
    }
    let uid = String(d.uid || '');
    let email = String(d.email || '').trim().toLowerCase();
    if (acao === 'adicionar') {
        try { const u = await getAuth().getUserByEmail(email); uid = u.uid; }
        catch (e) { throw new HttpsError('not-found', 'Esse e-mail ainda não tem conta. A pessoa precisa entrar uma vez no sistema.'); }
    }
    if (!uid) throw new HttpsError('invalid-argument', 'Informe o membro.');
    const todos = (await base.collection('membros').get()).docs.map((x) => ({ uid: x.id, ...x.data() }));
    const atual = todos.find((m) => m.uid === uid);
    if (acao === 'adicionar' && atual) throw new HttpsError('already-exists', 'Essa pessoa já está na equipe.');
    if (acao !== 'adicionar' && !atual) throw new HttpsError('not-found', 'Membro não encontrado.');
    const ref = base.collection('membros').doc(uid);
    if (acao === 'desativar' || acao === 'reativar') {
        const ativo = acao === 'reativar';
        if (!ativo && clinicaMembros.deixariaSemAdmin(todos, uid, { ativo: false })) throw new HttpsError('failed-precondition', 'A clínica não pode ficar sem administrador.');
        await ref.update({ ativo, atualizadoEm: FieldValue.serverTimestamp() });
        return { ok: true };
    }
    const v = clinicaMembros.validarMembro({ papeis: d.papeis, registros: d.registros, registro: d.registro, procedimentosHabilitados: d.procedimentosHabilitados, especialidade: d.especialidade, especialidades: d.especialidades, duracaoMin: d.duracaoMin, salasIds: d.salasIds, ativo: atual ? atual.ativo : true });
    if (!v.ok) throw new HttpsError('invalid-argument', v.erro);
    if (acao === 'atualizar' && clinicaMembros.deixariaSemAdmin(todos, uid, { papeis: v.membro.papeis })) throw new HttpsError('failed-precondition', 'A clínica não pode ficar sem administrador.');
    if (acao === 'adicionar') {
        await ref.set({ ...v.membro, email, desde: FieldValue.serverTimestamp() });
        await db.collection('user_profiles').doc(uid).set({ clinicaId }, { merge: true });
    }
    else await ref.set({ ...v.membro, atualizadoEm: FieldValue.serverTimestamp() }, { merge: true });
    return { ok: true, uid };
});

// Log de acessos (clínica particular, etapa 3a): cada gravação de paciente vira uma linha em clinicas/{c}/acessos.
// O autor vem de `atualizadoPor`, que as regras do Firestore obrigam a ser o próprio usuário. Não guarda dados do paciente.
const clinicaAcessos = require("./clinicaAcessos.js");
exports.registrarGravacaoPacienteClinica = onDocumentWritten(
    "clinicas/{clinicaId}/pacientes/{pacienteId}",
    async (event) => {
        const antes = event.data.before.exists ? event.data.before.data() : null;
        const depois = event.data.after.exists ? event.data.after.data() : null;
        const acao = clinicaAcessos.acaoDaGravacao(antes, depois);
        if (!acao) return;
        await getFirestore().collection('clinicas').doc(event.params.clinicaId).collection('acessos').add({
            ...clinicaAcessos.linhaDeLog({ acao, uid: depois.atualizadoPor, pacienteId: event.params.pacienteId, nomePaciente: depois.name }),
            em: FieldValue.serverTimestamp(),
        });
    }
);

// Registra que um membro abriu a ficha de um paciente (chamada pela tela ao abrir; o log é feito pelo servidor).
// Limite honesto: é auditoria do fluxo do app (a leitura da identificação é direta pelo Firestore); dado clínico (etapa 3b) só sai por Function.
exports.registrarAberturaPacienteClinica = onCall({ region: 'southamerica-east1', cors: ALLOWED_CORS_ORIGINS }, async (request) => {
    if (!request.auth) throw new HttpsError('unauthenticated', 'Entre na sua conta.');
    const clinicaId = String(request.data?.clinicaId || ''), pacienteId = String(request.data?.pacienteId || '');
    if (!clinicaId || !pacienteId) throw new HttpsError('invalid-argument', 'Pedido inválido.');
    const db = getFirestore();
    const [eu, pac] = await Promise.all([
        db.doc(`clinicas/${clinicaId}/membros/${request.auth.uid}`).get(),
        db.doc(`clinicas/${clinicaId}/pacientes/${pacienteId}`).get(),
    ]);
    if (!eu.exists || eu.data().ativo !== true) throw new HttpsError('permission-denied', 'Você não faz parte desta clínica.');
    if (!pac.exists) throw new HttpsError('not-found', 'Paciente não encontrado.');
    await db.collection('clinicas').doc(clinicaId).collection('acessos').add({
        ...clinicaAcessos.linhaDeLog({ acao: 'abriu', uid: request.auth.uid, pacienteId, nomePaciente: pac.data().name }),
        em: FieldValue.serverTimestamp(),
    });
    return { ok: true };
});

// Dados clínicos do paciente da clínica (etapa 3b): alergias e medidas. Ficam em clinicas/{c}/pacientes/{p}/clinico/dados,
// que as regras negam ao cliente; só estas duas Functions leem/gravam, e cada uso vira linha do log de acessos.
const clinicaClinico = require("./clinicaClinico.js");
async function membroClinicoOuErro(db, request, exigeEscrita) {
    if (!request.auth) throw new HttpsError('unauthenticated', 'Entre na sua conta.');
    const clinicaId = String(request.data?.clinicaId || ''), pacienteId = String(request.data?.pacienteId || '');
    if (!clinicaId || !pacienteId) throw new HttpsError('invalid-argument', 'Pedido inválido.');
    const [eu, pac] = await Promise.all([
        db.doc(`clinicas/${clinicaId}/membros/${request.auth.uid}`).get(),
        db.doc(`clinicas/${clinicaId}/pacientes/${pacienteId}`).get(),
    ]);
    if (!eu.exists || eu.data().ativo !== true) throw new HttpsError('permission-denied', 'Você não faz parte desta clínica.');
    const papeis = Array.isArray(eu.data().papeis) ? eu.data().papeis : [];
    const pode = exigeEscrita ? clinicaClinico.podeEscrever(papeis) : clinicaClinico.podeLer(papeis);
    if (!pode) throw new HttpsError('permission-denied', exigeEscrita ? 'Seu papel não permite alterar dados clínicos.' : 'Seu papel não permite ver dados clínicos.');
    if (!pac.exists) throw new HttpsError('not-found', 'Paciente não encontrado.');
    return { clinicaId, pacienteId, paciente: pac.data() };
}
const logClinico = (db, { clinicaId, pacienteId, paciente }, uid, acao) => db.collection('clinicas').doc(clinicaId).collection('acessos').add({
    ...clinicaAcessos.linhaDeLog({ acao, uid, pacienteId, nomePaciente: paciente.name }), em: FieldValue.serverTimestamp(),
});

exports.lerDadosClinicosPaciente = onCall({ region: 'southamerica-east1', cors: ALLOWED_CORS_ORIGINS }, async (request) => {
    const db = getFirestore();
    const ctx = await membroClinicoOuErro(db, request, false);
    const s = await db.doc(`clinicas/${ctx.clinicaId}/pacientes/${ctx.pacienteId}/clinico/dados`).get();
    await logClinico(db, ctx, request.auth.uid, 'abriu_clinico');   // sem log não entrega: a leitura é auditada
    const d = s.exists ? s.data() : {};
    return { alergias: d.alergias || [], medidas: d.medidas || [] };
});

exports.salvarDadosClinicosPaciente = onCall({ region: 'southamerica-east1', cors: ALLOWED_CORS_ORIGINS }, async (request) => {
    const db = getFirestore();
    const ctx = await membroClinicoOuErro(db, request, true);
    const { dados, erros } = clinicaClinico.validarClinico(request.data?.dados || {});
    if (erros.length) throw new HttpsError('invalid-argument', erros[0]);
    await db.doc(`clinicas/${ctx.clinicaId}/pacientes/${ctx.pacienteId}/clinico/dados`).set({ ...dados, atualizadoPor: request.auth.uid, atualizadoEm: FieldValue.serverTimestamp() });
    // Aviso sim/não para a recepção (sem dizer a qual substância).
    await db.doc(`clinicas/${ctx.clinicaId}/pacientes/${ctx.pacienteId}`).update({ temAlergia: clinicaClinico.temAlergia(dados.alergias) });
    await logClinico(db, ctx, request.auth.uid, 'editou_clinico');
    return { ok: true, ...dados };
});

// Agenda e fila (etapa 4). O cliente nunca grava em clinicas/{c}/agendamentos: tudo passa por estas Functions, com transação.
// Horário = dia 'AAAA-MM-DD' + minutos desde 00:00 (hora local da clínica). Lógica pura em functions/clinicaAgenda.js.
const clinicaAgenda = require("./clinicaAgenda.js");
async function membroAgendaOuErro(db, request) {
    if (!request.auth) throw new HttpsError('unauthenticated', 'Entre na sua conta.');
    const clinicaId = String(request.data?.clinicaId || '');
    if (!clinicaId) throw new HttpsError('invalid-argument', 'Pedido inválido.');
    const eu = await db.doc(`clinicas/${clinicaId}/membros/${request.auth.uid}`).get();
    if (!eu.exists || eu.data().ativo !== true) throw new HttpsError('permission-denied', 'Você não faz parte desta clínica.');
    return { clinicaId, papeis: Array.isArray(eu.data().papeis) ? eu.data().papeis : [], membro: eu.data() };
}

exports.marcarAgendamentoClinica = onCall({ region: 'southamerica-east1', cors: ALLOWED_CORS_ORIGINS }, async (request) => {
    const db = getFirestore();
    const { clinicaId, papeis } = await membroAgendaOuErro(db, request);
    if (!papeis.some((p) => clinicaAgenda.PAPEIS_RECEPCAO.includes(p))) throw new HttpsError('permission-denied', 'Só a recepção ou o administrador marca horários.');
    const d = request.data || {};
    const pedido = { tipo: String(d.tipo || ''), pacienteId: String(d.pacienteId || ''), profissionalUid: String(d.profissionalUid || ''), salaId: String(d.salaId || ''), especialidade: String(d.especialidade || '').trim().slice(0, 60),
        dia: String(d.dia || ''), inicioMin: d.inicioMin, duracaoMin: d.duracaoMin, observacao: String(d.observacao || '').trim() };
    const erros = clinicaAgenda.validarPedido({ ...pedido, duracaoMin: pedido.duracaoMin ?? clinicaAgenda.DURACAO_PADRAO_MIN });
    if (erros.length) throw new HttpsError('invalid-argument', erros[0]);
    const encaixe = pedido.tipo === 'encaixe';
    const [prof, pac, clin, sala] = await Promise.all([
        db.doc(`clinicas/${clinicaId}/membros/${pedido.profissionalUid}`).get(),
        db.doc(`clinicas/${clinicaId}/pacientes/${pedido.pacienteId}`).get(),
        db.doc(`clinicas/${clinicaId}`).get(),
        pedido.salaId ? db.doc(`clinicas/${clinicaId}/salas/${pedido.salaId}`).get() : Promise.resolve(null),
    ]);
    if (!prof.exists || prof.data().ativo !== true) throw new HttpsError('failed-precondition', 'Esse profissional não está ativo na clínica.');
    if (!clinicaAgenda.profissionalPodeAtender(prof.data(), pedido.tipo)) throw new HttpsError('failed-precondition', 'Esse profissional não está habilitado para este tipo de atendimento.');
    if (pedido.especialidade && !clinicaAgenda.temEspecialidade(prof.data(), pedido.especialidade)) throw new HttpsError('failed-precondition', 'Esse profissional não atende essa especialidade.');
    if (!pac.exists || pac.data().arquivado === true) throw new HttpsError('failed-precondition', 'Paciente não encontrado ou arquivado.');
    if (sala && (!sala.exists || sala.data().ativa === false)) throw new HttpsError('failed-precondition', 'Essa sala não está ativa.');
    const duracaoMin = Number(pedido.duracaoMin) || prof.data().duracaoMin || clin.data()?.config?.duracaoPadraoMin || clinicaAgenda.DURACAO_PADRAO_MIN;
    if (!encaixe) {
        if (!clinicaAgenda.dentroDoExpediente(clin.data()?.config?.expediente, pedido.dia, Number(pedido.inicioMin), duracaoMin)) throw new HttpsError('failed-precondition', 'Esse horário está fora do expediente da clínica.');
        const bl = await db.collection('clinicas').doc(clinicaId).collection('bloqueios').where('dia', '==', pedido.dia).get();
        const b = clinicaAgenda.acharBloqueio(bl.docs.map((x) => x.data()), { dia: pedido.dia, inicioMin: Number(pedido.inicioMin), duracaoMin, profissionalUid: pedido.profissionalUid, salaId: pedido.salaId });
        if (b) throw new HttpsError('failed-precondition', `Horário bloqueado (${clinicaAgenda.hhmm(b.inicioMin)}–${clinicaAgenda.hhmm(b.fimMin)})${b.motivo ? ': ' + b.motivo : ''}.`);
    }
    const remarcarDe = String(d.remarcarDe || '');
    const col = db.collection('clinicas').doc(clinicaId).collection('agendamentos');
    const agora = Timestamp.now();
    const novoId = await db.runTransaction(async (tx) => {
        if (!encaixe) {
            const doDia = await tx.get(col.where('dia', '==', pedido.dia));
            const existentes = doDia.docs.map((x) => ({ id: x.id, ...x.data() }));
            const c = clinicaAgenda.acharConflito(existentes, { profissionalUid: pedido.profissionalUid, salaId: pedido.salaId, inicioMin: Number(pedido.inicioMin), duracaoMin }, remarcarDe);
            if (c) throw new HttpsError('failed-precondition', c.tipo === 'sala' ? `A sala já está ocupada às ${clinicaAgenda.hhmm(c.com.inicioMin)}.` : `O profissional já tem atendimento às ${clinicaAgenda.hhmm(c.com.inicioMin)}.`);
        }
        let antigo = null;
        if (remarcarDe) {
            antigo = await tx.get(col.doc(remarcarDe));
            if (!antigo.exists || !['agendado', 'confirmado'].includes(antigo.data().situacao)) throw new HttpsError('failed-precondition', 'Só dá para remarcar horário agendado ou confirmado.');
        }
        const ref = col.doc();
        tx.set(ref, {
            pacienteId: pedido.pacienteId, pacienteNome: String(pac.data().name || '').slice(0, 120), profissionalUid: pedido.profissionalUid, salaId: pedido.salaId, especialidade: pedido.especialidade,
            tipo: pedido.tipo, semHorario: encaixe, dia: pedido.dia, inicioMin: encaixe ? null : Number(pedido.inicioMin), duracaoMin,
            situacao: encaixe ? 'chegou' : 'agendado', situacoes: [{ situacao: encaixe ? 'chegou' : 'agendado', uid: request.auth.uid, em: agora }],
            chegouMs: encaixe ? agora.toMillis() : null, prioridade: false, observacao: pedido.observacao, remarcadoDe: remarcarDe,
            criadoPor: request.auth.uid, criadoEm: FieldValue.serverTimestamp(),
        });
        if (antigo) tx.update(antigo.ref, { situacao: 'remarcado', remarcadoPara: ref.id, situacoes: FieldValue.arrayUnion({ situacao: 'remarcado', uid: request.auth.uid, em: agora }) });
        return ref.id;
    });
    return { ok: true, id: novoId };
});

exports.mudarSituacaoAgendamentoClinica = onCall({ region: 'southamerica-east1', cors: ALLOWED_CORS_ORIGINS }, async (request) => {
    const db = getFirestore();
    const { clinicaId, papeis, membro } = await membroAgendaOuErro(db, request);
    const id = String(request.data?.id || ''), para = String(request.data?.situacao || ''), salaId = String(request.data?.salaId || '');
    const prioridade = request.data?.prioridade;
    if (!id) throw new HttpsError('invalid-argument', 'Pedido inválido.');
    const col = db.collection('clinicas').doc(clinicaId).collection('agendamentos');
    await db.runTransaction(async (tx) => {
        const s = await tx.get(col.doc(id));
        if (!s.exists) throw new HttpsError('not-found', 'Agendamento não encontrado.');
        const a = s.data();
        if (typeof prioridade === 'boolean' && !para) {   // marca de prioridade (idoso, gestante...): decisão manual da recepção
            if (!papeis.some((p) => clinicaAgenda.PAPEIS_RECEPCAO.includes(p))) throw new HttpsError('permission-denied', 'Só a recepção marca prioridade.');
            if (a.situacao !== 'chegou') throw new HttpsError('failed-precondition', 'Prioridade vale para quem está na fila.');
            tx.update(s.ref, { prioridade }); return;
        }
        const uid = request.auth.uid;
        // A sala escolhida na hora (a lotação muda ao longo do dia) precisa existir e estar ativa.
        if (salaId) {
            const sala = await tx.get(db.doc(`clinicas/${clinicaId}/salas/${salaId}`));
            if (!sala.exists || sala.data().ativa === false) throw new HttpsError('failed-precondition', 'Sala inválida ou desativada.');
        }
        // Trocar de sala no meio do atendimento: só quem está atendendo (ou o administrador), e a sala nova tem de estar livre.
        if (request.data?.trocarSala === true) {
            if (a.situacao !== 'em_atendimento') throw new HttpsError('failed-precondition', 'Só dá para trocar de sala durante o atendimento.');
            if (!salaId) throw new HttpsError('invalid-argument', 'Escolha a sala.');
            if (!papeis.includes('admin') && a.profissionalUid !== uid) throw new HttpsError('permission-denied', 'Só quem está atendendo troca a sala.');
            const doDiaT = await tx.get(col.where('dia', '==', a.dia));
            if (doDiaT.docs.some((x) => x.id !== id && x.data().situacao === 'em_atendimento' && x.data().salaId === salaId)) throw new HttpsError('failed-precondition', 'Essa sala está em uso agora.');
            tx.update(s.ref, { salaId, situacoes: FieldValue.arrayUnion({ situacao: 'em_atendimento', uid, em: Timestamp.now(), trocouSala: salaId }) });
            return;
        }
        const salaVinculada = clinicaAgenda.salaVinculada(membro, salaId || a.salaId);
        const negado = clinicaAgenda.motivoNegado({ de: a.situacao, para, papeis, uid, profissionalUid: a.profissionalUid, salaVinculada, podeTipo: clinicaAgenda.profissionalPodeAtender(membro, a.tipo) });
        if (negado) throw new HttpsError('permission-denied', negado);
        const campos = { situacao: para, situacoes: FieldValue.arrayUnion({ situacao: para, uid, em: Timestamp.now() }) };
        // Quem atende na sala do agendamento pode assumir o paciente de outro profissional: o atendimento passa a ser dele (fica no histórico `situacoes`).
        const assumiu = para === 'em_atendimento' && a.profissionalUid !== uid && !papeis.includes('admin');
        if (assumiu) campos.profissionalUid = uid;
        const profDoAtendimento = assumiu ? uid : a.profissionalUid;
        if (para === 'chegou') campos.chegouMs = Date.now();
        if (para === 'em_atendimento') {
            campos.chamadoMs = Date.now();
            const doDia = await tx.get(col.where('dia', '==', a.dia));
            const outros = doDia.docs.filter((x) => x.id !== id).map((x) => ({ id: x.id, ...x.data() })).filter((x) => x.situacao === 'em_atendimento');
            if (outros.some((x) => x.profissionalUid === profDoAtendimento)) throw new HttpsError('failed-precondition', 'Termine o atendimento em andamento antes de chamar o próximo.');
            const salaUsada = salaId || a.salaId;
            if (salaUsada && outros.some((x) => x.salaId === salaUsada)) throw new HttpsError('failed-precondition', 'Essa sala está em uso agora.');
            if (salaId) campos.salaId = salaId;
        }
        tx.update(s.ref, campos);
    });
    return { ok: true };
});

// Lembrete de atendimento (etapa 4c): a recepção envia manualmente, por e-mail (aqui, via Resend) ou registra o envio por WhatsApp
// (o texto sai pelo wa.me no navegador; aqui só entra no histórico). Conteúdo mínimo, sem dado clínico (functions/clinicaLembrete.js).
const clinicaLembrete = require("./clinicaLembrete.js");
exports.enviarLembreteAgendamentoClinica = onCall({ secrets: [resendKey], region: 'southamerica-east1', cors: ALLOWED_CORS_ORIGINS }, async (request) => {
    const db = getFirestore();
    const { clinicaId, papeis } = await membroAgendaOuErro(db, request);
    if (!papeis.some((p) => clinicaAgenda.PAPEIS_RECEPCAO.includes(p))) throw new HttpsError('permission-denied', 'Só a recepção ou o administrador envia lembretes.');
    const id = String(request.data?.id || ''), canal = request.data?.canal === 'whatsapp' ? 'whatsapp' : 'email';
    if (!id) throw new HttpsError('invalid-argument', 'Pedido inválido.');
    const ref = db.doc(`clinicas/${clinicaId}/agendamentos/${id}`);
    const ag = await ref.get();
    if (!ag.exists) throw new HttpsError('not-found', 'Agendamento não encontrado.');
    const a = ag.data();
    const negado = clinicaLembrete.motivoNaoEnviar({ situacao: a.situacao, semHorario: a.semHorario === true, lembretes: a.lembretes || [], agoraMs: Date.now() });
    if (negado) throw new HttpsError('failed-precondition', negado);
    if (canal === 'email') {
        const [pac, clin, prof] = await Promise.all([db.doc(`clinicas/${clinicaId}/pacientes/${a.pacienteId}`).get(), db.doc(`clinicas/${clinicaId}`).get(), db.doc(`clinicas/${clinicaId}/membros/${a.profissionalUid}`).get()]);
        const email = String(pac.exists ? pac.data().email || '' : '').trim();
        if (!clinicaLembrete.emailValido(email)) throw new HttpsError('failed-precondition', 'O paciente não tem e-mail válido cadastrado.');
        const m = clinicaLembrete.montarLembrete({ clinicaNome: clin.data()?.nome, pacienteNome: a.pacienteNome, dia: a.dia, inicioMin: a.inicioMin, profissionalNome: prof.exists ? prof.data().nome || '' : '', telefoneClinica: clin.data()?.telefone || '' });
        try {
            const r = await new Resend(getResendKey()).emails.send({ from: 'RegexMed <noreply@mail.regexmed.com.br>', to: email, subject: m.assunto, html: m.html, text: m.texto });
            if (r.error) throw new Error(`${r.error.name ? r.error.name + ': ' : ''}${r.error.message}`);
        } catch (e) {
            logger.warn('lembrete_email_falhou', { clinicaId, message: e.message });
            throw new HttpsError('unavailable', 'Não foi possível enviar o e-mail agora. Tente de novo em instantes.');
        }
    }
    await ref.update({ lembretes: FieldValue.arrayUnion({ canal, uid: request.auth.uid, emMs: Date.now() }) });   // só canal, quem e quando; nunca o contato
    return { ok: true };
});
