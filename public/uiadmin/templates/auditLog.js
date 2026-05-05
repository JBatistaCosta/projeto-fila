// public/uiadmin/templates/auditLog.js
import {
    getDocs, query, where, orderBy, limit, startAfter,
    collection
} from "https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js";
import { db } from '../../src/config/firebase.js';

// ─────────────────────────────────────────────────────────────────────────────
// Helpers
// ─────────────────────────────────────────────────────────────────────────────
function esc(str) {
    if (str == null) return '';
    return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}

function fmtTs(val) {
    if (!val) return '—';
    let date;
    if (val && typeof val.toDate === 'function') date = val.toDate();
    else if (val && val.seconds) date = new Date(val.seconds * 1000);
    else date = new Date(val);
    if (isNaN(date.getTime())) return '—';
    return date.toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

function getTimestamp(doc) {
    // Priority: executed_at, started_at, completed_at
    return doc.executed_at || doc.started_at || doc.completed_at || null;
}

function buildDescription(doc) {
    switch (doc.type) {
        case 'find_replace':
            return `Substituiu "${esc(doc.find)}" → "${esc(doc.replace)}" em ${doc.affected_count ?? 0} docs (campo: ${esc(doc.field)})`;
        case 'regex_reprocess':
            return `Regex reprocess v${esc(doc.versionNumber)}: ${doc.updated ?? 0}/${doc.processed ?? 0} docs atualizados`;
        case 'ai_extraction':
            return `Extração IA: ${doc.updated ?? 0}/${doc.processed ?? 0} docs processados`;
        case 'detect_duplicates':
            return `Detecção de duplicatas: ${doc.total_groups ?? 0} grupos, ${doc.total_affected_meds ?? 0} docs afetados`;
        case 'mark_discontinued':
            return `Comparação de versões: ${doc.discontinued_count ?? 0} descontinuados, ${doc.new_count ?? 0} novos`;
        default:
            return `Operação: ${esc(doc.type)}`;
    }
}

function typeBadge(type) {
    const map = {
        find_replace:       { color: 'amber',  icon: 'replace',  label: 'find_replace' },
        regex_reprocess:    { color: 'blue',   icon: 'cpu',      label: 'regex_reprocess' },
        ai_extraction:      { color: 'violet', icon: 'sparkles', label: 'ai_extraction' },
        detect_duplicates:  { color: 'orange', icon: 'copy',     label: 'detect_duplicates' },
        mark_discontinued:  { color: 'rose',   icon: 'archive',  label: 'mark_discontinued' },
    };
    const m = map[type] || { color: 'slate', icon: 'activity', label: type || '—' };
    const c = m.color;
    return `<span class="inline-flex items-center gap-1 bg-${c}-500/10 text-${c}-400 border border-${c}-500/20 text-[10px] font-bold px-2 py-0.5 rounded whitespace-nowrap">
        <i data-lucide="${m.icon}" class="w-3 h-3"></i>${esc(m.label)}
    </span>`;
}

function statusBadge(status) {
    if (!status) return '<span class="text-slate-600 text-[10px]">—</span>';
    const map = {
        completed:    'bg-green-500/10 text-green-400 border-green-500/20',
        em_andamento: 'bg-blue-500/10 text-blue-400 border-blue-500/20',
        running:      'bg-blue-500/10 text-blue-400 border-blue-500/20',
        erro:         'bg-red-500/10 text-red-400 border-red-500/20',
        error:        'bg-red-500/10 text-red-400 border-red-500/20',
        cancelled:    'bg-slate-500/10 text-slate-400 border-slate-500/20',
    };
    const cls = map[status] || 'bg-slate-500/10 text-slate-400 border-slate-500/20';
    return `<span class="inline-block ${cls} border text-[10px] font-bold px-2 py-0.5 rounded">${esc(status)}</span>`;
}

function affectedCount(doc) {
    if (doc.type === 'find_replace') return doc.affected_count ?? '—';
    if (doc.type === 'regex_reprocess' || doc.type === 'ai_extraction') return doc.updated ?? '—';
    if (doc.type === 'detect_duplicates') return doc.total_affected_meds ?? '—';
    if (doc.type === 'mark_discontinued') return (doc.discontinued_count ?? 0) + (doc.new_count ?? 0);
    return '—';
}

function executedBy(doc) {
    return esc(doc.executed_by_email || doc.executed_by || '—');
}

// ─────────────────────────────────────────────────────────────────────────────
// State
// ─────────────────────────────────────────────────────────────────────────────
const _state = {
    cursors: [],   // stack of startAfter cursors for prev pagination
    lastDoc: null, // last doc of current page (for next)
    page: 0,
    pageSize: 20,
    currentDocs: [],
};

// ─────────────────────────────────────────────────────────────────────────────
// Row builder
// ─────────────────────────────────────────────────────────────────────────────
function buildRow(doc) {
    const ts = getTimestamp(doc);
    return `
        <tr class="border-b border-slate-800/50 hover:bg-slate-900/30 transition-colors group">
            <td class="py-3 px-4 text-xs text-slate-400 font-mono whitespace-nowrap">${fmtTs(ts)}</td>
            <td class="py-3 px-4">${typeBadge(doc.type)}</td>
            <td class="py-3 px-4 text-xs text-slate-300 max-w-xs">${buildDescription(doc)}</td>
            <td class="py-3 px-4">${statusBadge(doc.status)}</td>
            <td class="py-3 px-4 text-xs text-slate-400 font-mono text-center">${affectedCount(doc)}</td>
            <td class="py-3 px-4 text-xs text-slate-500 max-w-[160px] truncate" title="${executedBy(doc)}">${executedBy(doc)}</td>
        </tr>`;
}

// ─────────────────────────────────────────────────────────────────────────────
// Skeleton
// ─────────────────────────────────────────────────────────────────────────────
function skeletonRows(n = 8) {
    return Array.from({ length: n }, () => `
        <tr class="border-b border-slate-800/50">
            ${Array.from({ length: 6 }, () => `
            <td class="py-3 px-4">
                <div class="h-4 bg-slate-800 rounded animate-pulse w-full"></div>
            </td>`).join('')}
        </tr>`).join('');
}

// ─────────────────────────────────────────────────────────────────────────────
// Fetch
// ─────────────────────────────────────────────────────────────────────────────
async function fetchPage(cursor = null) {
    const typeFilter = document.getElementById('audit-filter-type')?.value || '';
    const dateFrom   = document.getElementById('audit-date-from')?.value || '';
    const dateTo     = document.getElementById('audit-date-to')?.value || '';

    const constraints = [];

    if (typeFilter && typeFilter !== 'all') {
        constraints.push(where('type', '==', typeFilter));
    }

    // Use orderBy executed_at desc as primary; fall back to started_at
    // Firestore requires the filter field to match the orderBy field for inequality
    constraints.push(orderBy('started_at', 'desc'));

    if (cursor) {
        constraints.push(startAfter(cursor));
    }
    constraints.push(limit(_state.pageSize));

    const q = query(collection(db, 'etl_runs'), ...constraints);
    const snap = await getDocs(q);
    let docs = snap.docs.map(d => ({ _docRef: d, ...d.data() }));

    // Client-side date filtering
    if (dateFrom) {
        const from = new Date(dateFrom + 'T00:00:00');
        docs = docs.filter(d => {
            const ts = getTimestamp(d);
            if (!ts) return true;
            const date = ts.toDate ? ts.toDate() : new Date(ts.seconds ? ts.seconds * 1000 : ts);
            return date >= from;
        });
    }
    if (dateTo) {
        const to = new Date(dateTo + 'T23:59:59');
        docs = docs.filter(d => {
            const ts = getTimestamp(d);
            if (!ts) return true;
            const date = ts.toDate ? ts.toDate() : new Date(ts.seconds ? ts.seconds * 1000 : ts);
            return date <= to;
        });
    }

    return { docs, lastSnap: snap.docs[snap.docs.length - 1] || null, hasMore: snap.docs.length === _state.pageSize };
}

// ─────────────────────────────────────────────────────────────────────────────
// Render table content
// ─────────────────────────────────────────────────────────────────────────────
function renderTableBody(docs) {
    const tbody = document.getElementById('audit-log-tbody');
    if (!tbody) return;

    if (docs.length === 0) {
        tbody.innerHTML = `
            <tr>
                <td colspan="6" class="py-16 text-center">
                    <div class="flex flex-col items-center gap-3 text-slate-600">
                        <i data-lucide="scroll-text" class="w-10 h-10 text-slate-800"></i>
                        <p class="text-sm font-medium text-slate-500">Nenhuma operação encontrada.</p>
                        <p class="text-xs text-slate-700">Ajuste os filtros ou aguarde a execução de operações no catálogo.</p>
                    </div>
                </td>
            </tr>`;
    } else {
        tbody.innerHTML = docs.map(buildRow).join('');
    }
    if (window.lucide) window.lucide.createIcons();
}

function updatePagination(page, hasMore) {
    const prevBtn = document.getElementById('audit-prev-btn');
    const nextBtn = document.getElementById('audit-next-btn');
    const pageLabel = document.getElementById('audit-page-label');

    if (prevBtn) prevBtn.disabled = page === 0;
    if (nextBtn) nextBtn.disabled = !hasMore;
    if (pageLabel) pageLabel.textContent = `Página ${page + 1}`;
}

// ─────────────────────────────────────────────────────────────────────────────
// initAuditLog
// ─────────────────────────────────────────────────────────────────────────────
window.initAuditLog = async function (resetPage = true) {
    if (resetPage) {
        _state.page = 0;
        _state.cursors = [];
        _state.lastDoc = null;
    }

    const tbody = document.getElementById('audit-log-tbody');
    if (tbody) tbody.innerHTML = skeletonRows();
    if (window.lucide) window.lucide.createIcons();

    try {
        const cursor = resetPage ? null : (_state.cursors[_state.page] || null);
        const { docs, lastSnap, hasMore } = await fetchPage(cursor);

        _state.currentDocs = docs;
        _state.lastDoc = lastSnap;

        renderTableBody(docs);
        updatePagination(_state.page, hasMore);
    } catch (err) {
        console.error('[AuditLog] Error fetching etl_runs:', err);
        const tbody2 = document.getElementById('audit-log-tbody');
        if (tbody2) {
            tbody2.innerHTML = `
                <tr>
                    <td colspan="6" class="py-12 text-center">
                        <div class="flex flex-col items-center gap-2 text-red-400">
                            <i data-lucide="alert-circle" class="w-8 h-8"></i>
                            <p class="text-sm font-medium">Erro ao carregar logs.</p>
                            <p class="text-xs text-slate-600">${esc(err.message)}</p>
                        </div>
                    </td>
                </tr>`;
            if (window.lucide) window.lucide.createIcons();
        }
    }
};

window._auditLogNextPage = async function () {
    if (!_state.lastDoc) return;
    _state.cursors[_state.page + 1] = _state.lastDoc;
    _state.page += 1;

    const tbody = document.getElementById('audit-log-tbody');
    if (tbody) tbody.innerHTML = skeletonRows();
    if (window.lucide) window.lucide.createIcons();

    try {
        const { docs, lastSnap, hasMore } = await fetchPage(_state.lastDoc);
        _state.currentDocs = docs;
        _state.lastDoc = lastSnap;
        renderTableBody(docs);
        updatePagination(_state.page, hasMore);
    } catch (err) {
        console.error('[AuditLog] Pagination error:', err);
    }
};

window._auditLogPrevPage = async function () {
    if (_state.page === 0) return;
    _state.page -= 1;
    // Cursor for current page is stored in _state.cursors[_state.page]
    const cursor = _state.page === 0 ? null : _state.cursors[_state.page];

    const tbody = document.getElementById('audit-log-tbody');
    if (tbody) tbody.innerHTML = skeletonRows();
    if (window.lucide) window.lucide.createIcons();

    try {
        const { docs, lastSnap, hasMore } = await fetchPage(cursor);
        _state.currentDocs = docs;
        _state.lastDoc = lastSnap;
        renderTableBody(docs);
        updatePagination(_state.page, hasMore);
    } catch (err) {
        console.error('[AuditLog] Pagination error:', err);
    }
};

// ─────────────────────────────────────────────────────────────────────────────
// View export
// ─────────────────────────────────────────────────────────────────────────────
export const AuditLogView = {
    render() {
        return `
            <!-- VIEW: AUDITORIA GLOBAL ETL -->
            <div id="view-audit-log" class="hidden">
                <div class="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden shadow-xl min-h-[400px]">

                    <!-- Header -->
                    <div class="p-6 border-b border-slate-800 bg-slate-950/30 flex items-center justify-between flex-wrap gap-3">
                        <div class="flex items-center gap-3">
                            <i data-lucide="scroll-text" class="w-5 h-5 text-amber-400"></i>
                            <div>
                                <h3 class="text-lg font-bold text-white">Auditoria Global — Histórico de Operações</h3>
                                <p class="text-xs text-slate-500 mt-0.5">Registro de todos os ETL runs do catálogo CMED.</p>
                            </div>
                        </div>
                        <button onclick="window.initAuditLog(true)"
                            class="p-2 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg transition-colors border border-transparent hover:border-slate-700"
                            title="Recarregar">
                            <i data-lucide="refresh-cw" class="w-4 h-4"></i>
                        </button>
                    </div>

                    <!-- Filters -->
                    <div class="p-4 border-b border-slate-800 bg-slate-950/20 flex items-center gap-3 flex-wrap">
                        <div class="flex items-center gap-2">
                            <label class="text-[10px] uppercase font-bold text-slate-500 whitespace-nowrap">Tipo</label>
                            <select id="audit-filter-type"
                                onchange="window.initAuditLog(true)"
                                class="bg-slate-800 border border-slate-700 text-slate-300 text-xs rounded-lg px-3 py-2 focus:outline-none focus:border-amber-500 transition-colors cursor-pointer">
                                <option value="all">Todos</option>
                                <option value="find_replace">find_replace</option>
                                <option value="regex_reprocess">regex_reprocess</option>
                                <option value="ai_extraction">ai_extraction</option>
                                <option value="detect_duplicates">detect_duplicates</option>
                                <option value="mark_discontinued">mark_discontinued</option>
                            </select>
                        </div>
                        <div class="flex items-center gap-2">
                            <label class="text-[10px] uppercase font-bold text-slate-500 whitespace-nowrap">De</label>
                            <input type="date" id="audit-date-from"
                                onchange="window.initAuditLog(true)"
                                class="bg-slate-800 border border-slate-700 text-slate-300 text-xs rounded-lg px-3 py-2 focus:outline-none focus:border-amber-500 transition-colors cursor-pointer">
                        </div>
                        <div class="flex items-center gap-2">
                            <label class="text-[10px] uppercase font-bold text-slate-500 whitespace-nowrap">Até</label>
                            <input type="date" id="audit-date-to"
                                onchange="window.initAuditLog(true)"
                                class="bg-slate-800 border border-slate-700 text-slate-300 text-xs rounded-lg px-3 py-2 focus:outline-none focus:border-amber-500 transition-colors cursor-pointer">
                        </div>
                        <button onclick="document.getElementById('audit-date-from').value=''; document.getElementById('audit-date-to').value=''; document.getElementById('audit-filter-type').value='all'; window.initAuditLog(true);"
                            class="text-[10px] font-bold text-slate-500 hover:text-slate-300 hover:bg-slate-800 px-2 py-1 rounded transition-colors border border-transparent hover:border-slate-700">
                            Limpar filtros
                        </button>
                    </div>

                    <!-- Table -->
                    <div class="overflow-x-auto">
                        <table class="w-full text-left text-sm">
                            <thead class="bg-slate-950 text-slate-500 uppercase text-[10px] font-bold border-b border-slate-800">
                                <tr>
                                    <th class="py-3 px-4 whitespace-nowrap">Data/Hora</th>
                                    <th class="py-3 px-4 whitespace-nowrap">Tipo</th>
                                    <th class="py-3 px-4">Descrição Resumida</th>
                                    <th class="py-3 px-4 whitespace-nowrap">Status</th>
                                    <th class="py-3 px-4 whitespace-nowrap text-center">Docs Afetados</th>
                                    <th class="py-3 px-4 whitespace-nowrap">Executado por</th>
                                </tr>
                            </thead>
                            <tbody id="audit-log-tbody" class="divide-y divide-slate-800/30">
                                <tr>
                                    <td colspan="6" class="py-12 text-center">
                                        <div class="flex flex-col items-center gap-3 text-slate-600">
                                            <i data-lucide="loader-2" class="w-8 h-8 animate-spin text-slate-700"></i>
                                            <span class="text-sm">Carregando...</span>
                                        </div>
                                    </td>
                                </tr>
                            </tbody>
                        </table>
                    </div>

                    <!-- Pagination -->
                    <div class="p-4 border-t border-slate-800 bg-slate-950/20 flex items-center justify-between">
                        <span id="audit-page-label" class="text-[10px] uppercase font-bold text-slate-600">Página 1</span>
                        <div class="flex items-center gap-2">
                            <button id="audit-prev-btn"
                                onclick="window._auditLogPrevPage()"
                                disabled
                                class="flex items-center gap-1 text-xs font-bold text-slate-400 hover:text-white hover:bg-slate-800 px-3 py-1.5 rounded-lg border border-slate-700 transition-colors disabled:opacity-30 disabled:cursor-not-allowed">
                                <i data-lucide="chevron-left" class="w-3 h-3"></i> Anterior
                            </button>
                            <button id="audit-next-btn"
                                onclick="window._auditLogNextPage()"
                                disabled
                                class="flex items-center gap-1 text-xs font-bold text-slate-400 hover:text-white hover:bg-slate-800 px-3 py-1.5 rounded-lg border border-slate-700 transition-colors disabled:opacity-30 disabled:cursor-not-allowed">
                                Próxima <i data-lucide="chevron-right" class="w-3 h-3"></i>
                            </button>
                        </div>
                    </div>

                </div>
            </div>
        `;
    }
};
