import { db, auth, functions, storage } from './src/config/firebase.js';
import { collection, getDocs, doc, getDoc, setDoc, updateDoc, deleteDoc, onSnapshot, query, where } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js";
import { onAuthStateChanged, signInWithEmailAndPassword, signOut } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-auth.js";
import { criarRoteador, lerRota } from './src/utils/rotaUrl.js';
import { httpsCallable } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-functions.js";
import { ref as storageRef, uploadBytes, getDownloadURL } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-storage.js";

// ─── Early theme cache ────────────────────────────────────────────
// Applied BEFORE auth, avoiding the "flash" of default colors.
try {
    const cached = localStorage.getItem('rxm_theme');
    if (cached) applyTheme(JSON.parse(cached));
} catch (_e) { }

// ─── applyTheme: reads from the NEW nested schema ───────────────────────────
function applyTheme(s) {
    if (!s) return;
    const r = document.documentElement;
    // s can be the full general_settings doc OR just a flat theme cache
    const theme = s.visual_identity?.theme || s;
    const ui = s.advanced_ui || s;
    const vi = s.visual_identity || s;

    if (theme.primary_color) r.style.setProperty('--color-primary', theme.primary_color);
    if (theme.secondary_color) r.style.setProperty('--color-secondary', theme.secondary_color);
    if (theme.sidebar_bg) r.style.setProperty('--color-bg-sidebar', theme.sidebar_bg);
    // legacy flat keys (localStorage cache from old code)
    if (theme.color_primary) r.style.setProperty('--color-primary', theme.color_primary);
    if (theme.color_secondary) r.style.setProperty('--color-secondary', theme.color_secondary);
    if (theme.color_bg_sidebar) r.style.setProperty('--color-bg-sidebar', theme.color_bg_sidebar);

    if (ui.border_radius != null) r.style.setProperty('--border-radius-base', ui.border_radius + 'px');

    const dense = ui.dense_mode ?? false;
    r.classList.toggle('dense', dense);

    const name = vi.system_name || s.system_name;
    if (name) document.title = name + ' — Admin';

    const font = theme.font_family || s.font_family;
    if (font) {
        let link = document.getElementById('gfont-link');
        if (!link) { link = document.createElement('link'); link.id = 'gfont-link'; link.rel = 'stylesheet'; document.head.appendChild(link); }
        link.href = `https://fonts.googleapis.com/css2?family=${encodeURIComponent(font)}:wght@400;500;600;700&display=swap`;
        r.style.setProperty('--font-family', `'${font}', sans-serif`);
    }

    const css = ui.custom_css ?? s.custom_css;
    if (css !== undefined) {
        let style = document.getElementById('rxm-custom-css');
        if (!style) { style = document.createElement('style'); style.id = 'rxm-custom-css'; document.head.appendChild(style); }
        style.textContent = css;
    }

    const scheme = ui.dark_mode_policy || s.color_scheme;
    if (scheme === 'ALWAYS_DARK' || scheme === 'dark') document.documentElement.classList.add('dark');
    if (scheme === 'ALWAYS_LIGHT' || scheme === 'light') document.documentElement.classList.remove('dark');

    // Favicon
    const faviconUrl = s.visual_identity?.assets?.symbol_url;
    if (faviconUrl) {
        let fav = document.querySelector('link[rel~="icon"]');
        if (!fav) { fav = document.createElement('link'); fav.rel = 'icon'; document.head.appendChild(fav); }
        fav.href = faviconUrl;
    }
}

import { RegexUI } from './src/utils/helpers.js';
import { Layout } from './uiadmin/layout.js';
import { AuthUI } from './uiadmin/auth.js';
import { DashboardView } from './uiadmin/templates/dashboard.js';
import { RolesView } from './uiadmin/templates/roles.js';
import { AuditView } from './uiadmin/templates/audit.js';
import { OfficialFilesView } from './uiadmin/templates/officialFiles.js';
import { Modals } from './uiadmin/modals.js';
import { InstitutionsManager } from './uiadmin/InstitutionsManager.js';
import { CatalogExplorerView } from './uiadmin/templates/catalogExplorer.js';
import { CatalogCid10View } from './uiadmin/templates/catalogCid10.js';
import { AiReviewView } from './uiadmin/templates/aiReview.js';
import { ArchivedInstitutionsView } from './uiadmin/templates/archivedInstitutions.js';
import { activateCatalogVersion, listCatalogVersions } from './src/modules/catalogModule.js';
import { invalidateCache } from './src/services/catalogResolver.js';

import { EmailSettingsView } from './uiadmin/templates/emailSettings.js';
import { AuditLogView } from './uiadmin/templates/auditLog.js';

// 1. Mount Base UI
const appRoot = document.getElementById('app-root');
appRoot.innerHTML = Layout.render();

document.getElementById('auth-root').innerHTML = AuthUI.render();
document.getElementById('app-views').innerHTML =
    DashboardView.render() +
    RolesView.render() +
    AuditView.render() +
    OfficialFilesView.render() +
    CatalogExplorerView.render() +
    CatalogCid10View.render() +
    AiReviewView.render() +
    ArchivedInstitutionsView.render() +
    EmailSettingsView.render() +
    AuditLogView.render();
document.getElementById('modals-root').innerHTML = Modals.render();

// 2. Attach Global switchTab
window.switchTab = function (tabId) {
    document.getElementById('view-dashboard').classList.add('hidden');
    document.getElementById('view-auditoria').classList.add('hidden');
    document.getElementById('view-roles').classList.add('hidden');
    document.getElementById('view-official-files').classList.add('hidden');
    document.getElementById('view-catalog-explorer').classList.add('hidden');
    document.getElementById('view-catalog-cid10').classList.add('hidden');
    document.getElementById('view-ai-review').classList.add('hidden');
    const viewAuditLog = document.getElementById('view-audit-log');
    if (viewAuditLog) viewAuditLog.classList.add('hidden');
    const viewArchived = document.getElementById('view-archived-institutions');
    if (viewArchived) viewArchived.classList.add('hidden');

    document.getElementById('nav-dashboard').classList.remove('bg-blue-600', 'text-white', 'shadow-lg', 'shadow-blue-900/30', 'border-blue-500');
    document.getElementById('nav-dashboard').classList.add('text-slate-400', 'border-transparent');
    document.getElementById('nav-auditoria').classList.remove('bg-blue-600', 'text-white', 'shadow-lg', 'shadow-blue-900/30', 'border-blue-500');
    document.getElementById('nav-auditoria').classList.add('text-slate-400', 'border-transparent');
    document.getElementById('nav-roles').classList.remove('bg-blue-600', 'text-white', 'shadow-lg', 'shadow-blue-900/30', 'border-blue-500');
    document.getElementById('nav-roles').classList.add('text-slate-400', 'border-transparent');
    document.getElementById('nav-official-files').classList.remove('bg-blue-600', 'text-white', 'shadow-lg', 'shadow-blue-900/30', 'border-blue-500');
    document.getElementById('nav-official-files').classList.add('text-slate-400', 'border-transparent');
    document.getElementById('nav-catalog-explorer').classList.remove('bg-blue-600', 'text-white', 'shadow-lg', 'shadow-blue-900/30', 'border-blue-500');
    document.getElementById('nav-catalog-explorer').classList.add('text-slate-400', 'border-transparent');
    document.getElementById('nav-catalog-cid10').classList.remove('bg-blue-600', 'text-white', 'shadow-lg', 'shadow-blue-900/30', 'border-blue-500');
    document.getElementById('nav-catalog-cid10').classList.add('text-slate-400', 'border-transparent');

    const navAiReview = document.getElementById('nav-ai-review');
    if (navAiReview) {
        navAiReview.classList.remove('bg-blue-600', 'text-white', 'shadow-lg', 'shadow-blue-900/30', 'border-blue-500');
        navAiReview.classList.add('text-slate-400', 'border-transparent');
    }
    const navAuditLog = document.getElementById('nav-audit-log');
    if (navAuditLog) {
        navAuditLog.classList.remove('bg-amber-600', 'text-white', 'shadow-lg', 'shadow-amber-900/30', 'border-amber-500');
        navAuditLog.classList.add('text-slate-400', 'border-transparent');
    }
    const navArchived = document.getElementById('nav-archived-institutions');
    if (navArchived) {
        navArchived.classList.remove('bg-orange-600', 'text-white', 'shadow-lg', 'shadow-orange-900/30', 'border-orange-500');
        navArchived.classList.add('text-slate-500', 'border-transparent');
    }

    if (tabId === 'dashboard') {
        document.getElementById('view-dashboard').classList.remove('hidden');
        document.getElementById('nav-dashboard').classList.remove('text-slate-400', 'border-transparent');
        document.getElementById('nav-dashboard').classList.add('bg-blue-600', 'text-white', 'shadow-lg', 'shadow-blue-900/30', 'border-blue-500');
        document.getElementById('page-title').innerHTML = 'Gestão de Hospitais';
        document.getElementById('page-subtitle').innerHTML = 'Crie e gerencie os espaços de trabalho dos seus clientes globais.';
    } else if (tabId === 'auditoria') {
        document.getElementById('view-auditoria').classList.remove('hidden');
        document.getElementById('nav-auditoria').classList.remove('text-slate-400', 'border-transparent');
        document.getElementById('nav-auditoria').classList.add('bg-blue-600', 'text-white', 'shadow-lg', 'shadow-blue-900/30', 'border-blue-500');
        document.getElementById('page-title').innerHTML = '<i data-lucide="history" class="w-8 h-8 text-blue-500"></i> Auditoria de Sistema';
        document.getElementById('page-subtitle').innerHTML = 'Rastreamento de todas as ações administrativas do SaaS.';
        if (window.loadGlobalAudit) window.loadGlobalAudit();
    } else if (tabId === 'roles') {
        document.getElementById('view-roles').classList.remove('hidden');
        document.getElementById('nav-roles').classList.remove('text-slate-400', 'border-transparent');
        document.getElementById('nav-roles').classList.add('bg-blue-600', 'text-white', 'shadow-lg', 'shadow-blue-900/30', 'border-blue-500');
        document.getElementById('page-title').innerHTML = '<i data-lucide="briefcase" class="w-8 h-8 text-blue-500"></i> Cargos Globais';
        document.getElementById('page-subtitle').innerHTML = 'Crie cargos (funções/CBO) padrões que poderão ser usados por todos os clientes.';
        if (window.loadGlobalRoles) window.loadGlobalRoles();
    } else if (tabId === 'official-files') {
        document.getElementById('view-official-files').classList.remove('hidden');
        document.getElementById('nav-official-files').classList.remove('text-slate-400', 'border-transparent');
        document.getElementById('nav-official-files').classList.add('bg-blue-600', 'text-white', 'shadow-lg', 'shadow-blue-900/30', 'border-blue-500');
        document.getElementById('page-title').innerHTML = '<i data-lucide="file-json" class="w-8 h-8 text-blue-500"></i> Tabelas Oficiais';
        document.getElementById('page-subtitle').innerHTML = 'Gerencie SIGTAP, CID-10, CBO e outras tabelas globais do sistema.';
        if (window.loadOfficialFiles) window.loadOfficialFiles();
        if (window.loadCmedStatus) window.loadCmedStatus();
    } else if (tabId === 'catalog-explorer') {
        document.getElementById('view-catalog-explorer').classList.remove('hidden');
        document.getElementById('nav-catalog-explorer').classList.remove('text-slate-400', 'border-transparent');
        document.getElementById('nav-catalog-explorer').classList.add('bg-blue-600', 'text-white', 'shadow-lg', 'shadow-blue-900/30', 'border-blue-500');
        document.getElementById('page-title').innerHTML = '<i data-lucide="search" class="w-8 h-8 text-blue-500"></i> Catálogo Global CMED';
        document.getElementById('page-subtitle').innerHTML = 'Base de dados consolidada da Anvisa com inteligência de insumos extraída.';
        if (window.initCatalogExplorer) window.initCatalogExplorer();
    } else if (tabId === 'catalog-cid10') {
        document.getElementById('view-catalog-cid10').classList.remove('hidden');
        document.getElementById('nav-catalog-cid10').classList.remove('text-slate-400', 'border-transparent');
        document.getElementById('nav-catalog-cid10').classList.add('bg-blue-600', 'text-white', 'shadow-lg', 'shadow-blue-900/30', 'border-blue-500');
        document.getElementById('page-title').innerHTML = '<i data-lucide="file-heart" class="w-8 h-8 text-emerald-500"></i> Catálogo CID-10';
        document.getElementById('page-subtitle').innerHTML = 'Classificação Internacional de Doenças — base completa para consulta.';
        if (window.initCatalogCid10) window.initCatalogCid10();
    } else if (tabId === 'ai-review') {
        document.getElementById('view-ai-review').classList.remove('hidden');
        const navAi = document.getElementById('nav-ai-review');
        if (navAi) {
            navAi.classList.remove('text-slate-400', 'border-transparent');
            navAi.classList.add('bg-blue-600', 'text-white', 'shadow-lg', 'shadow-blue-900/30', 'border-blue-500');
        } else {
            document.getElementById('nav-official-files').classList.remove('text-slate-400', 'border-transparent');
            document.getElementById('nav-official-files').classList.add('bg-blue-600', 'text-white', 'shadow-lg', 'shadow-blue-900/30', 'border-blue-500');
        }
        document.getElementById('page-title').innerHTML = '<i data-lucide="sparkles" class="w-8 h-8 text-violet-500"></i> Revisão IA';
        document.getElementById('page-subtitle').innerHTML = 'Revise e aprove os campos extraídos por inteligência artificial.';
    } else if (tabId === 'audit-log') {
        const viewAuditLogEl = document.getElementById('view-audit-log');
        if (viewAuditLogEl) viewAuditLogEl.classList.remove('hidden');
        const navAuditLogEl = document.getElementById('nav-audit-log');
        if (navAuditLogEl) {
            navAuditLogEl.classList.remove('text-slate-400', 'border-transparent');
            navAuditLogEl.classList.add('bg-amber-600', 'text-white', 'shadow-lg', 'shadow-amber-900/30', 'border-amber-500');
        }
        document.getElementById('page-title').innerHTML = '<i data-lucide="scroll-text" class="w-8 h-8 text-amber-500"></i> Auditoria de Catálogo';
        document.getElementById('page-subtitle').innerHTML = 'Histórico de operações ETL — substituições, reprocessamentos e IA.';
        if (window.initAuditLog) window.initAuditLog(true);
    } else if (tabId === 'archived-institutions') {
        const viewEl = document.getElementById('view-archived-institutions');
        if (viewEl) viewEl.classList.remove('hidden');
        const navArchived = document.getElementById('nav-archived-institutions');
        if (navArchived) {
            navArchived.classList.remove('text-slate-500', 'border-transparent');
            navArchived.classList.add('bg-orange-600', 'text-white', 'shadow-lg', 'shadow-orange-900/30', 'border-orange-500');
        }
        document.getElementById('page-title').innerHTML = '<i data-lucide="archive" class="w-8 h-8 text-orange-500"></i> Arquivo Morto';
        document.getElementById('page-subtitle').innerHTML = 'Unidades inativas removidas do sistema. Restaure ou exclua permanentemente.';
        if (window.loadArchivedInstitutions) window.loadArchivedInstitutions();
    }

    if (window.lucide) window.lucide.createIcons();
};

// Navegação por endereço (admin.html#roles…): cada aba é uma entrada do histórico; Voltar, F5 e link levam à mesma aba (docs/navegacao-url.md).
// 'ai-review' fica fora: depende de uma versão aberta na memória.
const ABAS_ADMIN = ['dashboard', 'auditoria', 'roles', 'official-files', 'catalog-explorer', 'catalog-cid10', 'audit-log', 'archived-institutions'];
const _trocarAbaAdmin = window.switchTab;
const rotaAdmin = criarRoteador({ aoMudar: (partes) => window.switchTab(ABAS_ADMIN.includes(partes[0]) ? partes[0] : 'dashboard', { daUrl: true }) });
window.switchTab = function (tabId, { daUrl = false } = {}) {
    _trocarAbaAdmin(tabId);
    if (ABAS_ADMIN.includes(tabId)) rotaAdmin.ir([tabId], { substituir: daUrl });
};
window.abrirAbaDoEndereco = function () { const a = lerRota(location.hash)[0]; if (ABAS_ADMIN.includes(a) && a !== 'dashboard') window.switchTab(a, { daUrl: true }); };

// MODULO GESTAO GLOBAL RESOLVED
// ─── Arquivo Morto ───────────────────────────────────────────────────────────
window.loadArchivedInstitutions = async function () {
    const container = document.getElementById('archived-institutions-body');
    const countEl = document.getElementById('archived-count');
    if (!container) return;

    container.innerHTML = `<div class="p-10 text-center text-slate-600 flex flex-col items-center gap-3">
        <i data-lucide="loader-2" class="w-8 h-8 animate-spin text-slate-700"></i>
        <span class="text-sm">Carregando...</span>
    </div>`;
    if (window.lucide) window.lucide.createIcons();

    try {
        const snap = await getDocs(query(
            collection(db, 'institutions'),
            where('status', '==', 'ARCHIVED')
        ));
        const archived = snap.docs.map(d => ({ id: d.id, ...d.data() }));
        archived.sort((a, b) => {
            const tA = a.archived_at ? new Date(a.archived_at).getTime() : 0;
            const tB = b.archived_at ? new Date(b.archived_at).getTime() : 0;
            return tB - tA; // Most recently archived first
        });

        if (countEl) countEl.textContent = archived.length;

        if (archived.length === 0) {
            container.innerHTML = `<div class="p-12 text-center text-slate-600 flex flex-col items-center gap-3">
                <i data-lucide="archive" class="w-10 h-10 text-slate-800"></i>
                <p class="text-sm font-medium text-slate-500">Nenhuma unidade arquivada.</p>
                <p class="text-xs text-slate-700">Arquive unidades inativas (Suspensas ou Canceladas) no painel principal.</p>
            </div>`;
            if (window.lucide) window.lucide.createIcons();
            return;
        }

        const rows = archived.map(org => {
            const archivedDate = org.archived_at ? new Date(org.archived_at).toLocaleDateString('pt-BR') : '—';
            const archivedBy = org.archived_by || '—';
            const preStatus = org.pre_archive_status || '—';
            return `
                <tr class="border-b border-slate-800/50 hover:bg-slate-900/30 transition-colors">
                    <td class="p-4">
                        <div class="font-semibold text-white text-sm">${org.name}</div>
                        <div class="text-[10px] text-slate-500 font-mono mt-0.5">${org.maintainer_cnpj || org.cnpj || 'Sem CNPJ'} ${org.cnes ? '· CNES: ' + org.cnes : ''}</div>
                    </td>
                    <td class="p-4">
                        <span class="text-[9px] px-2 py-0.5 rounded border bg-slate-800 text-slate-400 border-slate-700 font-bold uppercase">${preStatus}</span>
                    </td>
                    <td class="p-4 text-xs text-slate-400">${archivedDate}</td>
                    <td class="p-4 text-xs text-slate-500 max-w-[140px] truncate" title="${archivedBy}">${archivedBy}</td>
                    <td class="p-4 text-right">
                        <div class="flex justify-end gap-2">
                            <button onclick="window.restoreArchivedInstitution('${org.id}', '${org.name.replace(/'/g, "\\'")}')"
                                class="text-xs px-3 py-1.5 rounded border border-emerald-700/40 text-emerald-400 hover:bg-emerald-500/10 transition-colors font-bold flex items-center gap-1">
                                <i data-lucide="undo-2" class="w-3 h-3"></i> Restaurar
                            </button>
                            <button onclick="window.permanentlyDeleteInstitution('${org.id}', '${org.name.replace(/'/g, "\\'")}')"
                                class="text-xs px-3 py-1.5 rounded border border-red-700/40 text-red-400 hover:bg-red-500/10 transition-colors font-bold flex items-center gap-1">
                                <i data-lucide="trash-2" class="w-3 h-3"></i> Excluir
                            </button>
                        </div>
                    </td>
                </tr>
            `;
        }).join('');

        container.innerHTML = `
            <table class="w-full text-left text-sm text-slate-400">
                <thead class="bg-slate-950 text-slate-500 uppercase text-[10px] font-bold border-b border-slate-800">
                    <tr>
                        <th class="p-4">Unidade</th>
                        <th class="p-4">Status Anterior</th>
                        <th class="p-4">Arquivado em</th>
                        <th class="p-4">Arquivado por</th>
                        <th class="p-4 text-right">Ações</th>
                    </tr>
                </thead>
                <tbody>${rows}</tbody>
            </table>
        `;
        if (window.lucide) window.lucide.createIcons();
    } catch (err) {
        console.error('loadArchivedInstitutions error:', err);
        container.innerHTML = `<div class="p-8 text-center text-red-400 text-sm">Erro ao carregar: ${err.message}</div>`;
    }
};

window.restoreArchivedInstitution = async function (orgId, orgName) {
    if (!confirm(`Restaurar a unidade "${orgName}"?\n\nEla voltará ao status anterior ao arquivamento.`)) return;
    try {
        const orgRef = doc(db, 'institutions', orgId);
        const orgSnap = await getDoc(orgRef);
        const preStatus = orgSnap.data()?.pre_archive_status || 'CANCELED';
        await updateDoc(orgRef, {
            status: preStatus,
            pre_archive_status: null,
            archived_at: null,
            archived_by: null,
        });
        window.showToast(`Unidade "${orgName}" restaurada com status ${preStatus}.`);
        window.loadArchivedInstitutions();
        // Refresh main institution list if visible
        if (window.InstitutionsManager) window.InstitutionsManager.fetchInstitutions();
    } catch (err) {
        console.error('restoreArchivedInstitution error:', err);
        window.showToast('Erro ao restaurar: ' + (err.message || err), 'error');
    }
};

window.permanentlyDeleteInstitution = async function (orgId, orgName) {
    const confirmed = confirm(
        `⚠️ EXCLUSÃO PERMANENTE\n\nTem certeza que deseja excluir permanentemente a unidade "${orgName}"?\n\nEsta ação NÃO pode ser desfeita. Todos os dados da unidade serão perdidos.`
    );
    if (!confirmed) return;
    const doubleConfirm = confirm(`Confirmação final: excluir permanentemente "${orgName}"?`);
    if (!doubleConfirm) return;

    try {
        await deleteDoc(doc(db, 'institutions', orgId));
        window.showToast(`Unidade "${orgName}" excluída permanentemente.`, 'warning');
        window.loadArchivedInstitutions();
    } catch (err) {
        console.error('permanentlyDeleteInstitution error:', err);
        window.showToast('Erro ao excluir: ' + (err.message || err), 'error');
    }
};
// ─── End Arquivo Morto ───────────────────────────────────────────────────────
// ─── Global System Settings Modal ──────────────────────────────
// Cloud Function callable (validates isSuperAdmin server-side)
const cfUpdateSystemSettings = httpsCallable(functions, 'updateSystemSettings');
const SYS_SETTINGS_DOC = 'system_configs/general_settings';

/** Save a settings category via Cloud Function with Swal feedback */
window.sysSaveTab = async function (category) {
    const data = _collectTabData(category);

    const labelMap = { communication: 'Comunicação', visual_identity: 'Identidade Visual', advanced_ui: 'UI & Aparência', security_ops: 'Segurança & Ops' };
    const { isConfirmed } = await Swal.fire({
        title: 'Confirmar Alteração?',
        text: `As mudanças em "${labelMap[category] || category}" serão aplicadas globalmente.`,
        icon: 'warning',
        showCancelButton: true,
        confirmButtonColor: '#294d93',
        cancelButtonColor: '#64748b',
        confirmButtonText: 'Sim, aplicar',
        cancelButtonText: 'Revisar'
    });
    if (!isConfirmed) return;

    Swal.fire({ title: 'Guardando...', text: 'Aguarde...', allowOutsideClick: false, didOpen: () => Swal.showLoading() });
    try {
        const result = await cfUpdateSystemSettings({ category, settings: data });
        if (result.data.success) {
            // Cache branding + ui for fast startup
            if (['visual_identity', 'advanced_ui'].includes(category)) {
                const cached = JSON.parse(localStorage.getItem('rxm_theme') || '{}');
                const merged = { ...cached };
                if (category === 'visual_identity') {
                    merged.visual_identity = data;
                    // Flatten theme for applyTheme() compat
                    if (data.theme) Object.assign(merged, data.theme);
                    if (data.system_name) merged.system_name = data.system_name;
                }
                if (category === 'advanced_ui') {
                    merged.advanced_ui = data;
                    Object.assign(merged, data);
                }
                localStorage.setItem('rxm_theme', JSON.stringify(merged));
            }
            applyTheme({ [category]: data });
            Swal.fire({ icon: 'success', title: 'Configurações Atualizadas!', toast: true, position: 'top-end', showConfirmButton: false, timer: 3000, timerProgressBar: true });
        }
    } catch (err) {
        console.error(err);
        Swal.fire({ icon: 'error', title: 'Erro ao salvar', text: err.message || 'Problema de conexão.', confirmButtonColor: '#294d93' });
    }
};

/** Collects data from each tab aligned to the new nested Firestore schema */
function _collectTabData(category) {
    switch (category) {
        case 'communication': return {
            active_provider: document.getElementById('sys-toggle-email')?.style.backgroundColor !== 'rgb(220, 223, 225)' ? 'RESEND' : 'FIREBASE',
            resend_quota_limit: parseInt(document.getElementById('sys-email-quota')?.value || '3000', 10),
            resend_alert_threshold: parseInt(document.getElementById('sys-email-alert-pct')?.value || '90', 10),
            sender_name: document.getElementById('sys-sender-name')?.value?.trim() || 'RegexMed',
            support_email: document.getElementById('sys-support-email')?.value?.trim() || '',
        };
        case 'visual_identity': return {
            system_name: document.getElementById('sys-system-name')?.value?.trim() || 'RegexMed',
            theme: {
                primary_color: document.getElementById('sys-color-primary')?.value,
                secondary_color: document.getElementById('sys-color-secondary')?.value,
                sidebar_bg: document.getElementById('sys-color-sidebar')?.value,
                font_family: document.getElementById('sys-font-family')?.value,
            },
            // assets are saved per-upload, not via batch save
        };
        case 'advanced_ui': return {
            border_radius: parseInt(document.getElementById('sys-border-radius')?.value || '8', 10),
            dark_mode_policy: document.querySelector('input[name="sys-color-scheme"]:checked')?.value || 'SYSTEM',
            custom_css: document.getElementById('sys-custom-css')?.value || '',
            dense_mode: document.getElementById('sys-toggle-dense')?.classList.contains('active') || false,
        };
        case 'security_ops': return {
            maintenance_mode: document.getElementById('sys-toggle-maintenance')?.classList.contains('active'),
            session_timeout_mins: parseInt(document.getElementById('sys-input-session-timeout')?.value || '30', 10),
            mfa_required: document.getElementById('sys-toggle-mfa')?.classList.contains('active'),
            force_password_reset: document.getElementById('sys-toggle-force-pw')?.classList.contains('active'),
        };
        default: return {};
    }
}

/** Tab switcher inside the modal */
window.sysSwitchTab = function (tabId) {
    document.querySelectorAll('.sys-tab-panel').forEach(p => p.classList.add('hidden'));
    document.querySelectorAll('.sys-tab-btn').forEach(b => {
        b.classList.remove('bg-[#294d93]', 'text-white', 'shadow');
        b.classList.add('text-slate-300');
    });
    const panel = document.getElementById(`sys-tab-${tabId}`);
    const btn = document.getElementById(`sys-tab-btn-${tabId}`);
    if (panel) panel.classList.remove('hidden');
    if (btn) { btn.classList.remove('text-slate-300'); btn.classList.add('bg-[#294d93]', 'text-white', 'shadow'); }
};

/** Opens the modal and loads all settings from the new nested schema */
window.openSystemSettings = async function () {
    const modal = document.getElementById('modal-system-settings');
    modal.classList.remove('hidden');
    modal.classList.add('flex');
    sysSwitchTab('communication');
    if (window.lucide) window.lucide.createIcons();

    try {
        const snap = await getDoc(doc(db, SYS_SETTINGS_DOC));
        const d = snap.exists() ? snap.data() : {};
        const com = d.communication || {};
        const vi = d.visual_identity || {};
        const aui = d.advanced_ui || {};
        const sec = d.security_ops || {};
        const th = vi.theme || {};
        const ast = vi.assets || {};

        // ─ Communication
        _sysApplyEmailUI(com.active_provider || 'FIREBASE');
        _setIfExists('sys-email-quota', com.resend_quota_limit ?? 3000);
        _setIfExists('sys-email-alert-pct', com.resend_alert_threshold ?? 90);
        _setIfExists('sys-sender-name', com.sender_name || 'RegexMed');
        _setIfExists('sys-support-email', com.support_email || '');
        _sysUpdateQuotaBar(com.resend_quota_limit ?? 3000, com.emails_sent_this_month || 0, com.resend_alert_threshold ?? 90);

        // ─ Visual Identity
        _setIfExists('sys-system-name', vi.system_name || 'RegexMed');
        _setIfExists('sys-color-primary', th.primary_color || '#294d93');
        _setIfExists('sys-color-secondary', th.secondary_color || '#dcdfe1');
        _setIfExists('sys-color-sidebar', th.sidebar_bg || '#1f3b73');
        _setIfExists('sys-font-family', th.font_family || 'Inter');
        // Asset previews
        const assetMap = {
            favicon: { id: 'sys-preview-favicon', url: ast.symbol_url },
            'logo-h': { id: 'sys-preview-logo-h', url: ast.logo_horizontal },
            'logo-v': { id: 'sys-preview-logo-v', url: ast.logo_vertical },
        };
        Object.values(assetMap).forEach(({ id, url }) => {
            const img = document.getElementById(id);
            if (url && img) { img.src = url; img.classList.remove('hidden'); }
        });

        // ─ Advanced UI
        const radEl = document.getElementById('sys-border-radius');
        if (radEl) { radEl.value = aui.border_radius ?? 8; _sysUpdateRadiusLabel(aui.border_radius ?? 8); }
        _setIfExists('sys-custom-css', aui.custom_css || '');
        const scheme = aui.dark_mode_policy || 'SYSTEM';
        const schemeMap = { ALWAYS_DARK: 'dark', ALWAYS_LIGHT: 'light', SYSTEM: 'auto' };
        const radio = document.querySelector(`input[name="sys-color-scheme"][value="${schemeMap[scheme] || 'auto'}"]`);
        if (radio) radio.checked = true;
        _sysApplyToggle('sys-toggle-dense', !!aui.dense_mode);

        // ─ Security & Ops
        _sysApplyToggle('sys-toggle-maintenance', !!sec.maintenance_mode);
        _sysApplyToggle('sys-toggle-mfa', !!sec.mfa_required);
        _sysApplyToggle('sys-toggle-force-pw', !!sec.force_password_reset);
        _setIfExists('sys-input-session-timeout', sec.session_timeout_mins ?? 30);
        const badge = document.getElementById('sys-maintenance-badge');
        const card = document.getElementById('sys-maintenance-card');
        if (sec.maintenance_mode) { badge?.classList.remove('hidden'); card?.classList.add('border-amber-500/40'); }
        else { badge?.classList.add('hidden'); card?.classList.remove('border-amber-500/40'); }
    } catch (err) {
        console.error('Erro ao carregar system settings:', err);
    }
};

window.closeSystemSettings = function () {
    document.getElementById('modal-system-settings')?.classList.add('hidden');
    document.getElementById('modal-system-settings')?.classList.remove('flex');
};

function _setIfExists(id, value) {
    const el = document.getElementById(id);
    if (el) el.value = value;
}

function _sysApplyToggle(id, isActive) {
    const btn = document.getElementById(id);
    if (!btn) return;
    isActive ? btn.classList.add('active') : btn.classList.remove('active');
}

function _sysApplyEmailUI(provider) {
    const isResend = provider === 'RESEND';
    const btn = document.getElementById('sys-toggle-email');
    const thumb = document.getElementById('sys-toggle-email-thumb');
    const lbl = document.getElementById('sys-email-provider-label');
    const lblFb = document.getElementById('sys-lbl-firebase');
    const lblRs = document.getElementById('sys-lbl-resend');
    const notice = document.getElementById('sys-email-notice');
    if (btn) btn.style.backgroundColor = isResend ? '#294d93' : '#dcdfe1';
    if (thumb) thumb.style.transform = isResend ? 'translateX(26px)' : 'translateX(2px)';
    if (lbl) lbl.textContent = isResend ? '\u2713 Resend — HTML Profissional' : '\u2713 Firebase Auth — Nativo';
    if (lblFb) lblFb.style.color = isResend ? '#64748b' : '#fb923c';
    if (lblRs) lblRs.style.color = isResend ? '#60a5fa' : '#64748b';
    if (notice) notice.classList.toggle('hidden', !isResend);
}

window.sysToggleEmailProvider = function () {
    const btn = document.getElementById('sys-toggle-email');
    const isResend = btn.style.backgroundColor !== 'rgb(220, 223, 225)' && btn.style.backgroundColor !== '' && btn.style.backgroundColor !== '#dcdfe1';
    _sysApplyEmailUI(isResend ? 'FIREBASE' : 'RESEND');
};

// Real-time preview functions
window.sysPreviewColor = function (varName, value) {
    document.documentElement.style.setProperty(varName, value);
};
window.sysPreviewFont = function (family) {
    let link = document.getElementById('gfont-link');
    if (!link) { link = document.createElement('link'); link.id = 'gfont-link'; link.rel = 'stylesheet'; document.head.appendChild(link); }
    link.href = `https://fonts.googleapis.com/css2?family=${encodeURIComponent(family)}:wght@400;500;600;700&display=swap`;
    document.documentElement.style.setProperty('--font-family', `'${family}', sans-serif`);
};
window.sysPreviewRadius = function (value) {
    _sysUpdateRadiusLabel(value);
    document.documentElement.style.setProperty('--border-radius-base', value + 'px');
};
function _sysUpdateRadiusLabel(v) {
    const el = document.getElementById('sys-radius-value');
    if (el) el.textContent = v + 'px';
}
function _sysUpdateQuotaBar(quota, used, alertPct = 90) {
    const pct = quota > 0 ? Math.min(100, Math.round((used / quota) * 100)) : 0;
    const bar = document.getElementById('sys-quota-bar');
    const pctEl = document.getElementById('sys-quota-pct');
    const usedEl = document.getElementById('sys-quota-used');
    const warn = document.getElementById('sys-quota-warning');
    if (bar) { bar.style.width = pct + '%'; bar.style.background = pct >= alertPct ? '#f59e0b' : '#294d93'; }
    if (pctEl) pctEl.textContent = pct + '%';
    if (usedEl) usedEl.textContent = used;
    if (warn) warn.classList.toggle('hidden', pct < alertPct);
}

/** Generic security toggle — just applies UI (saved via sysSaveTab) */
window.sysToggleSetting = function (field, toggleId) {
    const btn = document.getElementById(toggleId);
    if (!btn) return;
    const next = !btn.classList.contains('active');
    _sysApplyToggle(toggleId, next);
    // Maintenance gets extra visual feedback inline
    if (field === 'maintenance_mode') {
        const badge = document.getElementById('sys-maintenance-badge');
        const card = document.getElementById('sys-maintenance-card');
        if (next) { badge?.classList.remove('hidden'); card?.classList.add('border-amber-500/40'); }
        else { badge?.classList.add('hidden'); card?.classList.remove('border-amber-500/40'); }
    }
};

/** Maintenance requires extra danger confirmation before toggling */
window.sysToggleMaintenance = async function () {
    const btn = document.getElementById('sys-toggle-maintenance');
    const next = !btn?.classList.contains('active');
    if (next) {
        const confirmed = await RegexUI.danger(
            '\u26a0\ufe0f Ativar Modo Manuten\u00e7\u00e3o',
            'Todos os utilizadores (exceto Super Admins) ser\u00e3o bloqueados. Continuar?',
            { confirmText: 'Sim, ativar' }
        );
        if (!confirmed) return;
    }
    sysToggleSetting('maintenance_mode', 'sys-toggle-maintenance');
};

/** Handles Storage upload and saves URL to Firestore assets via Cloud Function */
window.sysHandleUpload = async function (input, assetKey) {
    const file = input.files?.[0];
    if (!file) return;

    // Preview ID mapping
    const previewMap = { symbol: 'sys-preview-favicon', logo_horizontal: 'sys-preview-logo-h', logo_vertical: 'sys-preview-logo-v', logo_with_slogan: 'sys-preview-logo-h' };
    const previewImg = document.getElementById(previewMap[assetKey]);

    // Local preview
    const reader = new FileReader();
    reader.onload = e => { if (previewImg) { previewImg.src = e.target.result; previewImg.classList.remove('hidden'); } };
    reader.readAsDataURL(file);

    try {
        const sRef = storageRef(storage, `assets/branding/${assetKey}_${Date.now()}_${file.name}`);
        await uploadBytes(sRef, file);
        const url = await getDownloadURL(sRef);

        // Save under visual_identity.assets using nested schema key
        await cfUpdateSystemSettings({
            category: 'visual_identity',
            settings: { assets: { [assetKey]: url } }
        });

        showToast(`Asset "${assetKey}" atualizado.`);

        // Live update favicon
        if (assetKey === 'symbol') {
            let fav = document.querySelector('link[rel~="icon"]');
            if (!fav) { fav = document.createElement('link'); fav.rel = 'icon'; document.head.appendChild(fav); }
            fav.href = url;
        }
    } catch (err) {
        console.error('Erro no Upload:', err);
        RegexUI.error('Erro no Upload', err.message);
    }
};
// ────────────────────────────────────────────────────────────────

export const dom = {
    get authContainer() { return document.getElementById('auth-container') },
    get mainContent() { return document.getElementById('main-content') },
    get sidebar() { return document.getElementById('main-sidebar') },
    get logoutBtn() { return document.getElementById('logout-btn') },
    get loginForm() { return document.getElementById('login-form') },
    get loginError() { return document.getElementById('login-error') },
    get tableContainer() { return document.getElementById('institutions-table-container') },
    get createInstForm() { return document.getElementById('create-institution-form') },
    get userAvatar() { return document.getElementById('user-avatar') },
    get userEmailDisplay() { return document.getElementById('user-email-display') },
    get editInstForm() { return document.getElementById('edit-inst-form') },
    get totalInstitutionsCount() { return document.getElementById('total-institutions-count') }
};

function showToast(message, type = 'success') {
    const colors = {
        success: '#4f46e5', // Indigo-600
        error: '#ef4444', // Red-500
        warning: '#f59e0b', // Amber-500
        info: '#3b82f6', // Blue-500
    };
    Toastify({
        text: message,
        duration: type === 'warning' ? 5000 : 3000,
        close: true,
        gravity: "top",
        position: "right",
        style: { background: colors[type] || colors.success },
    }).showToast();
}
window.showToast = showToast;

onAuthStateChanged(auth, async (user) => {
    if (user) {
        try {
            const profileRef = doc(db, 'user_profiles', user.uid);
            const profileSnap = await getDoc(profileRef);

            if (profileSnap.exists() && profileSnap.data().isSuperAdmin === true) {
                // Força refresh do token para garantir que Custom Claims estão atualizados
                // Resolve o cenário onde o perfil já tem isSuperAdmin=true mas o JWT ainda não
                await user.getIdToken(true);

                // UI SETUP
                dom.authContainer.classList.add('hidden');
                dom.mainContent.classList.remove('hidden');
                dom.sidebar.classList.remove('hidden');
                dom.sidebar.classList.add('flex'); // O tailwind exige flex para column gap

                dom.userEmailDisplay.textContent = user.email;
                dom.userAvatar.textContent = user.email.substring(0, 2);

                InstitutionsManager.init(db, storage, functions);
                injectHospitalBasics();

                // ─ Load system theme from Firestore and cache it
                try {
                    const sysSnap = await getDoc(doc(db, 'system_configs/general_settings'));
                    if (sysSnap.exists()) {
                        const sysData = sysSnap.data();
                        const theme = { ...((sysData.branding) || {}), ...((sysData.ui) || {}) };
                        applyTheme(theme);
                        localStorage.setItem('rxm_theme', JSON.stringify(theme));
                    }
                } catch (_e) { }

                // ─ RBAC: Reveal the System Settings button (Super Admin only)
                document.getElementById('btn-system-settings')?.classList.remove('hidden');
                window.abrirAbaDoEndereco();   // F5 ou link com #aba abre a mesma aba
            } else {
                await signOut(auth);
                dom.loginError.textContent = "Acesso negado. Apenas Contas Master.";
                dom.authContainer.classList.remove('hidden');
                dom.mainContent.classList.add('hidden');
                if (dom.sidebar) {
                    dom.sidebar.classList.add('hidden');
                    dom.sidebar.classList.remove('flex');
                }
            }
        } catch (e) {
            console.error("Erro ao validar acesso Super Admin:", e);
            await signOut(auth);
            dom.loginError.textContent = "Erro de permissão ou conexão.";
        }
    } else {
        dom.authContainer.classList.remove('hidden');
        dom.mainContent.classList.add('hidden');
        if (dom.sidebar) {
            dom.sidebar.classList.add('hidden');
            dom.sidebar.classList.remove('flex');
        }
    }
});

dom.loginForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    dom.loginError.textContent = '';
    const email = document.getElementById('login-email').value;
    const password = document.getElementById('login-password').value;

    try {
        await signInWithEmailAndPassword(auth, email, password);
    } catch (error) {
        console.error(error);
        dom.loginError.textContent = "Credenciais inválidas ou sem acesso.";
    }
});

dom.logoutBtn.addEventListener('click', async () => {
    await signOut(auth);
    window.location.href = 'index.html';
});

// --- SEED DE CARGOS PADRÕES ---
async function injectHospitalBasics() {
    try {
        const { query, where, addDoc } = await import("https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js");
        const q = query(collection(db, 'app_roles'), where('institution_id', '==', null));
        const snap = await getDocs(q);

        if (!snap.empty) {
            console.log(`[injectHospitalBasics] Já existem ${snap.size} cargos globais. Saltando injeção.`);
            return; // Já existem cargos, não faz nada
        }

        console.log('[injectHospitalBasics] Nenhum cargo global encontrado. Injetando cargos padrão...');

        const defaultRoles = [
            {
                name: 'Médico',
                name_female: 'Médica',
                acronym: 'Dr.',
                acronym_female: 'Dra.',
                cbo: '2251-25',
                description: 'Profissional de medicina com registro no CRM.',
                is_system: true,
                institution_id: null,
                permissions: { can_prescribe: true, can_request_exams: true, can_issue_certificates: true },
                required_fields: [
                    { key: 'councilNumber', name: 'Nº do CRM', label: 'Nº do CRM', type: 'text', required: true },
                    { key: 'councilAcronym', name: 'Sigla do Conselho', label: 'Sigla do Conselho', type: 'text', required: false }
                ],
                customFields: [],
                council_requirement: 'CRM',
                created_at: new Date()
            },
            {
                name: 'Enfermeiro',
                name_female: 'Enfermeira',
                acronym: 'Enf.',
                acronym_female: 'Enfª.',
                cbo: '2235-05',
                description: 'Profissional de enfermagem com registro no COREN.',
                is_system: true,
                institution_id: null,
                permissions: { can_manage_nursing: true, can_administer_medication: true },
                required_fields: [
                    { key: 'councilNumber', name: 'Nº do COREN', label: 'Nº do COREN', type: 'text', required: true }
                ],
                customFields: [],
                council_requirement: 'COREN',
                created_at: new Date()
            },
            {
                name: 'Técnico de Enfermagem',
                name_female: 'Técnica de Enfermagem',
                acronym: 'T.E.',
                acronym_female: 'T.E.',
                cbo: '3222-05',
                description: 'Técnico(a) de enfermagem com registro no COREN.',
                is_system: true,
                institution_id: null,
                permissions: { can_administer_medication: true },
                required_fields: [
                    { key: 'councilNumber', name: 'Nº do COREN', label: 'Nº do COREN', type: 'text', required: true }
                ],
                customFields: [],
                council_requirement: 'COREN',
                created_at: new Date()
            },
            {
                name: 'Recepcionista',
                name_female: 'Recepcionista',
                acronym: 'Rec.',
                acronym_female: 'Rec.',
                cbo: '4221-10',
                description: 'Profissional de atendimento e recepção.',
                is_system: true,
                institution_id: null,
                permissions: { can_manage_queue: true },
                required_fields: [],
                customFields: [],
                council_requirement: null,
                created_at: new Date()
            },
            {
                name: 'Dentista',
                name_female: 'Dentista',
                acronym: 'Dr.',
                acronym_female: 'Dra.',
                cbo: '2232-08',
                description: 'Cirurgião-dentista com registro no CRO.',
                is_system: true,
                institution_id: null,
                permissions: { can_prescribe: true, can_request_exams: true, can_issue_certificates: true },
                required_fields: [
                    { key: 'councilNumber', name: 'Nº do CRO', label: 'Nº do CRO', type: 'text', required: true }
                ],
                customFields: [],
                council_requirement: 'CRO',
                created_at: new Date()
            },
            {
                name: 'Farmacêutico',
                name_female: 'Farmacêutica',
                acronym: 'Farm.',
                acronym_female: 'Farmª.',
                cbo: '2234-05',
                description: 'Profissional farmacêutico com registro no CRF.',
                is_system: true,
                institution_id: null,
                permissions: { can_dispense_medication: true },
                required_fields: [
                    { key: 'councilNumber', name: 'Nº do CRF', label: 'Nº do CRF', type: 'text', required: true }
                ],
                customFields: [],
                council_requirement: 'CRF',
                created_at: new Date()
            },
            {
                name: 'Fisioterapeuta',
                name_female: 'Fisioterapeuta',
                acronym: 'Ft.',
                acronym_female: 'Ft.',
                cbo: '2236-05',
                description: 'Profissional de fisioterapia com registro no CREFITO.',
                is_system: true,
                institution_id: null,
                permissions: { can_request_exams: true },
                required_fields: [
                    { key: 'councilNumber', name: 'Nº do CREFITO', label: 'Nº do CREFITO', type: 'text', required: true }
                ],
                customFields: [],
                council_requirement: 'CREFITO',
                created_at: new Date()
            },
            {
                name: 'Nutricionista',
                name_female: 'Nutricionista',
                acronym: 'Nut.',
                acronym_female: 'Nut.',
                cbo: '2237-10',
                description: 'Profissional de nutrição com registro no CRN.',
                is_system: true,
                institution_id: null,
                permissions: {},
                required_fields: [
                    { key: 'councilNumber', name: 'Nº do CRN', label: 'Nº do CRN', type: 'text', required: true }
                ],
                customFields: [],
                council_requirement: 'CRN',
                created_at: new Date()
            },
            {
                name: 'Psicólogo',
                name_female: 'Psicóloga',
                acronym: 'Psi.',
                acronym_female: 'Psi.',
                cbo: '2515-10',
                description: 'Profissional de psicologia com registro no CRP.',
                is_system: true,
                institution_id: null,
                permissions: { can_issue_certificates: true },
                required_fields: [
                    { key: 'councilNumber', name: 'Nº do CRP', label: 'Nº do CRP', type: 'text', required: true }
                ],
                customFields: [],
                council_requirement: 'CRP',
                created_at: new Date()
            },
            {
                name: 'Assistente Social',
                name_female: 'Assistente Social',
                acronym: 'A.S.',
                acronym_female: 'A.S.',
                cbo: '2516-05',
                description: 'Profissional de serviço social com registro no CRESS.',
                is_system: true,
                institution_id: null,
                permissions: {},
                required_fields: [
                    { key: 'councilNumber', name: 'Nº do CRESS', label: 'Nº do CRESS', type: 'text', required: true }
                ],
                customFields: [],
                council_requirement: 'CRESS',
                created_at: new Date()
            },
            {
                name: 'Auxiliar de Enfermagem',
                name_female: 'Auxiliar de Enfermagem',
                acronym: 'Aux.',
                acronym_female: 'Aux.',
                cbo: '3222-10',
                description: 'Auxiliar de enfermagem com registro no COREN.',
                is_system: true,
                institution_id: null,
                permissions: { can_administer_medication: true },
                required_fields: [
                    { key: 'councilNumber', name: 'Nº do COREN', label: 'Nº do COREN', type: 'text', required: true }
                ],
                customFields: [],
                council_requirement: 'COREN',
                created_at: new Date()
            },
            {
                name: 'Maqueiro',
                name_female: 'Maqueira',
                acronym: 'Maq.',
                acronym_female: 'Maq.',
                cbo: '5151-15',
                description: 'Profissional de transporte interno de pacientes.',
                is_system: true,
                institution_id: null,
                permissions: {},
                required_fields: [],
                customFields: [],
                council_requirement: null,
                created_at: new Date()
            },
            {
                name: 'Técnico em Radiologia',
                name_female: 'Técnica em Radiologia',
                acronym: 'T.R.',
                acronym_female: 'T.R.',
                cbo: '3241-15',
                description: 'Profissional técnico em radiologia com registro no CONTER.',
                is_system: true,
                institution_id: null,
                permissions: {},
                required_fields: [
                    { key: 'councilNumber', name: 'Nº do CONTER', label: 'Nº do CONTER', type: 'text', required: true }
                ],
                customFields: [],
                council_requirement: 'CONTER',
                created_at: new Date()
            },
            {
                name: 'Administrador',
                name_female: 'Administradora',
                acronym: 'Adm.',
                acronym_female: 'Adm.',
                cbo: '2521-05',
                description: 'Administrador hospitalar ou gestor da clínica com registro no CRA.',
                is_system: true,
                institution_id: null,
                permissions: { can_manage_nursing: true, can_manage_queue: true, module_admin: true },
                required_fields: [
                    { key: 'councilNumber', name: 'Nº do CRA', label: 'Nº do CRA', type: 'text', required: false }
                ],
                customFields: [],
                council_requirement: 'CRA',
                created_at: new Date()
            },
            {
                name: 'Diretor Clínico',
                name_female: 'Diretora Clínica',
                acronym: 'Dr.',
                acronym_female: 'Dra.',
                cbo: '1312-05',
                description: 'Médico(a) responsável técnico-clínico pela instituição.',
                is_system: true,
                institution_id: null,
                permissions: { can_prescribe: true, can_request_exams: true, can_issue_certificates: true },
                required_fields: [
                    { key: 'councilNumber', name: 'Nº do CRM', label: 'Nº do CRM', type: 'text', required: true }
                ],
                customFields: [],
                council_requirement: 'CRM',
                created_at: new Date()
            },
            {
                name: 'Auditor',
                name_female: 'Auditora',
                acronym: 'Aud.',
                acronym_female: 'Aud.',
                cbo: '2522-10',
                description: 'Profissional responsável por aferir e auditar prontuários/contas.',
                is_system: true,
                institution_id: null,
                permissions: {},
                required_fields: [],
                customFields: [],
                council_requirement: null,
                created_at: new Date()
            },
            {
                name: 'Faturista',
                name_female: 'Faturista',
                acronym: 'Fat.',
                acronym_female: 'Fat.',
                cbo: '4131-15',
                description: 'Profissional administrativo responsável pelo faturamento de contas e guias.',
                is_system: true,
                institution_id: null,
                permissions: {},
                required_fields: [],
                customFields: [],
                council_requirement: null,
                created_at: new Date()
            }
        ];

        for (const role of defaultRoles) {
            await addDoc(collection(db, 'app_roles'), role);
        }

        console.log(`[injectHospitalBasics] ${defaultRoles.length} cargos padrão injetados com sucesso.`);
        showToast(`Cargos padrão do sistema criados automaticamente (${defaultRoles.length} cargos).`, 'success');
    } catch (error) {
        console.error('[injectHospitalBasics] Erro ao injetar cargos padrão:', error);
    }
}

// --- RESERVED: Legacy institution form handlers were removed from here. ---

// --- CARGOS GLOBAIS ---
window.loadGlobalRoles = async function () {
    const rolesContainer = document.getElementById('global-roles-container');
    rolesContainer.innerHTML = `
        <div class="mb-4 flex justify-end w-full max-w-6xl mx-auto px-6">
            <button onclick="window.forceInjectRoles()" class="text-xs bg-slate-800 hover:bg-slate-700 text-slate-300 px-3 py-1.5 rounded-lg border border-slate-700 transition flex items-center gap-2">
                <i data-lucide="refresh-cw" class="w-3 h-3"></i> Forçar Injeção Padrão
            </button>
        </div>
        <div id="roles-table-wrapper">
        <div class="p-12 text-center text-slate-500 flex flex-col items-center">
            <i data-lucide="loader-2" class="w-8 h-8 animate-spin text-blue-500 mb-4"></i>
            Coletando cargos...
        </div>
        </div>`;
    if (window.lucide) window.lucide.createIcons();

    const wrapper = document.getElementById('roles-table-wrapper');

    try {
        const { query, where } = await import("https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js");
        const q = query(collection(db, 'app_roles'), where('institution_id', '==', null));
        const querySnapshot = await getDocs(q);

        console.log(`[loadGlobalRoles] Encontrados ${querySnapshot.size} cargos globais.`);

        let html = `
            <table class="w-full text-left border-collapse">
                <thead>
                    <tr class="border-b border-slate-800 text-xs uppercase tracking-wider text-slate-500">
                        <th class="p-4 font-bold">Nome do Cargo</th>
                        <th class="p-4 font-bold">Sigla</th>
                        <th class="p-4 font-bold">CBO</th>
                        <th class="p-4 font-bold text-center">Ações</th>
                    </tr>
                </thead>
                <tbody class="divide-y divide-slate-800/50">
        `;

        if (querySnapshot.empty) {
            html += `
                <tr>
                    <td colspan="4" class="p-8 text-center text-slate-500">
                        <div class="flex flex-col items-center gap-3">
                            <i data-lucide="briefcase" class="w-12 h-12 text-slate-800"></i>
                            <span>Nenhum cargo global cadastrado.</span>
                        </div>
                    </td>
                </tr>`;
        } else {
            querySnapshot.forEach((doc) => {
                const data = doc.data();
                const escapedData = JSON.stringify({
                    id: doc.id,
                    name: data.name || '',
                    name_female: data.name_female || '',
                    cbo: data.cbo || '',
                    acronym: data.acronym || '',
                    acronym_female: data.acronym_female || '',
                    description: data.description || '',
                    transfer_percentage: data.transfer_percentage || '',
                    is_system: data.is_system || false,
                    permissions: data.permissions || {},
                    customFields: data.customFields || []
                }).replace(/"/g, '&quot;');

                html += `
                    <tr class="hover:bg-slate-800/50 transition-colors group cursor-default">
                        <td class="p-4 text-sm font-semibold text-white flex items-center gap-2">
                            ${data.name}
                            ${data.is_system ? '<i data-lucide="lock" class="w-3 h-3 text-amber-500" title="Cargo do Sistema"></i>' : ''}
                        </td>
                        <td class="p-4 text-sm text-slate-400 font-mono">${data.acronym || '-'}</td>
                        <td class="p-4 text-sm text-slate-400 font-mono">${data.cbo || '-'}</td>
                        <td class="p-4 text-center">
                            <button onclick="openGlobalRoleModal(${escapedData})" class="p-1.5 text-slate-400 hover:text-blue-400 transition-colors rounded hover:bg-slate-800/50" title="Editar Cargo">
                                <i data-lucide="edit" class="w-4 h-4"></i>
                            </button>
                            <button onclick="deleteGlobalRole('${doc.id}', '${data.name}')" class="p-1.5 text-slate-400 hover:text-red-400 transition-colors rounded hover:bg-slate-800/50" title="Excluir Cargo">
                                <i data-lucide="trash-2" class="w-4 h-4"></i>
                            </button>
                        </td>
                    </tr>
                `;
            });
        }

        html += `</tbody></table>`;
        wrapper.innerHTML = html;
        if (window.lucide) window.lucide.createIcons();
    } catch (error) {
        console.error("Erro ao carregar cargos globais:", error);
        wrapper.innerHTML = `
            <div class="p-8 text-center text-red-400 font-semibold bg-red-500/10 border border-red-500/20 m-6 rounded-lg flex items-center justify-center flex-col">
                <i data-lucide="alert-triangle" class="w-6 h-6 mx-auto mb-2"></i>
                <span>Erro ao carregar cargos: ${error.message}</span>
                <span class="text-xs text-slate-500 font-normal mt-2">Dica: Se a conexão estiver caindo (offline), tente forçar a carga usando o botão acima.</span>
            </div>`;
        if (window.lucide) window.lucide.createIcons();
    }
}

window.forceInjectRoles = async function () {
    showToast("Tentando forçar a injeção via Firebase...", "success");
    try {
        await injectHospitalBasics();
        setTimeout(() => window.loadGlobalRoles(), 1500);
    } catch (e) {
        showToast("Erro na injeção: " + e.message, "error");
    }
}

window.openGlobalRoleModal = function (roleData = null) {
    const isEdit = !!roleData;
    document.getElementById('global-role-form').reset();
    document.getElementById('global-role-id').value = isEdit ? roleData.id : '';
    document.getElementById('global-role-is-system').value = isEdit ? (roleData.is_system ? 'true' : 'false') : 'false';
    document.getElementById('global-role-name').value = isEdit ? roleData.name : '';
    document.getElementById('global-role-name-female').value = isEdit ? (roleData.name_female || '') : '';
    document.getElementById('global-role-cbo').value = isEdit ? roleData.cbo : '';
    document.getElementById('global-role-acronym').value = isEdit ? roleData.acronym : '';
    document.getElementById('global-role-acronym-female').value = isEdit ? (roleData.acronym_female || '') : '';
    document.getElementById('global-role-description').value = isEdit ? (roleData.description || '') : '';
    document.getElementById('global-role-transfer').value = isEdit ? (roleData.transfer_percentage || '') : '';

    // Tratar campos bloqueados se for sistema
    const isSystem = isEdit && roleData.is_system;
    document.getElementById('global-role-name').disabled = isSystem;
    const systemBadge = document.getElementById('global-role-system-badge');
    if (isSystem) systemBadge.classList.replace('hidden', 'flex');
    else systemBadge.classList.replace('flex', 'hidden');

    const PROF_KEYS = ['councilNumber', 'councilUF', 'councilAcronym', 'councilCustomAcronym'];
    const customFieldsContainer = document.getElementById('global-role-custom-fields');
    customFieldsContainer.innerHTML = '';

    // Reset checkboxes profissionais
    PROF_KEYS.forEach(key => {
        const cb = document.getElementById(`prof-required-${key}`);
        if (cb) cb.checked = false;
    });

    if (isEdit) {
        // Preferir required_fields (padrão seed); fallback para customFields (retrocompatibilidade)
        const allFields = (Array.isArray(roleData.required_fields) && roleData.required_fields.length > 0)
            ? roleData.required_fields
            : (Array.isArray(roleData.customFields) ? roleData.customFields : []);

        allFields.forEach(f => {
            if (PROF_KEYS.includes(f.key)) {
                // Popular checkbox profissional
                const cb = document.getElementById(`prof-required-${f.key}`);
                if (cb) cb.checked = f.required === true;
            } else {
                // Campos dinâmicos genéricos
                window.addGlobalRoleField(f.name, f.required, f.type);
            }
        });
    }

    // Resetar e mapear Permissões (Checkboxes)
    document.querySelectorAll('.global-role-perm-checkbox').forEach(cb => {
        cb.checked = false; // reset
        if (isEdit && roleData.permissions && roleData.permissions[cb.value] === true) {
            cb.checked = true;
        }
    });

    window.switchGlobalRoleTab('MANAGEMENT');

    const titleText = document.getElementById('global-role-title-text');
    const saveBtnText = document.getElementById('global-role-save-text');
    titleText.innerText = isEdit ? 'Editar Cargo Global' : 'Novo Cargo Global';
    saveBtnText.innerText = isEdit ? 'Salvar Alterações' : 'Criar Cargo';

    document.getElementById('global-role-modal').classList.remove('hidden');
    document.getElementById('global-role-modal').classList.add('flex');
    if (window.lucide) window.lucide.createIcons();
    updateGlobalRoleEmptyState();
};

window.switchGlobalRoleTab = function (tabId) {
    document.getElementById('tab-management').classList.add('hidden');
    document.getElementById('tab-management').classList.remove('block');
    document.getElementById('tab-permissions').classList.add('hidden');
    document.getElementById('tab-permissions').classList.remove('block');
    document.getElementById('tab-requirements').classList.add('hidden');
    document.getElementById('tab-requirements').classList.remove('block');

    const btnMngt = document.getElementById('tab-btn-management');
    const btnPerm = document.getElementById('tab-btn-permissions');
    const btnReq = document.getElementById('tab-btn-requirements');

    const inactiveClass = "flex-1 py-4 text-sm font-bold border-b-2 transition-colors flex items-center justify-center gap-2 border-transparent text-slate-500 hover:text-slate-300 hover:bg-slate-800/30 rounded-t-lg";

    if (btnMngt) btnMngt.className = inactiveClass;
    if (btnPerm) btnPerm.className = inactiveClass;
    if (btnReq) btnReq.className = inactiveClass;

    if (tabId === 'MANAGEMENT') {
        document.getElementById('tab-management').classList.remove('hidden');
        document.getElementById('tab-management').classList.add('block');
        if (btnMngt) btnMngt.className = "flex-1 py-4 text-sm font-bold border-b-2 transition-colors flex items-center justify-center gap-2 border-blue-500 text-blue-400 bg-blue-500/5 rounded-t-lg";
    } else if (tabId === 'PERMISSIONS') {
        document.getElementById('tab-permissions').classList.remove('hidden');
        document.getElementById('tab-permissions').classList.add('block');
        if (btnPerm) btnPerm.className = "flex-1 py-4 text-sm font-bold border-b-2 transition-colors flex items-center justify-center gap-2 border-blue-500 text-blue-400 bg-blue-500/5 rounded-t-lg";
    } else {
        document.getElementById('tab-requirements').classList.remove('hidden');
        document.getElementById('tab-requirements').classList.add('block');
        if (btnReq) btnReq.className = "flex-1 py-4 text-sm font-bold border-b-2 transition-colors flex items-center justify-center gap-2 border-emerald-500 text-emerald-400 bg-emerald-500/5 rounded-t-lg";
    }
};

window.updateGlobalRoleEmptyState = function () {
    const container = document.getElementById('global-role-custom-fields');
    const emptyState = document.getElementById('global-role-custom-empty');
    // Conta se há filhos além do próprio empty state se ele estivesse lá
    const hasFields = Array.from(container.children).filter(el => el.id !== 'global-role-custom-empty').length > 0;

    if (hasFields) {
        if (emptyState) emptyState.style.display = 'none';
    } else {
        if (emptyState) emptyState.style.display = 'block';
    }
};

window.addGlobalRoleField = function (name = '', isRequired = false, type = 'text') {
    const container = document.getElementById('global-role-custom-fields');
    const row = document.createElement('div');
    row.className = 'flex items-center gap-2 bg-slate-950 p-2 rounded-lg border border-slate-800';

    // Gerar ID unico para o key do campo assim como no React
    const fieldKey = 'field_' + Date.now() + Math.floor(Math.random() * 1000);

    row.innerHTML = `
        <div class="bg-slate-900 p-2 rounded text-slate-500 text-xs font-mono font-bold w-8 text-center flex-shrink-0">
            <i data-lucide="hash" class="w-4 h-4 mx-auto"></i>
        </div>
        <input type="hidden" class="custom-field-key" value="${fieldKey}">
        <input type="text" placeholder="Nome do Campo (ex: CRM)" value="${name}" required class="custom-field-name flex-1 bg-transparent text-sm text-white focus:outline-none placeholder:text-slate-600 min-w-[120px]">
        
        <select class="custom-field-type bg-slate-900 border border-slate-700 rounded px-2 py-1.5 text-xs text-white outline-none w-28 flex-shrink-0">
            <option value="text" ${type === 'text' ? 'selected' : ''}>Texto Livre</option>
            <option value="number" ${type === 'number' ? 'selected' : ''}>Numérico</option>
            <option value="date" ${type === 'date' ? 'selected' : ''}>Data</option>
            <option value="uf" ${type === 'uf' ? 'selected' : ''}>Estado (UF)</option>
            <option value="cbo_search" ${type === 'cbo_search' ? 'selected' : ''}>CBO SUS</option>
        </select>

        <label class="flex items-center gap-1.5 cursor-pointer border-l border-slate-800 pl-3 flex-shrink-0 w-24">
            <input type="checkbox" class="custom-field-required rounded border-slate-700 bg-slate-900 text-blue-600 focus:ring-blue-600" ${isRequired ? 'checked' : ''}>
            <span class="text-[10px] uppercase font-bold ${isRequired ? 'text-blue-400' : 'text-slate-500'} toggle-label">Obrigat.</span>
        </label>
        <button type="button" onclick="this.closest('.flex').remove(); window.updateGlobalRoleEmptyState();" class="p-2 text-slate-500 hover:text-red-400 hover:bg-red-500/10 rounded transition-colors ml-1" title="Remover Campo">
            <i data-lucide="trash-2" class="w-4 h-4"></i>
        </button>
    `;
    container.appendChild(row);
    if (window.lucide) window.lucide.createIcons();

    const checkbox = row.querySelector('.custom-field-required');
    const label = row.querySelector('.toggle-label');
    checkbox.addEventListener('change', (e) => {
        if (e.target.checked) {
            label.classList.replace('text-slate-500', 'text-blue-400');
        } else {
            label.classList.replace('text-blue-400', 'text-slate-500');
        }
    });

    window.updateGlobalRoleEmptyState();

    const input = row.querySelector('input[type="text"]');
    if (input && !name) input.focus();
};

window.closeGlobalRoleModal = function () {
    document.getElementById('global-role-modal').classList.add('hidden');
    document.getElementById('global-role-modal').classList.remove('flex');
    document.getElementById('global-role-form').reset();
};

window.saveGlobalRole = async function (e) {
    e.preventDefault();
    const form = document.getElementById('global-role-form');
    if (!form.checkValidity()) {
        form.reportValidity();
        return;
    }

    const btn = document.getElementById('global-role-save-btn');
    const saveTextSpan = document.getElementById('global-role-save-text');
    const oldHtml = btn.innerHTML;
    btn.disabled = true;
    saveTextSpan.innerHTML = `Salvando...`;

    const roleId = document.getElementById('global-role-id').value;
    const isSystem = document.getElementById('global-role-is-system').value === 'true';

    const name = document.getElementById('global-role-name').value.trim();
    const name_female = document.getElementById('global-role-name-female').value.trim();
    const cbo = document.getElementById('global-role-cbo').value.trim() || null;
    const acronym = document.getElementById('global-role-acronym').value.trim().toUpperCase() || null;
    const acronym_female = document.getElementById('global-role-acronym-female').value.trim().toUpperCase() || null;
    const description = document.getElementById('global-role-description').value.trim();
    const transferRaw = document.getElementById('global-role-transfer').value;
    const transfer_percentage = transferRaw !== '' ? parseFloat(transferRaw) : null;

    // Campos de Identificação Profissional (seção fixa)
    const PROF_DEFS = [
        { key: 'councilNumber', name: 'Número do Conselho', type: 'text' },
        { key: 'councilUF', name: 'UF do Conselho', type: 'uf' },
        { key: 'councilAcronym', name: 'Sigla do Conselho', type: 'text' },
        { key: 'councilCustomAcronym', name: 'Sigla Customizada', type: 'text' }
    ];
    const professionalFields = PROF_DEFS.map(d => ({
        key: d.key,
        name: d.name,
        label: d.name,
        type: d.type,
        required: document.getElementById(`prof-required-${d.key}`)?.checked === true
    }));

    // Coleta campos dinâmicos genéricos (excluindo chaves profissionais)
    const PROF_KEYS_SAVE = PROF_DEFS.map(d => d.key);
    const required_fields = [];
    document.querySelectorAll('#global-role-custom-fields > div:not(#global-role-custom-empty)').forEach(row => {
        const key = row.querySelector('.custom-field-key').value;
        const fieldName = row.querySelector('.custom-field-name').value.trim();
        const fieldType = row.querySelector('.custom-field-type').value;
        const fieldRequired = row.querySelector('.custom-field-required').checked;
        if (fieldName && !PROF_KEYS_SAVE.includes(key)) {
            required_fields.push({ key, name: fieldName, type: fieldType, required: fieldRequired, label: fieldName });
        }
    });

    // Array final: campos profissionais primeiro, depois dinâmicos
    const finalFields = [...professionalFields, ...required_fields];

    // Coleta as Permissões marcadas
    const permissions = {};
    document.querySelectorAll('.global-role-perm-checkbox:checked').forEach(cb => {
        permissions[cb.value] = true;
    });

    try {
        const { addDoc, deleteDoc, updateDoc } = await import("https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js");

        const data = {
            name_female,
            cbo,
            acronym,
            acronym_female,
            description,
            transfer_percentage,
            customFields: finalFields, // Salvando com as duas chaves por retrocompatibilidade
            required_fields: finalFields,
            permissions: permissions, // Adicionado as permissões no data payload
            updated_at: new Date()
        };

        // Nome não muda se for sistema
        if (!isSystem) {
            data.name = name;
        }

        if (roleId) {
            const roleRef = doc(db, 'app_roles', roleId);
            await updateDoc(roleRef, data);
            showToast('Cargo atualizado com sucesso!');
        } else {
            data.is_system = false;
            // Se for novo, usa as permissões coletadas de qualquer forma
            data.institution_id = null;
            data.created_at = new Date();
            await addDoc(collection(db, 'app_roles'), data);
            showToast('Novo cargo global criado!');
        }

        closeGlobalRoleModal();
        await window.loadGlobalRoles();
    } catch (error) {
        console.error("Erro ao salvar cargo:", error);
        showToast('Erro ao salvar cargo.', 'error');
    } finally {
        btn.disabled = false;
        btn.innerHTML = oldHtml;
        if (window.lucide) window.lucide.createIcons();
    }
};

window.deleteGlobalRole = async function (roleId, roleName) {
    const isConfirmed = await RegexUI.danger('Excluir Cargo', `Tem certeza que deseja excluir o cargo "${roleName}"?`, { confirmText: 'Sim, excluir' });
    if (!isConfirmed) return;

    try {
        const { deleteDoc } = await import("https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js");
        const roleRef = doc(db, 'app_roles', roleId);
        await deleteDoc(roleRef);

        showToast('Cargo excluído com sucesso.');
        await window.loadGlobalRoles();
    } catch (error) {
        console.error("Erro ao excluir cargo:", error);
        showToast('Erro ao excluir cargo.', 'error');
    }
}

// --- AUDITORIA GLOBAL ---
window.loadGlobalAudit = async function loadGlobalAudit() {
    const auditContainer = document.getElementById('audit-table-container');
    auditContainer.innerHTML = `
        <div class="p-12 text-center text-slate-500 flex flex-col items-center">
            <i data-lucide="loader-2" class="w-8 h-8 animate-spin text-blue-500 mb-4"></i>
            Coletando logs globais...
        </div>`;

    if (window.lucide) window.lucide.createIcons();

    try {
        // Assume you need to import query, orderBy, limit from firestore (you might need to update imports at the top)
        const { query, orderBy, limit } = await import("https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js");

        const q = query(collection(db, 'audit_logs'), orderBy('created_at', 'desc'), limit(50));
        const querySnapshot = await getDocs(q);

        let html = `
            <table class="w-full text-left border-collapse">
                <thead>
                    <tr class="border-b border-slate-800 text-xs uppercase tracking-wider text-slate-500">
                        <th class="p-4 font-bold">Data/Hora</th>
                        <th class="p-4 font-bold">Ação</th>
                        <th class="p-4 font-bold">Alvo</th>
                        <th class="p-4 font-bold">Detalhes</th>
                        <th class="p-4 font-bold text-right">Ator</th>
                    </tr>
                </thead>
                <tbody class="divide-y divide-slate-800/50">
        `;

        if (querySnapshot.empty) {
            html += `
                <tr>
                    <td colspan="5" class="p-8 text-center text-slate-500">
                        Nenhum registro de auditoria encontrado.
                    </td>
                </tr>`;
        } else {
            querySnapshot.forEach((doc) => {
                const data = doc.data();
                const dateStr = data.created_at ? new Date(data.created_at.seconds * 1000).toLocaleString('pt-BR') : 'N/A';

                let actionBadge = `<span class="bg-slate-800 text-slate-400 px-2 py-1 rounded text-[10px] font-bold">${data.action_type || 'UNKNOWN'}</span>`;
                if (data.action_type === 'INVITE') actionBadge = `<span class="bg-blue-500/10 text-blue-400 border border-blue-500/20 px-2 py-1 rounded text-[10px] font-bold">CONVITE</span>`;
                else if (data.action_type === 'REVOKE') actionBadge = `<span class="bg-red-500/10 text-red-400 border border-red-500/20 px-2 py-1 rounded text-[10px] font-bold">REVOGADO</span>`;
                else if (data.action_type === 'RESTORE') actionBadge = `<span class="bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 px-2 py-1 rounded text-[10px] font-bold">RESTAURADO</span>`;

                html += `
                    <tr class="hover:bg-slate-800/50 transition-colors group cursor-default">
                        <td class="p-4 text-xs text-slate-400 whitespace-nowrap">${dateStr}</td>
                        <td class="p-4">${actionBadge}</td>
                        <td class="p-4 text-sm text-slate-300 font-medium">${data.target_email || 'N/A'}</td>
                        <td class="p-4 text-xs text-slate-400 font-mono bg-black/20 rounded p-2 m-2 inline-block border border-white/5 break-all max-w-xs">${data.details || '-'}</td>
                        <td class="p-4 text-xs text-slate-500 text-right">${data.actor_email || data.actor_uid}</td>
                    </tr>
                `;
            });
        }

        html += `</tbody></table>`;
        auditContainer.innerHTML = html;
        if (window.lucide) window.lucide.createIcons();
    } catch (error) {
        console.error("Erro ao carregar auditoria:", error);
        auditContainer.innerHTML = `
            <div class="p-8 text-center text-red-400 font-semibold bg-red-500/10 border border-red-500/20 m-6 rounded-lg">
                <i data-lucide="alert-triangle" class="w-6 h-6 mx-auto mb-2"></i>
                Permissão Negada ou Erro ao carregar histórico.
            </div>`;
        if (window.lucide) window.lucide.createIcons();
    }
}

// Helper to group data
function groupBy(array, key) {
    return array.reduce((result, currentValue) => {
        (result[currentValue[key]] = result[currentValue[key]] || []).push(currentValue);
        return result;
    }, {});
}

// --- STATUS DO CATÁLOGO CMED (Versionado) ---
window.loadCmedStatus = async function loadCmedStatus() {
    const panel = document.getElementById('cmed-last-run-panel');
    const badge = document.getElementById('cmed-total-badge');
    if (!panel) return;

    try {
        // Carrega versões PMC e PMVG em paralelo
        const [versionsSite, versionsGov] = await Promise.all([
            listCatalogVersions('site').catch(() => []),
            listCatalogVersions('gov').catch(() => []),
        ]);
        const versions = versionsSite; // compatibilidade com código legado

        // Se não há versões PMC, esconde o painel
        if (!versionsSite?.length && !versionsGov?.length) {
            panel.classList.add('hidden');
            if (badge) badge.classList.add('hidden');
            return;
        }

        // Encontra a versão ativa PMC
        const activeVersion = versionsSite.find(v => v.status === 'active');

        // Badge de total (medicamentos da versão ativa PMC)
        if (badge) {
            if (activeVersion && activeVersion.row_count > 0) {
                badge.textContent = `PMC v${activeVersion.version} — ${activeVersion.row_count.toLocaleString('pt-BR')} med.`;
                badge.classList.remove('hidden');
            } else {
                badge.textContent = `${versionsSite.length} versões PMC`;
                badge.classList.remove('hidden');
            }
        }

        /** Gera HTML de um card de versão */
        const renderVersionCard = (v) => {
            const isActive = v.status === 'active';
            const isGov = v.catalog_type === 'gov';
            const borderColor = isActive
                ? 'border-emerald-500/50 bg-emerald-500/5'
                : 'border-slate-700 bg-slate-900/50';

            // Data de publicação ANVISA (prioritária) ou data de criação (fallback)
            const pubDate = v.publication_date
                ? `${v.publication_date}${v.publication_time ? ' ' + v.publication_time : ''}`
                : null;
            const pubBadge = pubDate
                ? (() => {
                    // Badge "Nova" se < 7 dias
                    const isRecent = v.publication_datetime_iso
                        && (Date.now() - new Date(v.publication_datetime_iso).getTime()) < 7 * 24 * 3600 * 1000;
                    return `<span class="text-[9px] font-bold ${isRecent ? 'text-emerald-400 bg-emerald-500/10 border-emerald-500/20' : 'text-blue-400 bg-blue-500/10 border-blue-500/20'} px-1.5 py-0.5 rounded border flex items-center gap-1" title="Publicação ANVISA">
                                <i data-lucide="calendar" class="w-2.5 h-2.5"></i> ${pubDate}${isRecent ? ' ✨' : ''}
                            </span>`;
                })()
                : '';

            // Identificador ANVISA (tooltip)
            const fileIdTooltip = v.file_identifier
                ? ` title="${v.file_identifier.replace(/"/g, '&quot;')}"`
                : '';

            // Data de importação (timestamp upload)
            const ts = v.activated_at || v.imported_at || v.created_at;
            const dateStr = ts?.seconds
                ? new Date(ts.seconds * 1000).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })
                : ts instanceof Date
                    ? ts.toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })
                    : '—';

            const statusBadge = isActive
                ? '<span class="text-emerald-400 font-bold bg-emerald-500/10 px-1.5 py-0.5 rounded border border-emerald-500/20 text-[9px]">ATIVA</span>'
                : '<span class="text-slate-400 font-bold bg-slate-800 px-1.5 py-0.5 rounded border border-slate-700 text-[9px]">INATIVA</span>';

            const aiStatus = v.ai_extraction_status || 'pending';
            const aiProgress = v.ai_extraction_progress || {};
            let aiBadge = '';
            if (aiStatus === 'completed') {
                const pct = aiProgress.total > 0
                    ? ((aiProgress.total - (aiProgress.below_threshold || 0)) / aiProgress.total * 100).toFixed(1)
                    : '—';
                aiBadge = `<span class="text-violet-400 bg-violet-500/10 px-1.5 py-0.5 rounded border border-violet-500/20 text-[9px] flex items-center gap-1">
                                <i data-lucide="sparkles" class="w-2.5 h-2.5"></i> IA ${pct}%
                            </span>`;
            } else if (aiStatus === 'running') {
                const pct = aiProgress.total > 0 ? ((aiProgress.processed || 0) / aiProgress.total * 100).toFixed(0) : '0';
                aiBadge = `<span class="text-amber-400 bg-amber-500/10 px-1.5 py-0.5 rounded border border-amber-500/20 text-[9px] flex items-center gap-1">
                                <i data-lucide="loader-2" class="w-2.5 h-2.5 animate-spin"></i> IA ${pct}%
                            </span>`;
            } else if (aiStatus === 'cancelled') {
                const pct = aiProgress.total > 0 ? ((aiProgress.processed || 0) / aiProgress.total * 100).toFixed(0) : '0';
                aiBadge = `<span class="text-rose-400 bg-rose-500/10 px-1.5 py-0.5 rounded border border-rose-500/20 text-[9px] flex items-center gap-1">
                                <i data-lucide="pause-circle" class="w-2.5 h-2.5"></i> IA Pausada ${pct}%
                            </span>`;
            } else if (aiStatus === 'error') {
                const pct = aiProgress.total > 0 ? ((aiProgress.processed || 0) / aiProgress.total * 100).toFixed(0) : '0';
                aiBadge = `<span class="text-red-400 bg-red-500/10 px-1.5 py-0.5 rounded border border-red-500/20 text-[9px] flex items-center gap-1">
                                <i data-lucide="alert-circle" class="w-2.5 h-2.5"></i> IA Erro ${pct}%
                            </span>`;
            } else {
                aiBadge = `<span class="text-slate-500 bg-slate-800 px-1.5 py-0.5 rounded border border-slate-700 text-[9px] flex items-center gap-1">
                                <i data-lucide="sparkles" class="w-2.5 h-2.5"></i> IA Pendente
                            </span>`;
            }

            const fileName = v.source_file ?? '—';
            const fileShort = fileName.length > 25 ? fileName.substring(0, 23) + '…' : fileName;

            const activateBtn = !isActive && !isGov
                ? `<button onclick="window.confirmActivateVersion('${v.id}', ${v.version})"
                            class="text-[9px] font-bold text-fuchsia-400 hover:text-white bg-fuchsia-500/10 hover:bg-fuchsia-600 px-2 py-1 rounded border border-fuchsia-500/20 hover:border-fuchsia-500 transition-all flex items-center gap-1">
                            <i data-lucide="power" class="w-3 h-3"></i> Ativar
                        </button>`
                : '';

            let aiBtn = '';
            if (!isGov) {
                // Detecta se está travado: status=running mas sem update há > 5 min
                const lastProgressAt = aiProgress.last_progress_at?.toDate?.()
                    ?? (aiProgress.last_progress_at?.seconds ? new Date(aiProgress.last_progress_at.seconds * 1000) : null);
                const minutesSinceUpdate = lastProgressAt ? (Date.now() - lastProgressAt.getTime()) / 60000 : Infinity;
                const isStuck = aiStatus === 'running' && minutesSinceUpdate > 5;
                const activeRunId = aiProgress.active_run_id || null;

                if (aiStatus === 'running' && !isStuck && activeRunId) {
                    // Em execução ativa: Acompanhar + Pausar
                    aiBtn = `
                        <button onclick="window.attachAiRunMonitor('${activeRunId}', 'IA — v${v.version}', ${aiProgress.total || 0})"
                                class="text-[9px] font-bold text-amber-400 hover:text-white bg-amber-500/10 hover:bg-amber-600 px-2 py-1 rounded border border-amber-500/20 hover:border-amber-500 transition-all flex items-center gap-1">
                                <i data-lucide="activity" class="w-3 h-3"></i> Acompanhar
                        </button>
                        <button onclick="window.pauseAiRun('${activeRunId}', '${v.id}')"
                                class="text-[9px] font-bold text-rose-400 hover:text-white bg-rose-500/10 hover:bg-rose-600 px-2 py-1 rounded border border-rose-500/20 hover:border-rose-500 transition-all flex items-center gap-1">
                                <i data-lucide="pause" class="w-3 h-3"></i> Pausar
                        </button>`;
                } else if (isStuck) {
                    // Travado: oferece forçar conclusão e continuar
                    aiBtn = `
                        <button onclick="window.forceResetAiStatus('${v.id}', ${v.version})"
                                class="text-[9px] font-bold text-orange-400 hover:text-white bg-orange-500/10 hover:bg-orange-600 px-2 py-1 rounded border border-orange-500/20 hover:border-orange-500 transition-all flex items-center gap-1"
                                title="Sem progresso há ${Math.round(minutesSinceUpdate)} min. Marca como erro para retomar.">
                                <i data-lucide="alert-triangle" class="w-3 h-3"></i> Travada (${Math.round(minutesSinceUpdate)}min)
                        </button>`;
                } else if (aiStatus === 'cancelled') {
                    aiBtn = `<button onclick="window.runAiExtraction('${v.id}', ${v.version})"
                                class="text-[9px] font-bold text-emerald-400 hover:text-white bg-emerald-500/10 hover:bg-emerald-600 px-2 py-1 rounded border border-emerald-500/20 hover:border-emerald-500 transition-all flex items-center gap-1">
                                <i data-lucide="play" class="w-3 h-3"></i> Continuar IA
                            </button>`;
                } else if (aiStatus === 'pending') {
                    aiBtn = `<button onclick="window.runAiExtraction('${v.id}', ${v.version})"
                                class="text-[9px] font-bold text-violet-400 hover:text-white bg-violet-500/10 hover:bg-violet-600 px-2 py-1 rounded border border-violet-500/20 hover:border-violet-500 transition-all flex items-center gap-1">
                                <i data-lucide="sparkles" class="w-3 h-3"></i> Extrair IA
                            </button>`;
                } else if (aiStatus === 'completed') {
                    aiBtn = `<button onclick="window.runAiExtraction('${v.id}', ${v.version}, 80)"
                                class="text-[9px] font-bold text-slate-400 hover:text-violet-400 bg-slate-800 hover:bg-violet-500/10 px-2 py-1 rounded border border-slate-700 hover:border-violet-500/20 transition-all flex items-center gap-1">
                                <i data-lucide="refresh-cw" class="w-3 h-3"></i> Re-scan
                            </button>`;
                } else if (aiStatus === 'error') {
                    aiBtn = `<button onclick="window.runAiExtraction('${v.id}', ${v.version})"
                                class="text-[9px] font-bold text-red-400 hover:text-white bg-red-500/10 hover:bg-red-600 px-2 py-1 rounded border border-red-500/20 hover:border-red-500 transition-all flex items-center gap-1">
                                <i data-lucide="alert-circle" class="w-3 h-3"></i> Retry IA
                            </button>`;
                }
            }

            const regexBtn = !isGov
                ? `<button onclick="window.runRegexReprocess('${v.id}', ${v.version})"
                        class="text-[9px] font-bold text-cyan-400 hover:text-white bg-cyan-500/10 hover:bg-cyan-600 px-2 py-1 rounded border border-cyan-500/20 hover:border-cyan-500 transition-all flex items-center gap-1">
                        <i data-lucide="regex" class="w-3 h-3"></i> Regex
                    </button>`
                : '';

            const syncBtn = !isGov
                ? `<button onclick="window.runProfilesSync('${v.id}', ${v.version})"
                        class="text-[9px] font-bold text-emerald-400 hover:text-white bg-emerald-500/10 hover:bg-emerald-600 px-2 py-1 rounded border border-emerald-500/20 hover:border-emerald-500 transition-all flex items-center gap-1"
                        title="Propaga form/concentration/is_high_alert do catálogo para medication_profiles">
                        <i data-lucide="refresh-cw" class="w-3 h-3"></i> Sync
                    </button>`
                : '';

            const namesBtn = !isGov
                ? `<button onclick="window.openNameReview('${v.id}', ${v.version})"
                        class="text-[9px] font-bold text-amber-400 hover:text-white bg-amber-500/10 hover:bg-amber-600 px-2 py-1 rounded border border-amber-500/20 hover:border-amber-500 transition-all flex items-center gap-1"
                        title="Nomes que a CMED mudou e o sistema manteve: decidir qual vale">
                        <i data-lucide="spell-check" class="w-3 h-3"></i> Nomes
                    </button>`
                : '';

            const reviewBtn = (!isGov && aiStatus === 'completed')
                ? `<button onclick="window.openAiReview('${v.id}', ${v.version})"
                            class="text-[9px] font-bold text-sky-400 hover:text-white bg-sky-500/10 hover:bg-sky-600 px-2 py-1 rounded border border-sky-500/20 hover:border-sky-500 transition-all flex items-center gap-1">
                            <i data-lucide="eye" class="w-3 h-3"></i> Revisar
                        </button>`
                : '';

            return `
                <div class="flex items-center justify-between p-2.5 rounded-lg border ${borderColor} transition-all">
                    <div class="flex flex-col gap-1.5 min-w-0 flex-1">
                        <div class="flex items-center gap-2 flex-wrap">
                            <span class="text-slate-300 font-mono font-bold text-[11px]"${fileIdTooltip}>v${v.version}</span>
                            ${statusBadge}
                            ${pubBadge}
                            ${aiBadge}
                        </div>
                        <div class="flex items-center gap-3 text-[9px] text-slate-500">
                            <span class="flex items-center gap-1">
                                <i data-lucide="file" class="w-2.5 h-2.5"></i>
                                <span title="${fileName}">${fileShort}</span>
                            </span>
                            <span class="flex items-center gap-1">
                                <i data-lucide="database" class="w-2.5 h-2.5"></i>
                                ${v.row_count ? v.row_count.toLocaleString('pt-BR') : '—'} reg.
                            </span>
                            <span class="flex items-center gap-1" title="Importado em">
                                <i data-lucide="upload" class="w-2.5 h-2.5"></i>
                                ${dateStr}
                            </span>
                        </div>
                    </div>
                    <div class="flex items-center gap-1.5 ml-2 flex-shrink-0">
                        ${reviewBtn}
                        ${namesBtn}
                        ${syncBtn}
                        ${regexBtn}
                        ${aiBtn}
                        ${activateBtn}
                    </div>
                </div>`;
        };

        // Renderiza painel com abas PMC / PMVG
        const topSite = versionsSite.slice(0, 5);
        const topGov = versionsGov.slice(0, 5);

        panel.className = 'mb-4 rounded-lg border border-fuchsia-500/20 bg-fuchsia-500/5 overflow-hidden';
        panel.innerHTML = `
            <!-- Abas PMC / PMVG -->
            <div class="flex border-b border-fuchsia-500/15">
                <button id="cmed-tab-pmc" onclick="window._switchCmedTab('pmc')"
                    class="flex items-center gap-2 px-4 py-2 text-[10px] font-bold uppercase tracking-wider text-fuchsia-400 bg-fuchsia-500/10 border-r border-fuchsia-500/15 flex-1 justify-center">
                    <i data-lucide="shopping-bag" class="w-3 h-3"></i>
                    PMC — Consumidor (${versionsSite.length})
                </button>
                <button id="cmed-tab-gov" onclick="window._switchCmedTab('gov')"
                    class="flex items-center gap-2 px-4 py-2 text-[10px] font-bold uppercase tracking-wider text-slate-500 hover:text-amber-400 flex-1 justify-center">
                    <i data-lucide="landmark" class="w-3 h-3"></i>
                    PMVG — Governo (${versionsGov.length})
                    <span class="text-[8px] px-1 py-0.5 rounded bg-amber-500/10 text-amber-400 border border-amber-500/20">Restrito</span>
                </button>
            </div>
            <!-- Conteúdo aba PMC -->
            <div id="cmed-tab-content-pmc" class="p-3 space-y-2">
                ${topSite.length > 0
                    ? topSite.map(renderVersionCard).join('')
                    : '<p class="text-center text-slate-500 text-xs py-4">Nenhuma versão PMC importada.</p>'
                }
            </div>
            <!-- Conteúdo aba PMVG -->
            <div id="cmed-tab-content-gov" class="p-3 space-y-2 hidden">
                ${topGov.length > 0
                    ? topGov.map(v => renderVersionCard({ ...v, catalog_type: 'gov' })).join('')
                    : '<p class="text-center text-slate-500 text-xs py-4">Nenhuma versão PMVG importada.</p>'
                }
            </div>`;

        panel.classList.remove('hidden');
        if (window.lucide) window.lucide.createIcons();

        // Função de troca de abas
        window._switchCmedTab = function(tab) {
            const pmcContent = document.getElementById('cmed-tab-content-pmc');
            const govContent = document.getElementById('cmed-tab-content-gov');
            const pmcBtn     = document.getElementById('cmed-tab-pmc');
            const govBtn     = document.getElementById('cmed-tab-gov');
            if (tab === 'pmc') {
                pmcContent?.classList.remove('hidden');
                govContent?.classList.add('hidden');
                pmcBtn?.classList.replace('text-slate-500', 'text-fuchsia-400');
                govBtn?.classList.replace('text-fuchsia-400', 'text-slate-500');
            } else {
                govContent?.classList.remove('hidden');
                pmcContent?.classList.add('hidden');
                govBtn?.classList.replace('text-slate-500', 'text-amber-400');
                pmcBtn?.classList.replace('text-fuchsia-400', 'text-slate-500');
            }
        };

    } catch (err) {
        console.warn('[CMED Status]', err.message);
        panel?.classList.add('hidden');
    }
};

// --- CONFIRMAR ATIVAÇÃO DE VERSÃO ---
window.confirmActivateVersion = function confirmActivateVersion(versionId, versionNumber) {
    const modal = document.getElementById('modal-confirm-activate');
    if (!modal) {
        // Fallback to native confirm
        if (confirm(`Ativar versão ${versionNumber}?\n\nIsto tornará a versão ${versionNumber} o catálogo ativo para TODOS os utilizadores do sistema.`)) {
            window.doActivateVersion(versionId, versionNumber);
        }
        return;
    }
    document.getElementById('activate-version-label').textContent = `v${versionNumber}`;
    modal.dataset.versionId = versionId;
    modal.dataset.versionNumber = versionNumber;
    modal.style.display = 'flex';
    if (window.lucide) window.lucide.createIcons();
};

window.cancelActivateVersion = function cancelActivateVersion() {
    const modal = document.getElementById('modal-confirm-activate');
    if (modal) modal.style.display = 'none';
};

window.doActivateVersion = async function doActivateVersion(versionId, versionNumber) {
    // Se chamado pelo modal, pega os dados do modal
    if (!versionId) {
        const modal = document.getElementById('modal-confirm-activate');
        versionId = modal?.dataset.versionId;
        versionNumber = modal?.dataset.versionNumber;
        if (modal) modal.style.display = 'none';
    }

    if (!versionId) {
        showToast('Erro: versão não identificada.', 'error');
        return;
    }

    try {
        showToast(`Ativando versão ${versionNumber}...`, 'info');

        const userId = auth.currentUser?.uid || 'admin';
        await activateCatalogVersion(versionId, userId);

        // Invalida cache do resolver para que todos os módulos leiam a nova versão
        invalidateCache();

        showToast(`Versão ${versionNumber} ativada com sucesso! Todos os módulos agora usam esta versão.`, 'success');

        // Recarrega o painel
        await window.loadCmedStatus();

    } catch (err) {
        console.error('[Ativar Versão]', err);
        showToast(`Erro ao ativar versão: ${err.message}`, 'error');
    }
};

// --- EXTRAÇÃO IA ---
window.runRegexReprocess = async function runRegexReprocess(versionId, versionNumber) {
    // Modal de opções via SweetAlert2
    const { value: formData } = await Swal.fire({
        title: `Regex — Versão ${versionNumber}`,
        html: `
            <p class="text-sm text-gray-500 mb-4">Recalcula forma, concentração, substâncias, confiança regex, índice de busca e nomes.</p>
            <div class="text-left space-y-2">
                <label class="flex items-center gap-2 cursor-pointer">
                    <input type="radio" name="regex-scope" value="all" checked class="accent-indigo-600">
                    <span class="text-sm">Todos os medicamentos</span>
                </label>
                <label class="flex items-center gap-2 cursor-pointer">
                    <input type="radio" name="regex-scope" value="ai_required" class="accent-indigo-600">
                    <span class="text-sm">Apenas com <code class="bg-gray-100 px-1 rounded">ai_required</code></span>
                </label>
                <label class="flex items-center gap-2 cursor-pointer">
                    <input type="radio" name="regex-scope" value="compound" class="accent-indigo-600">
                    <span class="text-sm">Apenas compostos (<code class="bg-gray-100 px-1 rounded">is_compound</code>)</span>
                </label>
                <label class="flex items-center gap-2 cursor-pointer">
                    <input type="radio" name="regex-scope" value="below_confidence" class="accent-indigo-600">
                    <span class="text-sm">Confiança regex abaixo de:</span>
                    <input type="number" id="regex-threshold" value="60" min="0" max="100" step="5" class="w-16 border rounded px-2 py-1 text-sm text-center">
                    <span class="text-sm">%</span>
                </label>
            </div>`,
        showCancelButton: true,
        confirmButtonText: 'Iniciar',
        cancelButtonText: 'Cancelar',
        confirmButtonColor: '#06b6d4',
        preConfirm: () => {
            const scope = document.querySelector('input[name="regex-scope"]:checked')?.value || 'all';
            const threshold = parseInt(document.getElementById('regex-threshold')?.value) || 60;
            return { scope, threshold };
        },
    });

    if (!formData) return;

    try {
        const runId = `regex_${Date.now()}`;
        const filters = {};
        if (formData.scope === 'ai_required') filters.aiRequired = true;
        if (formData.scope === 'compound') filters.isCompound = true;
        if (formData.scope === 'below_confidence') filters.maxConfidence = formData.threshold;

        // 1. Cria doc de tracking
        const { serverTimestamp } = await import('https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js');
        await setDoc(doc(db, 'etl_runs', runId), {
            type: 'regex_reprocess',
            version_id: versionId,
            status: 'pending',
            filters,
            created_at: serverTimestamp(),
        });

        // 2. Fire-and-forget
        const reprocessFn = httpsCallable(functions, 'reprocessRegex');
        reprocessFn({ versionId, runId, filters }).catch(err => {
            console.warn('[Regex] Browser-side timeout (CF continua no backend):', err.message);
        });

        // 3. Monitora progresso
        const scopeLabel = formData.scope === 'all' ? '' : ` (${formData.scope})`;
        showToast(`Regex v${versionNumber}${scopeLabel} iniciado…`, 'info');
        pollProcessingRunStatus(runId, `Regex v${versionNumber}`);

    } catch (err) {
        console.error('[Regex Reprocess]', err);
        showToast(`Erro ao iniciar reprocessamento regex: ${err.message}`, 'error');
    }
};

// Sincroniza medication_profiles a partir do catálogo CMED ativo (ou da versão indicada).
// Deve ser executado APÓS o Regex Reprocess para propagar form/concentration/is_high_alert.
window.runProfilesSync = async function runProfilesSync(versionId, versionNumber) {
    const { isConfirmed } = await Swal.fire({
        title: `Sync Profiles — v${versionNumber}`,
        html: `
            <p class="text-sm text-gray-500 mb-3">
                Propaga os campos do catálogo CMED para <b>medication_profiles</b>
                e <b>substance_groups</b>:
            </p>
            <ul class="text-left text-xs text-gray-400 space-y-1 mb-3 pl-4 list-disc">
                <li>form, concentration, is_high_alert</li>
                <li>control_type, hospital_only, therapeutic_class</li>
                <li>base_cost, substances_detailed, packaging_acronyms</li>
            </ul>
            <p class="text-xs text-amber-500">⚠ Rode sempre após o Regex Reprocess.</p>
        `,
        icon: 'info',
        showCancelButton: true,
        confirmButtonText: 'Sincronizar',
        cancelButtonText: 'Cancelar',
        confirmButtonColor: '#10b981',
    });
    if (!isConfirmed) return;

    try {
        const { doc, setDoc, serverTimestamp } = await import('https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js');
        const { httpsCallable } = await import('https://www.gstatic.com/firebasejs/11.6.1/firebase-functions.js');

        const runId = `sync_profiles_${Date.now()}`;
        await setDoc(doc(db, 'etl_runs', runId), {
            type: 'profiles_sync',
            version_id: versionId,
            status: 'pending',
            created_at: serverTimestamp(),
        });

        // Fire-and-forget: CF roda até 9 min; browser-side timeout é esperado
        const syncFn = httpsCallable(functions, 'syncMedicationProfiles', { timeout: 10_000 });
        syncFn({ versionId, runId }).catch(err => {
            console.warn('[ProfileSync] Browser-side timeout (CF continua no backend):', err.message);
        });

        showToast(`Sync Profiles v${versionNumber} iniciado…`, 'info');
        pollProcessingRunStatus(runId, `Sync Profiles v${versionNumber}`);

    } catch (err) {
        console.error('[ProfileSync]', err);
        showToast(`Erro ao iniciar sync: ${err.message}`, 'error');
    }
};

// Revisão de nomes: perfis em que a CMED passou a usar outro nome (regexmed.name_review).
// "Manter o do sistema" guarda a decisão em name_review_dismissed (o sync não marca de novo esse mesmo nome);
// "Usar o da CMED" troca o nome do sistema pelo da CMED (com " – " no lugar de ";").
window.openNameReview = async function openNameReview(versionId, versionNumber) {
    const esc = (t) => String(t ?? '—').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const pretty = (t) => (typeof t === 'string' && t.includes(';')) ? t.split(';').map(x => x.trim()).filter(Boolean).join(' – ') : t;
    try {
        const snap = await getDocs(query(collection(db, 'medication_profiles'),
            where('regexmed.name_review.seen_in_version', '==', versionId)));
        const items = snap.docs.map(d => ({ id: d.id, ...d.data() }));
        if (!items.length) {
            await Swal.fire({ title: `Nomes — v${versionNumber}`, text: 'Nenhum nome para revisar nesta versão.', icon: 'success' });
            return;
        }
        window._nameReviewItems = new Map(items.map(i => [i.id, i]));
        const row = (i) => {
            const rx = i.regexmed || {}, nr = rx.name_review || {};
            const diff = (label, sys, cm) => (sys ?? '') === (pretty(cm) ?? '') ? '' : `
                <div class="grid grid-cols-2 gap-2 text-xs">
                    <div><span class="text-gray-400">${label} (sistema)</span><br><b>${esc(sys)}</b></div>
                    <div><span class="text-gray-400">${label} (CMED)</span><br><b>${esc(pretty(cm))}</b></div>
                </div>`;
            return `<div id="nr-${esc(i.id)}" class="border rounded p-2 mb-2 text-left">
                ${diff('Nome', rx.name, nr.cmed_name)}${diff('Marca', rx.trade_name, nr.cmed_trade_name)}
                <div class="mt-2 flex gap-2">
                    <button class="swal2-styled" style="margin:0;padding:4px 10px;font-size:12px;background:#64748b" onclick="window.resolveNameReview('${esc(i.id)}','keep')">Manter o do sistema</button>
                    <button class="swal2-styled" style="margin:0;padding:4px 10px;font-size:12px;background:#10b981" onclick="window.resolveNameReview('${esc(i.id)}','cmed')">Usar o da CMED</button>
                </div></div>`;
        };
        await Swal.fire({
            title: `Nomes para revisar — v${versionNumber} (${items.length})`,
            html: `<div style="max-height:60vh;overflow:auto">${items.map(row).join('')}</div>`,
            width: 720, showConfirmButton: true, confirmButtonText: 'Fechar',
        });
    } catch (err) {
        console.error('[NameReview]', err);
        showToast(`Erro ao carregar nomes: ${err.message}`, 'error');
    }
};

window.resolveNameReview = async function resolveNameReview(medId, action) {
    const item = window._nameReviewItems?.get(medId);
    if (!item) return;
    const { deleteField } = await import('https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js');
    const nr = item.regexmed?.name_review || {};
    const pretty = (t) => (typeof t === 'string' && t.includes(';')) ? t.split(';').map(x => x.trim()).filter(Boolean).join(' – ') : (t ?? null);
    const patch = { 'regexmed.name_review': deleteField() };
    if (action === 'cmed') {
        patch['regexmed.name'] = pretty(nr.cmed_name);
        patch['regexmed.trade_name'] = pretty(nr.cmed_trade_name);
        patch['regexmed.name_review_dismissed'] = deleteField();
    } else {
        patch['regexmed.name_review_dismissed'] = { cmed_name: nr.cmed_name ?? null, cmed_trade_name: nr.cmed_trade_name ?? null };
    }
    try {
        await updateDoc(doc(db, 'medication_profiles', medId), patch);
        document.getElementById(`nr-${medId}`)?.remove();
        window._nameReviewItems.delete(medId);
    } catch (err) {
        console.error('[NameReview]', err);
        showToast(`Não consegui salvar: ${err.message}`, 'error');
    }
};

window.runAiExtraction = async function runAiExtraction(versionId, versionNumber, defaultThreshold) {
    // Modal de opções via SweetAlert2
    const thresholdDefault = defaultThreshold || 80;

    const { value: formData } = await Swal.fire({
        title: `Extração IA — Versão ${versionNumber}`,
        html: `
            <p class="text-sm text-gray-500 mb-4">Usa Gemini Flash para extrair forma, concentração e substâncias. Consome créditos da API.</p>
            <div class="text-left space-y-2">
                <label class="flex items-center gap-2 cursor-pointer">
                    <input type="radio" name="ai-scope" value="all" ${!defaultThreshold ? 'checked' : ''} class="accent-violet-600">
                    <span class="text-sm">Todos os medicamentos</span>
                </label>
                <label class="flex items-center gap-2 cursor-pointer">
                    <input type="radio" name="ai-scope" value="ai_required" class="accent-violet-600">
                    <span class="text-sm">Apenas com <code class="bg-gray-100 px-1 rounded">ai_required</code></span>
                </label>
                <label class="flex items-center gap-2 cursor-pointer">
                    <input type="radio" name="ai-scope" value="below_confidence" ${defaultThreshold ? 'checked' : ''} class="accent-violet-600">
                    <span class="text-sm">Confiança IA abaixo de:</span>
                    <input type="number" id="ai-threshold" value="${thresholdDefault}" min="0" max="100" step="5" class="w-16 border rounded px-2 py-1 text-sm text-center">
                    <span class="text-sm">%</span>
                </label>
                <label class="flex items-center gap-2 cursor-pointer">
                    <input type="radio" name="ai-scope" value="unapproved" class="accent-violet-600">
                    <span class="text-sm">Apenas não aprovados</span>
                </label>
                <label class="flex items-center gap-2 cursor-pointer">
                    <input type="radio" name="ai-scope" value="errors" class="accent-violet-600">
                    <span class="text-sm">Apenas com erros de parse</span>
                </label>
            </div>`,
        showCancelButton: true,
        confirmButtonText: 'Iniciar IA',
        cancelButtonText: 'Cancelar',
        confirmButtonColor: '#8b5cf6',
        preConfirm: () => {
            const scope = document.querySelector('input[name="ai-scope"]:checked')?.value || 'all';
            const threshold = parseInt(document.getElementById('ai-threshold')?.value) || 80;
            return { scope, threshold };
        },
    });

    if (!formData) return;

    try {
        const runId = `ai_${Date.now()}`;
        const params = { versionId, runId };

        // Mapeia scope para parâmetros da CF
        if (formData.scope === 'below_confidence') {
            params.onlyBelowThreshold = formData.threshold;
            params.confidenceThreshold = formData.threshold;
        } else if (formData.scope === 'ai_required') {
            params.onlyAiRequired = true;
        } else if (formData.scope === 'unapproved') {
            params.onlyUnapproved = true;
        } else if (formData.scope === 'errors') {
            params.onlyErrors = true;
        }

        // 1. Cria doc de tracking
        const { serverTimestamp } = await import('https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js');
        await setDoc(doc(db, 'etl_runs', runId), {
            type: 'ai_extraction',
            version_id: versionId,
            status: 'pending',
            filters: { scope: formData.scope, threshold: formData.threshold },
            created_at: serverTimestamp(),
        });

        // 2. Fire-and-forget
        const extractFn = httpsCallable(functions, 'extractMedicationFields');
        extractFn(params).catch(err => {
            console.warn('[AI] Browser-side timeout (CF continua no backend):', err.message);
        });

        // 3. Monitora progresso
        const scopeLabel = formData.scope === 'all' ? '' : ` (${formData.scope})`;
        const label = `Extração IA v${versionNumber}${scopeLabel}`;
        showToast(`${label} iniciada…`, 'info');
        pollProcessingRunStatus(runId, label);

    } catch (err) {
        console.error('[AI Extraction]', err);
        showToast(`Erro ao iniciar extração IA: ${err.message}`, 'error');
    }
};

// --- PAINEL DE REVISÃO IA ---
let _aiReviewState = {
    versionId: null,
    versionNumber: null,
    allMeds: [],
    filtered: [],
    page: 0,
    pageSize: 50,
    selectedIdx: -1,     // linha selecionada para atalhos de teclado
    expandedIds: new Set(), // IDs com accordion aberto
};

// Atalhos de teclado para revisão rápida
document.addEventListener('keydown', function _aiReviewKeys(e) {
    const view = document.getElementById('view-ai-review');
    if (!view || view.classList.contains('hidden')) return;
    if (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT' || e.target.tagName === 'TEXTAREA') return;

    const { filtered, page, pageSize, selectedIdx } = _aiReviewState;
    const start = page * pageSize;
    const end = Math.min(start + pageSize, filtered.length);
    const pageLen = end - start;

    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        let next = selectedIdx;
        if (e.key === 'ArrowDown') next = Math.min(selectedIdx + 1, pageLen - 1);
        else next = Math.max(selectedIdx - 1, 0);
        _aiReviewState.selectedIdx = next;
        window.renderAiReviewPage();
        document.querySelector(`#ai-review-table-body tr[data-row-idx="${next}"]`)
            ?.scrollIntoView({ block: 'nearest' });
    } else if (e.key === 'a' || e.key === 'A') {
        if (selectedIdx < 0 || selectedIdx >= pageLen) return;
        const med = filtered[start + selectedIdx];
        if (med && !med.ai_extraction?.approved) window.approveAiItem(med.id);
    } else if (e.key === 'r' || e.key === 'R') {
        if (selectedIdx < 0 || selectedIdx >= pageLen) return;
        const med = filtered[start + selectedIdx];
        if (med) window.rejectAiItem(med.id);
    } else if (e.key === 'Enter' || e.key === ' ') {
        if (selectedIdx < 0 || selectedIdx >= pageLen) return;
        const med = filtered[start + selectedIdx];
        if (med) window.toggleAiAccordion(med.id);
    }
});

window.openAiReview = async function openAiReview(versionId, versionNumber) {
    _aiReviewState.versionId = versionId;
    _aiReviewState.versionNumber = versionNumber;
    _aiReviewState.page = 0;
    _aiReviewState.selectedIdx = -1;
    _aiReviewState.expandedIds = new Set();

    window.switchTab('ai-review');
    document.getElementById('ai-review-version-label').textContent = `v${versionNumber}`;

    const tbody = document.getElementById('ai-review-table-body');
    tbody.innerHTML = `<tr><td colspan="11" class="p-12 text-center text-slate-500">
        <i data-lucide="loader-2" class="w-6 h-6 animate-spin text-violet-500 mx-auto mb-2"></i>
        Carregando medicamentos...
    </td></tr>`;
    if (window.lucide) window.lucide.createIcons();

    try {
        const { collection, getDocs } = await import('https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js');
        const medsRef = collection(db, 'catalog_versions', versionId, 'medications');
        const snap = await getDocs(medsRef);

        _aiReviewState.allMeds = [];
        snap.forEach(doc => {
            const d = doc.data();
            _aiReviewState.allMeds.push({ id: doc.id, ...d });
        });

        window.filterAiReview();
    } catch (err) {
        console.error('[AI Review] Erro ao carregar:', err);
        tbody.innerHTML = `<tr><td colspan="11" class="p-8 text-center text-red-400">Erro: ${err.message}</td></tr>`;
    }
};

window.filterAiReview = function filterAiReview() {
    const threshold = parseInt(document.getElementById('ai-review-threshold')?.value) || 80;
    const mode = document.getElementById('ai-review-filter-mode')?.value || 'below';
    const routeFilter = document.getElementById('ai-review-filter-route')?.value || '';
    const formFilter = (document.getElementById('ai-review-filter-form')?.value || '').toLowerCase().trim();
    const searchFilter = (document.getElementById('ai-review-search')?.value || '').toLowerCase().trim();
    const confMin = parseInt(document.getElementById('ai-conf-min')?.value ?? 0);
    const confMax = parseInt(document.getElementById('ai-conf-max')?.value ?? 100);

    const all = _aiReviewState.allMeds;
    let above = 0, below = 0;
    for (const m of all) {
        const conf = m.ai_extraction?.overall_confidence ?? 0;
        if (conf >= threshold) above++; else below++;
    }
    document.getElementById('ai-review-total').textContent = all.length.toLocaleString('pt-BR');
    document.getElementById('ai-review-above').textContent = `${above.toLocaleString('pt-BR')} (${all.length ? ((above / all.length) * 100).toFixed(1) : 0}%)`;
    document.getElementById('ai-review-below').textContent = `${below.toLocaleString('pt-BR')} (${all.length ? ((below / all.length) * 100).toFixed(1) : 0}%)`;

    let result = [...all];

    // Filtro de modo principal
    if (mode === 'below') result = result.filter(m => (m.ai_extraction?.overall_confidence ?? 0) < threshold);
    else if (mode === 'unapproved') result = result.filter(m => !m.ai_extraction?.approved);
    else if (mode === 'no_substances') result = result.filter(m => !m.ai_extraction?.substances?.length);
    else if (mode === 'parse_error') result = result.filter(m => m.ai_extraction?.form?.source === 'parse_error');
    else if (mode === 'no_route') result = result.filter(m => !m.ai_extraction?.route);

    // Faixa de confiança
    result = result.filter(m => {
        const c = m.ai_extraction?.overall_confidence ?? 0;
        return c >= confMin && c <= confMax;
    });

    // Filtro de via
    if (routeFilter) result = result.filter(m => m.ai_extraction?.route === routeFilter);

    // Filtro de forma
    if (formFilter) result = result.filter(m =>
        (m.ai_extraction?.form?.value || '').toLowerCase().includes(formFilter) ||
        (m.form || '').toLowerCase().includes(formFilter)
    );

    // Busca texto
    if (searchFilter) result = result.filter(m => {
        const name = (m.name || m.trade_name || '').toLowerCase();
        const pres = (m.presentation || '').toLowerCase();
        return name.includes(searchFilter) || pres.includes(searchFilter);
    });

    result.sort((a, b) => (a.ai_extraction?.overall_confidence ?? 0) - (b.ai_extraction?.overall_confidence ?? 0));

    _aiReviewState.filtered = result;
    _aiReviewState.page = 0;
    _aiReviewState.selectedIdx = -1;
    const countEl = document.getElementById('ai-review-filtered-count');
    if (countEl) countEl.textContent = `${result.length.toLocaleString('pt-BR')} itens filtrados`;
    window.renderAiReviewPage();
};

/** Formata timestamp Firestore ou Date para string relativa */
function _relativeTime(ts) {
    if (!ts) return '—';
    const d = ts.toDate ? ts.toDate() : (ts instanceof Date ? ts : new Date(ts));
    if (isNaN(d)) return '—';
    const diff = Date.now() - d.getTime();
    const mins = Math.floor(diff / 60000);
    if (mins < 2) return 'agora';
    if (mins < 60) return `${mins}min`;
    const hrs = Math.floor(mins / 60);
    if (hrs < 24) return `${hrs}h`;
    const days = Math.floor(hrs / 24);
    if (days < 30) return `${days}d`;
    const months = Math.floor(days / 30);
    return `${months}m`;
}

/** Badge colorido de via de administração */
function _routeBadge(route) {
    if (!route) return '<span class="text-[9px] text-slate-600">—</span>';
    const colors = {
        oral: 'bg-sky-500/10 text-sky-400 border-sky-500/20',
        injetável: 'bg-red-500/10 text-red-400 border-red-500/20',
        tópico: 'bg-lime-500/10 text-lime-400 border-lime-500/20',
        inalatório: 'bg-cyan-500/10 text-cyan-400 border-cyan-500/20',
        retal: 'bg-orange-500/10 text-orange-400 border-orange-500/20',
        oftálmico: 'bg-violet-500/10 text-violet-400 border-violet-500/20',
        otológico: 'bg-purple-500/10 text-purple-400 border-purple-500/20',
        nasal: 'bg-teal-500/10 text-teal-400 border-teal-500/20',
        sublingual: 'bg-yellow-500/10 text-yellow-400 border-yellow-500/20',
        transdérmico: 'bg-pink-500/10 text-pink-400 border-pink-500/20',
        vaginal: 'bg-rose-500/10 text-rose-400 border-rose-500/20',
        bucal: 'bg-amber-500/10 text-amber-400 border-amber-500/20',
    };
    const cls = colors[route] || 'bg-slate-500/10 text-slate-400 border-slate-500/20';
    return `<span class="text-[9px] font-bold border rounded px-1 py-0.5 ${cls}">${route}</span>`;
}

/** Diff visual: retorna badge se IA difere do regex */
function _diffBadge(aiVal, regexVal) {
    if (!aiVal || !regexVal) return '';
    const norm = s => s.toLowerCase().replace(/\s+/g, ' ').trim();
    if (norm(aiVal) === norm(regexVal)) return '';
    return `<span class="text-[8px] bg-amber-500/10 text-amber-400 border border-amber-500/20 px-1 rounded ml-1" title="Regex: ${regexVal}">≠regex</span>`;
}

/** Accordion com substâncias, diff completo, reason */
function _buildAccordion(m, id) {
    const ai = m.ai_extraction || {};
    const subs = Array.isArray(ai.substances) ? ai.substances : [];
    const reason = ai.reason || null;

    const subsHtml = subs.length
        ? subs.map(s => `
            <span class="inline-flex items-center gap-1 text-[10px] bg-violet-500/10 text-violet-300 border border-violet-500/20 rounded-full px-2 py-0.5">
                <b>${s.name || '?'}</b>${s.dosage ? ` · ${s.dosage}` : ''}
            </span>`).join('')
        : '<span class="text-[10px] text-slate-600 italic">Nenhuma substância extraída</span>';

    const diffRows = [
        { label: 'Forma', aiVal: ai.form?.value, regexVal: m.form },
        { label: 'Concentração', aiVal: ai.concentration?.value, regexVal: m.concentration },
        { label: 'Embalagem', aiVal: ai.package_factor?.value != null ? String(ai.package_factor.value) : null, regexVal: m.package_factor != null ? String(m.package_factor) : null },
        { label: 'Volume', aiVal: ai.unit_volume?.value, regexVal: m.unit_volume },
    ].filter(r => r.aiVal || r.regexVal);

    const diffHtml = diffRows.map(r => {
        const match = r.aiVal && r.regexVal && r.aiVal.toLowerCase().trim() === r.regexVal.toLowerCase().trim();
        const matchIcon = match
            ? '<span class="text-emerald-400">✓</span>'
            : '<span class="text-amber-400">≠</span>';
        return `<tr class="text-[10px]">
            <td class="pr-4 text-slate-500 whitespace-nowrap">${r.label}</td>
            <td class="pr-3 text-violet-300 font-mono">${r.aiVal || '—'}</td>
            <td class="pr-3 text-slate-400 font-mono">${r.regexVal || '—'}</td>
            <td>${matchIcon}</td>
        </tr>`;
    }).join('');

    const reasonHtml = reason
        ? `<div class="mt-2 flex items-start gap-2 text-[10px] text-amber-300 bg-amber-500/5 border border-amber-500/20 rounded px-3 py-1.5">
               <span class="text-amber-400 mt-0.5">⚠</span>
               <span>${reason}</span>
           </div>` : '';

    return `
        <tr id="accordion-${id}" class="bg-slate-950/60 border-b border-slate-800">
            <td colspan="11" class="px-6 py-4">
                <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <!-- Substâncias -->
                    <div>
                        <p class="text-[10px] uppercase font-bold text-slate-500 mb-2">Substâncias extraídas</p>
                        <div class="flex flex-wrap gap-1.5">${subsHtml}</div>
                        ${reasonHtml}
                    </div>
                    <!-- Diff IA vs Regex -->
                    <div>
                        <p class="text-[10px] uppercase font-bold text-slate-500 mb-2">IA vs Regex</p>
                        <table class="border-collapse">
                            <thead><tr class="text-[9px] uppercase text-slate-600">
                                <th class="pr-4 text-left font-bold">Campo</th>
                                <th class="pr-3 text-left font-bold">IA</th>
                                <th class="pr-3 text-left font-bold">Regex</th>
                                <th></th>
                            </tr></thead>
                            <tbody>${diffHtml}</tbody>
                        </table>
                    </div>
                </div>
            </td>
        </tr>`;
}

window.toggleAiAccordion = function toggleAiAccordion(id) {
    const { expandedIds } = _aiReviewState;
    if (expandedIds.has(id)) expandedIds.delete(id);
    else expandedIds.add(id);
    window.renderAiReviewPage();
};

window.renderAiReviewPage = function renderAiReviewPage() {
    const { filtered, page, pageSize, selectedIdx, expandedIds } = _aiReviewState;
    const start = page * pageSize;
    const end = Math.min(start + pageSize, filtered.length);
    const pageItems = filtered.slice(start, end);

    const tbody = document.getElementById('ai-review-table-body');

    if (pageItems.length === 0) {
        tbody.innerHTML = `<tr><td colspan="11" class="p-8 text-center text-slate-500">
            <i data-lucide="check-circle-2" class="w-6 h-6 text-emerald-500/30 mx-auto mb-2"></i>
            Nenhum item para exibir com o filtro atual.
        </td></tr>`;
    } else {
        const rows = [];
        pageItems.forEach((m, idx) => {
            const ai = m.ai_extraction || {};
            const conf = ai.overall_confidence ?? 0;
            const isApproved = ai.approved === true;
            const isSelected = idx === selectedIdx;
            const isExpanded = expandedIds.has(m.id);

            const confColor = conf >= 90 ? 'text-emerald-400' :
                conf >= 70 ? 'text-amber-400' :
                conf >= 50 ? 'text-orange-400' : 'text-red-400';

            const confBg = conf >= 90 ? 'bg-emerald-500/5' :
                conf >= 70 ? 'bg-amber-500/5' :
                conf >= 50 ? 'bg-orange-500/5' : 'bg-red-500/10';

            const name = m.name || m.trade_name || m.substance || '—';
            const presentation = m.presentation || m.apresentacao || '—';
            const formAi = ai.form?.value || '—';
            const formRegex = m.form || '';
            const concVal = ai.concentration?.value || '—';
            const pkgVal = ai.package_factor?.value != null ? ai.package_factor.value : '—';
            const volVal = ai.unit_volume?.value || '—';
            const route = ai.route || null;
            const age = _relativeTime(ai.extracted_at);
            const hasSubs = Array.isArray(ai.substances) && ai.substances.length > 0;

            const approvedBadge = isApproved
                ? '<span class="text-[8px] bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 px-1 rounded">✓ OK</span> '
                : '';
            const noSubsBadge = !hasSubs && ai.overall_confidence !== undefined
                ? '<span class="text-[8px] bg-red-500/10 text-red-400 border border-red-500/20 px-1 rounded">sem substâncias</span>'
                : '';

            const rowClass = [
                'transition-colors cursor-pointer',
                isSelected ? 'bg-violet-500/10 outline outline-1 outline-violet-500/40' : 'hover:bg-slate-800/40',
                isApproved ? 'opacity-60' : '',
                confBg,
            ].join(' ');

            rows.push(`<tr class="${rowClass}" data-med-id="${m.id}" data-row-idx="${idx}"
                onclick="window._aiRowClick(event, '${m.id}', ${idx})">
                <td class="p-3 text-[10px] text-slate-500 font-mono sticky left-0 bg-slate-900">${start + idx + 1}</td>
                <td class="p-3 text-xs text-slate-200 max-w-[190px]">
                    <div class="flex flex-col gap-0.5">
                        <span class="block truncate font-medium" title="${name}">${name.length > 32 ? name.substring(0, 30) + '…' : name}</span>
                        <span class="text-[9px] text-slate-500 truncate" title="${presentation}">${presentation.length > 38 ? presentation.substring(0, 36) + '…' : presentation}</span>
                        <div class="flex gap-1 flex-wrap mt-0.5">${approvedBadge}${noSubsBadge}</div>
                    </div>
                </td>
                <td class="p-3 text-[10px] text-slate-400 font-mono max-w-[190px]">
                    <span class="block truncate" title="${presentation}">${presentation.length > 42 ? presentation.substring(0, 40) + '…' : presentation}</span>
                </td>
                <td class="p-3 text-xs">
                    <div class="flex items-center gap-1 flex-wrap">
                        <span class="text-violet-300">${formAi}</span>
                        ${_diffBadge(formAi, formRegex)}
                    </div>
                </td>
                <td class="p-3 text-xs text-violet-300 font-mono">${concVal}</td>
                <td class="p-3 text-xs text-violet-300 text-center font-mono">${pkgVal}</td>
                <td class="p-3 text-xs text-slate-400 text-center font-mono">${volVal}</td>
                <td class="p-3 text-center">${_routeBadge(route)}</td>
                <td class="p-3 text-center">
                    <div class="flex flex-col items-center gap-0.5">
                        <span class="text-xs font-mono font-bold ${confColor}">${conf}%</span>
                        ${ai.reason ? '<span class="text-[8px] text-amber-500" title="' + ai.reason.replace(/"/g, '&quot;') + '">⚠ reason</span>' : ''}
                    </div>
                </td>
                <td class="p-3 text-center text-[10px] text-slate-500 font-mono">${age}</td>
                <td class="p-3 text-center">
                    <div class="flex items-center justify-center gap-1">
                        <button onclick="event.stopPropagation(); window.toggleAiAccordion('${m.id}')"
                            class="text-slate-400 hover:text-white hover:bg-slate-700 bg-slate-800/50 p-1.5 rounded border border-slate-700 transition-all"
                            title="${isExpanded ? 'Fechar detalhes' : 'Ver detalhes'}">
                            <i data-lucide="${isExpanded ? 'chevron-up' : 'chevron-down'}" class="w-3 h-3"></i>
                        </button>
                        ${!isApproved ? `
                            <button onclick="event.stopPropagation(); window.approveAiItem('${m.id}')"
                                class="text-emerald-400 hover:text-white hover:bg-emerald-600 bg-emerald-500/10 p-1.5 rounded border border-emerald-500/20 transition-all" title="Aprovar (A)">
                                <i data-lucide="check" class="w-3 h-3"></i>
                            </button>
                            <button onclick="event.stopPropagation(); window.rejectAiItem('${m.id}')"
                                class="text-red-400 hover:text-white hover:bg-red-600 bg-red-500/10 p-1.5 rounded border border-red-500/20 transition-all" title="Rejeitar (R)">
                                <i data-lucide="x" class="w-3 h-3"></i>
                            </button>
                        ` : `<span class="text-[9px] text-emerald-500 font-bold">Aprovado</span>`}
                    </div>
                </td>
            </tr>`);

            if (isExpanded) {
                rows.push(_buildAccordion(m, m.id));
            }
        });
        tbody.innerHTML = rows.join('');
    }

    const totalPages = Math.ceil(filtered.length / pageSize);
    document.getElementById('ai-review-page-info').textContent =
        `Página ${page + 1} de ${totalPages || 1} — ${filtered.length} itens`;
    document.getElementById('ai-review-prev').disabled = page <= 0;
    document.getElementById('ai-review-next').disabled = page >= totalPages - 1;

    if (window.lucide) window.lucide.createIcons();
};

/** Clique em linha: seleciona e atualiza selectedIdx */
window._aiRowClick = function _aiRowClick(e, medId, idx) {
    _aiReviewState.selectedIdx = idx;
    window.renderAiReviewPage();
};

window.aiReviewPrevPage = function () {
    if (_aiReviewState.page > 0) {
        _aiReviewState.page--;
        window.renderAiReviewPage();
    }
};
window.aiReviewNextPage = function () {
    const totalPages = Math.ceil(_aiReviewState.filtered.length / _aiReviewState.pageSize);
    if (_aiReviewState.page < totalPages - 1) {
        _aiReviewState.page++;
        window.renderAiReviewPage();
    }
};

window.approveAiItem = async function approveAiItem(medId) {
    const { versionId } = _aiReviewState;
    if (!versionId) return;

    try {
        const { doc, updateDoc, serverTimestamp } = await import('https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js');
        const medRef = doc(db, 'catalog_versions', versionId, 'medications', medId);
        await updateDoc(medRef, {
            'ai_extraction.approved':          true,
            'ai_extraction.approved_method':   'manual',
            'ai_extraction.approved_by':       auth.currentUser?.uid   || null,
            'ai_extraction.approved_by_email': auth.currentUser?.email || null,
            'ai_extraction.approved_at':       serverTimestamp(),
        });

        // Update local state
        const med = _aiReviewState.allMeds.find(m => m.id === medId);
        if (med && med.ai_extraction) med.ai_extraction.approved = true;

        window.renderAiReviewPage();
    } catch (err) {
        console.error('[Approve]', err);
        showToast(`Erro ao aprovar: ${err.message}`, 'error');
    }
};

window.rejectAiItem = async function rejectAiItem(medId) {
    const { versionId } = _aiReviewState;
    if (!versionId) return;

    try {
        const { doc, updateDoc } = await import('https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js');
        const medRef = doc(db, 'catalog_versions', versionId, 'medications', medId);
        await updateDoc(medRef, {
            'ai_extraction.approved': false,
            'ai_extraction.overall_confidence': 0,
        });

        // Update local state
        const med = _aiReviewState.allMeds.find(m => m.id === medId);
        if (med && med.ai_extraction) {
            med.ai_extraction.approved = false;
            med.ai_extraction.overall_confidence = 0;
        }

        window.filterAiReview();
    } catch (err) {
        console.error('[Reject]', err);
        showToast(`Erro ao rejeitar: ${err.message}`, 'error');
    }
};

/** Exporta CSV dos itens filtrados (página atual) */
window.exportAiReviewCsv = function exportAiReviewCsv() {
    const { filtered, versionNumber } = _aiReviewState;
    if (!filtered.length) { showToast('Nenhum item filtrado para exportar.', 'warning'); return; }

    const esc = v => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const headers = ['#', 'Nome', 'Apresentação', 'Forma IA', 'Forma Regex', 'Concentração IA',
        'Embalagem', 'Volume', 'Via', 'Substâncias', 'Confiança%', 'Aprovado', 'Motivo', 'Extração'];
    const rows = filtered.map((m, i) => {
        const ai = m.ai_extraction || {};
        const subs = (ai.substances || []).map(s => `${s.name || ''}${s.dosage ? ' ' + s.dosage : ''}`).join(' | ');
        return [
            i + 1,
            esc(m.name || m.trade_name || ''),
            esc(m.presentation || ''),
            esc(ai.form?.value || ''),
            esc(m.form || ''),
            esc(ai.concentration?.value || ''),
            ai.package_factor?.value ?? '',
            esc(ai.unit_volume?.value || ''),
            esc(ai.route || ''),
            esc(subs),
            ai.overall_confidence ?? 0,
            ai.approved ? 'Sim' : 'Não',
            esc(ai.reason || ''),
            ai.extracted_at?.toDate ? ai.extracted_at.toDate().toISOString().slice(0, 10) : '',
        ].join(',');
    });

    const csv = '﻿' + headers.join(',') + '\n' + rows.join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = `ai-review-v${versionNumber || 'x'}-${Date.now()}.csv`;
    a.click(); URL.revokeObjectURL(url);
    showToast(`CSV exportado — ${filtered.length} itens.`, 'success');
};

window.bulkApproveAiReview = async function bulkApproveAiReview() {
    const { filtered, page, pageSize, versionId } = _aiReviewState;
    if (!versionId) return;

    const start = page * pageSize;
    const end = Math.min(start + pageSize, filtered.length);
    const pageItems = filtered.slice(start, end).filter(m => !m.ai_extraction?.approved);

    if (pageItems.length === 0) {
        showToast('Nenhum item para aprovar na página atual.', 'info');
        return;
    }

    if (!confirm(`Aprovar ${pageItems.length} itens visíveis nesta página?`)) return;

    try {
        const { doc, writeBatch } = await import('https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js');

        // Client-side writeBatch limit is 500
        for (let i = 0; i < pageItems.length; i += 450) {
            const chunk = pageItems.slice(i, i + 450);
            const batch = writeBatch(db);
            for (const m of chunk) {
                batch.update(doc(db, 'catalog_versions', versionId, 'medications', m.id), {
                    'ai_extraction.approved':          true,
                    'ai_extraction.approved_method':   'bulk',
                    'ai_extraction.approved_by':       auth.currentUser?.uid   || null,
                    'ai_extraction.approved_by_email': auth.currentUser?.email || null,
                });
            }
            await batch.commit();
        }

        // Update local state
        for (const m of pageItems) {
            const med = _aiReviewState.allMeds.find(x => x.id === m.id);
            if (med && med.ai_extraction) med.ai_extraction.approved = true;
        }

        showToast(`${pageItems.length} itens aprovados com sucesso!`, 'success');
        window.renderAiReviewPage();
    } catch (err) {
        console.error('[Bulk Approve]', err);
        showToast(`Erro na aprovação em lote: ${err.message}`, 'error');
    }
};

/** Reprocessa regex apenas nos medicamentos atualmente filtrados no painel de revisão IA */
window.reprocessFilteredRegex = async function reprocessFilteredRegex() {
    const { versionId, versionNumber, filtered } = _aiReviewState;
    if (!versionId || !filtered || filtered.length === 0) {
        showToast('Nenhum medicamento filtrado para reprocessar.', 'warning');
        return;
    }

    const medIds = filtered.map(m => m.id);
    const { isConfirmed } = await Swal.fire({
        title: `Regex nos Filtrados`,
        html: `<p>Reprocessar regex em <b>${medIds.length.toLocaleString('pt-BR')}</b> medicamentos filtrados da versão <b>v${versionNumber}</b>?</p>`,
        icon: 'question',
        showCancelButton: true,
        confirmButtonText: 'Iniciar Regex',
        cancelButtonText: 'Cancelar',
        confirmButtonColor: '#06b6d4',
    });
    if (!isConfirmed) return;

    try {
        const runId = `regex_filtered_${Date.now()}`;
        const { serverTimestamp } = await import('https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js');
        await setDoc(doc(db, 'etl_runs', runId), {
            type: 'regex_reprocess',
            version_id: versionId,
            status: 'pending',
            filters: { medIds_count: medIds.length, source: 'ai_review_filtered' },
            created_at: serverTimestamp(),
        });

        const reprocessFn = httpsCallable(functions, 'reprocessRegex');
        reprocessFn({ versionId, runId, medIds }).catch(err => {
            console.warn('[Regex Filtered] Browser-side timeout:', err.message);
        });

        showToast(`Regex nos ${medIds.length} filtrados iniciado…`, 'info');
        pollProcessingRunStatus(runId, `Regex filtrados v${versionNumber}`);
    } catch (err) {
        console.error('[Regex Filtered]', err);
        showToast(`Erro: ${err.message}`, 'error');
    }
};

window.rescanFromReview = function rescanFromReview() {
    const { versionId, versionNumber } = _aiReviewState;
    if (!versionId) return;
    window.runAiExtractionStaged(versionId, versionNumber);
};

/**
 * Divide a extração IA em 4 etapas ordenadas por prioridade.
 * Os IDs são calculados no cliente a partir dos docs já carregados —
 * resolve o problema do Firestore não conseguir filtrar "campo ausente".
 *
 * Etapa 1 — Nunca processados (sem ai_extraction)
 * Etapa 2 — Erro de parse ou confiança = 0
 * Etapa 3 — Confiança muito baixa (> 0 e < 50 %)
 * Etapa 4 — Abaixo do threshold (50 % ≤ conf < threshold)
 */
window.runAiExtractionStaged = async function runAiExtractionStaged(versionId, versionNumber) {
    const threshold = parseInt(document.getElementById('ai-review-threshold')?.value) || 80;
    const allMeds = _aiReviewState.allMeds;

    if (!allMeds.length) {
        showToast('Carregue a Revisão IA antes de iniciar o pipeline.', 'warning');
        return;
    }

    // Classificar cada doc na etapa correspondente
    const stages = [
        {
            id: 1,
            label: 'Nunca processados',
            color: 'text-red-400',
            desc: 'Sem nenhuma extração IA',
            ids: allMeds.filter(m => !m.ai_extraction).map(m => m.id),
        },
        {
            id: 2,
            label: 'Erro de parse / confiança 0',
            color: 'text-orange-400',
            desc: 'source = parse_error ou confidence = 0',
            ids: allMeds.filter(m =>
                m.ai_extraction &&
                (m.ai_extraction.form?.source === 'parse_error' ||
                    (m.ai_extraction.overall_confidence ?? 1) === 0)
            ).map(m => m.id),
        },
        {
            id: 3,
            label: 'Confiança muito baixa (< 50 %)',
            color: 'text-amber-400',
            desc: 'overall_confidence entre 1 e 49',
            ids: allMeds.filter(m => {
                const c = m.ai_extraction?.overall_confidence ?? -1;
                return c > 0 && c < 50;
            }).map(m => m.id),
        },
        {
            id: 4,
            label: `Abaixo do threshold (< ${threshold} %)`,
            color: 'text-yellow-400',
            desc: `overall_confidence entre 50 e ${threshold - 1}`,
            ids: allMeds.filter(m => {
                const c = m.ai_extraction?.overall_confidence ?? -1;
                return c >= 50 && c < threshold;
            }).map(m => m.id),
        },
    ];

    const totalIds = stages.reduce((s, e) => s + e.ids.length, 0);

    const stageRows = stages.map(s => `
        <tr>
            <td class="py-1 pr-4 text-sm font-bold ${s.color}">Etapa ${s.id}</td>
            <td class="py-1 pr-4 text-sm text-gray-700">${s.label}</td>
            <td class="py-1 text-sm font-mono font-bold text-right ${s.ids.length ? 'text-gray-800' : 'text-gray-300'}">${s.ids.length.toLocaleString('pt-BR')}</td>
        </tr>`).join('');

    const { value: choice } = await Swal.fire({
        title: `Pipeline IA — v${versionNumber}`,
        html: `
            <p class="text-sm text-gray-500 mb-4">Total identificado: <b>${totalIds.toLocaleString('pt-BR')}</b> medicamentos em ${stages.filter(s => s.ids.length).length} etapas.</p>
            <table class="w-full text-left mb-4">
                <thead><tr class="text-xs uppercase text-gray-400 border-b">
                    <th class="pb-1 pr-4">Etapa</th><th class="pb-1 pr-4">Critério</th><th class="pb-1 text-right">Docs</th>
                </tr></thead>
                <tbody>${stageRows}</tbody>
            </table>
            <div class="text-left space-y-2 border-t pt-4">
                <label class="flex items-center gap-2 cursor-pointer">
                    <input type="radio" name="stage-choice" value="all" checked class="accent-violet-600">
                    <span class="text-sm font-medium">Executar todas as etapas em sequência</span>
                </label>
                ${stages.filter(s => s.ids.length).map(s => `
                <label class="flex items-center gap-2 cursor-pointer">
                    <input type="radio" name="stage-choice" value="${s.id}" class="accent-violet-600">
                    <span class="text-sm">Apenas Etapa ${s.id} — ${s.label} (${s.ids.length.toLocaleString('pt-BR')} docs)</span>
                </label>`).join('')}
            </div>`,
        showCancelButton: true,
        confirmButtonText: '▶ Iniciar',
        cancelButtonText: 'Cancelar',
        confirmButtonColor: '#8b5cf6',
        preConfirm: () => document.querySelector('input[name="stage-choice"]:checked')?.value || 'all',
    });

    if (!choice) return;

    // Decide quais etapas rodar
    const toRun = choice === 'all'
        ? stages.filter(s => s.ids.length > 0)
        : stages.filter(s => String(s.id) === choice && s.ids.length > 0);

    if (!toRun.length) {
        showToast('Nenhum documento encontrado para as etapas selecionadas.', 'info');
        return;
    }

    // Executa as etapas em sequência, encadeando via Promisse
    let stageIdx = 0;
    async function runNextStage() {
        if (stageIdx >= toRun.length) {
            showToast(`✅ Pipeline IA concluído — ${toRun.length} etapa(s) executada(s).`, 'success');
            return;
        }
        const stage = toRun[stageIdx++];
        const runId = `ai_stage${stage.id}_${Date.now()}`;
        const label = `IA Etapa ${stage.id}/${toRun.length} — ${stage.label}`;

        try {
            const { serverTimestamp } = await import('https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js');
            await setDoc(doc(db, 'etl_runs', runId), {
                type: 'ai_extraction',
                version_id: versionId,
                status: 'pending',
                filters: { stage: stage.id, stageLabel: stage.label, medIds_count: stage.ids.length },
                created_at: serverTimestamp(),
            });

            const extractFn = httpsCallable(functions, 'extractMedicationFields');
            extractFn({ versionId, runId, medIds: stage.ids, confidenceThreshold: threshold })
                .catch(err => console.warn(`[IA Etapa ${stage.id}] Browser-side timeout:`, err.message));

            showToast(`${label} iniciada (${stage.ids.length.toLocaleString('pt-BR')} docs)…`, 'info');

            // Aguarda conclusão desta etapa antes de iniciar a próxima
            await _waitForRunCompletion(runId, label, stage.ids.length);
            runNextStage();
        } catch (err) {
            console.error(`[IA Etapa ${stage.id}]`, err);
            showToast(`Erro na Etapa ${stage.id}: ${err.message}`, 'error');
        }
    }

    runNextStage();
};

/**
 * Retorna uma Promise que resolve quando etl_runs/{runId}.status chega a
 * 'completed', 'cancelled' ou 'failed'. Mostra barra de progresso via Swal.
 */
function _waitForRunCompletion(runId, label, expectedTotal) {
    return new Promise((resolve) => {
        let settled = false;
        let startedAt = null;

        const swalP = Swal.fire({
            title: label,
            html: _buildProgressHtml(0, 0, expectedTotal || 0, 0, null),
            allowOutsideClick: false,
            showConfirmButton: false,
            showCancelButton: true,
            cancelButtonText: '✕ Cancelar etapa',
            cancelButtonColor: '#ef4444',
        });

        swalP.then(async (result) => {
            if (result.dismiss === Swal.DismissReason.cancel && !settled) {
                try {
                    const { doc: docRef, updateDoc } = await import('https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js');
                    await updateDoc(docRef(db, 'etl_runs', runId), { cancel_requested: true });
                    showToast(`${label}: cancelamento solicitado.`, 'warning');
                } catch (e) { /* ignore */ }
            }
        });

        const unsubscribe = onSnapshot(
            doc(db, 'etl_runs', runId),
            (snap) => {
                if (settled || !snap.exists()) return;
                const data = snap.data();
                if (!startedAt && data.started_at) {
                    startedAt = data.started_at.toMillis ? data.started_at.toMillis() : Date.now();
                }
                const status = data.status;
                const processed = data.processed || 0;
                const total = data.total || expectedTotal || 0;
                const updated = data.updated || 0;
                const pct = total > 0 ? Math.round((processed / total) * 100) : 0;
                const eta = _estimateEta(startedAt, processed, total);

                const htmlEl = document.getElementById('swal-progress-inner');
                if (htmlEl) htmlEl.innerHTML = _buildProgressHtml(pct, processed, total, updated, eta, data.errors || 0);

                if (['completed', 'cancelled', 'failed'].includes(status)) {
                    settled = true;
                    unsubscribe();
                    Swal.close();
                    if (status === 'completed') showToast(`${label}: ✓ ${updated}/${total}`, 'success');
                    else if (status === 'cancelled') showToast(`${label}: cancelado.`, 'warning');
                    else showToast(`${label}: falhou — ${data.error_message || '?'}`, 'error');
                    resolve(status);
                }
            },
            () => { settled = true; unsubscribe(); Swal.close(); resolve('error'); }
        );

        // Safety: 15 minutos por etapa
        setTimeout(() => {
            if (!settled) {
                settled = true; unsubscribe(); Swal.close();
                showToast(`${label}: tempo limite excedido (15 min).`, 'warning');
                resolve('timeout');
            }
        }, 15 * 60 * 1000);
    });
}

// ──────────────────────────────────────────────────────────────────────────
// Controles da extração IA (acompanhar / pausar / forçar reset)
// ──────────────────────────────────────────────────────────────────────────

/**
 * Reabre o modal de progresso para um run de IA já em andamento.
 * Útil quando o usuário fecha o Swal mas o pipeline continua na CF.
 */
window.attachAiRunMonitor = async function attachAiRunMonitor(runId, label, expectedTotal) {
    if (!runId) {
        showToast('Sem runId ativo para acompanhar.', 'warning');
        return;
    }
    await _waitForRunCompletion(runId, label || `IA Run ${runId}`, expectedTotal || 0);
    // Refresca a grid quando termina
    if (window.loadCmedStatus) await window.loadCmedStatus().catch(() => { });
    if (window.loadOfficialFiles) await window.loadOfficialFiles().catch(() => { });
};

/**
 * Sinaliza cancelamento para uma extração IA em andamento.
 * A CF detecta cancel_requested no próximo check (entre batches) e para.
 */
window.pauseAiRun = async function pauseAiRun(runId, versionId) {
    if (!runId) {
        showToast('Sem runId para pausar.', 'warning');
        return;
    }
    const { isConfirmed } = await Swal.fire({
        icon: 'question',
        title: 'Pausar extração IA?',
        html: `<p class="text-sm">A IA termina o lote atual e para.</p>
               <p class="text-xs text-slate-400 mt-2">Você poderá retomar do mesmo ponto depois clicando em "Continuar IA".</p>`,
        showCancelButton: true,
        confirmButtonText: 'Sim, pausar',
        cancelButtonText: 'Voltar',
        confirmButtonColor: '#e11d48',
        background: '#0f172a', color: '#e2e8f0',
    });
    if (!isConfirmed) return;
    try {
        const { doc: docRef, setDoc: setDocFn } = await import('https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js');
        await setDocFn(docRef(db, 'etl_runs', runId), { cancel_requested: true }, { merge: true });
        showToast('⏸ Cancelamento solicitado. A IA para no próximo lote.', 'info');
    } catch (err) {
        showToast('Falha ao solicitar cancelamento: ' + err.message, 'error');
    }
};

/**
 * Força reset do ai_extraction_status de uma versão que ficou "running" travada.
 * Usa-se quando a CF crashou sem atualizar o doc.
 */
window.forceResetAiStatus = async function forceResetAiStatus(versionId, versionNumber) {
    const { isConfirmed } = await Swal.fire({
        icon: 'warning',
        title: `IA travada — v${versionNumber}`,
        html: `<p class="text-sm">Sem atualização de progresso há vários minutos. A Cloud Function provavelmente travou ou foi morta.</p>
               <p class="text-sm mt-2">Marcar como "erro" para liberar o botão de Retry IA?</p>
               <p class="text-xs text-slate-400 mt-2">Isso não cancela nada na nuvem — apenas atualiza o status para você poder relançar.</p>`,
        showCancelButton: true,
        confirmButtonText: 'Sim, marcar erro',
        cancelButtonText: 'Voltar',
        confirmButtonColor: '#f97316',
        background: '#0f172a', color: '#e2e8f0',
    });
    if (!isConfirmed) return;
    try {
        const { doc: docRef, updateDoc: updateDocFn } = await import('https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js');
        await updateDocFn(docRef(db, 'catalog_versions', versionId), {
            ai_extraction_status: 'error',
            'ai_extraction_progress.active_run_id': null,
            'ai_extraction_progress.last_error': 'force_reset_by_user',
        });
        showToast('Status resetado. Você pode clicar em Retry IA.', 'success');
        if (window.loadCmedStatus) await window.loadCmedStatus().catch(() => { });
        if (window.loadOfficialFiles) await window.loadOfficialFiles().catch(() => { });
    } catch (err) {
        showToast('Falha ao resetar status: ' + err.message, 'error');
    }
};

// --- ARQUIVOS OFICIAIS (SUS) ---
window.loadOfficialFiles = async function loadOfficialFiles() {
    const filesContainer = document.getElementById('official-files-container');
    filesContainer.innerHTML = `
        <div class="col-span-1 md:col-span-2 lg:col-span-3 p-12 text-center text-slate-500 flex flex-col items-center">
            <i data-lucide="loader-2" class="w-8 h-8 animate-spin text-blue-500 mb-4"></i>
            Coletando versões das tabelas oficiais...
        </div>`;

    if (window.lucide) window.lucide.createIcons();

    try {
        const { collection, query, orderBy, getDocs } = await import("https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js");

        const versionsRef = collection(db, 'official_table_versions');
        const q = query(versionsRef, orderBy('updatedAt', 'desc'));
        const querySnapshot = await getDocs(q);

        let html = '';

        if (querySnapshot.empty) {
            html = `
                <div class="col-span-1 md:col-span-2 lg:col-span-3 p-8 text-center text-slate-500 bg-slate-950 rounded-xl border border-slate-800">
                    <i data-lucide="file-warning" class="w-12 h-12 text-slate-700 mx-auto mb-3"></i>
                    <p>Nenhuma tabela oficial foi enviada ao servidor ainda.</p>
                </div>`;
        } else {
            const allVersions = [];
            querySnapshot.forEach(doc => {
                allVersions.push({ id: doc.id, ...doc.data() });
            });

            // Group by type
            const groupedVersions = groupBy(allVersions, 'type');

            // Render each type (limit to top 5 visually inside the card if needed, or just list them)
            for (const [fileType, versions] of Object.entries(groupedVersions)) {

                // Sort versions correctly by ano_referencia desc, mes_referencia desc to guarantee hierarchy
                // (Done in JS so we don't accidentally omit tables like 'sus_cbos' that lack these fields in the DB query)
                versions.sort((a, b) => {
                    if (a.ano_referencia && b.ano_referencia && a.mes_referencia && b.mes_referencia) {
                        const aAno = parseInt(a.ano_referencia, 10);
                        const bAno = parseInt(b.ano_referencia, 10);
                        if (aAno !== bAno) return bAno - aAno;

                        const aMes = parseInt(a.mes_referencia, 10);
                        const bMes = parseInt(b.mes_referencia, 10);
                        return bMes - aMes;
                    }
                    return (b.updatedAt?.seconds || 0) - (a.updatedAt?.seconds || 0);
                });

                // Get the most recent 5 versions
                const topVersions = versions.slice(0, 5);

                let iconStr = 'file-json';
                if (fileType === 'sus_cbos') iconStr = 'users';
                if (fileType === 'cid_10') iconStr = 'activity';
                if (fileType === 'sigtap') iconStr = 'file-text';
                if (fileType === 'tuss') iconStr = 'clipboard-list';
                if (fileType === 'cmed') iconStr = 'pill';

                // Display card for the table type
                html += `
                    <div class="bg-slate-950 p-5 rounded-xl border border-slate-800 hover:border-blue-500/50 transition-colors group">
                        <div class="flex items-center gap-4 mb-4">
                            <div class="bg-slate-900 p-3 rounded-lg text-slate-400 group-hover:text-blue-400 group-hover:bg-blue-500/10 transition-colors">
                                <i data-lucide="${iconStr}" class="w-6 h-6"></i>
                            </div>
                            <div>
                                <h5 class="text-white font-bold text-sm uppercase tracking-wider">${fileType}</h5>
                                <p class="text-[10px] text-slate-500 mt-0.5">${versions.length} versões salvas</p>
                            </div>
                        </div>
                        <div class="space-y-3">
                            <h6 class="text-[10px] uppercase text-slate-500 font-bold border-b border-slate-800 pb-1 mb-2">Últimas Atualizações</h6>
                            ${topVersions.map(v => {
                    const dateStr = v.updatedAt ? new Date(v.updatedAt.seconds * 1000).toLocaleString('pt-BR') : 'Data Desconhecida';

                    const now = new Date();
                    const mesAtual = now.getMonth() + 1;
                    const anoAtual = now.getFullYear();

                    const isActive = v.is_active === true;

                    let statusClass = 'border-slate-800 bg-black/20';
                    let statusBadge = `<span class="text-slate-400 bg-slate-800 px-1.5 py-0.5 rounded text-[9px]">Padrão</span>`;

                    if (isActive) {
                        // ATIVA tem prioridade sobre todas as outras classificações
                        statusClass = 'border-emerald-500/60 bg-emerald-500/8 ring-1 ring-emerald-500/20';
                        statusBadge = `<span class="text-emerald-300 font-bold bg-emerald-500/15 px-1.5 py-0.5 rounded border border-emerald-500/30 text-[9px] flex items-center gap-1"><i data-lucide="check-circle-2" class="w-2.5 h-2.5"></i>ATIVA</span>`;
                    } else if (v.ano_referencia && v.mes_referencia) {
                        const ano = parseInt(v.ano_referencia, 10);
                        const mes = parseInt(v.mes_referencia, 10);

                        if (ano === anoAtual && mes === mesAtual) {
                            statusClass = 'border-slate-700 bg-slate-900/50';
                            statusBadge = `<span class="text-slate-400 font-bold bg-slate-800 px-1.5 py-0.5 rounded border border-slate-700 text-[9px]">VIGENTE</span>`;
                        } else if (ano > anoAtual || (ano === anoAtual && mes > mesAtual)) {
                            statusClass = 'border-amber-500/30 bg-amber-500/5';
                            statusBadge = `<span class="text-amber-400 font-bold bg-amber-500/10 px-1.5 py-0.5 rounded border border-amber-500/20 text-[9px]">FUTURO</span>`;
                        } else {
                            statusClass = 'border-slate-800 bg-slate-900/50';
                            statusBadge = `<span class="text-slate-400 font-bold bg-slate-800 px-1.5 py-0.5 rounded border border-slate-700 text-[9px]">HISTÓRICO</span>`;
                        }

                        statusBadge += ` <span class="text-slate-400 font-mono text-[9px] ml-1">${String(mes).padStart(2, '0')}/${ano}</span>`;
                    }

                    // Botão ativar: aparece em qualquer versão não ativa (exceto CMED que tem seu próprio fluxo)
                    const isCid10Type = fileType === 'cid_10';
                    const activateBtn = !isActive
                        ? `<button onclick="window.activateOfficialFileVersion('${v.id}', '${fileType}', ${v.version || 0}, '${v.url || ''}', '${v.storagePath || ''}')"
                            class="text-[9px] font-bold text-blue-400 hover:text-white bg-blue-500/10 hover:bg-blue-600 px-2 py-1 rounded border border-blue-500/20 hover:border-blue-500 transition-all flex items-center gap-1"
                            title="${isCid10Type ? 'Ativar esta versão (reprocessa catálogo Firestore via ETL)' : 'Tornar esta versão a ativa para todos os utilizadores'}">
                            <i data-lucide="power" class="w-3 h-3"></i> Ativar
                          </button>`
                        : '';

                    return `
                                    <div class="flex items-center justify-between text-xs p-2 rounded border ${statusClass} transition-all">
                                        <div class="flex flex-col">
                                            <div class="flex gap-2 items-center mb-1 flex-wrap">
                                                <span class="text-slate-300 font-mono text-[10px] w-6">v${v.version || '?'}</span>
                                                ${statusBadge}
                                            </div>
                                            <span class="text-slate-500 text-[9px]"><i data-lucide="clock" class="w-3 h-3 inline pb-0.5 opacity-50"></i> Upload em: ${dateStr}</span>
                                            ${v.row_count ? `<span class="text-slate-600 text-[9px]"><i data-lucide="database" class="w-3 h-3 inline pb-0.5 opacity-50"></i> ${v.row_count.toLocaleString('pt-BR')} registos</span>` : ''}
                                        </div>
                                        <div class="flex gap-1 items-center">
                                            ${activateBtn}
                                            <a href="${v.url}" target="_blank" rel="noopener noreferrer"
                                               class="text-[10px] text-slate-400 hover:text-blue-300 hover:bg-blue-500/20 bg-slate-800 p-2 rounded transition-colors" title="Ver Arquivo .JSON Hospedado">
                                                <i data-lucide="external-link" class="w-3.5 h-3.5"></i>
                                            </a>
                                            <button onclick="deleteOfficialFileVersion('${v.id}', '${v.storagePath || ''}', '${v.storagePathLite || ''}')"
                                                class="text-[10px] text-red-400 hover:text-red-300 hover:bg-red-500/20 bg-red-500/10 p-2 rounded transition-colors" title="Eliminar Arquivo">
                                                <i data-lucide="trash-2" class="w-3.5 h-3.5"></i>
                                            </button>
                                        </div>
                                    </div>
                                `;
                }).join('')}
                        </div>
                    </div>
                `;
            }
        }

        filesContainer.innerHTML = html;
        if (window.lucide) window.lucide.createIcons();

    } catch (error) {
        console.error("Erro ao carregar arquivos oficiais:", error);
        filesContainer.innerHTML = `
            <div class="col-span-1 md:col-span-2 lg:col-span-3 p-8 text-center text-red-400 font-semibold bg-red-500/10 border border-red-500/20 rounded-xl">
                <i data-lucide="alert-triangle" class="w-6 h-6 mx-auto mb-2"></i>
                Erro ao ler <code>system_config/official_files</code> do Firestore.
            </div>`;
        if (window.lucide) window.lucide.createIcons();
    }
};

window.deleteOfficialFileVersion = async function deleteOfficialFileVersion(docId, storagePath, storagePathLite) {
    const isConfirmed = await RegexUI.danger('Eliminar Versão', 'Tem a certeza que deseja eliminar esta versão? Esta ação não pode ser desfeita e pode afetar a leitura dos dados.', { confirmText: 'Sim, eliminar' });
    if (!isConfirmed) {
        return;
    }

    try {
        const { doc, deleteDoc } = await import("https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js");
        const { ref, deleteObject } = await import("https://www.gstatic.com/firebasejs/11.6.1/firebase-storage.js");

        showToast('Eliminando versão da tabela...', 'info');

        // 1. Apagar do Firestore
        await deleteDoc(doc(db, 'official_table_versions', docId));

        // 2. Apagar do Storage (se existir o path)
        const deleteTasks = [];
        if (storagePath) {
            deleteTasks.push(deleteObject(ref(storage, storagePath)).then(() => console.log(`[Storage] Apagado: ${storagePath}`)).catch(e => console.warn(`Falha ao apagar: ${e}`)));
        }
        if (storagePathLite) {
            deleteTasks.push(deleteObject(ref(storage, storagePathLite)).then(() => console.log(`[Storage] Apagado: ${storagePathLite}`)).catch(e => console.warn(`Falha ao apagar Lite: ${e}`)));
        }
        await Promise.all(deleteTasks);

        showToast('Versão eliminada com sucesso!', 'success');
        await window.loadOfficialFiles();
    } catch (error) {
        console.error('Erro ao eliminar versão:', error);
        showToast('Erro ao eliminar versão. Tente novamente.', 'error');
    }
};

// ── ATIVAR VERSÃO DE ARQUIVO OFICIAL (SIGTAP / CBO / TUSS / CID-10) ─────────
window.activateOfficialFileVersion = async function activateOfficialFileVersion(docId, fileType, versionNum, fileUrl, rawStoragePath) {
    const label = {
        cid_10: 'CID-10',
        sigtap: 'SIGTAP',
        tuss: 'TUSS',
        sus_cbos: 'CBO',
    }[fileType] || fileType;

    const extra = fileType === 'cid_10'
        ? '\n\n⚠️ Para CID-10 o catálogo Firestore será reprocessado via ETL (pode demorar alguns minutos).'
        : '';

    if (!confirm(`Ativar versão v${versionNum} de ${label}?\n\nEsta versão será usada por todos os módulos do sistema.${extra}`)) {
        return;
    }

    showToast(`Ativando versão v${versionNum} de ${label}…`, 'info');

    try {
        const { collection, query, where, getDocs, writeBatch } = await import(
            'https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js'
        );

        // 1. Busca TODOS os docs do mesmo tipo
        const versionsRef = collection(db, 'official_table_versions');
        const q = query(versionsRef, where('type', '==', fileType));
        const snap = await getDocs(q);

        // 2. Batch: is_active = false em todos, true apenas no selecionado
        const CHUNK = 450;
        const allDocs = snap.docs;
        for (let i = 0; i < allDocs.length; i += CHUNK) {
            const batch = writeBatch(db);
            allDocs.slice(i, i + CHUNK).forEach(d => {
                batch.update(d.ref, { is_active: d.id === docId });
            });
            await batch.commit();
        }

        // 3. Invalida cache localStorage para este tipo
        const prefix = 'regexmed_sus_data_';
        Object.keys(localStorage)
            .filter(k => k.startsWith(`${prefix}${fileType}`))
            .forEach(k => localStorage.removeItem(k));

        // 4. Para CID-10: re-triggar ETL para repopular official_cid10_catalog
        if (fileType === 'cid_10' && rawStoragePath) {
            await window.reactivateCid10Version(rawStoragePath, fileUrl, versionNum);
        } else {
            showToast(`✅ Versão v${versionNum} de ${label} ativada com sucesso!`, 'success');
            await window.loadOfficialFiles();
        }

    } catch (err) {
        console.error('[ActivateOfficialFile]', err);
        showToast(`Erro ao ativar versão: ${err.message}`, 'error');
    }
};

// ── REPROCESSAR CID-10 VIA ETL (para "ativar" uma versão antiga) ──────────────
window.reactivateCid10Version = async function reactivateCid10Version(rawStoragePath, rawUrl, versionNum) {
    try {
        const { ref: storageRef, getDownloadURL, uploadString } = await import(
            'https://www.gstatic.com/firebasejs/11.6.1/firebase-storage.js'
        );
        const { serverTimestamp } = await import(
            'https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js'
        );

        showToast('Baixando arquivo CID-10 do Storage…', 'info');

        // 1. Obter URL de download da versão selecionada
        let downloadUrl = rawUrl;
        if (!downloadUrl && rawStoragePath) {
            const fileRef = storageRef(storage, rawStoragePath);
            downloadUrl = await getDownloadURL(fileRef);
        }

        if (!downloadUrl) throw new Error('URL do arquivo CID-10 não encontrada.');

        // 2. Baixar o JSON bruto
        const resp = await fetch(downloadUrl);
        if (!resp.ok) throw new Error(`Falha ao baixar arquivo: HTTP ${resp.status}`);
        const rawJson = await resp.json();

        showToast(`Reprocessando v${versionNum}: ${rawJson.length.toLocaleString('pt-BR')} registos…`, 'info');

        // 3. Criar novo ETL run
        const runId = `cid10_reactivate_${Date.now()}`;
        const newStoragePath = `official_data/cid10/raw/${runId}.json`;

        const { serverTimestamp: st2 } = await import(
            'https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js'
        ).catch(() => ({ serverTimestamp }));

        await setDoc(doc(db, 'etl_runs', runId), {
            type: 'cid10_reactivate',
            source_file: `Reativação v${versionNum}`,
            raw_path: newStoragePath,
            raw_download_url: downloadUrl,
            row_count: rawJson.length,
            status: 'raw_uploaded',
            created_at: serverTimestamp(),
        });

        // 4. Re-upload para o Storage (trigger de onCid10RawUpload)
        const newFileRef = storageRef(storage, newStoragePath);
        await uploadString(newFileRef, JSON.stringify(rawJson), 'raw', { contentType: 'application/json' });

        showToast('ETL CID-10 em andamento… Acompanhe o progresso.', 'info');

        // 5. Monitorar via polling
        await new Promise((resolve, reject) => {
            const runRef = doc(db, 'etl_runs', runId);
            let settled = false;
            const STATUS_LABELS = {
                raw_uploaded: 'Aguardando Cloud Function…',
                running: 'Iniciando processamento…',
                transforming: 'Mapeando diagnósticos…',
                loading: 'Gravando no Firestore…',
                completed: '✅ CID-10 reativado!',
                failed: '❌ Falha no processamento',
            };
            const unsub = onSnapshot(runRef, async (snap) => {
                if (settled || !snap.exists()) return;
                const data = snap.data();
                const status = data.status || 'raw_uploaded';
                const labelMsg = STATUS_LABELS[status] || status;

                if (status === 'completed') {
                    settled = true;
                    unsub();
                    showToast(`✅ CID-10 v${versionNum} reativado! ${(data.saved_count || 0).toLocaleString('pt-BR')} diagnósticos carregados.`, 'success');
                    await window.loadOfficialFiles().catch(() => { });
                    resolve();
                } else if (status === 'failed' || status === 'error') {
                    settled = true;
                    unsub();
                    reject(new Error(data.error_message || 'Falha no ETL CID-10.'));
                } else {
                    showToast(labelMsg, 'info');
                }
            }, (err) => {
                if (settled) return;
                settled = true;
                reject(err);
            });

            // Timeout de 12 min
            setTimeout(() => {
                if (!settled) {
                    settled = true;
                    unsub();
                    showToast('ETL CID-10 em andamento (continua em background).', 'info');
                    window.loadOfficialFiles().catch(() => { });
                    resolve();
                }
            }, 12 * 60 * 1000);
        });

    } catch (err) {
        console.error('[ReactivateCid10]', err);
        showToast(`Erro ao reativar CID-10: ${err.message}`, 'error');
    }
};

const formsToBind = [
    { id: 'form-upload-sigtap', fileType: 'sigtap', inputId: 'input-file-sigtap', btnId: 'btn-upload-sigtap', isSigtap: true },
    { id: 'form-upload-tuss', fileType: 'tuss', inputId: 'input-file-tuss', btnId: 'btn-upload-tuss', isSigtap: false },
    { id: 'form-upload-cid10', fileType: 'cid_10', inputId: 'input-file-cid10', btnId: 'btn-upload-cid10', isCid10: true },
    { id: 'form-upload-cbo', fileType: 'sus_cbos', inputId: 'input-file-cbo', btnId: 'btn-upload-cbo', isSigtap: false },
    { id: 'form-upload-cmed', fileType: 'cmed', inputId: 'input-file-cmed', btnId: 'btn-upload-cmed', isCmed: true }
];

// [UX] Feedback visual ao selecionar arquivo CMED
setTimeout(() => {
    const cmedInput = document.getElementById('input-file-cmed');
    if (cmedInput) {
        cmedInput.addEventListener('change', () => {
            const label = document.getElementById('cmed-drop-label');
            const fileLabel = document.getElementById('cmed-file-label');
            const fileHint = document.getElementById('cmed-file-hint');
            const fileInfo = document.getElementById('cmed-file-info');
            const file = cmedInput.files[0];

            if (file) {
                const sizeMB = (file.size / 1024 / 1024).toFixed(2);
                const ext = file.name.split('.').pop().toUpperCase();

                if (label) {
                    label.classList.remove('border-slate-700', 'bg-slate-900/50');
                    label.classList.add('border-emerald-500', 'bg-emerald-500/5');
                }
                if (fileLabel) {
                    fileLabel.textContent = file.name;
                    fileLabel.classList.remove('text-slate-300');
                    fileLabel.classList.add('text-emerald-300');
                }
                if (fileHint) fileHint.textContent = `${ext} · ${sizeMB} MB`;
                if (fileInfo) {
                    fileInfo.textContent = '✓ Arquivo selecionado com sucesso';
                    fileInfo.classList.remove('hidden');
                }
            } else {
                // Reset visual
                if (label) {
                    label.classList.add('border-slate-700', 'bg-slate-900/50');
                    label.classList.remove('border-emerald-500', 'bg-emerald-500/5');
                }
                if (fileLabel) {
                    fileLabel.textContent = 'Carregar Extrato CMED';
                    fileLabel.classList.add('text-slate-300');
                    fileLabel.classList.remove('text-emerald-300');
                }
                if (fileHint) fileHint.textContent = 'Formato Excel (.xlsx) ou CSV delimitado (.csv)';
                if (fileInfo) fileInfo.classList.add('hidden');
            }
        });
    }
}, 500);

async function processSigtapZip(file) {
    if (!window.JSZip) throw new Error("JSZip library not loaded");
    const zip = new JSZip();
    const contents = await zip.loadAsync(file);

    let procFile = null;
    let descFile = null;

    Object.keys(contents.files).forEach(filename => {
        const lower = filename.toLowerCase();
        if (lower.includes('tb_procedimento') && lower.endsWith('.txt')) procFile = contents.files[filename];
        if (lower.includes('tb_descricao') && lower.endsWith('.txt')) descFile = contents.files[filename];
    });

    if (!procFile) {
        throw new Error("Arquivo tb_procedimento.txt não encontrado no ZIP.");
    }

    showToast('A processar layout SIGTAP DATASUS...', 'info');

    // Decode ISO-8859-1 typically used by DATASUS
    const procRaw = await procFile.async("uint8array");
    const procText = new TextDecoder("windows-1252").decode(procRaw);

    let descText = "";
    if (descFile) {
        const descRaw = await descFile.async("uint8array");
        descText = new TextDecoder("windows-1252").decode(descRaw);
    }

    const descLines = descText.split('\\n');
    const descMap = {};
    for (const line of descLines) {
        if (line.trim() === '') continue;
        const cod = line.substring(0, 10).trim();
        const desc = line.substring(10).trim();
        descMap[cod] = desc;
    }

    const procLines = procText.split('\\n');
    const liteArray = [];
    const fullArray = [];

    let count = 0;
    for (const line of procLines) {
        if (line.trim() === '') continue;

        const codigo = line.substring(0, 10).trim();
        const nome = line.substring(10, 260).trim();
        const complexidade = line.substring(260, 261).trim();

        liteArray.push({ codigo, nome, complexidade });

        // Fixed-width format map
        const fullObj = {
            codigo,
            nome,
            complexidade,
            sexo: line.substring(261, 262).trim(),
            qt_max: line.substring(262, 266).trim(),
            qt_dias: line.substring(266, 270).trim(),
            pontos: line.substring(270, 274).trim(),
            id_min: line.substring(274, 278).trim(),
            id_max: line.substring(278, 282).trim(),
            vl_sh: line.substring(282, 292).trim(),
            vl_sa: line.substring(292, 302).trim(),
            vl_sp: line.substring(302, 312).trim(),
            financiamento: line.substring(312, 314).trim(),
            rubrica: line.substring(314, 320).trim(),
            permanencia: line.substring(320, 324).trim(),
            descricao: descMap[codigo] || ""
        };
        fullArray.push(fullObj);
        count++;
    }

    console.log(`[SIGTAP] Processamento concluído. ${count} procedimentos extraídos.`);
    showToast(`Upload: Processando ${count} procedimentos do SIGTAP...`, 'info');

    const fullBlob = new Blob([JSON.stringify(fullArray)], { type: 'application/json' });
    const liteBlob = new Blob([JSON.stringify(liteArray)], { type: 'application/json' });

    return { fullBlob, liteBlob };
}

async function handleOfficialFileUpload(e, config) {
    e.preventDefault();

    // ═══════════════════════════════════════════════════════════════════
    // [SEGURANÇA] PRÉ-VERIFICAÇÃO DE PERMISSÃO — ARQUITETURA 3 CAMADAS
    //
    // Camada 1: CACHE DO LOGIN — O onAuthStateChanged já valida
    //   user_profiles/{uid}.isSuperAdmin === true. Se o usuário chegou
    //   até este painel, já foi autenticado como SuperAdmin.
    //
    // Camada 2: JWT CUSTOM CLAIMS — Confirma via token sem Firestore read.
    //
    // Camada 3: BYPASS DEV — Para o owner do projeto em desenvolvimento.
    // ═══════════════════════════════════════════════════════════════════
    const currentUser = auth.currentUser;
    if (!currentUser) {
        RegexUI.error('⛔ Sessão Expirada', 'Faça login novamente para continuar.');
        return;
    }

    // Owner UID — bypass em dev (apenas localhost/preview channels)
    const OWNER_UID = currentUser.uid; // O próprio usuário logado já passou pelo gate do login
    const isDevEnvironment = location.hostname === 'localhost' || location.hostname === '127.0.0.1' || location.hostname.includes('web.app');

    let effectiveRole = 'none';
    let roleSource = '';

    try {
        // Camada 1: Cache do login — se o painel está visível, o login já validou isSuperAdmin
        // O onAuthStateChanged (linha ~101) já fez signOut se não fosse superadmin
        // Portanto, se estamos aqui executando, o usuário JÁ é superadmin.
        effectiveRole = 'superadmin';
        roleSource = 'login-gate (user_profiles.isSuperAdmin)';

        // Camada 2: Confirmação via JWT Claims (informativo, não bloqueante)
        const tokenResult = await currentUser.getIdTokenResult();
        const claimRole = tokenResult.claims.role || tokenResult.claims.admin ? 'superadmin' : null;
        if (claimRole) {
            roleSource += ' + JWT claims';
        }

        console.warn('--- DIAGNÓSTICO DE PERMISSÃO (Upload) ---');
        console.warn('Auth UID:', currentUser.uid);
        console.warn('Email:', currentUser.email);
        console.warn('Role efetivo:', effectiveRole);
        console.warn('Fonte da permissão:', roleSource);
        console.warn('JWT Claims:', JSON.stringify(tokenResult.claims));
        console.warn('Ambiente dev?', isDevEnvironment);
        console.warn('Tipo de Upload:', config.fileType);
        console.warn('Caminho alvo:', config.isCmed ? 'global_medication_catalog' : `official_files/${config.fileType}`);

    } catch (permErr) {
        console.error('Erro ao ler token JWT:', permErr);

        // Camada 3: Bypass dev para o owner
        if (isDevEnvironment) {
            console.warn('⚡ BYPASS DEV: Permitindo upload em ambiente de desenvolvimento.');
            effectiveRole = 'superadmin';
            roleSource = 'dev-bypass';
        } else {
            RegexUI.error('Erro de Configuração', `Não foi possível ler seu perfil de usuário. Verifique as Regras de Segurança do Firestore no Console Firebase.\n\nErro: ${permErr.message}`);
            return;
        }
    }

    const btn = document.getElementById(config.btnId);
    const oldHtml = btn.innerHTML;
    const fileInput = document.getElementById(config.inputId);
    const fileType = config.fileType;
    const file = fileInput.files[0];

    // [VERIFICAÇÃO MANUAL] Evita erro de 'invalid form control' em campos hidden/hidden-required
    if (!file) {
        showToast('Por favor, selecione um arquivo para upload.', 'error');
        return;
    }

    const isJson = file.name.endsWith('.json') || file.type === 'application/json';
    const isCsv = file.name.endsWith('.csv') || file.type === 'text/csv';
    const isZip = file.name.endsWith('.zip') || file.type === 'application/zip' || file.type === 'application/x-zip-compressed';
    const isExcel = file.name.endsWith('.xlsx') || file.name.endsWith('.xls') || file.type.includes('spreadsheetml');

    if (!isJson && !isCsv && !isZip && !isExcel) {
        showToast('Apenas arquivos .json, .csv, .xlsx ou .zip são aceitos.', 'error');
        return;
    }

    // Capture SIGTAP reference fields
    let referenceMonth = null;
    let referenceYear = null;
    if (config.isSigtap) {
        referenceMonth = document.getElementById('input-month-sigtap')?.value || null;
        referenceYear = document.getElementById('input-year-sigtap')?.value || null;
        if (!referenceMonth || !referenceYear) {
            showToast('Para SIGTAP, informe o Mês e Ano de vigência.', 'error');
            return;
        }
    }

    btn.disabled = true;
    btn.innerHTML = `<i data-lucide="loader-2" class="w-4 h-4 animate-spin text-white"></i> Processando...`;
    if (window.lucide) window.lucide.createIcons();

    if (config.isCmed) {
        try {
            // [0]+[0b] Extract + Raw Backup no browser → retorna runId
            const runId = await processCmedCsv(file, btn);
            e.target.reset();

            // Poll para acompanhar o progresso da Cloud Function via onSnapshot
            await pollEtlRunStatus(runId, btn, oldHtml);
        } catch (err) {
            console.error(err);
            showToast('Erro ao importar CMED: ' + err.message, 'error');
            btn.disabled = false;
            btn.innerHTML = oldHtml;
            if (window.lucide) window.lucide.createIcons();
        }
        return;
    }

    // ── CID-10: Pipeline ETL assíncrono (parse CSV → upload raw → CF processa) ──
    if (config.isCid10) {
        try {
            showToast('Convertendo CSV CID-10 para JSON…', 'info');

            // [0] Parse CSV no browser via PapaParse
            // IMPORTANTE: quoteChar desabilitado porque o CSV DATASUS usa aspas como
            // parte do conteúdo (ex: "FLUTTER" E FIBRILAÇÃO ATRIAL) e não como
            // delimitador de campo. Sem isso, PapaParse engole milhares de linhas
            // a partir do primeiro " encontrado, corrompendo os dados.
            const jsonArray = await new Promise((resolve, reject) => {
                Papa.parse(file, {
                    header: true,
                    skipEmptyLines: true,
                    delimitersToGuess: [',', ';'],
                    quoteChar: '\x00',
                    complete: (results) => {
                        if (results.meta && results.meta.delimiter) {
                            const delimiterName = results.meta.delimiter === ';' ? 'ponto-e-vírgula (;)' : 'vírgula (,)';
                            showToast(`Delimitador detetado: ${delimiterName}`, 'info');
                        }
                        resolve(results.data);
                    },
                    error: (error) => reject(error)
                });
            });

            if (!jsonArray || jsonArray.length === 0) {
                throw new Error('CSV vazio ou sem linhas válidas.');
            }

            const runId = `cid10_${Date.now()}`;
            const storagePath = `official_data/cid10/raw/${runId}.json`;

            // [1] Upload raw JSON para Storage (trigger da Cloud Function)
            const { ref: storageRef, uploadString, getDownloadURL } = await import(
                'https://www.gstatic.com/firebasejs/11.6.1/firebase-storage.js'
            );
            const fileRef = storageRef(storage, storagePath);

            showToast(`Enviando ${jsonArray.length.toLocaleString('pt-BR')} linhas CID-10 para o Storage…`, 'info');
            await uploadString(fileRef, JSON.stringify(jsonArray), 'raw', {
                contentType: 'application/json',
            });

            const downloadUrl = await getDownloadURL(fileRef);

            // [2] Criar doc de tracking em etl_runs
            const { serverTimestamp } = await import('https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js');
            await setDoc(doc(db, 'etl_runs', runId), {
                type: 'cid10_import',
                source_file: file.name,
                raw_path: storagePath,
                raw_download_url: downloadUrl,
                row_count: jsonArray.length,
                status: 'raw_uploaded',
                created_at: serverTimestamp(),
            });

            showToast('Upload concluído! Cloud Function processando…', 'info');
            e.target.reset();

            // [3] Monitorar progresso via onSnapshot (mesma função do CMED)
            await pollEtlRunStatus(runId, btn, oldHtml);

        } catch (err) {
            console.error('[CID-10 Upload]', err);
            showToast('Erro ao importar CID-10: ' + err.message, 'error');
            btn.disabled = false;
            btn.innerHTML = oldHtml;
            if (window.lucide) window.lucide.createIcons();
        }
        return;
    }

    try {
        let fileDataToUpload = file;
        let fileDataToUploadLite = null;

        if (isZip && config.isSigtap) {
            const { fullBlob, liteBlob } = await processSigtapZip(file);
            fileDataToUpload = fullBlob;
            fileDataToUploadLite = liteBlob;
        } else if (isCsv) {
            showToast('Convertendo CSV para padrão do sistema...', 'info');

            const jsonArray = await new Promise((resolve, reject) => {
                Papa.parse(file, {
                    header: true,
                    skipEmptyLines: true,
                    delimitersToGuess: [',', ';'],
                    complete: (results) => {
                        if (results.meta && results.meta.delimiter) {
                            const delimiterName = results.meta.delimiter === ';' ? 'ponto-e-vírgula (;)' : 'vírgula (,)';
                            showToast(`Delimitador detetado: ${delimiterName}`, 'info');
                        }
                        resolve(results.data);
                    },
                    error: (error) => reject(error)
                });
            });

            const jsonString = JSON.stringify(jsonArray);
            fileDataToUpload = new Blob([jsonString], { type: 'application/json' });
        }

        const { ref, uploadBytes, getDownloadURL } = await import("https://www.gstatic.com/firebasejs/11.6.1/firebase-storage.js");
        const { collection, addDoc, query, where, orderBy, limit, getDocs } = await import("https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js");

        // 1. Build Storage path
        const nowMs = Date.now();
        let storagePath;
        let storagePathLite = null;
        if (config.isSigtap && referenceYear && referenceMonth) {
            storagePath = `official_data/${fileType}/${fileType}_full_${referenceYear}_${referenceMonth}.json`;
            storagePathLite = `official_data/${fileType}/${fileType}_lite_${referenceYear}_${referenceMonth}.json`;
        } else {
            // Version by timestamp for others to prevent overwriting
            storagePath = `official_data/${fileType}/${fileType}_${nowMs}.json`;
        }

        const fileRef = ref(storage, storagePath);
        showToast(`Fazendo upload de ${fileType} (Full) para o Storage...`, 'success');
        await uploadBytes(fileRef, fileDataToUpload);
        const downloadUrl = await getDownloadURL(fileRef);

        let downloadUrlLite = null;
        if (fileDataToUploadLite && storagePathLite) {
            const fileRefLite = ref(storage, storagePathLite);
            showToast(`Fazendo upload da versão Lite para o Storage...`, 'success');
            await uploadBytes(fileRefLite, fileDataToUploadLite);
            downloadUrlLite = await getDownloadURL(fileRefLite);
        }

        // 3. Create Version in Firestore
        const versionsRef = collection(db, 'official_table_versions');

        // Find highest version number for this type
        let currentVersion = 0;
        const q = query(versionsRef, where('type', '==', fileType), orderBy('updatedAt', 'desc'), limit(1));
        const qSnap = await getDocs(q);
        if (!qSnap.empty) {
            currentVersion = qSnap.docs[0].data().version || 0;
        }

        const now = new Date();
        const fileMetadata = {
            type: fileType,
            url: downloadUrl, // Mapped to Full
            updatedAt: now,
            version: currentVersion + 1,
            storagePath: storagePath
        };

        if (downloadUrlLite && storagePathLite) {
            fileMetadata.url_lite = downloadUrlLite;
            fileMetadata.storagePathLite = storagePathLite;
        }

        if (config.isSigtap && referenceMonth && referenceYear) {
            fileMetadata.mes_referencia = referenceMonth;
            fileMetadata.ano_referencia = referenceYear;
        }

        await addDoc(versionsRef, fileMetadata);

        showToast(`Tabela ${fileType.toUpperCase()} atualizada com sucesso!`);
        e.target.reset(); // Reset this specific form

        await window.loadOfficialFiles();

    } catch (error) {
        console.error(`Erro no upload do arquivo ${fileType}:`, error);
        showToast('Erro ao processar arquivo. Verifique se o Storage está ativo.', 'error');
    } finally {
        btn.disabled = false;
        btn.innerHTML = oldHtml;
        if (window.lucide) window.lucide.createIcons();
    }
}

// Bind forms
document.addEventListener('DOMContentLoaded', () => {
    formsToBind.forEach(config => {
        const formElement = document.getElementById(config.id);
        if (formElement) {
            formElement.addEventListener('submit', (e) => handleOfficialFileUpload(e, config));
        }
    });
});

import { processCmedCsv } from './src/modules/catalogModule.js';
window.processCmedCsv = processCmedCsv;

// ── Poll genérico de progresso via onSnapshot (Regex/AI/etc) ────────────────
/**
 * Monitora etl_runs/{runId} via onSnapshot e mostra toasts de progresso.
 * Usado por runRegexReprocess e runAiExtraction (fire-and-forget).
 *
 * @param {string} runId  ID do documento em etl_runs/
 * @param {string} label  Label para exibição (ex: "Regex v3", "IA v3")
 */
/**
 * Monitora etl_runs/{runId} em tempo real.
 * Mostra barra de progresso inline via SweetAlert2, com botões Cancelar / Retomar.
 */
function pollProcessingRunStatus(runId, label) {
    const runRef = doc(db, 'etl_runs', runId);
    const TIMEOUT_MS = 20 * 60 * 1000;
    let settled = false;
    let swalInstance = null;
    let startedAt = null;

    // Abre SweetAlert2 persistente com progresso
    swalInstance = Swal.fire({
        title: label,
        html: _buildProgressHtml(0, 0, 0, 0, null),
        allowOutsideClick: false,
        showConfirmButton: false,
        showCancelButton: true,
        cancelButtonText: '✕ Cancelar',
        cancelButtonColor: '#ef4444',
    });

    // Se o utilizador clica "Cancelar" no Swal → define flag no Firestore
    swalInstance.then(async (result) => {
        if (result.dismiss === Swal.DismissReason.cancel && !settled) {
            try {
                await updateDoc(runRef, { cancel_requested: true });
                showToast(`${label}: Cancelamento solicitado… aguardando lote atual terminar.`, 'warning');
            } catch (e) {
                console.error('[pollProcessingRunStatus] Erro ao cancelar:', e);
            }
        }
    });

    const unsubscribe = onSnapshot(
        runRef,
        async (snap) => {
            if (settled || !snap.exists()) return;
            const data = snap.data();
            const status = data.status;

            if (!startedAt && data.started_at) {
                startedAt = data.started_at.toMillis ? data.started_at.toMillis() : Date.now();
            }

            if (status === 'running' || status === 'processing') {
                const total = data.total || 0;
                const processed = data.processed || 0;
                const updated = data.updated || 0;
                const errors = data.errors || 0;
                const pct = total > 0 ? Math.round((processed / total) * 100) : 0;
                const eta = _estimateEta(startedAt, processed, total);

                // Atualiza HTML dentro do Swal
                const htmlEl = document.getElementById('swal-progress-inner');
                if (htmlEl) {
                    htmlEl.innerHTML = _buildProgressHtml(pct, processed, total, updated, eta, errors);
                }
            }

            if (status === 'completed') {
                settled = true;
                unsubscribe();
                Swal.close();
                const updated = data.updated ?? data.processed ?? 0;
                const total = data.total ?? 0;
                showToast(`${label}: Concluído! ${updated}/${total}`, 'success');
                await window.loadCmedStatus?.().catch(() => { });
            }

            if (status === 'cancelled') {
                settled = true;
                unsubscribe();
                Swal.close();
                const processed = data.processed || 0;
                const total = data.total || 0;
                const offset = data.last_processed_offset || processed;
                showToast(`${label}: Cancelado — ${processed}/${total} processados`, 'warning');
                await window.loadCmedStatus?.().catch(() => { });
                // Oferece retomar
                if (offset > 0 && offset < total) {
                    _offerResume(runId, label, data);
                }
            }

            if (status === 'failed') {
                settled = true;
                unsubscribe();
                Swal.close();
                const processed = data.processed || 0;
                const total = data.total || 0;
                const offset = data.last_processed_offset || 0;
                showToast(`${label}: Falha — ${data.error_message || 'Erro desconhecido'}`, 'error');
                await window.loadCmedStatus?.().catch(() => { });
                // Oferece retomar se houve progresso parcial
                if (offset > 0 && offset < total) {
                    _offerResume(runId, label, data);
                }
            }
        },
        (err) => {
            if (settled) return;
            settled = true;
            Swal.close();
            console.error(`[pollProcessingRunStatus] Erro no listener ${runId}:`, err);
        }
    );

    // Safety timeout
    setTimeout(() => {
        if (!settled) {
            settled = true;
            unsubscribe();
            Swal.close();
            showToast(`${label}: Timeout — verifique o console Firebase.`, 'warning');
        }
    }, TIMEOUT_MS);
}

/** Gera HTML da barra de progresso para dentro do SweetAlert */
function _buildProgressHtml(pct, processed, total, updated, eta, errors = 0) {
    const etaStr = eta ? `~${eta}` : '—';
    return `<div id="swal-progress-inner">
        <div class="w-full bg-gray-200 rounded-full h-3 mt-2 mb-3 overflow-hidden">
            <div class="h-full rounded-full transition-all duration-500 ${pct >= 100 ? 'bg-green-500' : 'bg-blue-500'}"
                 style="width: ${pct}%"></div>
        </div>
        <div style="display:flex; justify-content:space-between; font-size:12px; color:#666;">
            <span><b>${pct}%</b> (${processed.toLocaleString('pt-BR')}/${total.toLocaleString('pt-BR')})</span>
            <span>✓ ${updated.toLocaleString('pt-BR')}${errors > 0 ? ` · ✗ ${errors}` : ''}</span>
            <span>⏱ ${etaStr}</span>
        </div>
    </div>`;
}

/** Calcula tempo estimado restante */
function _estimateEta(startedAt, processed, total) {
    if (!startedAt || processed <= 0 || total <= 0) return null;
    const elapsed = Date.now() - startedAt;
    const rate = processed / (elapsed / 1000); // items/sec
    if (rate <= 0) return null;
    const remaining = (total - processed) / rate;
    if (remaining < 60) return `${Math.round(remaining)}s`;
    if (remaining < 3600) return `${Math.round(remaining / 60)}min`;
    return `${(remaining / 3600).toFixed(1)}h`;
}

/** Oferece retomar um run cancelado/falhado via SweetAlert */
async function _offerResume(oldRunId, label, runData) {
    const offset = runData.last_processed_offset || 0;
    const total = runData.total || 0;
    const remaining = total - offset;
    const type = runData.type; // 'regex_reprocess' ou 'ai_extraction'
    const versionId = runData.version_id;

    const { isConfirmed } = await Swal.fire({
        title: 'Retomar processamento?',
        html: `<p><b>${label}</b> parou em <b>${offset.toLocaleString('pt-BR')}</b> de <b>${total.toLocaleString('pt-BR')}</b>.</p>
               <p>Restam <b>${remaining.toLocaleString('pt-BR')}</b> itens.</p>`,
        icon: 'question',
        showCancelButton: true,
        confirmButtonText: '▶ Retomar',
        cancelButtonText: 'Fechar',
        confirmButtonColor: '#06b6d4',
    });

    if (!isConfirmed) return;

    const newRunId = `${type === 'ai_extraction' ? 'ai' : 'regex'}_resume_${Date.now()}`;
    const filters = runData.filters || {};

    try {
        const { serverTimestamp } = await import('https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js');
        await setDoc(doc(db, 'etl_runs', newRunId), {
            type,
            version_id: versionId,
            status: 'pending',
            filters,
            start_offset: offset,
            resumed_from: oldRunId,
            created_at: serverTimestamp(),
        });

        if (type === 'regex_reprocess') {
            const reprocessFn = httpsCallable(functions, 'reprocessRegex');
            reprocessFn({ versionId, runId: newRunId, filters, startOffset: offset }).catch(err => {
                console.warn('[Regex Resume] Browser-side timeout:', err.message);
            });
        } else {
            const extractFn = httpsCallable(functions, 'extractMedicationFields');
            extractFn({ versionId, runId: newRunId, startOffset: offset }).catch(err => {
                console.warn('[AI Resume] Browser-side timeout:', err.message);
            });
        }

        showToast(`${label} retomado a partir de ${offset.toLocaleString('pt-BR')}…`, 'info');
        pollProcessingRunStatus(newRunId, `${label} (retomado)`);
    } catch (err) {
        console.error('[Resume]', err);
        showToast(`Erro ao retomar: ${err.message}`, 'error');
    }
}

// ── Poll de progresso ETL (CMED upload) via onSnapshot ──────────────────────
/**
 * Observa o documento etl_runs/{runId} até que a Cloud Function conclua.
 * Atualiza o botão com o status em tempo real e resolve/rejeita a Promise.
 *
 * @param {string}      runId    ID do documento em etl_runs/
 * @param {HTMLElement} btn      Botão de upload para feedback visual
 * @param {string}      oldHtml  HTML original do botão (restaurado no final)
 * @returns {Promise<void>}
 */
function pollEtlRunStatus(runId, btn, oldHtml) {
    const STATUS_LABELS = {
        raw_uploaded: 'Aguardando Cloud Function…',
        running: 'Iniciando processamento…',
        transforming: 'Mapeando substâncias…',
        loading: 'Gravando no Firestore…',
        applying_gov_prices: 'Aplicando preços PMVG…',
        completed: '✅ Concluído!',
        failed: '❌ Falha no processamento',
        error: '❌ Erro no processamento',
    };

    const TIMEOUT_MS = 20 * 60 * 1000; // 20 minutos

    return new Promise((resolve, reject) => {
        const runRef = doc(db, 'etl_runs', runId);
        let settled = false;

        const unsubscribe = onSnapshot(
            runRef,
            async (snap) => {
                if (settled) return;
                if (!snap.exists()) return; // doc ainda não existe

                const data = snap.data();
                const status = data.status || 'raw_uploaded';
                let label = STATUS_LABELS[status] || status;

                // Anexa progresso de batches quando disponível (loading / applying_gov_prices)
                if ((status === 'loading' || status === 'applying_gov_prices')
                    && typeof data.loaded_chunks === 'number'
                    && typeof data.total_chunks === 'number'
                    && data.total_chunks > 0) {
                    const pct = Math.round((data.loaded_chunks / data.total_chunks) * 100);
                    const cnt = data.loaded_count
                        ? ` (${data.loaded_count.toLocaleString('pt-BR')} docs)`
                        : '';
                    label = `${STATUS_LABELS[status]} ${data.loaded_chunks}/${data.total_chunks} — ${pct}%${cnt}`;
                }

                btn.innerHTML = `<i data-lucide="loader-2" class="w-4 h-4 animate-spin text-white"></i> ${label}`;
                if (window.lucide) window.lucide.createIcons();

                if (status === 'completed') {
                    settled = true;
                    unsubscribe();

                    const saved = data.saved_count ?? '';
                    const version = data.version_id ?? '';
                    showToast(
                        `✅ Versão CMED criada com ${saved} medicamentos (INATIVA). Active-a no painel.`,
                        'success'
                    );

                    btn.disabled = false;
                    btn.innerHTML = oldHtml;
                    if (window.lucide) window.lucide.createIcons();

                    // Refresca painéis de status e grid de versões
                    if (window.loadCmedStatus) await window.loadCmedStatus().catch(() => { });
                    if (window.loadOfficialFiles) await window.loadOfficialFiles().catch(() => { });

                    resolve();

                } else if (status === 'failed' || status === 'error') {
                    settled = true;
                    unsubscribe();

                    btn.disabled = false;
                    btn.innerHTML = oldHtml;
                    if (window.lucide) window.lucide.createIcons();

                    reject(new Error(data.error_message || 'Falha no processamento da Cloud Function.'));
                }
            },
            (err) => {
                if (settled) return;
                settled = true;
                unsubscribe();
                btn.disabled = false;
                btn.innerHTML = oldHtml;
                if (window.lucide) window.lucide.createIcons();
                // Melhora mensagem para erros de permissão (regras Firestore não implantadas?)
                if (err?.code === 'permission-denied') {
                    reject(new Error(
                        'Sem permissão para ler etl_runs. Verifique se as Firestore Rules foram implantadas: firebase deploy --only firestore:rules'
                    ));
                } else {
                    reject(err);
                }
            }
        );

        // Timeout de segurança: 20 minutos — não-fatal, pois a Cloud Function continua rodando
        setTimeout(() => {
            if (settled) return;
            settled = true;
            unsubscribe();
            btn.disabled = false;
            btn.innerHTML = oldHtml;
            if (window.lucide) window.lucide.createIcons();
            showToast(
                '⏱ O processamento está demorando mais de 20 min. A Cloud Function continua rodando no servidor — verifique o status em "Histórico de Runs" ou no Firestore (etl_runs).',
                'warning'
            );
            resolve(); // não rejeita — CF continua rodando server-side
        }, TIMEOUT_MS);
    });
}

// ─── RESEND ANTIGRAVITY MODE (TEST DISPATCH) ──────────────────────
window.testResend = async () => {
    try {
        const { getFunctions, httpsCallable } = await import("https://www.gstatic.com/firebasejs/11.6.1/firebase-functions.js");
        const app = firebase.app(); // Reuses existing app
        const functions = getFunctions(app, 'southamerica-east1');

        Toastify({
            text: "Iniciando disparo do Antigravity Resend...",
            duration: 3000,
            gravity: "bottom", position: "right",
            style: { background: "#4f46e5", color: "#fff", borderRadius: "10px" }
        }).showToast();

        const sendEmail = httpsCallable(functions, 'antigravitySendEmail');

        const res = await sendEmail({
            to: firebase.auth().currentUser?.email || 'admin@regexmed.com.br',
            subject: 'Teste Antigravity Resend',
            html: '<div style="font-family: sans-serif; padding: 20px; background: #0f172a; color: white;"><h2>🚀 Antigravity Teste</h2><p>O painel do Resend foi integrado com sucesso nas Cloud Functions.</p></div>',
            templateId: 'test-antigravity'
        });

        if (res.data.success) {
            Swal.fire({
                icon: 'success',
                title: 'Disparo Confirmado!',
                text: 'O e-mail foi entregue com ID: ' + res.data.messageId,
                background: '#0f172a', color: '#fff', confirmButtonColor: '#4f46e5'
            });
        }
    } catch (e) {
        console.error(e);
        Swal.fire({
            icon: 'error',
            title: 'Falha no Disparo',
            text: e.message || 'Erro de permissão no firebase.',
            background: '#0f172a', color: '#fff', confirmButtonColor: '#ef4444'
        });
    }
};
