export const pharmacy = (patients, userId, state) => {
    const p = state?.permissions || {};
    const isAdmin = p.is_sys_admin || p.module_admin;

    const showDispense  = isAdmin || p.module_pharmacy_dispense  || p.module_pharmacy;
    const showStock     = isAdmin || p.module_pharmacy_stock     || p.module_pharmacy;
    const showReturns   = showDispense || showStock;

    const firstActiveTab = showDispense ? 'dispensation-queue' : showStock ? 'local-stock' : null;

    const tabBtn = (tab, label, badge = '') => {
        const isFirst = tab === firstActiveTab;
        return `<button data-action="pharmacy-switch-tab" data-tab="${tab}"
            class="pharmacy-tab-btn ${isFirst ? 'active border-emerald-600 text-emerald-600' : 'border-transparent text-slate-500'} relative min-w-0 flex-1 md:flex-none overflow-hidden bg-white py-3 px-5 text-sm font-bold text-center hover:bg-slate-50 focus:z-10 border-b-2 transition-colors">
            ${label}${badge}
        </button>`;
    };

    return `
        <div class="animate-in fade-in duration-500 flex flex-col h-full bg-slate-50/50">

            <!-- Cabeçalho Principal -->
            <div class="bg-white border-b px-6 py-4 flex flex-col md:flex-row md:items-center justify-between gap-4 sticky top-0 z-20">
                <div class="flex items-center gap-3">
                    <div class="w-10 h-10 bg-emerald-100 text-emerald-600 rounded-xl flex items-center justify-center shadow-inner">
                        <i data-lucide="flask-conical" class="w-5 h-5"></i>
                    </div>
                    <div>
                        <h2 class="text-xl font-black text-slate-800 tracking-tight leading-tight">Farmácia Hospitalar</h2>
                        <p class="text-xs text-slate-500 font-medium">Dispensação, Estoque e Validação Clínica</p>
                    </div>
                </div>

                <div class="flex items-center gap-3">
                    <div class="relative">
                        <div class="absolute inset-y-0 left-0 flex items-center pl-3 pointer-events-none text-slate-400">
                            <i data-lucide="map-pin" class="w-4 h-4"></i>
                        </div>
                        <select id="pharmacy-location-select" class="pl-9 pr-8 py-2 bg-white border border-slate-200 rounded-lg text-sm font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-transparent min-w-[250px] appearance-none cursor-pointer hover:bg-slate-50 transition">
                            <option value="">Carregando locais...</option>
                        </select>
                        <div class="absolute inset-y-0 right-0 flex items-center pr-3 mx-2 pointer-events-none text-slate-400">
                            <i data-lucide="chevron-down" class="w-4 h-4"></i>
                        </div>
                    </div>
                    <button data-action="load-pharmacy-data" title="Recarregar Dados"
                        class="p-2 text-slate-400 hover:text-emerald-600 hover:bg-emerald-50 rounded-lg transition-colors border border-transparent hover:border-emerald-200">
                        <i data-lucide="refresh-cw" class="w-5 h-5"></i>
                    </button>
                </div>
            </div>

            <!-- Navegação por Abas -->
            <div class="px-6 pt-4 bg-white border-b">
                <nav class="flex space-x-1 overflow-x-auto" aria-label="Tabs" id="pharmacy-tabs">
                    ${showDispense  ? tabBtn('dispensation-queue', 'Fila de Dispensação', `<span id="pharmacy-queue-badge" class="ml-2 inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-700 hidden">0</span>`) : ''}
                    ${showStock     ? tabBtn('local-stock',        'Estoque Local')  : ''}
                    ${showReturns   ? tabBtn('returns',            'Devoluções / Estornos') : ''}
                </nav>
            </div>

            <!-- Área de Conteúdo -->
            <div class="p-6 flex-1 overflow-y-auto">
                <div id="pharmacy-content-area" class="h-full">
                    <div class="h-full flex items-center justify-center">
                        <div class="text-center text-slate-400">
                            <i data-lucide="loader-2" class="w-8 h-8 animate-spin mx-auto mb-3"></i>
                            <p>Carregando dados da farmácia...</p>
                        </div>
                    </div>
                </div>
            </div>
            
        </div>

        <!-- Add Stock Modal -->
        <div id="modal-add-stock" class="fixed inset-0 bg-slate-900/80 backdrop-blur-sm z-50 hidden flex items-center justify-center p-4 opacity-0 transition-opacity duration-300">
            <div class="bg-white rounded-2xl w-full max-w-2xl shadow-2xl overflow-hidden transform scale-95 transition-transform duration-300 flex flex-col max-h-[90vh]">
                <div class="px-6 py-4 border-b border-slate-100 flex justify-between items-center bg-slate-50">
                    <h3 class="text-lg font-bold text-slate-800 flex items-center gap-2">
                        <div class="w-8 h-8 rounded-lg bg-emerald-100 text-emerald-600 flex items-center justify-center">
                            <i data-lucide="package-plus" class="w-4 h-4"></i>
                        </div>
                        Entrada de Estoque
                    </h3>
                    <button type="button" data-action="close-add-stock" class="text-slate-400 hover:text-slate-600 hover:bg-slate-200 p-2 rounded-lg transition-colors">
                        <i data-lucide="x" class="w-5 h-5"></i>
                    </button>
                </div>
                
                <div class="p-6 overflow-y-auto">
                    <form id="form-add-stock" class="space-y-6">
                        
                        <!-- Search Catalog -->
                        <div>
                            <label class="block text-sm font-bold text-slate-700 mb-1">Buscar Medicamento (CMED)</label>
                            <div class="relative">
                                <div class="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                                    <i data-lucide="search" class="w-4 h-4 text-slate-400"></i>
                                </div>
                                <input type="text" id="stock-search-input" autocomplete="off" placeholder="Digite o princípio ativo, SIGTAP ou TUSS..." 
                                    class="w-full pl-10 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm focus:ring-2 focus:ring-emerald-500 focus:border-transparent transition-all outline-none">
                                
                                <div id="stock-search-results" class="absolute z-10 w-full mt-1 bg-white border border-slate-200 rounded-lg shadow-xl max-h-60 overflow-y-auto hidden">
                                    <!-- Results go here -->
                                </div>
                            </div>
                        </div>

                        <!-- Selected Item Preview -->
                        <div id="stock-selected-preview" class="hidden bg-blue-50 border border-blue-100 p-4 rounded-xl flex gap-4 items-start">
                            <div class="bg-white p-2 text-blue-500 rounded-lg border border-blue-100 shadow-sm mt-1">
                                <i data-lucide="pill" class="w-5 h-5"></i>
                            </div>
                            <div class="flex-1">
                                <h4 id="preview-med-name" class="font-bold text-blue-900 text-sm"></h4>
                                <p id="preview-med-desc" class="text-xs text-blue-700 mt-0.5 line-clamp-2"></p>
                                <div class="flex gap-2 mt-2">
                                    <span id="preview-med-sigtap" class="text-[10px] font-mono bg-white text-blue-600 px-2 py-0.5 rounded border border-blue-100"></span>
                                    <span id="preview-med-class" class="text-[10px] bg-white text-blue-600 px-2 py-0.5 rounded border border-blue-100"></span>
                                </div>
                            </div>
                            <input type="hidden" id="stock-hidden-item-id">
                            <input type="hidden" id="stock-hidden-item-data">
                        </div>

                        <!-- Quantities & Details -->
                        <div id="stock-details-section" class="hidden space-y-4">
                            
                            <!-- Strict Inventory Mode Fields -->
                            <div id="strict-inventory-fields" class="grid grid-cols-1 md:grid-cols-3 gap-4 p-4 bg-amber-50 rounded-xl border border-amber-200 hidden relative overflow-hidden">
                                <div class="absolute top-0 right-0 w-32 h-32 bg-amber-500/5 rounded-bl-full -z-10"></div>
                                
                                <div class="md:col-span-3 mb-2 flex items-center gap-2">
                                    <i data-lucide="shield-alert" class="w-4 h-4 text-amber-600"></i>
                                    <span class="text-xs font-bold text-amber-800 uppercase tracking-wider">Modo Rigoroso Ativo (FEFO)</span>
                                </div>

                                <div class="md:col-span-3">
                                    <label class="block text-xs font-bold text-slate-600 mb-1">Código de Barras / QR (Biometria/Scanner)</label>
                                    <div class="relative">
                                        <div class="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                                            <i data-lucide="barcode" class="w-4 h-4 text-slate-400"></i>
                                        </div>
                                        <input type="text" id="stock-barcode" placeholder="Aguardando leitor..." 
                                            class="w-full pl-10 pr-4 py-2 bg-white border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-amber-500 outline-none font-mono">
                                    </div>
                                </div>

                                <div>
                                    <label class="block text-xs font-bold text-slate-600 mb-1">Cód. Lote</label>
                                    <input type="text" id="stock-batch-number" placeholder="Ex: L-4920" 
                                        class="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-amber-500 outline-none font-mono uppercase">
                                </div>
                                
                                <div>
                                    <label class="block text-xs font-bold text-slate-600 mb-1">Validade (Expira em)</label>
                                    <input type="date" id="stock-expiration-date" 
                                        class="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-amber-500 outline-none">
                                </div>

                                <div>
                                    <label class="block text-xs font-bold text-slate-600 mb-1">Fabricante</label>
                                    <input type="text" id="stock-manufacturer" placeholder="Ex: Eurofarma, Genérico, etc" 
                                        class="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-amber-500 outline-none">
                                </div>
                            </div>

                            <div class="grid grid-cols-2 gap-4">
                                <div>
                                    <label class="block text-xs font-bold text-slate-600 mb-1">Quantidade Entrante</label>
                                    <div class="relative">
                                        <input type="number" id="stock-quantity-in" min="1" required placeholder="0" 
                                            class="w-full pl-4 pr-12 py-2 border border-slate-300 rounded-lg text-lg font-bold text-slate-800 focus:ring-2 focus:ring-emerald-500 outline-none">
                                        <div class="absolute inset-y-0 right-0 pr-3 flex items-center pointer-events-none text-slate-400 text-sm font-bold" id="stock-unit-label">
                                            UN
                                        </div>
                                    </div>
                                </div>
                                <div>
                                    <label class="block text-xs font-bold text-slate-600 mb-1">Custo Unitário (R$)</label>
                                    <input type="number" step="0.01" min="0" id="stock-unit-cost" placeholder="0.00" 
                                        class="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-emerald-500 outline-none">
                                </div>
                            </div>
                        </div>

                    </form>
                </div>

                <div class="px-6 py-4 border-t border-slate-100 bg-slate-50 flex justify-end gap-3">
                    <button type="button" data-action="close-add-stock" class="px-4 py-2 text-sm font-bold text-slate-600 hover:text-slate-800 hover:bg-slate-200 rounded-lg transition-colors">
                        Cancelar
                    </button>
                    <button type="button" id="btn-save-stock" disabled class="px-6 py-2 text-sm font-bold text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 disabled:cursor-not-allowed rounded-lg shadow-md hover:shadow-lg transition-all flex items-center gap-2">
                        <i data-lucide="check" class="w-4 h-4"></i> Confirmar Entrada
                    </button>
                </div>
            </div>
        </div>
        <!-- Return Stock Modal -->
        <div id="modal-return-stock" class="fixed inset-0 bg-slate-900/80 backdrop-blur-sm z-50 hidden flex items-center justify-center p-4 opacity-0 transition-opacity duration-300">
            <div class="bg-white rounded-2xl w-full max-w-lg shadow-2xl overflow-hidden transform scale-95 transition-transform duration-300 flex flex-col">
                <div class="px-6 py-4 border-b border-slate-100 flex justify-between items-center bg-rose-50">
                    <h3 class="text-lg font-bold text-slate-800 flex items-center gap-2">
                        <div class="w-8 h-8 rounded-lg bg-rose-100 text-rose-600 flex items-center justify-center">
                            <i data-lucide="package-minus" class="w-4 h-4"></i>
                        </div>
                        Devolver / Estornar Item
                    </h3>
                    <button type="button" data-action="close-return-stock" class="text-slate-400 hover:text-slate-600 hover:bg-slate-200 p-2 rounded-lg transition-colors">
                        <i data-lucide="x" class="w-5 h-5"></i>
                    </button>
                </div>
                
                <div class="p-6">
                    <form id="form-return-stock" class="space-y-5">
                        <input type="hidden" id="return-patient-id">
                        <input type="hidden" id="return-bill-item-id">
                        <input type="hidden" id="return-medication-name">
                        <input type="hidden" id="return-batch-number">
                        
                        <div class="bg-slate-50 border border-slate-200 p-4 rounded-xl mb-4">
                            <p class="text-xs text-slate-500 font-bold uppercase tracking-wider mb-1">Item a Estornar</p>
                            <p id="return-display-name" class="font-bold text-slate-800"></p>
                            <div class="flex gap-4 mt-2 text-sm text-slate-600">
                                <div><span class="text-xs text-slate-400">Lote:</span> <span id="return-display-batch" class="font-mono font-medium"></span></div>
                                <div><span class="text-xs text-slate-400">Qtd Máx:</span> <span id="return-display-max" class="font-bold text-rose-600"></span></div>
                            </div>
                        </div>

                        <div>
                            <label class="block text-sm font-bold text-slate-700 mb-1">Quantidade a Devolver</label>
                            <input type="number" id="return-quantity" min="1" step="1" required
                                class="w-full px-4 py-2 bg-white border border-slate-300 rounded-lg focus:ring-2 focus:ring-rose-500 focus:border-transparent transition-all outline-none font-bold text-rose-600">
                        </div>

                        <div>
                            <label class="block text-sm font-bold text-slate-700 mb-1">Motivo do Estorno</label>
                            <select id="return-reason" required class="w-full px-4 py-2 bg-white border border-slate-300 rounded-lg focus:ring-2 focus:ring-rose-500 focus:border-transparent transition-all outline-none text-slate-700">
                                <option value="" disabled selected>Selecione um motivo...</option>
                                <option value="ALTA_MEDICA">Alta Médica</option>
                                <option value="SUSPENSAO">Suspensão do Medicamento</option>
                                <option value="OBITO">Óbito</option>
                                <option value="ERRO_DISPENSACAO">Erro de Dispensação</option>
                                <option value="RECUSA_PACIENTE">Recusa pelo Paciente</option>
                                <option value="OUTROS">Outros</option>
                            </select>
                        </div>
                    </form>
                </div>
                
                <div class="px-6 py-4 bg-slate-50 border-t border-slate-100 flex justify-end gap-3 rounded-b-2xl">
                    <button type="button" data-action="close-return-stock" class="px-5 py-2.5 text-sm font-bold text-slate-600 hover:bg-slate-200 transition-colors rounded-xl">
                        Cancelar
                    </button>
                    <button type="button" id="btn-confirm-return" class="bg-rose-600 hover:bg-rose-700 flex items-center gap-2 text-white px-6 py-2.5 rounded-xl text-sm font-bold shadow-md shadow-rose-200 transition-all">
                        <i data-lucide="undo-2" class="w-4 h-4"></i> Confirmar Devolução
                    </button>
                </div>
            </div>
        </div>
    `;
};
