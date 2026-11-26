// src/ui/PrintUtils.js
import { linhasEmitente } from '../utils/cabecalhoLocal.js';
// Shared print utilities — header, footer, CSS — used by all print views
// (PrescriptionView, ExamView, HospitalPrescriptionView, LabExamView)

export const PrintUtils = {

    /**
     * Returns the shared embedded CSS for all A4 print documents.
     */
    getSharedPrintStyles() {
        return `
            /* A margem da folha vem do @page (vale em TODA página impressa). Antes era padding da .sheet: só a 1ª e a última página tinham margem e o conteúdo que passava da folha encostava na borda (assinatura sozinha no topo da 2ª página). */
            @page { size: A4 portrait; margin: 15mm 20mm; }
            * { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
            body { margin: 0; padding: 0; background-color: #eee; font-family: "Helvetica Neue", Helvetica, Arial, sans-serif; font-size: 11pt; color: #000; }

            /* Sheet Layout */
            .sheet { background: white; width: 210mm; min-height: 297mm; display: flex; flex-direction: column; padding: 15mm 20mm; position: relative; margin: 0 auto; box-shadow: 0 0 10px rgba(0,0,0,0.1); }
            @media print {
                body { background: none; margin: 0; }
                .sheet { display: block; width: auto; min-height: 0; padding: 0; margin: 0; box-shadow: none; }
                thead { display: table-header-group; }   /* o cabeçalho da tabela se repete em cada página */
                tr, .patient-box, .clinical-box, .tiss-notice, .signature-area, .system-footer { break-inside: avoid; page-break-inside: avoid; }
                .section-label, .doc-title { break-after: avoid; page-break-after: avoid; }
            }

            /* Header */
            .header-container { display: flex; flex-direction: column; border-bottom: 2px solid #000; padding-bottom: 5px; margin-bottom: 8px; }
            .header-top { display: flex; justify-content: space-between; align-items: center; width: 100%; }
            .header-logo { height: 40px; width: auto; max-width: 100px; object-fit: contain; }
            .header-text { text-align: center; line-height: 1.1; flex: 1; padding: 0 5px; }
            .header-mantenedora { font-size: 8pt; text-transform: uppercase; color: #444; margin-bottom: 2px; }
            .header-hospital { font-size: 10pt; font-weight: 900; text-transform: uppercase; color: #000; text-align: center; margin-top: 4px; }

            /* Titles and data boxes */
            .rx-title { font-size: 11pt; font-weight: bold; text-transform: uppercase; border-left: 4px solid #000; padding-left: 6px; margin-bottom: 10px; color: #000; display: flex; justify-content: space-between; align-items: baseline; }
            .section-label { font-size: 7.5pt; font-weight: bold; color: #36454F; text-transform: uppercase; margin-bottom: 2px; letter-spacing: 0.5px; }
            .data-box { border: 1px solid #000; border-radius: 4px; padding: 5px 6px; margin-bottom: 8px; font-size: 9pt; background-color: #fff; line-height: 1.3; }

            /* Content area */
            .prescription-wrapper { flex: 1; display: flex; flex-direction: column; }
            .prescription-border { border: 1px solid #000; border-radius: 4px; padding: 20px; flex: 1; display: flex; flex-direction: column; justify-content: space-between; }
            .content-text { line-height: 1.8; text-align: justify; font-size: 12pt; }

            /* Signature */
            .signature-area { margin-top: 40px; text-align: center; }
            .signature-line { border-top: 1px solid #000; width: 60%; margin: 0 auto 5px auto; }
            .location-date { margin-top: 5px; font-size: 10pt; }

            /* System footer */
            .system-footer { margin-top: 15px; padding-top: 5px; border-top: 1px dashed #999; font-size: 8pt; color: #555; display: flex; justify-content: space-between; }

            /* Table styles (for lab exams) */
            .exam-table { width: 100%; border-collapse: collapse; font-size: 9pt; }
            .exam-table th { background: #f0f0f0; border: 1px solid #ccc; padding: 4px 8px; text-align: left; font-size: 8pt; }
            .exam-table td { border: 1px solid #ccc; padding: 4px 8px; }
        `;
    },

    /**
     * Returns the shared institution header HTML.
     * @param {object} config - institution config with logo1_url, logo2_url, etc.
     */
    getSharedHeader(config = {}) {
        const logoLeft  = config.logo2_url || '';
        const logoRight = config.logo1_url || '';
        const mantenedora = config.nomeMantenedora || 'PREFEITURA MUNICIPAL';
        const secundaria  = config.nomeSecundaria  || 'SECRETARIA DE SAÚDE';
        const nome        = config.nomeInstituicao || 'UNIDADE DE SAÚDE';

        return `
        <div class="header-container">
            <div class="header-top">
                ${logoLeft  ? `<img src="${logoLeft}"  class="header-logo" alt="Logo">` : '<div style="width:35px"></div>'}
                <div class="header-text">
                    <div class="header-mantenedora">${mantenedora}<br>${secundaria}</div>
                </div>
                ${logoRight ? `<img src="${logoRight}" class="header-logo" alt="Logo">` : '<div style="width:35px"></div>'}
            </div>
            <div class="header-hospital">${nome}</div>
        </div>`;
    },

    /**
     * Returns the doctor/emitter block HTML.
     * @param {object} localSettings - doctorSettings from localStorage
     * @param {object} config        - institution config
     * @param {object} user          - Firebase auth user or state.user
     */
    getDoctorBlock(localSettings = {}, config = {}, user = {}) {
        const doctorName     = localSettings.name || user.displayName || 'Médico Responsável';
        const doctorCRM      = localSettings.crm  || user.crm || '___';
        const doctorUF       = localSettings.uf   || user.uf  || 'UF';
        const councilDisplay = localSettings.councilCustomAcronym || `CRM-${doctorUF}`;
        const { endereco: enderecoLinha, contato, cnes } = linhasEmitente(config);
        const endereco = enderecoLinha.trim();

        return `
        <div class="section-label">EMITENTE</div>
        <div class="data-box">
            <div><strong>Dr(a). ${doctorName}</strong> (${councilDisplay} ${doctorCRM})</div>
            <div style="font-size: 9pt; margin-top: 2px; color:#444;">${endereco}${contato ? ' &nbsp;|&nbsp; Tel: ' + contato : ''}${cnes ? ' &nbsp;|&nbsp; CNES: ' + cnes : ''}</div>
        </div>`;
    },

    /**
     * Returns the signature area HTML.
     * @param {string} doctorName
     * @param {string} city
     * @param {string} uf
     * @param {string} dateString
     */
    getSignatureArea(doctorName, city, uf, dateString) {
        return `
        <div class="signature-area">
            <div style="height: 40px;"></div>
            <div class="signature-line"></div>
            <div style="font-size: 9pt; color: #555;">Carimbo e Assinatura do Médico</div>
            <div class="location-date">${city || 'Local'}${uf ? ' - ' + uf : ''}, ${dateString}.</div>
        </div>`;
    },

    /**
     * Returns the system footer HTML.
     * @param {string} doctorName
     * @param {string} dateString
     * @param {string} timeString
     */
    getSystemFooter(doctorName, dateString, timeString) {
        return `
        <div class="system-footer">
            <div>Impresso em ${dateString} às ${timeString} por ${doctorName}</div>
            <div>Documento gerado eletronicamente</div>
        </div>`;
    },

    /**
     * Reads doctor settings from localStorage and resolves doctor display info.
     * @param {object} user - state.user
     * @returns {{ doctorName, doctorCRM, doctorUF, councilDisplay, localSettings }}
     */
    resolveDoctorInfo(user = {}) {
        const localSettings = JSON.parse(localStorage.getItem('doctorSettings') || '{}');
        const doctorName     = user.displayName || window.state?.userDisplayName || localSettings.name || 'Médico Responsável';
        const doctorCRM      = user.crm || localSettings.crm || '___';
        const doctorUF       = user.uf  || localSettings.uf  || 'UF';
        const councilDisplay = localSettings.councilCustomAcronym || `CRM-${doctorUF}`;
        return { doctorName, doctorCRM, doctorUF, councilDisplay, localSettings };
    },

    /**
     * Formata data de nascimento para dd/mm/aaaa, ignorando fuso horário.
     * Aceita ISO (yyyy-mm-dd) ou já formatado (dd/mm/yyyy).
     */
    formatBirthdate(raw) {
        if (!raw) return '--/--/----';
        if (/^\d{2}\/\d{2}\/\d{4}$/.test(raw)) return raw;
        if (/^\d{4}-\d{2}-\d{2}/.test(raw)) {
            const [y, m, d] = raw.split('T')[0].split('-');
            return `${d}/${m}/${y}`;
        }
        return raw;
    },

    /**
     * Abre janela de impressão aguardando o carregamento completo das imagens
     * (logotipos) antes de disparar window.print().
     */
    /**
     * Quem quiser oferecer "Enviar ao paciente" (módulo Prescrição do médico) define `PrintUtils.envioHandler = (html, ctx) => ...`.
     * Só quando há handler E quem imprime passou `ctx` ({ tipo, paciente, ... }), a janela de impressão ganha uma barra
     * (que não sai no papel) com o botão. A unidade não define o handler e nada muda para ela.
     */
    envioHandler: null,

    /**
     * Botão "ENVIAR" ao lado do botão de imprimir (só onde há `envioHandler`, ou seja, no módulo do médico). Devolve o botão ou null.
     * O clique chama o mesmo fluxo da impressão, com `{ enviar: true }`: em vez de abrir a impressão, abre a janela de envio.
     */
    inserirBotaoEnviar(botaoImprimir, aoClicar) {
        if (!botaoImprimir || typeof PrintUtils.envioHandler !== 'function' || botaoImprimir.parentElement?.querySelector('[data-rx-enviar]')) return null;
        const b = document.createElement('button');
        b.type = 'button';
        b.setAttribute('data-rx-enviar', '1');
        b.className = botaoImprimir.className;
        b.style.cssText = 'background:#16a34a;color:#fff';
        b.title = 'Enviar ao paciente por e-mail ou WhatsApp (link seguro com senha)';
        b.innerHTML = '<span>📤</span> ENVIAR';
        b.onclick = aoClicar;
        botaoImprimir.before(b);
        return b;
    },

    openPrintWindow(html, ctx = null) {
        if (ctx?.enviarDireto && typeof PrintUtils.envioHandler === 'function') {   // botão ENVIAR: sem janela de impressão
            try { PrintUtils.envioHandler(html, ctx); } catch (e) { console.warn('[Envio]', e); }
            return;
        }
        const w = window.open('', '_blank', 'width=950,height=800');
        if (!w) return;
        w.document.write(html);
        w.document.close();
        if (ctx && typeof PrintUtils.envioHandler === 'function') {
            try {
                const barra = w.document.createElement('div');
                barra.id = 'rx-envio-barra';
                barra.style.cssText = 'position:fixed;top:8px;right:8px;z-index:99999;font:13px sans-serif';
                barra.innerHTML = '<style>@media print{#rx-envio-barra{display:none!important}}</style><button type="button" id="rx-envio-btn" style="padding:8px 14px;border-radius:8px;border:0;background:#2563eb;color:#fff;font-weight:700;cursor:pointer">📤 Enviar ao paciente (PDF)</button>';
                w.document.body.appendChild(barra);
                barra.querySelector('#rx-envio-btn').onclick = () => { try { window.focus(); PrintUtils.envioHandler(html, ctx); } catch (e) { console.warn('[Envio]', e); } };
            } catch (e) { console.warn('[Envio] botão não adicionado à janela de impressão:', e); }
        }
        w.onload = () => {
            const imgs = Array.from(w.document.images);
            if (!imgs.length) { w.focus(); w.print(); return; }
            let done = 0;
            const check = () => { if (++done >= imgs.length) { w.focus(); w.print(); } };
            imgs.forEach(img => {
                if (img.complete) check();
                else { img.onload = check; img.onerror = check; }
            });
        };
    }
};
