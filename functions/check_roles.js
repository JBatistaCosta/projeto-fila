const { initializeApp, cert } = require('firebase-admin/app');
const { getFirestore } = require('firebase-admin/firestore');
const fs = require('fs');

async function checkRoles() {
    try {
        // Iniciar Firebase Admin
        // No conflict workspace, firebase-admin might be installed for functions
        initializeApp({ projectId: 'fila-atendimento-472912' });
        const db = getFirestore();

        console.log('--- FETCHING app_roles ---');
        const rolesSnap = await db.collection('app_roles').get();
        const roles = [];
        rolesSnap.forEach(d => {
            roles.push({ id: d.id, ...d.data() });
        });
        console.log(`Found ${roles.length} documents in app_roles.`);
        roles.forEach(r => {
            console.log(`- ID: ${r.id} | Name: ${r.name} | Acronym: ${r.acronym}`);
        });

        console.log('\n--- CHECKING A SPECIFIC SAMPLE ROLE ID: 1ObAjQUIHzaC34MqOMKl ---');
        const sampleDoc = await db.collection('app_roles').doc('1ObAjQUIHzaC34MqOMKl').get();
        if (sampleDoc.exists) {
             console.log('Document FOUND in app_roles!');
             console.log(JSON.stringify(sampleDoc.data(), null, 2));
        } else {
             console.log('Document NOT FOUND in app_roles.');
        }

    } catch (err) {
        console.error('Error:', err);
    }
}

checkRoles();
