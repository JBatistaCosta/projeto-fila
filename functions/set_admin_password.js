const { initializeApp, cert } = require('firebase-admin/app');
const { getAuth } = require('firebase-admin/auth');
const { getFirestore } = require('firebase-admin/firestore');

let app;
try {
    const serviceAccount = require('./serviceAccountKey.json');
    app = initializeApp({
        credential: cert(serviceAccount)
    });
} catch (error) {
    console.error("\n[ERRO DE AUTENTICAÇÃO]");
    console.error("O arquivo 'serviceAccountKey.json' não foi encontrado na pasta 'functions/'.");
    process.exit(1);
}

const auth = getAuth(app);
const db = getFirestore(app);

async function setAdminPassword(email, newPassword) {
    try {
        let user;
        try {
            // Tenta pegar o usuário
            user = await auth.getUserByEmail(email);
            // Se existir, atualiza a senha
            await auth.updateUser(user.uid, { password: newPassword });
            console.log(`\n✅ Sucesso: Senha Atualizada! O usuário ${email} já existia.`);

        } catch (e) {
            if (e.code === 'auth/user-not-found') {
                // Se não existir, CRIA O USUÁRIO
                console.log(`\n⚠️ Usuário não encontrado no Auth. Criando uma nova conta para: ${email}...`);
                user = await auth.createUser({
                    email: email,
                    password: newPassword,
                    displayName: 'Dono (Super Admin)'
                });
                console.log(`✅ Sucesso: Nova conta Super Admin criada no Firebase Auth!`);
            } else {
                throw e; // Lança outros erros (como erro de rede)
            }
        }

        // Garante que o usuário tem a Flag isSuperAdmin na raiz do Firestore
        await db.collection('user_profiles').doc(user.uid).set({
            email: email,
            isSuperAdmin: true,
            name: 'Dono (Super Admin)',
            institutions: [] // Ele pode criar instituições a partir daqui e assinar em sua lista
        }, { merge: true });
        console.log(`✅ Sucesso: Banco de Dados sincronizado. Perfil elevado globalmente.`);

        console.log(`\n--- DADOS DE ACESSO ---`);
        console.log(`Login:    ${email}`);
        console.log(`Senha:    ${newPassword}`);
        console.log(`\n-> Agora volte ao seu navegador em http://localhost:5000/admin.html e logue usando esta credencial!`);

    } catch (e) {
        console.error("\n❌ Erro Geral:", e.message);
    }
}

// Rodar
setAdminPassword('headneurotico@gmail.com', 'admin123456');
