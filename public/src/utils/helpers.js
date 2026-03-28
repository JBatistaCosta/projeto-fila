// src/utils/helpers.js

// ─────────────────────────────────────────────────────────────────────────────
// Gestão de fuso horário institucional (padrão: America/Sao_Paulo)
// ─────────────────────────────────────────────────────────────────────────────
const INSTITUTION_TZ = 'America/Sao_Paulo';

/**
 * Retorna um objeto Date-like com ano/mês/dia/hora do fuso da instituição.
 * Usa Intl.DateTimeFormat para extrair as partes no timezone correto.
 */
export function institutionNow(tz = INSTITUTION_TZ) {
    const parts = {};
    new Intl.DateTimeFormat('en-CA', {
        timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit',
        hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false,
    }).formatToParts(new Date()).forEach(p => { parts[p.type] = p.value; });
    return {
        year: parseInt(parts.year, 10),
        month: parseInt(parts.month, 10),   // 1-12
        day: parseInt(parts.day, 10),
        hour: parseInt(parts.hour, 10),
        minute: parseInt(parts.minute, 10),
        second: parseInt(parts.second, 10),
        /** ISO string YYYY-MM-DD */
        toISODate() { return `${parts.year}-${parts.month}-${parts.day}`; },
        /** dd/mm/aaaa */
        toBRDate() { return `${parts.day}/${parts.month}/${parts.year}`; },
    };
}

/**
 * Formata qualquer Firestore Timestamp / Date / millis para string legível
 * no fuso horário da instituição.
 * @param {object|Date|number} timestamp - Firestore timestamp (.seconds), Date, ou millis
 * @param {object} [opts] - opções de Intl.DateTimeFormat (ex: { dateStyle: 'short', timeStyle: 'short' })
 * @returns {string}
 */
export function formatToInstitutionTime(timestamp, opts = {}) {
    if (!timestamp) return '-';
    let date;
    if (timestamp instanceof Date) date = timestamp;
    else if (typeof timestamp === 'number') date = new Date(timestamp);
    else if (timestamp.seconds) date = new Date(timestamp.seconds * 1000);
    else return '-';
    const defaults = { timeZone: INSTITUTION_TZ, day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' };
    return new Intl.DateTimeFormat('pt-BR', { ...defaults, ...opts }).format(date);
}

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
    // Aceita YYYY-MM-DD
    const [by, bm, bd] = birthDateString.split('-').map(Number);
    if (!by || !bm || !bd) return '';
    // Usa data atual no fuso da instituição (evita erro de virada UTC)
    const now = institutionNow();
    let years = now.year - by;
    let months = (now.month) - bm;
    let days = now.day - bd;
    if (months < 0 || (months === 0 && days < 0)) {
        years--;
        months = (months + 12) % 12;
    }
    if (days < 0) {
        const p = new Date(now.year, now.month, 0); // último dia do mês anterior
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
    return new Date(ts.seconds * 1000).toLocaleTimeString('pt-BR', { timeZone: INSTITUTION_TZ, hour: '2-digit', minute: '2-digit' });
}

export function formatBirthdateString(dateStr) {
    if (!dateStr || !dateStr.includes('-')) return '-';
    const [year, month, day] = dateStr.split('-');
    return `${day}/${month}/${year}`;
}

/**
 * Converte uma data de nascimento para dd/mm/aaaa SEM passar por new Date().
 * Aceita tanto YYYY-MM-DD quanto dd/mm/aaaa ou dd/mm/yyyy.
 * Nunca sofre recuo de fuso (UTC -1 dia).
 * @param {string} dateStr
 * @returns {string}
 */
export function formatPlainDate(dateStr) {
    if (!dateStr) return '--/--/----';
    // YYYY-MM-DD → dd/mm/aaaa
    if (/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
        const [y, m, d] = dateStr.split('-');
        return `${d}/${m}/${y}`;
    }
    // Já está em dd/mm/aaaa
    if (/^\d{2}\/\d{2}\/\d{4}$/.test(dateStr)) return dateStr;
    return dateStr;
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
        timeZone: INSTITUTION_TZ,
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