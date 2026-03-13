// uiadmin/templates/catalogExplorer.js
import { fetchCatalogPage, getCatalogCount, getTherapeuticClasses } from '../../src/modules/catalogExplorerModule.js';

export const CatalogExplorerView = {
    lastDoc: null,
    hasMore: false,
    filters: {
        searchTerm: '',
        searchField: 'name',
        therapeuticClass: 'all',
        controlledOnly: false
    },
    isLoading: false,

    render() {
        return `
        <div id="view-catalog-explorer" class="hidden animate-fade-in pb-20">
            <!-- HEADER COM FILTROS FIXO -->
            <div class="sticky top-0 z-20 bg-slate-900/95 backdrop-blur-sm border-b border-slate-800 p-6 -mx-8 -mt-8 mb-8">
                <div class="max-w-7xl mx-auto">
                    <div class="grid grid-cols-1 md:grid-cols-12 gap-4 items-end">
                        
                        <!-- BUSCA -->
                        <div class="md:col-span-5">
                            <label class="block text-[10px] font-bold text-slate-500 uppercase tracking-widest mb-2">Busca no Catálogo</label>
                            <div class="flex gap-2">
                                <select id="catalog-search-field" class="bg-slate-800 border-slate-700 text-slate-300 text-xs rounded-lg px-3 py-2.5 outline-none focus:ring-2 focus:ring-indigo-500 transition-all border">
                                    <option value="name">Substância</option>
                                    <option value="trade_name">Produto (Comercial)</option>
                                    <option value="default_manufacturer">Laboratório</option>
                                </select>
                                <div class="relative flex-1">
                                    <i data-lucide="search" class="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500"></i>
                                    <input type="text" id="catalog-search-input" placeholder="Digite para buscar..." 
                                        class="w-full bg-slate-800 border-slate-700 text-white text-sm rounded-lg pl-10 pr-4 py-2.5 outline-none focus:ring-2 focus:ring-indigo-500 transition-all border">
                                </div>
                            </div>
                        </div>

                        <!-- FILTROS RÁPIDOS -->
                        <div class="md:col-span-4">
                            <label class="block text-[10px] font-bold text-slate-500 uppercase tracking-widest mb-2">Classe Terapêutica</label>
                            <select id="catalog-filter-class" class="w-full bg-slate-800 border-slate-700 text-slate-300 text-sm rounded-lg px-3 py-2.5 outline-none focus:ring-2 focus:ring-indigo-500 transition-all border">
                                <option value="all">Todas as Classes</option>
                                <!-- Populado via JS -->
                            </select>
                        </div>

                        <div class="md:col-span-3 flex items-center gap-4 h-[42px]">
                            <label class="flex items-center gap-2 cursor-pointer group">
                                <div class="relative">
                                    <input type="checkbox" id="catalog-filter-controlled" class="sr-only peer">
                                    <div class="w-10 h-5 bg-slate-700 rounded-full peer peer-checked:bg-indigo-600 transition-colors"></div>
                                    <div class="absolute left-1 top-1 w-3 h-3 bg-white rounded-full transition-transform peer-checked:translate-x-5"></div>
                                </div>
                                <span class="text-xs font-medium text-slate-400 group-hover:text-white transition-colors">Apenas Controlados</span>
                            </label>
                            <button id="btn-refresh-catalog" class="ml-auto bg-indigo-600 hover:bg-indigo-500 text-white p-2.5 rounded-lg transition-all shadow-lg shadow-indigo-900/20">
                                <i data-lucide="refresh-cw" class="w-4 h-4"></i>
                            </button>
                        </div>
                    </div>

                    <div class="mt-4 flex items-center justify-between">
                        <div class="text-[10px] text-slate-500 font-medium">
                            Itens no banco: <span id="catalog-total-count" class="text-indigo-400">Calculando...</span>
                        </div>
                        <div id="catalog-status-msg" class="text-[10px] text-indigo-400 font-bold uppercase tracking-wider animate-pulse hidden">Buscando...</div>
                    </div>
                </div>
            </div>

            <!-- TABELA -->
            <div class="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden shadow-2xl">
                <table class="w-full text-left border-collapse">
                    <thead class="bg-slate-950/50 text-[10px] font-bold text-slate-500 uppercase tracking-widest border-b border-slate-800">
                        <tr>
                            <th class="px-6 py-4">Substância / Registro</th>
                            <th class="px-6 py-4">Produto / Laboratório</th>
                            <th class="px-6 py-4">Apresentação</th>
                            <th class="px-6 py-4">Extração IA</th>
                            <th class="px-6 py-4 text-center">Status</th>
                        </tr>
                    </thead>
                    <tbody id="catalog-table-body" class="divide-y divide-slate-800">
                        <!-- Skeleton Loaders -->
                        ${this.renderSkeletons()}
                    </tbody>
                </table>

                <div id="catalog-empty-state" class="hidden p-20 text-center">
                    <div class="bg-slate-800/50 w-16 h-16 rounded-2xl flex items-center justify-center mx-auto mb-4 border border-slate-700">
                        <i data-lucide="package-search" class="w-8 h-8 text-slate-500"></i>
                    </div>
                    <h3 class="text-white font-bold">Nenhum medicamento encontrado</h3>
                    <p class="text-slate-500 text-sm mt-1">Tente ajustar seus filtros de busca.</p>
                </div>

                <div id="catalog-pagination" class="p-6 border-t border-slate-800 flex justify-center hidden">
                    <button id="btn-load-more-catalog" class="flex items-center gap-2 bg-slate-800 hover:bg-slate-700 text-white px-6 py-2.5 rounded-lg font-bold text-xs border border-slate-700 transition-all">
                        <i data-lucide="plus" class="w-4 h-4"></i> CARREGAR MAIS ITENS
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
                <td class="px-6 py-4"><div class="h-4 bg-slate-800 rounded w-48 mb-2"></div><div class="h-3 bg-slate-800/50 rounded w-24"></div></td>
                <td class="px-6 py-4"><div class="h-4 bg-slate-800 rounded w-32 mb-2"></div><div class="h-3 bg-slate-800/50 rounded w-40"></div></td>
                <td class="px-6 py-4"><div class="h-3 bg-slate-800 rounded w-40"></div></td>
                <td class="px-6 py-4"><div class="flex gap-1"><div class="h-5 bg-slate-800 rounded w-10"></div><div class="h-5 bg-slate-800 rounded w-10"></div></div></td>
                <td class="px-6 py-4"><div class="h-5 bg-slate-800 rounded w-16 mx-auto"></div></td>
            </tr>`;
        }
        return html;
    },

    async init() {
        this.bindEvents();
        await this.refresh(true);
        this.loadInitialData();
    },

    bindEvents() {
        const input = document.getElementById('catalog-search-input');
        const field = document.getElementById('catalog-search-field');
        const tcFilter = document.getElementById('catalog-filter-class');
        const ctrlFilter = document.getElementById('catalog-filter-controlled');
        const btnRefresh = document.getElementById('btn-refresh-catalog');
        const btnLoadMore = document.getElementById('btn-load-more-catalog');

        let timeout = null;
        input.oninput = (e) => {
            clearTimeout(timeout);
            timeout = setTimeout(() => {
                this.filters.searchTerm = e.target.value;
                this.refresh(true);
            }, 600);
        };

        field.onchange = (e) => {
            this.filters.searchField = e.target.value;
            if (this.filters.searchTerm) this.refresh(true);
        };

        tcFilter.onchange = (e) => {
            this.filters.therapeuticClass = e.target.value;
            this.refresh(true);
        };

        ctrlFilter.onchange = (e) => {
            this.filters.controlledOnly = e.target.checked;
            this.refresh(true);
        };

        btnRefresh.onclick = () => this.refresh(true);
        btnLoadMore.onclick = () => this.refresh(false);
    },

    async loadInitialData() {
        const [count, classes] = await Promise.all([
            getCatalogCount(),
            getTherapeuticClasses()
        ]);

        if (count !== null) {
            document.getElementById('catalog-total-count').innerText = count.toLocaleString('pt-BR');
        }

        const tcFilter = document.getElementById('catalog-filter-class');
        classes.forEach(c => {
            const opt = document.createElement('option');
            opt.value = c;
            opt.innerText = c;
            tcFilter.appendChild(opt);
        });
    },

    async refresh(reset = false) {
        if (this.isLoading) return;
        this.isLoading = true;

        const body = document.getElementById('catalog-table-body');
        const status = document.getElementById('catalog-status-msg');
        const pagination = document.getElementById('catalog-pagination');
        const emptyState = document.getElementById('catalog-empty-state');

        if (reset) {
            this.lastDoc = null;
            body.innerHTML = this.renderSkeletons();
            status.classList.remove('hidden');
            emptyState.classList.add('hidden');
            pagination.classList.add('hidden');
        }

        try {
            const { docs, lastDoc, hasMore } = await fetchCatalogPage(this.filters, this.lastDoc);
            
            if (reset) body.innerHTML = '';
            
            if (docs.length === 0 && reset) {
                emptyState.classList.remove('hidden');
            } else {
                docs.forEach(doc => {
                    const row = document.createElement('tr');
                    row.className = "hover:bg-slate-800/30 transition-colors group border-b border-slate-800/50";
                    
                    const isControlled = doc.control_type && doc.control_type.trim();
                    const badgeClass = isControlled ? 'bg-slate-700 text-white' : 'bg-slate-800 text-slate-400';
                    const badgeText = isControlled ? doc.control_type : 'Livre';

                    row.innerHTML = `
                        <td class="px-6 py-4">
                            <div class="text-sm font-bold text-white group-hover:text-indigo-400 transition-colors">${doc.name}</div>
                            <div class="text-[10px] text-slate-500 font-mono mt-0.5">${doc.id}</div>
                        </td>
                        <td class="px-6 py-4">
                            <div class="text-sm text-slate-300 font-medium">${doc.trade_name || '---'}</div>
                            <div class="text-[10px] text-slate-500 uppercase tracking-tighter">${doc.default_manufacturer || '---'}</div>
                        </td>
                        <td class="px-6 py-4">
                            <div class="text-xs text-slate-400 max-w-xs truncate" title="${doc.presentation}">${doc.presentation}</div>
                        </td>
                        <td class="px-6 py-4">
                            <div class="flex flex-wrap gap-1">
                                <span class="px-1.5 py-0.5 rounded bg-indigo-500/10 text-indigo-400 text-[9px] font-bold border border-indigo-500/20">${doc.concentration || '?'}</span>
                                <span class="px-1.5 py-0.5 rounded bg-teal-500/10 text-teal-400 text-[9px] font-bold border border-teal-500/20">${doc.form || '?'}</span>
                                <span class="px-1.5 py-0.5 rounded bg-amber-500/10 text-amber-400 text-[9px] font-bold border border-amber-500/20">x${doc.package_factor || 1}</span>
                            </div>
                        </td>
                        <td class="px-6 py-4 text-center">
                            <span class="px-2 py-1 rounded text-[9px] font-bold uppercase tracking-wider ${badgeClass}">${badgeText}</span>
                        </td>
                    `;
                    body.appendChild(row);
                });

                this.lastDoc = lastDoc;
                this.hasMore = hasMore;

                if (hasMore) pagination.classList.remove('hidden');
                else pagination.classList.add('hidden');
            }
        } catch (e) {
            console.error('Erro ao carregar catálogo:', e);
            if (reset) body.innerHTML = `<tr><td colspan="5" class="p-10 text-center text-red-400 text-sm">Erro ao carregar dados. Verifique o console.</td></tr>`;
        } finally {
            this.isLoading = false;
            status.classList.add('hidden');
            if (window.lucide) window.lucide.createIcons();
        }
    }
};
