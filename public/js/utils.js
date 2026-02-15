// js/utils.js

// --- SEGURANÇA ---
export function sanitizeInput(text) {
    if (!text || typeof text !== 'string') return text;
    if (window.DOMPurify) {
        return DOMPurify.sanitize(text, { ALLOWED_TAGS: [] }).trim();
    }
    return text.replace(/&/g, "&amp;")
               .replace(/</g, "&lt;")
               .replace(/>/g, "&gt;")
               .replace(/"/g, "&quot;")
               .replace(/'/g, "&#039;")
               .trim();
}

export function normalizeText(text = '') {
    if (typeof text !== 'string') return '';
    return text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().trim();
}

// --- FORMATAÇÃO DE DATA E HORA ---
export function formatTimestamp(ts) {
    if (!ts) return '-';
    return new Date(ts.seconds * 1000).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
}

export function formatFullTimestamp(ts) {
    if (!ts) return '-';
    return new Date(ts.seconds * 1000).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

export function formatDate(ts, fromDateObject = false) {
    if (!ts) return '-';
    const date = fromDateObject ? ts : new Date(ts.seconds * 1000);
    return date.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' });
}

export function formatBirthdateString(dateStr) {
    if (!dateStr || !dateStr.includes('-')) return '-';
    const [year, month, day] = dateStr.split('-');
    return `${day}/${month}/${year}`;
}

export function formatMonth(date) { 
    if (!date) return ''; 
    return date.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' }).replace(/^\w/, c => c.toUpperCase());
}

export function calculateAge(birthDateString) {
    if (!birthDateString) return '';
    const birthDate = new Date(birthDateString);
    birthDate.setUTCHours(12);
    const today = new Date();
    let years = today.getFullYear() - birthDate.getFullYear();
    let months = today.getMonth() - birthDate.getMonth();
    let days = today.getDate() - birthDate.getDate();
    if (months < 0 || (months === 0 && days < 0)) { years--; months = (months + 12) % 12; }
    if (days < 0) {
        const p = new Date(today.getFullYear(), today.getMonth(), 0);
        days += p.getDate();
        months--;
        if (months < 0) { months = 11; years--; }
    }
    if (years > 0) return `${years} ${years > 1 ? 'anos' : 'ano'}`;
    if (months > 0) return `${months} ${months > 1 ? 'meses' : 'mês'}`;
    return `${days} ${days > 1 ? 'dias' : 'dia'}`;
}

// --- LÓGICA DE NEGÓCIO (STATUS E PRIORIDADE) ---
export function getPriorityClass(p) {
    switch(p) {
        case 1: return { text: 'EMERGÊNCIA', bgc: 'bg-red-100', textc: 'text-red-800' };
        case 2: return { text: 'MUITO URGENTE', bgc: 'bg-orange-100', textc: 'text-orange-800' };
        case 3: return { text: 'URGENTE', bgc: 'bg-yellow-100', textc: 'text-yellow-800' };
        case 4: return { text: 'POUCO URGENTE', bgc: 'bg-green-100', textc: 'text-green-800' };
        case 5: return { text: 'NÃO URGENTE', bgc: 'bg-blue-100', textc: 'text-blue-800' };
        default: return { text: 'N/A', bgc: 'bg-gray-100', textc: 'text-gray-800' };
    }
}

export function getFinalStatusText(status) {
    const map = {
        'atendido': 'Atendido',
        'atendido-rx': 'Atendido (RX)',
        'nao-compareceu-triagem': 'Não Compareceu (Triagem)',
        'nao-compareceu-medico': 'Não Compareceu (Médico)',
        'nao-compareceu-retorno': 'Não Compareceu (Retorno)'
    };
    return map[status] || 'Finalizado';
}

// --- INTERFACE (INPUTS E VOZ) ---
export function applyMask(input, mask) {
    let value = input.value.replace(/\D/g, '');
    let maskedValue = '';
    let k = 0;
    for (let i = 0; i < mask.length; i++) {
        if (k >= value.length) break;
        if (mask[i] === '0') { maskedValue += value[k++]; } 
        else { maskedValue += mask[i]; }
    }
    input.value = maskedValue;
}

export function parseSpokenDate(text) {
    text = text.toLowerCase().replace(/ de /g, '/').replace(/ e /g, '');
    const months = { 'janeiro': '01', 'fevereiro': '02', 'março': '03', 'abril': '04', 'maio': '05', 'junho': '06', 'julho': '07', 'agosto': '08', 'setembro': '09', 'outubro': '10', 'novembro': '11', 'dezembro': '12' };
    for(const m in months) text = text.replace(m, months[m]);
    const parts = text.match(/(\d{1,2})\/(\d{1,2})\/(\d{2,4})/);
    if (parts) {
        let y = parts[3];
        if (y.length === 2) y = (parseInt(y) > (new Date().getFullYear() % 100)) ? '19' + y : '20' + y;
        return `${y}-${parts[2].padStart(2,'0')}-${parts[1].padStart(2,'0')}`;
    }
    return text;
}



