// src/ui/PharmacyDashboard.js
// Dashboard da Farmácia Hospitalar — roteia para a aba inicial correta conforme
// as sub-permissões module_pharmacy_* do usuário logado.

import { state } from '../core/firebaseConfig.js';
import { initPharmacyModule } from '../modules/pharmacyModule.js';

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
        phase: 1,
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
        phase: 2,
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

    /** Abre um módulo específico (ou detecta o inicial pelo perfil) */
    openModule(moduleId) {
        const m = PHARMACY_MODULES.find(x => x.id === moduleId);
        if (!m) return;

        if (m.phase === 0) {
            // Módulo já construído — delega para o pharmacyModule existente
            this._activeModule = moduleId;
            this._showLegacyView(m.tab);
        } else {
            // Placeholder para fases futuras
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
}
