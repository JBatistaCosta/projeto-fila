// src/ui/FinishedAttendancesModal.js
import { db, state } from '../core/firebaseConfig.js';
import { collection, query, where, orderBy, limit, getDocs, startAfter } from 'https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js';
import { PatientTimeline } from './PatientTimeline.js';

// Rótulos amigáveis + cor do badge para a coluna "Situação".
// Fonte de verdade: patientStatusEngine.STATUS (slugs em pt-BR).
const STATUS_BADGES = {
    'atendido':                  { label: 'Alta',           cls: 'bg-green-100 text-green-800 border-green-300' },
    'atendido-rx':               { label: 'Alta (RX)',      cls: 'bg-teal-100 text-teal-800 border-teal-300' },
    'internado':                 { label: 'Internado',      cls: 'bg-indigo-100 text-indigo-800 border-indigo-300' },
    'alta-enfermaria':           { label: 'Alta Enferm.',   cls: 'bg-emerald-100 text-emerald-800 border-emerald-300' },
    'alta-internamento':         { label: 'Alta Intern.',   cls: 'bg-emerald-100 text-emerald-800 border-emerald-300' },
    'evadido':                   { label: 'Evasão',         cls: 'bg-red-100 text-red-800 border-red-300' },
    'cancelado-usuario':         { label: 'Cancelado',      cls: 'bg-gray-100 text-gray-700 border-gray-300' },
    'nao-compareceu-triagem':    { label: 'NC Triagem',     cls: 'bg-amber-100 text-amber-800 border-amber-300' },
    'nao-compareceu-medico':     { label: 'NC Médico',      cls: 'bg-amber-100 text-amber-800 border-amber-300' },
    'nao-compareceu-rx':         { label: 'NC RX',          cls: 'bg-amber-100 text-amber-800 border-amber-300' },
};
function statusBadgeHtml(status) {
    const m = STATUS_BADGES[status] || { label: status || '—', cls: 'bg-gray-100 text-gray-600 border-gray-300' };
    return `<span class="text-[10px] font-bold px-2 py-0.5 rounded-full border ${m.cls} whitespace-nowrap">${m.label}</span>`;
}

const FETCH_SIZE = 50;   // busca do Firebase por lote
const PAGE_SIZE  = 12;   // linhas exibidas por página (janelamento)

export const FinishedAttendancesModal = {
    lastVisible: null,
    allPatients: [],      // todos os registros carregados (até agora)
    filtered: [],         // subconjunto após filtro de nome/data
    currentPage: 1,
    hasMore: true,        // ainda há registros no Firebase para buscar

    _modalId: 'finished-attendances-modal',
    _timelineInstance: null,
    _timelinePatientId: null,

    init() {
        if (document.getElementById(this._modalId)) return;
        const html = `
            <div id="${this._modalId}" class="hidden fixed inset-0 bg-gray-900/60 z-[100] flex items-center justify-center p-4">
                <div class="bg-white rounded-xl shadow-2xl w-full max-w-5xl flex flex-col max-h-[92vh]">

                    <!-- Header -->
                    <div class="flex items-center justify-between px-5 py-3 border-b bg-gradient-to-r from-indigo-600 to-violet-600 rounded-t-xl">
                        <h2 class="text-base font-bold text-white flex items-center gap-2">
                            📋 Atendimentos Finalizados
                        </h2>
                        <button onclick="window.FinishedAttendancesModal.closeModal()"
                            class="text-white/70 hover:text-white transition text-xl leading-none font-bold">✕</button>
                    </div>

                    <!-- Filtros -->
                    <div class="px-4 py-3 bg-gray-50 border-b flex flex-col sm:flex-row gap-3 items-end">
                        <div class="flex flex-col gap-0.5">
                            <label class="text-[10px] font-bold text-gray-500 uppercase tracking-wide">Data de Finalização</label>
                            <input type="date" id="fam-filter-date"
                                class="border border-gray-300 rounded-lg px-2.5 py-1.5 text-sm outline-none focus:ring-2 focus:ring-indigo-400">
                        </div>
                        <div class="flex flex-col gap-0.5 flex-1 min-w-[180px]">
                            <label class="text-[10px] font-bold text-gray-500 uppercase tracking-wide">Buscar por Nome</label>
                            <input type="text" id="fam-search-name" placeholder="Nome do paciente..."
                                oninput="window.FinishedAttendancesModal._applyFilter()"
                                class="border border-gray-300 rounded-lg px-2.5 py-1.5 text-sm outline-none focus:ring-2 focus:ring-indigo-400 w-full">
                        </div>
                        <button onclick="window.FinishedAttendancesModal.loadData(true)"
                            class="bg-indigo-600 hover:bg-indigo-700 text-white font-bold py-1.5 px-5 rounded-lg text-sm transition shadow-sm whitespace-nowrap">
                            🔍 Buscar
                        </button>
                        <button onclick="window.FinishedAttendancesModal._loadMore()"
                            id="fam-btn-load-more"
                            class="hidden border border-gray-300 bg-white hover:bg-gray-50 text-gray-700 font-bold py-1.5 px-4 rounded-lg text-sm transition shadow-sm whitespace-nowrap">
                            ⬇ Carregar mais
                        </button>
                    </div>

                    <!-- Tabela -->
                    <div class="flex-1 overflow-auto relative min-h-[200px]">
                        <table class="w-full text-left text-sm whitespace-nowrap">
                            <thead class="text-[10px] uppercase bg-gray-100 text-gray-500 sticky top-0 shadow-sm z-10">
                                <tr>
                                    <th class="py-2 px-3">Chegada</th>
                                    <th class="py-2 px-3">Paciente</th>
                                    <th class="py-2 px-3">Médico</th>
                                    <th class="py-2 px-3 text-center">Fim</th>
                                    <th class="py-2 px-3 text-center">Situação</th>
                                    <th class="py-2 px-3 text-center">Risco</th>
                                    <th class="py-2 px-3 text-right">Ações</th>
                                </tr>
                            </thead>
                            <tbody id="fam-table-body" class="divide-y divide-gray-100">
                                <tr><td colspan="7" class="text-center py-12 text-gray-400 text-sm">
                                    Selecione uma data e clique em Buscar.
                                </td></tr>
                            </tbody>
                        </table>

                        <!-- Loader overlay -->
                        <div id="fam-loader" class="hidden absolute inset-0 bg-white/70 flex items-center justify-center z-20">
                            <svg class="animate-spin h-8 w-8 text-indigo-500" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                                <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
                                <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z"></path>
                            </svg>
                        </div>
                    </div>

                    <!-- Prontuário / Timeline drawer (hidden until a patient is selected) -->
                    <div id="fam-timeline-drawer" class="hidden border-t bg-white flex flex-col" style="height:360px;">
                        <div class="flex items-center justify-between px-4 py-2 bg-violet-50 border-b border-violet-100 shrink-0">
                            <span id="fam-timeline-title" class="text-xs font-bold text-violet-800">🕐 Linha do Tempo</span>
                            <button onclick="window.FinishedAttendancesModal.closeTimeline()"
                                class="text-violet-400 hover:text-violet-700 text-sm font-bold px-2 py-0.5 hover:bg-violet-100 rounded transition">✕</button>
                        </div>
                        <div id="fam-timeline-container" class="flex-1 overflow-y-auto"></div>
                    </div>

                    <!-- Footer paginacao -->
                    <div class="px-4 py-2.5 border-t bg-gray-50 flex items-center justify-between gap-3 rounded-b-xl">
                        <div class="text-xs text-gray-500" id="fam-page-indicator">—</div>
                        <div class="flex gap-2">
                            <button onclick="window.FinishedAttendancesModal.prevPage()" id="fam-btn-prev"
                                class="px-3 py-1.5 border bg-white rounded-lg hover:bg-gray-100 text-sm font-medium transition disabled:opacity-40" disabled>
                                ◀ Anterior
                            </button>
                            <button onclick="window.FinishedAttendancesModal.nextPage()" id="fam-btn-next"
                                class="px-3 py-1.5 border bg-white rounded-lg hover:bg-gray-100 text-sm font-medium transition disabled:opacity-40" disabled>
                                Proxima ▶
                            </button>
                        </div>
                    </div>
                </div>
            </div>
        `;
        document.body.insertAdjacentHTML('beforeend', html);
        const todayEl = document.getElementById('fam-filter-date');
        if (todayEl) todayEl.value = new Date().toLocaleDateString('en-CA');
    },

    openModal() {
        this.init();
        document.getElementById(this._modalId).classList.remove('hidden');
        if (this.allPatients.length === 0) {
            this.loadData(true);
        }
    },

    closeModal() {
        const el = document.getElementById(this._modalId);
        if (el) el.classList.add('hidden');
    },

    async loadData(isReset = false) {
        if (!state.establishmentId) {
            if (window.Toast) window.Toast.error('Instituicao invalida.');
            return;
        }
        const loader = document.getElementById('fam-loader');
        if (loader) loader.classList.remove('hidden');

        try {
            if (isReset) {
                this.lastVisible = null;
                this.allPatients = [];
                this.hasMore = true;
                this.currentPage = 1;
            }

            const instId = state.establishmentId || localStorage.getItem('institutionId');
            const archiveRef = collection(db, `institutions/${instId}/atendimentos_historico`);

            const dateVal = document.getElementById('fam-filter-date')?.value;
            let start, end;
            if (dateVal) {
                const [y, m, d] = dateVal.split('-').map(Number);
                start = new Date(y, m - 1, d, 0, 0, 0, 0);
                end   = new Date(y, m - 1, d, 23, 59, 59, 999);
            } else {
                start = new Date(); start.setHours(0, 0, 0, 0);
                end   = new Date(); end.setHours(23, 59, 59, 999);
            }

            // atendimentos_historico é indexado por finishTimestamp (setado no
            // executeTransition quando o paciente atinge status terminal).
            // receptionTimestamp NÃO é copiado para o arquivo, então filtrar
            // por ele resulta em 0 docs.
            let q = query(
                archiveRef,
                where('finishTimestamp', '>=', start),
                where('finishTimestamp', '<=', end),
                orderBy('finishTimestamp', 'desc'),
                limit(FETCH_SIZE)
            );
            if (this.lastVisible && !isReset) {
                q = query(q, startAfter(this.lastVisible));
            }

            const snapshot = await getDocs(q);
            const newDocs = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
            this.allPatients = isReset ? newDocs : [...this.allPatients, ...newDocs];
            this.lastVisible = snapshot.docs.length > 0 ? snapshot.docs[snapshot.docs.length - 1] : this.lastVisible;
            this.hasMore = snapshot.docs.length === FETCH_SIZE;

            // Cache no state.patients para que handlePrintPatientSheetPro encontre o paciente
            if (!state.patients) state.patients = [];
            newDocs.forEach(p => {
                if (!state.patients.find(e => e.id === p.id)) state.patients.push(p);
            });

            this._applyFilter();

            const btnMore = document.getElementById('fam-btn-load-more');
            if (btnMore) btnMore.classList.toggle('hidden', !this.hasMore);

        } catch (e) {
            console.error('Erro ao carregar Atendimentos Finalizados:', e);
            if (window.Toast) window.Toast.error('Erro ao carregar atendimentos.');
        } finally {
            if (loader) loader.classList.add('hidden');
        }
    },

    async _loadMore() {
        if (!this.hasMore) return;
        await this.loadData(false);
    },

    _applyFilter() {
        const term = (document.getElementById('fam-search-name')?.value || '').trim().toLowerCase();
        this.filtered = term
            ? this.allPatients.filter(p => (p.name || p.nomeCompleto || '').toLowerCase().includes(term))
            : [...this.allPatients];
        this.currentPage = 1;
        this._render();
    },

    totalPages() {
        return Math.max(1, Math.ceil(this.filtered.length / PAGE_SIZE));
    },

    prevPage() {
        if (this.currentPage > 1) { this.currentPage--; this._render(); }
    },

    nextPage() {
        if (this.currentPage < this.totalPages()) { this.currentPage++; this._render(); }
    },

    _ts(ts) {
        if (!ts) return '--:--';
        const d = ts.seconds ? new Date(ts.seconds * 1000) : new Date(ts);
        return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    },

    _riskBadge(priority) {
        const map = {
            1: ['EMERGENCIA',  'bg-red-600 text-white'],
            2: ['M.URGENTE',   'bg-orange-500 text-white'],
            3: ['URGENTE',     'bg-yellow-400 text-gray-900'],
            4: ['P.URGENTE',   'bg-green-500 text-white'],
            5: ['N.URGENTE',   'bg-blue-500 text-white'],
            6: ['ELETIVO',     'bg-gray-300 text-gray-800'],
        };
        const [label, cls] = map[priority] || ['—', 'bg-gray-100 text-gray-500'];
        return `<span class="text-[9px] font-bold px-1.5 py-0.5 rounded ${cls}">${label}</span>`;
    },

    _render() {
        const tbody = document.getElementById('fam-table-body');
        if (!tbody) return;

        const start = (this.currentPage - 1) * PAGE_SIZE;
        const page  = this.filtered.slice(start, start + PAGE_SIZE);

        if (page.length === 0) {
            tbody.innerHTML = `<tr><td colspan="7" class="text-center py-12 text-gray-400 text-sm">
                ${this.allPatients.length === 0
                    ? 'Nenhum atendimento finalizado encontrado nesta data.'
                    : 'Nenhum resultado para a busca.'}
            </td></tr>`;
        } else {
            tbody.innerHTML = page.map(p => {
                const arrTime  = this._ts(p.receptionTimestamp);
                const finTime  = this._ts(p.finishTimestamp || p.doctorNotes?.finishedAt || p.finishedAt);
                const doctor   = p.doctorNotes?.attendedByName || p.doctorNotes?.attendedBy || p.attendedByName || p.attendedBy || '—';
                const diagLine = (p.doctorNotes?.diagnoses || []).slice(0, 1).map(d => d.code || '').join('') || '';
                const statusHtml = statusBadgeHtml(p.status);

                return `
                    <tr class="hover:bg-indigo-50/30 transition-colors text-xs">
                        <td class="py-2.5 px-3">
                            <span class="font-mono font-bold bg-gray-100 text-gray-700 px-1.5 py-0.5 rounded">${arrTime}</span>
                        </td>
                        <td class="py-2.5 px-3">
                            <div class="font-bold text-gray-800 text-sm">${p.name || p.nomeCompleto || '—'}</div>
                            <div class="text-gray-400 text-[10px]">${p.age || '--'} a.${diagLine ? ' · ' + diagLine : ''} · Pront: ${p.prontuario || p.id.substring(0, 6)}</div>
                        </td>
                        <td class="py-2.5 px-3 text-gray-600 max-w-[160px] truncate" title="${doctor}">${doctor}</td>
                        <td class="py-2.5 px-3 text-center">
                            <span class="font-mono font-bold bg-blue-50 border border-blue-200 text-blue-700 px-1.5 py-0.5 rounded">${finTime}</span>
                        </td>
                        <td class="py-2.5 px-3 text-center">${statusHtml}</td>
                        <td class="py-2.5 px-3 text-center">${this._riskBadge(p.priority)}</td>
                        <td class="py-2.5 px-3 text-right">
                            <div class="flex gap-1.5 justify-end">
                                <button onclick="window.FinishedAttendancesModal.openTimeline('${p.id}', '${(p.name || p.nomeCompleto || '').replace(/'/g, "\\'")}')"
                                    class="inline-flex items-center gap-1 px-2.5 py-1 bg-violet-50 text-violet-700 rounded-lg hover:bg-violet-100 border border-violet-200 text-[11px] font-bold transition"
                                    title="Ver Linha do Tempo do Atendimento">
                                    🕐 Prontuário
                                </button>
                                <button onclick="window.handlePrintPatientSheetPro('${p.id}')"
                                    class="inline-flex items-center gap-1 px-2.5 py-1 bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200 border border-gray-300 text-[11px] font-bold transition"
                                    title="Reimprimir Ficha">
                                    📄 Ficha
                                </button>
                            </div>
                        </td>
                    </tr>
                `;
            }).join('');
        }

        const indicator = document.getElementById('fam-page-indicator');
        if (indicator) {
            indicator.textContent = `Pag. ${this.currentPage} de ${this.totalPages()} · ${this.filtered.length} registro(s)${this.hasMore ? ' (parcial)' : ''}`;
        }
        const btnPrev = document.getElementById('fam-btn-prev');
        const btnNext = document.getElementById('fam-btn-next');
        if (btnPrev) btnPrev.disabled = this.currentPage <= 1;
        if (btnNext) btnNext.disabled = this.currentPage >= this.totalPages();
    },
    async openTimeline(patientId, patientName) {
        const drawer = document.getElementById('fam-timeline-drawer');
        const container = document.getElementById('fam-timeline-container');
        const title = document.getElementById('fam-timeline-title');
        if (!drawer || !container) return;

        // Unmount previous instance if switching patients
        if (this._timelineInstance && this._timelinePatientId !== patientId) {
            this._timelineInstance.unmount();
            this._timelineInstance = null;
        }

        if (title) title.textContent = `🕐 Linha do Tempo — ${patientName || patientId}`;

        drawer.classList.remove('hidden');
        drawer.scrollIntoView({ behavior: 'smooth', block: 'nearest' });

        if (this._timelinePatientId === patientId && this._timelineInstance) return; // already mounted

        const instId = state.establishmentId || localStorage.getItem('institutionId');
        const patientData = this.allPatients.find(p => p.id === patientId) || null;

        container.innerHTML = '';
        this._timelinePatientId = patientId;
        this._timelineInstance = new PatientTimeline();
        // archived=true: reads from atendimentos_historico care_timeline path
        await this._timelineInstance.mount(container, instId, patientId, patientData, true);
    },

    closeTimeline() {
        const drawer = document.getElementById('fam-timeline-drawer');
        if (drawer) drawer.classList.add('hidden');
        if (this._timelineInstance) {
            this._timelineInstance.unmount();
            this._timelineInstance = null;
        }
        this._timelinePatientId = null;
    },
};

window.FinishedAttendancesModal = FinishedAttendancesModal;
