// src/modules/superAdminModule.js
// Entry point da página super_admin.html — gestão system-wide do Super Admin.

import { app, db, auth } from '../config/firebase.js';
import { onAuthStateChanged, signOut } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-auth.js";
import { doc, getDoc } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js";
import { MedicationProfilesPage } from '../ui/MedicationProfilesPage.js';
import { MedicationProfileModal } from '../ui/MedicationProfileModal.js';
import { SubstanceGroupsPage } from '../ui/SubstanceGroupsPage.js';
import { AiSettingsPage } from '../ui/AiSettingsPage.js';
import { AiUsagePage } from '../ui/AiUsagePage.js';
import { AiReviewQueuePage } from '../ui/AiReviewQueuePage.js';
import { CmedUnknownTokensPage } from '../ui/CmedUnknownTokensPage.js';
import { TestNotesPage } from '../ui/TestNotesPage.js';
import { HighAlertRulesPage } from '../ui/HighAlertRulesPage.js';
import { HighAlertProfilesPage } from '../ui/HighAlertProfilesPage.js';
import { SubstancesPage } from '../ui/SubstancesPage.js';
import { DcbUpdatePage } from '../ui/DcbUpdatePage.js';
import { BulaLinksPage } from '../ui/BulaLinksPage.js';
import { BulaAnvisaImportPage } from '../ui/BulaAnvisaImportPage.js';
import { ExamesCatalogoPage } from '../ui/ExamesCatalogoPage.js';
import { GerenciadorClinicoPage } from '../ui/GerenciadorClinicoPage.js';
import { RevisaoCalculadorasPage } from '../ui/RevisaoCalculadorasPage.js';
import { RevisaoModelosPage } from '../ui/RevisaoModelosPage.js';
import { RevisaoLaudosUsPage } from '../ui/RevisaoLaudosUsPage.js';
import { NovidadesAdminPage } from '../ui/NovidadesAdminPage.js';
import { PosologiasBulaPage } from '../ui/PosologiasBulaPage.js';
import { listPendingReview } from '../services/medicationProfileService.js';
import { criarRoteador, lerRota } from '../utils/rotaUrl.js';

// ─── Estrutura de navegação em grupos ────────────────────────────────────────
const NAV_GROUPS = [
    {
        key:   'catalog',
        label: 'Catálogo',
        icon:  'database',
        tabs: [
            { key: 'medications',      label: 'Medicamentos',       icon: 'pill' },
            { key: 'groups',           label: 'Grupos (PA)',         icon: 'layers' },
            { key: 'substances',       label: 'Substâncias',         icon: 'beaker' },
            { key: 'dcb_update',       label: 'Atualizar DCB',       icon: 'clipboard-list' },
            { key: 'bula_links',       label: 'Bulas em lote',        icon: 'file-text' },
            { key: 'bula_anvisa',      label: 'Bulas da Anvisa',      icon: 'file-text' },
            { key: 'exames_tuss',      label: 'Exames TUSS/SUS',      icon: 'flask-conical' },
            { key: 'unknown_tokens',   label: 'Tokens parser',       icon: 'help-circle' },
        ],
    },
    {
        key:   'safety',
        label: 'Segurança',
        icon:  'shield-alert',
        tabs: [
            { key: 'high_alert_rules',    label: 'Regras Alto Risco',   icon: 'alert-triangle' },
            { key: 'high_alert_profiles', label: 'Meds Alto Risco',     icon: 'shield-x' },
            { key: 'gerenciador_clinico', label: 'Gerenciador clínico', icon: 'stethoscope' },
            { key: 'revisao_calculadoras', label: 'Revisão das calculadoras', icon: 'clipboard-check' },
            { key: 'modelos_prescricao', label: 'Modelos de prescrição', icon: 'pill' },
            { key: 'laudos_us_revisao', label: 'Modelos de laudo US', icon: 'pill' },
            { key: 'novidades', label: 'Novidades do sistema', icon: 'megaphone' },
            { key: 'posologias_bula', label: 'Posologias das bulas', icon: 'book-open-check' },
        ],
    },
    {
        key:   'ai',
        label: 'Inteligência Artificial',
        icon:  'sparkles',
        tabs: [
            { key: 'review_queue', label: 'Fila de revisão',  icon: 'inbox' },
            { key: 'ai_settings',  label: 'Configurações IA', icon: 'settings-2' },
            { key: 'ai_usage',     label: 'Uso & Custos',     icon: 'bar-chart-3' },
        ],
    },
    {
        key:   'dev',
        label: 'Desenvolvimento',
        icon:  'terminal',
        tabs: [
            { key: 'test_notes', label: 'Anotações de Teste', icon: 'notebook-pen' },
        ],
    },
];

// Estado local persistido em localStorage
let currentTab       = 'medications';
// Cada aba é uma entrada do histórico (super_admin.html#medications): Voltar, F5 e link levam à mesma aba (docs/navegacao-url.md).
const abaExiste = (k) => NAV_GROUPS.some(g => g.tabs.some(t => t.key === k));
const rota = criarRoteador({ aoMudar: (partes) => switchTab(abaExiste(partes[0]) ? partes[0] : 'medications', { daUrl: true }) });
let currentPage      = null;
let sidebarCollapsed = localStorage.getItem('sa_sidebar_collapsed') === '1';
const groupCollapsed = JSON.parse(localStorage.getItem('sa_group_collapsed') || '{}');

// ─────────────────────────────────────────────────────────────────────────────
// Auth + role check
// ─────────────────────────────────────────────────────────────────────────────
async function init() {
    onAuthStateChanged(auth, async (user) => {
        if (!user) {
            window.location.href = 'index.html';
            return;
        }
        try {
            const snap = await getDoc(doc(db, 'user_profiles', user.uid));
            const isSA = snap.exists() && snap.data().isSuperAdmin === true;
            if (!isSA) {
                document.body.innerHTML = `
                    <div class="h-screen flex items-center justify-center bg-slate-950 text-slate-100">
                        <div class="text-center max-w-md">
                            <div class="text-rose-500 text-5xl mb-3">⚠️</div>
                            <h1 class="text-2xl font-bold mb-2">Acesso negado</h1>
                            <p class="text-slate-400 mb-6">Esta área é exclusiva de Super Administradores.</p>
                            <a href="index.html" class="inline-block px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white">
                                Voltar ao app
                            </a>
                        </div>
                    </div>
                `;
                return;
            }
        } catch (err) {
            console.error('[SuperAdmin] erro verificando role:', err);
        }

        renderShell(user);
        switchTab(abaExiste(lerRota(location.hash)[0]) ? lerRota(location.hash)[0] : 'medications', { daUrl: true });
        refreshPendingBadge();
    });
}

// ─────────────────────────────────────────────────────────────────────────────
// Badge de pendentes
// ─────────────────────────────────────────────────────────────────────────────
async function refreshPendingBadge() {
    try {
        const { profiles, groups } = await listPendingReview({ pageSize: 100 });
        const total = profiles.length + groups.length;
        document.querySelectorAll('.sa-pending-badge').forEach(badge => {
            badge.textContent = total > 99 ? '99+' : String(total);
            badge.classList.toggle('hidden', total === 0);
        });
    } catch (_) {
        // cosmético — falha silenciosa
    }
}

// ─────────────────────────────────────────────────────────────────────────────
// Renderização da sidebar
// ─────────────────────────────────────────────────────────────────────────────
function renderShell(user) {
    const userBadge = document.getElementById('sa-user-badge');
    if (userBadge) userBadge.textContent = user.displayName || user.email || user.uid;

    _buildNav();
    _applySidebarCollapse();

    // Toggle colapso total da sidebar
    document.getElementById('sa-sidebar-toggle')?.addEventListener('click', () => {
        sidebarCollapsed = !sidebarCollapsed;
        localStorage.setItem('sa_sidebar_collapsed', sidebarCollapsed ? '1' : '0');
        _applySidebarCollapse();
    });

    document.getElementById('sa-logout')?.addEventListener('click', async () => {
        await signOut(auth);
        window.location.href = 'index.html';
    });

    if (window.lucide) window.lucide.createIcons();
}

function _buildNav() {
    const nav = document.getElementById('sa-nav');
    if (!nav) return;

    nav.innerHTML = NAV_GROUPS.map(group => {
        const isCollapsed = groupCollapsed[group.key] === true;
        const tabsHtml = group.tabs.map(tab => `
            <button
                data-tab="${tab.key}"
                id="sa-nav-${tab.key}"
                data-tooltip="${tab.label}"
                class="sa-nav-btn w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-sm font-medium
                       transition-all duration-150 text-slate-400 hover:bg-slate-800 hover:text-white border border-transparent">
                <i data-lucide="${tab.icon}" class="w-4 h-4 shrink-0"></i>
                <span class="sa-label flex-1 text-left truncate">${tab.label}</span>
                ${tab.key === 'review_queue' ? `
                    <span class="sa-pending-badge hidden text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-amber-600 text-white min-w-[18px] text-center leading-none"></span>
                ` : ''}
            </button>
        `).join('');

        return `
            <div class="sa-group mb-1" data-group="${group.key}">
                <button class="sa-group-header w-full flex items-center gap-2 px-3 py-1.5 text-[10px] font-bold uppercase tracking-widest text-slate-500 hover:text-slate-300 transition-colors rounded-md hover:bg-slate-800/40"
                    data-group="${group.key}">
                    <i data-lucide="${group.icon}" class="w-3.5 h-3.5 shrink-0"></i>
                    <span class="sa-group-header-label flex-1 text-left">${group.label}</span>
                    <i data-lucide="${isCollapsed ? 'chevron-right' : 'chevron-down'}"
                       class="w-3 h-3 sa-group-chevron transition-transform shrink-0"></i>
                </button>
                <div class="sa-group-children pl-1 space-y-0.5 mt-0.5 ${isCollapsed ? 'sa-group-collapsed' : ''}">
                    ${tabsHtml}
                </div>
            </div>
        `;
    }).join('');

    // Eventos de tab
    nav.querySelectorAll('.sa-nav-btn').forEach(btn => {
        btn.addEventListener('click', () => switchTab(btn.dataset.tab));
    });

    // Eventos de colapso de grupo
    nav.querySelectorAll('.sa-group-header').forEach(btn => {
        btn.addEventListener('click', () => _toggleGroup(btn.dataset.group));
    });
}

function _toggleGroup(groupKey) {
    const aside = document.getElementById('sa-aside');
    // No modo colapsado total da sidebar, grupos não colapsam individualmente
    if (aside?.classList.contains('sa-collapsed')) return;

    groupCollapsed[groupKey] = !groupCollapsed[groupKey];
    localStorage.setItem('sa_group_collapsed', JSON.stringify(groupCollapsed));

    const groupEl = document.querySelector(`.sa-group[data-group="${groupKey}"]`);
    if (!groupEl) return;

    const children = groupEl.querySelector('.sa-group-children');
    const chevron  = groupEl.querySelector('.sa-group-chevron');
    const isNowCollapsed = groupCollapsed[groupKey];

    children?.classList.toggle('sa-group-collapsed', isNowCollapsed);
    if (chevron) {
        chevron.setAttribute('data-lucide', isNowCollapsed ? 'chevron-right' : 'chevron-down');
        if (window.lucide) window.lucide.createIcons();
    }
}

function _applySidebarCollapse() {
    const aside  = document.getElementById('sa-aside');
    const toggle = document.getElementById('sa-sidebar-toggle');
    if (!aside) return;

    aside.classList.toggle('sa-collapsed', sidebarCollapsed);

    // Troca o ícone do botão de toggle
    const iconEl = document.getElementById('sa-toggle-icon');
    if (iconEl) {
        iconEl.setAttribute('data-lucide', sidebarCollapsed ? 'chevron-right' : 'chevron-left');
        if (window.lucide) window.lucide.createIcons();
    }

    // No modo colapsado, mostra o botão de toggle mesmo sem label (ele está na .sa-label)
    // Garante que o botão de toggle seja sempre visível
    if (toggle) {
        toggle.classList.toggle('sa-label', false); // nunca esconde o toggle
    }
}

// ─────────────────────────────────────────────────────────────────────────────
// Troca de tab
// ─────────────────────────────────────────────────────────────────────────────
function switchTab(tabKey, { daUrl = false } = {}) {
    currentTab = tabKey;
    rota.ir([tabKey], { substituir: daUrl });   // clique = nova entrada; abertura/Voltar = só alinha o endereço

    document.querySelectorAll('.sa-nav-btn').forEach(btn => {
        const active = btn.dataset.tab === tabKey;
        btn.classList.toggle('bg-emerald-600',          active);
        btn.classList.toggle('text-white',              active);
        btn.classList.toggle('shadow-lg',               active);
        btn.classList.toggle('shadow-emerald-900/30',   active);
        btn.classList.toggle('border-emerald-500',      active);
        btn.classList.toggle('text-slate-400',         !active);
        btn.classList.toggle('border-transparent',     !active);
    });

    const main = document.getElementById('sa-main');
    if (!main) return;
    currentPage?.destroy?.(); // ex.: para de vigiar a pasta Downloads ao trocar de aba

    if (tabKey === 'medications') {
        currentPage = new MedicationProfilesPage(main, {
            onOpenMedication: (medId) => new MedicationProfileModal(medId).open(),
        });
        currentPage.render();
    } else if (tabKey === 'groups') {
        currentPage = new SubstanceGroupsPage(main);
        currentPage.render();
    } else if (tabKey === 'unknown_tokens') {
        currentPage = new CmedUnknownTokensPage(main);
        currentPage.render();
    } else if (tabKey === 'review_queue') {
        currentPage = new AiReviewQueuePage(main);
        currentPage.render();
        setTimeout(refreshPendingBadge, 2000);
    } else if (tabKey === 'ai_settings') {
        currentPage = new AiSettingsPage(main);
        currentPage.render();
    } else if (tabKey === 'ai_usage') {
        currentPage = new AiUsagePage(main);
        currentPage.render();
    } else if (tabKey === 'test_notes') {
        currentPage = new TestNotesPage(main);
        currentPage.render();
    } else if (tabKey === 'high_alert_rules') {
        currentPage = new HighAlertRulesPage(main);
        currentPage.render();
    } else if (tabKey === 'high_alert_profiles') {
        currentPage = new HighAlertProfilesPage(main);
        currentPage.render();
    } else if (tabKey === 'substances') {
        currentPage = new SubstancesPage(main);
        currentPage.render();
    } else if (tabKey === 'bula_links') {
        currentPage = new BulaLinksPage(main);
        currentPage.render();
    } else if (tabKey === 'bula_anvisa') {
        currentPage = new BulaAnvisaImportPage(main);
        currentPage.render();
    } else if (tabKey === 'exames_tuss') {
        currentPage = new ExamesCatalogoPage(main);
        currentPage.render();
    } else if (tabKey === 'gerenciador_clinico') {
        currentPage = new GerenciadorClinicoPage(main);
        currentPage.render();
    } else if (tabKey === 'revisao_calculadoras') {
        currentPage = new RevisaoCalculadorasPage(main);
        currentPage.render();
    } else if (tabKey === 'modelos_prescricao') {
        currentPage = new RevisaoModelosPage(main);
        currentPage.render();
    } else if (tabKey === 'laudos_us_revisao') {
        currentPage = new RevisaoLaudosUsPage(main);
        currentPage.render();
    } else if (tabKey === 'novidades') {
        currentPage = new NovidadesAdminPage(main);
        currentPage.render();
    } else if (tabKey === 'posologias_bula') {
        currentPage = new PosologiasBulaPage(main);
        currentPage.render();
    } else if (tabKey === 'dcb_update') {
        currentPage = new DcbUpdatePage(main);
        currentPage.render();
    }

    if (window.lucide) window.lucide.createIcons();
}

window.saSwitchTab = switchTab;

init();
