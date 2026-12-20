// src/ui/CertificateView.js
import { institutionNow } from '../utils/helpers.js';
import { linhasEmitente } from '../utils/cabecalhoLocal.js';

export class CertificateView {
    static getModalHTML(patient) {
        const today = institutionNow().toISODate();

        return `
        <div id="cert-modal-overlay" class="fixed inset-0 bg-black bg-opacity-50 flex justify-center items-center z-[70] backdrop-blur-sm animate-fade-in">
            <div class="bg-white rounded-xl shadow-2xl w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden relative border border-gray-200">
                
                <div class="bg-blue-600 text-white p-4 flex justify-between items-center shadow-md z-10">
                    <div>
                        <h2 class="text-xl font-bold flex items-center gap-2">📄 Emitir Atestado Médico</h2>
                        <p class="text-sm opacity-90 text-blue-100">Paciente: <span class="font-bold">${patient.name || 'Não identificado'}</span></p>
                    </div>
                    <div class="flex items-center gap-3">
                        <button id="btn-open-cert-templates" class="bg-blue-500 hover:bg-blue-400 text-white text-sm font-bold py-1.5 px-3 rounded shadow-sm flex items-center gap-2 transition">
                            <span>📑</span> Modelos
                        </button>
                        <button id="btn-close-cert-modal" class="text-blue-100 hover:text-white font-bold text-2xl p-1 rounded hover:bg-blue-700 transition">✕</button>
                    </div>
                </div>

                <div class="flex-1 overflow-y-auto p-6 bg-gray-50 flex flex-col lg:flex-row gap-6 relative">
                    
                    <div class="w-full lg:w-1/3 flex flex-col gap-4">
                        <div class="bg-white p-4 rounded-lg shadow-sm border border-gray-200">
                            <h3 class="font-bold text-gray-700 mb-3 border-b pb-2 text-sm uppercase tracking-wider">Parâmetros Rápidos</h3>
                            
                            <div class="space-y-4">
                                <div>
                                    <label class="block text-xs font-bold text-gray-600 mb-1">Tipo de Documento</label>
                                    <div class="flex gap-2">
                                        <select id="cert-title-preset" class="border border-gray-300 rounded-lg text-sm px-2 bg-white focus:ring-2 focus:ring-blue-500 outline-none h-[40px]" title="Preencher com um tipo padrão">
                                            <option value="ATESTADO MÉDICO">Atestado (Padrão)</option>
                                            <option value="DECLARAÇÃO MÉDICA">Declaração</option>
                                            <option value="LAUDO MÉDICO">Laudo</option>
                                            <option value="RELATÓRIO MÉDICO">Relatório</option>
                                        </select>
                                        <input type="text" id="cert-title-text" value="ATESTADO MÉDICO" maxlength="60" class="flex-1 min-w-0 border border-gray-300 rounded-lg p-2 text-sm font-bold uppercase focus:ring-2 focus:ring-blue-500 outline-none h-[40px]" placeholder="Título do documento">
                                    </div>
                                    <p class="text-[10px] text-gray-400 mt-1">Escolha um tipo padrão ou edite o texto livremente.</p>
                                </div>

                                <div>
                                    <label class="block text-xs font-bold text-gray-600 mb-1">Dias de Afastamento</label>
                                    <div class="flex items-center border border-gray-300 rounded-lg overflow-hidden shadow-sm bg-white h-[40px] focus-within:ring-2 focus-within:ring-blue-500 focus-within:border-blue-500 transition">
                                        <button id="btn-dec-days" class="w-12 h-full bg-gray-50 hover:bg-gray-200 text-gray-600 font-bold border-r border-gray-300 transition outline-none flex items-center justify-center text-lg active:bg-gray-300">−</button>
                                        <input type="text" id="cert-days" value="01" readonly class="w-full h-full text-center text-sm font-bold text-gray-800 outline-none cursor-default bg-transparent">
                                        <button id="btn-inc-days" class="w-12 h-full bg-gray-50 hover:bg-gray-200 text-gray-600 font-bold border-l border-gray-300 transition outline-none flex items-center justify-center text-lg active:bg-gray-300">+</button>
                                    </div>
                                </div>

                                <div>
                                    <label class="block text-xs font-bold text-gray-600 mb-1">Data de Início</label>
                                    <div class="flex gap-2">
                                        <input type="date" id="cert-start-date" value="${today}" class="flex-1 border border-gray-300 rounded-lg p-2 text-sm focus:ring-2 focus:ring-blue-500 outline-none h-[40px]">
                                        <button id="btn-cert-tomorrow" class="bg-gray-100 hover:bg-gray-200 text-gray-700 text-xs font-bold px-3 rounded-lg border border-gray-300 transition h-[40px]" title="Mudar para Amanhã">Amanhã</button>
                                    </div>
                                </div>

                                <div class="pt-2 border-t border-gray-100">
                                    <button id="btn-toggle-companion" class="w-full flex justify-between items-center bg-gray-50 hover:bg-gray-100 border border-gray-200 p-2 rounded text-sm font-bold text-gray-700 transition">
                                        <span>É para Acompanhante?</span>
                                        <span id="companion-toggle-icon" class="text-gray-400">➕</span>
                                    </button>
                                    <div id="companion-container" class="hidden mt-2 animate-fade-in">
                                        <input type="text" id="cert-companion" class="w-full border border-gray-300 rounded-lg p-2 text-sm focus:ring-2 focus:ring-blue-500 outline-none h-[40px]" placeholder="Nome do familiar...">
                                    </div>
                                </div>

                                <div class="pt-2 border-t border-gray-100">
                                    <div class="flex items-center gap-1">
                                        <button id="btn-toggle-cid" class="flex-1 flex justify-between items-center bg-gray-50 hover:bg-gray-100 border border-gray-200 p-2 rounded text-sm font-bold text-gray-700 transition">
                                            <span>Incluir CID-10</span>
                                            <span id="cid-toggle-icon" class="text-gray-400">➕</span>
                                        </button>
                                        <button id="btn-import-cid-from-consult" class="shrink-0 text-xs text-blue-600 hover:text-blue-800 border border-blue-200 hover:bg-blue-50 rounded px-2 py-2 transition" title="Inserir CID-10 do atendimento atual">⬇ Do atendimento</button>
                                    </div>
                                    <div id="cid-container" class="hidden mt-2">
                                        <input type="text" id="cert-cid" class="w-full border border-gray-300 rounded-lg p-2 text-sm focus:ring-2 focus:ring-blue-500 outline-none uppercase h-[40px]" placeholder="Ex: J03.9">
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>

                    <div class="w-full lg:w-2/3 flex flex-col gap-2 relative">
                        <div class="flex justify-between items-end mb-1">
                            <label class="block text-xs font-bold text-gray-600" id="editor-title">Texto do Atestado (Editável)</label>
                        </div>

                        <div class="flex-1 flex flex-col" style="min-height:340px">
                            <!-- Editor Quill Rich Text -->
                            <div id="cert-quill-editor" class="flex-1 bg-white rounded-lg shadow-sm"></div>
                            <!-- Preview renderizado (somente leitura) -->
                            <div id="cert-preview-box" class="hidden flex-1 min-h-[300px] border border-gray-300 rounded-lg p-4 text-sm overflow-y-auto leading-relaxed text-gray-800 bg-gray-100 shadow-inner custom-scrollbar"></div>
                            <!-- #cert-preview-box não é .ql-editor, então o CSS de tamanho de fonte
                                 do Quill (quill.snow.css) não se aplica aqui por padrão — replica
                                 as mesmas classes para o preview bater com a impressão. -->
                            <style>
                                #cert-preview-box .ql-size-small { font-size: 0.75em; }
                                #cert-preview-box .ql-size-large { font-size: 1.5em; }
                                #cert-preview-box .ql-size-huge { font-size: 2.5em; }
                            </style>
                        </div>

                        <p class="text-[10px] text-gray-400 italic">Dica: Digite "@" para inserir variáveis. Use a toolbar para formatar (negrito, itálico, etc).</p>
                    </div>
                </div>

                <div class="bg-white border-t border-gray-200 p-4 flex justify-between items-center">
                    <button id="btn-save-cert-template" class="text-sm text-blue-600 hover:text-blue-800 font-bold px-3 py-2 rounded hover:bg-blue-50 transition">💾 Salvar como Modelo</button>
                    
                    <div class="flex gap-3">
                        <button id="btn-toggle-preview" class="px-4 py-2 text-sm font-bold text-blue-600 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded transition flex items-center gap-2">
                            👁️ Ver Prévia
                        </button>
                        
                        <button id="btn-cancel-cert" class="px-4 py-2 text-sm font-bold text-gray-600 hover:bg-gray-100 rounded transition">Cancelar</button>
                        
                        <button id="btn-save-cert" class="px-4 py-2 bg-green-600 hover:bg-green-700 text-white text-sm font-bold rounded shadow transition flex items-center gap-2">
                            💾 Salvar no Histórico
                        </button>

                        <button id="btn-print-cert" class="px-6 py-2 bg-blue-600 hover:bg-blue-700 text-white text-sm font-bold rounded shadow transition flex items-center gap-2">
                            <span>🖨️</span> Imprimir
                        </button>
                    </div>
                </div>
            </div> 

            <div id="cert-template-sidebar-backdrop" class="fixed inset-0 bg-black bg-opacity-30 z-[80] hidden transition-opacity"></div>
            <div id="cert-template-sidebar" class="fixed top-0 bottom-0 right-0 w-80 md:w-96 bg-gray-50 shadow-2xl transform translate-x-full transition-transform duration-300 ease-in-out z-[90] flex flex-col border-l border-gray-200">
                <div class="p-4 border-b bg-white flex flex-col gap-3 shadow-sm z-10">
                    <div class="flex justify-between items-center">
                        <h3 class="font-bold text-gray-800 text-lg flex items-center gap-2"><span>📑</span> Modelos de Atestado</h3>
                        <div class="flex items-center gap-2">
                            <button id="btn-manage-cert-templates" class="text-gray-500 hover:text-blue-600 transition p-1.5 rounded hover:bg-blue-50" title="Gerenciar Modelos">⚙️</button>
                            <button id="btn-close-cert-templates" class="text-gray-400 hover:text-red-500 font-bold text-xl p-1 rounded hover:bg-red-50 transition">✕</button>
                        </div>
                    </div>
                    <div class="relative">
                        <span class="absolute inset-y-0 left-0 flex items-center pl-3 text-gray-400">🔍</span>
                        <input type="text" id="input-search-cert-templates" class="w-full pl-9 pr-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:border-blue-500 outline-none transition" placeholder="Pesquisar modelo...">
                    </div>
                </div>
                <div id="cert-template-list-container" class="flex-1 overflow-y-auto p-4 space-y-2 relative">
                    <p class="text-sm text-gray-500 italic text-center mt-10">Carregando modelos...</p>
                </div>
            </div>
        </div>`;
    }

    static getPrintHTML(certData, config, user) {
        // 1. Mapear configurações da instituição igual às Receitas
        const inst = {
            logoLeft: config?.logo2_url || '',
            logoRight: config?.logo1_url || '',
            mantenedora: config?.nomeMantenedora || 'PREFEITURA MUNICIPAL',
            secundaria: config?.nomeSecundaria || 'SECRETARIA DE SAÚDE',
            nome: config?.nomeInstituicao || 'UNIDADE DE SAÚDE',
            endereco: linhasEmitente(config).endereco,
            contato: linhasEmitente(config).contato,
            cnes: linhasEmitente(config).cnes,
            cidade: config?.cidade || '',
            uf: config?.uf || ''
        };

        // 2. Extrair dados do médico
        const localSettings = JSON.parse(localStorage.getItem('doctorSettings') || '{}');
        const doctorName = localSettings.name || window.state?.userDisplayName || user.displayName || 'Médico Responsável';
        const doctorCRM = localSettings.crm || user.crm || '___';
        const doctorUF = localSettings.uf || user.uf || 'UF';
        const councilDisplay = localSettings.councilCustomAcronym || `CRM-${doctorUF}`;

        // 3. Formatar datas (fuso da instituição)
        const now = new Date();
        const TZ = 'America/Sao_Paulo';
        const dateString = now.toLocaleDateString('pt-BR', { timeZone: TZ, day: '2-digit', month: 'long', year: 'numeric' });
        const timeString = now.toLocaleTimeString('pt-BR', { timeZone: TZ, hour: '2-digit', minute: '2-digit' });

        // Suporta tanto HTML rico (Quill) quanto texto puro (legado)
        const formattedText = certData.isHTML
            ? certData.text
            : certData.text.replace(/\n/g, '<br/>');

        let cidBlockHTML = '';
        if (certData.cid && certData.cid.trim() !== '') {
            cidBlockHTML = `
                <div style="margin-top: 40px; font-size: 10pt; text-align: center;">
                    <p style="margin-bottom: 30px;">Desejo a divulgação do código CID-10 da doença:</p>
                    <div style="border-top: 1px solid #000; width: 60%; margin: 0 auto; padding-top: 5px;">Assinatura do paciente ou responsável</div>
                </div>`;
        }

        // Título/tipo do documento — escolhido pelo usuário (Atestado/Declaração/
        // Laudo/Relatório ou texto livre). Mantém "ATESTADO MÉDICO" como padrão
        // para documentos antigos/salvos antes deste campo existir.
        const docTitle = (certData.title || '').trim() || 'ATESTADO MÉDICO';

        // Modo "fluxo" (laudos longos): o texto corre por quantas páginas precisar, com margem em TODAS as páginas,
        // sem a caixa de altura fixa, sem o rótulo "DECLARAÇÃO" e sem partir o bloco da assinatura.
        const fluxo = !!certData.fluxo;
        const cssFluxo = fluxo ? `
                @page { size: A4 portrait; margin: 14mm 18mm 16mm 18mm; @bottom-right { content: "Página " counter(page) " de " counter(pages); font-size: 8pt; color: #555; } }
                .sheet { width: auto; min-height: 0; padding: 0; box-shadow: none; page-break-after: auto; display: block; margin: 0; }
                @media print { .sheet { page-break-after: auto; } }
                .prescription-wrapper { display: block; }
                .prescription-border { border: none; border-radius: 0; padding: 0; display: block; }
                .signature-area { page-break-inside: avoid; break-inside: avoid; margin-top: 28px; }
                .system-footer { page-break-inside: avoid; break-inside: avoid; }
                .content-text h3 { break-after: avoid; }` : '';

        return `
        <!DOCTYPE html>
        <html lang="pt-BR">
        <head>
            <meta charset="UTF-8">
            <title>${docTitle} - ${certData.patientName}</title>
            <style>
                @page { size: A4 portrait; margin: 0; }
                * { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
                body { margin: 0; padding: 0; background-color: #eee; font-family: "Helvetica Neue", Helvetica, Arial, sans-serif; font-size: 11pt; color: #000; }
                
                /* Layout da Folha */
                .sheet { background: white; width: 210mm; min-height: 297mm; display: flex; flex-direction: column; padding: 15mm 20mm; position: relative; margin: 0 auto; box-shadow: 0 0 10px rgba(0,0,0,0.1); }
                @media print { body { background: none; margin: 0; } .sheet { margin: 0; box-shadow: none; page-break-after: always; } }
                
                /* Cabeçalho copiado da Prescrição */
                .header-container { display: flex; flex-direction: column; border-bottom: 2px solid #000; padding-bottom: 5px; margin-bottom: 8px; }
                .header-top { display: flex; justify-content: space-between; align-items: center; width: 100%; }
                .header-logo { height: 40px; width: auto; max-width: 100px; object-fit: contain; }
                .header-text { text-align: center; line-height: 1.1; flex: 1; padding: 0 5px; }
                .header-mantenedora { font-size: 8pt; text-transform: uppercase; color: #444; margin-bottom: 2px; }
                .header-hospital { font-size: 10pt; font-weight: 900; text-transform: uppercase; color: #000; text-align: center; margin-top: 4px; }
                
                /* Títulos e Caixas (Data Boxes) */
                .rx-title { font-size: 11pt; font-weight: bold; text-transform: uppercase; border-left: 4px solid #000; padding-left: 6px; margin-bottom: 10px; color: #000; display: flex; justify-content: space-between; align-items: baseline; }
                .section-label { font-size: 7.5pt; font-weight: bold; color: #36454F; text-transform: uppercase; margin-bottom: 2px; letter-spacing: 0.5px; }
                .data-box { border: 1px solid #000; border-radius: 4px; padding: 5px 6px; margin-bottom: 8px; font-size: 9pt; background-color: #fff; line-height: 1.3; }
                
                /* Área de Conteúdo (Atestado) */
                .prescription-wrapper { flex: 1; display: flex; flex-direction: column; }
                .prescription-border { border: 1px solid #000; border-radius: 4px; padding: 20px; flex: 1; display: flex; flex-direction: column; justify-content: space-between; }
                /* line-height base reduzido de 1.8 para 1.4 — o Quill grava cada parágrafo
                   como <p>, e o margin padrão do navegador para <p> SOMADO a um line-height
                   alto é o que causava o "espaçamento duplo" que estourava a área impressa.
                   Usuário agora controla o espaçamento por parágrafo via toolbar
                   (style="line-height:X" inline, que sobrescreve este valor base). */
                .content-text { line-height: 1.4; text-align: justify; font-size: 12pt; }
                .content-text p { margin: 0 0 0.5em 0; }
                .content-text p:last-child { margin-bottom: 0; }
                .content-text ol, .content-text ul { margin: 0 0 0.5em 0; padding-left: 1.4em; }
                .content-text li { margin-bottom: 0.15em; }
                .content-text .ql-align-center { text-align: center; }
                .content-text .ql-align-right { text-align: right; }
                .content-text .ql-align-justify { text-align: justify; }
                .content-text .ql-size-small { font-size: 0.75em; }
                .content-text .ql-size-large { font-size: 1.5em; }
                .content-text .ql-size-huge { font-size: 2.5em; }
                
                /* Assinatura */
                .signature-area { margin-top: 40px; text-align: center; }
                .signature-line { border-top: 1px solid #000; width: 60%; margin: 0 auto 5px auto; }
                .location-date { margin-top: 5px; font-size: 10pt; }
                
                /* Rodapé do Sistema */
                .system-footer { margin-top: 15px; padding-top: 5px; border-top: 1px dashed #999; font-size: 8pt; color: #555; display: flex; justify-content: space-between; }
                ${cssFluxo}
            </style>
        </head>
        <body>
            <div class="sheet">
                <div class="header-container">
                    <div class="header-top">
                        ${inst.logoLeft ? `<img src="${inst.logoLeft}" class="header-logo">` : '<div style="width:35px"></div>'}
                        <div class="header-text">
                            <div class="header-mantenedora">${inst.mantenedora}<br>${inst.secundaria}</div>
                        </div>
                        ${inst.logoRight ? `<img src="${inst.logoRight}" class="header-logo">` : '<div style="width:35px"></div>'}
                    </div>
                    <div class="header-hospital">${inst.nome}</div>
                </div>
                
                <div class="rx-title">${docTitle}</div>
                
                <div class="section-label">EMITENTE</div>
                <div class="data-box">
                    <div><strong>Dr(a). ${doctorName}</strong> (${councilDisplay} ${doctorCRM})</div>
                    <div style="font-size: 9pt; margin-top: 2px; color:#444;">${inst.endereco} &nbsp;|&nbsp; Tel: ${inst.contato}${inst.cnes ? ` &nbsp;|&nbsp; CNES: ${inst.cnes}` : ''}</div>
                </div>
                
                <div class="section-label">PACIENTE</div>
                <div class="data-box">
                    <div><strong>Nome:</strong> ${certData.patientName || 'Não informado'}${certData.pacienteExtra ? ` &nbsp;|&nbsp; ${certData.pacienteExtra}` : ''}</div>
                    ${certData.pacienteLinha2 ? `<div style="margin-top:2px">${certData.pacienteLinha2}</div>` : ''}
                </div>
                
                <div class="prescription-wrapper">
                    ${fluxo ? '' : '<div class="section-label">DECLARAÇÃO</div>'}
                    <div class="prescription-border">
                        <div class="content-text">
                            ${formattedText}
                            ${certData.cid ? `<p style="margin-top: 20px;"><strong>CID-10:</strong> ${certData.cid}</p>` : ''}
                            ${cidBlockHTML}
                        </div>
                        
                        <div class="signature-area">
                            <div style="height: 40px;"></div>
                            <div class="signature-line"></div>
                            <div style="font-size: 9pt; color: #555;">Carimbo e Assinatura do Médico</div>
                            <div class="location-date">${inst.cidade || 'Local'} ${inst.uf ? '- ' + inst.uf : ''}, ${dateString}.</div>
                        </div>
                    </div>
                </div>
                
                <div class="system-footer">
                    <div>Impresso em ${dateString} às ${timeString} por ${doctorName}</div>
                    <div>Documento gerado eletronicamente</div>
                </div>
            </div>
        </body>
        </html>`;
    }
}