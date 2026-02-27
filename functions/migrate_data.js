const { initializeApp, cert } = require('firebase-admin/app');
const { getFirestore } = require('firebase-admin/firestore');
const { getAuth } = require('firebase-admin/auth');

let app;
try {
    const serviceAccount = require('./serviceAccountKey.json');
    app = initializeApp({
        credential: cert(serviceAccount)
    });
} catch (error) {
    console.error("\n[ERRO DE AUTENTICAÇÃO]");
    console.error("O arquivo 'serviceAccountKey.json' não foi encontrado na pasta 'functions/'.");
    console.error("Siga os passos do painel para baixar a chave no Console do Firebase:");
    console.error("Configurações do Projeto -> Contas de Serviço -> Gerar nova chave privada.");
    console.error("Salve o arquivo baixado como 'serviceAccountKey.json' dentro da pasta 'functions' e rode o comando novamente.\n");
    process.exit(1);
}

const db = getFirestore(app);
const auth = getAuth(app);

async function runMigration() {
    console.log("================================================");
    console.log("INICIANDO MIGRAÇÃO: V1 (establishments) -> V2 (institutions)");
    console.log("Modo de Segurança Ativado: NENHUM DADO ANTIGO SERÁ APAGADO.");
    console.log("================================================\n");

    const establishmentsRef = db.collection('establishments');
    const establishmentsSnap = await establishmentsRef.get();

    if (establishmentsSnap.empty) {
        console.log("Nenhum estabelecimento antigo encontrado para migrar. Encerrando.");
        return;
    }

    console.log(`Encontrados ${establishmentsSnap.size} estabelecimentos para migração.\n`);

    for (const estDoc of establishmentsSnap.docs) {
        const userId = estDoc.id; // No formato V1, o ID da clínica era o UID do criador.
        console.log(`----> Processando migração para a clínica de dono UID: ${userId}`);

        try {
            // 1. Tentar pegar informações do usuário dono para nomear a clínica.
            let ownerEmail = `usuario_${userId.substring(0, 5)}@legado.com`;
            let ownerName = "Usuário Desconhecido";
            try {
                const userRecord = await auth.getUser(userId);
                ownerEmail = userRecord.email || ownerEmail;
                ownerName = userRecord.displayName || ownerName;
            } catch (authError) {
                console.warn(`[Aviso] Usuário ${userId} não encontrado no Firebase Auth. Dados falsos serão usados.`);
            }

            // 2. Tentar Ler Configurações Locais
            const configSnap = await estDoc.ref.collection('config').doc('display').get();
            let establishmentName = `Clínica Legado de ${ownerName}`;

            if (configSnap.exists) {
                const confData = configSnap.data();
                if (confData.businessName) establishmentName = confData.businessName;
            }

            // 3. Criar nova Instituição V2
            const newInstRef = await db.collection('institutions').add({
                name: establishmentName,
                legacyUserId: userId,      // Flag para sabermos de onde veio
                migratedAt: new Date(),
                createdBy: userId
            });
            const newInstId = newInstRef.id;

            console.log(`      [+] Criada Instituição V2 (ID: ${newInstId}) - Nome: ${establishmentName}`);

            // 4. Migrar (Atualizar) o Perfil do Dono (user_profiles/userId)
            await db.collection('user_profiles').doc(userId).set({
                email: ownerEmail,
                name: ownerName,
                isSuperAdmin: false, // Por padrão, não transformar todo mundo em SuperAdmin
                activeInstitutionId: newInstId,
                institutions: [newInstId]
            }, { merge: true });

            console.log(`      [+] Perfil Global do usuário ${ownerEmail} criado/atualizado.`);

            // 5. Vincular o Dono dentro da estrutura interna da Institucional (/institutions/{id}/users/)
            await newInstRef.collection('users').doc(userId).set({
                roles: ['ADM'],
                email: ownerEmail,
                userId: userId,
                addedAt: new Date(),
                isLegacyOwner: true
            });
            console.log(`      [+] Usuário incluído na lista interna da Instituição com cargo [ADM].`);

            // 6. Copiar Subcoleções CRUD (Patients, LED, Config, Prescriptions...)
            await copyCollection(estDoc.ref.collection('patients'), newInstRef.collection('patients'));
            await copyCollection(estDoc.ref.collection('config'), newInstRef.collection('config'));
            await copyCollection(estDoc.ref.collection('historic_patients'), newInstRef.collection('historic_patients'));
            await copyCollection(estDoc.ref.collection('prescription_templates'), newInstRef.collection('prescription_templates'));

            // 7. Marcar Estabelcimento antigo como "Migrado" (Backup Trigger)
            await estDoc.ref.set({
                migrated: true,
                migratedToInstitutionId: newInstId,
                migratedAt: new Date()
            }, { merge: true });

            console.log(`----> [SUCESSO] Migração da clínica ${userId} finalizada com sucesso.\n`);

        } catch (error) {
            console.error(`----> [ERRO CRÍTICO] Falha ao processar estabelecimento ${userId}:`, error);
        }
    }

    console.log("================================================");
    console.log("MIGRAÇÃO CONCLUÍDA!");
    console.log("Lembrete: O diretório /establishments não foi apagado por segurança. Ele serve de backup.");
    console.log("================================================\n");
}

/**
 * Função Auxiliar para copiar rigorosamente o conteúdo de uma subcoleção para outra.
 */
async function copyCollection(sourceCollectionRef, targetCollectionRef) {
    const snap = await sourceCollectionRef.get();
    if (snap.empty) return;

    let count = 0;
    const batch = db.batch(); // Processa emotes para mais performance

    for (const doc of snap.docs) {
        const newDataRef = targetCollectionRef.doc(doc.id); // Mantém o mesmo ID interno
        batch.set(newDataRef, doc.data());
        count++;

        // Limite do Firestore Batch é 500 ops.
        if (count % 450 === 0) {
            await batch.commit();
            console.log(`          Copiados ${count} documentos em ${targetCollectionRef.id}...`);
            // Reinicia um novo batch se a lista for massiva
        }
    }

    if (count > 0 && count % 450 !== 0) {
        await batch.commit();
    }

    console.log(`      [+] Coleção copiada (${targetCollectionRef.path}) -> ${count} itens.`);
}

// Executar
runMigration()
    .then(() => process.exit(0))
    .catch((e) => {
        console.error("Erro geral na migração:", e);
        process.exit(1);
    });
