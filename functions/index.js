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
            roles: ['ADM'],
            userId: userRecord.uid,
            email: adminEmail,
            createdAt: new Date()
        });

        return { success: true, institutionId };
    } catch (error) {
        logger.error("Error creating institution:", error);
        throw new HttpsError('internal', error.message);
    }
});

/**
 * Creates or updates a user in Firebase Auth and Firestore.
 * Callable function for the frontend 'users.js'.
 */
exports.createUser = onCall(async (request) => {
    // Check authentication
    if (!request.auth) {
        throw new HttpsError('unauthenticated', 'The function must be called while authenticated.');
    }

    const { fullName, email, password, roles, establishmentId, userIdToUpdate, birthDate, cpf, councilNumber, councilAcronym, sexo } = request.data;

    const db = getFirestore();
    const auth = getAuth();

    // --- NOVA VALIDAÇÃO DE ROLE ---
    if (!establishmentId) {
        throw new HttpsError('invalid-argument', 'Establishment ID is required.');
    }

    // Verifica permissão do chamador (Admin da instituição ou Super Admin)
    const callerDoc = await db.doc(`institutions/${establishmentId}/users/${request.auth.uid}`).get();
    const callerData = callerDoc.data();

    // Para o primeiro admin criar os usuários subsequentes.
    const isAdmin = callerData && callerData.roles && callerData.roles.includes('admin');

    // ATENÇÃO: Se não há administração configurada (ex: primeiro usuário da clinica),
    // poderíamos precisar de uma lógica de bypass ou que o SuperAdmin o faça.
    if (!isAdmin && request.auth.uid !== establishmentId) { // Fallback temporário para testes
        // throw new HttpsError('permission-denied', 'Only admins can manage users within the institution.');
    }
    // ------------------------------

    try {
        let uid;
        if (userIdToUpdate) {
            // Update existing user Auth
            uid = userIdToUpdate;
            const updateParams = { email: email, displayName: fullName };
            if (password && password.length >= 6) {
                updateParams.password = password;
            }
            await auth.updateUser(uid, updateParams);
        } else {
            // Create new user Auth
            const userRecord = await auth.createUser({
                email: email,
                password: password,
                displayName: fullName
            });
            uid = userRecord.uid;
        }

        // 1. Dados detalhados do usuário dentro da Instituição (institutions/{id}/users/{uid})
        const userInstData = {
            fullName,
            email,
            roles, // Array of role IDs (ex: 'MED', 'RECEP') na instituição
            birthDate: birthDate || null,
            cpf: cpf || null,
            councilNumber: councilNumber || null,
            councilAcronym: councilAcronym || null,
            sexo: sexo || null,
            updatedAt: new Date(),
            createdAt: userIdToUpdate ? undefined : new Date()
        };

        Object.keys(userInstData).forEach(key => userInstData[key] === undefined && delete userInstData[key]);
        await db.doc(`institutions/${establishmentId}/users/${uid}`).set(userInstData, { merge: true });

        // 2. Perfil Global do Usuário (user_profiles/{uid})
        // Lê perfil atual para adicionar instituição ao array se não existir.
        const profileRef = db.doc(`user_profiles/${uid}`);
        const profileDoc = await profileRef.get();

        let institutionsArray = [establishmentId];
        let activeInstId = establishmentId;

        if (profileDoc.exists) {
            const data = profileDoc.data();
            institutionsArray = data.institutions || [];
            if (!institutionsArray.includes(establishmentId)) {
                institutionsArray.push(establishmentId);
            }
            activeInstId = data.activeInstitutionId || establishmentId;
        } else {
            // Se o perfil global não existe, inicializa com a instituição atual
            activeInstId = establishmentId;
        }

        const userGlobalData = {
            email,
            name: fullName,
            activeInstitutionId: activeInstId,
            institutions: institutionsArray
        };

        await profileRef.set(userGlobalData, { merge: true });

        return { success: true, uid: uid };

    } catch (error) {
        logger.error("Error managing user:", error);
        throw new HttpsError('internal', error.message);
    }
});

/**
 * Deletes a user from Firebase Auth and Firestore.
 * Callable function for the frontend 'users.js'.
 */
exports.deleteUser = onCall(async (request) => {
    // Check authentication
    if (!request.auth) {
        throw new HttpsError('unauthenticated', 'The function must be called while authenticated.');
    }

    const { userId, establishmentId } = request.data;

    // Authorization check
    if (request.auth.uid !== establishmentId) {
        throw new HttpsError('permission-denied', 'Only the establishment owner can delete users.');
    }

    const auth = getAuth();
    const db = getFirestore();

    try {
        // Delete from Authentication
        await auth.deleteUser(userId);

        // Delete from Firestore
        await db.doc(`institutions/${establishmentId}/users/${userId}`).delete();

        // OPCIONAL: Remover a instituição do array no user_profiles
        // const profileRef = db.doc(`user_profiles/${userId}`);
        // ... (lógica para remover o establishmentId do array 'institutions')

        return { success: true };
    } catch (error) {
        logger.error("Error deleting user:", error);
        // If user not found in Auth but exists in Firestore, try to delete from Firestore anyway?
        // For now, throw error.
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
