// ui/PrescriptionView.js

export const PrescriptionView = {

    /**
     * Gera o HTML principal do Modal
     */
    getModalHTML(patient, ageDisplay, medCatalog) {
        // Gera as opções do datalist separadamente para não poluir o template principal
        const catalogOptions = medCatalog
            .map(m => `<option value="${m.name} ${m.concentration}">`)
            .join('');

        const initialWeight = patient.weight || '';

        return `
            <div id="presc-modal-overlay" class="fixed inset-0 bg-black bg-opacity-60 flex justify-center items-center z-50 backdrop-blur-sm">
                <div class="bg-white w-11/12 max-w-5xl h-[90vh] rounded-xl shadow-2xl flex flex-col animate-fade-in-up">
                  
                  <div class="flex-none flex justify-between items-center border-b p-4 bg-gray-50 rounded-t-xl">
                    <h2 class="text-xl font-bold text-gray-800 flex items-center gap-2">📄 Nova Prescrição</h2>
                    <button id="btn-close-modal" class="text-gray-400 hover:text-red-500 transition text-2xl font-bold">&times;</button>
                  </div>

                  <div class="flex-grow overflow-y-auto p-6 space-y-6 custom-scrollbar">
                    
                    <fieldset class="grid grid-cols-1 md:grid-cols-12 gap-3 border p-4 rounded-lg bg-white shadow-sm">
                        <legend class="text-xs font-bold text-blue-600 px-2 uppercase tracking-wide">Identificação</legend>
                        
                        <div class="md:col-span-6">
                            <label class="text-xs text-gray-500">Nome</label>
                            <input type="text" id="presc-name" class="w-full border-b border-gray-300 focus:border-blue-500 outline-none py-1 font-medium" value="${patient.name || ''}">
                        </div>
                        
                        <div class="md:col-span-2">
                            <label class="text-xs text-gray-500">Peso (kg)</label>
                            <input type="number" id="presc-weight" class="w-full border-b border-gray-300 focus:border-blue-500 outline-none py-1 font-bold text-blue-700" value="${initialWeight}" step="0.1" placeholder="00.0">
                        </div>

                        <div class="md:col-span-4">
                            <label class="text-xs text-gray-500">Idade</label>
                            <div class="text-sm text-gray-700 py-1 font-semibold flex items-center gap-2">
                                <span>${ageDisplay}</span>
                                <input type="hidden" id="presc-dob" value="${patient.birthdate || ''}">
                            </div>
                        </div>

                        <div class="md:col-span-12">
                            <label class="text-xs text-gray-500">Endereço</label>
                            <input type="text" id="presc-address" class="w-full border-b border-gray-300 focus:border-blue-500 outline-none py-1 text-sm" placeholder="Rua, Número...">
                        </div>
                    </fieldset>

                    <div class="bg-blue-50 p-4 rounded-lg border border-blue-100 shadow-inner">
                        
                        <div class="flex flex-wrap items-center gap-2 text-sm mb-4 border-b border-blue-200 pb-2">
                            <span class="text-blue-600 font-bold">🧮 Calc Rápida:</span>
                            <input type="number" id="calc-dose-ref" placeholder="Dose" class="border p-1 rounded w-20 text-center text-sm">
                            <select id="calc-unit" class="border p-1 rounded bg-white text-sm"><option value="mg">mg/kg</option><option value="ml">ml/kg</option><option value="gotas">gotas/kg</option></select>
                            <span class="text-gray-400">=</span>
                            <strong id="calc-result" class="text-blue-800 text-lg min-w-[60px]">---</strong>
                            <button id="btn-apply-calc" class="text-xs bg-white border border-blue-300 text-blue-600 px-2 py-1 rounded hover:bg-blue-100">Copiar</button>
                        </div>

                        <div class="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
                            <div class="md:col-span-5">
                                <label class="text-xs font-bold text-gray-600">Medicamento</label>
                                <input list="catalog-list" id="input-med-name" class="w-full border p-2 rounded focus:ring-2 ring-blue-200 outline-none" placeholder="Busque ou digite...">
                                <datalist id="catalog-list">${catalogOptions}</datalist>
                            </div>
                            <div class="md:col-span-5">
                                <div class="flex justify-between items-center mb-1">
                                    <label class="text-xs font-bold text-gray-600">Posologia</label>
                                    <button type="button" id="btn-show-help" class="text-blue-500 hover:text-blue-700 text-xs underline font-bold">? Fórmulas</button>
                                </div>
                                <input type="text" id="input-med-usage" class="w-full border p-2 rounded focus:ring-2 ring-blue-200 outline-none font-mono text-sm" placeholder="Ex: Tomar \${teto(peso)} gotas...">
                            </div>
                            <div class="md:col-span-2">
                                 <label class="text-xs font-bold text-gray-600">Total</label>
                                 <input type="text" id="input-med-total" class="w-full border p-2 rounded text-center" placeholder="1cx">
                            </div>
                            <div class="md:col-span-12 mt-2">
                                <button id="btn-add-med" class="w-full bg-blue-600 text-white font-bold py-2 rounded shadow hover:bg-blue-700 transition">+ Adicionar</button>
                            </div>
                        </div>
                    </div>

                    <div>
                        <h3 class="font-bold text-gray-700 mb-2 border-b pb-1">Itens da Receita</h3>
                        <div id="medication-list" class="space-y-2 pb-4"></div>
                    </div>
                  </div>

                  <div class="flex-none bg-gray-100 p-4 rounded-b-xl border-t flex flex-col md:flex-row justify-between items-center gap-4">
                     <div class="flex items-center gap-2 w-full md:w-auto bg-white p-1 rounded border shadow-sm">
                        <select id="template-selector" class="bg-transparent text-sm p-1 outline-none w-40">
                            <option value="">Carregar Modelo...</option>
                        </select>
                        <button id="btn-load-template" class="text-blue-600 hover:bg-blue-50 px-2 py-1 rounded text-sm font-bold">Carregar</button>
                        <div class="h-4 w-px bg-gray-300 mx-1"></div>
                        <button id="btn-save-template" class="text-green-600 hover:bg-green-50 px-2 py-1 rounded text-sm font-bold">Salvar Novo</button>
                     </div>
                     <div class="flex gap-3 w-full md:w-auto">
                        <button id="btn-cancel" class="flex-1 md:flex-none px-4 py-2 text-gray-600 hover:bg-gray-200 rounded font-medium">Cancelar</button>
                        <button id="btn-print" class="flex-1 md:flex-none px-6 py-2 bg-blue-700 text-white font-bold rounded shadow hover:bg-blue-800 flex items-center justify-center gap-2">
                            <span>🖨️</span> IMPRIMIR
                        </button>
                     </div>
                  </div>
                </div>
            </div>
        `;
    },

    /**
     * Gera o HTML da Lista de Medicamentos
     */
    getListHTML(items) {
        if (items.length === 0) {
            return '<div class="p-4 text-center border-2 border-dashed border-gray-300 rounded text-gray-400 bg-gray-50">Nenhum item na receita</div>';
        }

        return items.map((item, index) => `
            <div class="flex items-center gap-3 bg-white p-3 rounded border shadow-sm hover:shadow-md transition group animate-fade-in">
                <div class="flex flex-col gap-1">
                    <button onclick="window.moveMedItem(${index}, -1)" class="p-1 hover:bg-gray-100 rounded ${index === 0 ? 'text-gray-300 cursor-not-allowed' : 'text-gray-600'}">▲</button>
                    <button onclick="window.moveMedItem(${index}, 1)" class="p-1 hover:bg-gray-100 rounded ${index === items.length - 1 ? 'text-gray-300 cursor-not-allowed' : 'text-gray-600'}">▼</button>
                </div>
                <div class="flex-grow border-l pl-3">
                    <div class="flex justify-between items-center">
                        <span class="font-bold text-gray-800 text-lg">${index + 1}. ${item.name}</span>
                        ${item.total ? `<span class="bg-blue-100 text-blue-800 text-xs px-2 py-1 rounded font-bold border border-blue-200">Qtd: ${item.total}</span>` : ''}
                    </div>
                    <div class="text-gray-600 mt-1 font-medium">${item.usage}</div>
                </div>
                <button onclick="window.removeMedItem(${index})" class="p-2 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded transition" title="Remover">🗑️</button>
            </div>
        `).join('');
    },

    /**
     * Gera o HTML completo da Janela de Impressão
     */
    /**
     * Gera o HTML completo para impressão (A4 Paisagem com Dupla Via)
     * @param {Object} data - Dados da prescrição
     * @param {string} type - 'SIMPLES' ou 'ESPECIAL' (Padrão: Simples)
     */
    getPrintHTML(data, type = 'SIMPLES') {
        // 1. Extrai os dados da instituição (vinda do Firestore via PrescriptionModal)
        // Se não houver, usa um objeto vazio para evitar erros de undefined
        const inst = data.institution || {};

        // 2. Configurações de Paginação
        // Receita Especial (Controle Especial) = Máx 3 itens (lei/espaço)
        // Receita Simples = Máx 5 itens
        const isSpecial = type === 'ESPECIAL';
        const itemsPerPage = isSpecial ? 3 : 5; 
        
        // 3. Fatia os itens em páginas (Chunks)
        const pages = [];
        if (data.items && data.items.length > 0) {
            for (let i = 0; i < data.items.length; i += itemsPerPage) {
                pages.push(data.items.slice(i, i + itemsPerPage));
            }
        } else {
            // Se não tiver itens (ex: teste ou impressão vazia), cria uma página em branco
            pages.push([]);
        }

        // 4. Gera o HTML de todas as páginas (Sheets)
        const pagesHTML = pages.map((pageItems, pageIndex) => {
            return `
                <div class="sheet">
                    ${this.renderVia(data, pageItems, inst, isSpecial, 1, pageIndex + 1, pages.length)}
                    
                    ${this.renderVia(data, pageItems, inst, isSpecial, 2, pageIndex + 1, pages.length)}
                </div>
            `;
        }).join('');

        // 5. Retorna o HTML Completo com link para o CSS externo
        return `
            <!DOCTYPE html>
            <html lang="pt-BR">
            <head>
                <meta charset="UTF-8">
                <title>Receita ${type} - ${data.name}</title>
                
                <link rel="stylesheet" href="css/print.css">
                
            </head>
            <body>
                ${pagesHTML}
            </body>
            </html>
        `;
    },

    /**
     * Renderiza o layout idêntico ao Receituário de Controle Especial (PDF)
     */
    renderVia(data, items, inst, isSpecial, viaNumber, pageNum, totalPages) {
        const viaText = viaNumber === 1 
            ? "1ª VIA - RETENÇÃO NA FARMÁCIA OU PACIENTE" 
            : "2ª VIA - ORIENTAÇÃO AO PACIENTE";
        
        const mainTitle = isSpecial ? "RECEITUÁRIO DE CONTROLE ESPECIAL" : "RECEITUÁRIO SIMPLES";
        
        // Dados da Instituição/Emitente
        const emitenteNome = inst.nomeInstituicao || inst.nomeMantenedora || "NOME DO EMITENTE";
        const emitenteEndereco = `${inst.endereco || ''}, ${inst.numero || ''} ${inst.bairro || ''}`;
        const emitenteCidade = inst.cidade || '';
        const emitenteUF = inst.uf || '';
        const emitenteTel = inst.contato1 || inst.contato2 || '';
        
        // HTML do Rodapé Especial (Comprador + Fornecedor)
        const footerSpecialHTML = `
            <div class="footer-grid">
                <div class="footer-col">
                    <div class="footer-title">IDENTIFICAÇÃO DO COMPRADOR</div>
                    
                    <div class="footer-row">
                        <div class="f-field grow">
                            <span class="f-label">NOME COMPLETO:</span>
                            <span class="f-input"></span>
                        </div>
                    </div>
                    
                    <div class="footer-row">
                        <div class="f-field grow">
                            <span class="f-label">RG:</span>
                        </div>
                        <div class="f-field" style="width: 40%">
                            <span class="f-label">ÓRGÃO EMISSOR:</span>
                        </div>
                    </div>
                    
                    <div class="footer-row">
                        <div class="f-field grow">
                            <span class="f-label">ENDEREÇO COMPLETO:</span>
                        </div>
                    </div>
                    
                    <div class="footer-row">
                        <div class="f-field grow">
                            <span class="f-label">CIDADE:</span>
                        </div>
                        <div class="f-field" style="width: 20%">
                            <span class="f-label">UF:</span>
                        </div>
                        <div class="f-field" style="width: 35%">
                            <span class="f-label">TELEFONE:</span>
                        </div>
                    </div>
                </div>

                <div class="footer-col">
                    <div class="footer-title">IDENTIFICAÇÃO DO FORNECEDOR</div>
                     <div class="footer-row">
                        <div class="f-field grow">
                            <span class="f-label">NOME FARMACÊUTICO:</span>
                        </div>
                    </div>
                     <div class="footer-row">
                         <div class="f-field grow">
                            <span class="f-label">DATA:</span>
                             <span class="f-input" style="margin-top:10px">___/___/______</span>
                        </div>
                         <div class="f-field grow">
                            <span class="f-label">CRF:</span>
                        </div>
                         <div class="f-field grow">
                            <span class="f-label">ASSINATURA:</span>
                        </div>
                    </div>
                     <div class="footer-row" style="flex-grow:1; border-bottom:none; align-items:flex-end; padding-bottom:5px; justify-content:center;">
                        <div style="text-align:center;">
                            <span class="f-label" style="display:block; border-top:1px solid #000; width:120px; padding-top:2px;">CARIMBO DA FARMÁCIA</span>
                        </div>
                    </div>
                </div>
            </div>
        `;

        return `
            <div class="via">
                
                <div class="header-box">
                    <div class="header-title">IDENTIFICAÇÃO DO EMITENTE</div>
                    <div style="display: flex;">
                        ${inst.logo1_url ? `
                        <div class="logo-container">
                            <img src="${inst.logo1_url}" class="logo-img">
                        </div>` : ''}
                        
                        <div style="flex-grow: 1; display: flex; flex-direction: column;">
                            <div class="row" style="border-bottom: 1px solid #000;">
                                <div class="col grow">
                                    <span class="label-text">NOME COMPLETO:</span>
                                    <span class="field-value">${emitenteNome}</span>
                                </div>
                                <div class="col" style="width: 80px;">
                                    <span class="label-text">CRM/CNPJ:</span>
                                    <span class="field-value">${inst.cnpj || ''}</span>
                                </div>
                                <div class="col" style="width: 40px;">
                                    <span class="label-text">UF:</span>
                                    <span class="field-value">${emitenteUF}</span>
                                </div>
                            </div>
                            <div class="row">
                                <div class="col grow">
                                    <span class="label-text">ENDEREÇO COMPLETO:</span>
                                    <span class="field-value">${emitenteEndereco}</span>
                                </div>
                                <div class="col" style="width: 100px;">
                                    <span class="label-text">CIDADE:</span>
                                    <span class="field-value">${emitenteCidade}</span>
                                </div>
                                <div class="col" style="width: 90px;">
                                    <span class="label-text">TELEFONE:</span>
                                    <span class="field-value">${emitenteTel}</span>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>

                <div class="rx-title">${mainTitle}</div>

                <div class="header-box">
                    <div class="row" style="border-bottom: 1px solid #000;">
                        <div class="col grow">
                            <span class="label-text">NOME PACIENTE:</span>
                            <span class="field-value" style="font-size: 12px;">${data.name}</span>
                        </div>
                    </div>
                    <div class="row">
                        <div class="col grow">
                            <span class="label-text">ENDEREÇO COMPLETO:</span>
                            <span class="field-value">${data.address || ''}</span>
                        </div>
                    </div>
                </div>

                <div class="prescription-area">
                    <div class="presc-label">PRESCRIÇÃO:</div>
                    
                    ${items.map((item, idx) => `
                        <div class="med-item">
                            <div class="med-name">${idx + 1}. ${item.name} ${item.total ? `(${item.total})` : ''}</div>
                            <div class="med-usage">${item.usage}</div>
                        </div>
                    `).join('')}

                    ${items.length === 0 ? '<div style="text-align:center; color:#ccc; margin-top:20px;">--- ESPAÇO RESERVADO PARA PRESCRIÇÃO ---</div>' : ''}
                </div>

                ${isSpecial ? footerSpecialHTML : `
                    <div class="simple-footer">
                        <div style="margin-bottom:20px;">_______________________________________________</div>
                        <div><b>${data.doctorName || 'Assinatura do Médico'}</b></div>
                        <div>CRM: ${data.crm || '00000'}</div>
                    </div>
                `}

                <div class="page-num">Pág. ${pageNum}/${totalPages}</div>
                <div class="via-tag">${viaText}</div>
            </div>
        `;
    }
};