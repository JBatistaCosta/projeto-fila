// public/uiadmin/templates/catalogExplorer.js
import { fetchCatalogPage, getCatalogCount, getTherapeuticClasses, findAndReplace, PAGE_SIZE } from '../../src/modules/catalogExplorerModule.js';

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
                                    <i data-lucide="search" class="w-5 h-5 text-blue-400"></i>
                                    Explorador de Catálogo Global
                                </h3>
                                <p class="text-xs text-slate-400 mt-1">Consulte a base CMED/Anvisa completa e os insumos extraídos por IA.</p>
                            </div>
                            <div class="flex items-center gap-3">
                                <button id="btn-catalog-find-replace" class="px-3 py-1.5 bg-amber-500/10 text-amber-400 border border-amber-500/20 rounded-lg text-xs font-bold hover:bg-amber-500/20 transition-all flex items-center gap-1.5">
                                    <i data-lucide="replace" class="w-3.5 h-3.5"></i> Localizar e Substituir
                                </button>
                                <span id="catalog-count-badge" class="bg-blue-500/10 text-blue-400 text-[10px] font-bold px-2 py-1 rounded border border-blue-500/20">
                                    CARREGANDO TOTAL...
                                </span>
                            </div>
                        </div>

                        <!-- SEARCH BAR -->
                        <div class="grid grid-cols-1 md:grid-cols-12 gap-3">
                            <div class="md:col-span-3">
                                <select id="catalog-search-field" class="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-sm text-slate-300 focus:border-blue-500 outline-none transition-all">
                                    <option value="name">Substância</option>
                                    <option value="trade_name">Produto (Comercial)</option>
                                    <option value="default_manufacturer">Laboratório</option>
                                </select>
                            </div>
                            <div class="md:col-span-4 relative">
                                <input type="text" id="catalog-search-input" placeholder="Digite para pesquisar..."
                                    class="w-full bg-slate-950 border border-slate-800 rounded-lg pl-10 pr-3 py-2 text-sm text-white focus:border-blue-500 outline-none transition-all">
                                <i data-lucide="search" class="w-4 h-4 text-slate-500 absolute left-3 top-2.5"></i>
                            </div>
                            <div class="md:col-span-3">
                                <select id="catalog-filter-class" class="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-sm text-slate-300 focus:border-blue-500 outline-none transition-all">
                                    <option value="all">Todas as Classes</option>
                                </select>
                            </div>
                            <div class="md:col-span-2 flex items-center gap-2">
                                <label class="flex items-center gap-2 cursor-pointer group">
                                    <input type="checkbox" id="catalog-filter-controlled" class="w-4 h-4 rounded border-slate-800 bg-slate-950 text-blue-600 focus:ring-offset-slate-900 focus:ring-blue-500">
                                    <span class="text-xs text-slate-400 group-hover:text-slate-200 transition-colors">Portaria 344</span>
                                </label>
                            </div>
                        </div>

                        <!-- FILTROS ADICIONAIS -->
                        <div class="grid grid-cols-2 md:grid-cols-4 gap-3 mt-3">
                            <label class="flex items-center gap-2 cursor-pointer group bg-slate-950/40 border border-slate-800 rounded-lg px-3 py-2">
                                <input type="checkbox" id="catalog-filter-high-alert" class="w-4 h-4 rounded border-slate-800 bg-slate-950 text-rose-600 focus:ring-offset-slate-900 focus:ring-rose-500">
                                <span class="text-xs text-slate-400 group-hover:text-slate-200 transition-colors">Alto Risco</span>
                            </label>
                            <label class="flex items-center gap-2 cursor-pointer group bg-slate-950/40 border border-slate-800 rounded-lg px-3 py-2">
                                <input type="checkbox" id="catalog-filter-hospital" class="w-4 h-4 rounded border-slate-800 bg-slate-950 text-blue-600 focus:ring-offset-slate-900 focus:ring-blue-500">
                                <span class="text-xs text-slate-400 group-hover:text-slate-200 transition-colors">Hospitalar</span>
                            </label>
                            <label class="flex items-center gap-2 cursor-pointer group bg-slate-950/40 border border-slate-800 rounded-lg px-3 py-2">
                                <input type="checkbox" id="catalog-filter-ai-required" class="w-4 h-4 rounded border-slate-800 bg-slate-950 text-violet-600 focus:ring-offset-slate-900 focus:ring-violet-500">
                                <span class="text-xs text-slate-400 group-hover:text-slate-200 transition-colors">Requer IA</span>
                            </label>
                            <label class="flex items-center gap-2 cursor-pointer group bg-slate-950/40 border border-slate-800 rounded-lg px-3 py-2">
                                <input type="checkbox" id="catalog-filter-no-price" class="w-4 h-4 rounded border-slate-800 bg-slate-950 text-amber-600 focus:ring-offset-slate-900 focus:ring-amber-500">
                                <span class="text-xs text-slate-400 group-hover:text-slate-200 transition-colors">Sem Preço</span>
                            </label>
                        </div>

                        <!-- FIND & REPLACE BAR (hidden by default) -->
                        <div id="catalog-find-replace-bar" class="hidden mt-4 p-4 bg-amber-500/5 border border-amber-500/20 rounded-lg">
                            <div class="flex flex-col md:flex-row gap-3 items-end">
                                <div class="flex-1">
                                    <label class="block text-[10px] text-amber-400 font-bold uppercase mb-1">Campo</label>
                                    <select id="fr-field" class="w-full bg-slate-950 border border-slate-800 rounded px-3 py-2 text-sm text-slate-300">
                                        <option value="name">Substância (name)</option>
                                        <option value="trade_name">Produto (trade_name)</option>
                                        <option value="default_manufacturer">Laboratório (default_manufacturer)</option>
                                        <option value="form">Forma Farmacêutica (form)</option>
                                        <option value="concentration">Concentração (concentration)</option>
                                        <option value="therapeutic_class">Classe Terapêutica (therapeutic_class)</option>
                                    </select>
                                </div>
                                <div class="flex-1">
                                    <label class="block text-[10px] text-amber-400 font-bold uppercase mb-1">Localizar</label>
                                    <input type="text" id="fr-find" placeholder="Texto a localizar..." class="w-full bg-slate-950 border border-slate-800 rounded px-3 py-2 text-sm text-white">
                                </div>
                                <div class="flex-1">
                                    <label class="block text-[10px] text-amber-400 font-bold uppercase mb-1">Substituir por</label>
                                    <input type="text" id="fr-replace" placeholder="Texto substituto..." class="w-full bg-slate-950 border border-slate-800 rounded px-3 py-2 text-sm text-white">
                                </div>
                                <button id="btn-fr-execute" class="px-4 py-2 bg-amber-600 hover:bg-amber-500 text-white rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 whitespace-nowrap">
                                    <i data-lucide="check" class="w-3.5 h-3.5"></i> Aplicar nos Visíveis
                                </button>
                            </div>
                            <p class="text-[10px] text-amber-400/60 mt-2">A substituição será aplicada apenas nos documentos carregados na página actual.</p>
                        </div>
                    </div>

                    <!-- TABLE AREA -->
                    <div class="flex-1 overflow-auto custom-scrollbar bg-slate-950/20">
                        <table class="w-full text-left border-collapse min-w-[1200px]">
                            <thead class="sticky top-0 bg-slate-900 border-b border-slate-800 z-10">
                                <tr>
                                    <th class="py-3 px-4 text-[10px] uppercase tracking-widest font-bold text-slate-500">#</th>
                                    <th class="py-3 px-4 text-[10px] uppercase tracking-widest font-bold text-slate-500">Substância</th>
                                    <th class="py-3 px-4 text-[10px] uppercase tracking-widest font-bold text-slate-500">Produto / Lab</th>
                                    <th class="py-3 px-4 text-[10px] uppercase tracking-widest font-bold text-slate-500">Forma Farm.</th>
                                    <th class="py-3 px-4 text-[10px] uppercase tracking-widest font-bold text-slate-500">Concentração</th>
                                    <th class="py-3 px-4 text-[10px] uppercase tracking-widest font-bold text-slate-500">Embalagem</th>
                                    <th class="py-3 px-4 text-[10px] uppercase tracking-widest font-bold text-slate-500">Classe Terap.</th>
                                    <th class="py-3 px-4 text-[10px] uppercase tracking-widest font-bold text-slate-500">Controle</th>
                                    <th class="py-3 px-4 text-[10px] uppercase tracking-widest font-bold text-slate-500">Status</th>
                                </tr>
                            </thead>
                            <tbody id="catalog-table-body" class="divide-y divide-slate-800/50">
                                ${this.renderSkeletons()}
                            </tbody>
                        </table>
                    </div>

                    <!-- FOOTER / PAGINATION -->
                    <div class="p-4 border-t border-slate-800 bg-slate-950/30 flex justify-between items-center">
                        <button id="btn-catalog-prev" class="hidden px-4 py-2 bg-slate-800 hover:bg-slate-700 text-white rounded-lg text-xs font-bold transition-all border border-slate-700 items-center gap-2">
                            <i data-lucide="chevron-left" class="w-4 h-4"></i> Anterior
                        </button>
                        <span id="catalog-page-info" class="text-xs text-slate-500 font-mono"></span>
                        <button id="btn-catalog-next" class="hidden px-4 py-2 bg-slate-800 hover:bg-slate-700 text-white rounded-lg text-xs font-bold transition-all border border-slate-700 items-center gap-2">
                            Próximo <i data-lucide="chevron-right" class="w-4 h-4"></i>
                        </button>
                    </div>
                </div>
            </div>
        `;
    },

    renderSkeletons() {
        let html = '';
        for (let i = 0; i < 6; i++) {
            html += `
                <tr class="animate-pulse">
                    <td class="py-3 px-4"><div class="h-3 bg-slate-800 rounded w-6"></div></td>
                    <td class="py-3 px-4"><div class="h-4 bg-slate-800 rounded w-40 mb-1"></div><div class="h-3 bg-slate-900 rounded w-28"></div></td>
                    <td class="py-3 px-4"><div class="h-4 bg-slate-800 rounded w-36 mb-1"></div><div class="h-3 bg-slate-900 rounded w-24"></div></td>
                    <td class="py-3 px-4"><div class="h-4 bg-slate-800 rounded w-24"></div></td>
                    <td class="py-3 px-4"><div class="h-4 bg-slate-800 rounded w-20"></div></td>
                    <td class="py-3 px-4"><div class="h-4 bg-slate-800 rounded w-16"></div></td>
                    <td class="py-3 px-4"><div class="h-4 bg-slate-800 rounded w-28"></div></td>
                    <td class="py-3 px-4"><div class="h-4 bg-slate-800 rounded w-12"></div></td>
                    <td class="py-3 px-4"><div class="h-4 bg-slate-800 rounded w-16"></div></td>
                </tr>
            `;
        }
        return html;
    }
};

// ── Estado local do componente ───────────────────────────────────────
let _state = {
    firstDoc: null,
    lastDoc: null,
    currentPage: 0,
    currentDocs: [],
    filters: {},
    isLoading: false,
    initialized: false
};

window.initCatalogExplorer = async function () {
    // Evita re-inicializar listeners se já foi chamado
    const tableBody = document.getElementById('catalog-table-body');
    const prevBtn = document.getElementById('btn-catalog-prev');
    const nextBtn = document.getElementById('btn-catalog-next');
    const searchInput = document.getElementById('catalog-search-input');
    const searchField = document.getElementById('catalog-search-field');
    const filterClass = document.getElementById('catalog-filter-class');
    const filterControlled = document.getElementById('catalog-filter-controlled');
    const filterHighAlert = document.getElementById('catalog-filter-high-alert');
    const filterHospital = document.getElementById('catalog-filter-hospital');
    const filterAiRequired = document.getElementById('catalog-filter-ai-required');
    const filterNoPrice = document.getElementById('catalog-filter-no-price');
    const countBadge = document.getElementById('catalog-count-badge');
    const frToggle = document.getElementById('btn-catalog-find-replace');
    const frBar = document.getElementById('catalog-find-replace-bar');
    const frExecute = document.getElementById('btn-fr-execute');

    if (!_state.initialized) {
        // Carrega filtros e total em paralelo
        const [total, classes] = await Promise.all([
            getCatalogCount(),
            getTherapeuticClasses()
        ]);

        if (total) countBadge.innerText = `TOTAL: ${total.toLocaleString()} MEDICAMENTOS`;

        // Popula select de classes
        filterClass.innerHTML = '<option value="all">Todas as Classes</option>' +
            classes.map(c => `<option value="${c}">${c}</option>`).join('');

        // Eventos de busca
        let searchTimeout;
        const triggerSearch = () => {
            if (searchTimeout) clearTimeout(searchTimeout);
            searchTimeout = setTimeout(() => {
                _state.filters = {
                    searchTerm: searchInput.value,
                    searchField: searchField.value,
                    therapeuticClass: filterClass.value,
                    controlledOnly: filterControlled.checked,
                    highAlertOnly: filterHighAlert.checked,
                    hospitalOnly: filterHospital.checked,
                    aiRequiredOnly: filterAiRequired.checked,
                    noPriceOnly: filterNoPrice.checked,
                };
                _state.currentPage = 0;
                _loadPage(null, null);
            }, 500);
        };

        searchInput.oninput = triggerSearch;
        searchField.onchange = triggerSearch;
        filterClass.onchange = triggerSearch;
        filterControlled.onchange = triggerSearch;
        filterHighAlert.onchange = triggerSearch;
        filterHospital.onchange = triggerSearch;
        filterAiRequired.onchange = triggerSearch;
        filterNoPrice.onchange = triggerSearch;

        prevBtn.onclick = () => {
            if (_state.firstDoc) {
                _state.currentPage = Math.max(0, _state.currentPage - 1);
                _loadPage(_state.firstDoc, 'prev');
            }
        };

        nextBtn.onclick = () => {
            if (_state.lastDoc) {
                _state.currentPage++;
                _loadPage(_state.lastDoc, 'next');
            }
        };

        // Toggle find-replace bar
        frToggle.onclick = () => frBar.classList.toggle('hidden');

        // Execute find-replace
        frExecute.onclick = async () => {
            const field = document.getElementById('fr-field').value;
            const findStr = document.getElementById('fr-find').value;
            const replaceStr = document.getElementById('fr-replace').value;
            if (!findStr) return;
            if (!_state.currentDocs.length) return;

            frExecute.disabled = true;
            frExecute.innerHTML = '<i data-lucide="loader-2" class="w-3.5 h-3.5 animate-spin"></i> Aplicando…';
            if (window.lucide) window.lucide.createIcons();

            try {
                const changed = await findAndReplace(field, findStr, replaceStr, _state.currentDocs);
                // Actualiza docs locais em memória
                _state.currentDocs.forEach(d => {
                    if (typeof d[field] === 'string' && d[field].includes(findStr)) {
                        d[field] = d[field].replaceAll(findStr, replaceStr);
                    }
                });
                _renderRows(_state.currentDocs);
                if (window.showToast) window.showToast(`${changed} documento(s) alterado(s).`, 'success');
                else alert(`${changed} documento(s) alterado(s).`);
            } catch (err) {
                console.error('[Find-Replace]', err);
                if (window.showToast) window.showToast('Erro: ' + err.message, 'error');
            } finally {
                frExecute.disabled = false;
                frExecute.innerHTML = '<i data-lucide="check" class="w-3.5 h-3.5"></i> Aplicar nos Visíveis';
                if (window.lucide) window.lucide.createIcons();
            }
        };

        _state.initialized = true;
    }

    // Carga inicial
    _loadPage(null, null);
};

async function _loadPage(cursor, direction) {
    if (_state.isLoading) return;
    _state.isLoading = true;

    const tableBody = document.getElementById('catalog-table-body');
    const prevBtn = document.getElementById('btn-catalog-prev');
    const nextBtn = document.getElementById('btn-catalog-next');
    const pageInfo = document.getElementById('catalog-page-info');

    tableBody.innerHTML = CatalogExplorerView.renderSkeletons();
    prevBtn.classList.add('hidden');
    nextBtn.classList.add('hidden');

    try {
        const result = await fetchCatalogPage(_state.filters, cursor, direction);
        _state.currentDocs = result.docs;
        _state.firstDoc = result.firstDoc;
        _state.lastDoc = result.lastDoc;

        if (!cursor && !direction) _state.currentPage = 0;

        if (result.docs.length === 0) {
            tableBody.innerHTML = `<tr><td colspan="9" class="py-20 text-center text-slate-500 italic">Nenhum medicamento encontrado para esta busca.</td></tr>`;
            pageInfo.textContent = '';
        } else {
            _renderRows(result.docs);

            const from = _state.currentPage * PAGE_SIZE + 1;
            const to = from + result.docs.length - 1;
            pageInfo.textContent = `${from}–${to} (página ${_state.currentPage + 1})`;

            if (_state.currentPage > 0) {
                prevBtn.classList.remove('hidden');
                prevBtn.classList.add('flex');
            }
            if (result.hasMore) {
                nextBtn.classList.remove('hidden');
                nextBtn.classList.add('flex');
            }
        }
    } catch (e) {
        console.error('Erro Catalog Explorer:', e);
        tableBody.innerHTML = `<tr><td colspan="9" class="py-20 text-center text-red-400 italic">Erro ao carregar dados. Verifique a conexão.</td></tr>`;
    } finally {
        _state.isLoading = false;
        if (window.lucide) window.lucide.createIcons();
    }
}

function _renderRows(docs) {
    const tableBody = document.getElementById('catalog-table-body');
    tableBody.innerHTML = '';

    docs.forEach((med, idx) => {
        const row = document.createElement('tr');
        row.className = "hover:bg-slate-900/50 transition-colors border-b border-slate-800/30 group";

        const isControlled = med.control_type && med.control_type !== '';
        const controlBadge = isControlled
            ? `<span class="bg-red-500/10 text-red-400 border border-red-500/20 text-[9px] font-bold px-1.5 py-0.5 rounded">${med.control_type}</span>`
            : `<span class="text-slate-600 text-[10px]">—</span>`;

        const pkgInfo = [];
        if (med.package_factor > 1) pkgInfo.push(`${med.package_factor} unid.`);
        if (med.unit_volume) pkgInfo.push(med.unit_volume);

        const globalIdx = _state.currentPage * PAGE_SIZE + idx + 1;

        row.innerHTML = `
            <td class="py-3 px-4 text-[10px] text-slate-600 font-mono">${globalIdx}</td>
            <td class="py-3 px-4">
                <div class="font-bold text-white text-sm group-hover:text-blue-400 transition-colors leading-tight">${med.name || '—'}</div>
                <div class="text-[10px] text-slate-500 font-mono mt-0.5">${med.id}</div>
            </td>
            <td class="py-3 px-4">
                <div class="text-slate-300 text-sm font-medium leading-tight">${med.trade_name || '—'}</div>
                <div class="text-[10px] text-slate-500 italic">${med.default_manufacturer || '—'}</div>
            </td>
            <td class="py-3 px-4">
                <span class="text-xs text-blue-400 font-bold">${med.form || '—'}</span>
            </td>
            <td class="py-3 px-4">
                <span class="text-xs text-white font-bold">${med.concentration || '—'}</span>
            </td>
            <td class="py-3 px-4 text-xs text-slate-400">
                ${pkgInfo.length ? pkgInfo.join(' / ') : '—'}
            </td>
            <td class="py-3 px-4 text-[11px] text-slate-400 max-w-[180px] truncate" title="${med.therapeutic_class || ''}">
                ${med.therapeutic_class || '—'}
            </td>
            <td class="py-3 px-4">${controlBadge}</td>
            <td class="py-3 px-4">
                <div class="flex items-center gap-1.5">
                    <div class="w-2 h-2 rounded-full ${med.is_standardized ? 'bg-green-500 shadow-[0_0_6px_rgba(34,197,94,0.4)]' : 'bg-slate-700'}"></div>
                    <span class="text-[10px] font-bold uppercase ${med.is_standardized ? 'text-green-500' : 'text-slate-600'}">
                        ${med.is_standardized ? 'Padr.' : 'Global'}
                    </span>
                </div>
            </td>
        `;
        tableBody.appendChild(row);
    });
}
