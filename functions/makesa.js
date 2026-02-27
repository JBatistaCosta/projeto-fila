const { initializeApp, cert } = require('firebase-admin/app');
const { getFirestore } = require('firebase-admin/firestore');
const { getAuth } = require('firebase-admin/auth');

initializeApp({
    credential: cert("C:/Users/jbati/AppData/Roaming/firebase/headneurotico_gmail_com_application_default_credentials.json"),
    projectId: "fila-atendimento-472912"
});

const db = getFirestore();
const auth = getAuth();

async function makeSuperAdmin(email) {
    try {
        const user = await auth.getUserByEmail(email);
        await db.collection('user_profiles').doc(user.uid).set({
            email: email,
            isSuperAdmin: true
        }, { merge: true });
        console.log("Successfully made " + email + " a Super Admin!");
    } catch (e) {
        console.error("Error:", e);
    }
}

makeSuperAdmin("headneurotico@gmail.com");
