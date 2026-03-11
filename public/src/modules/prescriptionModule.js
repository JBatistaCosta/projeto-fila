export const getPrescriptionItemBadgeHtml = (isStandardized) => {
    return isStandardized
        ? `<span class="px-2 py-0.5 mt-1 rounded text-[10px] bg-slate-100 text-slate-500 font-bold border border-slate-200">PADRONIZADO</span>`
        : `<span class="px-2 py-0.5 mt-1 rounded text-[10px] bg-amber-100 text-amber-700 font-bold border border-amber-200" title="Item não faz parte da lista normal desta unidade">ESPECIAL / NÃO PADRONIZADO</span>`;
};

export const createStandardizedAlertHtml = (itemName) => {
    return `
        <div class="mb-4 bg-amber-50 border border-amber-200 rounded-lg p-3 text-amber-800 text-sm flex gap-3 shadow-sm">
            <i data-lucide="alert-triangle" class="w-5 h-5 text-amber-500 shrink-0"></i>
            <div>
                <strong>Atenção:</strong> O item <b>${itemName}</b> não está marcado como padronizado neste hospital.<br>
                <label class="flex items-center gap-2 mt-2 font-medium cursor-pointer">
                    <input type="checkbox" id="chk-special-request" class="w-4 h-4 text-amber-600 rounded border-amber-300 focus:ring-amber-500" required>
                    Confirmo que é uma Prescrição Especial / Excepcional
                </label>
            </div>
        </div>
    `;
};

/**
 * Motor de Validade (Validity Engine)
 * Calcula a data de expiração de uma prescrição baseada no tipo e configurações do setor
 * @param {string} type - Tipo de prescrição: 'INPATIENT' ou 'OBSERVATION'
 * @param {Date|string|number} issuedAt - Timestamp de emissão
 * @param {Object} sectorConfig - Configurações de herança do setor (opcional)
 * @returns {Date} Timestamp Date object do vencimento
 */
export const calculateExpiration = (type, issuedAt, sectorConfig = {}) => {
    const issueDate = new Date(issuedAt);
    if (isNaN(issueDate.getTime())) return null;

    let validityHours = sectorConfig.validity_hours;
    const cutoffTime = sectorConfig.cutoff_time; // formato 'HH:mm', ex: '07:00'

    // Usa configuração do setor ou os defaults hospitalares
    if (!validityHours) {
        validityHours = (type === 'OBSERVATION') ? 6 : 24;
    }

    // Calcula 1ª regra: Emissão + Validade Fixa
    let expiresAt = new Date(issueDate.getTime() + (validityHours * 60 * 60 * 1000));

    // Calcula 2ª regra: Horário de Troca de Plantão / Corte Diário (Apenas para Internamento / Inpatient)
    if (cutoffTime && type === 'INPATIENT') {
        const [cutoffHour, cutoffMinute] = cutoffTime.split(':').map(Number);

        let nextCutoff = new Date(issueDate);
        nextCutoff.setHours(cutoffHour, cutoffMinute || 0, 0, 0);

        // Se a prescrição foi feita DEPOIS do horário de corte do dia, o alvo do corte é para o dia seguinte
        if (issueDate >= nextCutoff) {
            nextCutoff.setDate(nextCutoff.getDate() + 1);
        }

        // A vigência verdadeira é a que acontecer primeiro (menor data)
        if (nextCutoff < expiresAt) {
            expiresAt = nextCutoff;
        }
    }

    return expiresAt;
};
