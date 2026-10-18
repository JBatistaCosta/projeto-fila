// src/ui/PharmacyDashboard.js
// Dashboard da Farmácia Hospitalar — roteia para a aba inicial correta conforme
// as sub-permissões module_pharmacy_* do usuário logado.

import { state } from '../core/firebaseConfig.js';
import { initPharmacyModule } from '../modules/pharmacyModule.js';
import { fetchValidationQueue, validatePrescription, createIntervention } from '../services/pharmacyValidationService.js';
import {
    addControlledMovement, fetchControlledMovements,
    attachRunningBalance, calcBalanceMap,
    generateSngpcXml, saveSngpcRecord, fetchSngpcRecords,
} from '../services/pharmacyControlledService.js';
import {
    addStockEntry, fetchStock, fetchFefoLots,
    fetchLowStock, fetchExpiringStock,
    dispense, fetchDispensations,
    createPurchaseOrder, fetchPurchaseOrders, attendPurchaseOrder,
    fetchPharmacySectors,
} from '../services/pharmacyStockService.js';
import { searchMedications, detectSearchType, searchGlobalCatalog, loadActiveCatalog } from '../services/medicationSearchService.js';
import { genericizeResults } from '../utils/genericSearch.js';

// ── Definição dos módulos disponíveis por sub-permissão ───────────────────────
const PHARMACY_MODULES = [
    {
        id: 'validate',
        permission: 'module_pharmacy_validate',
        label: 'Validação Clínica',
        icon: 'shield-check',
        color: 'bg-blue-50 text-blue-600 border-blue-200',
        badge: 'bg-blue-100 text-blue-700',
        description: 'Fila de prescrições aguardando validação farmacêutica. Intervenções e alto risco.',
        tab: 'validation-queue',
        phase: 0,
    },
    {
        id: 'dispense',
        permission: 'module_pharmacy_dispense',
        label: 'Dispensação',
        icon: 'package-open',
        color: 'bg-emerald-50 text-emerald-600 border-emerald-200',
        badge: 'bg-emerald-100 text-emerald-700',
        description: 'Separação e entrega de doses por setor e horário de plantão.',
        tab: 'dispensation-queue',
        phase: 0,
    },
    {
        id: 'stock',
        permission: 'module_pharmacy_stock',
        label: 'Estoque',
        icon: 'warehouse',
        color: 'bg-violet-50 text-violet-600 border-violet-200',
        badge: 'bg-violet-100 text-violet-700',
        description: 'Inventário por lote e validade, recebimento de NF e pedidos ao almoxarifado.',
        tab: 'local-stock',
        phase: 0,
    },
    {
        id: 'controlled',
        permission: 'module_pharmacy_controlled',
        label: 'Controlados 344',
        icon: 'lock-keyhole',
        color: 'bg-amber-50 text-amber-700 border-amber-200',
        badge: 'bg-amber-100 text-amber-700',
        description: 'Livro digital de entorpecentes e psicotrópicos. Geração de balanço SNGPC.',
        tab: 'controlled',
        phase: 0,
    },
    {
        id: 'catalog',
        permission: 'module_pharmacy_stock',
        label: 'Catálogo de Medicamentos',
        icon: 'book-marked',
        color: 'bg-violet-50 text-violet-600 border-violet-200',
        badge: 'bg-violet-100 text-violet-700',
        description: 'Cadastro e edição de medicamentos da unidade. Dados clínicos, protocolos e classificações.',
        tab: 'catalog',
        phase: 0,
    },
];

// ── Render HTML do dashboard ──────────────────────────────────────────────────

export function renderPharmacyDashboard(permissions = {}) {
    const available = PHARMACY_MODULES.filter(m => permissions[m.permission] || permissions.module_pharmacy || permissions.is_sys_admin);

    if (available.length === 0) {
        return `
            <div class="flex flex-col items-center justify-center h-64 text-slate-400 gap-3">
                <i data-lucide="shield-off" class="w-10 h-10"></i>
                <p class="text-sm font-medium">Sem módulos de farmácia habilitados para o seu perfil.</p>
            </div>`;
    }

    const cards = available.map(m => {
        const isBuilt = m.phase === 0;
        return `
            <button
                data-pharmacy-module="${m.id}"
                onclick="window._pharmacyDashboard?.openModule('${m.id}')"
                class="group relative flex flex-col gap-3 bg-white border ${m.color} rounded-2xl p-5 text-left hover:shadow-lg transition-all duration-200 shadow-sm">
                <div class="flex items-start justify-between">
                    <div class="w-11 h-11 rounded-xl ${m.color} flex items-center justify-center">
                        <i data-lucide="${m.icon}" class="w-5 h-5"></i>
                    </div>
                    ${!isBuilt ? `<span class="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-400 border border-slate-200">Em breve</span>` : ''}
                </div>
                <div>
                    <p class="font-bold text-slate-800 text-sm leading-tight">${m.label}</p>
                    <p class="text-xs text-slate-500 mt-1 leading-relaxed">${m.description}</p>
                </div>
            </button>`;
    }).join('');

    return `
        <div class="animate-in fade-in duration-300 p-6 space-y-6">
            <div>
                <h3 class="text-base font-black text-slate-800">Módulos disponíveis</h3>
                <p class="text-xs text-slate-500 mt-0.5">Selecione um módulo para começar</p>
            </div>
            <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                ${cards}
            </div>
        </div>`;
}

// ── Classe controladora ───────────────────────────────────────────────────────

export class PharmacyDashboard {
    constructor() {
        this._activeModule = null;
        this._sectors      = null; // cache de hospital_locations com has_stock
        window._pharmacyDashboard = this;
    }

    /** Carrega (e cacheia) os setores com estoque configurados na unidade */
    async _loadSectors() {
        if (!this._sectors) {
            this._sectors = await fetchPharmacySectors(state.establishmentId).catch(() => []);
        }
        return this._sectors;
    }

    /** Gera HTML de <select> de setores para usar nos formulários */
    _sectorSelectHtml(id, cssClass = '') {
        const sectors = this._sectors || [];
        const defaultOpt = `<option value="central" data-name="Central">Central</option>`;
        const opts = sectors.length
            ? sectors.map(s => `<option value="${s.id}" data-name="${s.name}">${s.name}</option>`).join('')
            : defaultOpt;
        return `<select id="${id}" class="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-emerald-400 outline-none bg-white ${cssClass}">
            ${sectors.length ? opts : defaultOpt}
        </select>`;
    }

    /** Lê sectorId e sectorName de um <select> gerado por _sectorSelectHtml */
    _readSector(sel) {
        if (!sel) return { sectorId: 'central', sectorName: 'Central' };
        const opt = sel.options[sel.selectedIndex];
        return {
            sectorId:   sel.value || 'central',
            sectorName: opt?.dataset?.name || opt?.textContent?.trim() || 'Central',
        };
    }

    /** Chamado pelo main.js quando a view `pharmacy` é montada */
    init() {
        const p = state?.permissions || {};
        this._render(p);
    }

    /** Abre um módulo específico */
    openModule(moduleId) {
        const m = PHARMACY_MODULES.find(x => x.id === moduleId);
        if (!m) return;
        this._activeModule = moduleId;

        if (m.phase === 0) {
            if (moduleId === 'validate') {
                this._openValidationQueue();
            } else if (moduleId === 'controlled') {
                this._openControlledModule();
            } else if (moduleId === 'stock') {
                this._openStockModule();
            } else if (moduleId === 'catalog') {
                this._openCatalogModule();
            } else if (moduleId === 'dispense') {
                this._openDispenseModule();
            } else {
                this._showLegacyView(m.tab);
            }
        } else {
            const area = document.getElementById('pharmacy-content-area');
            if (area) {
                area.innerHTML = `
                    <div class="flex flex-col items-center justify-center h-64 text-slate-400 gap-3">
                        <i data-lucide="construction" class="w-10 h-10"></i>
                        <p class="text-sm font-semibold text-slate-600">${m.label}</p>
                        <p class="text-xs">Este módulo estará disponível em uma próxima versão.</p>
                        <button onclick="window._pharmacyDashboard?.backToDashboard()"
                            class="mt-2 text-xs font-bold px-4 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600 transition">
                            ← Voltar ao Dashboard
                        </button>
                    </div>`;
                if (window.lucide) window.lucide.createIcons();
            }
        }
    }

    async _openValidationQueue() {
        const area = document.getElementById('pharmacy-content-area');
        if (!area) return;

        area.innerHTML = `
            <div class="flex flex-col gap-4 p-4">
                <div class="flex items-center justify-between">
                    <div>
                        <h3 class="text-base font-black text-slate-800">Fila de Validação Clínica</h3>
                        <p class="text-xs text-slate-500">Prescrições com alto risco ou Lista 344 aguardando validação</p>
                    </div>
                    <button onclick="window._pharmacyDashboard?.backToDashboard()"
                        class="text-xs font-bold px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600 transition">
                        ← Módulos
                    </button>
                </div>
                <div id="validation-queue-list" class="space-y-3">
                    <div class="flex items-center gap-2 text-slate-400 py-8 justify-center">
                        <i data-lucide="loader-2" class="w-5 h-5 animate-spin"></i>
                        <span class="text-sm">Carregando fila...</span>
                    </div>
                </div>
            </div>`;
        if (window.lucide) window.lucide.createIcons();

        try {
            const queue = await fetchValidationQueue(state.establishmentId);
            this._renderValidationQueue(queue);
        } catch (err) {
            document.getElementById('validation-queue-list').innerHTML =
                `<p class="text-sm text-red-500 text-center py-4">Erro ao carregar fila: ${err.message}</p>`;
        }
    }

    _renderValidationQueue(queue) {
        const list = document.getElementById('validation-queue-list');
        if (!list) return;

        if (queue.length === 0) {
            list.innerHTML = `
                <div class="flex flex-col items-center justify-center py-16 text-slate-400 gap-3">
                    <i data-lucide="check-circle-2" class="w-10 h-10 text-emerald-400"></i>
                    <p class="text-sm font-semibold text-slate-600">Nenhuma prescrição pendente</p>
                    <p class="text-xs">Todas as prescrições com alto risco estão validadas.</p>
                </div>`;
            if (window.lucide) window.lucide.createIcons();
            return;
        }

        list.innerHTML = queue.map((entry, i) => {
            const { patientName, bed, presc, patientId, prescIndex } = entry;
            const items = presc.items || [];
            const highRiskItems = items.filter(it => it.is_high_alert || it.lista_344);
            const date = presc.createdAt ? new Date(presc.createdAt).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '';

            const itemsHtml = items.map(it => {
                const flags = [
                    it.is_high_alert ? `<span class="text-[9px] font-bold bg-rose-100 text-rose-700 px-1.5 py-0.5 rounded">ALTO RISCO</span>` : '',
                    it.lista_344     ? `<span class="text-[9px] font-bold bg-amber-100 text-amber-700 px-1.5 py-0.5 rounded">LISTA ${it.lista_344}</span>` : '',
                ].filter(Boolean).join('');
                return `<li class="flex items-start gap-2 text-xs">
                    <span class="text-slate-700 flex-1">${it.name}${it.dose ? ' · ' + it.dose : ''}${it.via ? ' · ' + it.via : ''}${it.frequency ? ' · ' + it.frequency : ''}</span>
                    <span class="flex gap-1 shrink-0">${flags}</span>
                </li>`;
            }).join('');

            return `
                <div class="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden" data-entry="${i}">
                    <div class="px-4 py-3 bg-amber-50 border-b border-amber-100 flex items-center justify-between gap-3">
                        <div class="flex items-center gap-3">
                            <div class="w-8 h-8 rounded-full bg-amber-200 text-amber-800 flex items-center justify-center font-black text-xs">${(patientName || '?')[0]}</div>
                            <div>
                                <p class="text-sm font-bold text-slate-800">${patientName}</p>
                                <p class="text-xs text-slate-500">Leito: <strong>${bed}</strong> · ${date}</p>
                            </div>
                        </div>
                        <span class="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-200 text-amber-800">${highRiskItems.length} item(s) crítico(s)</span>
                    </div>
                    <div class="px-4 py-3">
                        <ul class="space-y-1.5 mb-3">${itemsHtml}</ul>
                        ${presc.instructions ? `<p class="text-xs text-slate-500 italic border-t border-slate-100 pt-2">📋 ${presc.instructions}</p>` : ''}
                        <div class="flex gap-2 mt-3 pt-3 border-t border-slate-100">
                            <button onclick="window._pharmacyDashboard?._validateEntry('${patientId}', ${prescIndex})"
                                class="flex-1 text-xs font-bold px-3 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white transition flex items-center justify-center gap-1.5">
                                <i data-lucide="shield-check" class="w-3.5 h-3.5"></i> Validar
                            </button>
                            <button onclick="window._pharmacyDashboard?._openInterventionModal('${patientId}', ${prescIndex}, '${(patientName||'').replace(/'/g,'')}')"
                                class="flex-1 text-xs font-bold px-3 py-2 rounded-lg bg-orange-100 hover:bg-orange-200 text-orange-700 transition flex items-center justify-center gap-1.5 border border-orange-200">
                                <i data-lucide="message-circle-warning" class="w-3.5 h-3.5"></i> Intervir
                            </button>
                        </div>
                    </div>
                </div>`;
        }).join('');

        if (window.lucide) window.lucide.createIcons();
    }

    async _validateEntry(patientId, prescIndex) {
        try {
            const p = state.permissions || {};
            const crfDisplay = p.councilNumber ? `CRF ${p.councilNumber}` : '';
            await validatePrescription(state.establishmentId, patientId, prescIndex, {
                pharmacistId: state.user?.uid,
                crfDisplay,
                notes: '',
            });
            if (window.Toast) window.Toast.success('Prescrição validada.');
            await this._openValidationQueue();
        } catch (err) {
            if (window.Toast) window.Toast.error('Erro ao validar: ' + err.message);
        }
    }

    _openInterventionModal(patientId, prescIndex, patientName) {
        const area = document.getElementById('pharmacy-content-area');
        if (!area) return;

        const types = ['alergia', 'interacao', 'dose', 'via', 'outro'];

        const modal = document.createElement('div');
        modal.className = 'fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4';
        modal.innerHTML = `
            <div class="bg-white rounded-2xl shadow-2xl w-full max-w-md p-6 space-y-4">
                <h3 class="font-black text-slate-800">Intervenção Farmacêutica</h3>
                <p class="text-xs text-slate-500">Paciente: <strong>${patientName}</strong></p>
                <div>
                    <label class="text-xs font-bold text-slate-600 block mb-1">Tipo de Intervenção</label>
                    <select id="int-type" class="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-blue-500 outline-none">
                        ${types.map(t => `<option value="${t}">${t.charAt(0).toUpperCase() + t.slice(1)}</option>`).join('')}
                    </select>
                </div>
                <div>
                    <label class="text-xs font-bold text-slate-600 block mb-1">Item afetado</label>
                    <input id="int-item" type="text" placeholder="Nome do medicamento" class="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-blue-500 outline-none">
                </div>
                <div>
                    <label class="text-xs font-bold text-slate-600 block mb-1">Sugestão / Observação</label>
                    <textarea id="int-suggestion" rows="3" class="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-blue-500 outline-none resize-none" placeholder="Descreva a intervenção..."></textarea>
                </div>
                <div class="flex gap-2 pt-2">
                    <button id="int-cancel" class="flex-1 text-xs font-bold px-3 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600 transition">Cancelar</button>
                    <button id="int-confirm" class="flex-1 text-xs font-bold px-3 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white transition">Registrar Intervenção</button>
                </div>
            </div>`;

        document.body.appendChild(modal);

        modal.querySelector('#int-cancel').onclick = () => modal.remove();
        modal.querySelector('#int-confirm').onclick = async () => {
            const type       = modal.querySelector('#int-type').value;
            const itemName   = modal.querySelector('#int-item').value.trim();
            const suggestion = modal.querySelector('#int-suggestion').value.trim();
            if (!suggestion) { if (window.Toast) window.Toast.error('Descreva a intervenção.'); return; }

            try {
                await createIntervention(state.establishmentId, {
                    patientId, prescIndex, itemName, type, suggestion,
                    pharmacistId: state.user?.uid,
                });
                modal.remove();
                if (window.Toast) window.Toast.success('Intervenção registrada.');
                await this._openValidationQueue();
            } catch (err) {
                if (window.Toast) window.Toast.error('Erro: ' + err.message);
            }
        };
    }

    backToDashboard() {
        this._activeModule = null;
        const p = state?.permissions || {};
        this._render(p);
    }

    /** Detecta o primeiro módulo permitido e abre automaticamente */
    _autoOpen(permissions) {
        for (const m of PHARMACY_MODULES) {
            if (permissions[m.permission] || permissions.module_pharmacy || permissions.is_sys_admin) {
                if (m.phase === 0) {
                    this.openModule(m.id);
                    return true;
                }
            }
        }
        return false;
    }

    _render(permissions) {
        const area = document.getElementById('pharmacy-content-area');
        if (!area) return;

        // Se o usuário só tem acesso a um módulo já construído, pula o dashboard
        const available = PHARMACY_MODULES.filter(m =>
            permissions[m.permission] || permissions.module_pharmacy || permissions.is_sys_admin
        );
        const builtAvailable = available.filter(m => m.phase === 0);

        if (builtAvailable.length === 1 && available.length === 1) {
            this.openModule(builtAvailable[0].id);
            return;
        }

        area.innerHTML = renderPharmacyDashboard(permissions);
        if (window.lucide) window.lucide.createIcons();
    }

    _showLegacyView(tabId) {
        // Aciona o tab do pharmacyModule existente
        initPharmacyModule();
        const btn = document.querySelector(`[data-action="pharmacy-switch-tab"][data-tab="${tabId}"]`);
        if (btn) btn.click();
    }

    // ═══════════════════════════════════════════════════════════════════════════
    // ── MÓDULO CONTROLADOS 344 ────────────────────────────────────────────────
    // ═══════════════════════════════════════════════════════════════════════════

    async _openControlledModule(filters = {}) {
        const area = document.getElementById('pharmacy-content-area');
        if (!area) return;

        const now = new Date();
        const curYM = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
        const ym = filters.yearMonth || curYM;
        const lista = filters.lista_344 || '';
        const substance = filters.substanceName || '';

        area.innerHTML = this._controlledShellHtml(ym, lista, substance);
        if (window.lucide) window.lucide.createIcons();
        this._bindControlledListeners(ym, lista, substance);

        // Carrega dados
        await this._refreshControlledTable({ yearMonth: ym, lista_344: lista || undefined, substanceName: substance || undefined });
    }

    _controlledShellHtml(ym, lista, substance) {
        const listas = ['','A1','A2','A3','B1','B2','C1','C2','C3','C4','C5'];
        return `
        <div class="flex flex-col gap-0 h-full">
            <!-- Toolbar -->
            <div class="flex flex-wrap items-center gap-2 px-4 py-3 bg-white border-b border-slate-200 sticky top-0 z-10">
                <button onclick="window._pharmacyDashboard?.backToDashboard()"
                    class="text-xs font-bold px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600 transition shrink-0">
                    ← Módulos
                </button>
                <span class="font-black text-slate-800 text-sm mr-auto">Livro Digital — Lista 344</span>

                <!-- Filtros -->
                <input type="month" id="ctrl-filter-month" value="${ym}"
                    class="text-xs border border-slate-300 rounded-lg px-2 py-1.5 focus:ring-2 focus:ring-amber-400 outline-none">
                <select id="ctrl-filter-lista" class="text-xs border border-slate-300 rounded-lg px-2 py-1.5 focus:ring-2 focus:ring-amber-400 outline-none">
                    ${listas.map(l => `<option value="${l}" ${l === lista ? 'selected' : ''}>${l || 'Todas as listas'}</option>`).join('')}
                </select>
                <input type="text" id="ctrl-filter-substance" value="${substance}" placeholder="Filtrar substância…"
                    class="text-xs border border-slate-300 rounded-lg px-2 py-1.5 focus:ring-2 focus:ring-amber-400 outline-none min-w-[140px]">
                <button id="ctrl-btn-filter"
                    class="text-xs font-bold px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-600 text-white transition">
                    Filtrar
                </button>

                <!-- Ações -->
                <div class="flex gap-1 ml-1">
                    <button id="ctrl-btn-add"
                        class="text-xs font-bold px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white transition flex items-center gap-1">
                        <i data-lucide="plus" class="w-3.5 h-3.5"></i> Entrada
                    </button>
                    <button id="ctrl-btn-sngpc"
                        class="text-xs font-bold px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white transition flex items-center gap-1">
                        <i data-lucide="file-down" class="w-3.5 h-3.5"></i> SNGPC XML
                    </button>
                </div>
            </div>

            <!-- Saldo por Substância -->
            <div id="ctrl-balance-bar" class="flex flex-wrap gap-2 px-4 py-2 bg-amber-50 border-b border-amber-100 text-xs">
                <span class="text-slate-400 italic">Calculando saldos…</span>
            </div>

            <!-- Tabela -->
            <div class="flex-1 overflow-auto">
                <table class="w-full text-xs border-collapse">
                    <thead class="bg-slate-100 sticky top-0 z-10">
                        <tr>
                            <th class="px-3 py-2 text-left font-bold text-slate-600 whitespace-nowrap">Data/Hora</th>
                            <th class="px-3 py-2 text-left font-bold text-slate-600">Substância</th>
                            <th class="px-3 py-2 text-center font-bold text-slate-600">Lista</th>
                            <th class="px-3 py-2 text-center font-bold text-slate-600">Tipo</th>
                            <th class="px-3 py-2 text-right font-bold text-slate-600">Qtd</th>
                            <th class="px-3 py-2 text-right font-bold text-slate-600">Saldo</th>
                            <th class="px-3 py-2 text-left font-bold text-slate-600">Receita / Paciente</th>
                            <th class="px-3 py-2 text-left font-bold text-slate-600">Lote</th>
                            <th class="px-3 py-2 text-left font-bold text-slate-600">Farmacêutico</th>
                        </tr>
                    </thead>
                    <tbody id="ctrl-table-body">
                        <tr><td colspan="9" class="text-center py-8 text-slate-400">Carregando…</td></tr>
                    </tbody>
                </table>
            </div>
        </div>`;
    }

    _bindControlledListeners(ym, lista, substance) {
        const area = document.getElementById('pharmacy-content-area');
        if (!area) return;

        area.querySelector('#ctrl-btn-filter')?.addEventListener('click', () => {
            const newYm  = area.querySelector('#ctrl-filter-month')?.value   || ym;
            const newLst = area.querySelector('#ctrl-filter-lista')?.value    || '';
            const newSub = area.querySelector('#ctrl-filter-substance')?.value?.trim() || '';
            this._openControlledModule({ yearMonth: newYm, lista_344: newLst, substanceName: newSub });
        });

        area.querySelector('#ctrl-btn-add')?.addEventListener('click', () => {
            this._openMovementModal('entrada', ym, lista, substance);
        });

        area.querySelector('#ctrl-btn-sngpc')?.addEventListener('click', () => {
            const curYm = area.querySelector('#ctrl-filter-month')?.value || ym;
            this._generateAndDownloadSngpc(curYm);
        });
    }

    async _refreshControlledTable(filters) {
        const tbody = document.getElementById('ctrl-table-body');
        const balBar = document.getElementById('ctrl-balance-bar');
        if (!tbody) return;

        try {
            // Para o saldo acumulado precisamos de todos os movimentos (sem filtro de mês)
            const allMovements = await fetchControlledMovements(state.establishmentId, {
                lista_344:     filters.lista_344,
                substanceName: filters.substanceName,
            });
            const withBalance = attachRunningBalance(allMovements);

            // Para a tabela, filtra pelo mês selecionado
            const [year, month] = (filters.yearMonth || '').split('-').map(Number);
            const tableRows = filters.yearMonth
                ? withBalance.filter(m => {
                    const ts = m.createdAt?.toDate ? m.createdAt.toDate() : new Date(m.createdAt || 0);
                    return ts.getFullYear() === year && (ts.getMonth() + 1) === month;
                })
                : withBalance;

            // Saldos atuais (de todos os movimentos)
            const balMap = calcBalanceMap(allMovements);

            // Renderizar barra de saldos
            if (balBar) {
                if (balMap.size === 0) {
                    balBar.innerHTML = `<span class="text-slate-400 italic">Nenhum registro. Use "Entrada" para registrar o saldo inicial.</span>`;
                } else {
                    balBar.innerHTML = [...balMap.entries()].map(([name, bal]) =>
                        `<span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full border font-semibold ${bal < 0 ? 'bg-red-100 text-red-700 border-red-200' : 'bg-amber-100 text-amber-800 border-amber-200'}">
                            ${name}: <strong>${bal}</strong>
                        </span>`
                    ).join('');
                }
            }

            if (tableRows.length === 0) {
                tbody.innerHTML = `<tr><td colspan="9" class="text-center py-10 text-slate-400">Nenhum movimento encontrado para o período.</td></tr>`;
                return;
            }

            const typeLabel = { entrada: 'Entrada', saida: 'Saída', perda: 'Perda', devolucao: 'Devolução', saldo_inicial: 'Saldo Inicial' };
            const typeColor = {
                entrada:       'bg-emerald-100 text-emerald-700',
                saida:         'bg-rose-100 text-rose-700',
                perda:         'bg-slate-200 text-slate-600',
                devolucao:     'bg-blue-100 text-blue-700',
                saldo_inicial: 'bg-violet-100 text-violet-700',
            };

            tbody.innerHTML = tableRows.map(m => {
                const ts = m.createdAt?.toDate ? m.createdAt.toDate() : new Date(m.createdAt || 0);
                const dateStr = ts.toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
                const isEntry = ['entrada','saldo_inicial','devolucao'].includes(m.type);
                const color = typeColor[m.type] || '';
                const balColor = (m.saldo_acumulado ?? 0) < 0 ? 'text-red-600 font-black' : 'font-bold text-slate-800';

                return `<tr class="border-b border-slate-100 hover:bg-slate-50">
                    <td class="px-3 py-2 whitespace-nowrap text-slate-500">${dateStr}</td>
                    <td class="px-3 py-2 font-semibold text-slate-800">${m.substanceName}</td>
                    <td class="px-3 py-2 text-center">
                        <span class="px-1.5 py-0.5 rounded text-[10px] font-bold bg-amber-100 text-amber-800">${m.lista_344}</span>
                    </td>
                    <td class="px-3 py-2 text-center">
                        <span class="px-2 py-0.5 rounded-full text-[10px] font-bold ${color}">${typeLabel[m.type] || m.type}</span>
                    </td>
                    <td class="px-3 py-2 text-right font-bold ${isEntry ? 'text-emerald-700' : 'text-rose-700'}">
                        ${isEntry ? '+' : '−'}${m.quantity}
                    </td>
                    <td class="px-3 py-2 text-right ${balColor}">${m.saldo_acumulado ?? '—'}</td>
                    <td class="px-3 py-2 text-slate-600">
                        ${m.receitaNumber ? `<span class="font-mono text-slate-700">${m.receitaNumber}</span>` : ''}
                        ${m.patientName   ? ` · ${m.patientName}` : ''}
                    </td>
                    <td class="px-3 py-2 font-mono text-slate-500">${m.lot || '—'}</td>
                    <td class="px-3 py-2 text-slate-500">${m.pharmacistCrf || m.pharmacistId || '—'}</td>
                </tr>`;
            }).join('');

        } catch (err) {
            tbody.innerHTML = `<tr><td colspan="9" class="text-center py-6 text-red-500">Erro ao carregar: ${err.message}</td></tr>`;
        }
    }

    _openMovementModal(defaultType = 'entrada', ym, lista, substance) {
        const listas = ['A1','A2','A3','B1','B2','C1','C2','C3','C4','C5'];
        const types  = [
            { v: 'entrada',       l: 'Entrada (Compra/Recebimento)' },
            { v: 'saldo_inicial', l: 'Saldo Inicial (Cadastro)' },
            { v: 'saida',         l: 'Saída (Dispensação)' },
            { v: 'perda',         l: 'Perda / Inutilização' },
            { v: 'devolucao',     l: 'Devolução ao Fornecedor' },
        ];
        const isSaida = (t) => t === 'saida';

        const modal = document.createElement('div');
        modal.className = 'fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4 overflow-auto';
        modal.innerHTML = `
            <div class="bg-white rounded-2xl shadow-2xl w-full max-w-lg p-6 space-y-4 my-4">
                <h3 class="font-black text-slate-800 flex items-center gap-2">
                    <span class="w-8 h-8 bg-amber-100 text-amber-700 rounded-lg flex items-center justify-center text-base">📋</span>
                    Registrar Movimento — Lista 344
                </h3>

                <div class="grid grid-cols-2 gap-3">
                    <div class="col-span-2">
                        <label class="text-xs font-bold text-slate-600 block mb-1">Tipo de Movimento *</label>
                        <select id="mov-type" class="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-amber-400 outline-none">
                            ${types.map(t => `<option value="${t.v}" ${t.v === defaultType ? 'selected' : ''}>${t.l}</option>`).join('')}
                        </select>
                    </div>
                    <div class="col-span-2">
                        <label class="text-xs font-bold text-slate-600 block mb-1">Substância *</label>
                        <input id="mov-substance" type="text" value="${substance || ''}" placeholder="Ex: Midazolam, Codeína…"
                            class="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-amber-400 outline-none">
                    </div>
                    <div>
                        <label class="text-xs font-bold text-slate-600 block mb-1">Lista 344 *</label>
                        <select id="mov-lista" class="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-amber-400 outline-none">
                            ${listas.map(l => `<option value="${l}" ${l === lista ? 'selected' : ''}>${l}</option>`).join('')}
                        </select>
                    </div>
                    <div>
                        <label class="text-xs font-bold text-slate-600 block mb-1">Quantidade (unidades) *</label>
                        <input id="mov-qty" type="number" min="1" placeholder="0"
                            class="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-amber-400 outline-none font-bold">
                    </div>
                    <div>
                        <label class="text-xs font-bold text-slate-600 block mb-1">Lote</label>
                        <input id="mov-lot" type="text" placeholder="Ex: L-0042"
                            class="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-amber-400 outline-none font-mono">
                    </div>
                    <div>
                        <label class="text-xs font-bold text-slate-600 block mb-1">Nº Receita / Notif.</label>
                        <input id="mov-receita" type="text" placeholder="Ex: 001234/2026"
                            class="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-amber-400 outline-none font-mono">
                    </div>
                    <div class="col-span-2" id="mov-patient-row">
                        <label class="text-xs font-bold text-slate-600 block mb-1">Paciente (nome)</label>
                        <input id="mov-patient" type="text" placeholder="Nome do paciente"
                            class="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-amber-400 outline-none">
                    </div>
                    <div id="mov-cpf-row">
                        <label class="text-xs font-bold text-slate-600 block mb-1">CPF do Paciente</label>
                        <input id="mov-cpf" type="text" placeholder="000.000.000-00"
                            class="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-amber-400 outline-none font-mono">
                    </div>
                    <div id="mov-crm-row">
                        <label class="text-xs font-bold text-slate-600 block mb-1">CRM do Prescritor</label>
                        <input id="mov-crm" type="text" placeholder="CRM / UF"
                            class="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-amber-400 outline-none font-mono">
                    </div>
                    <div class="col-span-2">
                        <label class="text-xs font-bold text-slate-600 block mb-1">Observações</label>
                        <textarea id="mov-notes" rows="2" placeholder="Notas adicionais…"
                            class="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-amber-400 outline-none resize-none"></textarea>
                    </div>
                </div>

                <div class="flex gap-2 pt-1">
                    <button id="mov-cancel" class="flex-1 text-xs font-bold px-3 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600 transition">Cancelar</button>
                    <button id="mov-confirm" class="flex-1 text-xs font-bold px-3 py-2 rounded-lg bg-amber-600 hover:bg-amber-700 text-white transition flex items-center justify-center gap-1">
                        <span>Registrar Movimento</span>
                    </button>
                </div>
            </div>`;

        document.body.appendChild(modal);

        // Mostrar/ocultar campos de saída
        const typeSelect = modal.querySelector('#mov-type');
        const toggleSaidaFields = () => {
            const isS = isSaida(typeSelect.value);
            ['#mov-patient-row','#mov-cpf-row','#mov-crm-row'].forEach(sel => {
                modal.querySelector(sel)?.classList.toggle('hidden', !isS);
            });
        };
        typeSelect.addEventListener('change', toggleSaidaFields);
        toggleSaidaFields();

        modal.querySelector('#mov-cancel').onclick = () => modal.remove();
        modal.querySelector('#mov-confirm').onclick = async () => {
            const type        = modal.querySelector('#mov-type').value;
            const substanceN  = modal.querySelector('#mov-substance').value.trim();
            const listaV      = modal.querySelector('#mov-lista').value;
            const qty         = Number(modal.querySelector('#mov-qty').value);
            const lot         = modal.querySelector('#mov-lot').value.trim();
            const receita     = modal.querySelector('#mov-receita').value.trim();
            const patientName = modal.querySelector('#mov-patient').value.trim();
            const patientCpf  = modal.querySelector('#mov-cpf').value.trim();
            const doctorCrm   = modal.querySelector('#mov-crm').value.trim();
            const notes       = modal.querySelector('#mov-notes').value.trim();

            if (!substanceN) { if (window.Toast) window.Toast.error('Informe o nome da substância.'); return; }
            if (!qty || qty <= 0) { if (window.Toast) window.Toast.error('Informe a quantidade.'); return; }

            const btn = modal.querySelector('#mov-confirm');
            btn.disabled = true;
            btn.textContent = 'Salvando…';

            try {
                await addControlledMovement(state.establishmentId, {
                    type, substanceName: substanceN, lista_344: listaV, quantity: qty,
                    lot: lot || null, receitaNumber: receita || null,
                    patientName: patientName || null, patientCpf: patientCpf || null,
                    doctorCrm: doctorCrm || null,
                    pharmacistId:  state.user?.uid,
                    pharmacistCrf: state.permissions?.councilNumber || null,
                    notes: notes || null,
                });
                modal.remove();
                if (window.Toast) window.Toast.success('Movimento registrado.');
                this._openControlledModule({ yearMonth: ym, lista_344: lista, substanceName: substance });
            } catch (err) {
                btn.disabled = false;
                btn.textContent = 'Registrar Movimento';
                if (window.Toast) window.Toast.error('Erro: ' + err.message);
            }
        };
    }

    // ═══════════════════════════════════════════════════════════════════════════
    // ── MÓDULO CATÁLOGO ───────────────────────────────────────────────────────
    // ═══════════════════════════════════════════════════════════════════════════

    async _openCatalogModule() {
        const { MedicationManager } = await import('./MedicationManager.js');
        const mgr = new MedicationManager();
        await mgr.open();
    }

    async _openDispenseModule() {
        await this._openStockModule('dispense');
    }

    // ═══════════════════════════════════════════════════════════════════════════
    // ── MÓDULO ESTOQUE ────────────────────────────────────────────────────────
    // ═══════════════════════════════════════════════════════════════════════════

    async _openStockModule(tab = 'inventory', filters = {}) {
        const area = document.getElementById('pharmacy-content-area');
        if (!area) return;
        this._stockActiveTab = tab;
        this._stockFilters   = filters;

        area.innerHTML = this._stockShellHtml(tab, filters);
        if (window.lucide) window.lucide.createIcons();
        this._bindStockListeners(tab, filters);
        await this._refreshStockTab(tab, filters);
    }

    _stockShellHtml(activeTab, filters = {}) {
        const tabs = [
            { id: 'inventory', label: 'Inventário',    icon: 'archive' },
            { id: 'receive',   label: 'Receber NF',    icon: 'package-plus' },
            { id: 'orders',    label: 'Pedidos',       icon: 'clipboard-list' },
            { id: 'alerts',    label: 'Alertas',       icon: 'bell' },
            { id: 'dispense',  label: 'Dispensar FEFO',icon: 'flask-conical' },
        ];

        const tabBtns = tabs.map(t => `
            <button data-stock-tab="${t.id}"
                class="stock-tab-btn flex items-center gap-1.5 px-4 py-2.5 text-xs font-bold border-b-2 transition whitespace-nowrap
                       ${activeTab === t.id ? 'border-violet-600 text-violet-700' : 'border-transparent text-slate-500 hover:text-slate-700'}">
                <i data-lucide="${t.icon}" class="w-3.5 h-3.5"></i>${t.label}
            </button>`).join('');

        return `
        <div class="flex flex-col h-full">
            <!-- Header -->
            <div class="flex items-center gap-3 px-4 py-3 bg-white border-b border-slate-200 sticky top-0 z-10">
                <button onclick="window._pharmacyDashboard?.backToDashboard()"
                    class="text-xs font-bold px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600 transition shrink-0">← Módulos</button>
                <span class="font-black text-slate-800 text-sm">Estoque Hospitalar</span>
            </div>
            <!-- Tabs -->
            <div class="flex overflow-x-auto bg-white border-b border-slate-200 px-2">
                ${tabBtns}
            </div>
            <!-- Content -->
            <div id="stock-tab-content" class="flex-1 overflow-auto p-4">
                <div class="flex items-center justify-center h-32 text-slate-400">
                    <i data-lucide="loader-2" class="w-6 h-6 animate-spin mr-2"></i> Carregando…
                </div>
            </div>
        </div>`;
    }

    _bindStockListeners(tab, filters) {
        const area = document.getElementById('pharmacy-content-area');
        if (!area) return;
        area.querySelectorAll('[data-stock-tab]').forEach(btn => {
            btn.addEventListener('click', () => this._openStockModule(btn.dataset.stockTab, {}));
        });
    }

    async _refreshStockTab(tab, filters = {}) {
        const content = document.getElementById('stock-tab-content');
        if (!content) return;
        try {
            if      (tab === 'inventory') await this._renderInventory(content, filters);
            else if (tab === 'receive')   this._renderReceiveForm(content);
            else if (tab === 'orders')    await this._renderOrders(content);
            else if (tab === 'alerts')    await this._renderAlerts(content);
            else if (tab === 'dispense')  await this._renderDispenseForm(content);
        } catch (err) {
            content.innerHTML = `<p class="text-sm text-red-500 text-center py-8">Erro: ${err.message}</p>`;
        }
    }

    // ── Inventário ────────────────────────────────────────────────────────────

    async _renderInventory(container, filters = {}) {
        const termEl   = document.getElementById('stock-search-term');
        const searchTerm = termEl?.value?.trim() || filters.medicationName || '';

        container.innerHTML = `
            <div class="flex flex-wrap gap-2 mb-4">
                <input id="stock-search-term" type="text" value="${searchTerm}" placeholder="Buscar medicamento…"
                    class="text-xs border border-slate-300 rounded-lg px-3 py-2 focus:ring-2 focus:ring-violet-400 outline-none min-w-[200px]">
                <button id="stock-search-btn" class="text-xs font-bold px-3 py-2 rounded-lg bg-violet-600 hover:bg-violet-700 text-white transition">Buscar</button>
                <button id="stock-add-btn" class="text-xs font-bold px-3 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white transition flex items-center gap-1">
                    <i data-lucide="plus" class="w-3.5 h-3.5"></i> Entrada de Estoque
                </button>
            </div>
            <div id="inventory-table-wrap">
                <div class="text-center text-slate-400 py-8">Carregando inventário…</div>
            </div>`;
        if (window.lucide) window.lucide.createIcons();

        container.querySelector('#stock-search-btn')?.addEventListener('click', async () => {
            const term = container.querySelector('#stock-search-term')?.value?.trim() || '';
            await this._loadInventoryTable(term);
        });
        container.querySelector('#stock-add-btn')?.addEventListener('click', () => {
            this._openStockEntryModal();
        });

        await this._loadInventoryTable(searchTerm);
    }

    async _loadInventoryTable(searchTerm = '') {
        const wrap = document.getElementById('inventory-table-wrap');
        if (!wrap) return;

        const stock = await fetchStock(state.establishmentId, { medicationName: searchTerm || undefined });

        if (stock.length === 0) {
            wrap.innerHTML = `<div class="text-center text-slate-400 py-12">
                <i data-lucide="package" class="w-10 h-10 mx-auto mb-3 opacity-40"></i>
                <p class="text-sm">Nenhum item em estoque. Use "Entrada de Estoque" para adicionar.</p>
            </div>`;
            if (window.lucide) window.lucide.createIcons();
            return;
        }

        const today = new Date();
        const soon  = new Date(); soon.setDate(today.getDate() + 30);

        wrap.innerHTML = `
            <table class="w-full text-xs border-collapse">
                <thead class="bg-slate-100 sticky top-0">
                    <tr>
                        <th class="px-3 py-2 text-left font-bold text-slate-600">Medicamento</th>
                        <th class="px-3 py-2 text-left font-bold text-slate-600">Lote</th>
                        <th class="px-3 py-2 text-center font-bold text-slate-600">Validade</th>
                        <th class="px-3 py-2 text-left font-bold text-slate-600">Setor</th>
                        <th class="px-3 py-2 text-right font-bold text-slate-600">Qtd</th>
                        <th class="px-3 py-2 text-right font-bold text-slate-600">Mín.</th>
                        <th class="px-3 py-2 text-left font-bold text-slate-600">NF</th>
                        <th class="px-3 py-2 text-center font-bold text-slate-600">Status</th>
                    </tr>
                </thead>
                <tbody>${stock.map(s => {
                    const exp = s.expirationDate ? new Date(s.expirationDate + 'T00:00:00') : null;
                    const expired  = exp && exp < today;
                    const expiring = exp && !expired && exp <= soon;
                    const lowStock = s.minStock > 0 && s.quantity <= s.minStock;
                    const expBadge = expired  ? `<span class="text-[9px] font-bold bg-red-100 text-red-700 px-1.5 py-0.5 rounded">VENCIDO</span>`
                                  : expiring ? `<span class="text-[9px] font-bold bg-amber-100 text-amber-700 px-1.5 py-0.5 rounded">VENCE EM BREVE</span>`
                                  : '';
                    const lowBadge = lowStock ? `<span class="text-[9px] font-bold bg-orange-100 text-orange-700 px-1.5 py-0.5 rounded">BAIXO</span>` : '';
                    const rowColor = expired ? 'bg-red-50' : expiring ? 'bg-amber-50' : '';
                    return `<tr class="border-b border-slate-100 hover:bg-slate-50 ${rowColor}">
                        <td class="px-3 py-2 font-semibold text-slate-800">${s.medicationName}</td>
                        <td class="px-3 py-2 font-mono text-slate-600">${s.lot}</td>
                        <td class="px-3 py-2 text-center whitespace-nowrap">${s.expirationDate || '—'} ${expBadge}</td>
                        <td class="px-3 py-2 text-slate-600">${s.sectorName || s.sectorId}</td>
                        <td class="px-3 py-2 text-right font-bold ${s.quantity === 0 ? 'text-red-600' : 'text-slate-800'}">${s.quantity}</td>
                        <td class="px-3 py-2 text-right text-slate-500">${s.minStock || '—'}</td>
                        <td class="px-3 py-2 font-mono text-slate-500 text-[10px]">${s.nfNumber || '—'}</td>
                        <td class="px-3 py-2 text-center">${expBadge || lowBadge || '<span class="text-emerald-600 font-bold">✓</span>'}</td>
                    </tr>`;
                }).join('')}</tbody>
            </table>`;
        if (window.lucide) window.lucide.createIcons();
    }

    async _openStockEntryModal() {
        await this._loadSectors();
        const modal = document.createElement('div');
        modal.className = 'fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4 overflow-auto';
        modal.innerHTML = `
            <div class="bg-white rounded-2xl shadow-2xl w-full max-w-lg p-6 space-y-4 my-4">
                <h3 class="font-black text-slate-800 flex items-center gap-2">
                    <span class="w-8 h-8 bg-emerald-100 text-emerald-700 rounded-lg flex items-center justify-center">📦</span>
                    Entrada de Estoque
                </h3>
                <div class="grid grid-cols-2 gap-3">
                    <div class="col-span-2 relative">
                        <label class="text-xs font-bold text-slate-600 block mb-1">Medicamento *</label>
                        <div class="relative">
                            <input id="se-med" type="text" autocomplete="off"
                                placeholder="Nome comercial, substância, EAN ou Reg. ANVISA…"
                                class="w-full border border-slate-300 rounded-lg pl-3 pr-8 py-2 text-sm focus:ring-2 focus:ring-emerald-400 outline-none">
                            <span id="se-med-type-badge" class="hidden absolute right-2 top-1/2 -translate-y-1/2 text-[9px] font-bold px-1.5 py-0.5 rounded-full pointer-events-none"></span>
                        </div>
                        <p class="text-[10px] text-slate-400 mt-1">
                            <span class="font-bold text-slate-500">Dica:</span>
                            nome comercial · substância · EAN/GTIN (13 dígitos) · Registro ANVISA (6–11 dígitos)
                        </p>
                        <div id="se-med-results" class="hidden absolute z-20 w-full bg-white border border-slate-200 rounded-xl shadow-xl mt-1 max-h-64 overflow-y-auto text-sm"></div>
                    </div>
                    <div>
                        <label class="text-xs font-bold text-slate-600 block mb-1">Lote *</label>
                        <input id="se-lot" type="text" placeholder="Ex: L-0042" class="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-emerald-400 outline-none font-mono">
                    </div>
                    <div>
                        <label class="text-xs font-bold text-slate-600 block mb-1">Validade *</label>
                        <input id="se-exp" type="date" class="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-emerald-400 outline-none">
                    </div>
                    <div>
                        <label class="text-xs font-bold text-slate-600 block mb-1">Quantidade *</label>
                        <input id="se-qty" type="number" min="1" placeholder="0" class="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-emerald-400 outline-none font-bold">
                    </div>
                    <div>
                        <label class="text-xs font-bold text-slate-600 block mb-1">Estoque Mínimo</label>
                        <input id="se-min" type="number" min="0" placeholder="0 = sem alerta" class="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-emerald-400 outline-none">
                    </div>
                    <div>
                        <label class="text-xs font-bold text-slate-600 block mb-1">Setor Destino</label>
                        ${this._sectorSelectHtml('se-sector')}
                    </div>
                    <div>
                        <label class="text-xs font-bold text-slate-600 block mb-1">Nº Nota Fiscal</label>
                        <input id="se-nf" type="text" placeholder="Ex: NF 000123" class="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-emerald-400 outline-none font-mono">
                    </div>
                    <div>
                        <label class="text-xs font-bold text-slate-600 block mb-1">Custo Unitário R$</label>
                        <input id="se-cost" type="number" min="0" step="0.01" placeholder="0.00" class="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-emerald-400 outline-none">
                    </div>
                </div>
                <div class="flex gap-2 pt-1">
                    <button id="se-cancel" class="flex-1 text-xs font-bold px-3 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600 transition">Cancelar</button>
                    <button id="se-confirm" class="flex-1 text-xs font-bold px-3 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white transition">Registrar Entrada</button>
                </div>
            </div>`;
        document.body.appendChild(modal);

        // ── Busca ao vivo no CMED ──────────────────────────────────────────────
        const medInput     = modal.querySelector('#se-med');
        const medResults   = modal.querySelector('#se-med-results');
        const typeBadge    = modal.querySelector('#se-med-type-badge');
        let _searchTimer = null;

        // Atualiza o badge de tipo de busca enquanto o usuário digita
        const _updateTypeBadge = (term) => {
            if (!term || term.length < 2) { typeBadge.classList.add('hidden'); return; }
            const t = detectSearchType(term);
            typeBadge.classList.remove('hidden');
            if (t === 'ean') {
                typeBadge.textContent = 'EAN';
                typeBadge.className = typeBadge.className.replace(/bg-\S+|text-\S+(?=\s|$)/g, '');
                typeBadge.classList.add('bg-blue-100', 'text-blue-700');
            } else if (t === 'anvisa') {
                typeBadge.textContent = 'ANVISA';
                typeBadge.className = typeBadge.className.replace(/bg-\S+|text-\S+(?=\s|$)/g, '');
                typeBadge.classList.add('bg-orange-100', 'text-orange-700');
            } else {
                typeBadge.classList.add('hidden');
            }
        };

        medInput.addEventListener('input', () => {
            clearTimeout(_searchTimer);
            const term = medInput.value.trim();
            _updateTypeBadge(term);

            // Mínimo: 3 chars texto, 6 dígitos para numérico
            const minLen = /^\d+$/.test(term) ? 6 : 3;
            if (term.length < minLen) { medResults.classList.add('hidden'); return; }

            medResults.innerHTML = `<div class="px-3 py-2 text-slate-400 text-xs italic">Pesquisando…</div>`;
            medResults.classList.remove('hidden');
            _searchTimer = setTimeout(async () => {
                try {
                    const results = genericizeResults(await searchMedications(term, 'prescricao', {
                        institutionId: state.establishmentId,
                        includeGlobal: true,
                    }), await loadActiveCatalog());
                    if (!results.length) {
                        medResults.innerHTML = `<div class="px-3 py-2 text-slate-400 text-xs">
                            Nenhum resultado para "<strong>${term}</strong>".
                            <br>Você pode continuar digitando o nome manualmente.
                        </div>`;
                        return;
                    }

                    medResults.innerHTML = results.slice(0, 15).map(r => {
                        // Nome principal: preferir trade_name (nome comercial); fallback name (substância)
                        const tradeName  = r.data.trade_name || '';
                        const substance  = r.data.name || '';
                        const displayName = tradeName || substance;
                        const subLine    = tradeName && substance && tradeName !== substance
                            ? `<span class="text-slate-500">Substância: </span><span class="text-slate-700">${substance}</span>`
                            : '';

                        const details = [r.data.concentration, r.data.form, r.data.presentation]
                            .filter(Boolean).join(' · ');
                        const mfr = r.data.manufacturer || r.data.default_manufacturer || '';

                        // Badges de fonte
                        const sourceBadge = r.source === 'institutional' || r.source === 'regular'
                            ? `<span class="text-[9px] bg-emerald-100 text-emerald-700 font-bold px-1.5 py-0.5 rounded-full">PADRÃO</span>`
                            : `<span class="text-[9px] bg-slate-100 text-slate-500 font-bold px-1.5 py-0.5 rounded-full">CMED</span>`;

                        // Badge de match (EAN / ANVISA)
                        const matchBadge = r.matchType === 'ean'
                            ? `<span class="text-[9px] bg-blue-100 text-blue-700 font-bold px-1.5 py-0.5 rounded-full">EAN</span>`
                            : r.matchType === 'anvisa'
                            ? `<span class="text-[9px] bg-orange-100 text-orange-700 font-bold px-1.5 py-0.5 rounded-full">ANVISA</span>`
                            : '';

                        // Informações extras para busca numérica
                        const eanInfo = r.matchType === 'ean' && r.data.ean_list?.length
                            ? `<span class="text-[10px] font-mono text-blue-600">${r.data.ean_list.join(', ')}</span>`
                            : '';
                        const anvisaInfo = (r.matchType === 'anvisa' || r.matchType === 'ean') && r.data.registro_anvisa
                            ? `<span class="text-[10px] font-mono text-orange-600">Reg. ${r.data.registro_anvisa}</span>`
                            : '';

                        return `<button type="button"
                            data-med-name="${displayName.replace(/"/g, '&quot;')}"
                            data-med-ean="${(r.data.ean_list || []).join(',')}"
                            data-med-anvisa="${r.data.registro_anvisa || ''}"
                            class="w-full text-left px-3 py-2.5 hover:bg-emerald-50 flex items-start gap-2 border-b border-slate-100 last:border-0 transition-colors">
                            <div class="flex-1 min-w-0">
                                <div class="flex items-center gap-1.5 flex-wrap">
                                    <span class="font-semibold text-slate-800">${displayName}</span>
                                    ${sourceBadge}${matchBadge}
                                </div>
                                ${subLine ? `<div class="text-[11px] mt-0.5">${subLine}</div>` : ''}
                                ${details ? `<div class="text-[11px] text-slate-400 mt-0.5">${details}</div>` : ''}
                                <div class="flex items-center gap-2 mt-0.5 flex-wrap">
                                    ${mfr ? `<span class="text-[10px] text-slate-400">${mfr}</span>` : ''}
                                    ${eanInfo}${anvisaInfo}
                                </div>
                            </div>
                        </button>`;
                    }).join('');

                    medResults.querySelectorAll('[data-med-name]').forEach(btn => {
                        btn.addEventListener('mousedown', (e) => {
                            e.preventDefault(); // evita blur antes do click
                            medInput.value = btn.dataset.medName;
                            typeBadge.classList.add('hidden');
                            medResults.classList.add('hidden');
                        });
                    });
                } catch (e) {
                    console.error('[StockEntry] Erro na busca:', e);
                    medResults.innerHTML = `<div class="px-3 py-2 text-red-500 text-xs">Erro na pesquisa. Tente novamente.</div>`;
                }
            }, 320);
        });

        medInput.addEventListener('blur', () => setTimeout(() => medResults.classList.add('hidden'), 200));
        medInput.addEventListener('focus', () => {
            const term = medInput.value.trim();
            const minLen = /^\d+$/.test(term) ? 6 : 3;
            if (term.length >= minLen) medResults.classList.remove('hidden');
        });

        modal.querySelector('#se-cancel').onclick = () => modal.remove();
        modal.querySelector('#se-confirm').onclick = async () => {
            const v = (id) => modal.querySelector(id)?.value?.trim();
            const { sectorId, sectorName } = this._readSector(modal.querySelector('#se-sector'));
            const btn = modal.querySelector('#se-confirm');
            btn.disabled = true; btn.textContent = 'Salvando…';
            try {
                await addStockEntry(state.establishmentId, {
                    medicationName: v('#se-med'),
                    lot:            v('#se-lot'),
                    expirationDate: v('#se-exp'),
                    quantity:       Number(modal.querySelector('#se-qty')?.value || 0),
                    minStock:       Number(modal.querySelector('#se-min')?.value || 0),
                    sectorId,
                    sectorName,
                    nfNumber:       v('#se-nf'),
                    unitCost:       Number(modal.querySelector('#se-cost')?.value || 0),
                    receivedBy:     state.user?.uid,
                });
                modal.remove();
                if (window.Toast) window.Toast.success('Estoque registrado com sucesso.');
                await this._openStockModule('inventory');
            } catch (err) {
                btn.disabled = false; btn.textContent = 'Registrar Entrada';
                if (window.Toast) window.Toast.error(err.message);
            }
        };
    }

    // ── Receber NF ────────────────────────────────────────────────────────────

    _renderReceiveForm(container) {
        container.innerHTML = `
            <div class="max-w-lg">
                <p class="text-sm text-slate-500 mb-4">
                    Use o formulário de <strong>Entrada de Estoque</strong> na aba Inventário para registrar o recebimento de uma NF.
                    O lote, validade e custo unitário ficam vinculados à NF.
                </p>
                <button onclick="window._pharmacyDashboard?._openStockModule('inventory')"
                    class="text-xs font-bold px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white transition flex items-center gap-2">
                    <i data-lucide="package-plus" class="w-4 h-4"></i> Ir para Inventário → Entrada
                </button>
            </div>`;
        if (window.lucide) window.lucide.createIcons();
    }

    // ── Pedidos ao Almoxarifado ───────────────────────────────────────────────

    async _renderOrders(container) {
        const [orders, lowStock] = await Promise.all([
            fetchPurchaseOrders(state.establishmentId),
            fetchLowStock(state.establishmentId),
        ]);

        const suggestHtml = lowStock.length === 0 ? '' : `
            <div class="mb-4 p-3 bg-orange-50 border border-orange-200 rounded-xl">
                <p class="text-xs font-bold text-orange-800 mb-2">⚠️ Sugestões automáticas (abaixo do mínimo)</p>
                <div class="flex flex-wrap gap-2">
                    ${lowStock.map(s => `
                        <button onclick="window._pharmacyDashboard?._createSuggestedOrder('${s.medicationName}','${s.sectorId}','${s.sectorName}', ${s.minStock})"
                            class="text-[10px] font-bold px-2 py-1 rounded-lg bg-orange-200 hover:bg-orange-300 text-orange-900 transition">
                            + Pedir ${s.medicationName} (${s.quantity}/${s.minStock})
                        </button>`).join('')}
                </div>
            </div>`;

        const ordersHtml = orders.length === 0
            ? `<p class="text-sm text-slate-400 text-center py-8">Nenhum pedido registrado.</p>`
            : `<table class="w-full text-xs border-collapse">
                <thead class="bg-slate-100">
                    <tr>
                        <th class="px-3 py-2 text-left font-bold text-slate-600">Medicamento</th>
                        <th class="px-3 py-2 text-left font-bold text-slate-600">Setor</th>
                        <th class="px-3 py-2 text-right font-bold text-slate-600">Qtd</th>
                        <th class="px-3 py-2 text-center font-bold text-slate-600">Status</th>
                        <th class="px-3 py-2 text-center font-bold text-slate-600">Ação</th>
                    </tr>
                </thead>
                <tbody>${orders.map(o => {
                    const date = o.requestedAt?.toDate ? o.requestedAt.toDate().toLocaleDateString('pt-BR') : '—';
                    const isPending = o.status === 'pendente';
                    return `<tr class="border-b border-slate-100 hover:bg-slate-50">
                        <td class="px-3 py-2 font-semibold text-slate-800">${o.medicationName}</td>
                        <td class="px-3 py-2 text-slate-600">${o.sectorName}</td>
                        <td class="px-3 py-2 text-right font-bold">${o.requestedQty}</td>
                        <td class="px-3 py-2 text-center">
                            <span class="text-[10px] font-bold px-2 py-0.5 rounded-full ${isPending ? 'bg-amber-100 text-amber-700' : 'bg-emerald-100 text-emerald-700'}">
                                ${isPending ? 'Pendente' : 'Atendido'}
                            </span>
                        </td>
                        <td class="px-3 py-2 text-center">
                            ${isPending ? `<button onclick="window._pharmacyDashboard?._attendOrder('${o.id}')"
                                class="text-[10px] font-bold px-2 py-0.5 rounded-lg bg-slate-200 hover:bg-slate-300 text-slate-700 transition">
                                Marcar Atendido
                            </button>` : `<span class="text-[10px] text-slate-400">${o.attendedAt?.toDate ? o.attendedAt.toDate().toLocaleDateString('pt-BR') : ''}</span>`}
                        </td>
                    </tr>`;
                }).join('')}</tbody>
            </table>`;

        container.innerHTML = `
            <div class="space-y-4">
                <div class="flex justify-between items-center">
                    <h4 class="text-sm font-black text-slate-800">Pedidos ao Almoxarifado</h4>
                    <button onclick="window._pharmacyDashboard?._openNewOrderModal()"
                        class="text-xs font-bold px-3 py-1.5 rounded-lg bg-violet-600 hover:bg-violet-700 text-white transition flex items-center gap-1">
                        <i data-lucide="plus" class="w-3.5 h-3.5"></i> Novo Pedido
                    </button>
                </div>
                ${suggestHtml}
                ${ordersHtml}
            </div>`;
        if (window.lucide) window.lucide.createIcons();
    }

    async _createSuggestedOrder(medicationName, sectorId, sectorName, minStock) {
        try {
            await createPurchaseOrder(state.establishmentId, {
                medicationName, sectorId, sectorName,
                requestedQty: minStock * 2,
                requestedBy: state.user?.uid,
                notes: 'Gerado automaticamente — abaixo do estoque mínimo',
            });
            if (window.Toast) window.Toast.success('Pedido criado.');
            await this._openStockModule('orders');
        } catch (err) {
            if (window.Toast) window.Toast.error(err.message);
        }
    }

    async _attendOrder(orderId) {
        try {
            await attendPurchaseOrder(state.establishmentId, orderId);
            if (window.Toast) window.Toast.success('Pedido marcado como atendido.');
            await this._openStockModule('orders');
        } catch (err) {
            if (window.Toast) window.Toast.error(err.message);
        }
    }

    async _openNewOrderModal() {
        await this._loadSectors();
        const modal = document.createElement('div');
        modal.className = 'fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4';
        modal.innerHTML = `
            <div class="bg-white rounded-2xl shadow-2xl w-full max-w-md p-6 space-y-4">
                <h3 class="font-black text-slate-800">Novo Pedido ao Almoxarifado</h3>
                <div class="space-y-3">
                    <div class="relative">
                        <label class="text-xs font-bold text-slate-600 block mb-1">Medicamento *</label>
                        <div class="relative">
                            <input id="ord-med" type="text" autocomplete="off"
                                placeholder="Nome comercial, substância, EAN ou Reg. ANVISA…"
                                class="w-full border border-slate-300 rounded-lg pl-3 pr-8 py-2 text-sm focus:ring-2 focus:ring-violet-400 outline-none">
                            <span id="ord-med-type-badge" class="hidden absolute right-2 top-1/2 -translate-y-1/2 text-[9px] font-bold px-1.5 py-0.5 rounded-full pointer-events-none"></span>
                        </div>
                        <div id="ord-med-results" class="hidden absolute z-20 w-full bg-white border border-slate-200 rounded-xl shadow-xl mt-1 max-h-56 overflow-y-auto text-sm"></div>
                    </div>
                    <div class="grid grid-cols-2 gap-3">
                        <div>
                            <label class="text-xs font-bold text-slate-600 block mb-1">Quantidade *</label>
                            <input id="ord-qty" type="number" min="1" placeholder="0"
                                class="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-violet-400 outline-none font-bold">
                        </div>
                        <div>
                            <label class="text-xs font-bold text-slate-600 block mb-1">Setor</label>
                            ${this._sectorSelectHtml('ord-sector', 'focus:ring-violet-400')}
                        </div>
                    </div>
                    <div>
                        <label class="text-xs font-bold text-slate-600 block mb-1">Observações</label>
                        <textarea id="ord-notes" rows="2" class="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-violet-400 outline-none resize-none"></textarea>
                    </div>
                </div>
                <div class="flex gap-2">
                    <button id="ord-cancel" class="flex-1 text-xs font-bold px-3 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600 transition">Cancelar</button>
                    <button id="ord-confirm" class="flex-1 text-xs font-bold px-3 py-2 rounded-lg bg-violet-600 hover:bg-violet-700 text-white transition">Criar Pedido</button>
                </div>
            </div>`;
        document.body.appendChild(modal);

        // ── Autocomplete CMED para #ord-med ───────────────────────────────────
        const ordInput     = modal.querySelector('#ord-med');
        const ordResults   = modal.querySelector('#ord-med-results');
        const ordTypeBadge = modal.querySelector('#ord-med-type-badge');
        let _ordTimer = null;

        const _ordUpdateBadge = (term) => {
            if (!term || term.length < 2) { ordTypeBadge.classList.add('hidden'); return; }
            const t = detectSearchType(term);
            ordTypeBadge.classList.remove('hidden');
            ordTypeBadge.className = ordTypeBadge.className.replace(/bg-\S+|text-[a-z]+-\d+/g, '');
            if (t === 'ean')    { ordTypeBadge.textContent = 'EAN';    ordTypeBadge.classList.add('bg-blue-100','text-blue-700'); }
            else if (t === 'anvisa') { ordTypeBadge.textContent = 'ANVISA'; ordTypeBadge.classList.add('bg-orange-100','text-orange-700'); }
            else { ordTypeBadge.classList.add('hidden'); }
        };

        ordInput.addEventListener('input', () => {
            clearTimeout(_ordTimer);
            const term = ordInput.value.trim();
            _ordUpdateBadge(term);
            const minLen = /^\d+$/.test(term) ? 6 : 3;
            if (term.length < minLen) { ordResults.classList.add('hidden'); return; }
            ordResults.innerHTML = `<div class="px-3 py-2 text-slate-400 text-xs italic">Pesquisando…</div>`;
            ordResults.classList.remove('hidden');
            _ordTimer = setTimeout(async () => {
                try {
                    const results = genericizeResults(await searchMedications(term, 'prescricao', {
                        institutionId: state.establishmentId,
                        includeGlobal: true,
                    }), await loadActiveCatalog());
                    if (!results.length) {
                        ordResults.innerHTML = `<div class="px-3 py-2 text-slate-400 text-xs">Nenhum resultado. Continue digitando o nome.</div>`;
                        return;
                    }
                    ordResults.innerHTML = results.slice(0, 12).map(r => {
                        const tradeName  = r.data.trade_name || '';
                        const substance  = r.data.name || '';
                        const display    = tradeName || substance;
                        const sub        = tradeName && substance && tradeName !== substance ? `Substância: ${substance}` : '';
                        const detail     = [r.data.concentration, r.data.form].filter(Boolean).join(' · ');
                        const matchBadge = r.matchType === 'ean'
                            ? `<span class="text-[9px] bg-blue-100 text-blue-700 font-bold px-1 rounded ml-1">EAN</span>`
                            : r.matchType === 'anvisa'
                            ? `<span class="text-[9px] bg-orange-100 text-orange-700 font-bold px-1 rounded ml-1">ANVISA</span>`
                            : '';
                        const srcBadge = r.source === 'institutional' || r.source === 'regular'
                            ? `<span class="text-[9px] bg-emerald-100 text-emerald-700 font-bold px-1.5 py-0.5 rounded-full">PADRÃO</span>`
                            : `<span class="text-[9px] bg-slate-100 text-slate-500 font-bold px-1.5 py-0.5 rounded-full">CMED</span>`;
                        return `<button type="button" data-med-name="${display.replace(/"/g,'&quot;')}"
                            class="w-full text-left px-3 py-2.5 hover:bg-violet-50 flex items-start gap-2 border-b border-slate-100 last:border-0 transition-colors">
                            <div class="flex-1 min-w-0">
                                <div class="flex items-center gap-1 flex-wrap">
                                    <span class="font-semibold text-slate-800">${display}</span>${matchBadge}${srcBadge}
                                </div>
                                ${sub    ? `<div class="text-[10px] text-slate-500 mt-0.5">${sub}</div>` : ''}
                                ${detail ? `<div class="text-[10px] text-slate-400">${detail}</div>` : ''}
                            </div>
                        </button>`;
                    }).join('');
                    ordResults.querySelectorAll('[data-med-name]').forEach(btn => {
                        btn.addEventListener('mousedown', e => {
                            e.preventDefault();
                            ordInput.value = btn.dataset.medName;
                            ordTypeBadge.classList.add('hidden');
                            ordResults.classList.add('hidden');
                        });
                    });
                } catch (e) {
                    ordResults.innerHTML = `<div class="px-3 py-2 text-red-500 text-xs">Erro na pesquisa.</div>`;
                }
            }, 320);
        });
        ordInput.addEventListener('blur',  () => setTimeout(() => ordResults.classList.add('hidden'), 200));
        ordInput.addEventListener('focus', () => {
            const term = ordInput.value.trim();
            const minLen = /^\d+$/.test(term) ? 6 : 3;
            if (term.length >= minLen) ordResults.classList.remove('hidden');
        });

        modal.querySelector('#ord-cancel').onclick = () => modal.remove();
        modal.querySelector('#ord-confirm').onclick = async () => {
            const med   = modal.querySelector('#ord-med').value.trim();
            const qty   = Number(modal.querySelector('#ord-qty').value);
            const { sectorId, sectorName } = this._readSector(modal.querySelector('#ord-sector'));
            const notes = modal.querySelector('#ord-notes').value.trim();
            if (!med || !qty) { if (window.Toast) window.Toast.error('Preencha medicamento e quantidade.'); return; }
            const btn = modal.querySelector('#ord-confirm');
            btn.disabled = true; btn.textContent = 'Salvando…';
            try {
                await createPurchaseOrder(state.establishmentId, {
                    medicationName: med,
                    requestedQty:   qty,
                    sectorId,
                    sectorName,
                    sectorId:       sector.toLowerCase().replace(/\s+/g, '_'),
                    requestedBy:    state.user?.uid,
                    notes,
                });
                modal.remove();
                if (window.Toast) window.Toast.success('Pedido criado.');
                await this._openStockModule('orders');
            } catch (err) {
                btn.disabled = false; btn.textContent = 'Criar Pedido';
                if (window.Toast) window.Toast.error(err.message);
            }
        };
    }

    // ── Alertas ───────────────────────────────────────────────────────────────

    async _renderAlerts(container) {
        const [expiring30, expiring60, lowStock] = await Promise.all([
            fetchExpiringStock(state.establishmentId, 30),
            fetchExpiringStock(state.establishmentId, 60),
            fetchLowStock(state.establishmentId),
        ]);

        const alertSection = (title, color, items, renderFn) =>
            items.length === 0 ? '' : `
                <div class="mb-4">
                    <h4 class="text-xs font-black text-slate-700 mb-2 uppercase tracking-wider">${title} (${items.length})</h4>
                    <div class="space-y-1.5">${items.map(renderFn).join('')}</div>
                </div>`;

        const expRow = s => {
            const daysLeft = Math.ceil((new Date(s.expirationDate + 'T00:00:00') - new Date()) / 86400000);
            const color = daysLeft <= 0 ? 'border-red-200 bg-red-50' : daysLeft <= 30 ? 'border-amber-200 bg-amber-50' : 'border-orange-200 bg-orange-50';
            return `<div class="flex items-center justify-between px-3 py-2 rounded-lg border ${color} text-xs">
                <span class="font-semibold text-slate-800">${s.medicationName}</span>
                <span class="text-slate-500 text-[10px]">Lote ${s.lot} · ${s.sectorName}</span>
                <span class="font-bold ${daysLeft <= 0 ? 'text-red-700' : 'text-amber-700'}">${daysLeft <= 0 ? 'VENCIDO' : daysLeft + ' dias'}</span>
            </div>`;
        };

        const lowRow = s => `
            <div class="flex items-center justify-between px-3 py-2 rounded-lg border border-orange-200 bg-orange-50 text-xs">
                <span class="font-semibold text-slate-800">${s.medicationName}</span>
                <span class="text-slate-500 text-[10px]">${s.sectorName}</span>
                <span class="font-bold text-orange-700">${s.quantity} / mín ${s.minStock}</span>
            </div>`;

        const expired = expiring30.filter(s => new Date(s.expirationDate + 'T00:00:00') < new Date());
        const exp30   = expiring30.filter(s => new Date(s.expirationDate + 'T00:00:00') >= new Date());
        const exp60   = expiring60.filter(s => !expiring30.find(e => e.id === s.id));

        const html = [
            alertSection('🔴 VENCIDOS',         'red',    expired, expRow),
            alertSection('🟡 Vencem em 30 dias', 'amber',  exp30,   expRow),
            alertSection('🟠 Vencem em 31–60 dias','orange',exp60,  expRow),
            alertSection('📉 Estoque Baixo',     'orange', lowStock, lowRow),
        ].join('') || `<p class="text-sm text-slate-400 text-center py-10">✅ Nenhum alerta de estoque no momento.</p>`;

        container.innerHTML = `<div class="space-y-2">${html}</div>`;
    }

    // ── Dispensar FEFO ────────────────────────────────────────────────────────

    async _renderDispenseForm(container) {
        await this._loadSectors();
        container.innerHTML = `
            <div class="max-w-md space-y-4">
                <p class="text-xs text-slate-500">Registra saída de estoque com seleção automática de lote por FEFO (first-expired-first-out).</p>
                <div class="space-y-3">
                    <div class="relative">
                        <label class="text-xs font-bold text-slate-600 block mb-1">Medicamento *</label>
                        <input id="disp-med" type="text" autocomplete="off"
                            placeholder="Digite para buscar no estoque…"
                            class="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-violet-400 outline-none">
                        <div id="disp-med-results" class="hidden absolute z-20 w-full bg-white border border-slate-200 rounded-xl shadow-xl mt-1 max-h-52 overflow-y-auto text-sm"></div>
                        <p class="text-[10px] text-slate-400 mt-1">Mostra apenas itens com estoque disponível neste setor</p>
                    </div>
                    <div class="grid grid-cols-2 gap-3">
                        <div>
                            <label class="text-xs font-bold text-slate-600 block mb-1">Quantidade *</label>
                            <input id="disp-qty" type="number" min="1" placeholder="0"
                                class="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-violet-400 outline-none font-bold">
                        </div>
                        <div>
                            <label class="text-xs font-bold text-slate-600 block mb-1">Setor</label>
                            ${this._sectorSelectHtml('disp-sector', 'focus:ring-violet-400')}
                        </div>
                    </div>
                    <div>
                        <label class="text-xs font-bold text-slate-600 block mb-1">Paciente</label>
                        <input id="disp-patient" type="text" placeholder="Nome do paciente"
                            class="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-violet-400 outline-none">
                    </div>
                </div>
                <div id="fefo-preview" class="hidden p-3 bg-violet-50 border border-violet-200 rounded-xl text-xs"></div>
                <div class="flex gap-2">
                    <button id="disp-preview-btn"
                        class="flex-1 text-xs font-bold px-3 py-2 rounded-lg bg-slate-200 hover:bg-slate-300 text-slate-700 transition">
                        Pré-visualizar FEFO
                    </button>
                    <button id="disp-confirm-btn"
                        class="flex-1 text-xs font-bold px-3 py-2 rounded-lg bg-violet-600 hover:bg-violet-700 text-white transition">
                        Dispensar
                    </button>
                </div>
                <div id="disp-result" class="hidden"></div>
            </div>`;
        if (window.lucide) window.lucide.createIcons();

        // ── Autocomplete do estoque para #disp-med ────────────────────────────
        const dispMedInput   = container.querySelector('#disp-med');
        const dispMedResults = container.querySelector('#disp-med-results');
        let _dispTimer = null;

        dispMedInput?.addEventListener('input', () => {
            clearTimeout(_dispTimer);
            const term = dispMedInput.value.trim();
            if (term.length < 2) { dispMedResults.classList.add('hidden'); return; }
            dispMedResults.innerHTML = `<div class="px-3 py-2 text-slate-400 text-xs italic">Buscando no estoque…</div>`;
            dispMedResults.classList.remove('hidden');
            _dispTimer = setTimeout(async () => {
                try {
                    // Busca no estoque da instituição (filtra por nome, case-insensitive)
                    const { sectorId } = this._readSector(container.querySelector('#disp-sector'));
                    const stock = await fetchStock(state.establishmentId, { sectorId });
                    const termL = term.toLowerCase();
                    // Deduplica por medicationName, soma quantidades disponíveis
                    const grouped = new Map();
                    for (const s of stock) {
                        if (s.quantity <= 0) continue;
                        const n = s.medicationName || '';
                        if (!n.toLowerCase().includes(termL)) continue;
                        const existing = grouped.get(n);
                        if (existing) {
                            existing.qty += s.quantity;
                            existing.lots++;
                        } else {
                            grouped.set(n, { qty: s.quantity, lots: 1, expiring: s.expirationDate });
                        }
                    }
                    if (!grouped.size) {
                        dispMedResults.innerHTML = `<div class="px-3 py-2 text-slate-400 text-xs">Nenhum item em estoque para "<strong>${term}</strong>".</div>`;
                        return;
                    }
                    dispMedResults.innerHTML = [...grouped.entries()].map(([name, info]) =>
                        `<button type="button" data-med-name="${name.replace(/"/g, '&quot;')}"
                            class="w-full text-left px-3 py-2 hover:bg-violet-50 flex items-center justify-between border-b border-slate-100 last:border-0 transition-colors">
                            <div>
                                <span class="font-semibold text-slate-800 text-sm">${name}</span>
                                <div class="text-[10px] text-slate-400 mt-0.5">${info.lots} lote${info.lots > 1 ? 's' : ''} · Val. mais próxima: ${info.expiring || '—'}</div>
                            </div>
                            <span class="text-xs font-bold ${info.qty <= 5 ? 'text-orange-600' : 'text-emerald-600'} ml-2 whitespace-nowrap">${info.qty} un.</span>
                        </button>`
                    ).join('');
                    dispMedResults.querySelectorAll('[data-med-name]').forEach(btn => {
                        btn.addEventListener('mousedown', e => {
                            e.preventDefault();
                            dispMedInput.value = btn.dataset.medName;
                            dispMedResults.classList.add('hidden');
                        });
                    });
                } catch (e) {
                    dispMedResults.innerHTML = `<div class="px-3 py-2 text-red-500 text-xs">Erro ao buscar estoque.</div>`;
                }
            }, 300);
        });
        dispMedInput?.addEventListener('blur',  () => setTimeout(() => dispMedResults.classList.add('hidden'), 200));
        dispMedInput?.addEventListener('focus', () => { if ((dispMedInput.value.trim().length) >= 2) dispMedResults.classList.remove('hidden'); });

        const previewBtn = container.querySelector('#disp-preview-btn');
        const confirmBtn = container.querySelector('#disp-confirm-btn');

        previewBtn?.addEventListener('click', async () => {
            const med = container.querySelector('#disp-med')?.value?.trim();
            const { sectorId } = this._readSector(container.querySelector('#disp-sector'));
            if (!med) { if (window.Toast) window.Toast.error('Informe o medicamento.'); return; }

            const lots = await fetchFefoLots(state.establishmentId, med, sectorId);
            const preview = document.getElementById('fefo-preview');
            if (!preview) return;

            if (lots.length === 0) {
                preview.innerHTML = `<p class="text-red-600 font-bold">Nenhum lote disponível para "${med}" no setor "${sector || 'central'}".</p>`;
            } else {
                preview.innerHTML = `<p class="font-bold text-violet-800 mb-2">Lotes disponíveis (ordem FEFO):</p>
                    ${lots.map((l, i) => `<div class="flex justify-between py-0.5 ${i === 0 ? 'font-bold text-violet-700' : 'text-slate-600'}">
                        <span>${i === 0 ? '▶ ' : ''}Lote ${l.lot}</span>
                        <span>Val: ${l.expirationDate}</span>
                        <span>${l.quantity} un.</span>
                    </div>`).join('')}`;
            }
            preview.classList.remove('hidden');
        });

        confirmBtn?.addEventListener('click', async () => {
            const med        = container.querySelector('#disp-med')?.value?.trim();
            const qty        = Number(container.querySelector('#disp-qty')?.value || 0);
            const { sectorId, sectorName: sectorRaw } = this._readSector(container.querySelector('#disp-sector'));
            const patientName= container.querySelector('#disp-patient')?.value?.trim();

            if (!med || !qty) { if (window.Toast) window.Toast.error('Preencha medicamento e quantidade.'); return; }
            confirmBtn.disabled = true; confirmBtn.textContent = 'Processando…';
            try {
                const consumed = await dispense(state.establishmentId, {
                    medicationName: med, quantity: qty,
                    sectorId, sectorName: sectorRaw,
                    patientName: patientName || null,
                    technicianId: state.user?.uid,
                });
                const result = document.getElementById('disp-result');
                if (result) {
                    result.innerHTML = `<div class="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-xs">
                        <p class="font-bold text-emerald-800 mb-1">✓ Dispensação registrada</p>
                        ${consumed.map(c => `<div class="text-emerald-700">Lote ${c.lot} — ${c.dispensed} un. (val: ${c.expirationDate})</div>`).join('')}
                    </div>`;
                    result.classList.remove('hidden');
                }
                if (window.Toast) window.Toast.success('Dispensação registrada com FEFO.');
            } catch (err) {
                if (window.Toast) window.Toast.error(err.message);
            } finally {
                confirmBtn.disabled = false; confirmBtn.textContent = 'Dispensar';
            }
        });
    }

    async _generateAndDownloadSngpc(yearMonth) {
        if (window.Toast) window.Toast.info?.('Gerando XML SNGPC…');
        try {
            const instData = {
                cnpj:        state.config?.cnpj        || '',
                razaoSocial: state.config?.name         || state.config?.hospital_name || '',
                cnes:        state.config?.cnes         || '',
            };
            const xml = await generateSngpcXml(state.establishmentId, yearMonth, instData);

            // Download do arquivo
            const blob = new Blob([xml], { type: 'application/xml' });
            const url  = URL.createObjectURL(blob);
            const a    = document.createElement('a');
            a.href     = url;
            a.download = `SNGPC_${yearMonth}_${instData.cnpj || 'balanco'}.xml`;
            a.click();
            URL.revokeObjectURL(url);

            // Salva registro de geração
            await saveSngpcRecord(state.establishmentId, yearMonth, {});
            if (window.Toast) window.Toast.success('XML SNGPC gerado e baixado.');

            // Solicita número de protocolo ANVISA (opcional)
            const proto = prompt('XML baixado. Se já transmitiu ao portal SNGPC/ANVISA, informe o protocolo (ou cancele):');
            if (proto?.trim()) {
                await saveSngpcRecord(state.establishmentId, yearMonth, { protocoloAnvisa: proto.trim() });
                if (window.Toast) window.Toast.success('Protocolo ANVISA registrado.');
            }
        } catch (err) {
            if (window.Toast) window.Toast.error('Erro ao gerar XML: ' + err.message);
        }
    }
}
