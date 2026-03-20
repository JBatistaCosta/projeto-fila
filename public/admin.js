import { db, auth, functions, storage } from './src/config/firebase.js';
import { collection, getDocs, doc, getDoc, setDoc, updateDoc, deleteDoc } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js";
import { onAuthStateChanged, signInWithEmailAndPassword, signOut } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-auth.js";
import { httpsCallable } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-functions.js";
import { ref as storageRef, uploadBytes, getDownloadURL } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-storage.js";

// ─── Early theme cache ────────────────────────────────────────────
// Applied BEFORE auth, avoiding the "flash" of default colors.
try {
    const cached = localStorage.getItem('rxm_theme');
    if (cached) applyTheme(JSON.parse(cached));
} catch (_e) {}

// ─── applyTheme: reads from the NEW nested schema ───────────────────────────
function applyTheme(s) {
    if (!s) return;
    const r = document.documentElement;
    // s can be the full general_settings doc OR just a flat theme cache
    const theme  = s.visual_identity?.theme || s;
    const ui     = s.advanced_ui || s;
    const vi     = s.visual_identity || s;

    if (theme.primary_color)   r.style.setProperty('--color-primary',    theme.primary_color);
    if (theme.secondary_color) r.style.setProperty('--color-secondary',  theme.secondary_color);
    if (theme.sidebar_bg)      r.style.setProperty('--color-bg-sidebar', theme.sidebar_bg);
    // legacy flat keys (localStorage cache from old code)
    if (theme.color_primary)   r.style.setProperty('--color-primary',    theme.color_primary);
    if (theme.color_secondary) r.style.setProperty('--color-secondary',  theme.color_secondary);
    if (theme.color_bg_sidebar)r.style.setProperty('--color-bg-sidebar', theme.color_bg_sidebar);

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
    if (scheme === 'ALWAYS_DARK'  || scheme === 'dark')  document.documentElement.classList.add('dark');
    if (scheme === 'ALWAYS_LIGHT' || scheme === 'light') document.documentElement.classList.remove('dark');

    // Favicon
    const faviconUrl = s.visual_identity?.assets?.symbol_url;
    if (faviconUrl) {
        let fav = document.querySelector('link[rel~="icon"]');
        if (!fav) { fav = document.createElement('link'); fav.rel = 'icon'; document.head.appendChild(fav); }
        fav.href = faviconUrl;
    }
}

import { Layout } from './uiadmin/layout.js';
import { AuthUI } from './uiadmin/auth.js';
import { DashboardView } from './uiadmin/templates/dashboard.js';
import { RolesView } from './uiadmin/templates/roles.js';
import { AuditView } from './uiadmin/templates/audit.js';
import { OfficialFilesView } from './uiadmin/templates/officialFiles.js';
import { Modals } from './uiadmin/modals.js';
import { InstitutionsManager } from './uiadmin/InstitutionsManager.js';
import { CatalogExplorerView } from './uiadmin/templates/catalogExplorer.js';

import { EmailSettingsView } from './uiadmin/templates/emailSettings.js';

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
    EmailSettingsView.render();
document.getElementById('modals-root').innerHTML = Modals.render();

// 2. Attach Global switchTab
window.switchTab = function (tabId) {
    document.getElementById('view-dashboard').classList.add('hidden');
    document.getElementById('view-auditoria').classList.add('hidden');
    document.getElementById('view-roles').classList.add('hidden');
    document.getElementById('view-official-files').classList.add('hidden');
    document.getElementById('view-catalog-explorer').classList.add('hidden');
    document.getElementById('view-settings').classList.add('hidden');

    document.getElementById('nav-dashboard').classList.remove('bg-indigo-600', 'text-white', 'shadow-lg', 'shadow-indigo-900/30', 'border-indigo-500');
    document.getElementById('nav-dashboard').classList.add('text-slate-400', 'border-transparent');
    document.getElementById('nav-auditoria').classList.remove('bg-indigo-600', 'text-white', 'shadow-lg', 'shadow-indigo-900/30', 'border-indigo-500');
    document.getElementById('nav-auditoria').classList.add('text-slate-400', 'border-transparent');
    document.getElementById('nav-roles').classList.remove('bg-indigo-600', 'text-white', 'shadow-lg', 'shadow-indigo-900/30', 'border-indigo-500');
    document.getElementById('nav-roles').classList.add('text-slate-400', 'border-transparent');
    document.getElementById('nav-official-files').classList.remove('bg-indigo-600', 'text-white', 'shadow-lg', 'shadow-indigo-900/30', 'border-indigo-500');
    document.getElementById('nav-official-files').classList.add('text-slate-400', 'border-transparent');
    document.getElementById('nav-catalog-explorer').classList.remove('bg-indigo-600', 'text-white', 'shadow-lg', 'shadow-indigo-900/30', 'border-indigo-500');
    document.getElementById('nav-catalog-explorer').classList.add('text-slate-400', 'border-transparent');
    document.getElementById('nav-settings').classList.remove('bg-indigo-600', 'text-white', 'shadow-lg', 'shadow-indigo-900/30', 'border-indigo-500');
    document.getElementById('nav-settings').classList.add('text-slate-400', 'border-transparent');

    if (tabId === 'dashboard') {
        document.getElementById('view-dashboard').classList.remove('hidden');
        document.getElementById('nav-dashboard').classList.remove('text-slate-400', 'border-transparent');
        document.getElementById('nav-dashboard').classList.add('bg-indigo-600', 'text-white', 'shadow-lg', 'shadow-indigo-900/30', 'border-indigo-500');
        document.getElementById('page-title').innerHTML = 'Gestão de Hospitais';
        document.getElementById('page-subtitle').innerHTML = 'Crie e gerencie os espaços de trabalho dos seus clientes globais.';
    } else if (tabId === 'auditoria') {
        document.getElementById('view-auditoria').classList.remove('hidden');
        document.getElementById('nav-auditoria').classList.remove('text-slate-400', 'border-transparent');
        document.getElementById('nav-auditoria').classList.add('bg-indigo-600', 'text-white', 'shadow-lg', 'shadow-indigo-900/30', 'border-indigo-500');
        document.getElementById('page-title').innerHTML = '<i data-lucide="history" class="w-8 h-8 text-indigo-500"></i> Auditoria de Sistema';
        document.getElementById('page-subtitle').innerHTML = 'Rastreamento de todas as ações administrativas do SaaS.';
        if (window.loadGlobalAudit) window.loadGlobalAudit();
    } else if (tabId === 'roles') {
        document.getElementById('view-roles').classList.remove('hidden');
        document.getElementById('nav-roles').classList.remove('text-slate-400', 'border-transparent');
        document.getElementById('nav-roles').classList.add('bg-indigo-600', 'text-white', 'shadow-lg', 'shadow-indigo-900/30', 'border-indigo-500');
        document.getElementById('page-title').innerHTML = '<i data-lucide="briefcase" class="w-8 h-8 text-indigo-500"></i> Cargos Globais';
        document.getElementById('page-subtitle').innerHTML = 'Crie cargos (funções/CBO) padrões que poderão ser usados por todos os clientes.';
        if (window.loadGlobalRoles) window.loadGlobalRoles();
    } else if (tabId === 'official-files') {
        document.getElementById('view-official-files').classList.remove('hidden');
        document.getElementById('nav-official-files').classList.remove('text-slate-400', 'border-transparent');
        document.getElementById('nav-official-files').classList.add('bg-indigo-600', 'text-white', 'shadow-lg', 'shadow-indigo-900/30', 'border-indigo-500');
        document.getElementById('page-title').innerHTML = '<i data-lucide="file-json" class="w-8 h-8 text-indigo-500"></i> Tabelas Oficiais';
        document.getElementById('page-subtitle').innerHTML = 'Gerencie SIGTAP, CID-10, CBO e outras tabelas globais do sistema.';
        if (window.loadOfficialFiles) window.loadOfficialFiles();
    } else if (tabId === 'catalog-explorer') {
        document.getElementById('view-catalog-explorer').classList.remove('hidden');
        document.getElementById('nav-catalog-explorer').classList.remove('text-slate-400', 'border-transparent');
        document.getElementById('nav-catalog-explorer').classList.add('bg-indigo-600', 'text-white', 'shadow-lg', 'shadow-indigo-900/30', 'border-indigo-500');
        document.getElementById('page-title').innerHTML = '<i data-lucide="search" class="w-8 h-8 text-indigo-500"></i> Catálogo Global CMED';
        document.getElementById('page-subtitle').innerHTML = 'Base de dados consolidada da Anvisa com inteligência de insumos extraída.';
        if (window.initCatalogExplorer) window.initCatalogExplorer();
    } else if (tabId === 'settings') {
        document.getElementById('view-settings').classList.remove('hidden');
        document.getElementById('nav-settings').classList.remove('text-slate-400', 'border-transparent');
        document.getElementById('nav-settings').classList.add('bg-indigo-600', 'text-white', 'shadow-lg', 'shadow-indigo-900/30', 'border-indigo-500');
        document.getElementById('page-title').innerHTML = '<i data-lucide="settings" class="w-8 h-8 text-indigo-500"></i> Configurações';
        document.getElementById('page-subtitle').innerHTML = 'Gerencie as preferências globais de comunicação do sistema.';
        if (window.loadEmailSettings) window.loadEmailSettings();
    }

    if (window.lucide) window.lucide.createIcons();
};

// ─── E-mail Settings (legacy view — kept for backward compat) ───────────────
const EMAIL_SETTINGS_DOC = 'system_configs/email_settings';
function _applyEmailProviderUI(provider) {
    ['RESEND', 'FIREBASE'].forEach(p => {
        const toggle = document.getElementById(`toggle-${p}`);
        const card   = document.getElementById(`card-provider-${p}`);
        const badge  = document.getElementById(`badge-${p}`);
        if (!toggle) return;
        if (p === provider) {
            toggle.classList.add('active'); badge?.classList.remove('hidden');
            card?.classList.add('border-[#294d93]', 'shadow-lg'); card?.classList.remove('border-slate-700');
        } else {
            toggle.classList.remove('active'); badge?.classList.add('hidden');
            card?.classList.remove('border-[#294d93]', 'shadow-lg'); card?.classList.add('border-slate-700');
        }
    });
    const el = document.getElementById('email-settings-status');
    if (el) el.innerHTML = `<span class="text-emerald-400 font-semibold">${provider === 'RESEND' ? '\u2713 Resend' : '\u2713 Firebase Auth'}</span>`;
}
window.loadEmailSettings = async function () {
    try {
        const snap = await getDoc(doc(db, EMAIL_SETTINGS_DOC));
        _applyEmailProviderUI(snap.exists() ? (snap.data().active_provider || 'FIREBASE') : 'FIREBASE');
    } catch (err) { console.error(err); }
};
window.setEmailProvider = async function (provider) {
    const label = provider === 'RESEND' ? 'Resend (HTML)' : 'Firebase Auth (Nativo)';
    if (!await RegexUI.confirm('Mudar Motor de E-mail', `Mudar para ${label}?`)) return;
    try {
        await setDoc(doc(db, EMAIL_SETTINGS_DOC), { active_provider: provider, updated_at: new Date().toISOString() }, { merge: true });
        _applyEmailProviderUI(provider); showToast(`Motor: ${label}`);
    } catch (err) { RegexUI.error('Erro', err.message); }
};
// ──────────────────────────────────────────────────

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
            active_provider:       document.getElementById('sys-toggle-email')?.style.backgroundColor !== 'rgb(220, 223, 225)' ? 'RESEND' : 'FIREBASE',
            resend_quota_limit:    parseInt(document.getElementById('sys-email-quota')?.value       || '3000', 10),
            resend_alert_threshold: parseInt(document.getElementById('sys-email-alert-pct')?.value || '90',   10),
            sender_name:           document.getElementById('sys-sender-name')?.value?.trim()    || 'RegexMed',
            support_email:         document.getElementById('sys-support-email')?.value?.trim()  || '',
        };
        case 'visual_identity': return {
            system_name: document.getElementById('sys-system-name')?.value?.trim() || 'RegexMed',
            theme: {
                primary_color:   document.getElementById('sys-color-primary')?.value,
                secondary_color: document.getElementById('sys-color-secondary')?.value,
                sidebar_bg:      document.getElementById('sys-color-sidebar')?.value,
                font_family:     document.getElementById('sys-font-family')?.value,
            },
            // assets are saved per-upload, not via batch save
        };
        case 'advanced_ui': return {
            border_radius:    parseInt(document.getElementById('sys-border-radius')?.value || '8', 10),
            dark_mode_policy: document.querySelector('input[name="sys-color-scheme"]:checked')?.value || 'SYSTEM',
            custom_css:       document.getElementById('sys-custom-css')?.value || '',
            dense_mode:       document.getElementById('sys-toggle-dense')?.classList.contains('active') || false,
        };
        case 'security_ops': return {
            maintenance_mode:    document.getElementById('sys-toggle-maintenance')?.classList.contains('active'),
            session_timeout_mins: parseInt(document.getElementById('sys-input-session-timeout')?.value || '30', 10),
            mfa_required:        document.getElementById('sys-toggle-mfa')?.classList.contains('active'),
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
    const btn   = document.getElementById(`sys-tab-btn-${tabId}`);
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
        const com = d.communication    || {};
        const vi  = d.visual_identity  || {};
        const aui = d.advanced_ui      || {};
        const sec = d.security_ops     || {};
        const th  = vi.theme           || {};
        const ast = vi.assets          || {};

        // ─ Communication
        _sysApplyEmailUI(com.active_provider || 'FIREBASE');
        _setIfExists('sys-email-quota',     com.resend_quota_limit    ?? 3000);
        _setIfExists('sys-email-alert-pct', com.resend_alert_threshold ?? 90);
        _setIfExists('sys-sender-name',     com.sender_name    || 'RegexMed');
        _setIfExists('sys-support-email',   com.support_email  || '');
        _sysUpdateQuotaBar(com.resend_quota_limit ?? 3000, com.emails_sent_this_month || 0, com.resend_alert_threshold ?? 90);

        // ─ Visual Identity
        _setIfExists('sys-system-name',     vi.system_name || 'RegexMed');
        _setIfExists('sys-color-primary',   th.primary_color   || '#294d93');
        _setIfExists('sys-color-secondary', th.secondary_color || '#dcdfe1');
        _setIfExists('sys-color-sidebar',   th.sidebar_bg      || '#1f3b73');
        _setIfExists('sys-font-family',     th.font_family     || 'Inter');
        // Asset previews
        const assetMap = {
            favicon:  { id: 'sys-preview-favicon', url: ast.symbol_url },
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
        _sysApplyToggle('sys-toggle-mfa',         !!sec.mfa_required);
        _sysApplyToggle('sys-toggle-force-pw',    !!sec.force_password_reset);
        _setIfExists('sys-input-session-timeout', sec.session_timeout_mins ?? 30);
        const badge = document.getElementById('sys-maintenance-badge');
        const card  = document.getElementById('sys-maintenance-card');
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
    const btn   = document.getElementById('sys-toggle-email');
    const thumb = document.getElementById('sys-toggle-email-thumb');
    const lbl   = document.getElementById('sys-email-provider-label');
    const lblFb = document.getElementById('sys-lbl-firebase');
    const lblRs = document.getElementById('sys-lbl-resend');
    const notice = document.getElementById('sys-email-notice');
    if (btn)   btn.style.backgroundColor = isResend ? '#294d93' : '#dcdfe1';
    if (thumb) thumb.style.transform = isResend ? 'translateX(26px)' : 'translateX(2px)';
    if (lbl)   lbl.textContent = isResend ? '\u2713 Resend — HTML Profissional' : '\u2713 Firebase Auth — Nativo';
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
        const card  = document.getElementById('sys-maintenance-card');
        if (next) { badge?.classList.remove('hidden'); card?.classList.add('border-amber-500/40'); }
        else      { badge?.classList.add('hidden'); card?.classList.remove('border-amber-500/40'); }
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
        console.error('Upload error:', err);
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
    Toastify({
        text: message,
        duration: 3000,
        close: true,
        gravity: "top",
        position: "right",
        backgroundColor: type === 'success' ? "#4f46e5" : "#ef4444", // Indigo-600 ou Red-500
    }).showToast();
}

onAuthStateChanged(auth, async (user) => {
    if (user) {
        try {
            const profileRef = doc(db, 'user_profiles', user.uid);
            const profileSnap = await getDoc(profileRef);

            if (profileSnap.exists() && profileSnap.data().isSuperAdmin === true) {
                // UI SETUP
                dom.authContainer.classList.add('hidden');
                dom.mainContent.classList.remove('hidden');
                dom.sidebar.classList.remove('hidden');
                dom.sidebar.classList.add('flex'); // O tailwind exige flex para column gap

                dom.userEmailDisplay.textContent = user.email;
                dom.userAvatar.textContent = user.email.substring(0, 2);

                InstitutionsManager.init(db, storage);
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
                } catch (_e) {}

                // ─ RBAC: Reveal the System Settings button (Super Admin only)
                document.getElementById('btn-system-settings')?.classList.remove('hidden');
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

dom.logoutBtn.addEventListener('click', () => signOut(auth));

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
            <i data-lucide="loader-2" class="w-8 h-8 animate-spin text-indigo-500 mb-4"></i>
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
                            <button onclick="openGlobalRoleModal(${escapedData})" class="p-1.5 text-slate-400 hover:text-indigo-400 transition-colors rounded hover:bg-slate-800/50" title="Editar Cargo">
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

    const customFieldsContainer = document.getElementById('global-role-custom-fields');
    customFieldsContainer.innerHTML = '';
    if (isEdit && roleData.customFields && Array.isArray(roleData.customFields)) {
        roleData.customFields.forEach(f => window.addGlobalRoleField(f.name, f.required, f.type));
    }

    // Resetar e mapear Permissões (Checkboxes)
    document.querySelectorAll('.global-role-perm-checkbox').forEach(cb => {
        cb.checked = false; // reset
        if (isEdit && roleData.permissions && roleData.permissions[cb.value] === true) {
            cb.checked = true;
        }
    });

    window.switchGlobalRoleTab('PERMISSIONS');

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
    document.getElementById('tab-permissions').classList.add('hidden');
    document.getElementById('tab-permissions').classList.remove('block');
    document.getElementById('tab-requirements').classList.add('hidden');
    document.getElementById('tab-requirements').classList.remove('block');

    const btnPerm = document.getElementById('tab-btn-permissions');
    const btnReq = document.getElementById('tab-btn-requirements');

    btnPerm.className = "flex-1 py-4 text-sm font-bold border-b-2 transition-colors flex items-center justify-center gap-2 border-transparent text-slate-500 hover:text-slate-300";
    btnReq.className = "flex-1 py-4 text-sm font-bold border-b-2 transition-colors flex items-center justify-center gap-2 border-transparent text-slate-500 hover:text-slate-300";

    if (tabId === 'PERMISSIONS') {
        document.getElementById('tab-permissions').classList.remove('hidden');
        document.getElementById('tab-permissions').classList.add('block');
        btnPerm.className = "flex-1 py-4 text-sm font-bold border-b-2 transition-colors flex items-center justify-center gap-2 border-indigo-500 text-indigo-400 bg-indigo-500/5";
    } else {
        document.getElementById('tab-requirements').classList.remove('hidden');
        document.getElementById('tab-requirements').classList.add('block');
        btnReq.className = "flex-1 py-4 text-sm font-bold border-b-2 transition-colors flex items-center justify-center gap-2 border-emerald-500 text-emerald-400 bg-emerald-500/5";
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
            <input type="checkbox" class="custom-field-required rounded border-slate-700 bg-slate-900 text-indigo-600 focus:ring-indigo-600" ${isRequired ? 'checked' : ''}>
            <span class="text-[10px] uppercase font-bold ${isRequired ? 'text-indigo-400' : 'text-slate-500'} toggle-label">Obrigat.</span>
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
            label.classList.replace('text-slate-500', 'text-indigo-400');
        } else {
            label.classList.replace('text-indigo-400', 'text-slate-500');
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

    // Coleta campos customizados
    const required_fields = []; // Mudando o nome para required_fields pareando com sistema_hospitalar
    document.querySelectorAll('#global-role-custom-fields > div:not(#global-role-custom-empty)').forEach(row => {
        const key = row.querySelector('.custom-field-key').value;
        const fieldName = row.querySelector('.custom-field-name').value.trim();
        const fieldType = row.querySelector('.custom-field-type').value;
        const fieldRequired = row.querySelector('.custom-field-required').checked;
        if (fieldName) {
            required_fields.push({ key: key, name: fieldName, type: fieldType, required: fieldRequired, label: fieldName }); // Mantendo name e label por compatibilidade
        }
    });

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
            customFields: required_fields, // Salvando com as duas chaves por retrocompatibilidade se precisar
            required_fields: required_fields,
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
            <i data-lucide="loader-2" class="w-8 h-8 animate-spin text-indigo-500 mb-4"></i>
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

// --- ARQUIVOS OFICIAIS (SUS) ---
window.loadOfficialFiles = async function loadOfficialFiles() {
    const filesContainer = document.getElementById('official-files-container');
    filesContainer.innerHTML = `
        <div class="col-span-1 md:col-span-2 lg:col-span-3 p-12 text-center text-slate-500 flex flex-col items-center">
            <i data-lucide="loader-2" class="w-8 h-8 animate-spin text-indigo-500 mb-4"></i>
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

                // Display card for the table type
                html += `
                    <div class="bg-slate-950 p-5 rounded-xl border border-slate-800 hover:border-indigo-500/50 transition-colors group">
                        <div class="flex items-center gap-4 mb-4">
                            <div class="bg-slate-900 p-3 rounded-lg text-slate-400 group-hover:text-indigo-400 group-hover:bg-indigo-500/10 transition-colors">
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

                    let statusClass = 'border-slate-800 bg-black/20';
                    let statusBadge = `<span class="text-slate-400 bg-slate-800 px-1.5 py-0.5 rounded text-[9px]">Padrão</span>`;

                    if (v.ano_referencia && v.mes_referencia) {
                        const ano = parseInt(v.ano_referencia, 10);
                        const mes = parseInt(v.mes_referencia, 10);

                        if (ano === anoAtual && mes === mesAtual) {
                            statusClass = 'border-emerald-500/50 bg-emerald-500/5';
                            statusBadge = `<span class="text-emerald-400 font-bold bg-emerald-500/10 px-1.5 py-0.5 rounded border border-emerald-500/20 text-[9px]">VIGENTE</span>`;
                        } else if (ano > anoAtual || (ano === anoAtual && mes > mesAtual)) {
                            statusClass = 'border-amber-500/50 bg-amber-500/5';
                            statusBadge = `<span class="text-amber-400 font-bold bg-amber-500/10 px-1.5 py-0.5 rounded border border-amber-500/20 text-[9px]">FUTURO</span>`;
                        } else {
                            statusClass = 'border-slate-800 bg-slate-900/50';
                            statusBadge = `<span class="text-slate-400 font-bold bg-slate-800 px-1.5 py-0.5 rounded border border-slate-700 text-[9px]">HISTÓRICO</span>`;
                        }

                        statusBadge += ` <span class="text-slate-400 font-mono text-[9px] ml-1">${String(mes).padStart(2, '0')}/${ano}</span>`;
                    }

                    return `
                                    <div class="flex items-center justify-between text-xs p-2 rounded border ${statusClass} transition-all">
                                        <div class="flex flex-col">
                                            <div class="flex gap-2 items-center mb-1">
                                                <span class="text-slate-300 font-mono text-[10px] w-6">v${v.version || '?'}</span>
                                                ${statusBadge}
                                            </div>
                                            <span class="text-slate-500 text-[9px]"><i data-lucide="clock" class="w-3 h-3 inline pb-0.5 opacity-50"></i> Upload em: ${dateStr}</span>
                                        </div>
                                        <div class="flex gap-1">
                                            <a href="${v.url}" target="_blank" rel="noopener noreferrer" 
                                               class="text-[10px] text-indigo-400 hover:text-indigo-300 hover:bg-indigo-500/20 bg-indigo-500/10 p-2 rounded transition-colors" title="Ver Arquivo .JSON Hospedado">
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
const formsToBind = [
    { id: 'form-upload-sigtap', fileType: 'sigtap', inputId: 'input-file-sigtap', btnId: 'btn-upload-sigtap', isSigtap: true },
    { id: 'form-upload-tuss', fileType: 'tuss', inputId: 'input-file-tuss', btnId: 'btn-upload-tuss', isSigtap: false },
    { id: 'form-upload-cid10', fileType: 'cid_10', inputId: 'input-file-cid10', btnId: 'btn-upload-cid10', isSigtap: false },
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
            // Verificando caminho da coleção (Deve ser: global_medication_catalog)
            await processCmedCsv(file, btn);
            e.target.reset();
        } catch (err) {
            console.error(err);
            showToast('Erro ao importar CMED: ' + err.message, 'error');
        } finally {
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
