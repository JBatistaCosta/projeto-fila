// src/utils/escapeHtml.js
// Escapa texto para uso seguro em HTML (conteúdo e atributos entre aspas).

const MAP = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

export function escapeHtml(value) {
    if (value === null || value === undefined) return '';
    return String(value).replace(/[&<>"']/g, ch => MAP[ch]);
}
