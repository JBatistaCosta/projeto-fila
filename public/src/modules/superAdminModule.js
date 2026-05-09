// src/modules/superAdminModule.js
// Entry point da página super_admin.html — gestão system-wide do Super Admin.
// Tabs: Medicamentos (medication_profiles), Configurações IA, Uso/Custos.

import { app, db, auth } from '../config/firebase.js';
import { onAuthStateChanged, signOut } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-auth.js";
import { doc, getDoc } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js";
import { MedicationProfilesPage } from '../ui/MedicationProfilesPage.js';
import { MedicationProfileModal } from '../ui/MedicationProfileModal.js';
import { SubstanceGroupsPage } from '../ui/SubstanceGroupsPage.js';
import { AiSettingsPage } from '../ui/AiSettingsPage.js';
import { AiUsagePage } from '../ui/AiUsagePage.js';
import { AiReviewQueuePage } from '../ui/AiReviewQueuePage.js';
import { listPendingReview } from '../services/medicationProfileService.js';

const TABS = {
    medications:  { label: 'Medicamentos',     icon: 'pill' },
    groups:       { label: 'Grupos (PA)',       icon: 'layers' },
    review_queue: { label: 'Fila de revisão',  icon: 'inbox' },
    ai_settings:  { label: 'Configurações IA', icon: 'sparkles' },
    ai_usage:     { label: 'Uso & Custos',     icon: 'bar-chart-3' },
};

let currentTab = 'medications';
let currentPage = null;

// ─────────────────────────────────────────────────────────────────────────────
// Auth + role check
// ─────────────────────────────────────────────────────────────────────────────
async function init() {
    onAuthStateChanged(auth, async (user) => {
        if (!user) {
            window.location.href = 'index.html';
            return;
        }
        // Verifica isSuperAdmin no documento user_profiles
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
        switchTab('medications');
        refreshPendingBadge();
    });
}

async function refreshPendingBadge() {
    try {
        const { profiles, groups } = await listPendingReview({ pageSize: 100 });
        const total = profiles.length + groups.length;
        const badge = document.getElementById('sa-pending-badge');
        if (!badge) return;
        if (total > 0) {
            badge.textContent = total > 99 ? '99+' : String(total);
            badge.classList.remove('hidden');
        } else {
            badge.classList.add('hidden');
        }
    } catch (_) {
        // falha silenciosa — badge é cosmético
    }
}

function renderShell(user) {
    const userBadge = document.getElementById('sa-user-badge');
    if (userBadge) userBadge.textContent = user.displayName || user.email || user.uid;

    const nav = document.getElementById('sa-nav');
    if (nav) {
        nav.innerHTML = Object.entries(TABS).map(([key, info]) => `
            <button data-tab="${key}" id="sa-nav-${key}"
                class="sa-nav-btn w-full flex items-center gap-3 px-4 py-3 rounded-lg text-sm font-medium transition-all duration-200 text-slate-400 hover:bg-slate-900 hover:text-white border border-transparent">
                <i data-lucide="${info.icon}" class="w-5 h-5"></i>
                <span class="flex-1 text-left">${info.label}</span>
                ${key === 'review_queue' ? '<span id="sa-pending-badge" class="hidden text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-amber-600 text-white min-w-[18px] text-center"></span>' : ''}
            </button>
        `).join('');
        nav.querySelectorAll('.sa-nav-btn').forEach(btn => {
            btn.addEventListener('click', () => switchTab(btn.dataset.tab));
        });
    }

    const logoutBtn = document.getElementById('sa-logout');
    if (logoutBtn) logoutBtn.addEventListener('click', async () => {
        await signOut(auth);
        window.location.href = 'index.html';
    });

    if (window.lucide) window.lucide.createIcons();
}

function switchTab(tabKey) {
    currentTab = tabKey;
    // Highlight nav
    document.querySelectorAll('.sa-nav-btn').forEach(btn => {
        if (btn.dataset.tab === tabKey) {
            btn.classList.remove('text-slate-400', 'border-transparent');
            btn.classList.add('bg-emerald-600', 'text-white', 'shadow-lg', 'shadow-emerald-900/30', 'border-emerald-500');
        } else {
            btn.classList.add('text-slate-400', 'border-transparent');
            btn.classList.remove('bg-emerald-600', 'text-white', 'shadow-lg', 'shadow-emerald-900/30', 'border-emerald-500');
        }
    });

    const main = document.getElementById('sa-main');
    if (!main) return;

    if (tabKey === 'medications') {
        currentPage = new MedicationProfilesPage(main, {
            onOpenMedication: (medId) => {
                const modal = new MedicationProfileModal(medId);
                modal.open();
            },
        });
        currentPage.render();
    } else if (tabKey === 'groups') {
        currentPage = new SubstanceGroupsPage(main);
        currentPage.render();
    } else if (tabKey === 'review_queue') {
        currentPage = new AiReviewQueuePage(main);
        currentPage.render();
        // Refresca badge após exibir a fila (user pode ter aceito/rejeitado items)
        setTimeout(refreshPendingBadge, 2000);
    } else if (tabKey === 'ai_settings') {
        currentPage = new AiSettingsPage(main);
        currentPage.render();
    } else if (tabKey === 'ai_usage') {
        currentPage = new AiUsagePage(main);
        currentPage.render();
    }

    if (window.lucide) window.lucide.createIcons();
}

window.saSwitchTab = switchTab;

init();
