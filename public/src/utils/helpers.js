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
    switch(status) {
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

export async function convertImageUrlToBase64(url) {
    if (!url) return '';
    try {
        const response = await fetch(url);
        const blob = await response.blob();
        return new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onloadend = () => resolve(reader.result);
            reader.onerror = reject;
            reader.readAsDataURL(blob);
        });
    } catch (error) {
        console.error("Erro ao converter imagem para cache:", error);
        return url; // Retorna a URL original em caso de falha (fallback)
    }
}
