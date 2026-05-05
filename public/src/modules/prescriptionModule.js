// ═════════════════════════════════════════════════════════════════════════════
// ── BADGES DE ORIGEM ─────────────────────────────────────────────────────────
// Identifica a fonte do medicamento no dropdown de sugestões.
// ═════════════════════════════════════════════════════════════════════════════

/**
 * Badge de origem da medicação na lista de sugestões do autocomplete.
 * @param {'personal'|'institutional'|'global'|'global_exceptional'} source
 * @returns {string} HTML do badge
 */
export const getSourceBadgeHtml = (source) => {
    const badges = {
        personal:
            `<span class="px-1.5 py-0.5 rounded text-[9px] font-bold bg-violet-100 text-violet-700 border border-violet-200" title="Nos seus favoritos pessoais">PESSOAL</span>`,
        catalog:
            `<span class="px-1.5 py-0.5 rounded text-[9px] font-bold bg-emerald-100 text-emerald-700 border border-emerald-200" title="Cadastrado no Catálogo de Medicamentos">CATÁLOGO</span>`,
        institutional:
            `<span class="px-1.5 py-0.5 rounded text-[9px] font-bold bg-teal-100 text-teal-700 border border-teal-200" title="Padronizado pela instituição">INSTITUCIONAL</span>`,
        global:
            `<span class="px-1.5 py-0.5 rounded text-[9px] font-bold bg-blue-100 text-blue-600 border border-blue-200" title="Catálogo global CMED/ANVISA">GLOBAL</span>`,
        global_exceptional:
            `<span class="px-1.5 py-0.5 rounded text-[9px] font-bold bg-amber-100 text-amber-700 border border-amber-200" title="Não padronizado — requer justificativa clínica">EXCEPCIONAL</span>`,
    };
    return badges[source] || '';
};

// ═════════════════════════════════════════════════════════════════════════════
// ── JUSTIFICATIVA CLÍNICA (PRESCRIÇÃO EXCEPCIONAL) ───────────────────────────
// ═════════════════════════════════════════════════════════════════════════════

/**
 * Gera o bloco HTML da justificativa clínica obrigatória para prescrições
 * excepcionais (item não padronizado na instituição — contexto hospitalar).
 * @param {string} itemName  Nome do medicamento
 * @returns {string} HTML do bloco de justificativa
 */
export const createJustificationModalHtml = (itemName) => {
    return `
        <div class="mb-4 bg-amber-50 border border-amber-300 rounded-lg p-4 text-amber-900 text-sm shadow-sm">
            <div class="flex gap-3 items-start">
                <i data-lucide="alert-triangle" class="w-5 h-5 text-amber-500 shrink-0 mt-0.5"></i>
                <div class="space-y-2 w-full">
                    <p class="font-semibold"><strong>${itemName}</strong> não faz parte da lista padronizada desta instituição.</p>
                    <p class="text-xs text-amber-700">Para prescrever este item é obrigatória uma justificativa clínica.</p>
                    <textarea id="exceptional-justification" rows="3" required
                        class="w-full border border-amber-300 rounded-lg p-2 text-sm bg-white focus:ring-amber-400 focus:border-amber-400 outline-none resize-none"
                        placeholder="Descreva a indicação clínica que justifica o uso deste medicamento não padronizado…"></textarea>
                    <label class="flex items-center gap-2 font-medium cursor-pointer text-xs select-none">
                        <input type="checkbox" id="chk-exceptional-confirm"
                            class="w-4 h-4 text-amber-600 rounded border-amber-300 focus:ring-amber-500">
                        Confirmo que se trata de prescrição excepcional devidamente justificada
                    </label>
                    <div class="flex gap-2 pt-1">
                        <button type="button" id="btn-confirm-exceptional"
                            class="flex-1 text-xs font-bold bg-amber-500 hover:bg-amber-600 text-white px-3 py-1.5 rounded-lg transition">
                            Confirmar Prescrição Excepcional
                        </button>
                        <button type="button" id="btn-cancel-exceptional"
                            class="text-xs text-slate-500 hover:text-slate-700 px-3 py-1.5 rounded-lg border border-slate-200 hover:border-slate-300 transition">
                            Cancelar
                        </button>
                    </div>
                </div>
            </div>
        </div>`;
};

// ═════════════════════════════════════════════════════════════════════════════
// ── BADGES DE PADRONIZAÇÃO (legado) ──────────────────────────────────────────
// ═════════════════════════════════════════════════════════════════════════════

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
