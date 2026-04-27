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
        phase: 3,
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
        window._pharmacyDashboard = this;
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
