// src/ui/CertificateView.js

export class CertificateView {
    static getModalHTML(patient) {
        // Data de hoje formatada para o input type="date"
        const today = new Date().toISOString().split('T')[0];

        return `
        <div id="cert-modal-overlay" class="fixed inset-0 bg-black bg-opacity-50 flex justify-center items-center z-50 backdrop-blur-sm animate-fade-in">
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

                <div class="flex-1 overflow-y-auto p-6 bg-gray-50 flex flex-col lg:flex-row gap-6">
                    
                    <div class="w-full lg:w-1/3 flex flex-col gap-4">
                        <div class="bg-white p-4 rounded-lg shadow-sm border border-gray-200">
                            <h3 class="font-bold text-gray-700 mb-3 border-b pb-2 text-sm uppercase tracking-wider">Parâmetros Rápidos</h3>
                            
                            <div class="space-y-4">
                                <div>
                                    <label class="block text-xs font-bold text-gray-600 mb-1">Dias de Afastamento</label>
                                    <input type="number" id="cert-days" min="1" class="w-full border border-gray-300 rounded p-2 text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none" placeholder="Ex: 3">
                                </div>

                                <div>
                                    <label class="block text-xs font-bold text-gray-600 mb-1">Data de Início</label>
                                    <div class="flex gap-2">
                                        <input type="date" id="cert-start-date" value="${today}" class="flex-1 border border-gray-300 rounded p-2 text-sm focus:ring-2 focus:ring-blue-500 outline-none">
                                        <button id="btn-cert-tomorrow" class="bg-gray-100 hover:bg-gray-200 text-gray-700 text-xs font-bold px-3 rounded border border-gray-300 transition" title="Mudar para Amanhã">Amanhã</button>
                                    </div>
                                </div>

                                <div class="pt-2 border-t border-gray-100">
                                    <button id="btn-toggle-cid" class="w-full flex justify-between items-center bg-gray-50 hover:bg-gray-100 border border-gray-200 p-2 rounded text-sm font-bold text-gray-700 transition">
                                        <span>Incluir CID-10</span>
                                        <span id="cid-toggle-icon" class="text-gray-400">➕</span>
                                    </button>
                                    <div id="cid-container" class="hidden mt-2">
                                        <input type="text" id="cert-cid" class="w-full border border-gray-300 rounded p-2 text-sm focus:ring-2 focus:ring-blue-500 outline-none uppercase" placeholder="Ex: J03.9">
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>

                    <div class="w-full lg:w-2/3 flex flex-col gap-2">
                        <label class="block text-xs font-bold text-gray-600">Texto do Atestado (Editável)</label>
                        <textarea id="cert-final-text" class="w-full flex-1 min-h-[300px] border border-gray-300 rounded-lg p-4 text-sm focus:ring-2 focus:ring-blue-500 outline-none resize-none leading-relaxed text-gray-800 bg-white shadow-sm" placeholder="O texto do atestado aparecerá aqui..."></textarea>
                        <p class="text-[10px] text-gray-400 italic">Dica: Pode digitar livremente ou usar os controles à esquerda para gerar o texto automático.</p>
                    </div>
                </div>

                <div class="bg-white border-t border-gray-200 p-4 flex justify-between items-center">
                    <button id="btn-save-cert-template" class="text-sm text-blue-600 hover:text-blue-800 font-bold px-3 py-2 rounded hover:bg-blue-50 transition">💾 Salvar como Modelo</button>
                    <div class="flex gap-3">
                        <button id="btn-cancel-cert" class="px-4 py-2 text-sm font-bold text-gray-600 hover:bg-gray-100 rounded transition">Cancelar</button>
                        
                        <button id="btn-save-cert" class="px-4 py-2 bg-green-600 hover:bg-green-700 text-white text-sm font-bold rounded shadow transition flex items-center gap-2">
                            💾 Salvar no Histórico
                        </button>

                        <button id="btn-print-cert" class="px-6 py-2 bg-blue-600 hover:bg-blue-700 text-white text-sm font-bold rounded shadow transition flex items-center gap-2">
                            <span>🖨️</span> Imprimir
                        </button>
                    </div>
                </div>

                <div id="cert-template-sidebar-backdrop" class="fixed inset-0 bg-black bg-opacity-30 z-[60] hidden transition-opacity"></div>
                <div id="cert-template-sidebar" class="fixed inset-y-0 right-0 w-80 md:w-96 bg-gray-50 shadow-2xl transform translate-x-full transition-transform duration-300 ease-in-out z-[70] flex flex-col border-l border-gray-200">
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
            </div>
        </div>`;
    }

    static getPrintHTML(certData, config, user) {
        // Layout de impressão semelhante à receita simples
        const inst = certData.institution || {};
        
        // Formatação de parágrafos para o texto do atestado
        const formattedText = certData.text.replace(/\n/g, '<br/>');

        // Bloco de consentimento do CID (só aparece se o CID foi preenchido)
        let cidBlockHTML = '';
        if (certData.cid && certData.cid.trim() !== '') {
            cidBlockHTML = `
                <div style="margin-top: 40px; font-size: 10pt; text-align: center;">
                    <p style="margin-bottom: 30px;">Desejo a divulgação do código CID-10 da doença:</p>
                    <div style="border-top: 1px solid #000; width: 60%; margin: 0 auto; padding-top: 5px;">
                        Assinatura do paciente ou responsável
                    </div>
                </div>
            `;
        }

        return `
        <html>
        <head>
            <title>Atestado Médico - ${certData.patientName}</title>
            <style>
                @page { size: A4; margin: 0; }
                body { font-family: Arial, sans-serif; margin: 0; padding: 0; background: #fff; color: #000; }
                .print-container { width: 210mm; min-height: 297mm; padding: 20mm; box-sizing: border-box; position: relative; display: flex; flex-direction: column; }
                .header { text-align: center; border-bottom: 2px solid #333; padding-bottom: 10px; margin-bottom: 30px; }
                .header img { max-height: 70px; object-fit: contain; margin-bottom: 10px; }
                .header-title { font-size: 16pt; font-weight: bold; margin: 0; }
                .header-subtitle { font-size: 10pt; color: #555; margin: 5px 0 0 0; }
                .doc-title { text-align: center; font-size: 18pt; font-weight: bold; margin-bottom: 40px; text-transform: uppercase; letter-spacing: 2px; }
                .content { flex-grow: 1; font-size: 12pt; line-height: 1.8; text-align: justify; }
                .footer { margin-top: 50px; border-top: 1px solid #ccc; padding-top: 15px; text-align: center; font-size: 9pt; color: #666; }
                .signature-area { margin-top: 60px; text-align: center; }
                .signature-line { border-top: 1px solid #000; width: 60%; margin: 0 auto; padding-top: 5px; }
            </style>
        </head>
        <body>
            <div class="print-container">
                <div class="header">
                    ${inst.logoUrl ? `<img src="${inst.logoUrl}" alt="Logo">` : ''}
                    <h1 class="header-title">${inst.name || 'Clínica Médica'}</h1>
                    <p class="header-subtitle">${inst.address || ''} ${inst.phone ? ' | ' + inst.phone : ''}</p>
                </div>
                
                <div class="doc-title">Atestado Médico</div>
                
                <div class="content">
                    ${formattedText}
                    ${certData.cid ? `<p style="margin-top: 20px;"><strong>CID-10:</strong> ${certData.cid}</p>` : ''}
                    ${cidBlockHTML}
                </div>

                <div class="signature-area">
                    ${inst.signatureUrl ? `<img src="${inst.signatureUrl}" style="max-height: 60px; margin-bottom: 5px;">` : '<div style="height: 60px;"></div>'}
                    <div class="signature-line">
                        ${user.displayName || 'Médico(a) Assistente'}<br>
                        ${inst.crm ? 'CRM: ' + inst.crm : ''}
                    </div>
                    <p style="margin-top: 20px;">Data: ${new Date().toLocaleDateString('pt-BR')}</p>
                </div>

                <div class="footer">
                    Documento gerado eletronicamente.
                </div>
            </div>
        </body>
        </html>
        `;
    }
}