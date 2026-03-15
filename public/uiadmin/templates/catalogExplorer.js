// public/uiadmin/templates/catalogExplorer.js
import { fetchCatalogPage, getCatalogCount, getTherapeuticClasses } from '../../src/modules/catalogExplorerModule.js';

export const CatalogExplorerView = {
    render() {
        return `
            <!-- VIEW: CATALOG EXPLORER -->
            <div id="view-catalog-explorer" class="hidden">
                <div class="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden shadow-xl min-h-[600px] flex flex-col">
                    
                    <!-- HEADER & FILTERS -->
                    <div class="p-6 border-b border-slate-800 bg-slate-950/30">
                        <div class="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 mb-6">
                            <div>
                                <h3 class="text-lg font-bold text-white flex items-center gap-2">
                                    <i data-lucide="search" class="w-5 h-5 text-indigo-400"></i>
                                    Explorador de Catálogo Global
                                </h3>
                                <p class="text-xs text-slate-400 mt-1">Consulte a base CMED/Anvisa completa e os insumos extraídos por IA.</p>
                            </div>
                            <div class="text-right">
                                <span id="catalog-count-badge" class="bg-indigo-500/10 text-indigo-400 text-[10px] font-bold px-2 py-1 rounded border border-indigo-500/20">
                                    CARREGANDO TOTAL...
                                </span>
                            </div>
                        </div>

                        <!-- SEARCH BAR -->
                        <div class="grid grid-cols-1 md:grid-cols-12 gap-3">
                            <div class="md:col-span-3">
                                <select id="catalog-search-field" class="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-sm text-slate-300 focus:border-indigo-500 outline-none transition-all">
                                    <option value="name">Substância</option>
                                    <option value="trade_name">Produto (Comercial)</option>
                                    <option value="default_manufacturer">Laboratório</option>
                                </select>
                            </div>
                            <div class="md:col-span-4 relative">
                                <input type="text" id="catalog-search-input" placeholder="Digite para pesquisar..." 
                                    class="w-full bg-slate-950 border border-slate-800 rounded-lg pl-10 pr-3 py-2 text-sm text-white focus:border-indigo-500 outline-none transition-all">
                                <i data-lucide="search" class="w-4 h-4 text-slate-500 absolute left-3 top-2.5"></i>
                            </div>
                            <div class="md:col-span-3">
                                <select id="catalog-filter-class" class="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-sm text-slate-300 focus:border-indigo-500 outline-none transition-all">
                                    <option value="all">Todas as Classes</option>
                                </select>
                            </div>
                            <div class="md:col-span-2 flex items-center gap-2">
                                <label class="flex items-center gap-2 cursor-pointer group">
                                    <input type="checkbox" id="catalog-filter-controlled" class="w-4 h-4 rounded border-slate-800 bg-slate-950 text-indigo-600 focus:ring-offset-slate-900 focus:ring-indigo-500">
                                    <span class="text-xs text-slate-400 group-hover:text-slate-200 transition-colors">Portaria 344</span>
                                </label>
                            </div>
                        </div>
                    </div>

                    <!-- TABLE AREA -->
                    <div class="flex-1 overflow-auto custom-scrollbar bg-slate-950/20">
                        <table class="w-full text-left border-collapse min-w-[1000px]">
                            <thead class="sticky top-0 bg-slate-900 border-b border-slate-800 z-10">
                                <tr>
                                    <th class="py-4 px-6 text-[10px] uppercase tracking-widest font-bold text-slate-500">Substância / Registro</th>
                                    <th class="py-4 px-6 text-[10px] uppercase tracking-widest font-bold text-slate-500">Produto / Laboratório</th>
                                    <th class="py-4 px-6 text-[10px] uppercase tracking-widest font-bold text-slate-500 text-center">IA Extraction</th>
                                    <th class="py-4 px-6 text-[10px] uppercase tracking-widest font-bold text-slate-500">Classe Terapêutica</th>
                                    <th class="py-4 px-6 text-[10px] uppercase tracking-widest font-bold text-slate-500">Status</th>
                                </tr>
                            </thead>
                            <tbody id="catalog-table-body" class="divide-y divide-slate-800/50">
                                <!-- SKELETON LOADERS -->
                                ${this.renderSkeletons()}
                            </tbody>
                        </table>
                    </div>

                    <!-- FOOTER / PAGINATION -->
                    <div class="p-4 border-t border-slate-800 bg-slate-950/30 flex justify-center">
                        <button id="btn-catalog-load-more" class="hidden px-6 py-2 bg-slate-800 hover:bg-slate-700 text-white rounded-lg text-xs font-bold transition-all border border-slate-700 items-center gap-2">
                            <i data-lucide="arrow-down" class="w-4 h-4"></i> Carregar Mais Medicamentos
                        </button>
                    </div>
                </div>
            </div>
        `;
    },

    renderSkeletons() {
        let html = '';
        for (let i = 0; i < 5; i++) {
            html += `
                <tr class="animate-pulse">
                    <td class="py-4 px-6"><div class="h-4 bg-slate-800 rounded w-48 mb-2"></div><div class="h-3 bg-slate-900 rounded w-32"></div></td>
                    <td class="py-4 px-6"><div class="h-4 bg-slate-800 rounded w-40 mb-2"></div><div class="h-3 bg-slate-900 rounded w-24"></div></td>
                    <td class="py-4 px-6"><div class="h-8 bg-slate-800 rounded w-32 mx-auto"></div></td>
                    <td class="py-4 px-6"><div class="h-4 bg-slate-800 rounded w-32"></div></td>
                    <td class="py-4 px-6"><div class="h-4 bg-slate-800 rounded w-20"></div></td>
                </tr>
            `;
        }
        return html;
    }
};

// Variáveis de estado local do componente
let lastDoc = null;
let currentFilters = {};
let isPageLoading = false;

window.initCatalogExplorer = async function() {
    const tableBody = document.getElementById('catalog-table-body');
    const loadMoreBtn = document.getElementById('btn-catalog-load-more');
    const searchInput = document.getElementById('catalog-search-input');
    const searchField = document.getElementById('catalog-search-field');
    const filterClass = document.getElementById('catalog-filter-class');
    const filterControlled = document.getElementById('catalog-filter-controlled');
    const countBadge = document.getElementById('catalog-count-badge');

    // Carrega filtros e total em paralelo
    const [total, classes] = await Promise.all([
        getCatalogCount(),
        getTherapeuticClasses()
    ]);

    if(total) countBadge.innerText = `TOTAL: ${total.toLocaleString()} MEDICAMENTOS`;
    
    // Popula select de classes
    filterClass.innerHTML = '<option value="all">Todas as Classes</option>' + 
        classes.map(c => `<option value="${c}">${c}</option>`).join('');

    // Eventos de busca
    let searchTimeout;
    const triggerSearch = () => {
        if (searchTimeout) clearTimeout(searchTimeout);
        searchTimeout = setTimeout(() => {
            currentFilters = {
                searchTerm: searchInput.value,
                searchField: searchField.value,
                therapeuticClass: filterClass.value,
                controlledOnly: filterControlled.checked
            };
            lastDoc = null;
            renderCatalogPage(true);
        }, 500);
    };

    searchInput.oninput = triggerSearch;
    searchField.onchange = triggerSearch;
    filterClass.onchange = triggerSearch;
    filterControlled.onchange = triggerSearch;

    loadMoreBtn.onclick = () => renderCatalogPage(false);

    // Carga inicial
    renderCatalogPage(true);
};

async function renderCatalogPage(reset = false) {
    if (isPageLoading) return;
    isPageLoading = true;

    const tableBody = document.getElementById('catalog-table-body');
    const loadMoreBtn = document.getElementById('btn-catalog-load-more');

    if (reset) {
        tableBody.innerHTML = CatalogExplorerView.renderSkeletons();
        loadMoreBtn.classList.add('hidden');
        lastDoc = null;
    }

    try {
        const result = await fetchCatalogPage(currentFilters, lastDoc);
        
        if (reset) tableBody.innerHTML = '';
        
        if (result.docs.length === 0 && reset) {
            tableBody.innerHTML = `<tr><td colspan="5" class="py-20 text-center text-slate-500 italic">Nenhum medicamento encontrado para esta busca.</td></tr>`;
        } else {
            result.docs.forEach(med => {
                const row = document.createElement('tr');
                row.className = "hover:bg-slate-900/50 transition-colors border-b border-slate-800/30 group";
                
                const isControlled = med.control_type && med.control_type !== '';
                const controlledBadge = isControlled ? `<span class="bg-slate-950 text-slate-400 border border-slate-800 text-[9px] font-bold px-1.5 py-0.5 rounded ml-2">P344</span>` : '';
                
                row.innerHTML = `
                    <td class="py-4 px-6">
                        <div class="font-bold text-white text-sm group-hover:text-indigo-400 transition-colors">${med.name}</div>
                        <div class="text-[10px] text-slate-500 font-mono mt-0.5">${med.id} (Registro MS)</div>
                    </td>
                    <td class="py-4 px-6 text-sm">
                        <div class="text-slate-300 font-medium">${med.trade_name || '---'}</div>
                        <div class="text-xs text-slate-500 italic">${med.default_manufacturer || '---'}</div>
                    </td>
                    <td class="py-4 px-6">
                        <div class="flex flex-col items-center gap-1">
                            <div class="bg-indigo-500/5 border border-indigo-500/10 rounded px-3 py-1.5 text-center min-w-[120px]">
                                <span class="block text-[10px] font-bold text-indigo-400 uppercase tracking-tighter">${med.form || '---'}</span>
                                <span class="block text-xs font-bold text-white">${med.concentration || '---'}</span>
                            </div>
                            ${med.package_factor > 1 ? `<span class="text-[9px] text-slate-500">Emb. c/ ${med.package_factor} unid.</span>` : ''}
                        </div>
                    </td>
                    <td class="py-4 px-6 text-xs text-slate-400">
                        ${med.therapeutic_class || '---'}
                    </td>
                    <td class="py-4 px-6">
                        <div class="flex items-center gap-2">
                             <div class="w-2 h-2 rounded-full ${med.is_standardized ? 'bg-green-500 shadow-[0_0_8px_rgba(34,197,94,0.5)]' : 'bg-slate-700'}"></div>
                             <span class="text-[10px] font-bold uppercase ${med.is_standardized ? 'text-green-500' : 'text-slate-500'}">
                                ${med.is_standardized ? 'Padronizado' : 'Global'}
                             </span>
                             ${controlledBadge}
                        </div>
                    </td>
                `;
                tableBody.appendChild(row);
            });
            
            lastDoc = result.lastDoc;
            if (result.hasMore) {
                loadMoreBtn.classList.remove('hidden');
                loadMoreBtn.classList.add('flex');
            } else {
                loadMoreBtn.classList.add('hidden');
            }
        }
    } catch (e) {
        console.error('Erro Catalog Explorer:', e);
        if (reset) tableBody.innerHTML = `<tr><td colspan="5" class="py-20 text-center text-red-400 italic">Erro ao carregar dados. Verifique a conexão.</td></tr>`;
    } finally {
        isPageLoading = false;
        if (window.lucide) window.lucide.createIcons();
    }
}
