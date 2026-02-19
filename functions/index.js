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
    // Busca o documento do usuário que está chamando a função
    // Precisamos garantir que establishmentId venha do request.data
    if (!establishmentId) {
         throw new HttpsError('invalid-argument', 'Establishment ID is required.');
    }

    const callerDoc = await db.doc(`establishments/${establishmentId}/users/${request.auth.uid}`).get();
    const callerData = callerDoc.data();

    // Permite se for o dono do estabelecimento OU se tiver a role 'admin'
    // O 'dono' é definido como o UID sendo igual ao establishmentId (padrão do sistema multi-tenant simples ou convenção adotada)
    // Se essa convenção não for verdadeira, essa lógica precisaria ser revista.
    const isOwner = request.auth.uid === establishmentId;
    
    // Verifica se callerData existe antes de acessar roles
    const isAdmin = callerData && callerData.roles && callerData.roles.includes('admin');

    if (!isOwner && !isAdmin) {
        throw new HttpsError('permission-denied', 'Only admins or the establishment owner can manage users.');
    }
    // ------------------------------

    try {
        let uid;
        if (userIdToUpdate) {
            // Update existing user
            uid = userIdToUpdate;
            const updateParams = {
                email: email,
                displayName: fullName
            };
            if (password && password.length >= 6) {
                updateParams.password = password;
            }
            await auth.updateUser(uid, updateParams);
        } else {
            // Create new user
            const userRecord = await auth.createUser({
                email: email,
                password: password,
                displayName: fullName
            });
            uid = userRecord.uid;
        }

        // Update Firestore User Document
        const userDocData = {
            fullName,
            email,
            roles, // Array of role IDs
            birthDate: birthDate || null,
            cpf: cpf || null,
            councilNumber: councilNumber || null,
            councilAcronym: councilAcronym || null,
            sexo: sexo || null,
            updatedAt: new Date(),
            createdAt: userIdToUpdate ? undefined : new Date() // Only set created at for new
        };

        // Remove undefined keys
        Object.keys(userDocData).forEach(key => userDocData[key] === undefined && delete userDocData[key]);

        await db.doc(`establishments/${establishmentId}/users/${uid}`).set(userDocData, { merge: true });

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
        await db.doc(`establishments/${establishmentId}/users/${userId}`).delete();
        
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
    "establishments/{establishmentId}/patients/{patientId}",
    (event) => {
        // The event.data object contains the before and after states of the document.
        // The event.params object contains the wildcard values from the path.
        logger.info(`Detectada alteração no paciente: ${event.params.patientId} no estabelecimento ${event.params.establishmentId}`);
        
        // The archivePatientData function from history.js will handle the logic.
        // It needs the full change event and context parameters.
        return archivePatientData(event.data, event);
    }
);
