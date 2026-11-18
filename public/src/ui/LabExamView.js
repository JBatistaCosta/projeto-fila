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

        let counter = 0;

        const catalogHtml = Object.entries(grouped).map(([cat, exams]) => `
            <tr>
                <td colspan="4" style="background:#f0fdf4; font-weight:700; font-size:8pt; color:#065f46; padding:4px 8px; border-top:1px solid #d1fae5; text-transform:uppercase; letter-spacing:0.4px;">${cat}</td>
            </tr>
            ${exams.map(ex => {
                counter++;
                const tussDisplay = ex.tuss ? `<span style="font-size:7.5pt; color:#0d9488; font-family:monospace; background:#f0fdfa; border:1px solid #ccfbf1; padding:0 3px; border-radius:2px; margin-left:6px;">${ex.tuss}</span>` : '';
                const obsLine = ex.observation ? `<br><span style="font-size:7.5pt; color:#6b7280; font-style:italic;">📝 ${ex.observation}</span>` : '';
                return `
            <tr>
                <td style="width:22px; text-align:center; color:#6b7280; font-size:8pt; padding:4px 5px; border-bottom:1px solid #f3f4f6;">${counter}</td>
                <td style="font-size:9.5pt; padding:4px 8px; border-bottom:1px solid #f3f4f6;">${ex.name}${tussDisplay}${obsLine}</td>
                <td style="width:100px; text-align:center; font-size:7.5pt; color:#6b7280; font-family:monospace; border-bottom:1px solid #f3f4f6;">${ex.tuss || '—'}${ex.sus ? `<br><span title="${String(ex.susNome || '').replace(/"/g, '&quot;')}">SUS ${ex.sus}</span>` : ''}</td>
                <td style="width:50px; text-align:center; border-bottom:1px solid #f3f4f6;">☐</td>
            </tr>`;
            }).join('')}
        `).join('');

        const customHtml = customExams.length ? `
            <tr>
                <td colspan="4" style="background:#fffbeb; font-weight:700; font-size:8pt; color:#92400e; padding:4px 8px; border-top:1px solid #fde68a; text-transform:uppercase; letter-spacing:0.4px;">✏️ EXAMES ADICIONAIS / PERSONALIZADO</td>
            </tr>
            ${customExams.map(ex => {
                counter++;
                const tussDisplay = ex.tuss ? `<span style="font-size:7.5pt; color:#d97706; font-family:monospace; background:#fef3c7; border:1px solid #fde68a; padding:0 3px; border-radius:2px; margin-left:6px;">${ex.tuss}</span>` : '';
                const obsLine = ex.observation ? `<br><span style="font-size:7.5pt; color:#6b7280; font-style:italic;">📝 ${ex.observation}</span>` : '';
                return `
            <tr>
                <td style="width:22px; text-align:center; color:#6b7280; font-size:8pt; padding:4px 5px; border-bottom:1px solid #f3f4f6;">${counter}</td>
                <td style="font-size:9.5pt; padding:4px 8px; border-bottom:1px solid #f3f4f6; color:#92400e;">${ex.name}${tussDisplay}${obsLine}</td>
                <td style="width:100px; text-align:center; font-size:7.5pt; color:#92400e; font-family:monospace; border-bottom:1px solid #f3f4f6;">${ex.tuss || '—'}${ex.sus ? `<br><span title="${String(ex.susNome || '').replace(/"/g, '&quot;')}">SUS ${ex.sus}</span>` : ''}</td>
                <td style="width:50px; text-align:center; border-bottom:1px solid #f3f4f6;">☐</td>
            </tr>`;
            }).join('')}
        ` : '';

        return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
    <meta charset="UTF-8">
    <title>Solicitação de Exames Laboratoriais - ${patient.name || ''}</title>
    <style>
        ${PrintUtils.getSharedPrintStyles()}
        .doc-title { font-size: 11pt; font-weight: bold; text-transform: uppercase; border-left: 4px solid #0d9488; padding-left: 8px; margin: 6px 0 10px 0; color: #0d9488; }
        .patient-box { border: 1px solid #000; border-radius: 4px; padding: 6px 8px; margin-bottom: 10px; font-size: 9pt; }
        .clinical-box { background: #f0fdf4; border: 1px solid #d1fae5; border-radius: 4px; padding: 8px; margin-bottom: 10px; font-size: 9pt; }
        .clinical-label { font-weight: bold; color: #065f46; font-size: 8pt; text-transform: uppercase; margin-bottom: 3px; }
        .exam-table { width: 100%; border-collapse: collapse; margin-bottom: 12px; }
        .exam-table th { background: #0d9488; color: #fff; padding: 5px 8px; text-align: left; font-size: 8pt; border: 1px solid #0f766e; }
        .tiss-notice { font-size: 7.5pt; color: #6b7280; border: 1px solid #e5e7eb; border-radius: 4px; padding: 4px 8px; margin-bottom: 8px; background: #f9fafb; }
    </style>
</head>
<body>
    <div class="sheet">
        ${PrintUtils.getSharedHeader(config)}

        <div class="doc-title">SOLICITAÇÃO DE EXAMES LABORATORIAIS</div>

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

        ${(request.justification || request.obs) ? `
        <div class="clinical-box">
            ${request.justification ? `<div class="clinical-label">Indicação Clínica / CID-10</div><div style="margin-top:3px;">${request.justification}</div>` : ''}
            ${request.obs ? `<div class="clinical-label" style="margin-top:6px;">Observações de Coleta</div><div style="margin-top:3px;">${request.obs}</div>` : ''}
        </div>` : ''}

        <div class="tiss-notice">Os códigos TUSS seguem a Terminologia Unificada da Saúde Suplementar (ANS) — padrão TISS. O código SUS é o da Tabela de Procedimentos do SUS (SIGTAP), pelo mapeamento oficial TUSS x SIGTAP da ANS; confirme na tabela vigente antes de faturar.</div>

        <div class="section-label">EXAMES SOLICITADOS (${(request.exams || []).length})</div>
        <table class="exam-table">
            <thead><tr>
                <th style="width:22px;">#</th>
                <th>Exame / Análise</th>
                <th style="width:100px; text-align:center;">TUSS / SUS</th>
                <th style="width:50px; text-align:center;">✓</th>
            </tr></thead>
            <tbody>${catalogHtml}${customHtml}</tbody>
        </table>

        ${PrintUtils.getSignatureArea(doctorName, config?.cidade, config?.uf, dateString)}
        ${PrintUtils.getSystemFooter(doctorName, dateString, timeString)}
    </div>
</body>
</html>`;
    }
};
