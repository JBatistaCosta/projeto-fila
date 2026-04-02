// src/modules/regulationModule.js
// Módulo de Regulação: Kanban com Drag & Drop + Tabela paginada + Histórico + Audit Trail

import { db, state } from '../core/firebaseConfig.js';
import {
    collection, onSnapshot, doc, updateDoc, serverTimestamp,
    query, orderBy, where, arrayUnion
} from "https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js";
import { Toast } from '../ui/toast.js';

// ─── Constantes ────────────────────────────────────────────────────────────────

const MANCHESTER = {
    1: { label: 'Vermelho',  bg: 'bg-red-600',    text: 'text-white',    dot: 'bg-red-600'    },
    2: { label: 'Laranja',   bg: 'bg-orange-500', text: 'text-white',    dot: 'bg-orange-500' },
    3: { label: 'Amarelo',   bg: 'bg-yellow-400', text: 'text-gray-900', dot: 'bg-yellow-400' },
    4: { label: 'Verde',     bg: 'bg-green-500',  text: 'text-white',    dot: 'bg-green-500'  },
    5: { label: 'Azul',      bg: 'bg-blue-500',   text: 'text-white',    dot: 'bg-blue-500'   },
};

// Status ativos (Kanban)
const STATUS_CFG = {
    'pendente':         { label: 'Pendente',         badge: 'bg-blue-100 text-blue-700'    },
    'em-processamento': { label: 'Em Processamento',  badge: 'bg-amber-100 text-amber-700'  },
    'aguardando-vaga':  { label: 'Aguardando Vaga',   badge: 'bg-purple-100 text-purple-700'},
    'confirmado':       { label: 'Confirmado',         badge: 'bg-green-100 text-green-700'  },
};

// Status terminais (arquivamento)
const STATUS_TERMINAL = {
    'concluido': { label: 'Concluído (Transferido/Internado)', badge: 'bg-emerald-100 text-emerald-700', icon: '✅' },
    'cancelado':  { label: 'Cancelado',                         badge: 'bg-red-100 text-red-700',         icon: '❌' },
};

const ALL_STATUS = { ...STATUS_CFG, ...STATUS_TERMINAL };

const STATUS_ICONS = {
    'criado':           { icon: '🆕', ring: 'ring-gray-300',   bg: 'bg-gray-100',    text: 'text-gray-700'    },
    'pendente':         { icon: '📥', ring: 'ring-blue-300',   bg: 'bg-blue-100',    text: 'text-blue-700'    },
    'em-processamento': { icon: '⚙️', ring: 'ring-amber-300',  bg: 'bg-amber-100',   text: 'text-amber-700'   },
    'aguardando-vaga':  { icon: '🔍', ring: 'ring-purple-300', bg: 'bg-purple-100',  text: 'text-purple-700'  },
    'confirmado':       { icon: '✅', ring: 'ring-green-300',  bg: 'bg-green-100',   text: 'text-green-700'   },
    'concluido':        { icon: '🏁', ring: 'ring-emerald-300',bg: 'bg-emerald-100', text: 'text-emerald-700' },
    'cancelado':        { icon: '🚫', ring: 'ring-red-300',    bg: 'bg-red-100',     text: 'text-red-700'     },
};

const PAGE_SIZE = 20;

// ─── Estado interno ─────────────────────────────────────────────────────────────

let _unsub         = null;
let _unsubHistory  = null;
let _requests      = [];       // ativos (is_active !== false)
let _historyReqs   = [];       // arquivados (is_active === false)
let _view          = 'kanban'; // 'kanban' | 'table' | 'history'
let _filter        = 'all';
let _page          = 1;
let _histPage      = 1;
let _histSearch    = { name: '', doctor: '', dateFrom: '', dateTo: '' };
let _estId         = null;
let _appState      = null;

// ─── Ponto de entrada ──────────────────────────────────────────────────────────

export function initRegulationModule(appState) {
    _appState = appState;
    _estId    = appState?.establishmentId || state.establishmentId;

    if (_unsub) { _unsub(); _unsub = null; }
    if (_unsubHistory) { _unsubHistory(); _unsubHistory = null; }

    if (!_estId) {
        const el = document.getElementById('reg-loading');
        if (el) el.innerHTML = '<p class="text-red-500 p-4">Unidade não identificada.</p>';
        return;
    }

    _registerGlobals();

    // Subscription de itens ativos
    const q = query(
        collection(db, `institutions/${_estId}/regulation_requests`),
        where('is_active', '!=', false),
        orderBy('is_active'),
        orderBy('requestedAt', 'desc')
    );

    _unsub = onSnapshot(q, snap => {
        _requests = snap.docs.map(d => ({ id: d.id, ...d.data() }));
        _render();
    }, err => {
        // Fallback: sem índice composto, carrega tudo e filtra localmente
        console.warn('[RegulationModule] Índice composto ausente, usando fallback:', err.message);
        const qFallback = query(
            collection(db, `institutions/${_estId}/regulation_requests`),
            orderBy('requestedAt', 'desc')
        );
        _unsub = onSnapshot(qFallback, snap2 => {
            _requests = snap2.docs.map(d => ({ id: d.id, ...d.data() }))
                                  .filter(r => r.is_active !== false);
            _render();
        }, err2 => {
            console.error('[RegulationModule]', err2);
            const el = document.getElementById('reg-loading');
            if (el) el.innerHTML = `<p class="text-red-500 p-4">Erro: ${err2.message}</p>`;
        });
    });

    setTimeout(() => _switchView('kanban'), 80);
}

// ─── Globals ──────────────────────────────────────────────────────────────────

function _registerGlobals() {
    window._regSwitchView     = _switchView;
    window._regRefresh        = () => { _render(); Toast.success('Regulação atualizada!'); };
    window._regOnDrop         = _onDrop;
    window._regUpdateStatus   = (id, newStatus) => {
        const req = _requests.find(r => r.id === id);
        const targetLabel = ALL_STATUS[newStatus]?.label || newStatus;
        _noteModal(
            `Mover para: ${targetLabel}`,
            `<span class="text-sm text-gray-600">Paciente: <strong>${req?.patientName || '?'}</strong></span>`,
            (note) => _updateStatus(id, newStatus, note)
        );
    };
    window._regArchive        = _archiveRequest;
    window._regTableFilter    = (f) => { _filter = f; _page = 1; _applyFilterButtons(f); _renderTable(); };
    window._regTablePage      = (p) => { _page = p; _renderTable(); };
    window._regHistPage       = (p) => { _histPage = p; _renderHistory(); };
    window._regHistSearch     = _applyHistSearch;
    window._regOpenDetail     = _openDetail;
    window._regConfirmNursing = _confirmToNursing;
    window._regGetRequests    = () => _requests;
}

// ─── Renderização ──────────────────────────────────────────────────────────────

function _render() {
    if (_view === 'kanban')  _renderKanban();
    else if (_view === 'table') _renderTable();
    // history é renderizado separadamente via _loadHistory
}

function _switchView(view) {
    _view = view;
    const kanban  = document.getElementById('reg-kanban');
    const table   = document.getElementById('reg-table');
    const history = document.getElementById('reg-history');
    const loading = document.getElementById('reg-loading');
    if (!kanban) return;

    loading?.classList.add('hidden');
    kanban.classList.toggle('hidden',  view !== 'kanban');
    table.classList.toggle('hidden',   view !== 'table');
    history?.classList.toggle('hidden', view !== 'history');

    const btnK = document.getElementById('reg-view-kanban');
    const btnT = document.getElementById('reg-view-table');
    const btnH = document.getElementById('reg-view-history');
    const active = 'px-3 py-1.5 text-xs font-bold rounded-lg bg-white text-purple-700 transition';
    const idle   = 'px-3 py-1.5 text-xs font-bold rounded-lg text-white/80 transition hover:bg-white/20';
    if (btnK) btnK.className = view === 'kanban'  ? active : idle;
    if (btnT) btnT.className = view === 'table'   ? active : idle;
    if (btnH) btnH.className = view === 'history' ? active : idle;

    if (view === 'history') {
        _loadHistory();
    } else {
        _render();
    }
}

// ── Kanban ────────────────────────────────────────────────────────────────────

function _renderKanban() {
    Object.keys(STATUS_CFG).forEach(status => {
        const col     = document.getElementById(`reg-col-${status}`);
        const countEl = document.getElementById(`reg-count-${status}`);
        if (!col) return;

        const cards = _requests.filter(r => r.status === status);
        if (countEl) countEl.textContent = cards.length;

        col.querySelectorAll('.reg-card').forEach(el => el.remove());
        const emptyMsg = col.querySelector('.reg-empty-msg');
        if (emptyMsg) emptyMsg.style.display = cards.length ? 'none' : '';

        cards.forEach(req => col.appendChild(_buildCard(req)));
    });

    // Atualiza zona de arquivo
    const archiveCount = document.getElementById('reg-archive-count');
    if (archiveCount) archiveCount.textContent = '0';
}

function _buildCard(req) {
    const m       = MANCHESTER[req.priority] || MANCHESTER[4];
    const elapsed = _elapsedStr(req.requestedAt);
    const type    = req.type === 'internamento' ? '🛏️ Internamento' : '🔗 Referência';

    const card = document.createElement('div');
    card.className = [
        'reg-card bg-white border-l-4 rounded-xl p-3 shadow-sm',
        'cursor-grab active:cursor-grabbing hover:shadow-md',
        'transition-shadow select-none',
        _manchesterBorderColor(req.priority)
    ].join(' ');
    card.draggable      = true;
    card.dataset.id     = req.id;
    card.dataset.status = req.status;

    card.addEventListener('dragstart', e => {
        e.dataTransfer.setData('text/plain', req.id);
        e.dataTransfer.effectAllowed = 'move';
        card.classList.add('opacity-50');
    });
    card.addEventListener('dragend', () => card.classList.remove('opacity-50'));

    const printBtns = req.type === 'internamento'
        ? `<button onclick="window.handlePrintAIH('${req.patientId}')" title="Imprimir AIH"
               class="text-[10px] px-2 py-0.5 bg-violet-100 text-violet-700 hover:bg-violet-200 font-bold rounded transition">
               🖨️ AIH
           </button>
           <button onclick="window.handlePrintFolhaAdmissao('${req.patientId}')" title="Imprimir Ficha de Admissão"
               class="text-[10px] px-2 py-0.5 bg-orange-100 text-orange-700 hover:bg-orange-200 font-bold rounded transition">
               📋 Ficha
           </button>`
        : `<button onclick="window.handlePrintGuia('${req.id}')" title="Imprimir Guia de Referência"
               class="text-[10px] px-2 py-0.5 bg-teal-100 text-teal-700 hover:bg-teal-200 font-bold rounded transition">
               📋 Guia
           </button>`;

    card.innerHTML = `
        <div class="flex items-start justify-between gap-2 mb-2">
            <span class="font-bold text-gray-800 text-sm leading-tight truncate flex-1">${req.patientName || 'Paciente'}</span>
            <span class="shrink-0 text-[10px] font-black px-2 py-0.5 rounded-full ${m.bg} ${m.text}">${m.label}</span>
        </div>
        <div class="text-xs text-gray-500 mb-1">${type}</div>
        ${req.specialty ? `<div class="text-xs text-indigo-600 font-semibold mb-1 truncate">📌 ${req.specialty}</div>` : ''}
        ${req.cid       ? `<span class="text-[10px] font-mono bg-blue-50 text-blue-700 border border-blue-100 px-1.5 py-0.5 rounded">${req.cid}</span>` : ''}
        ${req.internalObs ? `<div class="mt-1 text-[10px] text-amber-700 bg-amber-50 border border-amber-200 rounded px-2 py-1 italic truncate">📝 ${req.internalObs}</div>` : ''}
        <div class="flex justify-between items-center mt-2 pt-2 border-t border-gray-100 gap-1 flex-wrap">
            <div class="flex gap-1 items-center flex-wrap">
                <span class="text-[10px] text-gray-400">⏱ ${elapsed}</span>
                ${printBtns}
            </div>
            <div class="flex gap-1">
                <button onclick="window._regOpenDetail('${req.id}')"
                    class="text-[10px] text-purple-600 hover:text-purple-800 font-bold px-2 py-0.5 bg-purple-50 hover:bg-purple-100 rounded transition">
                    Ver +
                </button>
            </div>
        </div>
        <div class="flex gap-1 mt-1.5 pt-1.5 border-t border-gray-100">
            <button onclick="window._regArchive('${req.id}','concluido')"
                class="flex-1 text-[10px] px-2 py-1 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 font-bold rounded transition text-center">
                ✅ Concluir
            </button>
            <button onclick="window._regArchive('${req.id}','cancelado')"
                class="flex-1 text-[10px] px-2 py-1 bg-red-50 text-red-600 hover:bg-red-100 font-bold rounded transition text-center">
                ❌ Cancelar
            </button>
        </div>`;

    return card;
}

function _manchesterBorderColor(priority) {
    return { 1: 'border-l-red-500', 2: 'border-l-orange-500', 3: 'border-l-yellow-400',
             4: 'border-l-green-500', 5: 'border-l-blue-500' }[priority] || 'border-l-gray-300';
}

// ── Drag & Drop ───────────────────────────────────────────────────────────────

async function _onDrop(event, newStatus) {
    event.preventDefault();
    const col = event.currentTarget;
    ['border-blue-400','bg-blue-100/70','border-amber-400','bg-amber-100/70',
     'border-purple-400','bg-purple-100/70','border-green-400','bg-green-100/70',
     'border-emerald-400','bg-emerald-100/70','border-red-400','bg-red-100/70']
        .forEach(c => col.classList.remove(c));

    const id = event.dataTransfer.getData('text/plain');
    if (!id) return;
    const req = _requests.find(r => r.id === id);
    if (!req || req.status === newStatus) return;

    if (STATUS_TERMINAL[newStatus]) {
        // Drag para zona terminal — confirmar antes de arquivar
        _archiveRequest(id, newStatus);
    } else {
        window._regUpdateStatus(id, newStatus);
    }
}

// ── Audit Trail / Status Update ───────────────────────────────────────────────

async function _updateStatus(id, newStatus, note = '') {
    const req      = _requests.find(r => r.id === id);
    const prevStat = req?.status || 'desconhecido';
    const userId   = _appState?.user?.uid   || state.user?.uid   || '';
    const userName = _appState?.user?.displayName || state.user?.displayName || '';

    const histEntry = {
        status:   newStatus,
        label:    ALL_STATUS[newStatus]?.label || newStatus,
        action:   'status_change',
        from:     prevStat,
        userId,
        userName,
        ts:       new Date().toISOString(),
        note:     note || '',
    };

    try {
        await updateDoc(
            doc(db, `institutions/${_estId}/regulation_requests`, id),
            {
                status:    newStatus,
                updatedAt: serverTimestamp(),
                updatedBy: userId,
                history:   arrayUnion(histEntry),
            }
        );
        const stLabel = ALL_STATUS[newStatus]?.label || newStatus;
        Toast.success(`${req?.patientName || 'Paciente'} → ${stLabel}`);
        // Se confirmando internamento, liberar enfermaria
        if (newStatus === 'confirmado' && req?.type === 'internamento') {
            await _confirmToNursing(req);
        }
    } catch (err) {
        console.error('[RegulationModule] updateStatus:', err);
        Toast.error('Erro ao atualizar status da regulação.');
    }
}

async function _archiveRequest(id, finalStatus) {
    const req    = _requests.find(r => r.id === id);
    if (!req) return;

    const cfg    = STATUS_TERMINAL[finalStatus] || {};
    const label  = cfg.label || finalStatus;
    const icon   = cfg.icon  || '📁';

    _noteModal(
        `${icon} Encerrar — ${label}`,
        `<span class="text-sm text-gray-600">Encerrar solicitação de <strong>${req.patientName || 'Paciente'}</strong>?</span>
         <div class="text-xs text-gray-400 mt-1">Este registro será movido para o Histórico de Regulação.</div>`,
        async (note) => {
            const userId   = _appState?.user?.uid   || state.user?.uid   || '';
            const userName = _appState?.user?.displayName || state.user?.displayName || '';
            const histEntry = {
                status:   finalStatus,
                label:    label,
                action:   'arquivado',
                from:     req.status,
                userId,
                userName,
                ts:       new Date().toISOString(),
                note:     note || '',
            };
            try {
                await updateDoc(
                    doc(db, `institutions/${_estId}/regulation_requests`, id),
                    {
                        status:        finalStatus,
                        is_active:     false,
                        closedAt:      serverTimestamp(),
                        closedBy:      userId,
                        closedByName:  userName,
                        history:       arrayUnion(histEntry),
                    }
                );
                Toast.success(`${icon} Solicitação arquivada — ${label}`);
            } catch (err) {
                console.error('[RegulationModule] archiveRequest:', err);
                Toast.error('Erro ao arquivar solicitação.');
            }
        }
    );
}

async function _confirmToNursing(req) {
    if (!req?.patientId) return;
    try {
        await updateDoc(doc(db, `institutions/${_estId}/patients`, req.patientId), {
            awaitingRegulation:    false,
            regulationConfirmedAt: serverTimestamp(),
            regulationConfirmedBy: _appState?.user?.uid || state.user?.uid || ''
        });
        Toast.success('✅ Internamento confirmado — Enfermaria pode prosseguir.');
    } catch (err) {
        console.error('[RegulationModule] confirmToNursing:', err);
        Toast.error('Erro ao confirmar internamento para enfermaria.');
    }
}

// ── Tabela (ativos) ────────────────────────────────────────────────────────────

function _renderTable() {
    const tbody   = document.getElementById('reg-table-body');
    const totalEl = document.getElementById('reg-table-total');
    const paginEl = document.getElementById('reg-table-pagination');
    if (!tbody) return;

    const filtered   = _filter === 'all' ? _requests : _requests.filter(r => r.status === _filter);
    const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
    if (_page > totalPages) _page = 1;
    const page = filtered.slice((_page - 1) * PAGE_SIZE, _page * PAGE_SIZE);

    if (totalEl) totalEl.textContent = `${filtered.length} registro(s)`;

    tbody.innerHTML = page.length === 0
        ? `<tr><td colspan="8" class="text-center text-gray-400 py-12 italic text-sm">Nenhuma solicitação encontrada.</td></tr>`
        : page.map(req => {
            const m         = MANCHESTER[req.priority] || MANCHESTER[4];
            const st        = STATUS_CFG[req.status]   || { label: req.status, badge: 'bg-gray-100 text-gray-700' };
            const typeLabel = req.type === 'internamento' ? '🛏️ Int.' : '🔗 Ref.';
            const elapsed   = _elapsedStr(req.requestedAt);
            const others    = Object.entries(STATUS_CFG).filter(([s]) => s !== req.status);
            return `
                <tr class="border-b hover:bg-gray-50 transition">
                    <td class="p-3">
                        <div class="font-semibold text-gray-800 text-sm">${req.patientName || '-'}</div>
                        ${req.patientCpf ? `<div class="text-[10px] text-gray-400 font-mono">${req.patientCpf}</div>` : ''}
                    </td>
                    <td class="p-3">
                        <span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-bold ${m.bg} ${m.text}">
                            ${m.label}
                        </span>
                    </td>
                    <td class="p-3 text-xs text-gray-600">${typeLabel}</td>
                    <td class="p-3 text-xs text-indigo-600 font-medium">${req.specialty || '-'}</td>
                    <td class="p-3"><span class="px-2 py-0.5 rounded-full text-xs font-bold ${st.badge}">${st.label}</span></td>
                    <td class="p-3 text-xs text-gray-500">${elapsed}</td>
                    <td class="p-3">
                        <div class="flex gap-1 flex-wrap">
                            ${others.map(([s, cfg]) => `
                                <button onclick="window._regUpdateStatus('${req.id}','${s}')"
                                    class="text-[10px] px-2 py-0.5 rounded-lg ${cfg.badge} font-bold hover:opacity-75 transition whitespace-nowrap">
                                    → ${cfg.label}
                                </button>`).join('')}
                            <button onclick="window._regOpenDetail('${req.id}')"
                                class="text-[10px] px-2 py-0.5 rounded-lg bg-purple-100 text-purple-700 font-bold hover:bg-purple-200 transition">
                                👁 Ver
                            </button>
                        </div>
                    </td>
                    <td class="p-3">
                        <div class="flex gap-1">
                            <button onclick="window._regArchive('${req.id}','concluido')"
                                class="text-[10px] px-2 py-0.5 rounded-lg bg-emerald-100 text-emerald-700 font-bold hover:bg-emerald-200 transition">
                                ✅
                            </button>
                            <button onclick="window._regArchive('${req.id}','cancelado')"
                                class="text-[10px] px-2 py-0.5 rounded-lg bg-red-100 text-red-600 font-bold hover:bg-red-200 transition">
                                ❌
                            </button>
                        </div>
                    </td>
                </tr>`;
        }).join('');

    if (paginEl) {
        paginEl.innerHTML = totalPages <= 1 ? '' : Array.from({ length: totalPages }, (_, i) => i + 1).map(p => `
            <button onclick="window._regTablePage(${p})"
                class="w-8 h-8 rounded-lg text-sm font-bold transition
                    ${p === _page ? 'bg-purple-600 text-white shadow-sm' : 'bg-gray-100 text-gray-600 hover:bg-purple-100'}">
                ${p}
            </button>`).join('');
    }
}

function _applyFilterButtons(activeFilter) {
    document.querySelectorAll('.reg-filter-btn').forEach(btn => {
        const isActive = btn.dataset.filter === activeFilter;
        btn.className = [
            'reg-filter-btn px-3 py-1 text-xs font-bold rounded-lg transition',
            isActive ? 'bg-purple-600 text-white' : 'bg-gray-200 text-gray-700 hover:bg-gray-300'
        ].join(' ');
    });
}

// ── Histórico (arquivo) ───────────────────────────────────────────────────────

function _loadHistory() {
    if (_unsubHistory) return; // já está carregando

    const tbody = document.getElementById('reg-history-body');
    if (tbody) tbody.innerHTML = `<tr><td colspan="7" class="text-center text-gray-400 py-8 italic text-sm">⏳ Carregando histórico...</td></tr>`;

    const q = query(
        collection(db, `institutions/${_estId}/regulation_requests`),
        where('is_active', '==', false),
        orderBy('closedAt', 'desc')
    );

    _unsubHistory = onSnapshot(q, snap => {
        _historyReqs = snap.docs.map(d => ({ id: d.id, ...d.data() }));
        _histPage    = 1;
        _renderHistory();
    }, err => {
        console.error('[RegulationModule] history:', err);
        if (tbody) tbody.innerHTML = `<tr><td colspan="7" class="text-center text-red-400 py-8 text-sm">Erro ao carregar histórico: ${err.message}</td></tr>`;
    });
}

function _applyHistSearch() {
    const name     = (document.getElementById('reg-hist-name')?.value     || '').toLowerCase().trim();
    const doctor   = (document.getElementById('reg-hist-doctor')?.value   || '').toLowerCase().trim();
    const dateFrom = document.getElementById('reg-hist-date-from')?.value || '';
    const dateTo   = document.getElementById('reg-hist-date-to')?.value   || '';
    _histSearch = { name, doctor, dateFrom, dateTo };
    _histPage   = 1;
    _renderHistory();
}

function _renderHistory() {
    const tbody   = document.getElementById('reg-history-body');
    const totalEl = document.getElementById('reg-history-total');
    const paginEl = document.getElementById('reg-history-pagination');
    if (!tbody) return;

    // Filtrar com base nos critérios de pesquisa
    let filtered = _historyReqs;
    if (_histSearch.name)
        filtered = filtered.filter(r => (r.patientName || '').toLowerCase().includes(_histSearch.name));
    if (_histSearch.doctor)
        filtered = filtered.filter(r => (r.requestedByName || '').toLowerCase().includes(_histSearch.doctor));
    if (_histSearch.dateFrom) {
        const from = new Date(_histSearch.dateFrom + 'T00:00:00');
        filtered = filtered.filter(r => {
            const d = _tsToDate(r.closedAt);
            return d && d >= from;
        });
    }
    if (_histSearch.dateTo) {
        const to = new Date(_histSearch.dateTo + 'T23:59:59');
        filtered = filtered.filter(r => {
            const d = _tsToDate(r.closedAt);
            return d && d <= to;
        });
    }

    const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
    if (_histPage > totalPages) _histPage = 1;
    const page = filtered.slice((_histPage - 1) * PAGE_SIZE, _histPage * PAGE_SIZE);

    if (totalEl) totalEl.textContent = `${filtered.length} registro(s)`;

    tbody.innerHTML = page.length === 0
        ? `<tr><td colspan="7" class="text-center text-gray-400 py-12 italic text-sm">Nenhum registro encontrado no histórico.</td></tr>`
        : page.map(req => {
            const m       = MANCHESTER[req.priority] || MANCHESTER[4];
            const stCfg   = STATUS_TERMINAL[req.status] || { label: req.status, badge: 'bg-gray-100 text-gray-700', icon: '📁' };
            const typeLabel = req.type === 'internamento' ? '🛏️ Int.' : '🔗 Ref.';
            const closedDate = _tsToDateStr(req.closedAt);
            return `
                <tr class="border-b hover:bg-gray-50 transition">
                    <td class="p-3">
                        <div class="font-semibold text-gray-800 text-sm">${req.patientName || '-'}</div>
                        ${req.patientCpf ? `<div class="text-[10px] text-gray-400 font-mono">${req.patientCpf}</div>` : ''}
                    </td>
                    <td class="p-3 text-xs text-gray-600">${typeLabel}</td>
                    <td class="p-3 text-xs text-indigo-600 font-medium">${req.specialty || '-'}</td>
                    <td class="p-3">
                        <span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-bold ${m.bg} ${m.text}">
                            ${m.label}
                        </span>
                    </td>
                    <td class="p-3">
                        <span class="px-2 py-0.5 rounded-full text-xs font-bold ${stCfg.badge}">${stCfg.icon} ${stCfg.label}</span>
                    </td>
                    <td class="p-3 text-xs text-gray-500">
                        <div>${closedDate}</div>
                        <div class="text-[10px] text-gray-400 truncate max-w-[120px]">${req.closedByName || req.requestedByName || '-'}</div>
                    </td>
                    <td class="p-3">
                        <button onclick="window._regOpenDetail('${req.id}', true)"
                            class="text-[10px] px-2 py-0.5 rounded-lg bg-gray-100 text-gray-600 font-bold hover:bg-gray-200 transition">
                            📁 Ver
                        </button>
                    </td>
                </tr>`;
        }).join('');

    if (paginEl) {
        paginEl.innerHTML = totalPages <= 1 ? '' : Array.from({ length: totalPages }, (_, i) => i + 1).map(p => `
            <button onclick="window._regHistPage(${p})"
                class="w-8 h-8 rounded-lg text-sm font-bold transition
                    ${p === _histPage ? 'bg-purple-600 text-white shadow-sm' : 'bg-gray-100 text-gray-600 hover:bg-purple-100'}">
                ${p}
            </button>`).join('');
    }
}

// ── Modal de detalhe ──────────────────────────────────────────────────────────

function _openDetail(id, fromHistory = false) {
    const source = fromHistory ? _historyReqs : _requests;
    const req    = source.find(r => r.id === id)
               || _requests.find(r => r.id === id)
               || _historyReqs.find(r => r.id === id);
    if (!req) return;

    document.getElementById('reg-detail-modal')?.remove();

    const isArchived = req.is_active === false;
    const m          = MANCHESTER[req.priority] || MANCHESTER[4];
    const stCfg      = ALL_STATUS[req.status]   || { label: req.status, badge: 'bg-gray-100 text-gray-700' };
    const elapsed    = _elapsedStr(req.requestedAt);
    const ts         = _tsToDate(req.requestedAt);
    const dateStr    = ts ? ts.toLocaleDateString('pt-BR') + ' às ' + ts.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : '-';
    const others     = Object.entries(STATUS_CFG).filter(([s]) => s !== req.status);

    const printBtnsDetail = req.type === 'internamento'
        ? `<button onclick="window.handlePrintAIH('${req.patientId}')"
               class="text-xs px-3 py-1.5 bg-violet-100 text-violet-700 hover:bg-violet-200 font-bold rounded-lg transition">
               🖨️ AIH
           </button>
           <button onclick="window.handlePrintFolhaAdmissao('${req.patientId}')"
               class="text-xs px-3 py-1.5 bg-orange-100 text-orange-700 hover:bg-orange-200 font-bold rounded-lg transition">
               📋 Ficha de Admissão
           </button>`
        : `<button onclick="window.handlePrintGuia('${req.id}')"
               class="text-xs px-3 py-1.5 bg-teal-100 text-teal-700 hover:bg-teal-200 font-bold rounded-lg transition">
               📋 Guia de Referência
           </button>`;

    const confirmNursingBtn = (!isArchived && req.type === 'internamento' && req.status !== 'confirmado')
        ? `<button onclick="document.getElementById('reg-detail-modal')?.remove(); window._regUpdateStatus('${req.id}','confirmado')"
               class="text-xs px-3 py-1.5 bg-emerald-600 text-white hover:bg-emerald-700 font-bold rounded-lg transition shadow-sm">
               ✅ Confirmar para Enfermaria
           </button>`
        : '';

    // Timeline de eventos (stepper)
    const histArr = Array.isArray(req.history) ? req.history
                  : Array.isArray(req.statusLog) ? req.statusLog  // retrocompat
                  : [];
    const timelineHtml = _buildTimeline(histArr);

    // SLA + encerramento info
    const sla = isArchived ? _calcSLA(req.requestedAt, req.closedAt) : null;
    const closedHtml = isArchived && req.closedAt
        ? `<div class="bg-gray-50 border border-gray-200 rounded-xl p-3 space-y-1">
               <span class="text-gray-500 text-[10px] uppercase font-bold block">📁 Encerrado</span>
               <p class="text-sm text-gray-700">
                   ${_tsToDateStr(req.closedAt)} por <strong>${req.closedByName || '-'}</strong>
               </p>
               ${sla ? `<div class="flex items-center gap-2 mt-1">
                   <span class="text-[10px] uppercase font-bold text-gray-500">⏱ SLA:</span>
                   <span class="text-sm font-bold text-purple-700">${sla}</span>
               </div>` : ''}
           </div>` : '';

    const modal = document.createElement('div');
    modal.id        = 'reg-detail-modal';
    modal.className = 'fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4';
    modal.innerHTML = `
        <div class="bg-white rounded-2xl shadow-2xl w-full max-w-lg max-h-[90vh] overflow-y-auto">
            <div class="flex items-center justify-between p-5 border-b rounded-t-2xl
                        bg-gradient-to-r from-purple-700 to-indigo-700 text-white">
                <div>
                    <h3 class="font-bold text-lg">${req.patientName || 'Paciente'}</h3>
                    <p class="text-xs text-purple-200">${req.patientCpf || ''} · ${req.patientBirthdate || ''}</p>
                </div>
                <div class="flex items-center gap-2 flex-wrap justify-end">
                    ${printBtnsDetail}
                    <button onclick="document.getElementById('reg-detail-modal').remove()"
                        class="text-white/80 hover:text-white text-2xl leading-none p-1 ml-2">✕</button>
                </div>
            </div>
            <div class="p-5 space-y-4">
                <div class="flex gap-2 flex-wrap">
                    <span class="px-3 py-1 rounded-full text-xs font-bold ${m.bg} ${m.text}">🏥 ${m.label}</span>
                    <span class="px-3 py-1 rounded-full text-xs font-bold ${stCfg.badge}">${stCfg.label}</span>
                    <span class="text-xs text-gray-500 flex items-center gap-1">⏱ ${elapsed} · ${dateStr}</span>
                </div>
                <div class="grid grid-cols-2 gap-3 text-sm">
                    <div><span class="text-gray-400 text-[10px] uppercase font-bold block mb-0.5">Tipo</span>
                         <span class="font-medium">${req.type === 'internamento' ? '🛏️ Internamento' : '🔗 Referência'}</span></div>
                    <div><span class="text-gray-400 text-[10px] uppercase font-bold block mb-0.5">Especialidade</span>
                         <span class="font-medium">${req.specialty || '-'}</span></div>
                    <div><span class="text-gray-400 text-[10px] uppercase font-bold block mb-0.5">CID-10</span>
                         <span class="font-mono text-blue-700">${req.cid || '-'}</span></div>
                    <div><span class="text-gray-400 text-[10px] uppercase font-bold block mb-0.5">Unidade Destino</span>
                         <span class="font-medium">${req.targetFacility || '-'}</span></div>
                    <div><span class="text-gray-400 text-[10px] uppercase font-bold block mb-0.5">Solicitante</span>
                         <span class="font-medium">${req.requestedByName || '-'}</span></div>
                    <div><span class="text-gray-400 text-[10px] uppercase font-bold block mb-0.5">Prioridade</span>
                         <span class="font-medium">${m.label}</span></div>
                </div>
                ${closedHtml}
                ${req.internalObs ? `
                <div class="bg-amber-50 border border-amber-200 rounded-xl p-3">
                    <span class="text-amber-700 text-[10px] uppercase font-bold block mb-1">📝 Observações Internas</span>
                    <p class="text-sm text-amber-800 leading-relaxed" style="white-space:pre-wrap">${req.internalObs}</p>
                </div>` : ''}
                ${req.justification ? `
                <div>
                    <span class="text-gray-400 text-[10px] uppercase font-bold block mb-1">Justificativa Clínica</span>
                    <p class="text-sm text-gray-700 bg-gray-50 rounded-xl p-3 border leading-relaxed" style="white-space:pre-wrap">${req.justification}</p>
                </div>` : ''}
                ${req.doctorNotesSummary?.assessment ? `
                <div>
                    <span class="text-gray-400 text-[10px] uppercase font-bold block mb-1">Avaliação / Conduta</span>
                    <p class="text-sm text-gray-700 bg-gray-50 rounded-xl p-3 border leading-relaxed" style="white-space:pre-wrap">${req.doctorNotesSummary.assessment}</p>
                </div>` : ''}
                ${(req.doctorNotesSummary?.subjectiveText || req.doctorNotesSummary?.objectiveText) ? `
                <div>
                    <span class="text-gray-400 text-[10px] uppercase font-bold block mb-1">Resumo SOAP</span>
                    <div class="text-xs text-gray-600 bg-gray-50 rounded-xl p-3 border space-y-1 leading-relaxed">
                        ${req.doctorNotesSummary?.subjectiveText ? `<p style="white-space:pre-wrap"><strong>S:</strong> ${req.doctorNotesSummary.subjectiveText}</p>` : ''}
                        ${req.doctorNotesSummary?.objectiveText  ? `<p style="white-space:pre-wrap"><strong>O:</strong> ${req.doctorNotesSummary.objectiveText}</p>` : ''}
                    </div>
                </div>` : ''}
                ${timelineHtml}
                ${!isArchived ? `
                <!-- Ações -->
                <div class="border-t pt-3 space-y-3">
                    ${confirmNursingBtn ? `<div>${confirmNursingBtn}</div>` : ''}
                    <div>
                        <p class="text-xs font-bold text-gray-500 uppercase mb-2">Mover para:</p>
                        <div class="flex gap-2 flex-wrap">
                            ${others.map(([s, cfg]) => `
                                <button onclick="document.getElementById('reg-detail-modal')?.remove(); window._regUpdateStatus('${req.id}','${s}')"
                                    class="text-xs px-3 py-1.5 rounded-lg ${cfg.badge} font-bold hover:opacity-75 transition">
                                    → ${cfg.label}
                                </button>`).join('')}
                        </div>
                    </div>
                    <div class="flex gap-2 pt-1 border-t">
                        <button onclick="document.getElementById('reg-detail-modal')?.remove(); window._regArchive('${req.id}','concluido')"
                            class="flex-1 text-xs px-3 py-2 bg-emerald-100 text-emerald-700 hover:bg-emerald-200 font-bold rounded-lg transition">
                            ✅ Concluir e Arquivar
                        </button>
                        <button onclick="document.getElementById('reg-detail-modal')?.remove(); window._regArchive('${req.id}','cancelado')"
                            class="flex-1 text-xs px-3 py-2 bg-red-100 text-red-600 hover:bg-red-200 font-bold rounded-lg transition">
                            ❌ Cancelar e Arquivar
                        </button>
                    </div>
                </div>` : ''}
            </div>
        </div>`;

    document.body.appendChild(modal);
    modal.addEventListener('click', e => { if (e.target === modal) modal.remove(); });
}

// ── Timeline de Eventos (Stepper) ─────────────────────────────────────────────

function _buildTimeline(histArr) {
    if (!histArr || histArr.length === 0) return '';

    const nodes = histArr.map((entry, idx) => {
        const statusKey = entry.status || entry.to || 'pendente';
        const iconCfg   = STATUS_ICONS[statusKey] || STATUS_ICONS['pendente'];
        const label     = entry.label || ALL_STATUS[statusKey]?.label || statusKey;
        const isLast    = idx === histArr.length - 1;

        let tStr = '-';
        if (entry.ts) {
            const d = new Date(entry.ts);
            tStr = d.toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
        }

        return `
        <div class="relative flex items-start gap-3 pl-10 ${isLast ? '' : 'pb-5'}">
            <!-- Linha vertical (não no último) -->
            ${!isLast ? `<div class="absolute left-[15px] top-8 bottom-0 w-0.5 bg-gray-200"></div>` : ''}
            <!-- Nó ícone -->
            <div class="absolute left-0 w-8 h-8 rounded-full flex items-center justify-center text-base
                        ring-2 ${iconCfg.ring} ${iconCfg.bg} ${iconCfg.text} shadow-sm shrink-0 select-none">
                ${iconCfg.icon}
            </div>
            <!-- Conteúdo -->
            <div class="flex-1 min-w-0 pt-0.5">
                <div class="flex items-center gap-2 flex-wrap">
                    <span class="font-bold text-sm text-gray-800">${label}</span>
                    <span class="text-[10px] text-gray-400 font-mono">${tStr}</span>
                </div>
                ${entry.userName ? `<div class="text-xs text-gray-500 mt-0.5">👤 ${entry.userName}</div>` : ''}
                ${entry.note ? `<div class="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-2 py-1 mt-1 italic">📝 ${entry.note}</div>` : ''}
            </div>
        </div>`;
    }).join('');

    return `
    <div>
        <span class="text-gray-400 text-[10px] uppercase font-bold block mb-3">🕓 Timeline de Eventos</span>
        <div class="relative">${nodes}</div>
    </div>`;
}

function _calcSLA(requestedAt, closedAt) {
    const start = _tsToDate(requestedAt);
    const end   = _tsToDate(closedAt);
    if (!start || !end) return null;
    const mins = Math.round((end - start) / 60000);
    if (mins < 60) return `${mins} min`;
    const hours = Math.floor(mins / 60);
    if (hours < 24) return `${hours}h ${mins % 60}min`;
    return `${Math.floor(hours / 24)}d ${hours % 24}h ${mins % 60}min`;
}

// ── Modal nota rápida ─────────────────────────────────────────────────────────

function _noteModal(title, infoHtml, onConfirm) {
    document.getElementById('reg-note-modal')?.remove();
    const m = document.createElement('div');
    m.id        = 'reg-note-modal';
    m.className = 'fixed inset-0 z-[60] flex items-center justify-center bg-black/60 p-4';
    m.innerHTML = `
        <div class="bg-white rounded-2xl shadow-2xl w-full max-w-sm p-6">
            <h4 class="text-base font-bold text-gray-800 mb-1">${title}</h4>
            <div class="mb-3">${infoHtml}</div>
            <label class="text-xs font-bold text-gray-500 uppercase block mb-1">📝 Nota rápida <span class="font-normal text-gray-400">(opcional)</span></label>
            <textarea id="reg-note-input" rows="2" placeholder="Protocolo, observação, motivo..."
                class="w-full border border-gray-300 rounded-lg p-2 text-sm outline-none focus:ring-2 focus:ring-purple-400 resize-none mb-4"></textarea>
            <div class="flex gap-3 justify-end">
                <button onclick="document.getElementById('reg-note-modal').remove()"
                    class="px-4 py-2 border border-gray-300 rounded-lg text-sm text-gray-600 hover:bg-gray-50 font-bold transition">
                    Cancelar
                </button>
                <button id="reg-note-ok"
                    class="px-4 py-2 bg-purple-600 hover:bg-purple-700 text-white rounded-lg text-sm font-bold transition shadow-sm">
                    Confirmar
                </button>
            </div>
        </div>`;
    document.body.appendChild(m);
    m.querySelector('#reg-note-ok').addEventListener('click', () => {
        const note = m.querySelector('#reg-note-input')?.value?.trim() || '';
        m.remove();
        onConfirm(note);
    });
    m.addEventListener('click', e => { if (e.target === m) m.remove(); });
    setTimeout(() => m.querySelector('#reg-note-input')?.focus(), 80);
}

// ── Modal de confirmação inline ───────────────────────────────────────────────

function _confirmModal(title, bodyHtml, onConfirm) {
    document.getElementById('reg-confirm-modal')?.remove();
    const m = document.createElement('div');
    m.id        = 'reg-confirm-modal';
    m.className = 'fixed inset-0 z-[60] flex items-center justify-center bg-black/60 p-4';
    m.innerHTML = `
        <div class="bg-white rounded-2xl shadow-2xl w-full max-w-sm p-6">
            <h4 class="text-base font-bold text-gray-800 mb-2">${title}</h4>
            <div class="text-sm text-gray-600 mb-5">${bodyHtml}</div>
            <div class="flex gap-3 justify-end">
                <button onclick="document.getElementById('reg-confirm-modal').remove()"
                    class="px-4 py-2 border border-gray-300 rounded-lg text-sm text-gray-600 hover:bg-gray-50 font-bold transition">
                    Cancelar
                </button>
                <button id="reg-confirm-ok"
                    class="px-4 py-2 bg-purple-600 hover:bg-purple-700 text-white rounded-lg text-sm font-bold transition shadow-sm">
                    Confirmar
                </button>
            </div>
        </div>`;
    document.body.appendChild(m);
    m.querySelector('#reg-confirm-ok').addEventListener('click', () => {
        m.remove();
        onConfirm();
    });
    m.addEventListener('click', e => { if (e.target === m) m.remove(); });
}

// ─── Utilitários ───────────────────────────────────────────────────────────────

function _elapsedStr(ts) {
    if (!ts) return '-';
    const date = ts.toDate?.() ?? (ts.seconds ? new Date(ts.seconds * 1000) : null);
    if (!date) return '-';
    const mins = Math.floor((Date.now() - date.getTime()) / 60000);
    if (mins < 60)  return `${mins}min`;
    const hours = Math.floor(mins / 60);
    if (hours < 24) return `${hours}h ${mins % 60}m`;
    return `${Math.floor(hours / 24)}d ${hours % 24}h`;
}

function _tsToDate(ts) {
    if (!ts) return null;
    return ts.toDate?.() ?? (ts.seconds ? new Date(ts.seconds * 1000) : null);
}

function _tsToDateStr(ts) {
    const d = _tsToDate(ts);
    if (!d) return '-';
    return d.toLocaleDateString('pt-BR') + ' ' + d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
}
