// public/uiadmin/templates/catalogCid10.js
import { fetchCid10Page, getCid10Count, PAGE_SIZE } from '../../src/modules/catalogCid10Module.js';

export const CatalogCid10View = {
    render() {
        return `
            <!-- VIEW: CID-10 EXPLORER -->
            <div id="view-catalog-cid10" class="hidden">
                <div class="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden shadow-xl min-h-[600px] flex flex-col">

                    <!-- HEADER & FILTERS -->
                    <div class="p-6 border-b border-slate-800 bg-slate-950/30">
                        <div class="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 mb-6">
                            <div>
                                <h3 class="text-lg font-bold text-white flex items-center gap-2">
                                    <i data-lucide="file-heart" class="w-5 h-5 text-emerald-400"></i>
                                    Explorador CID-10
                                </h3>
                                <p class="text-xs text-slate-400 mt-1">Consulte a base completa da Classificação Internacional de Doenças (10ª revisão).</p>
                            </div>
                            <span id="cid10-count-badge" class="bg-emerald-500/10 text-emerald-400 text-[10px] font-bold px-2 py-1 rounded border border-emerald-500/20">
                                CARREGANDO TOTAL...
                            </span>
                        </div>

                        <!-- SEARCH BAR -->
                        <div class="grid grid-cols-1 md:grid-cols-12 gap-3">
                            <div class="md:col-span-3">
                                <select id="cid10-search-field" class="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-sm text-slate-300 focus:border-emerald-500 outline-none transition-all">
                                    <option value="name">Diagnóstico</option>
                                    <option value="code">Código CID</option>
                                </select>
                            </div>
                            <div class="md:col-span-4 relative">
                                <input type="text" id="cid10-search-input" placeholder="Digite para pesquisar..."
                                    class="w-full bg-slate-950 border border-slate-800 rounded-lg pl-10 pr-3 py-2 text-sm text-white focus:border-emerald-500 outline-none transition-all">
                                <i data-lucide="search" class="w-4 h-4 text-slate-500 absolute left-3 top-2.5"></i>
                            </div>
                            <div class="md:col-span-3">
                                <select id="cid10-filter-gender" class="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-sm text-slate-300 focus:border-emerald-500 outline-none transition-all">
                                    <option value="all">Ambos os Sexos</option>
                                    <option value="M">Masculino (M)</option>
                                    <option value="F">Feminino (F)</option>
                                </select>
                            </div>
                            <div class="md:col-span-2 flex items-center gap-2">
                                <label class="flex items-center gap-2 cursor-pointer group">
                                    <input type="checkbox" id="cid10-filter-death" class="w-4 h-4 rounded border-slate-800 bg-slate-950 text-emerald-600 focus:ring-offset-slate-900 focus:ring-emerald-500">
                                    <span class="text-xs text-slate-400 group-hover:text-slate-200 transition-colors">Causa Óbito</span>
                                </label>
                            </div>
                        </div>
                    </div>

                    <!-- TABLE AREA -->
                    <div class="flex-1 overflow-auto custom-scrollbar bg-slate-950/20">
                        <table class="w-full text-left border-collapse">
                            <thead class="sticky top-0 bg-slate-900 border-b border-slate-800 z-10">
                                <tr>
                                    <th class="py-3 px-4 text-[10px] uppercase tracking-widest font-bold text-slate-500 w-16">#</th>
                                    <th class="py-3 px-4 text-[10px] uppercase tracking-widest font-bold text-slate-500 w-28">Código</th>
                                    <th class="py-3 px-4 text-[10px] uppercase tracking-widest font-bold text-slate-500">Diagnóstico</th>
                                    <th class="py-3 px-4 text-[10px] uppercase tracking-widest font-bold text-slate-500 w-28">Sexo</th>
                                    <th class="py-3 px-4 text-[10px] uppercase tracking-widest font-bold text-slate-500 w-28">Causa Óbito</th>
                                    <th class="py-3 px-4 text-[10px] uppercase tracking-widest font-bold text-slate-500 w-24">Classif.</th>
                                </tr>
                            </thead>
                            <tbody id="cid10-table-body" class="divide-y divide-slate-800/50">
                                ${this.renderSkeletons()}
                            </tbody>
                        </table>
                    </div>

                    <!-- FOOTER / PAGINATION -->
                    <div class="p-4 border-t border-slate-800 bg-slate-950/30 flex justify-between items-center">
                        <button id="btn-cid10-prev" class="hidden px-4 py-2 bg-slate-800 hover:bg-slate-700 text-white rounded-lg text-xs font-bold transition-all border border-slate-700 items-center gap-2">
                            <i data-lucide="chevron-left" class="w-4 h-4"></i> Anterior
                        </button>
                        <span id="cid10-page-info" class="text-xs text-slate-500 font-mono"></span>
                        <button id="btn-cid10-next" class="hidden px-4 py-2 bg-slate-800 hover:bg-slate-700 text-white rounded-lg text-xs font-bold transition-all border border-slate-700 items-center gap-2">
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
                    <td class="py-3 px-4"><div class="h-4 bg-slate-800 rounded w-16"></div></td>
                    <td class="py-3 px-4"><div class="h-4 bg-slate-800 rounded w-64 mb-1"></div></td>
                    <td class="py-3 px-4"><div class="h-4 bg-slate-800 rounded w-10"></div></td>
                    <td class="py-3 px-4"><div class="h-4 bg-slate-800 rounded w-12"></div></td>
                    <td class="py-3 px-4"><div class="h-4 bg-slate-800 rounded w-8"></div></td>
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

window.initCatalogCid10 = async function () {
    const tableBody = document.getElementById('cid10-table-body');
    const prevBtn = document.getElementById('btn-cid10-prev');
    const nextBtn = document.getElementById('btn-cid10-next');
    const searchInput = document.getElementById('cid10-search-input');
    const searchField = document.getElementById('cid10-search-field');
    const filterGender = document.getElementById('cid10-filter-gender');
    const filterDeath = document.getElementById('cid10-filter-death');
    const countBadge = document.getElementById('cid10-count-badge');

    if (!_state.initialized) {
        // Carrega total
        const total = await getCid10Count();
        if (total) countBadge.innerText = `TOTAL: ${total.toLocaleString()} DIAGNÓSTICOS`;

        // Eventos de busca
        let searchTimeout;
        const triggerSearch = () => {
            if (searchTimeout) clearTimeout(searchTimeout);
            searchTimeout = setTimeout(() => {
                _state.filters = {
                    searchTerm: searchInput.value,
                    searchField: searchField.value,
                    genderRestriction: filterGender.value,
                    deathCauseOnly: filterDeath.checked
                };
                _state.currentPage = 0;
                _loadCid10Page(null, null);
            }, 500);
        };

        searchInput.oninput = triggerSearch;
        searchField.onchange = triggerSearch;
        filterGender.onchange = triggerSearch;
        filterDeath.onchange = triggerSearch;

        prevBtn.onclick = () => {
            if (_state.firstDoc) {
                _state.currentPage = Math.max(0, _state.currentPage - 1);
                _loadCid10Page(_state.firstDoc, 'prev');
            }
        };

        nextBtn.onclick = () => {
            if (_state.lastDoc) {
                _state.currentPage++;
                _loadCid10Page(_state.lastDoc, 'next');
            }
        };

        _state.initialized = true;
    }

    // Carga inicial
    _loadCid10Page(null, null);
};

async function _loadCid10Page(cursor, direction) {
    if (_state.isLoading) return;
    _state.isLoading = true;

    const tableBody = document.getElementById('cid10-table-body');
    const prevBtn = document.getElementById('btn-cid10-prev');
    const nextBtn = document.getElementById('btn-cid10-next');
    const pageInfo = document.getElementById('cid10-page-info');

    tableBody.innerHTML = CatalogCid10View.renderSkeletons();
    prevBtn.classList.add('hidden');
    nextBtn.classList.add('hidden');

    try {
        const result = await fetchCid10Page(_state.filters, cursor, direction);
        _state.currentDocs = result.docs;
        _state.firstDoc = result.firstDoc;
        _state.lastDoc = result.lastDoc;

        if (!cursor && !direction) _state.currentPage = 0;

        if (result.docs.length === 0) {
            tableBody.innerHTML = `<tr><td colspan="6" class="py-20 text-center text-slate-500 italic">Nenhum diagnóstico encontrado para esta busca.</td></tr>`;
            pageInfo.textContent = '';
        } else {
            _renderCid10Rows(result.docs);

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
        console.error('Erro CID-10 Explorer:', e);
        tableBody.innerHTML = `<tr><td colspan="6" class="py-20 text-center text-red-400 italic">Erro ao carregar dados. Verifique a conexão.</td></tr>`;
    } finally {
        _state.isLoading = false;
        if (window.lucide) window.lucide.createIcons();
    }
}

function _renderCid10Rows(docs) {
    const tableBody = document.getElementById('cid10-table-body');
    tableBody.innerHTML = '';

    docs.forEach((cid, idx) => {
        const row = document.createElement('tr');
        row.className = "hover:bg-slate-900/50 transition-colors border-b border-slate-800/30 group";

        const globalIdx = _state.currentPage * PAGE_SIZE + idx + 1;

        const genderBadge = cid.gender_restriction
            ? `<span class="text-[10px] font-bold px-1.5 py-0.5 rounded ${cid.gender_restriction === 'M' ? 'bg-blue-500/10 text-blue-400 border border-blue-500/20' : 'bg-pink-500/10 text-pink-400 border border-pink-500/20'}">${cid.gender_restriction}</span>`
            : `<span class="text-slate-600 text-[10px]">—</span>`;

        const deathBadge = cid.is_death_cause
            ? `<span class="bg-red-500/10 text-red-400 border border-red-500/20 text-[9px] font-bold px-1.5 py-0.5 rounded">SIM</span>`
            : `<span class="text-slate-600 text-[10px]">—</span>`;

        const classifBadge = cid.classification_type
            ? `<span class="bg-violet-500/10 text-violet-400 border border-violet-500/20 text-[10px] font-bold px-1.5 py-0.5 rounded">${cid.classification_type}</span>`
            : `<span class="text-slate-600 text-[10px]">—</span>`;

        row.innerHTML = `
            <td class="py-3 px-4 text-[10px] text-slate-600 font-mono">${globalIdx}</td>
            <td class="py-3 px-4">
                <span class="font-mono font-bold text-emerald-400 text-sm">${cid.code || cid.id}</span>
            </td>
            <td class="py-3 px-4">
                <div class="font-medium text-white text-sm group-hover:text-emerald-400 transition-colors leading-tight">${cid.name || '—'}</div>
            </td>
            <td class="py-3 px-4">${genderBadge}</td>
            <td class="py-3 px-4">${deathBadge}</td>
            <td class="py-3 px-4">${classifBadge}</td>
        `;
        tableBody.appendChild(row);
    });
}
