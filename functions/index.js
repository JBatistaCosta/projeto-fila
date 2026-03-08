const { onDocumentUpdated } = require("firebase-functions/v2/firestore");
const { onRequest, onCall, HttpsError } = require("firebase-functions/v2/https");
const { initializeApp } = require("firebase-admin/app");
const { getFirestore } = require("firebase-admin/firestore");
const textToSpeech = require('@google-cloud/text-to-speech');
const logger = require("firebase-functions/logger");
const { archivePatientData } = require("./history.js");
const { getAuth } = require("firebase-admin/auth");

// Initialize Firebase and Text-to-Speech client
initializeApp();
const ttsClient = new textToSpeech.TextToSpeechClient();

/**
 * Generates speech from text using Google Cloud Text-to-Speech API.
 * This function is called via HTTPS request from the client-side application.
 */
exports.generateSpeech = onRequest({ cors: true }, async (req, res) => {
    // 1. Verificar Autenticação
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
        res.status(403).send('Unauthorized');
        return;
    }
    const idToken = authHeader.split('Bearer ')[1];

    try {
        await getAuth().verifyIdToken(idToken);
    } catch (error) {
        logger.error("Token inválido", error);
        res.status(403).send('Invalid Token');
        return;
    }
    // Check for POST request and text body
    if (req.method !== 'POST' || !req.body.text) {
        logger.error("Requisição inválida para generateSpeech.");
        res.status(400).send("Requisição inválida. Use POST e forneça um corpo de texto.");
        return;
    }

    const text = req.body.text;
    logger.info(`Gerando áudio para o texto: "${text}"`);

    const request = {
        input: { text: text },
        voice: {
            languageCode: 'pt-BR',
            name: 'pt-BR-Standard-A', // Voz feminina padrão
            ssmlGender: 'FEMALE',
        },
        audioConfig: {
            audioEncoding: 'LINEAR16', // Formato de áudio PCM
            sampleRateHertz: 24000,
        },
    };

    try {
        const [response] = await ttsClient.synthesizeSpeech(request);
        const audioData = response.audioContent.toString('base64');
        const mimeType = `audio/l16; rate=${request.audioConfig.sampleRateHertz}`;

        res.json({ audioData, mimeType });
    } catch (error) {
        logger.error("Erro ao sintetizar a fala:", error);
        res.status(500).send("Erro ao gerar o áudio.");
    }
});

/**
 * Creates an Institution. Restricted to SuperAdmin.
 */
exports.createInstitution = onCall(async (request) => {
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

    const { name, adminEmail, adminPassword } = request.data;
    if (!name || !adminEmail || !adminPassword) {
        throw new HttpsError('invalid-argument', 'Nome, Email e Senha Administrativa são obrigatórios.');
    }

    try {
        const instRef = await db.collection('institutions').add({
            name: name,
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
exports.secureInviteUser = onCall(async (request) => {
    if (!request.auth) {
        throw new HttpsError('unauthenticated', 'The function must be called while authenticated.');
    }

    const { email, fullName, roles, observation, cpf, gender, establishmentId, customFields, councilNumber, councilAcronym, councilCustomAcronym } = request.data;

    // For SaaS super admin, establishmentId might be null.
    // We adjust the rule: if creating a global SaaS user, only SuperAdmins can do it.
    // If creating a local user, local admins can do it.

    const db = getFirestore();
    const auth = getAuth();

    let isSuperAdmin = false;
    const profileSnap = await db.collection('user_profiles').doc(request.auth.uid).get();
    if (profileSnap.exists && profileSnap.data().isSuperAdmin === true) {
        isSuperAdmin = true;
    }

    if (!establishmentId && !isSuperAdmin) {
        throw new HttpsError('permission-denied', 'Apenas SuperAdmins podem convidar usuários globais SaaS.');
    }

    if (establishmentId && !isSuperAdmin) {
        const callerDoc = await db.doc(`institutions/${establishmentId}/users/${request.auth.uid}`).get();
        const callerData = callerDoc.data();
        const isAdmin = callerData && callerData.roles && (callerData.roles.includes('admin') || callerData.roles.includes('ADM'));
        if (!isAdmin) {
            throw new HttpsError('permission-denied', 'Apenas administradores locais podem gerenciar usuários nesta instituição.');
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
            councilNumber: councilNumber || null,
            councilAcronym: councilAcronym || null,
            councilCustomAcronym: councilCustomAcronym || null,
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
                councilNumber: councilNumber || null,
                councilAcronym: councilAcronym || null,
                councilCustomAcronym: councilCustomAcronym || null,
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
            actor_uid: request.auth.uid,
            actor_email: request.auth.token.email,
            target_uid: uid,
            target_email: email,
            establishment_id: establishmentId || 'SAAS_GLOBAL',
            details: `Convite enviado/atualizado. Cargos: ${roles.join(', ')}`,
            created_at: now
        });

        return { success: true, uid: uid, isNewUser };

    } catch (error) {
        logger.error("Error managing user:", error);
        throw new HttpsError('internal', error.message);
    }
});

/**
 * Revokes or Restores user access and logs it.
 */
exports.manageStaffStatus = onCall(async (request) => {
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
        const isAdmin = callerData && callerData.roles && (callerData.roles.includes('admin') || callerData.roles.includes('ADM'));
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
exports.assignInstitutionAdmin = onCall(async (request) => {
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

            // Ensure activeInstitutionId points to this institution
            await db.doc(`user_profiles/${userId}`).set({
                activeInstitutionId: institutionId,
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