// src/ui/LabExamView.js
// View module for laboratory exam requests — Print HTML
// Supports TUSS codes, custom exams (isCustom), and per-exam observations

import { cpfParaExibir, cnsParaExibir } from '../utils/pacientesMedico.js';
import { PrintUtils } from './PrintUtils.js';

export const LabExamView = {

    /**
     * Generates the full A4 print HTML for a lab exam request
     * @param {object} request   - lab exam request object from LabExamModal
     * @param {object} config    - institution config (state.config)
     * @param {object} authUser  - state.user
     */
    getPrintHTML(request, config = {}, authUser = {}) {
        const now = new Date();
        const dateString = now.toLocaleDateString('pt-BR', { day: '2-digit', month: 'long', year: 'numeric' });
        const timeString = now.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });

        const { doctorName, councilDisplay, doctorCRM, localSettings } = PrintUtils.resolveDoctorInfo(authUser);
        const patient = request.patient || {};

        // Separate catalog exams from custom exams
        const catalogExams = (request.exams || []).filter(e => !e.isCustom);
        const customExams = (request.exams || []).filter(e => e.isCustom);

        // Group catalog exams by category
        const grouped = {};
        catalogExams.forEach(ex => {
            const cat = ex.category || 'Outros';
            if (!grouped[cat]) grouped[cat] = [];
            grouped[cat].push(ex);
        });

        // Layout compacto (dez/2026): uma linha por exame (☐ nome ... TUSS / SUS) e, com mais de 8 exames,
        // lista em duas colunas. Antes o TUSS saía duas vezes (ao lado do nome e na coluna) e o SUS quebrava
        // em 3 linhas: 14 exames já passavam para a 2ª folha.
        const esc = (t) => String(t == null ? '' : t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
        let counter = 0;
        const linha = (ex, custom) => {
            counter++;
            const codigos = [ex.tuss ? `<span>${esc(ex.tuss)}</span>` : '', ex.sus ? `<span class="sus" title="${esc(ex.susNome)}">SUS ${esc(ex.sus)}</span>` : ''].join('');
            const obs = ex.observation ? `<div class="ex-obs">📝 ${esc(ex.observation)}</div>` : '';
            return `<div class="ex${custom ? ' ex-custom' : ''}"><span class="ex-n">${counter}</span><span class="ex-box">☐</span><span class="ex-nome">${esc(ex.name)}${obs}</span><span class="ex-cod">${codigos}</span></div>`;
        };
        const catalogHtml = Object.entries(grouped).map(([cat, exams]) =>
            `<div class="cat">${esc(cat)}</div>${exams.map(ex => linha(ex, false)).join('')}`).join('');
        const customHtml = customExams.length
            ? `<div class="cat cat-custom">✏️ Exames adicionais / personalizados</div>${customExams.map(ex => linha(ex, true)).join('')}`
            : '';
        const totalExames = (request.exams || []).length;
        const duasColunas = totalExames > 8;

        return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
    <meta charset="UTF-8">
    <title>Solicitação de Exames - ${patient.name || ''}</title>
    <style>
        ${PrintUtils.getSharedPrintStyles()}
        .doc-title { font-size: 11pt; font-weight: bold; text-transform: uppercase; border-left: 4px solid #0d9488; padding-left: 8px; margin: 6px 0 10px 0; color: #0d9488; }
        .patient-box { border: 1px solid #000; border-radius: 4px; padding: 6px 8px; margin-bottom: 10px; font-size: 9pt; }
        .clinical-box { background: #f0fdf4; border: 1px solid #d1fae5; border-radius: 4px; padding: 8px; margin-bottom: 10px; font-size: 9pt; }
        .clinical-label { font-weight: bold; color: #065f46; font-size: 8pt; text-transform: uppercase; margin-bottom: 3px; }
        /* Cabeçalho, emitente, paciente (thead) e assinatura/rodapé (tfoot) se repetem em TODA folha impressa */
        table.layout { width: 100%; border-collapse: collapse; }
        table.layout > thead > tr > td, table.layout > tfoot > tr > td, table.layout > tbody > tr > td { padding: 0; border: 0; vertical-align: top; }
        table.layout > thead { display: table-header-group; } table.layout > tfoot { display: table-footer-group; }
        @media print { table.layout > tbody > tr { break-inside: auto; page-break-inside: auto; } }
        .doc-title { margin: 4px 0 6px 0; }
        .patient-box { padding: 4px 8px; margin-bottom: 6px; line-height: 1.3; }
        .clinical-box { padding: 5px 8px; margin-bottom: 6px; line-height: 1.3; }
        .clinical-box .clinical-label { margin-top: 0; }
        .exam-list { font-size: 9pt; line-height: 1.25; }
        .exam-list.cols { column-count: 2; column-gap: 8mm; column-rule: 1px solid #e5e7eb; }
        /* Grupos (Bioquímica etc.) discretos: só um rótulo pequeno e cinza, sem faixa colorida */
        .cat { color: #9ca3af; font-weight: 600; font-size: 6.5pt; text-transform: uppercase; letter-spacing: .5px; padding: 0 2px; margin-top: 5px; break-after: avoid; break-inside: avoid; }
        .cat-custom { color: #b45309; }
        .ex { display: flex; align-items: baseline; gap: 4px; padding: 1.5px 2px; border-bottom: 1px solid #f3f4f6; break-inside: avoid; }
        .ex-n { width: 15px; text-align: right; color: #6b7280; font-size: 7pt; flex: none; }
        .ex-box { flex: none; }
        .ex-nome { flex: 1; min-width: 0; }
        .ex-custom .ex-nome { color: #92400e; }
        .ex-cod { flex: none; display: flex; flex-direction: column; font-family: monospace; font-size: 6.3pt; line-height: 1.15; color: #6b7280; text-align: right; }
        .ex-obs { font-size: 7.5pt; color: #6b7280; font-style: italic; }
        .tiss-notice { font-size: 6.5pt; color: #6b7280; margin-top: 6px; line-height: 1.25; }
        @media print { .signature-area { margin-top: 14px !important; } .signature-area > div:first-child { height: 22px !important; } .system-footer { margin-top: 8px; } }
    </style>
</head>
<body>
    <div class="sheet">
    <table class="layout"><thead><tr><td>
        ${PrintUtils.getSharedHeader(config)}

        <div class="doc-title">SOLICITAÇÃO DE EXAMES</div>

        ${PrintUtils.getDoctorBlock(localSettings, config, authUser)}

        <div class="section-label">PACIENTE</div>
        <div class="patient-box">
            <div style="margin-bottom: 3px;"><strong>Nome:</strong> ${patient.name || '___'}</div>
            <div style="margin-bottom: 3px;">
                <strong>Nascimento:</strong> ${PrintUtils.formatBirthdate(patient.birthdate)} ${patient.age ? `(${patient.age})` : ''}
                ${patient.gender ? ` &nbsp;|&nbsp; <strong>Sexo:</strong> ${patient.gender}` : ''}
                ${patient.cpf ? ` &nbsp;|&nbsp; <strong>CPF:</strong> ${cpfParaExibir(patient.cpf)}` : ''}
                ${patient.cns ? ` &nbsp;|&nbsp; <strong>CNS:</strong> ${cnsParaExibir(patient.cns)}` : ''}
            </div>
            ${patient.address ? `<div><strong>Endereço:</strong> ${patient.address}</div>` : ''}
        </div>

    </td></tr></thead>
    <tfoot><tr><td>
        ${PrintUtils.getSignatureArea(doctorName, config?.cidade, config?.uf, dateString)}
        ${PrintUtils.getSystemFooter(doctorName, dateString, timeString)}
    </td></tr></tfoot>
    <tbody><tr><td>
        ${(request.justification || request.obs) ? `
        <div class="clinical-box">
            ${request.justification ? `<div class="clinical-label">Indicação Clínica / CID-10</div><div style="margin-top:3px;">${request.justification}</div>` : ''}
            ${request.obs ? `<div class="clinical-label" style="margin-top:6px;">Observações de Coleta</div><div style="margin-top:3px;">${request.obs}</div>` : ''}
        </div>` : ''}

        <div class="section-label">EXAMES SOLICITADOS (${totalExames})</div>
        <div class="exam-list${duasColunas ? ' cols' : ''}">${catalogHtml}${customHtml}</div>

        <div class="tiss-notice">TUSS: Terminologia Unificada da Saúde Suplementar (ANS), padrão TISS. SUS: Tabela de Procedimentos (SIGTAP), pelo mapeamento oficial TUSS x SIGTAP da ANS; confirme na tabela vigente antes de faturar.</div>

    </td></tr></tbody></table>
    </div>
</body>
</html>`;
    }
};
