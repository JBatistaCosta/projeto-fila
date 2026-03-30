// src/ui/FinishedAttendancesModal.js
import { db, state } from '../core/firebaseConfig.js';
import { collection, query, where, orderBy, limit, getDocs, startAfter } from 'https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js';

export const FinishedAttendancesModal = {
    pageSize: 10,
    lastVisible: null,
    patients: [],
    currentPage: 1,

    init() {
        if (!document.getElementById('finished-attendances-modal')) {
            const html = `
                <div id="finished-attendances-modal" class="hidden fixed inset-0 bg-gray-900 bg-opacity-50 z-[100] flex items-center justify-center p-4">
                    <div class="bg-white rounded-xl shadow-2xl w-full max-w-5xl flex flex-col max-h-[90vh]">
                        <!-- Header -->
                        <div class="flex items-center justify-between p-4 border-b">
                            <h2 class="text-lg font-bold text-gray-800 flex items-center gap-2">
                                📋 Atendimentos Finalizados
                            </h2>
                            <button onclick="window.FinishedAttendancesModal.closeModal()" class="text-gray-400 hover:text-red-500 transition">
                                <svg class="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"></path></svg>
                            </button>
                        </div>
                        
                        <!-- Actions & Filters -->
                        <div class="p-4 bg-gray-50 border-b flex flex-col sm:flex-row gap-4 items-end justify-between">
                            <div>
                                <label class="block text-xs font-bold text-gray-500 mb-1">Filtrar por Data de Chegada</label>
                                <div class="flex items-center gap-2">
                                    <input type="date" id="fam-filter-date" class="border border-gray-300 rounded-lg p-2 text-sm outline-none focus:ring-2 focus:ring-blue-500">
                                    <button onclick="window.FinishedAttendancesModal.loadData(true)" class="bg-blue-600 hover:bg-blue-700 text-white font-bold py-2 px-4 rounded-lg text-sm transition shadow-sm">
                                        Aplicar
                                    </button>
                                </div>
                            </div>
                            <div class="text-xs text-gray-500">
                                Exibindo resultados paginados.
                            </div>
                        </div>

                        <!-- Table Area -->
                        <div class="flex-1 overflow-auto p-4 relative min-h-[300px]">
                            <table class="w-full text-left text-sm whitespace-nowrap">
                                <thead class="text-xs uppercase bg-gray-100 text-gray-500 sticky top-0 shadow-sm">
                                    <tr>
                                        <th class="py-2.5 px-3">Chegada</th>
                                        <th class="py-2.5 px-3">Nome / Idade</th>
                                        <th class="py-2.5 px-3">Médico</th>
                                        <th class="py-2.5 px-3 text-center">Fim</th>
                                        <th class="py-2.5 px-3 text-right">Ações</th>
                                    </tr>
                                </thead>
                                <tbody id="fam-table-body" class="divide-y divide-gray-100">
                                    <!-- Dynamic rows -->
                                    <tr><td colspan="5" class="text-center py-10 text-gray-400">Clique em Aplicar para buscar os atendimentos.</td></tr>
                                </tbody>
                            </table>
                            
                            <!-- Internal Loader -->
                            <div id="fam-loader" class="hidden absolute inset-0 bg-white bg-opacity-70 flex items-center justify-center z-10">
                                <svg class="animate-spin h-8 w-8 text-blue-500" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24"><circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle><path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z"></path></svg>
                            </div>
                        </div>

                        <!-- Footer Pagination -->
                        <div class="p-4 border-t bg-gray-50 flex items-center justify-between">
                            <div class="text-sm border py-1.5 px-3 bg-white rounded text-gray-600 font-mono" id="fam-page-indicator">Página 1</div>
                            <div class="flex gap-2">
                                <button onclick="window.FinishedAttendancesModal.prevPage()" id="fam-btn-prev" class="px-4 py-2 border bg-white rounded-lg hover:bg-gray-100 disabled:opacity-50 text-sm font-medium transition" disabled>◀ Anterior (Local)</button>
                                <button onclick="window.FinishedAttendancesModal.loadData(false)" id="fam-btn-next" class="px-4 py-2 bg-blue-50 text-blue-700 border border-blue-200 rounded-lg hover:bg-blue-100 disabled:opacity-50 text-sm font-medium transition" disabled>Próximos ▶</button>
                            </div>
                        </div>
                    </div>
                </div>
            `;
            document.body.insertAdjacentHTML('beforeend', html);
            
            // Set today's date by default
            document.getElementById('fam-filter-date').value = new Date().toLocaleDateString('en-CA'); // YYYY-MM-DD local format
        }
    },

    openModal() {
        this.init();
        document.getElementById('finished-attendances-modal').classList.remove('hidden');
        if (this.patients.length === 0) {
            this.loadData(true);
        }
    },

    closeModal() {
        document.getElementById('finished-attendances-modal').classList.add('hidden');
    },

    async loadData(isReset = false) {
        if (!state.institutionId) {
            if(window.Toast) window.Toast.error("Instituição inválida.");
            return;
        }

        const loader = document.getElementById('fam-loader');
        loader.classList.remove('hidden');

        try {
            if (isReset) {
                this.lastVisible = null;
                this.patients = [];
                this.currentPage = 1;
                document.getElementById('fam-btn-prev').disabled = true;
            }

            const instId = state.institutionId || localStorage.getItem('institutionId');
            const patientsRef = collection(db, `institutions/${instId}/patients`);
            
            // Extract selected date
            const dateVal = document.getElementById('fam-filter-date').value;
            let start, end;
            if (dateVal) {
                const parts = dateVal.split('-');
                start = new Date(parts[0], parts[1] - 1, parts[2], 0, 0, 0);
                end = new Date(parts[0], parts[1] - 1, parts[2], 23, 59, 59);
            } else {
                start = new Date(); start.setHours(0,0,0,0);
                end = new Date(); end.setHours(23,59,59,999);
            }

            let q = query(
                patientsRef,
                where('status', '==', 'finalizado'),
                where('receptionTimestamp', '>=', start),
                where('receptionTimestamp', '<=', end),
                orderBy('receptionTimestamp', 'desc'),
                limit(this.pageSize)
            );

            if (this.lastVisible && !isReset) {
                q = query(q, startAfter(this.lastVisible));
            }

            const snapshot = await getDocs(q);
            
            if (snapshot.empty) {
                document.getElementById('fam-btn-next').disabled = true;
                if (isReset) {
                    this.renderPage([]);
                }
            } else {
                this.lastVisible = snapshot.docs[snapshot.docs.length - 1];
                const newDocs = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
                
                // Locally append
                if (isReset) {
                    this.patients = newDocs;
                } else {
                    this.patients = [...this.patients, ...newDocs];
                    this.currentPage++;
                }

                // Next Btn Check
                document.getElementById('fam-btn-next').disabled = snapshot.docs.length < this.pageSize;
                
                this.updatePaginationUI();
                this.renderPage(this.getCurrentPageData());
            }

            // Also cache them temporarily in main state so print FICHA works if needed
            if (!state.patients) state.patients = [];
            this.patients.forEach(p => {
                if (!state.patients.find(exist => exist.id === p.id)) {
                    state.patients.push(p);
                }
            });

        } catch (e) {
            console.error("Erro ao carregar Atendimentos Finalizados:", e);
            if(window.Toast) window.Toast.error("Erro ao carregar atendimentos.");
        } finally {
            loader.classList.add('hidden');
        }
    },

    getCurrentPageData() {
        const startIndex = (this.currentPage - 1) * this.pageSize;
        return this.patients.slice(startIndex, startIndex + this.pageSize);
    },

    prevPage() {
        if (this.currentPage > 1) {
            this.currentPage--;
            this.updatePaginationUI();
            this.renderPage(this.getCurrentPageData());
        }
    },

    updatePaginationUI() {
        document.getElementById('fam-page-indicator').textContent = `Página ${this.currentPage} (Totais: ${this.patients.length})`;
        document.getElementById('fam-btn-prev').disabled = this.currentPage === 1;
        // fam-btn-next is handled during firebase fetch
    },

    formatTimeOnly(timestamp) {
        if (!timestamp || !timestamp.seconds) return '--:--';
        return new Date(timestamp.seconds * 1000).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    },

    renderPage(list) {
        const tbody = document.getElementById('fam-table-body');
        if (!list || list.length === 0) {
            tbody.innerHTML = '<tr><td colspan="5" class="text-center py-10 text-gray-400">Nenhum atendimento finalizado encontrado nesta data.</td></tr>';
            return;
        }

        tbody.innerHTML = list.map(p => {
            const arrTime = this.formatTimeOnly(p.receptionTimestamp);
            const finTime = this.formatTimeOnly(p.doctorNotes?.finishedAt || p.finishedAt);
            const doctorName = p.doctorNotes?.attendedBy || p.attendedBy || 'Não Registrado';

            return `
                <tr class="hover:bg-blue-50/30 transition-colors">
                    <td class="py-3 px-3">
                        <span class="inline-block bg-gray-100 text-gray-600 px-2 py-0.5 rounded text-xs font-mono font-bold">${arrTime}</span>
                    </td>
                    <td class="py-3 px-3">
                        <div class="font-bold text-gray-800">${p.name}</div>
                        <div class="text-[10px] text-gray-500">${p.age || '--'} • Prontuário: ${p.prontuario || p.id.substring(0,6)}</div>
                    </td>
                    <td class="py-3 px-3 text-sm text-gray-600 truncate max-w-xs" title="${doctorName}">${doctorName}</td>
                    <td class="py-3 px-3 text-center">
                        <span class="inline-block bg-blue-50 border border-blue-200 text-blue-700 px-2 py-0.5 rounded text-xs font-mono font-bold">${finTime}</span>
                    </td>
                    <td class="py-3 px-3 text-right">
                        <button data-action="print-ficha" data-id="${p.id}" class="inline-flex items-center gap-1 p-1.5 px-3 bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200 border border-gray-300 text-xs font-bold transition shadow-sm" title="Reimprimir Ficha de Atendimento">
                            📄 Ficha
                        </button>
                    </td>
                </tr>
            `;
        }).join('');
    }
};

window.FinishedAttendancesModal = FinishedAttendancesModal;
