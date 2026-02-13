const { getFirestore, FieldValue } = require('firebase-admin/firestore');

/**
 * Move um documento de uma coleção para outra.
 * @param {string} oldCollectionPath O caminho da coleção de origem.
 * @param {string} newCollectionPath O caminho da coleção de destino.
 * @param {string} documentId O ID do documento a ser movido.
 * @returns {Promise<void>}
 */
async function moveDoc(oldCollectionPath, newCollectionPath, documentId) {
    const db = getFirestore();
    const oldDocRef = db.collection(oldCollectionPath).doc(documentId);
    const newDocRef = db.collection(newCollectionPath).doc(documentId);

    try {
        const docData = await db.runTransaction(async (transaction) => {
            const doc = await transaction.get(oldDocRef);
            if (!doc.exists) {
                // O documento pode já ter sido movido ou excluído.
                console.log(`Documento ${documentId} não encontrado em ${oldCollectionPath}.`);
                return null;
            }
            const data = doc.data();
            transaction.set(newDocRef, {
                ...data,
                movedAt: FieldValue.serverTimestamp() // Adiciona um timestamp de quando foi movido
            });
            transaction.delete(oldDocRef);
            return data;
        });

        if (docData) {
            console.log(`Documento ${documentId} movido com sucesso de ${oldCollectionPath} para ${newCollectionPath}.`);
        }
    } catch (error) {
        console.error(`Erro ao mover o documento ${documentId}:`, error);
        // Considerar uma lógica de nova tentativa ou notificação de erro.
    }
}

/**
 * Função de gatilho do Firestore que observa as alterações na coleção de pacientes
 * e move os documentos para o histórico quando o status é finalizado.
 *
 * @param {object} change O objeto de alteração do documento do Firestore.
 * @param {object} context O objeto de contexto do evento.
 * @returns {Promise<void>}
 */
exports.archivePatientData = async (change, context) => {
    // Se o documento foi excluído, não há nada a fazer.
    if (!change.after.exists) {
        return null;
    }

    const data = change.after.data();
    const status = data.status;
    const establishmentId = context.params.establishmentId;
    const patientId = context.params.patientId;

    // Lista de status que indicam que o atendimento pode ser arquivado.
    const finalStatus = [
        'atendido',
        'atendido-rx',
        'nao-compareceu-triagem',
        'nao-compareceu-medico',
        'nao-compareceu-retorno'
    ];

    if (finalStatus.includes(status)) {
        console.log(`Status final detectado ('${status}') para o paciente ${patientId}. Arquivando...`);
        const oldPath = `establishments/${establishmentId}/patients`;
        const newPath = `establishments/${establishmentId}/atendimentos_historico`;
        await moveDoc(oldPath, newPath, patientId);
    }
    return null;
};
