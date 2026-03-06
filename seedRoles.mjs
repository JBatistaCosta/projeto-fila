import { initializeApp } from "firebase/app";
import { getFirestore, collection, getDocs, addDoc, query, where } from "firebase/firestore";

const app = initializeApp({
    apiKey: "AIzaSyB7vn_hqxOIbdi3NjF54_l_wUdHR166wxY",
    authDomain: "fila-atendimento-472912.firebaseapp.com",
    projectId: "fila-atendimento-472912",
    storageBucket: "fila-atendimento-472912.firebasestorage.app",
    messagingSenderId: "3576032082",
    appId: "1:3576032082:web:82a9beeef02344889da88b",
});
const db = getFirestore(app);

const defaultRoles = [
    { name: 'Médico', name_female: 'Médica', acronym: 'MED', cbo: '2251-25', description: 'Profissional médico com CRM.', is_system: true, institution_id: null, permissions: { can_prescribe: true }, required_fields: [{ key: 'councilNumber', name: 'Nº do CRM', type: 'text', required: true }], created_at: new Date() },
    { name: 'Enfermeiro', name_female: 'Enfermeira', acronym: 'ENF', cbo: '2235-05', is_system: true, institution_id: null, permissions: { can_manage_nursing: true }, required_fields: [{ key: 'councilNumber', name: 'Nº do COREN', type: 'text', required: true }], created_at: new Date() },
    { name: 'Recepcionista', name_female: 'Recepcionista', acronym: 'REC', cbo: '4221-10', is_system: true, institution_id: null, permissions: { can_manage_queue: true }, required_fields: [], created_at: new Date() }
];

async function run() {
    console.log("Checando roles globais...");
    const q = query(collection(db, 'app_roles'), where('institution_id', '==', null));
    const snap = await getDocs(q);
    console.log(`Encontrados ${snap.size} roles globais.`);
    if (snap.empty) {
        console.log("Injetando default roles...");
        for (const r of defaultRoles) {
            await addDoc(collection(db, 'app_roles'), r);
        }
        console.log("Injeção completada.");
    }
    process.exit(0);
}
run().catch(console.error);
