// src/utils/helpers.js

export function sanitizeInput(text) {
    if (!text || typeof text !== 'string') return text;
    return text
        .replace(/<script[^>]*?>.*?<\/script>/gi, "")
        .replace(/<[^>]+>/g, "")
        .replace(/&/g, "&amp;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#039;")
        .replace(/javascript:/gi, "")
        .trim();
}

export function calculateAge(birthDateString) {
    if (!birthDateString) return '';
    const birthDate = new Date(birthDateString);
    birthDate.setUTCHours(12);
    const today = new Date();
    let years = today.getFullYear() - birthDate.getFullYear();
    let months = today.getMonth() - birthDate.getMonth();
    let days = today.getDate() - birthDate.getDate();
    if (months < 0 || (months === 0 && days < 0)) {
        years--;
        months = (months + 12) % 12;
    }
    if (days < 0) {
        const p = new Date(today.getFullYear(), today.getMonth(), 0);
        days += p.getDate();
        months--;
        if (months < 0) {
            months = 11;
            years--;
        }
    }
    if (years > 0) return `${years} ${years > 1 ? 'anos' : 'ano'}`;
    if (months > 0) return `${months} ${months > 1 ? 'meses' : 'mês'}`;
    return `${days} ${days > 1 ? 'dias' : 'dia'}`;
}

export function formatTimestamp(ts) {
    if (!ts) return '-';
    return new Date(ts.seconds * 1000).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
}

export function formatBirthdateString(dateStr) {
    if (!dateStr || !dateStr.includes('-')) return '-';
    const [year, month, day] = dateStr.split('-');
    return `${day}/${month}/${year}`;
}

export function getPriorityClass(p) {
    switch (p) {
        case 1: return { text: 'EMERGÊNCIA', bgc: 'bg-red-100', textc: 'text-red-800' };
        case 2: return { text: 'MUITO URGENTE', bgc: 'bg-orange-100', textc: 'text-orange-800' };
        case 3: return { text: 'URGENTE', bgc: 'bg-yellow-100', textc: 'text-yellow-800' };
        case 4: return { text: 'POUCO URGENTE', bgc: 'bg-green-100', textc: 'text-green-800' };
        case 5: return { text: 'NÃO URGENTE', bgc: 'bg-blue-100', textc: 'text-blue-800' };
        default: return { text: 'N/A', bgc: 'bg-gray-100', textc: 'text-gray-800' };
    }
}

export function getFinalStatusText(status) {
    switch (status) {
        case 'atendido': return 'Atendido';
        case 'atendido-rx': return 'Atendido (RX)';
        case 'nao-compareceu-triagem': return 'Não Compareceu (Triagem)';
        case 'nao-compareceu-medico': return 'Não Compareceu (Médico)';
        case 'nao-compareceu-retorno': return 'Não Compareceu (Retorno)';
        default: return 'Finalizado';
    }
}

export function normalizeText(text = '') {
    if (typeof text !== 'string') return '';
    return text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().trim();
}

export function formatDate(date, fromDateObject = false) {
    if (!date) return '-';
    // Se o input for um Timestamp do Firestore (tem .seconds), converte. 
    // Se for Date JS (fromDateObject=true), usa direto.
    const d = (fromDateObject || date instanceof Date) ? date : new Date(date.seconds * 1000);

    return d.toLocaleDateString('pt-BR', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric'
    });
}

export const UFS = [
    'AC', 'AL', 'AP', 'AM', 'BA', 'CE', 'DF', 'ES', 'GO', 'MA',
    'MT', 'MS', 'MG', 'PA', 'PB', 'PR', 'PE', 'PI', 'RJ', 'RN',
    'RS', 'RO', 'RR', 'SC', 'SP', 'SE', 'TO'
];

// ─────────────────────────────────────────────────────────────────────────────
// RegexUI — Wrapper global do SweetAlert2 com a paleta oficial do RegexMed
// Disponível em window.RegexUI para todos os ficheiros (módulo e não-módulo)
// ─────────────────────────────────────────────────────────────────────────────
/**
 * Mascara dados sensíveis para conformidade LGPD
 * @param {string} text - Texto a ser mascarado
 * @param {string} type - Tipo de dado: 'name' ou 'cpf'
 * @returns {string} Texto mascarado
 */
export function maskSensitiveData(text, type) {
    if (!text) return text;

    if (type === 'name') {
        // "JOÃO SILVA" → "JO** SI***"
        const parts = text.split(' ');
        return parts.map(part => {
            if (part.length <= 2) return part;
            return part.charAt(0) + part.charAt(1) + '*'.repeat(Math.max(0, part.length - 2));
        }).join(' ');
    }

    if (type === 'cpf') {
        // "123.456.789-00" → "***.456.***-**"
        return text.replace(/\d/g, (char, index) => {
            // Mantém dígitos nas posições do meio (456, 789)
            if ((index >= 4 && index <= 6) || (index >= 8 && index <= 10)) {
                return char;
            }
            return '*';
        });
    }

    return text;
}

export const RegexUI = (() => {
    /** Opções base partilhadas por todos os modais */
    const defaults = {
        confirmButtonColor: '#294d93',
        cancelButtonColor: '#dcdfe1',
        buttonsStyling: true,
        customClass: {
            popup: 'swal-regexmed-popup',
            title: 'swal-regexmed-title',
            htmlContainer: 'swal-regexmed-body',
            confirmButton: 'swal-regexmed-confirm',
            cancelButton: 'swal-regexmed-cancel',
        },
    };

    /**
     * Exibe um modal de confirmação com dois botões (Confirmar / Cancelar).
     * @param {string} title - Título do modal.
     * @param {string} text  - Corpo da mensagem.
     * @param {object} [opts] - Opções adicionais para sobrescrever defaults.
     * @returns {Promise<boolean>} true se o utilizador confirmar.
     */
    async function confirm(title, text, opts = {}) {
        const result = await Swal.fire({
            ...defaults,
            title,
            text,
            icon: 'question',
            showCancelButton: true,
            confirmButtonText: opts.confirmText || 'Confirmar',
            cancelButtonText: opts.cancelText || 'Cancelar',
            ...opts,
        });
        return result.isConfirmed;
    }

    /**
     * Variante de confirmação para ações destructivas (ícone de aviso, botão vermelho).
     * @param {string} title
     * @param {string} text
     * @param {object} [opts]
     * @returns {Promise<boolean>}
     */
    async function danger(title, text, opts = {}) {
        const result = await Swal.fire({
            ...defaults,
            title,
            text,
            icon: 'warning',
            showCancelButton: true,
            confirmButtonColor: '#ef4444',
            cancelButtonColor: '#dcdfe1',
            confirmButtonText: opts.confirmText || 'Sim, continuar',
            cancelButtonText: opts.cancelText || 'Cancelar',
            ...opts,
        });
        return result.isConfirmed;
    }

    /**
     * Pergunta rápida — atalho sobre confirm().
     * @param {string} title
     * @param {string} text
     * @param {string} [confirmText]
     * @returns {Promise<boolean>}
     */
    async function ask(title, text, confirmText = 'Sim') {
        return confirm(title, text, { confirmText });
    }

    /**
     * Modal de erro crítico — garante visibilidade total ao administrador.
     * @param {string} title
     * @param {string} text
     */
    function error(title, text) {
        return Swal.fire({
            ...defaults,
            title,
            text,
            icon: 'error',
            showCancelButton: false,
            confirmButtonText: 'Entendido',
        });
    }

    /**
     * Modal de sucesso informativo.
     * @param {string} title
     * @param {string} text
     */
    function success(title, text) {
        return Swal.fire({
            ...defaults,
            title,
            text,
            icon: 'success',
            showCancelButton: false,
            confirmButtonText: 'OK',
        });
    }

    return { defaults, confirm, danger, ask, error, success };
})();

window.RegexUI = RegexUI;
window.maskSensitiveData = maskSensitiveData;