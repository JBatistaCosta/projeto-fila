// src/main.js
import { app, auth, db, storage, functions, state, defaultConfig } from './core/firebaseConfig.js';
import {
    onAuthStateChanged,
    signInWithEmailAndPassword,
    createUserWithEmailAndPassword,
    signInWithCustomToken,
    updatePassword,
    signOut,
    sendPasswordResetEmail
} from "https://www.gstatic.com/firebasejs/11.6.1/firebase-auth.js";
import {
    collection, addDoc, onSnapshot, doc, updateDoc, setDoc, getDoc,
    serverTimestamp, query, orderBy, deleteDoc, where, getDocs,
    limit, startAt, endAt, startAfter, runTransaction, increment, arrayUnion, arrayRemove, Timestamp
} from "https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js";
import { ref, uploadBytes, getDownloadURL } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-storage.js";
import { httpsCallable } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-functions.js";

// UI e Serviços
import { CertificateModal } from './ui/CertificateModal.js';
import { PrescriptionModal } from './ui/PrescriptionModal.js';
import { ExamModal } from './ui/ExamModal.js';
import { HospitalPrescriptionModal } from './ui/HospitalPrescriptionModal.js';
import { Templates } from './ui/templates.js?v=2';
import { AudioService } from './services/audioService.js';
import { SusDataService } from './services/susDataService.js';
import * as Helpers from './utils/helpers.js';
import { Layout } from './ui/layout.js';
import { billingMirror } from './ui/templates/billingMirrorTemplate.js';
import { billingMirrorInt } from './ui/templates/billingMirrorInt.js';
import { generateTISS, generateBPA, downloadFile } from './services/exportService.js';
import { billingDashboard, getBillingChartData } from './ui/templates/billingDashboard.js';
import { Toast } from './ui/toast.js';
import { PrintUtils } from './ui/PrintUtils.js';
import { SaveTemplateDialog } from './ui/SaveTemplateDialog.js';
import { FinishedAttendancesModal } from './ui/FinishedAttendancesModal.js';
import { STATUS, StatusEngine, canTransition, isTerminal } from './modules/patientStatusEngine.js';
import { addTimelineEvent } from './services/TimelineService.js';
import { PatientTimeline } from './ui/PatientTimeline.js';
import { openVitalSignsForm } from './modules/vitalSignsModule.js';
import { initVersionChecker } from './utils/versionChecker.js';
import {
    generatePatientQRData,
    generateAttendanceQRData,
    generateCarteirinhaQRData,
    generateSecureAttendanceQR,
    decryptQRPayload,
    parseAttendanceQRPayload,
    renderQRToCanvas,
    parseUniversalQRCode
} from './utils/qrUtils.js';

// Módulos Especializados
import {
    initPharmacyModule,
    handleDispensePrescription,
    openAddStockModal,
    closeAddStockModal,
    saveAddStock,
    loadPatientBillingForReturn,
    renderPharmacyCurrentTab,
    onPharmacyLocationChange,
    handlePharmacyTabSwitch
} from './modules/pharmacyModule.js';

import { PharmacyDashboard } from './ui/PharmacyDashboard.js';
import { calcPharmacyStatus } from './services/pharmacyValidationService.js';
import { fetchPreferences, clearPreferencesCache } from './services/userPreferencesService.js';
import { calculateExpiration } from './modules/prescriptionModule.js';
import { nursingModule, initNursingModule, batchCloseAttendances } from './modules/nursingModule.js';
import { doctorTemplateEngine } from './services/DoctorTemplateEngine.js';
import { initRegulationModule } from './modules/regulationModule.js';
import { initSecurityModule, validateSessionOnRefresh, globalLogout } from './modules/securityModule.js';
import { askCancelQrReason, askDeleteWithoutCancel, qrBadgeHtml } from './ui/CancelQrDialog.js';
import { cancelarDocumentos, temQrAtivo } from './services/receitaEmissionService.js';
import { openSignDocumentsDialog } from './ui/SignDocumentsDialog.js';
import * as assinatura from './services/receitaAssinaturaService.js';
import { GROUP_BY_KEY } from './utils/receitaGroups.js';
import { mountCertificateBadge } from './ui/CertificateBadge.js';
import { badgeModel as certBadgeModel } from './services/certificateBadgeModel.js';

// Expor módulos para escopo global (handlers HTML baseados em strings)
window.initPharmacyModule = initPharmacyModule;
window.handleDispensePrescription = handleDispensePrescription;
window.openAddStockModal = openAddStockModal;
window.closeAddStockModal = closeAddStockModal;
window.saveAddStock = saveAddStock;
window.loadPatientBillingForReturn = loadPatientBillingForReturn;
window.renderPharmacyCurrentTab = renderPharmacyCurrentTab;
window.onPharmacyLocationChange = onPharmacyLocationChange;
window.handlePharmacyTabSwitch = handlePharmacyTabSwitch;

window.initNursingModule = initNursingModule;

// Templates & Snippets — openTemplatesManager é alias de openTemplatesAdmin (TemplatesAdminModal)
// (openTemplatesManager vinha do Antigravity; mantemos o alias para compatibilidade)
window.openTemplatesManager = (...args) => window.openTemplatesAdmin?.(...args);

window.STATUS = STATUS;
window.StatusEngine = StatusEngine;

window.renderCurrentView = function () { render(); };

// --- INICIALIZAÇÃO DO LAYOUT ---
document.getElementById('app').innerHTML = Layout.render();

// Renderizar cards de portais na inicialização (derivado do PORTAL_CONFIG)
window.addEventListener('load', () => {
    _renderPortalCards(Object.keys(PORTAL_CONFIG));
});

// --- REFERÊNCIAS DOM ---
const dom = {
    app: document.getElementById('app'),
    qrScanContainer: document.getElementById('qr-scan-container'),
    authContainer: document.getElementById('auth-container'),
    mainAppContainer: document.getElementById('main-app-container'),
    loginView: document.getElementById('login-view'),
    registerView: document.getElementById('register-view'),
    loginForm: document.getElementById('login-form'),
    registerForm: document.getElementById('register-form'),
    loginError: document.getElementById('login-error'),
    registerError: document.getElementById('register-error'),
    establishmentNameDisplay: document.getElementById('establishment-name-display'),
    views: document.querySelectorAll('#main-app-container .view'),
    navButtons: document.querySelectorAll('.nav-btn'),
    modal: document.getElementById('modal'),
    modalContent: document.getElementById('modal-content'),
    appHeader: document.getElementById('app-header'),
    toastContainer: document.getElementById('toast-container'),
    logoutBtn: document.querySelector('button[data-action="logout"]'),
    showRegisterBtn: document.querySelector('a[href="#"][onclick*="register-view"]'), // Seletor genérico baseado no onclick
    showLoginBtn: document.querySelector('a[href="#"][onclick*="login-view"]')
};

// --- PORTAL CONFIGURATION ---
const PORTAL_CONFIG = {
    ADMIN: {
        portalType: 'admin',
        roles: ['admin', 'diretor', 'gestor', 'gerente'],
        color: 'slate',
        label: 'Administração',
        sub: 'Gestão da Unidade',
        svg: `<path stroke-linecap="round" stroke-linejoin="round" d="M9 12.75 11.25 15 15 9.75m-3-7.036A11.959 11.959 0 0 1 3.598 6 11.99 11.99 0 0 0 3 9.749c0 5.592 3.824 10.29 9 11.623 5.176-1.332 9-6.03 9-11.622 0-1.31-.21-2.571-.598-3.751h-.152c-3.196 0-6.1-1.248-8.25-3.285Z"/>`
    },
    CLINICAL: {
        portalType: 'hospital',
        roles: ['medico', 'enfermeiro', 'recepcao', 'recepcionista', 'tecnico', 'fisio', 'fisioterapeuta', 'assistente_social', 'farmaceutico', 'nutricionista', 'psicologo'],
        color: 'blue',
        label: 'Hospital / Clínica',
        sub: 'Atendimento clínico',
        svg: `<path stroke-linecap="round" stroke-linejoin="round" d="M21 8.25c0-2.485-2.099-4.5-4.688-4.5-1.935 0-3.597 1.126-4.312 2.733-.715-1.607-2.377-2.733-4.313-2.733C5.1 3.75 3 5.765 3 8.25c0 7.22 9 12 9 12s9-4.78 9-12Z"/>`
    },
    BILLING: {
        portalType: 'billing',
        roles: ['faturista', 'auditor', 'admin', 'contabilidade', 'financeiro'],
        color: 'violet',
        label: 'Faturamento / Auditoria',
        sub: 'TISS & Indicadores',
        svg: `<path stroke-linecap="round" stroke-linejoin="round" d="M3 13.125C3 12.504 3.504 12 4.125 12h2.25c.621 0 1.125.504 1.125 1.125v6.75C7.5 20.496 6.996 21 6.375 21h-2.25A1.125 1.125 0 0 1 3 19.875v-6.75ZM9.75 8.625c0-.621.504-1.125 1.125-1.125h2.25c.621 0 1.125.504 1.125 1.125v11.25c0 .621-.504 1.125-1.125 1.125h-2.25a1.125 1.125 0 0 1-1.125-1.125V8.625ZM16.5 4.125c0-.621.504-1.125 1.125-1.125h2.25C20.496 3 21 3.504 21 4.125v15.75c0 .621-.504 1.125-1.125 1.125h-2.25a1.125 1.125 0 0 1-1.125-1.125V4.125Z"/>`
    },
    TV: {
        portalType: 'panel',
        roles: ['admin', 'painel_tv', 'display', 'recepcao'],
        color: 'amber',
        label: 'Painel / TV',
        sub: 'Display TV / Sala',
        svg: `<path stroke-linecap="round" stroke-linejoin="round" d="M9 17.25v1.007a3 3 0 0 1-.879 2.122L7.5 21h9l-.621-.621A3 3 0 0 1 15 18.257V17.25m6-12V15a2.25 2.25 0 0 1-2.25 2.25H5.25A2.25 2.25 0 0 1 3 15V5.25m18 0A2.25 2.25 0 0 0 18.75 3H5.25A2.25 2.25 0 0 0 3 5.25m18 0H3"/>`
    },
    // Módulo exclusivo do médico, sem unidade: abre prescricao.html (login próprio; ver docs/prescricao-medico.md)
    PRESCRIPTION: {
        portalType: 'prescription',
        roles: ['medico'],
        color: 'violet',
        label: 'Prescrição',
        sub: 'Médico · sem vínculo de unidade',
        svg: `<path stroke-linecap="round" stroke-linejoin="round" d="m16.862 4.487 1.687-1.688a1.875 1.875 0 1 1 2.652 2.652L10.582 16.07a4.5 4.5 0 0 1-1.897 1.13L6 18l.8-2.685a4.5 4.5 0 0 1 1.13-1.897l8.932-8.931Zm0 0L19.5 7.125M18 14v4.75A2.25 2.25 0 0 1 15.75 21H5.25A2.25 2.25 0 0 1 3 18.75V8.25A2.25 2.25 0 0 1 5.25 6H10"/>`
    },
    PHARMACY: {
        portalType: 'pharmacy',
        roles: ['farmaceutico', 'farmaceutico_clinico', 'farmaceutico_logistica', 'auxiliar_farmacia', 'auxiliar'],
        color: 'emerald',
        label: 'Farmácia Hospitalar',
        sub: 'Dispensação & Validação Clínica',
        svg: `<path stroke-linecap="round" stroke-linejoin="round" d="M9.75 3.104v5.714a2.25 2.25 0 0 1-.659 1.591L5 14.5M9.75 3.104c-.251.023-.501.05-.75.082m.75-.082a24.301 24.301 0 0 1 4.5 0m0 0v5.714c0 .597.237 1.17.659 1.591L19.8 15.3M14.25 3.104c.251.023.501.05.75.082M19.8 15.3l-1.57.393A9.065 9.065 0 0 1 12 15a9.065 9.065 0 0 0-6.23-.693L5 14.5m14.8.8 1.402 1.402c1.232 1.232.65 3.318-1.067 3.611A48.309 48.309 0 0 1 12 21c-2.773 0-5.491-.235-8.135-.687-1.718-.293-2.3-2.379-1.067-3.61L5 14.5"/>`
    }
};

// Helper: Normalizar nomes de cargos
function _normalizeRoleName(name) {
    return (name || '').toLowerCase()
        .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
        .replace(/\s+/g, '_').replace(/[^a-z0-9_]/g, '');
}

// Helper: Obter portais disponíveis baseado em roles
function _getAvailablePortals(userRoles) {
    if (state.permissions?.is_sys_admin) return Object.keys(PORTAL_CONFIG);
    const available = [];
    for (const [category, cfg] of Object.entries(PORTAL_CONFIG)) {
        const hasRole = userRoles.some(role => {
            const normalized = _normalizeRoleName(role.name);
            return cfg.roles.some(r => normalized.includes(r) || r.includes(normalized));
        });
        if (hasRole) available.push(category);
    }
    return available.length > 0 ? available : Object.keys(PORTAL_CONFIG);
}

// Helper: Renderizar cards de portais dinamicamente
function _renderPortalCards(availableCategories) {
    const colorMap = {
        slate: { border: 'hover:border-slate-500 hover:shadow-slate-500/10', icon_bg: 'bg-slate-100', icon_col: 'text-slate-600 group-hover:bg-slate-200' },
        blue: { border: 'hover:border-blue-500 hover:shadow-blue-500/10', icon_bg: 'bg-blue-50', icon_col: 'text-blue-600 group-hover:bg-blue-100' },
        violet: { border: 'hover:border-violet-500 hover:shadow-violet-500/10', icon_bg: 'bg-violet-50', icon_col: 'text-violet-600 group-hover:bg-violet-100' },
        amber: { border: 'hover:border-amber-500 hover:shadow-amber-500/10', icon_bg: 'bg-amber-50', icon_col: 'text-amber-600 group-hover:bg-amber-100' },
        emerald: { border: 'hover:border-emerald-500 hover:shadow-emerald-500/10', icon_bg: 'bg-emerald-50', icon_col: 'text-emerald-600 group-hover:bg-emerald-100' }
    };
    const container = document.getElementById('portal-cards-dynamic');
    if (!container) return;
    container.innerHTML = availableCategories.map(cat => {
        const cfg = PORTAL_CONFIG[cat];
        const c = colorMap[cfg.color] || colorMap.slate;
        return `
            <button onclick="selectPortalCard('${cat}')"
                class="portal-card bg-white border border-slate-200 ${c.border} hover:shadow-xl rounded-2xl p-5 flex flex-col items-start gap-4 text-left group transition-all duration-200 shadow-md shadow-slate-200/50">
                <div class="w-11 h-11 rounded-xl ${c.icon_bg} flex items-center justify-center ${c.icon_col} transition-colors">
                    <svg class="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke-width="1.5" stroke="currentColor">${cfg.svg}</svg>
                </div>
                <div>
                    <div class="text-sm font-bold text-slate-800 leading-tight">${cfg.label}</div>
                    <div class="text-[11px] text-slate-500 mt-1">${cfg.sub}</div>
                </div>
            </button>`;
    }).join('');
}

// Mapeamento de cores dos badges por portal (para o painel de login)
const PORTAL_BADGE_LOGIN_CLASSES = {
    ADMIN: 'bg-slate-100 text-slate-700 border border-slate-200',
    CLINICAL: 'bg-blue-100 text-blue-700 border border-blue-200',
    BILLING: 'bg-violet-100 text-violet-700 border border-violet-200',
    TV: 'bg-amber-100 text-amber-700 border border-amber-200',
    PRESCRIPTION: 'bg-violet-100 text-violet-700 border border-violet-200',
};

// Global function for portal card selection
window.selectPortalCard = async function (category) {
    // Redirect TV portal directly to the paired TV panel (no keyboard needed)
    if (category === 'TV') {
        window.location.href = 'tv.html';
        return;
    }

    // Prescrição do médico: página própria, sem escolha de unidade. Já logado, vai direto; senão mostra o login
    // abaixo e o handleUserLogin redireciona para lá assim que o login termina.
    if (category === 'PRESCRIPTION' && state.user) {
        window.location.href = 'prescricao.html';
        return;
    }

    const cfg = PORTAL_CONFIG[category];
    if (!cfg) return;
    state.selectedPortal = cfg.portalType;
    state.activePortal = category;

    document.getElementById('portal-cards-grid')?.classList.add('hidden');

    // ── Pré-login: usuário ainda não autenticado ──────────────────────────────
    // Apenas salva a seleção e exibe o formulário de login.
    if (!state.user) {
        const loginPanel = document.getElementById('login-panel');
        if (loginPanel) loginPanel.classList.remove('hidden');

        // Badge "Portal selecionado" no topo do formulário de login
        const badge = document.getElementById('selected-portal-badge');
        if (badge) {
            badge.textContent = cfg.label;
            badge.className = `text-xs font-bold px-3 py-1 rounded-full ${PORTAL_BADGE_LOGIN_CLASSES[category] || ''}`;
        }
        return; // aguarda login → handleUserLogin → _ctxFinalize → selectPortalCard (com user)
    }

    // ── Pós-login: usuário autenticado ───────────────────────────────────────
    // Apenas atualiza badge e abre o context modal com o portal já pré-selecionado.
    // _completeLogin é chamado exclusivamente pelo _ctxFinalize, após garantir
    // que state.establishmentId e todas as permissões estejam preenchidas.
    const ctxBadge = document.getElementById('ctx-portal-badge');
    if (ctxBadge) ctxBadge.textContent = cfg.label;
    _ctxShowContextModal();
};

// Function to show portal cards grid
window.showPortalCards = function () {
    const ctxModal = document.getElementById('context-modal');
    if (ctxModal) {
        ctxModal.classList.add('hidden');
        ctxModal.classList.remove('flex');
    }
    document.getElementById('login-panel')?.classList.add('hidden');
    document.getElementById('invite-panel')?.classList.add('hidden');
    document.getElementById('portal-cards-grid')?.classList.remove('hidden');
    const err = document.getElementById('login-error');
    if (err) { err.textContent = ''; err.classList.add('hidden'); }
};

// --- INICIALIZAÇÃO E ROTEAMENTO ---
const urlParams = new URLSearchParams(window.location.search);
const qrSessionId = urlParams.get('qrSessionId');
const establishmentId = urlParams.get('establishmentId');

// Roteadores globais
window.syncAppWithURL = function () {
    const searchParams = new URLSearchParams(window.location.search);
    const mod = searchParams.get('module');
    const id = searchParams.get('id');

    if (mod) {
        if (mod === 'doctor' && id) {
            window.selectedDoctorPatientId = id;
            // The initial render is handled by navigateTo('hospital_home' / 'emergency' depending on what's configured)
            // But we force opening the doctor modal
            if (typeof window.selectDoctorPatient === 'function') {
                window.selectDoctorPatient(id);
            }
        } else if (mod === 'regulation') {
            navigateTo('regulation');
        } else {
            navigateTo(mod);
        }
    }
};

window.updateAppURL = function (mod, id = null) {
    let url = new URL(window.location);
    if (!mod) {
        url.search = '';
    } else {
        url.searchParams.set('module', mod);
        if (id) {
            url.searchParams.set('id', id);
        } else {
            url.searchParams.delete('id');
        }
    }
    window.history.pushState(null, '', url.toString());
};


// Splash Screen Utils
window.hideSplashScreen = function () {
    const sl = document.getElementById('app-splash-screen');
    if (sl) {
        sl.classList.add('opacity-0');
        sl.classList.add('pointer-events-none');
        setTimeout(() => { sl.classList.add('hidden'); }, 500);
    }
};

window.updateSplashStatus = function (msg, isError = false) {
    const el = document.getElementById('splash-status');
    if (el) {
        el.textContent = msg;
        if (isError) {
            el.classList.remove('animate-pulse', 'text-slate-400');
            el.classList.add('text-rose-500');
        }
    }
}

// Capturar token de convite (se presente) e limpar URL imediatamente
const _inviteToken = urlParams.get('invite') || null;
if (_inviteToken) {
    window.history.replaceState({}, '', window.location.pathname);
}
// Flag de módulo: true enquanto o usuário está na tela de definição de senha do convite.
// Impede que onAuthStateChanged dispare handleUserLogin antes da senha ser definida.
let _invitePasswordPending = false;

if (qrSessionId && establishmentId) {
    window.hideSplashScreen();
    handleQrCodeMode();
} else {
    // Modo Normal (Estabelecimento)
    onAuthStateChanged(auth, async (user) => {
        if (user && !user.isAnonymous) {
            // Se está na tela de definição de senha do convite, aguardar antes de continuar
            if (_invitePasswordPending) return;

            // CHECAGEM DE PERSISTÊNCIA HÍBRIDA (Fast-track Login)
            const ctxState = localStorage.getItem('contextSettings');
            const sessionValid = validateSessionOnRefresh();

            if (ctxState && sessionValid) {
                try {
                    const parsedCtx = JSON.parse(ctxState);
                    // Restaurar variaveis mestre base do Context Modal Finalize
                    state.selectedPortal = parsedCtx.portal;
                    state.activePortal = parsedCtx.activePortal;
                    state.strictAnonymization = parsedCtx.strictAnonymization || false;
                    state.establishmentId = parsedCtx.institutionId;

                    window._ctxUser = user;
                    // CRÍTICO: state.user deve ser populado antes de qualquer
                    // chamada a render() (que verifica !state.user como guarda).
                    // No caminho normal, handleUserLogin() faz isso; no fast-track
                    // precisamos fazer aqui manualmente.
                    state.user = user;

                    // Bypass direct to Finalize step bypassing the UI modals
                    window.updateSplashStatus("Verificando sessão...");

                    // ── Túnel Privado: httpsCallable envia o ID Token automaticamente.
                    // O Firebase valida o token ANTES de executar a Cloud Function.
                    // Sem token válido = 401 automático. Sem CORS manual = SDK resolve.
                    window.updateSplashStatus("Carregando chave de segurança...");
                    try {
                        const getUnitSecretFn = httpsCallable(functions, 'getUnitSecret');
                        const result = await getUnitSecretFn({ unitId: parsedCtx.institutionId });
                        window._unitEncryptionKey = result.data?.secret || null;
                    } catch (e) {
                        window._unitEncryptionKey = null;
                        console.warn('[QR Security] Chave de unidade não disponível (cache flow):', e.message);
                        window.updateSplashStatus('Aviso: chave de criptografia indisponível.', true);
                    }

                    if (!window._unitEncryptionKey && false) { // Removido o bloqueio restrito no cache flow
                        window.updateSplashStatus('Chave de segurança não encontrada. Contate o suporte.', true);
                        setTimeout(() => { window.hideSplashScreen(); handleUserLogin(user); }, 2000);
                        return;
                    }

                    window.updateSplashStatus("Carregando configurações...");
                    await _loadInstitutionConfig(parsedCtx.institutionId);
                    window.updateSplashStatus("Carregando permissões...");
                    await _loadUserPermissions(user, parsedCtx.institutionId);

                    // Restaurar contexto completo (salas, cargo, função) que o caminho
                    // normal obtém via wizard de login. Sem isso, state.triageRooms,
                    // state.doctorRooms, state.radiologyRooms ficam undefined e o
                    // sistema não carrega os locais após o reload do version checker.
                    state.currentEnvironment = parsedCtx;
                    // Sincronizar seleção de sala para _resolveCallRoom (chamados TV)
                    if (parsedCtx.roomId) {
                        window._ctxSelectedRoom = { id: parsedCtx.roomId, name: parsedCtx.roomName || parsedCtx.roomId };
                    }
                    if (parsedCtx.roleId) {
                        window._ctxSelectedRole = { id: parsedCtx.roleId, name: parsedCtx.roleName || parsedCtx.roleId };
                    }
                    // Recarregar listas de salas do Firestore (triageRooms, doctorRooms, etc.)
                    window.updateSplashStatus("Carregando locais...");
                    try { await _ctxLoadRooms(parsedCtx.institutionId); } catch (_) { /* não bloqueia */ }

                    window.updateSplashStatus("Iniciando sistema...");
                    await _completeLogin(user);

                } catch (e) {
                    console.warn("Falha no cache contextual. Reset para modal login", e);
                    window.updateSplashStatus("Credenciais inválidas. Redirecionando...", true);
                    setTimeout(() => {
                        window.hideSplashScreen();
                        localStorage.removeItem('contextSettings');
                        handleUserLogin(user);
                    }, 1500);
                }
            } else {
                // Remove caches lixo se session n eh valida mais
                localStorage.removeItem('contextSettings');
                window.hideSplashScreen();
                await handleUserLogin(user);
            }
        } else {
            // Sem sessão: verificar se há token de convite pendente
            window.hideSplashScreen();
            if (_inviteToken) {
                handleInviteAcceptance(_inviteToken);
                return;
            }
            handleUserLogout(user);
        }
    });
}

// --- LÓGICA DE LOGIN/LOGOUT ---

// ─── Portal Card Labels & Badge Classes ───────────────────────────────────────
const PORTAL_LABELS = { admin: 'Administração', hospital: 'Hospital / Clínica', panel: 'Painel / TV', billing: 'Faturamento' };
const PORTAL_BADGE_CLASSES = { admin: 'bg-blue-500/15 text-blue-300 border border-blue-500/30', hospital: 'bg-rose-500/15 text-rose-300 border border-rose-500/30', panel: 'bg-slate-400/15 text-slate-200 border border-slate-400/30', billing: 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30' };


// Cancela o processo de login/contexto e faz logout (funciona em qualquer etapa)
window.ctxCancelAndLogout = async function () {
    globalLogout();
};

// ─── Invite Acceptance Flow ────────────────────────────────────────────────────

async function handleInviteAcceptance(token) {
    // Garantir que o auth-container está visível e mostrar o painel de convite
    const authContainer = document.getElementById('auth-container');
    if (authContainer) authContainer.classList.remove('hidden');
    document.getElementById('portal-cards-grid')?.classList.add('hidden');
    document.getElementById('login-panel')?.classList.add('hidden');
    const invitePanel = document.getElementById('invite-panel');
    if (invitePanel) invitePanel.classList.remove('hidden');

    try {
        const acceptFn = httpsCallable(functions, 'acceptInvite');
        const result = await acceptFn({ token });
        const { customToken, email } = result.data;

        // Atualizar label com email do usuário
        const label = document.getElementById('invite-institution-label');
        if (label) label.textContent = `Bem-vindo(a)! Acesso para: ${email}`;

        // Sign in com custom token — ativar flag ANTES para bloquear onAuthStateChanged
        _invitePasswordPending = true;
        await signInWithCustomToken(auth, customToken);

        // Mostrar formulário de senha
        document.getElementById('invite-loading')?.classList.add('hidden');
        document.getElementById('invite-form-section')?.classList.remove('hidden');
        document.getElementById('invite-password')?.focus();

    } catch (err) {
        console.error('Erro ao aceitar convite:', err);
        document.getElementById('invite-loading')?.classList.add('hidden');
        document.getElementById('invite-error-section')?.classList.remove('hidden');
        const msg = document.getElementById('invite-error-msg');
        if (msg) {
            if (err.message?.includes('expired') || err.code === 'functions/deadline-exceeded')
                msg.textContent = 'Este convite expirou. Solicite um novo ao administrador.';
            else if (err.message?.includes('used') || err.code === 'functions/failed-precondition')
                msg.textContent = 'Este convite já foi utilizado. Faça login normalmente.';
            else
                msg.textContent = 'Link inválido ou expirado. Solicite um novo convite.';
        }
    }
}

window.submitInvitePassword = async function () {
    const pwd = document.getElementById('invite-password')?.value?.trim() || '';
    const conf = document.getElementById('invite-password-confirm')?.value?.trim() || '';

    if (pwd !== conf) { Toast.error('As senhas não coincidem.'); return; }
    if (pwd.length < 8) { Toast.error('A senha deve ter no mínimo 8 caracteres.'); return; }

    const btn = document.querySelector('#invite-form-section button');
    if (btn) { btn.disabled = true; btn.textContent = 'Aguarde...'; }

    try {
        await updatePassword(auth.currentUser, pwd);
        Toast.success('Senha definida! Bem-vindo ao sistema.');

        // Liberar flag e ocultar painel — onAuthStateChanged já não bloqueará mais
        _invitePasswordPending = false;
        document.getElementById('invite-panel')?.classList.add('hidden');

        // Disparar manualmente o fluxo de login
        await handleUserLogin(auth.currentUser);

    } catch (err) {
        Toast.error('Erro ao definir senha: ' + err.message);
        if (btn) { btn.disabled = false; btn.textContent = 'Definir Senha e Entrar'; }
    }
};

// ─── Chave de criptografia da unidade (em memória, nunca persistida) ──────────
// Populada via Cloud Function getUnitSecret após login bem-sucedido.
// Nunca armazenada em localStorage/sessionStorage — vive apenas neste closure.
let _unitEncryptionKey = null;

// Expor em window para que securityModule.js possa purgar/restaurar de fora do closure
Object.defineProperty(window, '_unitEncryptionKey', {
    get: () => _unitEncryptionKey,
    set: (v) => { _unitEncryptionKey = v; }
});

// Chamado pelo securityModule ao bloquear a tela → expurga a chave da RAM imediatamente
window.purgeUnitEncryptionKey = function () {
    _unitEncryptionKey = null;
    console.info('[Security] Chave de criptografia expurgada da memória.');
};

// Chamado pelo securityModule após PIN correto → reconecta a chave via Cloud Function
window.requestUnitSecretReauth = async function () {
    const instId = state.establishmentId ||
        (JSON.parse(localStorage.getItem('contextSettings') || '{}').institutionId);
    if (!instId) throw new Error('institutionId indisponível para reauth');
    const fn = httpsCallable(functions, 'getUnitSecret');
    const result = await fn({ unitId: instId });
    // Campo `secret` retornado pela Callable Function — armazenado apenas em variável volátil
    _unitEncryptionKey = result.data?.secret || null;
    console.info('[Security] Chave de criptografia restaurada após autenticação PIN.');
};

// ─── Context Modal State ───────────────────────────────────────────────────────
let _ctxUser = null;
let _ctxStep = 1;
let _ctxInstitutions = []; // [{id, name, logoUrl}]
let _ctxRolesData = [];    // [{id, name, acronym}]
let _ctxRooms = [];        // [{id, name}]
let _ctxSelectedInstitution = null;
let _ctxSelectedRole = null;
let _ctxSelectedRoom = null;
let _ctxFunctions = [];
let _ctxSelectedFunction = null;

// ─── handleUserLogin ───────────────────────────────────────────────────────────
async function handleUserLogin(user) {
    // Portal Prescrição (médico, sem unidade): não há instituição para escolher, a página própria cuida do resto
    if (state.activePortal === 'PRESCRIPTION') {
        window.location.href = 'prescricao.html';
        return;
    }
    state.user = user;
    _ctxUser = user;

    // Persistir nome do utilizador para Lock Screen (non-sensitive, localStorage)
    const displayName = user.displayName || user.email || 'Usuário';
    sessionStorage.setItem('userName', displayName);
    localStorage.setItem('userName', displayName);

    try {
        const profileRef = doc(db, 'user_profiles', user.uid);
        // Carrega profile e preferências em paralelo (preferências não bloqueiam o resto do login)
        const [profileSnap] = await Promise.all([
            getDoc(profileRef),
            fetchPreferences(user.uid).catch(err => {
                console.warn('[main] Falha ao carregar preferências do usuário:', err?.message);
                return null;
            }),
        ]);

        let institutionIds = [];

        if (!profileSnap.exists()) {
            // Fallback legado
            const oldSnap = await getDoc(doc(db, 'users', user.uid));
            if (oldSnap.exists() && oldSnap.data().instituicao) {
                institutionIds = [oldSnap.data().instituicao];
            }
        } else {
            const data = profileSnap.data();
            state.isSuperAdmin = data.isSuperAdmin === true;
            institutionIds = data.institutions || (data.activeInstitutionId ? [data.activeInstitutionId] : []);
        }

        if (institutionIds.length === 0) {
            if (state.isSuperAdmin) {
                // SA sem instituição vinculada → vai direto para sa_home
                window.location.href = '/sa_home.html';
                return;
            }
            Toast.error('Sua conta não possui uma instituição vinculada. Contate o Suporte.');
            await signOut(auth);
            return;
        }

        // Buscar nomes das instituições em paralelo
        _ctxInstitutions = await Promise.all(institutionIds.map(async (id) => {
            try {
                const snap = await getDoc(doc(db, 'institutions', id));
                if (snap.exists()) {
                    const d = snap.data();
                    return { id, name: d.name || id, logoUrl: d.logoUrl || d.logo1_url || null, status: d.status };
                }
                return { id, name: id, logoUrl: null };
            } catch { return { id, name: id, logoUrl: null }; }
        }));

        // Filtrar apenas instituições ativas (excluir ARCHIVED)
        _ctxInstitutions = _ctxInstitutions.filter(i => i.status !== 'ARCHIVED');

        if (_ctxInstitutions.length === 0) {
            Toast.error('Nenhuma instituição ativa vinculada. Contate o Suporte.');
            await signOut(auth);
            return;
        }

        // Esconder painel de login e mostrar modal de contexto
        document.getElementById('login-panel')?.classList.add('hidden');
        _ctxShowContextModal();

    } catch (error) {
        console.error("Erro setup inicial:", error);
        Toast.error('Erro ao carregar dados do usuário.');
        await signOut(auth);
    }
}

// ─── handleForgotPassword ──────────────────────────────────────────────────────
async function handleForgotPassword() {
    const email = document.getElementById('forgot-email')?.value?.trim();
    const feedback = document.getElementById('forgot-feedback');
    const btn = document.getElementById('forgot-submit-btn');

    if (!email) {
        feedback.textContent = 'Informe um endereço de email.';
        feedback.className = 'text-sm text-center text-red-500';
        feedback.classList.remove('hidden');
        return;
    }

    btn.disabled = true;
    btn.textContent = 'Enviando...';

    try {
        await sendPasswordResetEmail(auth, email);
        feedback.textContent = 'Link enviado! Verifique sua caixa de entrada (e o spam).';
        feedback.className = 'text-sm text-center text-emerald-600 font-medium';
        feedback.classList.remove('hidden');
        btn.classList.add('hidden');
    } catch (err) {
        const msg = err.code === 'auth/user-not-found'
            ? 'Nenhuma conta encontrada com esse email.'
            : 'Não foi possível enviar o email. Tente novamente.';
        feedback.textContent = msg;
        feedback.className = 'text-sm text-center text-red-500';
        feedback.classList.remove('hidden');
        btn.disabled = false;
        btn.textContent = 'Enviar link de recuperação';
    }
}

// ─── Context Modal — Exibição e Navegação ─────────────────────────────────────
function _ctxShowContextModal() {
    _ctxStep = 1;
    _ctxSelectedInstitution = _ctxInstitutions.length === 1 ? _ctxInstitutions[0] : null;
    _ctxSelectedRole = null;
    _ctxSelectedRoom = null;
    _ctxSelectedFunction = null;

    const hasStep3 = (state.selectedPortal === 'hospital' || state.selectedPortal === 'panel');

    // Stepper visibility
    document.getElementById('ctx-step3-indicator').classList.toggle('hidden', !hasStep3);
    document.getElementById('ctx-line-2').classList.toggle('hidden', !hasStep3);
    document.getElementById('ctx-step4-indicator').classList.toggle('hidden', !hasStep3);
    document.getElementById('ctx-line-3').classList.toggle('hidden', !hasStep3);

    // Portal badge in modal — usa PORTAL_CONFIG se activePortal estiver definido
    const ctxBadge = document.getElementById('ctx-portal-badge');
    const _activeCfg = state.activePortal ? PORTAL_CONFIG[state.activePortal] : null;
    ctxBadge.textContent = _activeCfg?.label || PORTAL_LABELS[state.selectedPortal] || '';
    ctxBadge.className = `text-xs font-bold px-3 py-1 rounded-full flex-shrink-0 ${PORTAL_BADGE_CLASSES[state.selectedPortal] || ''}`;

    _ctxRenderStep(1);
    document.getElementById('context-modal').classList.remove('hidden');
    document.getElementById('context-modal').classList.add('flex');
}

function _ctxRenderStep(step) {
    _ctxStep = step;

    // Show/hide panels
    ['ctx-step1', 'ctx-step2', 'ctx-step3', 'ctx-step4'].forEach((id, i) => {
        document.getElementById(id)?.classList.toggle('hidden', i + 1 !== step);
    });

    // Stepper dots & labels
    const labels = ['Unidade', 'Cargo', 'Lotação', 'Função'];
    [1, 2, 3, 4].forEach(n => {
        const dot = document.getElementById(`ctx-dot-${n}`);
        const lbl = document.getElementById(`ctx-label-${n}`);
        if (!dot || !lbl) return;
        dot.classList.toggle('active', n <= step);
        lbl.className = `text-[10px] font-bold uppercase tracking-wide ${n <= step ? 'text-blue-400' : 'text-slate-600'}`;
    });

    // Back button
    const backBtn = document.getElementById('ctx-back-btn');
    backBtn.classList.toggle('hidden', step === 1);

    // Next button label
    const nextBtn = document.getElementById('ctx-next-btn');
    const hasStep3 = (state.selectedPortal === 'hospital' || state.selectedPortal === 'panel');
    const isLastStep = (step === 2 && !hasStep3) || step === 4;
    nextBtn.textContent = isLastStep ? '✓ Entrar no Sistema' : 'Próximo →';

    // Populate content
    if (step === 1) _ctxRenderInstitutions();
    if (step === 2) _ctxRenderRoles();
    if (step === 3) _ctxRenderRooms();
    if (step === 4) _ctxRenderFunctions();

    // Enable/disable next based on selection
    _ctxUpdateNextBtn();
}

function _ctxUpdateNextBtn() {
    const nextBtn = document.getElementById('ctx-next-btn');
    let enabled = false;
    if (_ctxStep === 1) enabled = !!_ctxSelectedInstitution;
    if (_ctxStep === 2) enabled = !!_ctxSelectedRole;
    if (_ctxStep === 3) enabled = !!_ctxSelectedRoom;
    if (_ctxStep === 4) enabled = !!_ctxSelectedFunction;
    nextBtn.disabled = !enabled;
}

function _ctxRenderInstitutions() {
    const list = document.getElementById('ctx-institutions-list');
    list.innerHTML = _ctxInstitutions.map(inst => `
        <button onclick="_ctxSelectInstitution('${inst.id}')"
            class="ctx-item-btn w-full flex items-center gap-3 p-3 rounded-xl border transition-all text-left
                   ${_ctxSelectedInstitution?.id === inst.id ? 'border-indigo-500 bg-indigo-50 shadow-sm' : 'border-slate-200 bg-white hover:border-indigo-300 hover:bg-slate-50'}"
            data-inst-id="${inst.id}">
            <div class="w-10 h-10 rounded-xl flex-shrink-0 bg-slate-100 border border-slate-200 flex items-center justify-center overflow-hidden">
                ${inst.logoUrl ? `<img src="${inst.logoUrl}" class="w-full h-full object-contain" onerror="this.parentElement.innerHTML='🏥'">` : '<span class="text-lg">🏥</span>'}
            </div>
            <div class="flex-1 min-w-0">
                <div class="text-sm font-bold text-slate-800 truncate">${inst.name}</div>
                <div class="text-[10px] text-slate-500 font-mono">${inst.id.substring(0, 12)}…</div>
            </div>
            ${_ctxSelectedInstitution?.id === inst.id ? '<div class="w-5 h-5 rounded-full bg-indigo-500 flex items-center justify-center flex-shrink-0"><span class="text-white text-xs">✓</span></div>' : ''}
        </button>
    `).join('');
}

window._ctxSelectInstitution = function (id) {
    _ctxSelectedInstitution = _ctxInstitutions.find(i => i.id === id) || null;
    _ctxRenderInstitutions();
    _ctxUpdateNextBtn();
};

function _ctxRenderRoles() {
    const list = document.getElementById('ctx-roles-list');
    if (_ctxRolesData.length === 0) {
        list.innerHTML = '<p class="text-slate-500 text-sm text-center py-4">Nenhum cargo cadastrado nesta instituição.</p>';
        return;
    }
    list.innerHTML = _ctxRolesData.map(role => `
        <button onclick="_ctxSelectRole('${role.id}')"
            class="ctx-item-btn w-full flex items-center gap-3 p-3 rounded-xl border transition-all text-left
                   ${_ctxSelectedRole?.id === role.id ? 'border-indigo-500 bg-indigo-50 shadow-sm' : 'border-slate-200 bg-white hover:border-indigo-300 hover:bg-slate-50'}"
            data-role-id="${role.id}">
            <div class="w-9 h-9 rounded-lg flex-shrink-0 bg-indigo-50 border border-indigo-100 flex items-center justify-center text-indigo-600 text-sm font-bold">
                ${(role.acronym || role.name || '?').substring(0, 3).toUpperCase()}
            </div>
            <div class="flex-1">
                <div class="text-sm font-bold text-slate-800">${role.name}</div>
                ${role.cbo ? `<div class="text-[10px] text-slate-500">CBO ${role.cbo}</div>` : ''}
            </div>
            ${_ctxSelectedRole?.id === role.id ? '<div class="w-5 h-5 rounded-full bg-indigo-500 flex items-center justify-center flex-shrink-0"><span class="text-white text-xs">✓</span></div>' : ''}
        </button>
    `).join('');
}

window._ctxSelectRole = function (id) {
    _ctxSelectedRole = _ctxRolesData.find(r => r.id === id) || null;
    _ctxRenderRoles();
    _ctxUpdateNextBtn();
};

function _ctxRenderRooms() {
    const list = document.getElementById('ctx-rooms-list');
    // Mostra qual instituição está sendo exibida (evita confusão em usuários com múltiplos vínculos)
    const instHeader = _ctxSelectedInstitution?.name
        ? `<p class="text-xs text-slate-400 text-center mb-2 pb-2 border-b border-slate-100">
               🏥 Ambientes de <strong class="text-slate-600">${_ctxSelectedInstitution.name}</strong>
           </p>`
        : '';
    if (_ctxRooms.length === 0) {
        list.innerHTML = '<p class="text-slate-500 text-sm text-center py-4">Nenhum ambiente cadastrado. Você ainda poderá entrar no sistema.</p>';
        // Allow proceed without room
        if (!_ctxSelectedRoom) _ctxSelectedRoom = { id: null, name: '' };
        _ctxUpdateNextBtn();
        return;
    }
    list.innerHTML = instHeader + _ctxRooms.map(room => `
        <button onclick="_ctxSelectRoom('${room.id}')"
            class="ctx-item-btn w-full flex items-center gap-3 p-3 rounded-xl border transition-all text-left
                   ${_ctxSelectedRoom?.id === room.id ? 'border-emerald-500 bg-emerald-50 shadow-sm' : 'border-slate-200 bg-white hover:border-emerald-300 hover:bg-slate-50'}"
            data-room-id="${room.id}">
            <div class="w-9 h-9 rounded-lg flex-shrink-0 bg-emerald-50 border border-emerald-100 flex items-center justify-center text-emerald-600">
                <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke-width="1.5" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" d="M3.75 21h16.5M4.5 3h15M5.25 3v18m13.5-18v18M9 6.75h1.5m-1.5 3h1.5m-1.5 3h1.5m3-6H15m-1.5 3H15m-1.5 3H15M9 21v-3.375c0-.621.504-1.125 1.125-1.125h3.75c.621 0 1.125.504 1.125 1.125V21"/></svg>
            </div>
            <div class="flex-1">
                <div class="text-sm font-bold text-slate-800">${room.name}</div>
                ${room.typeLabel ? `<div class="text-[10px] text-slate-500">${room.typeLabel}</div>` : ''}
            </div>
            ${_ctxSelectedRoom?.id === room.id ? '<div class="w-5 h-5 rounded-full bg-emerald-500 flex items-center justify-center flex-shrink-0"><span class="text-white text-xs">✓</span></div>' : ''}
        </button>
    `).join('');
}

window._ctxSelectRoom = function (id) {
    _ctxSelectedRoom = _ctxRooms.find(r => r.id === id) || null;
    _ctxRenderRooms();
    _ctxUpdateNextBtn();
};

window.ctxGoBack = function () {
    if (_ctxStep > 1) _ctxRenderStep(_ctxStep - 1);
};

// Filtra os cargos disponíveis no Step 2 com base no portal activo (PORTAL_CONFIG)
function _ctxFilterRolesByPortal(roles, activePortal) {
    if (!activePortal) return roles;
    const cfg = PORTAL_CONFIG[activePortal];
    if (!cfg) return roles;
    const filtered = roles.filter(role => {
        const n = _normalizeRoleName(role.name);
        return cfg.roles.some(r => n.includes(r) || r.includes(n));
    });
    return filtered.length > 0 ? filtered : roles; // fallback seguro
}

window.ctxGoNext = async function () {
    const hasStep3 = (state.selectedPortal === 'hospital' || state.selectedPortal === 'panel');
    const nextBtn = document.getElementById('ctx-next-btn');

    if (_ctxStep === 1) {
        // Load roles for chosen institution
        nextBtn.disabled = true;
        nextBtn.textContent = 'Carregando…';
        try {
            await _ctxLoadRoles(_ctxSelectedInstitution.id);

            // Filtrar cargos pelo portal activo
            _ctxRolesData = _ctxFilterRolesByPortal(_ctxRolesData, state.activePortal);
            if (_ctxRolesData.length === 1) _ctxSelectedRole = _ctxRolesData[0];

            // Auto-avançar se houver apenas 1 cargo, nenhum cargo, ou se for Admin (ADM/admin/SYS_ADMIN)
            const adminRoles = ['ADM', 'admin', 'ADMIN.', 'SYS_ADMIN'];
            const containsAdmin = _ctxRolesData.some(r => adminRoles.includes(r.id));

            if (_ctxRolesData.length === 0 || containsAdmin) {
                // Se o usuário já tiver um papel pré-definido (ex: __no_role__), mantemos.
                // Caso contrário, escolhemos o adm ou o único disponível
                if (!_ctxSelectedRole) {
                    _ctxSelectedRole = containsAdmin
                        ? (_ctxRolesData.find(r => adminRoles.includes(r.id)) || _ctxRolesData[0])
                        : _ctxRolesData[0];
                }

                if (!hasStep3) {
                    await _ctxFinalize();
                } else {
                    nextBtn.disabled = true;
                    await _ctxLoadRooms(_ctxSelectedInstitution.id);
                    _ctxRenderStep(3);
                }
                return;
            }

            _ctxRenderStep(2);
        } catch (e) {
            Toast.error('Erro ao carregar cargos.');
            nextBtn.disabled = false;
            nextBtn.textContent = 'Próximo →';
        }
    } else if (_ctxStep === 2) {
        if (!hasStep3) {
            await _ctxFinalize();
        } else {
            nextBtn.disabled = true;
            nextBtn.textContent = 'Carregando…';
            try {
                await _ctxLoadRooms(_ctxSelectedInstitution.id);
                _ctxRenderStep(3);
            } catch (e) {
                Toast.error('Erro ao carregar ambientes.');
                nextBtn.disabled = false;
                nextBtn.textContent = 'Próximo →';
            }
        }
    } else if (_ctxStep === 3) {
        nextBtn.disabled = true;
        nextBtn.textContent = 'Carregando…';
        try {
            await _ctxLoadFunctions(_ctxSelectedInstitution.id, _ctxSelectedRole?.id);
            _ctxRenderStep(4);
        } catch (e) {
            Toast.error('Erro ao carregar funções.');
            nextBtn.disabled = false;
            nextBtn.textContent = 'Próximo →';
        }
    } else if (_ctxStep === 4) {
        await _ctxFinalize();
    }
};

async function _ctxLoadRoles(institutionId) {
    // 1. Busca os IDs dos cargos que o usuário tem na instituição
    const instUserSnap = await getDoc(doc(db, `institutions/${institutionId}/users`, _ctxUser.uid));
    const userRolesIDs = instUserSnap.exists() ? (instUserSnap.data().roles || []) : [];

    if (userRolesIDs.length === 0) {
        _ctxRolesData = [];
        _ctxSelectedRole = { id: '__no_role__', name: 'Sem cargo definido', cbo: null, acronym: '' };
        return;
    }

    // 2. Busca o dicionário global de cargos (app_roles)
    const rolesSnap = await getDocs(collection(db, 'app_roles'));
    _ctxRolesData = [];

    rolesSnap.forEach(d => {
        const roleId = d.id;
        const roleData = d.data();

        // Verifica se o ID ou acronym deste cargo está no array de cargos do usuário
        const roleSlug = roleData.acronym || roleId;
        if (userRolesIDs.includes(roleId) || userRolesIDs.includes(roleSlug)) {
            _ctxRolesData.push({
                id: roleId,
                // Prioriza o 'name' salvo na coleção app_roles. Se falhar, usa o ID.
                name: roleData.name || roleId,
                cbo: roleData.cbo || null,
                acronym: roleData.acronym || ''
            });
        }
    });

    // Pré-selecionar se houver apenas 1
    if (_ctxRolesData.length === 1) {
        _ctxSelectedRole = _ctxRolesData[0];
    }
}

async function _ctxLoadRooms(institutionId) {
    const q = query(collection(db, 'hospital_locations'),
        where('institution_id', '==', institutionId),
        orderBy('position'));
    const snap = await getDocs(q);
    // Filtro defensivo: garante que apenas ambientes desta instituição apareçam,
    // corrigindo possíveis inconsistências de institution_id no Firestore.
    const locs = snap.docs.map(d => ({ id: d.id, ...d.data() }))
        .filter(l => l.institution_id === institutionId);

    // Permissão por cargo: se allowed_roles estiver preenchido, apenas esses cargos têm acesso.
    // allowed_roles vazio (ou ausente) = todos os cargos têm permissão.
    const _selectedRoleId = _ctxSelectedRole?.id;
    const _roleAllowed = (l) => {
        if (!l.allowed_roles?.length) return true;
        return _selectedRoleId && l.allowed_roles.includes(_selectedRoleId);
    };

    if (state.selectedPortal === 'hospital') {
        // Salas de atendimento clínico — filtra is_attendance + permissão de cargo
        _ctxRooms = locs.filter(l => l.is_attendance === true && l.status !== 'INACTIVE' && _roleAllowed(l));
    } else {
        // Panel: qualquer setor ativo — também respeita permissão de cargo
        _ctxRooms = locs.filter(l => l.status !== 'INACTIVE' && _roleAllowed(l));
    }

    _ctxRooms = _ctxRooms.map(l => ({ id: l.id, name: l.name || l.id, typeLabel: l.type_code || '' }));
    if (_ctxRooms.length === 1) _ctxSelectedRoom = _ctxRooms[0];

    // Listas tipo-específicas para os selects dos módulos (independem do filtro de login)
    const _allActive = locs.filter(l => l.status !== 'INACTIVE');
    state.receptionRooms = _allActive
        .filter(l => l.type_code === 'RECEPTION' && l.is_attendance)
        .map(l => ({ id: l.id, name: l.name || l.id }));
    state.triageRooms = _allActive
        .filter(l => l.type_code === 'TRIAGE' && l.is_attendance)
        .map(l => ({ id: l.id, name: l.name || l.id }));
    state.doctorRooms = _allActive
        .filter(l => l.type_code === 'CONSULTATION')
        .map(l => ({ id: l.id, name: l.name || l.id }));
    state.radiologyRooms = _allActive
        .filter(l => l.type_code === 'RADIOLOGY')
        .map(l => ({ id: l.id, name: l.name || l.id }));

    // Painel Radiologia exige uma sala configurável: se a instituição não tem
    // nenhum ambiente RADIOLOGY habilitado, cria automaticamente um padrão
    // "Sala de Radiologia" para não deixar o painel sem opção de sala.
    if (state.radiologyRooms.length === 0) {
        try {
            const ref = await addDoc(collection(db, 'hospital_locations'), {
                institution_id: institutionId,
                name:           'Sala de Radiologia',
                type_code:      'RADIOLOGY',
                status:         'ACTIVE',
                parent_id:      null,
                position:       100,
                is_attendance:  false,
                is_bed:         false,
                has_stock:      false,
                allowed_roles:  [],
                createdAt:      serverTimestamp(),
                updatedAt:      serverTimestamp(),
            });
            state.radiologyRooms = [{ id: ref.id, name: 'Sala de Radiologia' }];
        } catch (e) {
            console.warn('[_ctxLoadRooms] Falha ao criar sala de radiologia padrão:', e);
        }
    }
}

async function _ctxLoadFunctions(instId, roleId) {
    // Tenta Firestore primeiro
    try {
        const q = query(
            collection(db, 'hospital_functions'),
            where('institution_id', '==', instId),
            where('role_id', '==', roleId)
        );
        const snap = await getDocs(q);
        const firestoreFns = snap.docs
            .map(d => ({ id: d.id, ...d.data() }))
            .filter(f => f.status !== 'INACTIVE');
        if (firestoreFns.length > 0) {
            _ctxFunctions = firestoreFns.map(f => ({ id: f.id, name: f.name }));
            return;
        }
    } catch (_) { /* cai no estático */ }

    // Mapeamento estático por nome/id do cargo
    const rn = (_ctxSelectedRole?.name || '').toLowerCase();
    const ri = (roleId || '').toLowerCase();
    const is = (k) => rn.includes(k) || ri.includes(k);

    if (is('méd') || is('med')) {
        _ctxFunctions = [
            { id: 'f_med_1', name: 'Atendimento Clínico' },
            { id: 'f_med_2', name: 'Sala Vermelha / Emergência' },
            { id: 'f_med_3', name: 'Pequenas Cirurgias' },
            { id: 'f_med_4', name: 'Ultrassonografia / Imagem' },
            { id: 'f_med_5', name: 'Médico Diarista / Evolução' },
            { id: 'f_med_6', name: 'Parecerista / Interconsulta' },
        ];
    } else if (is('enfermeiro') || is('enf')) {
        _ctxFunctions = [
            { id: 'f_enf_1', name: 'Triagem / Classificação de Risco' },
            { id: 'f_enf_2', name: 'Atendimento / Evolução' },
            { id: 'f_enf_3', name: 'Gestão de Leitos / Regulação (NIR)' },
            { id: 'f_enf_4', name: 'CCIH / Supervisão' },
            { id: 'f_enf_5', name: 'Sala de Parada / Emergência' },
        ];
    } else if (is('técnico') || is('tecnico') || is('tec')) {
        _ctxFunctions = [
            { id: 'f_tec_1', name: 'Medicação e Observação' },
            { id: 'f_tec_2', name: 'Sinais Vitais' },
            { id: 'f_tec_3', name: 'Sala de Curativos' },
            { id: 'f_tec_4', name: 'Posto de Enfermagem (Internamento)' },
            { id: 'f_tec_5', name: 'Coleta de Laboratório' },
        ];
    } else if (is('recep') || is('atend') || is('adm') || is('admin')) {
        _ctxFunctions = [
            { id: 'f_rec_1', name: 'Acolhimento / Fichas (Padrão)' },
            { id: 'f_rec_2', name: 'Internamento / Admissão' },
            { id: 'f_rec_3', name: 'SAME (Arquivo Médico)' },
            { id: 'f_rec_4', name: 'Faturamento / Faturamento SUS' },
        ];
    } else if (is('farm')) {
        _ctxFunctions = [
            { id: 'f_far_1', name: 'Dispensação Ambulatorial (Padrão)' },
            { id: 'f_far_2', name: 'Farmácia Satélite / Internamento' },
            { id: 'f_far_3', name: 'Controle de Estoque / Almoxarifado' },
            { id: 'f_far_4', name: 'Farmácia Clínica' },
        ];
    } else {
        _ctxFunctions = [{ id: 'f_default', name: 'Atendimento Padrão' }];
    }
}

function _ctxRenderFunctions() {
    const list = document.getElementById('ctx-functions-list');
    list.innerHTML = _ctxFunctions.map(fn => `
        <button onclick="window._ctxSelectFunction('${fn.id}')"
            class="ctx-item-btn w-full flex items-center gap-3 p-3 rounded-xl border transition-all text-left
                   ${_ctxSelectedFunction?.id === fn.id ? 'border-violet-500 bg-violet-50 shadow-sm' : 'border-slate-200 bg-white hover:border-violet-300 hover:bg-slate-50'}">
            <div class="w-9 h-9 rounded-lg flex-shrink-0 bg-violet-50 border border-violet-100 flex items-center justify-center text-violet-600">
                <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke-width="1.5" stroke="currentColor">
                    <path stroke-linecap="round" stroke-linejoin="round" d="M9.568 3H5.25A2.25 2.25 0 0 0 3 5.25v4.318c0 .597.237 1.17.659 1.591l9.581 9.581c.699.699 1.78.872 2.607.33a18.095 18.095 0 0 0 5.223-5.223c.542-.827.369-1.908-.33-2.607L11.16 3.66A2.25 2.25 0 0 0 9.568 3Z"/>
                    <path stroke-linecap="round" stroke-linejoin="round" d="M6 6h.008v.008H6V6Z"/>
                </svg>
            </div>
            <div class="flex-1"><div class="text-sm font-bold text-slate-800">${fn.name}</div></div>
            ${_ctxSelectedFunction?.id === fn.id ? '<div class="w-5 h-5 rounded-full bg-violet-500 flex items-center justify-center flex-shrink-0"><span class="text-white text-xs">✓</span></div>' : ''}
        </button>
    `).join('');
}

window._ctxSelectFunction = function (id) {
    _ctxSelectedFunction = _ctxFunctions.find(f => f.id === id) || null;
    _ctxRenderFunctions();
    _ctxUpdateNextBtn();
};

async function _ctxFinalize() {
    const nextBtn = document.getElementById('ctx-next-btn');
    nextBtn.disabled = true;
    nextBtn.textContent = 'Entrando…';

    try {
        const instId = _ctxSelectedInstitution.id;
        const instName = _ctxSelectedInstitution.name;
        const roleId = _ctxSelectedRole?.id !== '__no_role__' ? _ctxSelectedRole?.id : null;
        const roleName = _ctxSelectedRole?.name || '';
        const roomId = _ctxSelectedRoom?.id || null;
        const roomName = _ctxSelectedRoom?.name || '';
        const functionId = (_ctxSelectedFunction?.id && _ctxSelectedFunction.id !== '__default__') ? _ctxSelectedFunction.id : null;
        const functionName = _ctxSelectedFunction?.name || '';

        // LGPD: strictAnonymization para Faturamento quando utilizador não é auditor
        if (state.activePortal === 'BILLING') {
            const rn = _normalizeRoleName(_ctxSelectedRole?.name);
            state.strictAnonymization = !rn.includes('auditor');
        } else {
            state.strictAnonymization = false;
        }

        // Persistir contexto
        state.establishmentId = instId;
        state.currentEnvironment = {
            portal: state.selectedPortal,
            activePortal: state.activePortal,
            institutionId: instId,
            institutionName: instName,
            roleId,
            roleName,
            roomId,
            roomName,
            functionId,
            functionName,
            strictAnonymization: state.strictAnonymization,
        };
        localStorage.setItem('contextSettings', JSON.stringify(state.currentEnvironment));
        localStorage.removeItem('lastView');

        // Sincronizar doctorSettings (retrocompatibilidade)
        if (state.selectedPortal === 'hospital' && roomId) {
            const ds = JSON.parse(localStorage.getItem('doctorSettings') || '{}');
            ds.room = roomId;
            localStorage.setItem('doctorSettings', JSON.stringify(ds));
        }

        // Redirecionar para Admin
        if (state.selectedPortal === 'admin') {
            window.location.href = `institution_dashboard.html?id=${instId}`;
            return;
        }

        // Carregar config + RBAC
        window.updateSplashStatus?.('Carregando configurações...');
        await _loadInstitutionConfig(instId);
        window.updateSplashStatus?.('Carregando permissões...');
        await _loadUserPermissions(_ctxUser, instId);

        // ── Túnel Privado: httpsCallable → onCall (getUnitSecret)
        // Buscar chave de criptografia da unidade via Cloud Function (Admin SDK → unit_secrets).
        // Armazenada em closure JS (_unitEncryptionKey) — nunca em localStorage/sessionStorage.
        // O campo retornado é `secret` — armazenado exclusivamente em variável volátil.
        try {
            window.updateSplashStatus?.('Carregando chave de segurança...');
            const getUnitSecretFn = httpsCallable(functions, 'getUnitSecret');
            const result = await getUnitSecretFn({ unitId: instId });
            window._unitEncryptionKey = result.data?.secret || null;
        } catch (e) {
            window._unitEncryptionKey = null;
            console.warn('[QR Security] Chave de unidade não disponível:', e.message);
            // Atualizar splash com erro mas não bloquear — sistema funciona sem QR criptografado
            window.updateSplashStatus?.('Aviso: chave de criptografia indisponível.', true);
        }

        // Estado completamente preenchido (establishmentId, permissions, config) —
        // chamar _completeLogin aqui garante que nenhum serviço (SUS, PrescriptionModal,
        // StatusEngine) é inicializado antes do contexto estar pronto.
        await _completeLogin(_ctxUser);

    } catch (error) {
        console.error("Erro setup inicial:", error);
        Toast.error('Erro ao carregar dados.');
        await signOut(auth);
    }
}

// ─── Preservação de contexto para reload de versão ────────────────────────────

function saveContext() {
    try {
        const ctx = {
            view:      state.currentView || null,
            patientId: state.cadastro?.currentPatientId || null,
            scrollY:   window.scrollY || 0,
        };
        sessionStorage.setItem('_rc', JSON.stringify(ctx));
    } catch (_) { /* sessionStorage indisponível — ignora */ }
}

async function restoreContext() {
    let ctx;
    try {
        const raw = sessionStorage.getItem('_rc');
        if (!raw) return;
        sessionStorage.removeItem('_rc');
        ctx = JSON.parse(raw);
    } catch (_) { return; }

    // Aguarda um tick para o DOM da view estar montado
    await new Promise(r => setTimeout(r, 50));

    if (ctx.view) navigateTo(ctx.view);

    if (ctx.patientId) {
        try {
            // Tenta buscar em cache primeiro
            let patient = state.cadastro.searchResults.find(p => p.id === ctx.patientId);
            if (!patient) {
                // Busca no Firestore (permanent_records keyed by prontuario === patientId)
                const snap = await getDoc(doc(db, `institutions/${state.establishmentId}/permanent_records`, ctx.patientId));
                if (snap.exists()) patient = { id: snap.id, ...snap.data() };
            }
            if (patient) {
                state.cadastro.searchResults = [patient];
                await new Promise(r => setTimeout(r, 100)); // aguarda view renderizar
                displayPatientData(patient.id);
            }
        } catch (e) {
            console.warn('[restoreContext] falha ao reabrir paciente:', e);
        }
    }

    if (ctx.scrollY > 0) {
        requestAnimationFrame(() => window.scrollTo({ top: ctx.scrollY, behavior: 'instant' }));
    }

    Toast.success('Sistema atualizado ✓');
}

// ─── fim preservação de contexto ──────────────────────────────────────────────

// Função interna para completar o login após seleção de portal
async function _completeLogin(user) {
    try {
        applyPermissionsToUI();

        // Fechar modal e exibir app
        document.getElementById('context-modal').classList.add('hidden');
        document.getElementById('context-modal').classList.remove('flex');
        dom.authContainer.classList.add('hidden');
        dom.mainAppContainer.classList.remove('hidden');

        // Determinar view inicial pelo portal
        const portalViews = { panel: 'panel', billing: 'billing', pharmacy: 'pharmacy' };
        const targetView = portalViews[state.selectedPortal] || state.allowedModules?.[0] || 'reception';

        window.susCboList = await SusDataService.getCbos();
        state.prescModal = new PrescriptionModal(state.establishmentId);
        state.prescModal.init();

        navigateTo(targetView);
        setupAllListeners();
        await StatusEngine.loadAllPlugins();
        startClock();
        startWaitTicker();
        restoreSidebarState();
        setupMobileSheet();
        AudioService.setupAutoUnlock();
        if (typeof window.preloadInstitutionLogo === 'function') window.preloadInstitutionLogo();

        // ROUTING SYNC + SECURITY MODULE OQUESTRATION
        initSecurityModule();
        window.syncAppWithURL();
        window.hideSplashScreen();

        // Versionamento: restaura contexto pós-reload e inicia verificador
        await restoreContext();
        initVersionChecker({ onBeforeReload: saveContext });

        // Botão Super Admin — visível apenas para isSuperAdmin
        if (state.isSuperAdmin) {
            const footer = document.querySelector('.sidebar-footer');
            if (footer && !document.getElementById('sa-home-btn')) {
                const btn = document.createElement('a');
                btn.id = 'sa-home-btn';
                btn.href = '/sa_home.html';
                btn.className = 'sidebar-nav-item w-full flex items-center';
                btn.setAttribute('data-tooltip', 'Super Admin');
                btn.innerHTML = `
                    <div class="nav-icon bg-rose-500/20">🛡️</div>
                    <span class="nav-label text-rose-300 font-semibold">Super Admin</span>
                `;
                footer.insertBefore(btn, footer.firstChild);
            }
        }

    } catch (error) {
        console.error("Erro ao finalizar contexto:", error);
        Toast.error('Erro ao inicializar. Tente novamente.');
    }
}

// ─── loadInstitutionConfig: carrega config da instituição ──────────────────────
async function _loadInstitutionConfig(institutionId) {
    const userDoc = await getDoc(doc(db, 'institutions', institutionId));
    let institutionData = {};
    if (userDoc.exists()) {
        institutionData = userDoc.data();
    }

    const configRef = doc(db, `institutions/${institutionId}/configurations/main`);
    const configSnap = await getDoc(configRef);
    if (configSnap.exists()) {
        const configData = configSnap.data();
        state.config = {
            ...defaultConfig,
            ...configData,
            nomeInstituicao: configData.nomeInstituicao || institutionData.name || defaultConfig.nomeInstituicao,
            cnes: institutionData.cnes || configData.cnes || '',
            nomeMantenedora: institutionData.mantenedora || configData.nomeMantenedora || '',
            adminName: institutionData.adminName || configData.adminName || '',
            adminEmail: institutionData.adminEmail || configData.adminEmail || ''
        };
    } else {
        state.config = {
            ...defaultConfig,
            nomeInstituicao: institutionData.name || defaultConfig.nomeInstituicao,
            cnes: institutionData.cnes || '',
            nomeMantenedora: institutionData.mantenedora || '',
            adminName: institutionData.adminName || '',
            adminEmail: institutionData.adminEmail || ''
        };
    }

    // Toggle de PIN por instituição (super-admin). Default: false (unidades sem o campo).
    state.config.require_pin = institutionData.require_pin === true;
    window._requirePin = state.config.require_pin;

    updateHeaderUI();
}

// ─── loadUserPermissions: carrega RBAC do usuário para a instituição ───────────
async function _loadUserPermissions(user, institutionId) {
    state.permissions = {
        module_reception_view: false, module_reception_edit: false,
        module_triage_view: false, module_triage_edit: false,
        module_triage: false, module_medical_record: false,
        module_pharmacy: false, module_admin: false,
        module_inpatient: false, module_hygiene: false,
        module_templates_admin: false, module_templates_edit: false,
        is_sys_admin: false
    };

    const instUserRef = doc(db, `institutions/${institutionId}/users`, user.uid);
    const instUserSnap = await getDoc(instUserRef);

    let userRoles = [];
    if (instUserSnap.exists()) {
        const userData = instUserSnap.data();
        userRoles = userData.roles || [];

        if (userRoles.includes('SYS_ADMIN') || userRoles.includes('ADM') || userRoles.includes('admin')) {
            state.permissions.is_sys_admin = true;
            Object.keys(state.permissions).forEach(k => state.permissions[k] = true);
        }

        if (userData.customFields && typeof userData.customFields === 'object') {
            state.profissional_cbo = userData.customFields['CBO_Especialidade'] ||
                userData.customFields['CBO SUS'] ||
                userData.customFields['cbo_search'] || null;
            if (!state.profissional_cbo) {
                const cboKey = Object.keys(userData.customFields).find(k => k.toLowerCase().includes('cbo'));
                if (cboKey) state.profissional_cbo = userData.customFields[cboKey];
            }
        }
    }

    state.userTitle = '';
    state.userDisplayName = user.displayName || 'Usuário';
    state.allowedModules = [];
    state.userRoleName = '';

    if (userRoles.length > 0 || state.permissions.is_sys_admin) {
        const rolesSnap = await getDocs(collection(db, 'app_roles'));
        rolesSnap.forEach(roleDoc => {
            const roleData = roleDoc.data();
            const roleSlug = roleData.acronym || roleDoc.id;
            if (userRoles.includes(roleDoc.id) || userRoles.includes(roleSlug)) {
                if (!state.permissions.is_sys_admin && roleData.permissions) {
                    Object.keys(roleData.permissions).forEach(permKey => {
                        if (roleData.permissions[permKey] === true) state.permissions[permKey] = true;
                    });
                }
                if (Array.isArray(roleData.allowedModules)) {
                    roleData.allowedModules.forEach(mod => {
                        if (!state.allowedModules.includes(mod)) state.allowedModules.push(mod);
                    });
                }
                const uData = instUserSnap.exists() ? instUserSnap.data() : {};
                if (!state.userTitle) {
                    state.userTitle = (uData.gender === 'F' && roleData.acronym_female)
                        ? roleData.acronym_female + ' '
                        : (roleData.acronym ? roleData.acronym + ' ' : '');
                }
                if (!state.userRoleName) {
                    state.userRoleName = roleData.slug || roleData.name || roleDoc.id || '';
                }
            }
        });
    }

    if (state.permissions.is_sys_admin || state.allowedModules.length === 0) {
        state.allowedModules = null;
    }

    const uData = instUserSnap.exists() ? instUserSnap.data() : {};
    state.userDisplayName = state.userTitle + (uData.fullName || user.displayName || 'Usuário');
}

function applyPermissionsToUI() {
    const p = state.permissions;

    // ── MODE 1: allowedModules whitelist (from role.allowedModules array) ──
    // If the user's role has an allowedModules array, it is the authoritative source.
    const allowedMods = Array.isArray(state.allowedModules) && state.allowedModules.length > 0
        ? state.allowedModules
        : null;

    if (allowedMods) {
        // Filter sidebar items by nav-item-wrapper class (added in layout.js)
        document.querySelectorAll('.nav-item-wrapper[data-view]').forEach(el => {
            const view = el.dataset.view;
            if (!allowedMods.includes(view)) {
                el.classList.add('hidden');
            } else {
                el.classList.remove('hidden');
            }
        });
        // Filter mobile nav
        document.querySelectorAll('#mobile-nav .nav-btn[data-view]').forEach(el => {
            const view = el.dataset.view;
            if (!allowedMods.includes(view)) {
                el.classList.add('hidden');
            } else {
                el.classList.remove('hidden');
            }
        });

        // Redirect if current view is not in the whitelist
        if (state.currentView && !allowedMods.includes(state.currentView)) {
            const firstAllowed = allowedMods[0];
            if (firstAllowed) navigateTo(firstAllowed);
            else Toast.error("Você não tem permissão para acessar nenhum módulo.");
        }

    } else {
        // ── MODE 2: boolean permissions object (legacy / admin-defined roles) ──
        // Se o usuário for is_sys_admin, p.module_* já estarão todos true pelo código do login.
        const viewPermissions = {
            'reception': p.module_reception_view || p.module_reception_edit || p.module_reception,
            'cadastro': p.module_reception_view || p.module_reception_edit || p.module_reception || p.module_triage_view || p.module_triage_edit || p.module_triage || p.module_medical_record_view || p.module_medical_record,
            'triage': p.module_triage_view || p.module_triage_edit || p.module_triage,
            'doctor': p.module_medical_record_view || p.module_medical_record,
            'radiology': p.module_radiology_view || p.module_radiology || p.module_admin_view || p.module_admin,
            'nursing': p.module_nursing_view || p.module_nursing || p.module_admin_view || p.module_admin,
            'same': p.module_same_view || p.module_same || p.module_admin_view || p.module_admin,
            'pharmacy': p.module_pharmacy_view || p.module_pharmacy || p.module_admin_view || p.module_admin,
            'historico': p.module_medical_record_view || p.module_medical_record || p.module_admin_view || p.module_admin,
            'monitoring': p.module_reception_view || p.module_reception || p.module_admin_view || p.module_admin,
            'panel': true,
            'announcements': true, // Avisos liberados para todos
            'inpatient': p.module_inpatient_view || p.module_inpatient || p.module_admin_view || p.module_admin,
            'hygiene': p.module_hygiene_view || p.module_hygiene || p.module_admin_view || p.module_admin,
            'indicadores': p.module_indicadores_view || p.module_indicadores || p.module_admin_view || p.module_admin,
            'billing': p.module_billing_view || p.module_billing || p.module_admin_view || p.module_admin,
            'reports': p.module_billing_view || p.module_billing || p.module_admin_view || p.module_admin,
            'config': p.module_admin_view || p.module_admin,
            'regulation': p.module_regulation || p.module_admin_view || p.module_admin
        };

        dom.navButtons.forEach(btn => {
            const viewName = btn.dataset.view;
            if (viewPermissions[viewName] === false) {
                btn.classList.add('hidden');
            } else {
                btn.classList.remove('hidden');
            }
        });

        // Se a view atual não for permitida, redireciona
        const currentViewPermitted = state.currentView && viewPermissions[state.currentView] !== false;
        if (!currentViewPermitted) {
            const allowedViews = Object.keys(viewPermissions).filter(k => viewPermissions[k]);
            if (allowedViews.length > 0) {
                navigateTo(allowedViews[0]);
            } else {
                Toast.error("Você não tem permissão para acessar nenhum módulo.");
            }
        }
    }

    // --- VISIBILIDADE DE LINKS DE GESTÃO (comum a ambos os modos) ---
    const instLink = document.getElementById('nav-inst-dash-link');
    const usersLink = document.getElementById('nav-users-link');
    // Permite acesso se for Super Admin OU se tiver o cargo de Administrador (ADM)
    const canManageUnit = state.permissions.is_sys_admin || state.permissions.module_admin || state.permissions.module_admin_view || state.permissions.module_admin_edit;
    if (canManageUnit) {
        if (instLink) {
            instLink.classList.remove('hidden');
            instLink.href = `institution_dashboard.html?id=${state.establishmentId}`;
        }
        if (usersLink) usersLink.classList.remove('hidden');
    } else {
        if (instLink) instLink.classList.add('hidden');
        if (usersLink) usersLink.classList.add('hidden');
    }
}

function handleUserLogout(user) {
    if (user && user.isAnonymous) signOut(auth);
    // Limpar chave de criptografia da memória ao fazer logout
    _unitEncryptionKey = null;
    // Limpar cache de preferências do usuário (P1.5)
    clearPreferencesCache();
    state.user = null;
    state.prescModal = null;
    clearAllListeners();
    state.patients = [];
    state.selectedPortal = null;
    state.activePortal = null;
    state.strictAnonymization = false;

    if (dom.loginForm) dom.loginForm.reset();
    if (dom.registerForm) dom.registerForm.reset();
    if (dom.loginError) dom.loginError.textContent = '';
    if (dom.registerError) dom.registerError.textContent = '';

    document.getElementById('portal-cards-grid')?.classList.add('hidden');
    dom.authContainer.classList.remove('hidden');
    dom.mainAppContainer.classList.add('hidden');

    // Resetar estado do portal
    state.selectedPortal = null;
    state.activePortal = null;
    state.strictAnonymization = false;

    // Garantir que o context modal seja fechado e apareçam os cards
    document.getElementById('context-modal')?.classList.add('hidden');
    document.getElementById('invite-panel')?.classList.add('hidden');
    document.getElementById('login-panel')?.classList.add('hidden');
    document.getElementById('portal-cards-grid')?.classList.remove('hidden');
}

function handleQrCodeMode() {
    dom.authContainer.classList.add('hidden');
    dom.mainAppContainer.classList.add('hidden');
    dom.qrScanContainer.classList.remove('hidden');

    const qrForm = document.getElementById('qr-form');
    if (qrForm) {
        qrForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            const submitBtn = qrForm.querySelector('button');
            submitBtn.disabled = true;
            submitBtn.textContent = 'A enviar...';

            const rawName = document.getElementById('qr-patient-name').value;
            const patientName = Helpers.sanitizeInput(rawName).toUpperCase();

            if (patientName) {
                const sessionRef = doc(db, `institutions/${establishmentId}/qrSessions/${qrSessionId}`);
                try {
                    await updateDoc(sessionRef, { name: patientName, status: 'completed' });
                    dom.qrScanContainer.innerHTML = `<div class="bg-white p-8 rounded-lg shadow-md max-w-md mx-auto text-center"><h2 class="text-2xl font-bold text-green-600">Obrigado!</h2><p class="mt-2">O seu nome foi enviado para a recepção.</p></div>`;
                } catch (error) {
                    console.error("Erro QR:", error);
                    submitBtn.disabled = false;
                    submitBtn.textContent = 'Enviar Nome';
                }
            }
        });
    }
}

// --- RENDERIZAÇÃO E NAVEGAÇÃO ---

// ── Global anti-destructive-render guard ──────────────────────────────────
// Qualquer view pode ser reconstruída via innerHTML a qualquer momento por
// causa do onSnapshot global de pacientes (dispara para QUALQUER alteração
// em QUALQUER paciente da instituição, mesmo sem relação com a tela atual).
// Antes, apenas 'triage' tinha proteção manual contra isso; 'doctor',
// 'nursing', 'radiology', 'inpatient', 'pharmacy', 'billing' e 'reception'
// destruíam e recriavam o DOM incondicionalmente a cada snapshot, apagando
// o texto que o usuário estivesse digitando (input/textarea/Quill) naquele
// exato instante. Esta guarda é genérica e cobre QUALQUER campo editável em
// QUALQUER lugar do documento — inclusive modais fora da view atual (ex:
// PrescriptionModal, CertificateModal, que são anexados a document.body) —
// para que abrir/editar um modal nunca fique sujeito ao ciclo de render()
// da view por trás dele. O render() destrutivo é adiado enquanto o usuário
// digita e é re-executado automaticamente assim que o campo perder o foco
// (blur) ou ficar ~1.5s sem novas teclas.
let _pendingRenderEl = null;

function _findEditableFocus() {
    const ae = document.activeElement;
    if (!ae) return null;
    const isEditable = ae.tagName === 'TEXTAREA' || ae.tagName === 'INPUT' || ae.isContentEditable;
    return isEditable ? ae : null;
}

function _armDeferredRender(el) {
    _pendingRenderEl = el;
    const reschedule = () => {
        clearTimeout(el._deferredRenderTimer);
        el._deferredRenderTimer = setTimeout(() => _flushDeferredRender(el), 1500);
    };
    reschedule();
    if (!el._deferredRenderBound) {
        el._deferredRenderBound = true;
        el.addEventListener('input', reschedule);
        el.addEventListener('blur', function onBlur() {
            el.removeEventListener('input', reschedule);
            el.removeEventListener('blur', onBlur);
            el._deferredRenderBound = false;
            _flushDeferredRender(el);
        });
    }
}

function _flushDeferredRender(el) {
    clearTimeout(el._deferredRenderTimer);
    el._deferredRenderTimer = null;
    if (_pendingRenderEl === el) _pendingRenderEl = null;
    if (state._renderPending) {
        state._renderPending = false;
        render();
    }
}

function render() {
    if (!state.user || !state.currentView) return;

    const _editingEl = _findEditableFocus();
    if (_editingEl) {
        state._renderPending = true;
        _armDeferredRender(_editingEl);
        updateSidebarUI(); // seguro: não destrói DOM de views ou modais em edição
        return;
    }
    state._renderPending = false;

    // ── Cursor guard: preservar posição do cursor em textareas/inputs durante re-renders ──
    const _rAE = document.activeElement;
    const _rTag = _rAE?.tagName;
    const _rId = _rAE?.id;
    const _rSS = (_rTag === 'TEXTAREA' || _rTag === 'INPUT') ? (_rAE.selectionStart ?? null) : null;
    const _rSE = (_rTag === 'TEXTAREA' || _rTag === 'INPUT') ? (_rAE.selectionEnd ?? null) : null;

    const activeViewElement = document.getElementById(`${state.currentView}-view`);
    if (activeViewElement && Templates[state.currentView]) {
        // Triagem precisa do objeto state completo como 3° argumento para ler triageQueueCollapsed
        if (state.currentView === 'triage') {
            // Render guard: enquanto o form estiver aberto para o MESMO paciente,
            // NÃO destruir o DOM. Qualquer re-render via innerHTML zeraria o
            // input em edição antes do auto-save (1.5s) persistir, gerando o
            // efeito de "apaga e reaparece". Só re-renderiza quando o paciente
            // do form muda (ou a view é montada pela primeira vez).
            const _existingForm = activeViewElement.querySelector('#triage-form-container');
            const _activeInTriage = (state.patients || []).find(p =>
                p.status === 'em-triagem' && p.triagedBy === state.user?.uid
            );
            const _reclassPat = (state.triageMode === 'reclassify' && state.triageReclassifyPatientId)
                ? (state.patients || []).find(p => p.id === state.triageReclassifyPatientId)
                : null;
            const _currentActiveId = _activeInTriage?.id || _reclassPat?.id || null;
            const _formPatId = _existingForm?.dataset?.patientId || null;
            const _formIsReclass = _existingForm?.dataset?.isReclassify === 'true';
            const _isReclassNow = !!_reclassPat;
            const _samePatientSameMode = !!_existingForm
                && _formPatId === _currentActiveId
                && _formIsReclass === _isReclassNow;

            if (!_samePatientSameMode) {
                // Preservar estado do painel de configuração antes de re-renderizar
                const _trConfigOpen = !document.getElementById('triage-config-panel')?.classList.contains('hidden');
                activeViewElement.innerHTML = Templates.triage(
                    state.patients,
                    state.user.uid,
                    state
                );
                if (_trConfigOpen) document.getElementById('triage-config-panel')?.classList.remove('hidden');
            }
        } else if (state.currentView === 'doctor') {
            // Auto-sync: após reload selectedDoctorPatientId pode ser null enquanto há paciente em atendimento
            const _activeDocPat = state.patients?.find(p =>
                (p.status === 'em-atendimento' || p.status === 'em-retorno') &&
                p.attendedBy === state.user?.uid
            );
            if (_activeDocPat && !window.selectedDoctorPatientId) {
                window.selectedDoctorPatientId = _activeDocPat.id;
            }
            // Snapshot do estado das sanfonas + cursor + config panel antes de re-renderizar
            const _docConfigOpen = !document.getElementById('doctor-config-panel')?.classList.contains('hidden');
            if (window.selectedDoctorPatientId) {
                const _ae = document.activeElement;
                window._detailsSnapshot = {
                    aih: [...document.querySelectorAll('#aih-form-fields details')].map(d => d.open),
                    fa: [...document.querySelectorAll('#fa-form-fields details')].map(d => d.open),
                    focusId: _ae?.id || null,
                    focusStart: _ae?.selectionStart ?? null,
                    focusEnd: _ae?.selectionEnd ?? null,
                    focusScroll: _ae?.scrollTop ?? null,
                    configPanelOpen: _docConfigOpen,
                };
            } else {
                // Sem paciente ativo, preservar só o config panel
                window._detailsSnapshot = { ...(window._detailsSnapshot || {}), configPanelOpen: _docConfigOpen };
            }
            // Força gravação síncrona do rascunho ANTES de destruir o DOM abaixo.
            // Este re-render pode ser disparado por uma ação de OUTRO usuário em
            // qualquer paciente da fila (mesmo listener do Firestore), a qualquer
            // momento — inclusive enquanto o médico ainda está digitando e o
            // debounce de 400ms do autosave ainda não rodou. Sem este flush, o
            // remount do editor abaixo recarrega o último rascunho salvo no
            // localStorage, que pode não incluir as teclas mais recentes,
            // fazendo o campo parecer "apagar" o que acabou de ser digitado.
            if (window.selectedDoctorPatientId) {
                saveDoctorDraft(window.selectedDoctorPatientId);
            }
            activeViewElement.innerHTML = Templates.doctor(
                state.patients,
                state.user.uid,
                state
            );
            if (window._detailsSnapshot?.configPanelOpen) {
                document.getElementById('doctor-config-panel')?.classList.remove('hidden');
            }
        } else if (state.currentView === 'radiology') {
            // Preservar estado do painel de configuração antes de re-renderizar
            const _rxConfigOpen = !document.getElementById('radiology-config-panel')?.classList.contains('hidden');
            activeViewElement.innerHTML = Templates.radiology(
                state.patients,
                state.user.uid,
                state
            );
            if (_rxConfigOpen) document.getElementById('radiology-config-panel')?.classList.remove('hidden');
        } else if (state.currentView === 'nursing') {
            activeViewElement.innerHTML = Templates.nursing(
                state.patients,
                state.user.uid,
                state
            );
        } else if (state.currentView === 'inpatient') {
            activeViewElement.innerHTML = Templates.inpatient(
                state.patients,
                state.user.uid,
                state
            );
        } else if (state.currentView === 'pharmacy') {
            activeViewElement.innerHTML = Templates.pharmacy(state.patients, state.user?.uid, state);
        } else if (state.currentView === 'hygiene') {
            activeViewElement.innerHTML = Templates.hygiene(state);
        } else if (state.currentView === 'billing') {
            activeViewElement.innerHTML = Templates.billing(
                state.patients,
                state.user.uid,
                state
            );
        } else if (state.currentView === 'config') {
            activeViewElement.innerHTML = Templates.config(
                state.patients,
                state.user.uid,
                state.attendedToday,
                state.config,
                state.announcementTemplates,
                state.currentAnnouncement,
                state.isPanelAudioActive,
                state
            );
        } else if (state.currentView === 'reception') {
            const canEditReception = !!(state.permissions?.module_reception_edit || state.permissions?.is_sys_admin);
            activeViewElement.innerHTML = Templates.reception(
                state.patients,
                state.user.uid,
                state.attendedToday,
                state.config,
                state.announcementTemplates,
                state.currentAnnouncement,
                state.isPanelAudioActive,
                state.cadastro,
                canEditReception
            );
            // Inicializar modais da recepção (lazy — criados apenas uma vez)
            if (!window._receptionCadastroModal) window._receptionCadastroModal = new ReceptionCadastroModal();
            if (!window._qrScannerModal) window._qrScannerModal = new QrScannerModal();
        } else if (state.currentView === 'cadastro') {
            const canEditCadastro = !!(state.permissions?.module_reception_edit || state.permissions?.is_sys_admin);
            activeViewElement.innerHTML = Templates.cadastro(canEditCadastro);
            // Auto-save draft ao digitar + restaurar rascunho ao re-renderizar (onSnapshot)
            setTimeout(() => {
                const _cadForm = document.getElementById('permanent-patient-form');
                if (_cadForm) {
                    let _draftTimer;
                    _cadForm.addEventListener('input', () => {
                        clearTimeout(_draftTimer);
                        _draftTimer = setTimeout(saveDraft, 400);
                    });
                    // Restaurar rascunho se estiver em modo de novo paciente (prontuário vazio)
                    const _prontuario = document.getElementById('prontuario');
                    if (!_prontuario?.value) loadDraft();
                }
            }, 200);
        } else if (state.currentView === 'panel') {
            // Painel modal: o shell HTML é renderizado UMA VEZ (ou quando o
            // estado de áudio muda); o conteúdo é gerido pelo motor unificado
            // PanelCore + PanelView, evitando re-render destrutivo a cada
            // snapshot do Firestore.
            const _alreadyMounted = !!document.getElementById('modal-panel-root');
            const _audioChanged = state._panelShellAudio !== state.isPanelAudioActive;
            if (!_alreadyMounted || _audioChanged) {
                activeViewElement.innerHTML = Templates.panel(
                    state.patients,
                    state.user.uid,
                    state.attendedToday,
                    state.config,
                    state.announcementTemplates,
                    state.currentAnnouncement,
                    state.isPanelAudioActive,
                    state._panelCallHistory || []
                );
                state._panelShellAudio = state.isPanelAudioActive;
                destroyModalPanel(); // shell foi recriado → mount precisa refazer
            }
            if (state.isPanelAudioActive) {
                setTimeout(() => mountModalPanel(), 50);
            } else {
                destroyModalPanel();
            }
        } else {
            // Saiu da view 'panel': desmonta o painel modal se houver
            destroyModalPanel();
            state._panelShellAudio = undefined;
            activeViewElement.innerHTML = Templates[state.currentView](
                state.patients,
                state.user.uid,
                state.attendedToday,
                state.config,
                state.announcementTemplates,
                state.currentAnnouncement,
                state.isPanelAudioActive,
                state.cadastro
            );
        }
    }

    // Hooks pós-renderização
    if (state.currentView === 'config') renderRoomNameInputs();
    if (state.currentView === 'doctor') {
        setupDoctorLocalSettings();
        // Start consultation timer if there's an active patient
        if (window.startConsultationTimer) window.startConsultationTimer();
        if (window.initDoctorQRScanner) window.initDoctorQRScanner();
        // Auto-expand evolution textarea
        setupAutoExpand();
        // Nota: snippet dropdown (/ e ;) é gerenciado pelo DoctorSOAPEditor via Quill text-change.
        // Restaurar aba ativa após re-render do onSnapshot (ex: salvar exame)
        if (state._doctorActiveTab && state._doctorActiveTab !== 'prescriptions') {
            window.setDoctorActiveTab(state._doctorActiveTab);
        }
        // Init SOAP Quill editors if a patient is selected AND the DOM containers actually exist.
        // IMPORTANTE: activeViewElement.innerHTML = Templates.doctor(...) (acima) SEMPRE recria um
        // container #doctor-subj-editor/#doctor-obj-editor NOVO e VAZIO. O objeto _soapEditors ainda
        // existe e ainda tem .quill definido mesmo quando isso acontece — ele só aponta para um DOM
        // órfão, desconectado da página. Por isso a checagem de "precisa remontar" NÃO pode se basear
        // só em "o paciente mudou?": tem que verificar se o container ATUAL (o que está de fato na
        // tela agora) já contém um .ql-editor vivo. Sem isso, o editor fica com a caixa vazia e não
        // editável sempre que o mount acontece para o MESMO paciente após o container ser recriado.
        const _subjContainerEl = document.getElementById('doctor-subj-editor');
        const _soapAlreadyMounted = !!_subjContainerEl?.querySelector('.ql-editor');
        const _soapNeedsRemount = window.selectedDoctorPatientId
            && _subjContainerEl
            && (!_soapAlreadyMounted || window._soapEditorsPatientId !== window.selectedDoctorPatientId);
        if (_soapNeedsRemount) {
            window._soapEditorsPatientId = window.selectedDoctorPatientId;
            (async () => {
                const { DoctorSOAPEditor } = await import('./ui/DoctorSOAPEditor.js');
                window._soapEditors?.subjective?.destroy();
                window._soapEditors?.objective?.destroy();

                const vars = ['@{nome}', '@{anos}', '@{peso}', '@{sexo}', '@{sexo_artigo}', '@{sexo_extenso}',
                    '@{pa}', '@{fc}', '@{fr}', '@{temp}', '@{spo2}', '@{hgt}', '@{glasgow}',
                    '@{cns}', '@{cpf}', '@{data}', '@{queixa}', '@{alergias}', '@{comorbidades}'];

                window._soapEditors = {
                    subjective: new DoctorSOAPEditor('doctor-subj-editor', {
                        section: 'subjective',
                        placeholder: 'Anamnese, queixa principal, história da doença...',
                        variables: vars
                    }),
                    objective: new DoctorSOAPEditor('doctor-obj-editor', {
                        section: 'objective',
                        placeholder: 'Exame físico, sinais vitais, achados...',
                        variables: vars
                    })
                };
                window._soapEditors.subjective.init();
                window._soapEditors.objective.init();

                // Load snippets from Firestore and wire into SOAP editors for /slash commands
                if (state.establishmentId) {
                    getDocs(query(
                        collection(db, `institutions/${state.establishmentId}/doctor_snippets`),
                        orderBy('trigger')
                    )).then(snap => {
                        const snippets = snap.docs.map(d => ({ id: d.id, ...d.data() }));
                        window._doctorSnippets = snippets;
                        window._soapEditors?.subjective?._updateSnippets(snippets);
                        window._soapEditors?.objective?._updateSnippets(snippets);
                    }).catch(e => console.warn('[SOAP] snippets load:', e));
                }

                // Restore draft HTML from data-draft attribute (set by template via encodeURIComponent)
                const subjEl = document.getElementById('doctor-subj-editor');
                const objEl = document.getElementById('doctor-obj-editor');
                if (subjEl?.dataset?.draft) {
                    try { window._soapEditors.subjective.setHTML(decodeURIComponent(subjEl.dataset.draft)); } catch (_) { }
                }
                if (objEl?.dataset?.draft) {
                    try { window._soapEditors.objective.setHTML(decodeURIComponent(objEl.dataset.draft)); } catch (_) { }
                }

                // Restore cursor selections
                try {
                    const raw = localStorage.getItem(_doctorDraftKey(window.selectedDoctorPatientId));
                    if (raw) {
                        const d = JSON.parse(raw);
                        if (d.selections?.subjective) {
                            const s = d.selections.subjective;
                            window._soapEditors.subjective.setSelection(s.index, s.length);
                        }
                        if (d.selections?.objective) {
                            const s = d.selections.objective;
                            window._soapEditors.objective.setSelection(s.index, s.length);
                        }
                    }
                } catch (_) { }

                // Restaurar todos os campos do formulário (AIH, FA, desfecho, encaminhamento)
                // Chamado em CADA render (seleção de paciente + re-renders do Firestore)
                loadDoctorDraft(window.selectedDoctorPatientId);

                // Restaurar estado open/closed das sanfonas AIH e FA
                if (window._detailsSnapshot) {
                    const _ds = window._detailsSnapshot;
                    window._detailsSnapshot = null;
                    // Usar setTimeout 0 para garantir que o DOM já processou as classes hidden/visible
                    setTimeout(() => {
                        const aihDets = [...document.querySelectorAll('#aih-form-fields details')];
                        const faDets = [...document.querySelectorAll('#fa-form-fields details')];
                        _ds.aih.forEach((open, i) => { if (aihDets[i] !== undefined) aihDets[i].open = open; });
                        _ds.fa.forEach((open, i) => { if (faDets[i] !== undefined) faDets[i].open = open; });
                        // Restaurar foco e cursor
                        if (_ds.focusId) {
                            const _fe = document.getElementById(_ds.focusId);
                            if (_fe) {
                                _fe.focus({ preventScroll: true });
                                if (_ds.focusStart != null) {
                                    try { _fe.setSelectionRange(_ds.focusStart, _ds.focusEnd); } catch (_) { }
                                }
                                if (_ds.focusScroll != null) _fe.scrollTop = _ds.focusScroll;
                            }
                        }
                    }, 0);
                }

                // Wire Quill text-change for auto-save
                const _quillSave = () => {
                    // Captura o paciente AGORA (momento da edição), não dentro do timeout —
                    // se o médico trocar de paciente antes do debounce disparar, o rascunho
                    // não pode ser salvo sob o ID do paciente errado.
                    const _quillSavePid = window.selectedDoctorPatientId;
                    if (window._doctorDraftTimer) clearTimeout(window._doctorDraftTimer);
                    window._doctorDraftTimer = setTimeout(() => saveDoctorDraft(_quillSavePid), 400);
                };
                window._soapEditors.subjective.quill?.on('text-change', _quillSave);
                window._soapEditors.objective.quill?.on('text-change', _quillSave);

                // Auto-save scroll positions on scroll
                const _scrollSave = () => {
                    // Mesmo cuidado do _quillSave: captura o paciente no momento do scroll.
                    const _scrollSavePid = window.selectedDoctorPatientId;
                    if (window._doctorScrollTimer) clearTimeout(window._doctorScrollTimer);
                    window._doctorScrollTimer = setTimeout(() => saveDoctorDraft(_scrollSavePid), 500);
                };
                document.getElementById('doctor-queue-scroll')?.addEventListener('scroll', _scrollSave, { passive: true });
                document.getElementById('doctor-form-container')?.addEventListener('scroll', _scrollSave, { passive: true });
            })();
        }
    }
    // Setup local settings for modules with config panels
    if (['reception', 'triage', 'radiology'].includes(state.currentView)) {
        setupLocalSettings(state.currentView);
    }
    // Setup exam form listeners for doctor and radiology
    if (state.currentView === 'doctor' || state.currentView === 'radiology') {
        setupExamFormListeners();
    }
    // Tarjeta persistente: triagem
    if (state.currentView === 'triage') {
        setupStickyObserver('triage-patient-header', 'triage-sticky-header', 'triage-form-container');
    }
    // Tarjeta persistente: radiologia (sentinel dentro do scroll de exames)
    if (state.currentView === 'radiology') {
        setupStickyObserver('rx-scroll-sentinel', 'radiology-sticky-header', 'rx-exam-scroll');
    }

    // Auto-initialize pharmacy dashboard when tab is rendered
    if (state.currentView === 'pharmacy') {
        if (!window._pharmacyDashboard) window._pharmacyDashboard = new PharmacyDashboard();
        window._pharmacyDashboard.init();
    }

    // Auto-initialize regulation module when tab is rendered
    if (state.currentView === 'regulation') {
        setTimeout(() => initRegulationModule(state), 100);
    }

    // Update sidebar badge with latest patient counts
    updateSidebarUI();

    // Setup nursing timeline auto-expand
    if (state.currentView === 'nursing') {
        setupAutoExpand();
    }

    // Mount care_timeline viewers into any [data-care-timeline] containers
    setTimeout(_mountCareTimelines, 0);

    // ── Cursor guard: restaurar posição após re-render ──
    if (_rId && _rSS !== null) {
        const _rEl = document.getElementById(_rId);
        if (_rEl && (_rEl.tagName === 'TEXTAREA' || _rEl.tagName === 'INPUT')) {
            _rEl.focus({ preventScroll: true });
            try { _rEl.setSelectionRange(_rSS, _rSE); } catch (_) { }
        }
    }
}

// ─── CARE TIMELINE MOUNTING ──────────────────────────────────────
// Tracks PatientTimeline instances keyed by containerId → { instance, patientId }
const _careTimelineInstances = new Map();

function _mountCareTimelines() {
    const containers = document.querySelectorAll('[data-care-timeline]');
    const activeIds   = new Set();

    containers.forEach(el => {
        const id        = el.id;
        const patientId = el.dataset.patientId;
        const instId    = el.dataset.instId;
        if (!id || !patientId || !instId) return;

        activeIds.add(id);

        const existing = _careTimelineInstances.get(id);
        // Already mounted for the same patient — skip re-mount
        if (existing && existing.patientId === patientId) return;

        // Unmount previous if different patient
        if (existing) { existing.instance.unmount(); }

        const sector   = el.dataset.sector || null;
        const archived = el.dataset.archived === 'true';
        const tl = new PatientTimeline();
        tl.mount(el, instId, patientId, null, archived, sector);
        _careTimelineInstances.set(id, { instance: tl, patientId });
    });

    // Unmount stale instances (containers removed from DOM)
    for (const [id, { instance }] of _careTimelineInstances) {
        if (!activeIds.has(id)) {
            instance.unmount();
            _careTimelineInstances.delete(id);
        }
    }
}

// ─── BILLING MODULE HELPERS ──────────────────────────────────────
// Initialize billing state
if (!state.billingData) {
    state.billingData = { records: [], stats: { total: 0, bpai: 0, pending: 0, value: 0 }, isLoading: false };
}

window.switchBillingTab = function (tabId) {
    document.querySelectorAll('.billing-tab').forEach(tab => {
        tab.classList.remove('border-blue-500', 'text-blue-600', 'bg-blue-50/50');
        tab.classList.add('border-transparent', 'text-slate-400');
    });
    document.querySelectorAll('.billing-content').forEach(c => c.classList.add('hidden'));

    const activeTab = document.getElementById(`billing-tab-${tabId}`);
    const activeContent = document.getElementById(`billing-content-${tabId}`);
    if (activeTab) {
        activeTab.classList.add('border-blue-500', 'text-blue-600', 'bg-blue-50/50');
        activeTab.classList.remove('border-transparent', 'text-slate-400');
    }
    if (activeContent) activeContent.classList.remove('hidden');

    // If switching to dashboard, render it
    if (tabId === 'dashboard') {
        window.renderBillingDashboard();
    }
};

window.renderBillingDashboard = function () {
    const container = document.getElementById('billing-dashboard-container');
    if (!container) return;
    container.innerHTML = billingDashboard(state);

    // Load Chart.js from CDN if not already loaded
    if (typeof Chart === 'undefined') {
        const script = document.createElement('script');
        script.src = 'https://cdn.jsdelivr.net/npm/chart.js@4.4.7/dist/chart.umd.min.js';
        script.onload = () => window._renderBillingChart();
        script.onerror = () => {
            const fb = document.getElementById('billing-risk-chart-fallback');
            if (fb) { fb.classList.remove('hidden'); fb.innerHTML = '<p class="text-xs text-red-400">Erro ao carregar Chart.js</p>'; }
        };
        document.head.appendChild(script);
    } else {
        window._renderBillingChart();
    }
};

window._renderBillingChart = function () {
    const canvas = document.getElementById('billing-risk-chart');
    if (!canvas || typeof Chart === 'undefined') return;

    const chartData = getBillingChartData(state);

    // Destroy existing chart if any
    if (window._billingRiskChartInstance) {
        window._billingRiskChartInstance.destroy();
    }

    window._billingRiskChartInstance = new Chart(canvas, {
        type: 'bar',
        data: {
            labels: chartData.labels,
            datasets: [
                {
                    label: 'Atendimentos',
                    data: chartData.countData,
                    backgroundColor: chartData.bgColors,
                    borderColor: chartData.borderColors,
                    borderWidth: 2,
                    borderRadius: 6,
                    yAxisID: 'y'
                },
                {
                    label: 'Valor (R$)',
                    data: chartData.valueData,
                    backgroundColor: 'rgba(99, 102, 241, 0.15)',
                    borderColor: 'rgb(99, 102, 241)',
                    borderWidth: 2,
                    borderRadius: 6,
                    type: 'bar',
                    yAxisID: 'y1'
                }
            ]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            interaction: { mode: 'index', intersect: false },
            plugins: {
                legend: {
                    position: 'top',
                    labels: { font: { size: 11, weight: 'bold' }, usePointStyle: true, padding: 15 }
                },
                tooltip: {
                    backgroundColor: 'rgba(15, 23, 42, 0.9)',
                    titleFont: { weight: 'bold' },
                    callbacks: {
                        label: (ctx) => {
                            if (ctx.dataset.yAxisID === 'y1') {
                                return `Valor: R$ ${ctx.parsed.y.toFixed(2).replace('.', ',')}`;
                            }
                            return `Atendimentos: ${ctx.parsed.y}`;
                        }
                    }
                }
            },
            scales: {
                y: {
                    type: 'linear',
                    display: true,
                    position: 'left',
                    title: { display: true, text: 'Atendimentos', font: { size: 11, weight: 'bold' } },
                    grid: { color: 'rgba(0,0,0,0.04)' },
                    ticks: { stepSize: 1, font: { size: 10 } }
                },
                y1: {
                    type: 'linear',
                    display: true,
                    position: 'right',
                    title: { display: true, text: 'Valor (R$)', font: { size: 11, weight: 'bold' } },
                    grid: { drawOnChartArea: false },
                    ticks: {
                        font: { size: 10 },
                        callback: (v) => 'R$' + v.toFixed(0)
                    }
                },
                x: {
                    ticks: { font: { size: 10, weight: 'bold' } },
                    grid: { display: false }
                }
            }
        }
    });
};

window.refreshBillingDashboard = function () {
    window.renderBillingDashboard();
    Toast.success('Dashboard atualizado.');
};

window.filterDashboardUnit = function (unitId) {
    if (unitId === 'all') {
        Toast.info('Exibindo dados de todas as unidades.');
    } else {
        Toast.info(`Filtrando por unidade: ${unitId}`);
    }
    // Future: re-query data for specific unit and re-render
    window.renderBillingDashboard();
};

window.loadBillingData = async function () {
    if (!state.establishmentId) {
        Toast.error('Nenhuma instituição ativa.');
        return;
    }

    const month = parseInt(document.getElementById('billing-filter-month')?.value || (new Date().getMonth() + 1));
    const year = parseInt(document.getElementById('billing-filter-year')?.value || new Date().getFullYear());
    const statusFilter = document.getElementById('billing-filter-status')?.value || '';

    // Set loading state and re-render
    state.billingData = { records: [], stats: { total: 0, bpai: 0, pending: 0, value: 0 }, isLoading: true };
    render();

    try {
        const startDate = new Date(year, month - 1, 1, 0, 0, 0);
        const endDate = new Date(year, month, 0, 23, 59, 59); // Last day of month

        const q = query(
            collection(db, `institutions/${state.establishmentId}/atendimentos_historico`),
            where("finishTimestamp", ">=", startDate),
            where("finishTimestamp", "<=", endDate),
            orderBy("finishTimestamp", "desc")
        );

        const querySnapshot = await getDocs(q);
        let records = querySnapshot.docs.map(d => ({ id: d.id, ...d.data() }));

        // Apply status filter
        if (statusFilter === 'complete') {
            records = records.filter(r => (r.cid || r.cid10 || r.diagnostico_cid) && (r.procedimento_sigtap || r.procedure_code));
        } else if (statusFilter === 'pending') {
            records = records.filter(r => !(r.cid || r.cid10 || r.diagnostico_cid) || !(r.procedimento_sigtap || r.procedure_code));
        }

        // Compute statistics
        let bpaiCount = 0;
        let pendingCount = 0;
        records.forEach(r => {
            const hasCid = !!(r.cid || r.cid10 || r.diagnostico_cid);
            const hasProc = !!(r.procedimento_sigtap || r.procedure_code);
            if (hasCid && hasProc) bpaiCount++;
            else pendingCount++;
        });

        state.billingData = {
            records,
            stats: {
                total: records.length,
                bpai: bpaiCount,
                pending: pendingCount,
                value: 0 // Will be calculated when SIGTAP prices are integrated
            },
            isLoading: false
        };

        render();
        Toast.success(`${records.length} prontuário${records.length !== 1 ? 's' : ''} encontrado${records.length !== 1 ? 's' : ''} em ${String(month).padStart(2, '0')}/${year}.`);

    } catch (error) {
        console.error('[Billing] Erro ao carregar dados ambulatoriais:', error);
        state.billingData = { records: [], stats: { total: 0, bpai: 0, pending: 0, value: 0 }, isLoading: false };
        render();
        Toast.error('Erro ao consultar prontuários. Verifique o console.');
    }
};

window.loadBillingInternamentos = async function () {
    if (!state.establishmentId) {
        Toast.error('Nenhuma instituição ativa.');
        return;
    }
    // Future: query institutions/{id}/internamentos_historico
    Toast.info('Módulo de internamento em desenvolvimento. A coleção internamentos_historico será consumida aqui.');
};

window.exportBillingCSV = function () {
    const records = state.billingData?.records || [];
    if (records.length === 0) {
        Toast.error('Nenhum registro para exportar.');
        return;
    }

    const headers = ['Data', 'Paciente', 'CPF', 'Profissional', 'CID-10', 'Procedimento SIGTAP', 'Status'];
    const rows = records.map(r => {
        const finishDate = r.finishTimestamp
            ? (r.finishTimestamp.seconds ? new Date(r.finishTimestamp.seconds * 1000) : new Date(r.finishTimestamp))
            : null;
        const hasCid = !!(r.cid || r.cid10 || r.diagnostico_cid);
        const hasProc = !!(r.procedimento_sigtap || r.procedure_code);
        return [
            finishDate ? finishDate.toLocaleDateString('pt-BR') : '',
            r.name || '',
            r.cpf || '',
            r.doctorName || r.attendedBy || '',
            r.cid || r.cid10 || r.diagnostico_cid || '',
            r.procedimento_sigtap || r.procedure_code || '',
            (hasCid && hasProc) ? 'Codificado' : 'Pendente'
        ].map(v => `"${String(v).replace(/"/g, '""')}"`).join(',');
    });

    const csvContent = '\uFEFF' + [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = `faturamento_ambulatorial_${new Date().toISOString().slice(0, 7)}.csv`;
    link.click();
    Toast.success('CSV exportado com sucesso!');
};

window.exportBillingBPA = function () {
    // Redirects to the new BPA export
    window.exportBPAFile();
};

window.exportTISS = function () {
    const billingData = state.billingData || { records: [] };
    const records = (billingData.records || []).filter(r => r.billing_status === 'faturado' || r.procedimento_sigtap || r.procedure_code);
    if (records.length === 0) {
        Toast.error('Nenhum atendimento com procedimento para exportar. Consulte a competência primeiro.');
        return;
    }
    try {
        const xml = generateTISS({ records }, state.config || {});
        const month = document.getElementById('billing-filter-month')?.value || new Date().getMonth() + 1;
        const year = document.getElementById('billing-filter-year')?.value || new Date().getFullYear();
        downloadFile(xml, `TISS_${year}_${String(month).padStart(2, '0')}.xml`, 'application/xml');
        Toast.success(`TISS XML exportado com ${records.length} guia(s).`);
    } catch (e) {
        console.error('[Export] TISS error:', e);
        Toast.error('Erro ao gerar TISS XML.');
    }
};

window.exportBPAFile = function () {
    const billingData = state.billingData || { records: [] };
    const records = (billingData.records || []).filter(r => r.procedimento_sigtap || r.procedure_code);
    if (records.length === 0) {
        Toast.error('Nenhum atendimento com procedimento SIGTAP para exportar.');
        return;
    }
    try {
        const month = parseInt(document.getElementById('billing-filter-month')?.value || new Date().getMonth() + 1);
        const year = parseInt(document.getElementById('billing-filter-year')?.value || new Date().getFullYear());
        const bpaText = generateBPA({ records }, state.config || {}, month, year);
        downloadFile(bpaText, `BPA_${year}${String(month).padStart(2, '0')}.txt`, 'text/plain');
        Toast.success(`BPA exportado com ${records.length} registro(s).`);
    } catch (e) {
        console.error('[Export] BPA error:', e);
        Toast.error('Erro ao gerar BPA.');
    }
};

window.closeCompetencia = async function () {
    const month = parseInt(document.getElementById('billing-close-month')?.value || new Date().getMonth() + 1);
    const year = parseInt(document.getElementById('billing-close-year')?.value || new Date().getFullYear());
    const periodKey = `${year}_${String(month).padStart(2, '0')}`;
    const MonthNames = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
    const periodLabel = `${String(month).padStart(2, '0')}/${year} (${MonthNames[month - 1]})`;

    const confirmedClose = await RegexUI.danger(
        'Encerrar Competência',
        `Tem certeza que deseja ENCERRAR a competência ${periodLabel}? Esta ação impedirá novas edições em prontuários deste período.`,
        { confirmText: 'Sim, encerrar' }
    );
    if (!confirmedClose) return;

    try {
        const docRef = doc(db, `institutions/${state.establishmentId}/system_config`, 'billing_periods');

        // Check if already closed
        const existing = await getDoc(docRef);
        if (existing.exists() && existing.data()[periodKey]?.status === 'FECHADO') {
            Toast.error(`Competência ${periodLabel} já está encerrada.`);
            return;
        }

        await setDoc(docRef, {
            [periodKey]: {
                status: 'FECHADO',
                closedAt: new Date(),
                closedBy: state.user?.uid || '',
                closedByName: state.userDisplayName || '',
                month,
                year
            }
        }, { merge: true });

        Toast.success(`Competência ${periodLabel} encerrada com sucesso! 🔒`);
    } catch (error) {
        console.error('[Billing] Erro ao encerrar competência:', error);
        Toast.error('Erro ao encerrar competência.');
    }
};

window.generateBillingReport = function (type) {
    const names = { professional: 'Profissional', procedure: 'Procedimento', bpa: 'BPA Consolidado', competencia: 'Espelho de Competência' };
    Toast.info(`Gerando relatório: ${names[type] || type}...`);
    // TODO: Implement full report generation
};

// ─── BILLING LINKAGE ENGINE ──────────────────────────────────────

window.openBillingDetail = function (idx) {
    if (!state.billingData) return;
    state.billingData.selectedIndex = idx;
    render();
};

window.closeBillingDetail = function () {
    if (!state.billingData) return;
    state.billingData.selectedIndex = -1;
    render();
};

// Debounce helper for search
let _billingSearchTimer = null;
function billingDebounce(fn, delay = 300) {
    clearTimeout(_billingSearchTimer);
    _billingSearchTimer = setTimeout(fn, delay);
}

window.searchBillingCid = function (term) {
    billingDebounce(async () => {
        const container = document.getElementById('billing-cid-results');
        if (!container || term.length < 2) {
            if (container) container.innerHTML = '';
            return;
        }
        container.innerHTML = '<p class="text-xs text-slate-400 py-1">Buscando...</p>';

        try {
            const cidData = await SusDataService.fetchData('cid_10');
            const termLower = term.toLowerCase();
            const results = (cidData || [])
                .filter(c => {
                    const code = (c.codigo || c.code || c.CODIGO || '').toLowerCase();
                    const name = (c.descricao || c.name || c.DESCRICAO || '').toLowerCase();
                    return code.includes(termLower) || name.includes(termLower);
                })
                .slice(0, 8);

            if (results.length === 0) {
                container.innerHTML = '<p class="text-xs text-slate-400 py-1">Nenhum resultado.</p>';
                return;
            }

            container.innerHTML = results.map(c => {
                const code = c.codigo || c.code || c.CODIGO || '';
                const desc = c.descricao || c.name || c.DESCRICAO || '';
                return `<div class="flex items-center gap-2 p-1.5 hover:bg-blue-50 rounded cursor-pointer transition text-xs"
                    onclick="window.selectBillingCid('${code}')">
                    <span class="font-mono bg-blue-50 text-blue-700 px-1.5 py-0.5 rounded border border-blue-200 text-[10px]">${code}</span>
                    <span class="text-slate-600 truncate">${desc}</span>
                </div>`;
            }).join('');
        } catch (e) {
            container.innerHTML = '<p class="text-xs text-red-400 py-1">Erro ao buscar CID-10.</p>';
        }
    });
};

window.selectBillingCid = function (code) {
    const input = document.getElementById('billing-detail-cid');
    if (input) input.value = code;
    const container = document.getElementById('billing-cid-results');
    if (container) container.innerHTML = '';
};

window.searchBillingProc = function (term) {
    billingDebounce(async () => {
        const container = document.getElementById('billing-proc-results');
        if (!container || term.length < 2) {
            if (container) container.innerHTML = '';
            return;
        }
        container.innerHTML = '<p class="text-xs text-slate-400 py-1">Buscando...</p>';

        try {
            // Try SIGTAP first, then TUSS
            let data = await SusDataService.fetchData('sigtap');
            let source = 'SIGTAP';
            if (!data || data.length === 0) {
                data = await SusDataService.fetchData('tuss');
                source = 'TUSS';
            }

            const termLower = term.toLowerCase();
            const results = (data || [])
                .filter(p => {
                    const code = (p.codigo || p.code || p.CODIGO || '').toLowerCase();
                    const name = (p.descricao || p.procedimento || p.name || p.DESCRICAO || '').toLowerCase();
                    return code.includes(termLower) || name.includes(termLower);
                })
                .slice(0, 8);

            if (results.length === 0) {
                container.innerHTML = '<p class="text-xs text-slate-400 py-1">Nenhum resultado.</p>';
                return;
            }

            container.innerHTML = results.map(p => {
                const code = p.codigo || p.code || p.CODIGO || '';
                const desc = p.descricao || p.procedimento || p.name || p.DESCRICAO || '';
                return `<div class="flex items-center gap-2 p-1.5 hover:bg-emerald-50 rounded cursor-pointer transition text-xs"
                    onclick="window.selectBillingProc('${code}')">
                    <span class="font-mono bg-emerald-50 text-emerald-700 px-1.5 py-0.5 rounded border border-emerald-200 text-[10px] whitespace-nowrap">${code}</span>
                    <span class="text-slate-600 truncate">${desc}</span>
                    <span class="text-[9px] text-slate-400 ml-auto flex-shrink-0">${source}</span>
                </div>`;
            }).join('');
        } catch (e) {
            container.innerHTML = '<p class="text-xs text-red-400 py-1">Erro ao buscar procedimentos.</p>';
        }
    });
};

window.selectBillingProc = function (code) {
    const input = document.getElementById('billing-detail-proc');
    if (input) input.value = code;
    const container = document.getElementById('billing-proc-results');
    if (container) container.innerHTML = '';
};

window.suggestRadiologyCode = function (examDesc) {
    const input = document.getElementById('billing-detail-proc');
    if (input) {
        input.value = examDesc;
        window.searchBillingProc(examDesc);
    }
};

window.saveBillingLinkage = async function (idx) {
    const records = state.billingData?.records || [];
    const record = records[idx];
    if (!record || !record.id) {
        Toast.error('Registro inválido.');
        return;
    }

    const cidValue = document.getElementById('billing-detail-cid')?.value?.trim() || '';
    const procValue = document.getElementById('billing-detail-proc')?.value?.trim() || '';

    if (!cidValue && !procValue) {
        Toast.error('Preencha ao menos o CID-10 ou o Procedimento.');
        return;
    }

    try {
        const updateData = {};
        if (cidValue) updateData.diagnostico_cid = cidValue;
        if (procValue) updateData.procedimento_sigtap = procValue;
        updateData.billing_linked_at = new Date();
        updateData.billing_linked_by = state.user?.uid || '';

        await updateDoc(
            doc(db, `institutions/${state.establishmentId}/atendimentos_historico`, record.id),
            updateData
        );

        // Update local state
        if (cidValue) record.diagnostico_cid = cidValue;
        if (procValue) record.procedimento_sigtap = procValue;

        // Recalculate stats
        let bpai = 0, pending = 0;
        records.forEach(r => {
            const hasCid = !!(r.cid || r.cid10 || r.diagnostico_cid);
            const hasProc = !!(r.procedimento_sigtap || r.procedure_code);
            if (hasCid && hasProc) bpai++;
            else pending++;
        });
        state.billingData.stats = { ...state.billingData.stats, bpai, pending };

        render();
        Toast.success('Vinculação salva com sucesso!');
    } catch (error) {
        console.error('[Billing] Erro ao salvar vinculação:', error);
        Toast.error('Erro ao salvar vinculação. Verifique o console.');
    }
};

// ─── BILLING MIRROR ENGINE ───────────────────────────────────────

// Local state for mirror items (not persisted until finalization)
window._billingMirrorItems = [];

window.openBillingMirror = function (idx) {
    const records = state.billingData?.records || [];
    const record = records[idx];
    if (!record) { Toast.error('Prontuário não encontrado.'); return; }

    // Store the index for later use
    state.billingData._mirrorIndex = idx;

    // Load any previously saved billing items from the record
    window._billingMirrorItems = record.billing_items ? [...record.billing_items] : [];

    // Render the mirror into the billing view
    const viewEl = document.getElementById('billing-view');
    if (viewEl) {
        viewEl.innerHTML = billingMirror(record, window._billingMirrorItems);
    }
};

window.closeBillingMirror = function () {
    state.billingData._mirrorIndex = -1;
    render(); // re-render billing list
};

window.addBillingItem = function (type) {
    const form = document.getElementById('billing-mirror-add-form');
    if (!form) return;

    document.getElementById('billing-add-type').value = type;
    document.getElementById('billing-add-form-icon').textContent = type === 'sigtap' ? '📋' : '💊';
    document.getElementById('billing-add-form-type-label').textContent = type === 'sigtap' ? 'Procedimento SIGTAP' : 'Material/Medicamento TUSS';

    // Clear fields
    document.getElementById('billing-add-code').value = '';
    document.getElementById('billing-add-desc').value = '';
    document.getElementById('billing-add-qty').value = '1';
    document.getElementById('billing-add-value').value = '0';
    document.getElementById('billing-add-code-results').innerHTML = '';

    form.classList.remove('hidden');
    document.getElementById('billing-add-code').focus();
};

window.cancelAddBillingItem = function () {
    const form = document.getElementById('billing-mirror-add-form');
    if (form) form.classList.add('hidden');
};

window.confirmAddBillingItem = function () {
    const type = document.getElementById('billing-add-type')?.value || 'sigtap';
    const code = document.getElementById('billing-add-code')?.value?.trim() || '';
    const description = document.getElementById('billing-add-desc')?.value?.trim() || '';
    const qty = document.getElementById('billing-add-qty')?.value || '1';
    const value = document.getElementById('billing-add-value')?.value || '0';

    if (!code && !description) {
        Toast.error('Preencha o código ou descrição.');
        return;
    }

    window._billingMirrorItems.push({ type, code, description, qty: parseInt(qty), value: parseFloat(value) });

    // Re-render mirror
    const idx = state.billingData?._mirrorIndex;
    if (idx >= 0) window.openBillingMirror(idx);
    Toast.success('Item adicionado ao faturamento.');
};

window.removeBillingItem = function (itemIdx) {
    window._billingMirrorItems.splice(itemIdx, 1);
    const idx = state.billingData?._mirrorIndex;
    if (idx >= 0) window.openBillingMirror(idx);
};

window.searchMirrorCode = function (term) {
    billingDebounce(async () => {
        const container = document.getElementById('billing-add-code-results');
        const type = document.getElementById('billing-add-type')?.value || 'sigtap';
        if (!container || term.length < 2) {
            if (container) container.innerHTML = '';
            return;
        }
        container.innerHTML = '<p class="text-xs text-slate-400 py-1">Buscando...</p>';

        try {
            const data = await SusDataService.fetchData(type === 'sigtap' ? 'sigtap' : 'tuss');
            const termLower = term.toLowerCase();
            const results = (data || [])
                .filter(p => {
                    const c = (p.codigo || p.code || p.CODIGO || '').toLowerCase();
                    const n = (p.descricao || p.procedimento || p.name || p.DESCRICAO || '').toLowerCase();
                    return c.includes(termLower) || n.includes(termLower);
                })
                .slice(0, 6);

            if (results.length === 0) {
                container.innerHTML = '<p class="text-xs text-slate-400 py-1">Nenhum resultado.</p>';
                return;
            }

            const color = type === 'sigtap' ? 'indigo' : 'purple';
            container.innerHTML = results.map(p => {
                const code = p.codigo || p.code || p.CODIGO || '';
                const desc = p.descricao || p.procedimento || p.name || p.DESCRICAO || '';
                return `<div class="flex items-center gap-2 p-1.5 hover:bg-${color}-50 rounded cursor-pointer transition text-xs"
                    onclick="document.getElementById('billing-add-code').value='${code}'; document.getElementById('billing-add-desc').value='${desc.replace(/'/g, "\\'")}'; document.getElementById('billing-add-code-results').innerHTML='';">
                    <span class="font-mono bg-${color}-50 text-${color}-700 px-1.5 py-0.5 rounded border border-${color}-200 text-[10px]">${code}</span>
                    <span class="text-slate-600 truncate">${desc}</span>
                </div>`;
            }).join('');
        } catch (e) {
            container.innerHTML = '<p class="text-xs text-red-400 py-1">Erro na busca.</p>';
        }
    });
};

// ─── BUSCA RÁPIDA SIGTAP (Quick Search) ──────────────────────────
window.quickSearchSigtap = function (term) {
    billingDebounce(async () => {
        const container = document.getElementById('billing-quick-search-results');
        if (!container || term.length < 2) {
            if (container) container.innerHTML = '';
            return;
        }
        container.innerHTML = `
            <div class="flex items-center gap-2 p-3 text-slate-400 text-xs">
                <div class="w-4 h-4 border-2 border-blue-300 border-t-indigo-600 rounded-full animate-spin"></div>
                Buscando na tabela SIGTAP...
            </div>`;

        try {
            const data = await SusDataService.fetchData('sigtap');
            const termLower = term.toLowerCase();
            const results = (data || [])
                .filter(p => {
                    const code = (p.codigo || p.code || p.CODIGO || '').toLowerCase();
                    const name = (p.descricao || p.procedimento || p.name || p.DESCRICAO || '').toLowerCase();
                    return code.includes(termLower) || name.includes(termLower);
                })
                .slice(0, 10);

            if (results.length === 0) {
                container.innerHTML = `
                    <div class="p-3 text-center text-slate-400 text-xs">
                        Nenhum procedimento encontrado para "<strong>${term}</strong>".
                    </div>`;
                return;
            }

            container.innerHTML = results.map(p => {
                const code = p.codigo || p.code || p.CODIGO || '';
                const desc = p.descricao || p.procedimento || p.name || p.DESCRICAO || '';
                const valor = p.valor || p.value || p.VALOR || 0;
                const valorNum = parseFloat(valor) || 0;
                const safeDesc = desc.replace(/'/g, "\\'").replace(/"/g, '&quot;');

                return `
                <div class="flex items-center gap-3 p-3 hover:bg-blue-50 rounded-lg cursor-pointer transition group border-b border-slate-50 last:border-0"
                    onclick="window.quickAddSigtapItem('${code}', '${safeDesc}', ${valorNum})">
                    <div class="flex-shrink-0 w-8 h-8 bg-blue-100 rounded-lg flex items-center justify-center text-blue-600 text-xs font-bold group-hover:bg-blue-500 group-hover:text-white transition">
                        📋
                    </div>
                    <div class="flex-1 min-w-0">
                        <div class="flex items-center gap-2">
                            <span class="font-mono text-xs bg-blue-50 text-blue-700 px-2 py-0.5 rounded border border-blue-200 font-bold">${code}</span>
                            <span class="text-[10px] text-slate-400">SIGTAP</span>
                        </div>
                        <p class="text-xs text-slate-700 mt-0.5 truncate">${desc}</p>
                    </div>
                    ${valorNum > 0 ? `
                    <div class="flex-shrink-0 text-right">
                        <p class="text-xs font-bold text-emerald-700">R$ ${valorNum.toFixed(2).replace('.', ',')}</p>
                        <p class="text-[9px] text-slate-400">valor SUS</p>
                    </div>` : ''}
                    <div class="flex-shrink-0 text-blue-400 group-hover:text-blue-600 transition">
                        <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 4v16m8-8H4"/></svg>
                    </div>
                </div>`;
            }).join('');

        } catch (e) {
            console.error('[QuickSearch] Erro:', e);
            container.innerHTML = '<p class="text-xs text-red-400 p-3">Erro ao buscar tabela SIGTAP.</p>';
        }
    }, 250);
};

window.quickAddSigtapItem = function (code, description, value) {
    window._billingMirrorItems.push({
        type: 'sigtap',
        code,
        description,
        qty: 1,
        value: parseFloat(value) || 0
    });

    // Clear search
    const searchInput = document.getElementById('billing-quick-search');
    const resultsContainer = document.getElementById('billing-quick-search-results');
    if (searchInput) searchInput.value = '';
    if (resultsContainer) resultsContainer.innerHTML = '';

    // Re-render mirror
    const idx = state.billingData?._mirrorIndex;
    if (idx >= 0) window.openBillingMirror(idx);
    Toast.success(`Procedimento ${code} adicionado!`);
};

window.finalizeBillingMirror = async function () {
    const idx = state.billingData?._mirrorIndex;
    const records = state.billingData?.records || [];
    const record = records[idx];

    if (!record || !record.id) {
        Toast.error('Prontuário inválido.');
        return;
    }

    // Confirm
    const confirmedFaturar = await RegexUI.confirm(
        'Faturar Prontuário',
        'Deseja finalizar e marcar este prontuário como FATURADO? Esta ação impedirá cobranças duplicadas.',
        { confirmText: 'Sim, faturar', icon: 'question' }
    );
    if (!confirmedFaturar) return;

    try {
        const updateData = {
            billing_status: 'faturado',
            billing_items: window._billingMirrorItems,
            billing_finalized_at: new Date(),
            billing_finalized_by: state.user?.uid || '',
            billing_finalized_by_name: state.userDisplayName || ''
        };

        await updateDoc(
            doc(db, `institutions/${state.establishmentId}/atendimentos_historico`, record.id),
            updateData
        );

        // Update local state
        record.billing_status = 'faturado';
        record.billing_items = [...window._billingMirrorItems];
        record.billing_finalized_at = new Date();
        record.billing_finalized_by_name = state.userDisplayName || '';

        // Re-render mirror with updated status
        window.openBillingMirror(idx);
        Toast.success('Prontuário marcado como FATURADO com sucesso!');
    } catch (error) {
        console.error('[BillingMirror] Erro ao finalizar:', error);
        Toast.error('Erro ao finalizar faturamento. Verifique o console.');
    }
};

// ─── INTERNAMENTO BILLING ENGINE ─────────────────────────────────

window._billingIntItems = [];
window._billingIntSecondaryProcs = [];

window.loadBillingInternamentos = async function () {
    const month = parseInt(document.getElementById('billing-int-filter-month')?.value || new Date().getMonth() + 1);
    const year = parseInt(document.getElementById('billing-int-filter-year')?.value || new Date().getFullYear());

    state.billingIntData = { records: [], stats: {}, isLoading: true, selectedIndex: -1 };
    render();

    try {
        const startDate = new Date(year, month - 1, 1);
        const endDate = new Date(year, month, 0, 23, 59, 59);

        const q = query(
            collection(db, `institutions/${state.establishmentId}/internamentos_historico`),
            where('dischargeDate', '>=', Timestamp.fromDate(startDate)),
            where('dischargeDate', '<=', Timestamp.fromDate(endDate)),
            orderBy('dischargeDate', 'desc')
        );

        const snap = await getDocs(q);
        const records = snap.docs.map(d => ({ id: d.id, ...d.data() }));

        let billed = 0, pending = 0, totalDays = 0;
        records.forEach(r => {
            const parseTs = (ts) => ts ? (ts.seconds ? new Date(ts.seconds * 1000) : new Date(ts)) : null;
            const adm = parseTs(r.admissionDate || r.createdAt);
            const dis = parseTs(r.dischargeDate || r.finishTimestamp);
            const days = (adm && dis) ? Math.max(1, Math.ceil((dis - adm) / 86400000)) : 0;
            totalDays += days;

            if (r.billing_status === 'faturado') billed++;
            else pending++;
        });

        state.billingIntData = {
            records,
            stats: { total: records.length, billed, pending, totalDays },
            isLoading: false,
            selectedIndex: -1
        };
        render();
        Toast.success(`${records.length} internamento(s) encontrado(s).`);
    } catch (error) {
        console.error('[BillingInt] Erro:', error);
        state.billingIntData = { records: [], stats: {}, isLoading: false, selectedIndex: -1 };
        render();
        Toast.error('Erro ao consultar internamentos.');
    }
};

window.openBillingMirrorInt = function (idx) {
    const records = state.billingIntData?.records || [];
    const record = records[idx];
    if (!record) { Toast.error('Registro não encontrado.'); return; }

    state.billingIntData._mirrorIndex = idx;
    window._billingIntItems = record.billing_items ? [...record.billing_items] : [];
    window._billingIntSecondaryProcs = record.procedimentos_secundarios ? [...record.procedimentos_secundarios] : [];

    const viewEl = document.getElementById('billing-view');
    if (viewEl) viewEl.innerHTML = billingMirrorInt(record, window._billingIntItems);
};

window.closeBillingMirrorInt = function () {
    state.billingIntData._mirrorIndex = -1;
    render();
};

// CID search for internamento
window.searchIntCid = function (term) {
    billingDebounce(async () => {
        const container = document.getElementById('billing-int-cid-results');
        if (!container || term.length < 2) { if (container) container.innerHTML = ''; return; }
        container.innerHTML = '<p class="text-xs text-slate-400 py-1">Buscando...</p>';
        try {
            const data = await SusDataService.fetchData('cid_10');
            const tl = term.toLowerCase();
            const results = (data || []).filter(c => {
                const code = (c.codigo || c.code || c.CODIGO || '').toLowerCase();
                const name = (c.descricao || c.name || c.DESCRICAO || '').toLowerCase();
                return code.includes(tl) || name.includes(tl);
            }).slice(0, 6);
            container.innerHTML = results.length === 0 ? '<p class="text-xs text-slate-400">Nenhum resultado.</p>'
                : results.map(c => {
                    const code = c.codigo || c.code || c.CODIGO || '';
                    const desc = c.descricao || c.name || c.DESCRICAO || '';
                    return `<div class="flex items-center gap-2 p-1.5 hover:bg-violet-50 rounded cursor-pointer transition text-xs" onclick="document.getElementById('billing-int-cid').value='${code}'; document.getElementById('billing-int-cid-results').innerHTML='';">
                        <span class="font-mono bg-blue-50 text-blue-700 px-1.5 py-0.5 rounded border border-blue-200 text-[10px]">${code}</span>
                        <span class="text-slate-600 truncate">${desc}</span></div>`;
                }).join('');
        } catch (e) { container.innerHTML = '<p class="text-xs text-red-400">Erro.</p>'; }
    });
};

// Principal procedure search
window.searchIntProc = function (term, target) {
    billingDebounce(async () => {
        const container = document.getElementById(`billing-int-proc-${target}-results`);
        if (!container || term.length < 2) { if (container) container.innerHTML = ''; return; }
        container.innerHTML = '<p class="text-xs text-slate-400 py-1">Buscando...</p>';
        try {
            const data = await SusDataService.fetchData('sigtap');
            const tl = term.toLowerCase();
            const results = (data || []).filter(p => {
                const code = (p.codigo || p.code || p.CODIGO || '').toLowerCase();
                const name = (p.descricao || p.procedimento || p.name || p.DESCRICAO || '').toLowerCase();
                return code.includes(tl) || name.includes(tl);
            }).slice(0, 6);
            container.innerHTML = results.length === 0 ? '<p class="text-xs text-slate-400">Nenhum resultado.</p>'
                : results.map(p => {
                    const code = p.codigo || p.code || p.CODIGO || '';
                    const desc = p.descricao || p.procedimento || p.name || p.DESCRICAO || '';
                    return `<div class="flex items-center gap-2 p-1.5 hover:bg-violet-50 rounded cursor-pointer transition text-xs" onclick="document.getElementById('billing-int-proc-${target}').value='${code}'; document.getElementById('billing-int-proc-${target}-results').innerHTML='';">
                        <span class="font-mono bg-violet-50 text-violet-700 px-1.5 py-0.5 rounded border border-violet-200 text-[10px]">${code}</span>
                        <span class="text-slate-600 truncate">${desc}</span></div>`;
                }).join('');
        } catch (e) { container.innerHTML = '<p class="text-xs text-red-400">Erro.</p>'; }
    });
};

// Secondary procedures
window.addIntSecondaryProc = function () {
    const form = document.getElementById('billing-int-add-sec-form');
    if (form) { form.classList.remove('hidden'); document.getElementById('billing-int-sec-search')?.focus(); }
};

window.searchIntSecProc = function (term) {
    billingDebounce(async () => {
        const container = document.getElementById('billing-int-sec-search-results');
        if (!container || term.length < 2) { if (container) container.innerHTML = ''; return; }
        container.innerHTML = '<p class="text-xs text-slate-400 py-1">Buscando...</p>';
        try {
            const data = await SusDataService.fetchData('sigtap');
            const tl = term.toLowerCase();
            const results = (data || []).filter(p => {
                const code = (p.codigo || p.code || p.CODIGO || '').toLowerCase();
                const name = (p.descricao || p.procedimento || p.name || p.DESCRICAO || '').toLowerCase();
                return code.includes(tl) || name.includes(tl);
            }).slice(0, 6);
            container.innerHTML = results.length === 0 ? '<p class="text-xs text-slate-400">Nenhum resultado.</p>'
                : results.map(p => {
                    const code = p.codigo || p.code || p.CODIGO || '';
                    const desc = p.descricao || p.procedimento || p.name || p.DESCRICAO || '';
                    const val = p.valor || p.value || p.VALOR || 0;
                    const safeDesc = desc.replace(/'/g, "\\'");
                    return `<div class="flex items-center gap-2 p-1.5 hover:bg-violet-50 rounded cursor-pointer transition text-xs"
                        onclick="document.getElementById('billing-int-sec-code').value='${code}'; document.getElementById('billing-int-sec-desc').value='${safeDesc}'; document.getElementById('billing-int-sec-value').value='${val}'; document.getElementById('billing-int-sec-search').value='${code} - ${safeDesc}'; document.getElementById('billing-int-sec-search-results').innerHTML='';">
                        <span class="font-mono bg-violet-50 text-violet-700 px-1.5 py-0.5 rounded border border-violet-200 text-[10px]">${code}</span>
                        <span class="text-slate-600 truncate">${desc}</span></div>`;
                }).join('');
        } catch (e) { container.innerHTML = '<p class="text-xs text-red-400">Erro.</p>'; }
    });
};

window.confirmIntSecondaryProc = function () {
    const code = document.getElementById('billing-int-sec-code')?.value?.trim() || '';
    const desc = document.getElementById('billing-int-sec-desc')?.value?.trim() || '';
    const qty = parseInt(document.getElementById('billing-int-sec-qty')?.value || '1');
    const value = parseFloat(document.getElementById('billing-int-sec-value')?.value || '0');
    if (!code) { Toast.error('Selecione um procedimento.'); return; }
    window._billingIntSecondaryProcs.push({ code, description: desc, qty, value });
    const idx = state.billingIntData?._mirrorIndex;
    const record = state.billingIntData?.records?.[idx];
    if (record) record.procedimentos_secundarios = [...window._billingIntSecondaryProcs];
    if (idx >= 0) window.openBillingMirrorInt(idx);
    Toast.success(`Procedimento secundário ${code} adicionado.`);
};

window.removeIntSecondaryProc = function (i) {
    window._billingIntSecondaryProcs.splice(i, 1);
    const idx = state.billingIntData?._mirrorIndex;
    const record = state.billingIntData?.records?.[idx];
    if (record) record.procedimentos_secundarios = [...window._billingIntSecondaryProcs];
    if (idx >= 0) window.openBillingMirrorInt(idx);
};

// Billing items for internamento
window.addBillingItemInt = function (type) {
    const form = document.getElementById('billing-int-add-item-form');
    if (!form) return;
    document.getElementById('billing-int-add-type').value = type;
    document.getElementById('billing-int-add-icon').textContent = type === 'sigtap' ? '📋' : '💊';
    document.getElementById('billing-int-add-type-label').textContent = type === 'sigtap' ? 'Procedimento' : 'Material/Medicamento';
    document.getElementById('billing-int-add-code').value = '';
    document.getElementById('billing-int-add-desc').value = '';
    document.getElementById('billing-int-add-qty').value = '1';
    document.getElementById('billing-int-add-value').value = '0';
    document.getElementById('billing-int-add-code-results').innerHTML = '';
    form.classList.remove('hidden');
    document.getElementById('billing-int-add-code').focus();
};

window.searchIntItemCode = function (term) {
    billingDebounce(async () => {
        const container = document.getElementById('billing-int-add-code-results');
        const type = document.getElementById('billing-int-add-type')?.value || 'sigtap';
        if (!container || term.length < 2) { if (container) container.innerHTML = ''; return; }
        container.innerHTML = '<p class="text-xs text-slate-400 py-1">Buscando...</p>';
        try {
            const data = await SusDataService.fetchData(type === 'sigtap' ? 'sigtap' : 'tuss');
            const tl = term.toLowerCase();
            const results = (data || []).filter(p => {
                const c = (p.codigo || p.code || p.CODIGO || '').toLowerCase();
                const n = (p.descricao || p.procedimento || p.name || p.DESCRICAO || '').toLowerCase();
                return c.includes(tl) || n.includes(tl);
            }).slice(0, 6);
            container.innerHTML = results.length === 0 ? '<p class="text-xs text-slate-400">Nenhum resultado.</p>'
                : results.map(p => {
                    const code = p.codigo || p.code || p.CODIGO || '';
                    const desc = p.descricao || p.procedimento || p.name || p.DESCRICAO || '';
                    const val = p.valor || p.value || p.VALOR || 0;
                    const safeDesc = desc.replace(/'/g, "\\'");
                    return `<div class="flex items-center gap-2 p-1.5 hover:bg-violet-50 rounded cursor-pointer transition text-xs"
                        onclick="document.getElementById('billing-int-add-code').value='${code}'; document.getElementById('billing-int-add-desc').value='${safeDesc}'; document.getElementById('billing-int-add-value').value='${val}'; document.getElementById('billing-int-add-code-results').innerHTML='';">
                        <span class="font-mono bg-violet-50 text-violet-700 px-1.5 py-0.5 rounded border border-violet-200 text-[10px]">${code}</span>
                        <span class="text-slate-600 truncate">${desc}</span></div>`;
                }).join('');
        } catch (e) { container.innerHTML = '<p class="text-xs text-red-400">Erro.</p>'; }
    });
};

window.confirmIntBillingItem = function () {
    const type = document.getElementById('billing-int-add-type')?.value || 'sigtap';
    const code = document.getElementById('billing-int-add-code')?.value?.trim() || '';
    const description = document.getElementById('billing-int-add-desc')?.value?.trim() || '';
    const qty = parseInt(document.getElementById('billing-int-add-qty')?.value || '1');
    const value = parseFloat(document.getElementById('billing-int-add-value')?.value || '0');
    if (!code && !description) { Toast.error('Preencha código ou descrição.'); return; }
    window._billingIntItems.push({ type, code, description, qty, value });
    const idx = state.billingIntData?._mirrorIndex;
    if (idx >= 0) window.openBillingMirrorInt(idx);
    Toast.success('Item adicionado!');
};

window.removeIntBillingItem = function (i) {
    window._billingIntItems.splice(i, 1);
    const idx = state.billingIntData?._mirrorIndex;
    if (idx >= 0) window.openBillingMirrorInt(idx);
};

window.finalizeIntBillingMirror = async function () {
    const idx = state.billingIntData?._mirrorIndex;
    const records = state.billingIntData?.records || [];
    const record = records[idx];
    if (!record || !record.id) { Toast.error('Registro inválido.'); return; }

    const aihValue = document.getElementById('billing-int-aih')?.value?.trim() || '';
    const cidValue = document.getElementById('billing-int-cid')?.value?.trim() || '';
    const procPrincipal = document.getElementById('billing-int-proc-principal')?.value?.trim() || '';

    if (!aihValue) { Toast.error('Preencha o número da AIH.'); return; }
    const confirmedInt = await RegexUI.confirm(
        'Faturar Internação',
        'Deseja finalizar e marcar esta internação como FATURADA?',
        { confirmText: 'Sim, faturar', icon: 'question' }
    );
    if (!confirmedInt) return;

    try {
        const updateData = {
            aih_number: aihValue,
            diagnostico_cid: cidValue,
            procedimento_principal: procPrincipal,
            procedimentos_secundarios: window._billingIntSecondaryProcs,
            billing_items: window._billingIntItems,
            billing_status: 'faturado',
            billing_finalized_at: new Date(),
            billing_finalized_by: state.user?.uid || '',
            billing_finalized_by_name: state.userDisplayName || ''
        };

        await updateDoc(
            doc(db, `institutions/${state.establishmentId}/internamentos_historico`, record.id),
            updateData
        );

        Object.assign(record, updateData);
        record.billing_finalized_at = new Date();
        window.openBillingMirrorInt(idx);
        Toast.success('Internação marcada como FATURADA com sucesso!');
    } catch (error) {
        console.error('[BillingMirrorInt] Erro ao finalizar:', error);
        Toast.error('Erro ao finalizar. Verifique o console.');
    }
};

function setupAutoExpand() {
    document.querySelectorAll('.auto-expand').forEach(textarea => {
        if (textarea._autoExpandBound) return;
        textarea._autoExpandBound = true;
        const resize = () => {
            textarea.style.height = 'auto';
            textarea.style.height = Math.max(textarea.scrollHeight, 120) + 'px';
        };
        textarea.addEventListener('input', resize);
        resize(); // Initial size
    });
}

// Toggle Queue functions
window.toggleRadiologyQueue = function () {
    state.radiologyQueueCollapsed = !state.radiologyQueueCollapsed;
    render();
};

// ─── SIDEBAR TOGGLE ──────────────────────────────────────────────
window.toggleSidebar = function () {
    const sidebar = document.getElementById('app-sidebar');
    const header = document.getElementById('app-header');
    const content = document.getElementById('main-content-wrapper');
    const icon = document.getElementById('sidebar-collapse-icon');
    if (!sidebar) return;
    const isCollapsed = sidebar.classList.toggle('collapsed');
    const width = isCollapsed ? 'var(--sidebar-collapsed)' : 'var(--sidebar-width)';
    if (header) header.style.left = width;
    if (content) content.style.marginLeft = width;
    if (icon) icon.style.transform = isCollapsed ? 'rotate(180deg)' : '';
    localStorage.setItem('sidebarCollapsed', isCollapsed);
};

// Restore sidebar state on load
function restoreSidebarState() {
    if (localStorage.getItem('sidebarCollapsed') === 'true') {
        window.toggleSidebar();
    }
}

// ─── MOBILE BOTTOM SHEET ─────────────────────────────────────────
function setupMobileSheet() {
    const moreBtn = document.getElementById('mobile-more-btn');
    const sheet = document.getElementById('mobile-bottom-sheet');
    const overlay = document.getElementById('mobile-sheet-overlay');
    const closeBtn = document.getElementById('mobile-sheet-close');
    if (!moreBtn || !sheet || !overlay) return;

    function openSheet() {
        sheet.classList.remove('hidden');
        overlay.classList.remove('hidden');
        sheet.offsetHeight; // force reflow
        sheet.classList.add('visible');
        overlay.classList.add('visible');
    }

    function closeSheet() {
        sheet.classList.remove('visible');
        overlay.classList.remove('visible');
        setTimeout(() => {
            sheet.classList.add('hidden');
            overlay.classList.add('hidden');
        }, 300);
    }

    moreBtn.addEventListener('click', openSheet);
    overlay.addEventListener('click', closeSheet);
    if (closeBtn) closeBtn.addEventListener('click', closeSheet);

    // Close sheet when a nav item inside is clicked
    sheet.addEventListener('click', (e) => {
        const navItem = e.target.closest('.nav-btn');
        if (navItem) closeSheet();
    });
}

// ─── LIVE CLOCK ──────────────────────────────────────────────────
function startClock() {
    const clockEl = document.getElementById('header-clock');
    if (!clockEl) return;
    const update = () => {
        const now = new Date();
        clockEl.textContent = now.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    };
    update();
    setInterval(update, 1000);
}

// ─── STICKY PATIENT HEADER OBSERVER ─────────────────────────────
/**
 * Configura IntersectionObserver para mostrar/ocultar a tarjeta persistente
 * quando o cabeçalho do paciente sai da área visível do scroll.
 *
 * @param {string} observeId  - ID do elemento a ser observado (sai da tela → mostra tarjeta)
 * @param {string} stickyId   - ID da tarjeta persistente a mostrar/ocultar
 * @param {string|null} rootId - ID do container de scroll (null = viewport)
 */
function setupStickyObserver(observeId, stickyId, rootId) {
    const target = document.getElementById(observeId);
    const sticky = document.getElementById(stickyId);
    const root = rootId ? document.getElementById(rootId) : null;
    if (!target || !sticky) return;
    const key = `_stickyObs_${observeId}`;
    if (window[key]) window[key].disconnect();
    window[key] = new IntersectionObserver(
        ([entry]) => sticky.classList.toggle('hidden', entry.isIntersecting),
        { root, threshold: 0 }
    );
    window[key].observe(target);
}

// ─── WAIT TIME TICKER ────────────────────────────────────────────
function startWaitTicker() {
    const tick = () => {
        document.querySelectorAll('[data-wait-from]').forEach(el => {
            const secs = parseInt(el.dataset.waitFrom, 10);
            if (isNaN(secs)) return;
            const mins = Math.floor((Date.now() - secs * 1000) / 60000);
            if (el.dataset.waitFormat === 'long') {
                const hours = Math.floor(mins / 60);
                const days = Math.floor(hours / 24);
                el.textContent = days > 0 ? `${days}d ${hours % 24}h` : `${hours}h ${mins % 60}m`;
            } else {
                el.textContent = mins < 60 ? `${mins}min` : `${Math.floor(mins / 60)}h${mins % 60}m`;
            }
        });
    };
    setInterval(tick, 60000);
}

// ─── SIDEBAR UI UPDATE ───────────────────────────────────────────
function updateSidebarUI() {
    // Waiting count badge
    const waitingCount = state.patients.filter(p =>
        p.status === 'aguardando-triagem' ||
        p.status === 'aguardando-atendimento' ||
        p.status === 'aguardando-retorno'
    ).length;
    const badgeEl = document.getElementById('sidebar-waiting-count');
    if (badgeEl) badgeEl.textContent = waitingCount;

    // User name
    const nameEl = document.getElementById('header-user-name');
    const initialEl = document.getElementById('header-user-initial');
    if (nameEl && state.userDisplayName) nameEl.textContent = state.userDisplayName;
    if (initialEl && state.userDisplayName) initialEl.textContent = state.userDisplayName.charAt(0).toUpperCase();

    // Institution name
    const instEl = document.getElementById('sidebar-institution-name');
    const headerInstEl = document.getElementById('header-institution-name');
    const instName = state.config?.nomeInstituicao || 'Sistema Hospitalar';
    if (instEl) instEl.textContent = instName;
    if (headerInstEl) headerInstEl.textContent = instName;
}

// ─── STRUCTURED IMAGING EXAM FORM UTILITIES ──────────────────────────────────
import { collectSingleExam, collectFullRequest } from './ui/ExamRequestForm.js';

window._examModality = {};   // per-context modality state
window._pendingExams = {};   // per-context pending exams list (before submitting a request)

window.setExamModality = function (prefix, modality) {
    window._examModality[prefix] = modality;

    // Button styling update
    const modColors = { RX: 'purple', TC: 'blue', RNM: 'indigo', USG: 'teal', ECG: 'green' };
    ['rx', 'tc', 'rnm', 'usg', 'ecg'].forEach(m => {
        const btn = document.getElementById(`${prefix}-mod-${m}`);
        if (!btn) return;
        const isActive = m.toUpperCase() === modality;
        const color = modColors[m.toUpperCase()] || 'purple';
        btn.className = `exam-mod-btn py-1.5 px-2.5 text-xs font-bold rounded-lg border-2 transition-all hover:shadow ${isActive
            ? `border-${color}-400 bg-${color}-100 text-${color}-800 shadow-sm`
            : `border-gray-200 bg-white text-gray-600`
            }`;
    });

    // Show/hide contrast fields
    const contrastFields = document.getElementById(`${prefix}-contrast-fields`);
    const obsField = document.getElementById(`${prefix}-obs-field`);
    const incField = document.getElementById(`${prefix}-incidences-field`);
    const needsContrast = modality === 'TC' || modality === 'RNM';

    if (contrastFields) contrastFields.className = needsContrast ? 'grid grid-cols-2 gap-2 mb-2' : 'hidden grid grid-cols-2 gap-2 mb-2';
    if (obsField) obsField.className = needsContrast ? 'mb-2' : 'hidden mb-2';
    if (incField) incField.style.display = (modality === 'RX') ? '' : 'none';
};

/**
 * Adds a single exam to the pending list (Step 2 of the form)
 */
window.addExamToPending = function (prefix) {
    const result = collectSingleExam(prefix);
    if (result.error) { Toast.error(result.error); return; }

    if (!window._pendingExams[prefix]) window._pendingExams[prefix] = [];
    window._pendingExams[prefix].push(result.exam);

    // Update the pending exams display
    refreshPendingExamsUI(prefix);

    // Clear only the exam fields (not CID/justification)
    clearExamFieldsOnly(prefix);
    Toast.success(`${result.exam.modality} ${result.exam.bodyPart} adicionado à lista.`);
};

function refreshPendingExamsUI(prefix) {
    const container = document.getElementById(`${prefix}-pending-exams`);
    const countEl = document.getElementById(`${prefix}-pending-count`);
    const emptyMsg = document.getElementById(`${prefix}-pending-empty`);
    const pending = window._pendingExams[prefix] || [];

    if (countEl) countEl.textContent = `${pending.length} exame(s)`;
    if (emptyMsg) emptyMsg.style.display = pending.length > 0 ? 'none' : '';

    if (container) {
        // Remove old items (keep the empty message)
        container.querySelectorAll('.pending-exam-item').forEach(el => el.remove());

        pending.forEach((ex, i) => {
            const side = ex.side && ex.side !== 'N/A' ? ` (${ex.side})` : '';
            const inc = (ex.incidences || []).join(' + ');
            const contrast = ex.contrast === 'com' ? '💉 c/ contr.' : ex.contrast === 'com-sem' ? '💉 c/s contr.' : '';
            const modColors = { RX: 'bg-purple-200 text-purple-800', TC: 'bg-blue-200 text-blue-800', RNM: 'bg-blue-200 text-blue-800', USG: 'bg-teal-200 text-teal-800', ECG: 'bg-green-200 text-green-800' };

            const div = document.createElement('div');
            div.className = 'pending-exam-item flex items-center justify-between bg-blue-50 border border-blue-100 rounded-lg px-2 py-1.5 group';
            div.innerHTML = `
                <div class="flex items-center gap-2 min-w-0">
                    <span class="w-4 h-4 bg-blue-200 text-blue-800 rounded-full text-[9px] font-bold flex items-center justify-center shrink-0">${i + 1}</span>
                    <span class="text-[10px] font-black px-1 py-0.5 rounded ${modColors[ex.modality] || 'bg-gray-200 text-gray-800'}">${ex.modality}</span>
                    <span class="text-xs font-medium text-gray-800 truncate">${ex.bodyPart}${side}</span>
                    ${inc ? `<span class="text-[10px] text-purple-500">📐 ${inc}</span>` : ''}
                    ${contrast ? `<span class="text-[10px] text-blue-500">${contrast}</span>` : ''}
                </div>
                <button type="button" onclick="window.removePendingExam('${prefix}', ${i})"
                    class="opacity-0 group-hover:opacity-100 p-1 text-red-400 hover:text-red-600 rounded text-xs transition" title="Remover">✕</button>
            `;
            container.appendChild(div);
        });
    }
}

window.removePendingExam = function (prefix, index) {
    if (window._pendingExams[prefix]) {
        window._pendingExams[prefix].splice(index, 1);
        refreshPendingExamsUI(prefix);
    }
};

function clearExamFieldsOnly(prefix) {
    const fields = ['exam-body', 'exam-obs', 'exam-incidence-input', 'exam-contrast-type'];
    fields.forEach(f => {
        const el = document.getElementById(`${prefix}-${f}`);
        if (el) el.value = '';
    });
    const sideEl = document.getElementById(`${prefix}-exam-side`);
    if (sideEl) sideEl.selectedIndex = 0;
    const contrastEl = document.getElementById(`${prefix}-exam-contrast`);
    if (contrastEl) contrastEl.selectedIndex = 0;
    const chips = document.getElementById(`${prefix}-incidence-chips`);
    if (chips) chips.innerHTML = '';
}

window.clearExamForm = function (prefix) {
    clearExamFieldsOnly(prefix);
    // Also clear CID/justification and pending list
    const cidEl = document.getElementById(`${prefix}-req-cid`);
    const justEl = document.getElementById(`${prefix}-req-justification`);
    if (cidEl) cidEl.value = '';
    if (justEl) justEl.value = '';
    window._pendingExams[prefix] = [];
    refreshPendingExamsUI(prefix);
};

window.addIncidenceChip = function (prefix, value) {
    if (!value) return;
    const container = document.getElementById(`${prefix}-incidence-chips`);
    if (!container) return;
    const existing = Array.from(container.querySelectorAll('.incidence-chip')).map(c => c.dataset.value);
    if (existing.includes(value)) return;

    const chip = document.createElement('span');
    chip.className = 'incidence-chip inline-flex items-center gap-1 px-2 py-0.5 bg-purple-100 text-purple-800 rounded-full text-[11px] font-bold';
    chip.dataset.value = value;
    chip.innerHTML = `${value} <button type="button" onclick="this.parentElement.remove()" class="text-purple-400 hover:text-red-600 ml-0.5 font-black">×</button>`;
    container.appendChild(chip);

    const input = document.getElementById(`${prefix}-exam-incidence-input`);
    if (input) input.value = '';
};

// Setup incidence input listener (called after render)
function setupExamFormListeners() {
    ['rx', 'doc'].forEach(prefix => {
        const input = document.getElementById(`${prefix}-exam-incidence-input`);
        if (input && !input._listenerAdded) {
            input._listenerAdded = true;
            input.addEventListener('change', () => {
                if (input.value) window.addIncidenceChip(prefix, input.value);
            });
            input.addEventListener('keydown', (e) => {
                if (e.key === 'Enter') {
                    e.preventDefault();
                    if (input.value) window.addIncidenceChip(prefix, input.value);
                }
            });
        }
    });
}


function navigateTo(view) {
    // Admin pleno: redireciona "Configurações" para o painel de administração
    if (view === 'config' && state.permissions?.module_admin && state.establishmentId) {
        window.location.href = `institution_dashboard.html?id=${state.establishmentId}&tab=config`;
        return;
    }

    // Bloquear navegação via JS para rotas sem permissão
    if (state.permissions) {
        const p = state.permissions;
        const viewPermissions = {
            'reception': p.module_reception_view || p.module_reception_edit || p.module_reception,
            'triage': p.module_triage_view || p.module_triage_edit || p.module_triage,
            'doctor': p.module_medical_record_view || p.module_medical_record,
            'historico': p.module_medical_record_view || p.module_medical_record || p.module_admin_view || p.module_admin,
            'monitoring': p.module_reception_view || p.module_reception || p.module_admin_view || p.module_admin,
            'panel': true,
            'cadastro': p.module_reception_view || p.module_reception || p.module_triage_view || p.module_triage || p.module_medical_record_view || p.module_medical_record,
            'config': p.module_admin_view || p.module_admin,
            'billing': p.module_billing_view || p.module_billing || p.module_admin_view || p.module_admin,
            'reports': p.module_billing_view || p.module_billing || p.module_admin_view || p.module_admin,
            'nursing': p.module_nursing_view || p.module_nursing || p.module_admin_view || p.module_admin,
            'inpatient': p.module_inpatient_view || p.module_inpatient || p.module_admin_view || p.module_admin,
            'hygiene': p.module_hygiene_view || p.module_hygiene || p.module_admin_view || p.module_admin,
            'pharmacy': p.module_pharmacy_validate || p.module_pharmacy_stock || p.module_pharmacy_dispense || p.module_pharmacy_controlled || p.module_pharmacy || p.module_admin_view || p.module_admin
        };
        if (viewPermissions[view] === false) {
            Toast.error("Acesso negado a este módulo.");
            return;
        }
    }

    state.currentView = view;
    localStorage.setItem('lastView', view);

    // Sincronizar URL silenciosamente (History API)
    if (typeof window.updateAppURL === 'function') {
        window.updateAppURL(view);
    }

    dom.views.forEach(v => v.classList.remove('active'));
    const viewEl = document.getElementById(`${view}-view`);
    if (viewEl) viewEl.classList.add('active');

    // Sidebar + Mobile nav + Sheet active state
    dom.navButtons.forEach(btn => {
        if (btn.classList.contains('sidebar-nav-item')) {
            btn.classList.toggle('active', btn.dataset.view === view);
        } else if (btn.classList.contains('mobile-nav-item')) {
            btn.classList.toggle('active', btn.dataset.view === view);
        } else if (btn.classList.contains('sheet-nav-item')) {
            btn.classList.toggle('active', btn.dataset.view === view);
        } else {
            btn.classList.toggle('ring-2', btn.dataset.view === view);
        }
    });

    // Highlight "Mais" button when active view is not in the bottom bar
    const moreBtn = document.getElementById('mobile-more-btn');
    if (moreBtn) {
        const bottomBarViews = ['reception', 'triage', 'doctor', 'panel'];
        moreBtn.classList.toggle('active', !bottomBarViews.includes(view));
    }

    if (view === 'cadastro') {
        if (state.cadastro.patientToLoad) {
            loadPatientForEditing(state.cadastro.patientToLoad);
            state.cadastro.patientToLoad = null;
        } else {
            handleNewPatientForm();
        }
    }

    render();
}

// --- LISTENERS ---

function setupAllListeners() {
    // 1. Pacientes
    if (state.unsubscribe) state.unsubscribe();
    const q = query(collection(db, `institutions/${state.establishmentId}/patients`), orderBy("receptionTimestamp", "asc"));
    state.unsubscribe = onSnapshot(q, (snapshot) => {
        const newPatients = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));

        // Verificar chamadas para som — rastreia TODOS os pacientes chamados por timestamp individual
        if (!state._calledTimestamps) state._calledTimestamps = {};
        const newCalledPatients = newPatients.filter(p => p.status?.startsWith('chamado-'));

        for (const cp of newCalledPatients) {
            const prevTs = state._calledTimestamps[cp.id] || 0;
            // Precisão de milissegundos (seconds*1000 + nanoseconds/1e6) — só usar
            // `.seconds` faz duas chamadas no mesmo segundo empatarem e a mais nova
            // deixar de disparar o áudio (mesma classe de bug corrigida em panelCore.js).
            const newTs = cp.callTimestamp?.seconds
                ? cp.callTimestamp.seconds * 1000 + (cp.callTimestamp.nanoseconds || 0) / 1e6
                : 0;
            if (newTs > prevTs) {
                state._calledTimestamps[cp.id] = newTs;
                if (state.currentView === 'panel' && state.isPanelAudioActive) {
                    queueCallForPanel(cp);
                }
            }
        }
        // Limpa entradas de pacientes que já não estão chamados
        for (const id of Object.keys(state._calledTimestamps)) {
            if (!newCalledPatients.some(p => p.id === id)) {
                delete state._calledTimestamps[id];
            }
        }
        // Filtrar pacientes com soft-delete (isDeleted: true são removidos da fila ativa)
        state.patients = newPatients.filter(p => !p.isDeleted);

        // Auto-recall: reverter chamado-medico cujo callLockUntil já expirou
        const _now = Date.now();
        for (const p of state.patients) {
            if (p.status === 'chamado-medico' &&
                p.callLockUntil?.seconds &&
                p.callLockUntil.seconds * 1000 < _now) {
                updateDoc(doc(db, `institutions/${state.establishmentId}/patients`, p.id), {
                    status: 'aguardando-atendimento',
                    attendedBy: null,
                    callLockUntil: null
                }).catch(() => { });
            }
        }

        render();
    });

    // 2. Avisos
    setupAnnouncementsListener();
    // 3. Aviso Atual (Painel)
    setupCurrentAnnouncementListener();
    // 4. Histórico Hoje
    setupAttendedTodayListener();
    // 5. Internamentos Ativos
    setupInpatientsListener();
}

function setupAnnouncementsListener() {
    if (state.listeners.announcements) state.listeners.announcements();
    const q = query(collection(db, `institutions/${state.establishmentId}/announcementTemplates`), orderBy("createdAt", "desc"));
    state.listeners.announcements = onSnapshot(q, (snap) => {
        state.announcementTemplates = snap.docs.map(d => ({ id: d.id, ...d.data() }));
        if (state.currentView === 'announcements') render();
    });
}

function setupInpatientsListener() {
    if (state.listeners.inpatients) state.listeners.inpatients();
    const q = query(collection(db, `institutions/${state.establishmentId}/internamentos_ativos`), orderBy("admissionDate", "asc"));
    state.listeners.inpatients = onSnapshot(q, (snap) => {
        state.activeInpatients = snap.docs.map(d => ({ id: d.id, ...d.data() }));
        if (state.currentView === 'inpatient') render();
    });
    // Listener Internamentos Ativos
    if (state.permissions.module_inpatient || state.permissions.is_sys_admin) {
        const activeInpRef = collection(db, `institutions/${state.establishmentId}/internamentos_ativos`);
        state.listeners.activeInpatients = onSnapshot(activeInpRef, (snap) => {
            state.activeInpatients = snap.docs.map(d => ({ id: d.id, ...d.data() }));
            if (state.currentView === 'inpatient' || state.currentView === 'hygiene') render();
        });

        // Listener Estrutura Física
        const locsRef = collection(db, "hospital_locations");
        const locsQuery = query(locsRef, where("institution_id", "==", state.establishmentId), orderBy("position"));
        state.listeners.locations = onSnapshot(locsQuery, (snap) => {
            state.hospitalLocations = snap.docs.map(d => ({ id: d.id, ...d.data() }));
            if (state.currentView === 'inpatient' || state.currentView === 'hygiene') render();
        });
    }
}

function setupCurrentAnnouncementListener() {
    if (state.listeners.currentAnnouncement) state.listeners.currentAnnouncement();
    const ref = doc(db, `institutions/${state.establishmentId}/currentAnnouncement/latest`);
    state.listeners.currentAnnouncement = onSnapshot(ref, (docSnap) => {
        if (docSnap.exists()) {
            const data = docSnap.data();
            if (state.currentView === 'panel' && state.isPanelAudioActive) {
                if (!state.currentAnnouncement || state.currentAnnouncement.createdAt?.seconds !== data.createdAt?.seconds) {
                    state.currentAnnouncement = data;
                    // Usa a fila prioritária: aviso assume primeira posição após item atual
                    queueAnnouncementPriority(data.text, state.config?.ttsVolume);
                    render();
                    setTimeout(() => { state.currentAnnouncement = null; render(); }, 15000);
                }
            }
        }
    });
}

function setupAttendedTodayListener() {
    if (state.listeners.attendedToday) state.listeners.attendedToday();
    const nowBr = new Date(new Date().toLocaleString('en-US', { timeZone: 'America/Sao_Paulo' }));
    const todayStart = new Date(nowBr); todayStart.setHours(0, 0, 0, 0);
    const todayEnd = new Date(nowBr); todayEnd.setHours(23, 59, 59, 999);

    const q = query(
        collection(db, `institutions/${state.establishmentId}/atendimentos_historico`),
        where("finishTimestamp", ">=", todayStart),
        where("finishTimestamp", "<=", todayEnd),
        orderBy("finishTimestamp", "desc")
    );

    state.listeners.attendedToday = onSnapshot(q, (snap) => {
        state.attendedToday = snap.docs.map(d => ({ id: d.id, ...d.data() }));
        if (state.currentView === 'monitoring') render();
    });
}

function clearAllListeners() {
    if (state.unsubscribe) state.unsubscribe();
    Object.values(state.listeners).forEach(unsub => { if (unsub) unsub(); });
}

// --- EVENTOS GLOBAIS (CLIQUES) ---

document.body.addEventListener('click', async (e) => {
    // 1. Navegação
    const navBtn = e.target.closest('.nav-btn');
    if (navBtn) {
        if (navBtn.dataset.action === 'open-popup') {
            window.open('https://www.google.com/search?q=bulário+digital', 'Consulta', 'width=800,height=600');
            return;
        }
        navigateTo(navBtn.dataset.view);
        return;
    }

    // 2. Ações Gerais
    const btn = e.target.closest('button');
    if (!btn) return;
    const action = btn.dataset.action;
    const id = btn.dataset.id;
    if (!action) return;

    switch (action) {
        case 'logout': globalLogout(); break;
        case 'toggle-header': toggleHeader(); break;
        case 'activate-panel-audio':
            AudioService.init();
            AudioService.speak('ok', 0);
            state.isPanelAudioActive = true;
            render();
            break;

        // Ações de Cadastro
        case 'search-patient': handlePatientSearch('patient-search-input', 'patient-search-results-container'); break;
        case 'new-patient-form': handleNewPatientForm(); break;
        case 'save-new-patient':
        case 'save-patient-changes': handleSavePatient(action); break;
        case 'delete-permanent-patient': handleDeletePermanentPatient(); break;
        case 'select-patient': displayPatientData(btn.closest('li').dataset.id); break;

        // Recepção
        case 'search-patient-reception': handlePatientSearch('reception-search-input', 'reception-search-results'); break;
        case 'select-patient-reception': importPatientToReception(btn.closest('li').dataset.id); break;
        case 'open-reception-cadastro': window._receptionCadastroModal?.open(); break;
        case 'scan-qr-reception': window._qrScannerModal?.open(); break;
        case 'edit-imported-patient':
            state.cadastro.patientToLoad = id; // id aqui é o prontuário no botão
            navigateTo('cadastro');
            break;
        case 'calculate-age':
            const bdate = document.getElementById('patient-birthdate').value;
            document.getElementById('calculated-age').textContent = bdate ? Helpers.calculateAge(bdate) : '...';
            break;
        case 'send-to-radiology': await handleSendToRadiology(); break;

        // Fila
        case 'call-patient':
        case 'call-for-triage':
        case 'recall-triage':
        case 'recall-doctor':
        case 'call-radiology':
        case 'recall-radiology':
            const typeMap = {
                'call-patient': 'doctor', 'call-for-triage': 'triage',
                'recall-triage': 'triage', 'recall-doctor': 'doctor',
                'call-radiology': 'radiology', 'recall-radiology': 'radiology'
            };

            const isTriageCall = action === 'call-for-triage' || action === 'recall-triage';
            if (isTriageCall && action !== 'recall-triage') {
                const hasActiveTriage = state.patients.some(p => p.status === 'em-triagem' && p.triagedBy === state.user.uid);
                if (hasActiveTriage) {
                    Toast.error('Você já possui um atendimento de triagem em andamento. Finalize ou cancele o atual antes de chamar outro paciente.');
                    return;
                }
            }

            await makeCall(id, typeMap[action] || 'doctor');
            break;

        case 'start-triage':
            const hasActiveTriageStart = state.patients.some(p => p.status === 'em-triagem' && p.triagedBy === state.user.uid && p.id !== id);
            if (hasActiveTriageStart) {
                Toast.error('Você já possui um atendimento de triagem em andamento. Finalize ou cancele o atual antes de iniciar outro.');
                return;
            }
            await StatusEngine.executeTransition(id, STATUS.IN_TRIAGE, state.user.uid, { triagedBy: state.user.uid, callTimestamp: serverTimestamp() });
            window.selectTriagePatient(id);
            state.triageQueueCollapsed = true;
            render();
            break;
        case 'submit-triage-form':
            window.submitTriageForm(id);
            break;
        case 'reclassify-triage':
            // Open reclassification form for patient already awaiting doctor
            state.triageMode = 'reclassify';
            state.triageReclassifyPatientId = id;
            state.triageQueueCollapsed = true;
            render();
            break;
        case 'cancel-reclassify':
            state.triageMode = null;
            state.triageReclassifyPatientId = null;
            state.triageQueueCollapsed = false;
            render();
            break;
        case 'submit-reclassify-form':
            window.submitReclassifyForm(id);
            break;
        case 'attend-patient-direct': {
            const adPat = state.patients.find(pt => pt.id === id);
            if (!adPat) { Toast.error('Paciente não encontrado.'); break; }
            // Retorno vai para IN_RETURN; demais vão para IN_APPOINTMENT
            const adNext = (adPat.status === STATUS.AWAITING_RETURN || adPat.status === STATUS.CALLED_RETURN)
                ? STATUS.IN_RETURN
                : STATUS.IN_APPOINTMENT;
            await StatusEngine.executeTransition(id, adNext, state.user.uid, { attendedBy: state.user.uid, callTimestamp: serverTimestamp() });
            window.selectDoctorPatient(id);
            state.doctorQueueCollapsed = true;
            render();
            break;
        }
        case 'start-consultation': {
            const scPat = state.patients.find(pat => pat.id === id);
            if (!scPat) { Toast.error('Paciente não encontrado.'); break; }
            // Supports direct attend (from aguardando) or after call
            const scNext = (scPat.status === STATUS.CALLED_RETURN || scPat.status === STATUS.AWAITING_RETURN)
                ? STATUS.IN_RETURN
                : STATUS.IN_APPOINTMENT;
            try {
                await StatusEngine.executeTransition(id, scNext, state.user.uid, {
                    attendedBy: state.user.uid,
                    startAttendanceTimestamp: serverTimestamp()
                });
                window.selectDoctorPatient(id);
                state.doctorQueueCollapsed = true;
                render();
            } catch (e) { /* Error already shown by StatusEngine */ }
            break;
        }
        // atendimento radiologia
        case 'attend-radiology-ambulatorial':
            await StatusEngine.executeTransition(id, STATUS.IN_RX_AMBULATORIAL, state.user.uid, {
                attendedBy: state.user.uid,
                startAttendanceTimestamp: serverTimestamp()
            });
            state.radiologyQueueCollapsed = true;
            render();
            break;
        case 'attend-radiology-hospitalar':
            await StatusEngine.executeTransition(id, STATUS.IN_RX_HOSPITALAR, state.user.uid, {
                attendedBy: state.user.uid,
                startAttendanceTimestamp: serverTimestamp()
            });
            state.radiologyQueueCollapsed = true;
            render();
            break;
        case 'attend-radiology':
            // Legacy fallback
            await StatusEngine.executeTransition(id, STATUS.IN_RX_AMBULATORIAL, state.user.uid, {
                attendedBy: state.user.uid,
                startAttendanceTimestamp: serverTimestamp()
            });
            state.radiologyQueueCollapsed = true;
            render();
            break;
        case 'open-rx-attendance':
            state.radiologyQueueCollapsed = true;
            render();
            break;

        // ─── Lab Exam Modal ────────────────────────────────────────────
        case 'open-lab-exam-modal': {
            const labPat = state.patients.find(pt => pt.id === id);
            if (!labPat) { Toast.error('Paciente não encontrado.'); break; }
            window.openLabExamModal(labPat.id);
            break;
        }

        // ─── Exam Request Modal ────────────────────────────────────────
        case 'open-exam-modal': {
            const activeP = state.patients.find(pt => (pt.status === 'em-atendimento' || pt.status === 'em-retorno') && pt.attendedBy === state.user.uid);
            if (!activeP) { Toast.error('Nenhum paciente em atendimento ativo.'); break; }
            if (!state.examModal) {
                state.examModal = new ExamModal(state.establishmentId);
                await state.examModal.init();
            }
            state.examModal.onSave = async (request, editIndex) => {
                // care_timeline — FHIR ServiceRequest event
                if (editIndex < 0) {
                    addTimelineEvent(state.establishmentId, activeP.id, 'exam_request', {
                        examType:    request.examType    || request.modality || null,
                        description: request.description || request.bodyPart || null,
                        cid10:       request.cidCode     || null,
                        justification: request.justification || null,
                        isInternal:  request.examType === 'interno',
                    }, { sector: 'medico' });
                }
                const requests = [...(activeP.imagingRequests || [])];
                if (editIndex >= 0) {
                    requests[editIndex] = request;
                } else {
                    requests.push(request);
                }
                await updateDoc(doc(db, `institutions/${state.establishmentId}/patients/${activeP.id}`), { imagingRequests: requests });
                Toast.success(`Solicitação ${editIndex >= 0 ? 'atualizada' : 'salva'} com ${request.exams.length} exame(s).`);
            };
            state.examModal.open(activeP);
            break;
        }

        case 'print-exam-request': {
            const printRi = parseInt(btn.dataset.requestIndex);
            const printPat = state.patients.find(pt => (pt.status === 'em-atendimento' || pt.status === 'em-retorno') && pt.attendedBy === state.user.uid);
            if (printPat && printPat.imagingRequests?.[printRi]) {
                if (!state.examModal) {
                    state.examModal = new ExamModal(state.establishmentId);
                    await state.examModal.init();
                }
                const req = { ...printPat.imagingRequests[printRi], patient: { name: printPat.name, birthdate: printPat.birthdate, gender: printPat.gender, cpf: printPat.cpf, cns: printPat.cns, address: printPat.address } };
                state.examModal.printRequest(req);
            }
            break;
        }

        case 'edit-exam-request': {
            const editRi = parseInt(btn.dataset.requestIndex);
            const editPat = state.patients.find(pt => (pt.status === 'em-atendimento' || pt.status === 'em-retorno') && pt.attendedBy === state.user.uid);
            if (editPat && editPat.imagingRequests?.[editRi]) {
                if (!state.examModal) {
                    state.examModal = new ExamModal(state.establishmentId);
                    await state.examModal.init();
                }
                state.examModal.onSave = async (request, editIndex) => {
                    const requests = [...(editPat.imagingRequests || [])];
                    if (editIndex >= 0) requests[editIndex] = request;
                    await updateDoc(doc(db, `institutions/${state.establishmentId}/patients/${editPat.id}`), { imagingRequests: requests });
                    Toast.success('Solicitação atualizada.');
                };
                state.examModal.open(editPat, editPat.imagingRequests[editRi], editRi);
            }
            break;
        }

        case 'delete-exam-request': {
            const delRi = parseInt(btn.dataset.requestIndex);
            const delPat = state.patients.find(pt => (pt.status === 'em-atendimento' || pt.status === 'em-retorno') && pt.attendedBy === state.user.uid);
            if (delPat) {
                const requests = [...(delPat.imagingRequests || [])];
                requests.splice(delRi, 1);
                await updateDoc(doc(db, `institutions/${state.establishmentId}/patients/${delPat.id}`), { imagingRequests: requests });
                Toast.info('Solicitação excluída.');
            }
            break;
        }

        // ─── Hospital Prescription Modal ───────────────────────────────
        case 'open-hosp-presc-modal': {
            const hpPat = state.patients.find(pt => (pt.status === 'em-atendimento' || pt.status === 'em-retorno') && pt.attendedBy === state.user.uid);
            if (!hpPat) { Toast.error('Nenhum paciente em atendimento ativo.'); break; }
            if (!state.hospPrescModal) {
                state.hospPrescModal = new HospitalPrescriptionModal(state.establishmentId);
                await state.hospPrescModal.init();
            }
            state.hospPrescModal.onSave = async (prescription, editIndex) => {
                const prescs = [...(hpPat.hospitalPrescriptions || [])];

                // Mapear setor do paciente (se aplicável futuramente)
                const sectorConfig = {}; // TODO: buscar de state.hospitalLocations via paciente

                // Aplicar motor de validade dinâmico (Fallback 24h ou 07:00am)
                const expiresAtDate = calculateExpiration('INPATIENT', prescription.createdAt, sectorConfig);

                const finalPresc = {
                    ...prescription,
                    dispensationStatus: prescription.dispensationStatus || 'PENDING_DISPENSATION',
                    pharmacy_status: editIndex >= 0
                        ? (prescription.pharmacy_status || calcPharmacyStatus(prescription.items || []))
                        : calcPharmacyStatus(prescription.items || []),
                    expires_at: expiresAtDate ? expiresAtDate.toISOString() : null,
                    prescription_type: 'INPATIENT'
                };

                if (editIndex >= 0) prescs[editIndex] = finalPresc;
                else prescs.push(finalPresc);

                await updateDoc(doc(db, `institutions/${state.establishmentId}/patients/${hpPat.id}`), { hospitalPrescriptions: prescs });

                // care_timeline — FHIR MedicationRequest event (new prescriptions only)
                if (editIndex < 0) {
                    const items = prescription.items || [];
                    addTimelineEvent(state.establishmentId, hpPat.id, 'prescription', {
                        prescriptionType: 'INPATIENT',
                        itemCount: items.length,
                        medications: items.map(i => ({
                            name:      i.name      || null,
                            dose:      i.dose      || null,
                            via:       i.via       || null,
                            frequency: i.frequency || null,
                        })),
                        expiresAt: expiresAtDate ? expiresAtDate.toISOString() : null,
                    }, { sector: 'medico' });
                }

                Toast.success(`Prescrição hospitalar ${editIndex >= 0 ? 'atualizada' : 'salva'}.`);
            };
            state.hospPrescModal.open(hpPat);
            break;
        }

        case 'print-hosp-presc': {
            const hpIdx = parseInt(btn.dataset.prescIndex);
            const hpPat2 = state.patients.find(pt => (pt.status === 'em-atendimento' || pt.status === 'em-retorno') && pt.attendedBy === state.user.uid);
            if (hpPat2 && hpPat2.hospitalPrescriptions?.[hpIdx]) {
                if (!state.hospPrescModal) {
                    state.hospPrescModal = new HospitalPrescriptionModal(state.establishmentId);
                    await state.hospPrescModal.init();
                }
                const p = { ...hpPat2.hospitalPrescriptions[hpIdx], patient: { name: hpPat2.name, birthdate: hpPat2.birthdate, gender: hpPat2.gender, cpf: hpPat2.cpf, cns: hpPat2.cns } };
                state.hospPrescModal.printPrescription(p);
            }
            break;
        }

        case 'edit-hosp-presc': {
            const hpEditIdx = parseInt(btn.dataset.prescIndex);
            const hpEditPat = state.patients.find(pt => (pt.status === 'em-atendimento' || pt.status === 'em-retorno') && pt.attendedBy === state.user.uid);
            if (hpEditPat && hpEditPat.hospitalPrescriptions?.[hpEditIdx]) {
                if (!state.hospPrescModal) {
                    state.hospPrescModal = new HospitalPrescriptionModal(state.establishmentId);
                    await state.hospPrescModal.init();
                }
                state.hospPrescModal.onSave = async (prescription, editIndex) => {
                    const prescs = [...(hpEditPat.hospitalPrescriptions || [])];
                    const sectorConfig = {}; // TODO: buscar de state.hospitalLocations via paciente
                    const expiresAtDate = calculateExpiration('INPATIENT', prescription.createdAt, sectorConfig);

                    const finalPresc = {
                        ...prescription,
                        dispensationStatus: prescription.dispensationStatus || 'PENDING_DISPENSATION',
                        expires_at: expiresAtDate ? expiresAtDate.toISOString() : null,
                        prescription_type: 'INPATIENT'
                    };
                    if (editIndex >= 0) prescs[editIndex] = finalPresc;
                    await updateDoc(doc(db, `institutions/${state.establishmentId}/patients/${hpEditPat.id}`), { hospitalPrescriptions: prescs });
                    Toast.success('Prescrição hospitalar atualizada.');
                };
                state.hospPrescModal.open(hpEditPat, hpEditPat.hospitalPrescriptions[hpEditIdx], hpEditIdx);
            }
            break;
        }

        case 'delete-hosp-presc': {
            const hpDelIdx = parseInt(btn.dataset.prescIndex);
            const hpDelPat = state.patients.find(pt => (pt.status === 'em-atendimento' || pt.status === 'em-retorno') && pt.attendedBy === state.user.uid);
            if (hpDelPat) {
                const prescs = [...(hpDelPat.hospitalPrescriptions || [])];
                prescs.splice(hpDelIdx, 1);
                await updateDoc(doc(db, `institutions/${state.establishmentId}/patients/${hpDelPat.id}`), { hospitalPrescriptions: prescs });
                Toast.info('Prescrição hospitalar excluída.');
            }
            break;
        }

        case 'remove-exam-request': {
            const ctx2 = btn.dataset.context;
            const reqIdx = parseInt(btn.dataset.requestIndex);
            let rmPat;
            if (ctx2 === 'radiology') {
                rmPat = state.patients.find(pt => (pt.status === 'em-rx-ambulatorial' || pt.status === 'em-rx-hospitalar') && pt.attendedBy === state.user.uid);
            } else {
                rmPat = state.patients.find(pt => (pt.status === 'em-atendimento' || pt.status === 'em-retorno') && pt.attendedBy === state.user.uid);
            }
            if (rmPat) {
                const requests = [...(rmPat.imagingRequests || [])];
                requests.splice(reqIdx, 1);
                await updateDoc(doc(db, `institutions/${state.establishmentId}/patients/${rmPat.id}`), { imagingRequests: requests });
                Toast.info('Solicitação removida.');
            }
            break;
        }

        case 'remove-exam-from-request': {
            const ctx3 = btn.dataset.context;
            const rIdx = parseInt(btn.dataset.requestIndex);
            const eIdx = parseInt(btn.dataset.examIndex);
            let rmPat2;
            if (ctx3 === 'radiology') {
                rmPat2 = state.patients.find(pt => (pt.status === 'em-rx-ambulatorial' || pt.status === 'em-rx-hospitalar') && pt.attendedBy === state.user.uid);
            } else {
                rmPat2 = state.patients.find(pt => (pt.status === 'em-atendimento' || pt.status === 'em-retorno') && pt.attendedBy === state.user.uid);
            }
            if (rmPat2) {
                const requests = [...(rmPat2.imagingRequests || [])];
                if (requests[rIdx]) {
                    requests[rIdx].exams.splice(eIdx, 1);
                    if (requests[rIdx].exams.length === 0) requests.splice(rIdx, 1); // remove empty request
                    await updateDoc(doc(db, `institutions/${state.establishmentId}/patients/${rmPat2.id}`), { imagingRequests: requests });
                    Toast.info('Exame removido da solicitação.');
                }
            }
            break;
        }

        case 'set-exam-status': {
            const sReqIdx = parseInt(btn.dataset.requestIndex);
            const sExIdx = parseInt(btn.dataset.examIndex);
            const newStatus = btn.dataset.status;
            const statusPatient = state.patients.find(pt => (pt.status === 'em-rx-ambulatorial' || pt.status === 'em-rx-hospitalar') && pt.attendedBy === state.user.uid);
            if (statusPatient) {
                const requests = [...(statusPatient.imagingRequests || [])];
                if (requests[sReqIdx] && requests[sReqIdx].exams[sExIdx]) {
                    const exam = requests[sReqIdx].exams[sExIdx];
                    if (exam.status === newStatus) {
                        exam.status = 'pendente';
                        exam.naoRealizadoMotivo = '';
                    } else {
                        exam.status = newStatus;
                        if (newStatus === 'nao-realizado') {
                            exam.naoRealizadoMotivo = prompt('Motivo da não realização:') || '';
                        } else {
                            exam.naoRealizadoMotivo = '';
                        }
                    }
                    await updateDoc(doc(db, `institutions/${state.establishmentId}/patients/${statusPatient.id}`), { imagingRequests: requests });
                    Toast.info(`Exame marcado como ${newStatus === 'realizado' ? 'REALIZADO ✓' : newStatus === 'nao-realizado' ? 'NÃO REALIZADO ✕' : 'PENDENTE'}.`);
                }
            }
            break;
        }


        case 'print-ficha': {
            const targetPatientId = btn.dataset.id || btn.closest('button')?.dataset?.id;
            if (!targetPatientId) return;
            handlePrintPatientSheetPro(targetPatientId);
            break;
        }

        // Finalização
        case 'finish-consultation':
            window.finishDoctorConsultation(id);
            break;
        case 'delete-patient': showConfirmationModal('Remover da fila?', async () => {
            // Soft delete: marca o paciente como excluído sem remover o documento.
            // O onSnapshot filtra isDeleted:true da fila ativa; dado permanece no Firestore.
            await updateDoc(doc(db, `institutions/${state.establishmentId}/patients`, id), {
                isDeleted: true,
                deletedAt: serverTimestamp(),
                deletedBy: state.user.uid
            });
            hideModal();
        }); break;
        case 'no-show-triage': showConfirmationModal('Não compareceu?', async () => { await StatusEngine.executeTransition(id, STATUS.NO_SHOW_TRIAGE, state.user.uid, {}, { reason: 'Paciente não compareceu à chamada de triagem' }); hideModal(); }); break;
        case 'no-show-doctor': showConfirmationModal('Não compareceu?', async () => { await StatusEngine.executeTransition(id, STATUS.NO_SHOW_DOCTOR, state.user.uid, {}, { reason: 'Paciente não compareceu à chamada médica' }); hideModal(); }); break;
        case 'no-show-radiology': showConfirmationModal('Não compareceu?', async () => { await StatusEngine.executeTransition(id, STATUS.NO_SHOW_RX, state.user.uid, {}, { reason: 'Paciente não compareceu à chamada de radiologia' }); hideModal(); }); break;

        // Cancelamentos
        case 'cancel-call-doctor':
        case 'cancel-call-triage':
        case 'cancel-attendance':
        case 'cancel-call-radiology':
        case 'cancel-attend-radiology': {
            const patientToRevert = state.patients.find(p => p.id === id);
            if (patientToRevert) {
                await StatusEngine.revertToWaiting(id, patientToRevert.status, state.user.uid);
            }
            if (state.currentView === 'triage') {
                window.selectedTriagePatientId = null;
                state.triageQueueCollapsed = false;
            } else if (state.currentView === 'doctor') {
                window.selectedDoctorPatientId = null;
                state.doctorQueueCollapsed = false;
            } else if (state.currentView === 'radiology') {
                state.radiologyQueueCollapsed = false;
            } else if (state.currentView === 'nursing') {
                state.nursingQueueCollapsed = false;
            }
            Toast.info('Chamada cancelada. Paciente retornou à fila.');
            render();
            break;
        }

        // Modais Específicos
        case 'inpatient-admit': {
            const patId = document.getElementById('adm-patient-id')?.value;
            const bedId = document.getElementById('adm-bed-id')?.value || 'N/A';
            const admType = document.getElementById('adm-type')?.value;
            const docName = document.getElementById('adm-doctor')?.value;
            const cidVal = document.getElementById('adm-cid')?.value;
            if (!patId) { Toast.error('Selecione um paciente!'); break; }

            const waitlistPat = state.patients.find(p => p.id === patId);
            if (!waitlistPat) break;

            const docData = {
                patientId: waitlistPat.id,
                patientName: waitlistPat.name,
                patientCpf: waitlistPat.cpf || '',
                patientCns: waitlistPat.cns || '',
                patientBirth: waitlistPat.birthdate || '',
                bed: bedId,
                type: admType,
                doctorName: docName,
                admissionCid: cidVal,
                admissionDate: serverTimestamp(),
                status: 'internado',
            };

            // Remove da fila normal
            await StatusEngine.executeTransition(patId, STATUS.ADMITTED, state.user.uid, { internamentoTimestamp: serverTimestamp() });

            // Cria no subcoleção ativa
            const newRef = collection(db, `institutions/${state.establishmentId}/internamentos_ativos`);
            await addDoc(newRef, docData);

            // Espelho financeiro
            const mirrorRef = doc(db, `institutions/${state.establishmentId}/internamentos_historico`, patId + "_" + Date.now());
            await setDoc(mirrorRef, {
                ...docData,
                billing_status: 'em-aberto',
                created_at: serverTimestamp()
            });

            document.getElementById('inpatient-admission-modal')?.classList.add('hidden');
            Toast.success(`Admissão realizada. Paciente no ${(state.hospitalLocations.find(l => l.id === bedId)?.name || 'Leito ' + bedId)}!`);
            break;
        }


        case 'submit-triage-form':
            window.submitTriageForm(id);
            break;
        case 'submit-triage-priority':
            const prio = parseInt(btn.dataset.priority);
            await StatusEngine.executeTransition(id, STATUS.AWAITING_APPOINTMENT, state.user.uid, { priority: prio, triageTimestamp: serverTimestamp() });
            hideModal();
            break;
        case 'reclassify-risk':
            // Instead of opening a modal, we select them in the new UI
            window.selectTriagePatient(id);
            break;

        // (Removido duplicate 'submit-triage-form' duplicado que vinha aqui)

        // Radiology finish with destination
        case 'rx-finish-close': {
            const notes = document.getElementById('rx-notes')?.value || '';
            const finPat = state.patients.find(pt => pt.id === id);
            if (finPat) {
                await updateDoc(doc(db, `institutions/${state.establishmentId}/patients/${id}`), { rxNotes: notes });
            }
            await StatusEngine.executeTransition(id, STATUS.DISCHARGED_RX, state.user.uid, { rxFinishedAt: serverTimestamp() });
            state.radiologyQueueCollapsed = false;
            Toast.success('Atendimento encerrado. Paciente liberado.');
            render();
            break;
        }
        case 'rx-finish-to-triage': {
            const notes2 = document.getElementById('rx-notes')?.value || '';
            await updateDoc(doc(db, `institutions/${state.establishmentId}/patients/${id}`), { rxNotes: notes2 });
            await StatusEngine.executeTransition(id, STATUS.AWAITING_TRIAGE, state.user.uid, { priority: null, returnOrigin: 'Radiologia' });
            state.radiologyQueueCollapsed = false;
            Toast.success('Paciente encaminhado para Triagem.');
            render();
            break;
        }
        case 'rx-finish-to-doctor': {
            const notes3 = document.getElementById('rx-notes')?.value || '';
            await updateDoc(doc(db, `institutions/${state.establishmentId}/patients/${id}`), { rxNotes: notes3 });
            await StatusEngine.executeTransition(id, STATUS.AWAITING_RETURN, state.user.uid, { returnOrigin: 'Radiologia', returnTimestamp: serverTimestamp() });
            state.radiologyQueueCollapsed = false;
            Toast.success('Paciente encaminhado para Consultório Médico.');
            render();
            break;
        }
        case 'rx-finish-to-origin': {
            const notes4 = document.getElementById('rx-notes')?.value || '';
            const originPat = state.patients.find(pt => pt.id === id);
            const originName = originPat?.rxOrigin || originPat?.returnOrigin || 'Origem';
            await updateDoc(doc(db, `institutions/${state.establishmentId}/patients/${id}`), { rxNotes: notes4 });
            await StatusEngine.executeTransition(id, STATUS.AWAITING_RETURN, state.user.uid, { returnOrigin: 'Radiologia', returnTimestamp: serverTimestamp() });
            state.radiologyQueueCollapsed = false;
            Toast.success(`Paciente retornando para ${originName}.`);
            render();
            break;
        }

        // Config e Indicadores
        case 'save-config': handleSaveConfig(); break;
        case 'search-indicadores': handleSearchIndicadores(); break;
        case 'print-sheet': handlePrintPatientSheetPro(id); break;
        case 'print-sheet-pro': handlePrintPatientSheetPro(id); break;
        case 'print-aih': handlePrintAIH(id); break;
        case 'print-folha-admissao': window.handlePrintFolhaAdmissao(id); break;
        case 'print-label': handlePrintPatientLabel(); break;
        case 'print-wristband': handlePrintWristband(); break;
        case 'print-carteirinha': handlePrintCarteirinha(); break;
        case 'print-carteirinha-lote': openCarteirinhaLoteModal(); break;
        case 'create-announcement-template': saveAnnouncementTemplate(); break;
        case 'play-announcement': triggerAnnouncement(document.getElementById('announcement-text').value); break;
        case 'play-template-announcement':
            const tmpl = state.announcementTemplates.find(t => t.id === id);
            if (tmpl) triggerAnnouncement(tmpl.text);
            break;
        case 'delete-template-announcement': deleteAnnouncementTemplate(id); break;

        // SAME / Prontuários
        case 'search-same': handleSearchSAME(); break;
        case 'view-patient-same': handleViewPatientSAME(id); break;

        // Farmácia
        case 'load-pharmacy-data': initPharmacyModule(); break;
        case 'open-add-stock': openAddStockModal(); break;
        case 'close-add-stock': closeAddStockModal(); break;
        case 'pharmacy-switch-tab': {
            const tabName = btn.dataset.tab;
            if (tabName) handlePharmacyTabSwitch(tabName);
            break;
        }
        case 'dispense-prescription': {
            const patId = btn.dataset.patId;
            const prescIndex = parseInt(btn.dataset.prescIndex);
            handleDispensePrescription(patId, prescIndex);
            break;
        }
        case 'open-return-modal': {
            openMedicationReturnModal(btn);
            break;
        }
        case 'close-return-stock': {
            closeMedicationReturnModal();
            break;
        }

        case 'close-modal': hideModal(); break;

        // ─── Nursing Module Actions ──────────────────────────────────
        case 'nursing-attend': {
            const nursPat = state.patients.find(p => p.id === id && p.status === 'em-enfermaria');
            if (nursPat) {
                await updateDoc(doc(db, `institutions/${state.establishmentId}/patients/${id}`), {
                    nursingAttendedBy: state.user.uid
                });
                state.nursingQueueCollapsed = true;
                Toast.success('Atendimento de enfermagem iniciado.');
                render();
                setTimeout(() => { loadNursEvolDraft(id); loadNursVitalsDraft(id); }, 200);
            }
            break;
        }

        case 'nursing-call': {
            await makeCall(id, 'nursing');
            break;
        }

        case 'nursing-save-evolution': {
            const evoContent = document.getElementById('timeline-new-evolution')?.value?.trim();
            if (!evoContent) { Toast.error('Digite a evolução antes de salvar.'); break; }

            const userRoleLabel = state.userTitle?.trim() ? state.userTitle.trim().replace(/\s+$/, '') : 'Profissional';
            const authorRole = userRoleLabel.match(/^(Dr|Dra)/i) ? 'medico'
                : userRoleLabel.match(/^(Enf)/i) ? 'enfermeiro'
                    : 'tecnico';

            const entry = {
                id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
                type: 'evolution',
                timestamp: new Date().toISOString(),
                authorName: state.userDisplayName || 'Usuário',
                authorRole: authorRole,
                content: evoContent,
                metadata: {}
            };

            await updateDoc(doc(db, `institutions/${state.establishmentId}/patients/${id}`), {
                timeline: arrayUnion(entry)
            });

            // care_timeline — nursing_evolution Composition event (non-blocking)
            const evolEventType = authorRole === 'medico' ? 'medical_evolution'
                : authorRole === 'enfermeiro' ? 'nursing_evolution'
                : 'technician_note';
            addTimelineEvent(state.establishmentId, id, evolEventType, {
                text: evoContent,
            }, { sector: 'enfermagem' });

            clearNursEvolDraft(id);
            Toast.success('Evolução registrada na timeline.');
            render();
            break;
        }

        case 'nursing-administer-med': {
            const patId = btn.dataset.patientId;
            const pi = parseInt(btn.dataset.prescIndex);
            const mi = parseInt(btn.dataset.medIndex);
            nursingModule.executeAdministration(patId, pi, mi);
            break;
        }

        case 'nursing-save-vitals': {
            const pa = document.getElementById('nurs-pa')?.value || '';
            const fc = document.getElementById('nurs-fc')?.value || '';
            const fr = document.getElementById('nurs-fr')?.value || '';
            const temp = document.getElementById('nurs-temp')?.value || '';
            const spo2 = document.getElementById('nurs-spo2')?.value || '';
            const glic = document.getElementById('nurs-glic')?.value || '';

            if (!pa && !fc && !fr && !temp && !spo2 && !glic) {
                Toast.error('Preencha ao menos um sinal vital.'); break;
            }

            const parts = [];
            if (pa) parts.push(`PA ${pa}`);
            if (fc) parts.push(`FC ${fc}bpm`);
            if (fr) parts.push(`FR ${fr}irpm`);
            if (temp) parts.push(`T ${temp}°C`);
            if (spo2) parts.push(`SpO2 ${spo2}%`);
            if (glic) parts.push(`Glicemia ${glic}mg/dl`);

            const vitalsEntry = {
                id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
                type: 'vitals',
                timestamp: new Date().toISOString(),
                authorName: state.userDisplayName || 'Enfermagem',
                authorRole: 'enfermeiro',
                content: `Sinais Vitais: ${parts.join(' · ')}`,
                metadata: { pa, fc, fr, temp, spo2, glic }
            };

            await updateDoc(doc(db, `institutions/${state.establishmentId}/patients/${id}`), {
                timeline: arrayUnion(vitalsEntry)
            });

            // care_timeline — vital_signs Observation event
            const LOINC = { bpRaw: '55284-4', hr: '8867-4', fr: '9279-1', temp: '8310-5', spo2: '2708-6', glic: '2345-7' };
            const bpParts = pa ? pa.split(/[x\/]/) : [];
            addTimelineEvent(state.establishmentId, id, 'vital_signs', {
                bpRaw:   pa     || null,
                bpSys:   bpParts[0] ? parseFloat(bpParts[0]) : null,
                bpDia:   bpParts[1] ? parseFloat(bpParts[1]) : null,
                hr:      fc     ? parseFloat(fc)   : null,
                fr:      fr     ? parseFloat(fr)   : null,
                temp:    temp   ? parseFloat(temp) : null,
                spo2:    spo2   ? parseFloat(spo2) : null,
                glic:    glic   ? parseFloat(glic) : null,
                loincCodes: LOINC,
            }, { sector: 'enfermagem' });

            clearNursVitalsDraft(id);
            Toast.success('Sinais vitais registrados na timeline.');
            render();
            break;
        }

        case 'nursing-cancel': {
            await updateDoc(doc(db, `institutions/${state.establishmentId}/patients/${id}`), {
                nursingAttendedBy: null
            });
            state.nursingQueueCollapsed = false;
            Toast.info('Atendimento de enfermagem cancelado.');
            render();
            break;
        }

        case 'nursing-send-to-doctor': {
            await StatusEngine.executeTransition(id, STATUS.AWAITING_RETURN, state.user.uid, { returnOrigin: 'Enfermaria', returnTimestamp: serverTimestamp() });
            state.nursingQueueCollapsed = false;
            Toast.success('Paciente encaminhado para retorno médico.');
            render();
            break;
        }

        case 'nursing-discharge': {
            showConfirmationModal('Dar alta da enfermaria?', async () => {
                await StatusEngine.executeTransition(id, STATUS.DISCHARGED_NURSING, state.user.uid, { nursingDischargedAt: serverTimestamp() });
                state.nursingQueueCollapsed = false;
                hideModal();
                Toast.success('Paciente liberado da enfermaria.');
                render();
            });
            break;
        }

        case 'nursing-send-to-admission': {
            showConfirmationModal('Confirmar encaminhamento para internamento?', async () => {
                await StatusEngine.executeTransition(id, STATUS.AWAITING_ADMISSION, state.user.uid, {
                    nursingToAdmissionAt: serverTimestamp()
                });
                state.nursingQueueCollapsed = false;
                hideModal();
                Toast.success('Paciente encaminhado para internamento.');
                render();
            });
            break;
        }

        case 'nursing-toggle-queue': {
            state.nursingQueueCollapsed = !state.nursingQueueCollapsed;
            render();
            break;
        }
    }
});

// ── Enfermagem: Seleção em Lote ────────────────────────────────────────────

/** Atualiza visibilidade e contador do botão "Encerrar (N)". */
window.toggleBatchButton = function () {
    const checked = document.querySelectorAll('.patient-checkbox:checked');
    const btn = document.getElementById('btnBatchClose');
    const countSpan = document.getElementById('batchCount');
    if (!btn) return;
    if (checked.length > 0) {
        btn.classList.remove('hidden');
        btn.classList.add('flex');
        if (countSpan) countSpan.textContent = checked.length;
    } else {
        btn.classList.add('hidden');
        btn.classList.remove('flex');
    }
};

/**
 * Seleciona/deseleciona todos os checkboxes de uma seção individual
 * (acionado pelo checkbox no <thead> de cada tabela).
 */
window.toggleSectionSelectAll = function (source) {
    const tbody = source.closest('table')?.querySelector('tbody');
    if (!tbody) return;
    tbody.querySelectorAll('.patient-checkbox').forEach(cb => { cb.checked = source.checked; });
    window.toggleBatchButton();
};

/** Seleciona/deseleciona TODOS os checkboxes de todas as seções (select-all global, se usado). */
window.toggleSelectAll = function (source) {
    document.querySelectorAll('.patient-checkbox').forEach(cb => { cb.checked = source.checked; });
    document.querySelectorAll('.section-select-all').forEach(cb => { cb.checked = source.checked; });
    window.toggleBatchButton();
};

/** Coleta IDs marcados e chama batchCloseAttendances do nursingModule. */
window.handleBatchClose = function () {
    const selectedIds = Array.from(
        document.querySelectorAll('.patient-checkbox:checked')
    ).map(cb => cb.value);
    batchCloseAttendances(selectedIds);
};

// --- FORGOT PASSWORD ---
document.getElementById('forgot-password-btn')?.addEventListener('click', () => {
    document.getElementById('login-form').classList.add('hidden');
    document.getElementById('forgot-panel').classList.remove('hidden');
    const typedEmail = document.getElementById('login-email')?.value;
    if (typedEmail) document.getElementById('forgot-email').value = typedEmail;
});

document.getElementById('forgot-back-btn')?.addEventListener('click', () => {
    document.getElementById('forgot-panel').classList.add('hidden');
    document.getElementById('login-form').classList.remove('hidden');
    const feedback = document.getElementById('forgot-feedback');
    if (feedback) feedback.classList.add('hidden');
    const btn = document.getElementById('forgot-submit-btn');
    if (btn) { btn.classList.remove('hidden'); btn.disabled = false; btn.textContent = 'Enviar link de recuperação'; }
});

document.getElementById('forgot-submit-btn')?.addEventListener('click', handleForgotPassword);

// --- SUBMITS ---
document.body.addEventListener('submit', async (e) => {
    if (e.target.id === 'add-patient-form') {
        e.preventDefault();
        handleAddPatient(e.target);
    }
    else if (e.target.id === 'login-form') {
        e.preventDefault();
        const email = (e.target['login-email']?.value || '').trim();
        const pass  =  e.target['login-password']?.value || '';
        const btn   = document.getElementById('login-submit-btn');
        const errEl = document.getElementById('login-error');

        // Feedback visual imediato — impede cliques duplicados
        if (btn) { btn.disabled = true; btn.textContent = 'Entrando…'; }
        if (errEl) { errEl.textContent = ''; errEl.classList.add('hidden'); }

        try {
            await signInWithEmailAndPassword(auth, email, pass);
            // Sucesso: onAuthStateChanged assume o controle; botão não precisa de reset.
        } catch (err) {
            // Traduzir código Firebase → mensagem amigável em PT
            const msgs = {
                'auth/invalid-credential':        'E-mail ou senha incorretos.',
                'auth/invalid-email':             'Formato de e-mail inválido.',
                'auth/user-not-found':            'Nenhuma conta encontrada com este e-mail.',
                'auth/wrong-password':            'Senha incorreta. Verifique e tente novamente.',
                'auth/user-disabled':             'Esta conta foi desativada. Contacte o administrador.',
                'auth/too-many-requests':         'Muitas tentativas. Aguarde alguns minutos e tente de novo.',
                'auth/network-request-failed':    'Erro de conexão. Verifique sua internet.',
                'auth/missing-password':          'Digite a senha antes de continuar.',
            };
            const msg = msgs[err.code] || `Erro ao entrar (${err.code || 'desconhecido'}).`;
            if (errEl) { errEl.textContent = msg; errEl.classList.remove('hidden'); }
            // Reabilita o botão apenas em caso de falha
            if (btn) { btn.disabled = false; btn.textContent = 'Entrar'; }
        }
    }
    else if (e.target.id === 'register-form') {
        e.preventDefault();
        const email = e.target['register-email'].value;
        const pass = e.target['register-password'].value;
        const name = e.target['register-name'].value;
        try {
            const cred = await createUserWithEmailAndPassword(auth, email, pass);
            // setDoc(doc(db, "institutions", cred.user.uid), { name, email, createdAt: serverTimestamp() });
            Toast.success('Registado com sucesso!');
        } catch (err) { if (dom.registerError) dom.registerError.textContent = err.message; }
    }
});

// --- EVENTOS DE INPUT E CHANGE (Essenciais para Config e Cadastro) ---

// Função global de redirecionamento para o paciente após leitura de QR Code
window._processUniversalQRResult = function(result) {
    Toast.success('Paciente identificado via QR Code');
    
    const searchInput = document.getElementById('reception-search-input');
    // Se o portal ativo for Recepção (ou se houver input de recepção na tela)
    if ((state.activePortal === 'reception' || state.activePortal === 'admin') && searchInput) {
        searchInput.value = result.idPac;
        document.getElementById('reception-search-clear')?.classList.remove('hidden');
        handlePatientSearch('reception-search-input', 'reception-search-results');
    } else {
        // Redirecionamento universal (abre modal de dados do paciente)
        if (typeof displayPatientData === 'function') {
            displayPatientData(result.idPac);
        } else {
            window.location.hash = "#patient/" + result.idPac;
        }
    }
};

// Scanner de QR Code Universal (Interceção Global)
document.body.addEventListener('keypress', async (e) => {
    if (e.key === 'Enter') {
        const input = e.target;
        if (input && input.tagName === 'INPUT' && (input.type === 'text' || input.type === 'search')) {
            const val = input.value.trim();
            // Texto longo com Enter sugere scanner de QR Code
            if (val.length > 20) {
                e.preventDefault();
                
                try {
                    const secretKey = window._unitEncryptionKey || null;
                    const result = parseUniversalQRCode(val, secretKey);
                    
                    if (result.isValid) {
                        input.value = ''; // Limpa o input
                        console.log(`[QR SCANNER] Leitura de Paciente com sucesso! ID: ${result.idPac}`);
                        if(result.isEncrypted) {
                            console.log(`[QR SCANNER] Formato Seguro (AES-256) Atendimento: ${result.idAtd}`);
                        }
                        
                        window._processUniversalQRResult(result);
                        
                    } else {
                        // Limpa o input em caso de erro para não travar a busca
                        input.value = '';
                        Swal.fire({
                            icon: 'error',
                            title: 'Erro de Leitura',
                            text: result.error || 'QR Code inválido ou não reconhecido.'
                        });
                    }
                } catch (err) {
                    console.error('Erro na interceção do QR Code:', err);
                }
            }
        }
    }
});
document.body.addEventListener('input', (e) => {
    // Aplica máscaras (CPF, Data, etc) importadas do Helpers
    if (e.target.matches('input[data-mask]')) {
        Helpers.applyMask(e.target, e.target.dataset.mask);
    }
    // Atualiza label dos sliders de volume em tempo real
    if (e.target.matches('#tts-volume, #bell-volume')) {
        const label = document.getElementById(`${e.target.id}-label`);
        if (label) label.textContent = e.target.value;
        const key = e.target.id === 'tts-volume' ? 'ttsVolume' : 'bellVolume';
        state.config[key] = e.target.value;
    }

    if (e.target.closest('#triage-form-container')) {
        if (window.handleTriageChange) window.handleTriageChange(e.target);
    }

    // Doctor draft auto-save (Quill editors fire separately via text-change)
    if (e.target.matches('#doctor_assessment')) {
        // Captura o paciente no momento da digitação, não dentro do timeout —
        // evita salvar o rascunho sob o ID de outro paciente se a troca
        // acontecer antes do debounce disparar.
        const _assessmentSavePid = window.selectedDoctorPatientId;
        if (window._doctorDraftTimer) clearTimeout(window._doctorDraftTimer);
        window._doctorDraftTimer = setTimeout(() => saveDoctorDraft(_assessmentSavePid), 400);
    }

    // Desfecho do atendimento (radios) — auto-save
    if (e.target.matches('input[name="attendance-outcome"], input[name="permanencia-dest"]')) {
        saveDoctorDraft(window.selectedDoctorPatientId);
    }

    // AIH + Folha de Admissão — auto-save nos campos
    if (e.target.closest('#aih-form-fields')) {
        if (window._doctorDraftTimer) clearTimeout(window._doctorDraftTimer);
        window._doctorDraftTimer = setTimeout(() => { window.collectAihFromDom?.(); }, 400);
    }
    if (e.target.closest('#fa-form-fields')) {
        if (window._doctorDraftTimer) clearTimeout(window._doctorDraftTimer);
        window._doctorDraftTimer = setTimeout(() => { window.collectFaFromDom?.(); }, 400);
    }

    // Nursing evolution draft auto-save
    if (e.target.matches('#timeline-new-evolution')) {
        const pid = _resolveNursingAttendedPatientId();
        if (window._nursEvolDraftTimer) clearTimeout(window._nursEvolDraftTimer);
        window._nursEvolDraftTimer = setTimeout(() => saveNursEvolDraft(pid), 400);
    }

    // Nursing vitals draft auto-save
    if (e.target.matches('#nurs-pa, #nurs-fc, #nurs-fr, #nurs-temp, #nurs-spo2, #nurs-glic')) {
        const pid = _resolveNursingAttendedPatientId();
        if (window._nursVitalsDraftTimer) clearTimeout(window._nursVitalsDraftTimer);
        window._nursVitalsDraftTimer = setTimeout(() => saveNursVitalsDraft(pid), 400);
    }
});

// O textarea de evolução e os inputs de sinais vitais da enfermagem não têm nenhum
// ancestral com [data-patient-id] (só os botões de ação têm data-id), então o rascunho
// SEMPRE caía no fallback errado (window.selectedDoctorPatientId — o paciente do MÉDICO,
// não o da enfermagem), gravando a chave errada no localStorage e nunca sendo recuperado.
function _resolveNursingAttendedPatientId() {
    return state.patients?.find(p => p.nursingAttendedBy === state.user?.uid)?.id || null;
}

// Adicione 'async' aqui para permitir o upload
document.body.addEventListener('change', async (e) => {

    // AIH + Folha de Admissão — auto-save em selects (selects disparam 'change', não 'input')
    if (e.target.closest('#aih-form-fields')) {
        if (window._doctorDraftTimer) clearTimeout(window._doctorDraftTimer);
        window._doctorDraftTimer = setTimeout(() => { window.collectAihFromDom?.(); }, 400);
    }
    if (e.target.closest('#fa-form-fields')) {
        if (window._doctorDraftTimer) clearTimeout(window._doctorDraftTimer);
        window._doctorDraftTimer = setTimeout(() => { window.collectFaFromDom?.(); }, 400);
    }

    // 1. Configuração: Atualização dinâmica das salas
    if (e.target.matches('#room-count')) {
        const count = parseInt(e.target.value, 10);
        state.config.roomCount = count;
        renderRoomNameInputs(count);
    }

    if (e.target.closest('#triage-form-container')) {
        if (window.handleTriageChange) window.handleTriageChange(e.target);
    }

    // 2. Cadastro: Busca de CEP
    if (e.target.matches('#cep')) {
        const cep = e.target.value.replace(/\D/g, '');
        if (cep.length === 8) {
            try {
                const r = await fetch(`https://viacep.com.br/ws/${cep}/json/`);
                const d = await r.json();
                if (!d.erro) {
                    const fill = (id, val) => { const el = document.getElementById(id); if (el && val) el.value = val.toUpperCase(); };
                    fill('logradouro', d.logradouro);
                    fill('bairro', d.bairro);
                    fill('cidade', d.localidade);
                    fill('uf', d.uf);
                }
            } catch (_) { }
        }
    }

    // 3. Cadastro: Checkboxes de controle
    if (e.target.matches('#mae-nao-consta')) {
        const input = document.getElementById('nomeMae');
        input.disabled = e.target.checked;
        if (e.target.checked) input.value = '';
    }
    if (e.target.matches('#pai-nao-consta')) {
        const input = document.getElementById('nomePai');
        input.disabled = e.target.checked;
        if (e.target.checked) input.value = '';
    }
    if (e.target.matches('#sem-numero')) {
        const input = document.getElementById('numero');
        input.disabled = e.target.checked;
        if (e.target.checked) input.value = '';
    }

    // 4. Configuração: Upload REAL + Preview
    // --- UPLOAD DE LOGOS ---
    if (e.target.matches('#logo1-upload, #logo2-upload')) {
        const file = e.target.files[0];
        if (!file) return;

        // Identifica qual logo é (logo1 ou logo2)
        const logoKey = e.target.id.includes('logo1') ? 'logo1' : 'logo2';
        const previewId = logoKey + '-preview'; // ex: logo1-preview

        // 1. Preview Imediato (Visual)
        const img = document.getElementById(previewId);
        const span = img?.nextElementSibling; // O texto "Sem imagem"
        if (img) {
            img.src = URL.createObjectURL(file);
            img.classList.remove('hidden');
            if (span) span.classList.add('hidden');
        }

        // 2. Feedback de "Enviando..."
        Toast.info(`Enviando ${logoKey}...`);

        try {
            console.log(`Iniciando upload real do ${logoKey}...`);

            // 3. Upload para o Storage
            // (Certifique-se que a função uploadLogo está importada/definida)
            const downloadURL = await uploadLogo(file, logoKey);

            if (!downloadURL) throw new Error("URL de download vazia");

            console.log(`Sucesso! Nova URL: ${downloadURL}`);

            // 4. Salvar no Firestore (CRUCIAL)
            if (state.user && state.establishmentId) {
                const configRef = doc(db, `institutions/${state.establishmentId}/configurations/main`);

                // Salva apenas a URL, o navegador gerencia o cache da imagem
                await setDoc(configRef, {
                    [`${logoKey}_url`]: downloadURL
                }, { merge: true });

                state.config[`${logoKey}_url`] = downloadURL;
                updateHeaderUI(); // Atualiza a logo no cabeçalho imediatamente
                Toast.success("Logo atualizada com sucesso!");
            }

        } catch (error) {
            console.error("Erro no upload:", error);
            Toast.error("Erro ao salvar: " + error.message);
        }
    }
});
// --- LÓGICA DE NEGÓCIO ---

async function handleAddPatient(form) {
    const name = Helpers.sanitizeInput(form['patient-name'].value).toUpperCase();
    const birthdate = form['patient-birthdate'].value;

    if (!name || !birthdate) return Toast.error('Preencha nome e data.');

    // CPF e CNS: lê diretamente do formulário (campo preenchido manualmente
    // ou auto-preenchido via importação do cadastro permanente).
    const formCpf = (form['patient-cpf']?.value || '').trim();
    const formCns = (form['patient-cns']?.value || '').trim();

    const btn = form.querySelector('button[type="submit"]');
    btn.disabled = true; btn.textContent = "Salvando...";

    try {
        const visitId = await generateVisitId();
        const isReturn = form['is-return'].checked;
        const status = isReturn ? 'aguardando-retorno' : 'aguardando-triagem';
        const rec = window._importedPatientRecord || {};
        const sexo = document.getElementById('patient-sexo')?.value || rec.sexo || '';

        await addDoc(collection(db, `institutions/${state.establishmentId}/patients`), {
            name,
            birthdate,
            age: Helpers.calculateAge(birthdate),
            sexo,
            isPriority: form['is-priority'].checked,
            status,
            receptionTimestamp: serverTimestamp(),
            addedByName: state.userDisplayName || '',   // quem inseriu na fila (para ficha de atendimento)
            prontuario: form['imported-prontuario'].value || null,
            returnOrigin: isReturn ? 'Recepção' : null,
            visitId,
            // Dados completos do cadastro permanente + campos do formulário
            nomeCompleto: rec.nomeCompleto || name,
            cpf: formCpf || rec.cpf || '',
            cns: formCns || rec.cns || '',
            nomeMae: rec.nomeMae || '',
            nomePai: rec.nomePai || '',
            dataNascimento: rec.dataNascimento || birthdate,
            logradouro: rec.logradouro || '',
            numero: rec.numero || '',
            semNumero: rec.semNumero || false,
            bairro: rec.bairro || '',
            complemento: rec.complemento || '',
            cidade: rec.cidade || '',
            uf: rec.uf || '',
            cep: rec.cep || '',
            ibge: rec.ibge || '',
            tel1: rec.tel1 || '',
            tel2: rec.tel2 || '',
            racaCor: rec.corEtnia || '',
            permanentRecordId: rec.id || null,
        });

        window._importedPatientRecord = null;
        Toast.success('Paciente adicionado!');
        form.reset();
        document.getElementById('calculated-age').textContent = '';
        document.getElementById('reception-search-results').innerHTML = '';
        // Limpa campos CPF/CNS explicitamente (form.reset() pode não cobrir data-mask)
        const _cpfEl = document.getElementById('patient-cpf');
        const _cnsEl = document.getElementById('patient-cns');
        if (_cpfEl) _cpfEl.value = '';
        if (_cnsEl) _cnsEl.value = '';
        window._activateSexoQueueBtn?.('');
    } catch (e) {
        console.error(e);
        Toast.error('Erro ao salvar.');
    } finally {
        btn.disabled = false; btn.textContent = "Adicionar Paciente";
    }
}

async function handleSendToRadiology() {
    const form = document.getElementById('add-patient-form');
    if (!form) return;

    const name = Helpers.sanitizeInput(form['patient-name'].value).toUpperCase();
    const birthdate = form['patient-birthdate'].value;
    const isPriority = form['is-priority'].checked;
    const prontuario = form['imported-prontuario'].value || null;
    const rxCpf = (form['patient-cpf']?.value || '').trim();
    const rxCns = (form['patient-cns']?.value || '').trim();
    const rec = window._importedPatientRecord || {};

    if (!name || !birthdate) return Toast.error('Preencha nome e data de nascimento.');

    try {
        const visitId = await generateVisitId();
        await addDoc(collection(db, `institutions/${state.establishmentId}/patients`), {
            name, birthdate,
            age: Helpers.calculateAge(birthdate),
            isPriority,
            status: 'aguardando-rx-ambulatorial',
            receptionTimestamp: serverTimestamp(),
            prontuario,
            visitId,
            cpf: rxCpf || rec.cpf || '',
            cns: rxCns || rec.cns || '',
            nomeCompleto: rec.nomeCompleto || name,
        });
        Toast.success('Paciente enviado para Radiologia!');
        window._importedPatientRecord = null;
        form.reset();
        document.getElementById('calculated-age').textContent = '';
        document.getElementById('reception-search-results').innerHTML = '';
        const _cpfEl2 = document.getElementById('patient-cpf');
        const _cnsEl2 = document.getElementById('patient-cns');
        if (_cpfEl2) _cpfEl2.value = '';
        if (_cnsEl2) _cnsEl2.value = '';
    } catch (error) {
        console.error(error);
        Toast.error('Erro ao enviar para radiologia.');
    }
}

/**
 * Determina o destino de voz/texto de um chamado a partir do paciente.
 * Usada tanto por playCallSound (voz) quanto pelo painel (texto), garantindo
 * correspondência entre o que é dito e o que é exibido na tela.
 */
function buildCallDest(patient) {
    if (patient.calledByRoom) return patient.calledByRoom;
    const s = patient.status || '';
    if (s.includes('triagem')) return 'Sala de Triagem';
    if (s.includes('medico') || s.includes('retorno')) return 'Consultório Médico';
    if (s.includes('rx')) return 'Sala de Radiologia';
    return 'Atendimento';
}

/**
 * Resolve o nome e o ID do ambiente de chamada conforme o módulo.
 * O ID (locationId) é usado para vincular chamados às filas configuradas no painel TV.
 * Retorna { name, locationId }.
 */
function _resolveCallRoom(callType) {
    const _lookup = (rooms, id, defaultName) => {
        const loc = (rooms || []).find(r => r.id === id);
        return { name: loc?.name || (id ? id : defaultName), locationId: id || null };
    };
    if (callType === 'doctor') {
        const id = JSON.parse(localStorage.getItem('doctorSettings') || '{}').room || '';
        return _lookup(state.doctorRooms, id, 'Consultório Médico');
    }
    if (callType === 'triage') {
        const id = JSON.parse(localStorage.getItem('triageSettings') || '{}')['triage-station'] || '';
        return _lookup(state.triageRooms, id, 'Sala de Triagem');
    }
    if (callType === 'radiology') {
        const id = JSON.parse(localStorage.getItem('radiologySettings') || '{}')['radiology-station'] || '';
        return _lookup(state.radiologyRooms, id, 'Serviço de Radiologia');
    }
    if (callType === 'reception') {
        const id = JSON.parse(localStorage.getItem('receptionSettings') || '{}')['reception-station'] || '';
        return _lookup(state.receptionRooms, id, 'Recepção');
    }
    return { name: 'Atendimento', locationId: null };
}

/**
 * Valida se a sala está configurada para o módulo que vai emitir o chamado.
 * Retorna true se OK; false + Toast se a sala não estiver configurada.
 * Deve ser chamado ANTES de makeCall para evitar chamados sem calledByLocationId,
 * que quebram o vínculo com a fila da TV.
 *
 * @param {'doctor'|'triage'|'radiology'|'reception'} callType
 * @returns {boolean}
 */

// Cooldown por sala — chave: locationId (ou callType como fallback).
// Evita que a mesma sala dispare chamados em sequência muito rápida,
// prevenindo atropelamento de áudio e confusão no display da TV.
const _roomCallCooldowns = new Map();

async function makeCall(patientId, callType) {
    const patient = state.patients.find(p => p.id === patientId);
    if (!patient) return;

    // Verifica bloqueio por outro profissional
    if (patient.callLockUntil && patient.attendedBy && patient.attendedBy !== state.user.uid) {
        const lockTime = patient.callLockUntil.seconds ? patient.callLockUntil.seconds * 1000 : 0;
        if (lockTime > Date.now()) {
            Toast.error('Paciente já foi chamado por outro profissional. Aguarde ou selecione outro.');
            return;
        }
    }

    // Resolve o nome e ID do ambiente de acordo com o módulo que está chamando
    const { name: roomName, locationId } = _resolveCallRoom(callType);

    // Garantia de payload: calledByRoom e calledByLocationId são obrigatórios
    // para que a TV possa vincular o chamado à fila correta via getQueueIdForPatient.
    // Se locationId for null aqui (não deveria por causa do guard acima), usa o
    // nome como fallback legível para auditoria.
    const safeRoomName   = roomName   || 'Atendimento';
    const safeLocationId = locationId || null; // null é válido só em filas abertas (__all__)

    // ── Cooldown por sala ──────────────────────────────────────────────────
    // Intervalo mínimo configurável via state.config.callMinIntervalSec (default 15s).
    // Aplica-se por locationId — salas diferentes podem chamar ao mesmo tempo.
    const _minMs = Math.max(5_000, (state.config?.callMinIntervalSec ?? 15) * 1000);
    const _cdKey = safeLocationId || callType;
    const _elapsed = Date.now() - (_roomCallCooldowns.get(_cdKey) || 0);
    if (_elapsed < _minMs) {
        const _wait = Math.ceil((_minMs - _elapsed) / 1000);
        Toast.warning(`Aguarde ${_wait}s antes de chamar novamente desta sala.`);
        return;
    }

    // Build update payload
    const updates = {
        callTimestamp: serverTimestamp(),
        calledByRoom: safeRoomName,
        calledByLocationId: safeLocationId,  // vincula o chamado à fila do painel TV
        callLockUntil: Timestamp.fromDate(new Date(Date.now() + 5 * 60000)), // 5 min lock
        numeroChamados: increment(1),
        chamados: arrayUnion({
            ts: new Date().toISOString(),
            uid: state.user.uid,
            sala: safeRoomName,
            locationId: safeLocationId,
        })
    };

    // Detect recall scenario: patient already in a 'chamado-*' status called by this user
    const isRecallDoctor = callType === 'doctor' && (patient.status === STATUS.CALLED_DOCTOR || patient.status === STATUS.CALLED_RETURN);
    const isRecallTriage = callType === 'triage' && patient.status === STATUS.CALLED_TRIAGE;
    const isRecallRadiology = callType === 'radiology' && patient.status === STATUS.CALLED_RX_AMBULATORIAL;
    const isRecall = isRecallDoctor || isRecallTriage || isRecallRadiology;

    if (isRecall) {
        // Recall: apenas atualiza timestamps para re-disparar o áudio no Painel
        // Não altera o status do paciente
    } else if (callType === 'doctor') {
        const nextCallStatus = patient.status === STATUS.AWAITING_RETURN
            ? STATUS.CALLED_RETURN
            : STATUS.CALLED_DOCTOR;
        if (!canTransition(patient.status, nextCallStatus)) {
            Toast.error('Não é possível chamar este paciente no momento.');
            return;
        }
        updates.status = nextCallStatus;
        updates.attendedBy = state.user.uid;
    } else if (callType === 'triage') {
        updates.status = STATUS.CALLED_TRIAGE;
        updates.triagedBy = state.user.uid;
    } else if (callType === 'radiology') {
        updates.status = STATUS.CALLED_RX_AMBULATORIAL;
    }

    await updateDoc(doc(db, `institutions/${state.establishmentId}/patients`, patientId), updates);
    // Registra o timestamp do chamado bem-sucedido para o cooldown da sala
    _roomCallCooldowns.set(_cdKey, Date.now());
    queueCallForPanel({ ...patient, ...updates, calledByRoom: safeRoomName });
}

// ─── FILA UNIFICADA DE CHAMADOS E AVISOS ─────────────────────────────────────
//
// Cada item da fila é um dos dois formatos:
//   • Chamado de paciente  → objeto patient (tem .name, .status, etc.)
//   • Aviso com prioridade → { _isAnnouncement: true, text, volume }
//
// Avisos entram SEMPRE na posição 0 da fila (prioridade máxima), sendo
// anunciados imediatamente após o item em execução terminar.
// ─────────────────────────────────────────────────────────────────────────────
if (!state.callQueue) state.callQueue = [];
if (!state._panelCallHistory) state._panelCallHistory = [];
const _MAX_PANEL_HISTORY = 8;
let _isProcessingCallQueue = false;

// ─── PAINEL MODAL UNIFICADO (mount/destroy) ─────────────────────────────────
// Usa src/panel/* para renderizar o painel dentro do SPA exatamente com o
// mesmo motor da TV standalone. Áudio continua sendo tratado pela fila legada
// (queueCallForPanel/processCallQueue/playCallSound) — o motor novo é usado
// só para display, evitando duplicação de áudio.
let _modalPanelInstance = null;
async function mountModalPanel() {
    const host = document.getElementById('modal-panel-root');
    if (!host) return;
    if (_modalPanelInstance) return; // já montado

    try {
        const [{ SpaSession }, { PanelCore }, { mountPanelView }] = await Promise.all([
            import('./panel/panelSession.js'),
            import('./panel/panelCore.js'),
            import('./panel/panelView.js'),
        ]);

        const panelId = state.config?.defaultPanelId || null;
        const session = new SpaSession({
            db,
            instId: state.establishmentId,
            panelId,
            fallbackName: state.config?.nomeInstituicao || 'Painel',
        });
        const { instId, panelConfig, meta } = await session.getConfig();

        const view = await mountPanelView(host, { panelConfig, meta });
        const core = new PanelCore({
            db, instId, panelConfig,
            onUpdate: (s, deltas) => {
                view.update(s);
                // Chamados de paciente já são falados pelo listener legado (queueCallForPanel,
                // main.js ~3590) sempre que state.currentView==='panel' && isPanelAudioActive —
                // não repetir aqui para não anunciar o mesmo chamado duas vezes.
                // Avisos institucionais, porém, não tinham NENHUM caminho de áudio para quem
                // está vendo este painel embutido (só quem clicou "enviar" ouvia, localmente).
                if (deltas?.newAnnouncement?.text) {
                    queueAnnouncementPriority(deltas.newAnnouncement.text);
                }
            },
        });
        await core.start();

        _modalPanelInstance = {
            destroy() {
                try { core.stop(); } catch (_) { }
                try { view.destroy(); } catch (_) { }
            },
        };
    } catch (e) {
        console.warn('[mountModalPanel]', e);
    }
}
function destroyModalPanel() {
    if (_modalPanelInstance) {
        _modalPanelInstance.destroy();
        _modalPanelInstance = null;
    }
}
window._destroyModalPanel = destroyModalPanel;

/** Enfileira um chamado de paciente no fim da fila (ordem normal). */
function queueCallForPanel(patient) {
    state.callQueue.push(patient);
    if (!_isProcessingCallQueue) processCallQueue();
}

/**
 * Enfileira um aviso com prioridade: entra na posição 0 da fila, sendo
 * o próximo a ser anunciado após o item em execução terminar.
 * Avisos NÃO tocam o sino — apenas TTS imediato.
 *
 * @param {string} text
 * @param {number} [volume]
 */
function queueAnnouncementPriority(text, volume) {
    if (!text) return;
    const vol = volume ?? state.config?.ttsVolume ?? 8;
    state.callQueue.unshift({ _isAnnouncement: true, text, volume: vol });
    if (!_isProcessingCallQueue) processCallQueue();
}

async function processCallQueue() {
    _isProcessingCallQueue = true;
    while (state.callQueue.length > 0) {
        const item = state.callQueue.shift();

        if (item._isAnnouncement) {
            // Aviso: apenas TTS, sem sino
            await AudioService.speak(item.text, item.volume);
        } else {
            // Chamado de paciente: sino + TTS
            await playCallSound(item);
            // Registrar no histórico do painel
            const _dest = buildCallDest(item);
            const _now = new Date();
            const _time = `${String(_now.getHours()).padStart(2, '0')}:${String(_now.getMinutes()).padStart(2, '0')}`;
            state._panelCallHistory.unshift({ name: item.name || '—', destination: _dest, time: _time });
            if (state._panelCallHistory.length > _MAX_PANEL_HISTORY) state._panelCallHistory.pop();
            render(); // atualiza painel com novo histórico
        }

        // Pausa curta entre itens consecutivos para clareza auditiva
        if (state.callQueue.length > 0) {
            await new Promise(resolve => setTimeout(resolve, 1200));
        }
    }
    _isProcessingCallQueue = false;
}

function playCallSound(patient) {
    // buildCallDest garante que voz e painel usem o mesmo destino
    const dest = buildCallDest(patient);
    const textToSpeak = `${patient.name}, dirija-se para ${dest}.`;

    // playFile resolve APÓS o sino terminar → encadear TTS diretamente é correto
    return AudioService.playFile('audio/som-header.mp3', state.config.bellVolume)
        .catch(() => { })
        .then(() => AudioService.speak(textToSpeak, state.config.ttsVolume))
        .catch(() => { });
}

// --- CHAMAR NOVAMENTE (DENTRO DO FORMULÁRIO DE ATENDIMENTO) ---

window.recallCurrentPatient = function (callType) {
    let patientId;
    if (callType === 'triage') patientId = window.selectedTriagePatientId;
    else if (callType === 'doctor') patientId = window.selectedDoctorPatientId;
    else if (callType === 'radiology') {
        const rxPat = state.patients.find(p =>
            (p.status === 'em-rx-ambulatorial' || p.status === 'em-rx-hospitalar') && p.attendedBy === state.user.uid
        );
        patientId = rxPat?.id;
    }
    if (patientId) makeCall(patientId, callType);
};

// --- CONFIGURAÇÕES ---

async function handleSaveConfig() {
    if (!state.user) return;
    const saveButton = document.querySelector('[data-action="save-config"]');
    if (saveButton) { saveButton.disabled = true; saveButton.textContent = 'Salvando...'; }

    try {
        const inputs = document.querySelectorAll('.room-name-input');
        const roomsArray = Array.from(inputs).map(i => Helpers.sanitizeInput(i.value).toUpperCase());

        const newConfig = {
            ttsVolume: document.getElementById('tts-volume').value,
            bellVolume: document.getElementById('bell-volume').value,
            nomeInstituicao: Helpers.sanitizeInput(document.getElementById('config-nome').value),
            cnes: Helpers.sanitizeInput(document.getElementById('config-cnes').value),
            nomeMantenedora: Helpers.sanitizeInput(document.getElementById('config-mantenedora').value),
            nomeSecundaria: Helpers.sanitizeInput(document.getElementById('config-secundaria').value),
            endereco: Helpers.sanitizeInput(document.getElementById('config-endereco').value),
            cidade: Helpers.sanitizeInput(document.getElementById('config-cidade').value),
            uf: Helpers.sanitizeInput(document.getElementById('config-uf').value),
            contato1: Helpers.sanitizeInput(document.getElementById('config-contato1').value),
            contato2: Helpers.sanitizeInput(document.getElementById('config-contato2').value),
            adminName: Helpers.sanitizeInput(document.getElementById('config-admin-name').value),
            adminEmail: Helpers.sanitizeInput(document.getElementById('config-admin-email').value),
            roomCount: parseInt(document.getElementById('room-count').value, 10),
            rooms: roomsArray,
            strict_inventory_control: document.getElementById('config-strict-inventory')?.checked || false
        };

        const file1 = document.getElementById('logo1-upload').files[0];
        const file2 = document.getElementById('logo2-upload').files[0];
        if (file1) newConfig.logo1_url = await uploadLogo(file1, 'logo1');
        if (file2) newConfig.logo2_url = await uploadLogo(file2, 'logo2');

        // 1. Atualiza a configuração local da unidade
        await setDoc(doc(db, `institutions/${state.establishmentId}/configurations/main`), newConfig, { merge: true });

        // 2. Sincroniza dados principais com o documento de topo da Instituição (para o Super Admin ver)
        const institutionRef = doc(db, 'institutions', state.establishmentId);
        await updateDoc(institutionRef, {
            name: newConfig.nomeInstituicao,
            cnes: newConfig.cnes,
            mantenedora: newConfig.nomeMantenedora,
            adminName: newConfig.adminName,
            adminEmail: newConfig.adminEmail,
            strict_inventory_control: newConfig.strict_inventory_control,
            updatedAt: serverTimestamp()
        });

        state.config = { ...state.config, ...newConfig };

        updateHeaderUI();
        Toast.success('Configurações salvas!');
    } catch (error) {
        console.error(error);
        Toast.error('Erro ao salvar.');
    } finally {
        if (saveButton) { saveButton.disabled = false; saveButton.textContent = 'Salvar Configurações'; }
    }
}

async function uploadLogo(file, name) {
    if (!state.user || !state.establishmentId) throw new Error("Usuário não autenticado");
    const storageRef = ref(storage, `institutions/${state.establishmentId}/logos/${name}_${Date.now()}`);
    const snap = await uploadBytes(storageRef, file);
    return await getDownloadURL(snap.ref);
}

function renderRoomNameInputs(countArg) {
    const container = document.getElementById('room-names-container');
    if (!container) return;

    // 1. Define a quantidade: usa o argumento passado OU a configuração salva OU 5 (padrão)
    const count = countArg !== undefined ? parseInt(countArg, 10) : (state.config.roomCount || 5);

    // 2. Captura os valores que já estão digitados na tela para não perdê-los
    const existingInputs = document.querySelectorAll('.room-name-input');
    const currentValues = Array.from(existingInputs).map(input => input.value);

    // 3. Gera o HTML dinamicamente
    container.innerHTML = Array.from({ length: count }, (_, i) => {
        // Lógica para definir o valor do campo:
        // A. O que o usuário acabou de digitar (currentValues[i])
        // B. O que está salvo no banco (state.config.rooms[i])
        // C. Um valor padrão caso seja uma sala nova ("CONSULTÓRIO X")

        let value = currentValues[i];

        if (value === undefined) {
            // Se estamos adicionando uma sala nova que não existia na tela
            if (state.config.rooms && state.config.rooms[i]) {
                value = state.config.rooms[i];
            } else {
                value = `CONSULTÓRIO ${i + 1}`;
            }
        }

        return `
            <div class="mb-2">
                <label class="block text-sm font-medium text-gray-700">Sala ${i + 1}</label>
                <input type="text" 
                       class="mt-1 block w-full border rounded p-2 room-name-input" 
                       value="${value}">
            </div>
        `;
    }).join('');
}
// --- HELPERS E OUTROS ---


async function generateVisitId() {
    const now = new Date();
    const datePart = now.toISOString().slice(2, 10).replace(/-/g, '');
    const randomLetter = String.fromCharCode(65 + Math.floor(Math.random() * 26));
    const counterRef = doc(db, `institutions/${state.establishmentId}/daily_counters`, datePart);
    let count = 1;
    try {
        await runTransaction(db, async (t) => {
            const docC = await t.get(counterRef);
            if (!docC.exists()) t.set(counterRef, { count: 1 });
            else { count = docC.data().count + 1; t.update(counterRef, { count: increment(1) }); }
        });
    } catch (e) { count = Math.floor(Math.random() * 999); }
    return `${datePart}${randomLetter}${count.toString().padStart(3, '0')}`;
}

// ─── Cadastro Permanente — Prontuário Generator ─────────────────────────────
/**
 * Gera um prontuário único no formato AAMM-XXXX.
 * Usa alfabeto seguro (sem 0, O, 1, I) e verifica unicidade no Firestore.
 */
async function gerarProntuarioUnico(db, establishmentId) {
    const SAFE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    const now = new Date();
    const aa = String(now.getFullYear()).slice(-2);
    const mm = String(now.getMonth() + 1).padStart(2, '0');
    const prefix = aa + mm; // e.g. "2603"

    while (true) {
        let suffix = '';
        for (let i = 0; i < 4; i++) {
            suffix += SAFE_CHARS[Math.floor(Math.random() * SAFE_CHARS.length)];
        }
        const candidate = `${prefix}-${suffix}`;

        const colRef = collection(db, `institutions/${establishmentId}/permanent_records`);
        const existing = await getDocs(query(colRef, where('prontuario', '==', candidate), limit(1)));
        if (existing.empty) return candidate;
        // Collision (very rare) — retry
    }
}

// ─── Cadastro Permanente — Validators ──────────────────────────────────────
function _validateCPF(cpf) {
    const c = cpf.replace(/\D/g, '');
    if (c.length !== 11 || /^(\d)\1{10}$/.test(c)) return false;
    let sum = 0;
    for (let i = 0; i < 9; i++) sum += parseInt(c[i]) * (10 - i);
    let r = (sum * 10) % 11; if (r === 10 || r === 11) r = 0;
    if (r !== parseInt(c[9])) return false;
    sum = 0;
    for (let i = 0; i < 10; i++) sum += parseInt(c[i]) * (11 - i);
    r = (sum * 10) % 11; if (r === 10 || r === 11) r = 0;
    return r === parseInt(c[10]);
}

function _validateCNS(cns) {
    const c = cns.replace(/\D/g, '');
    if (c.length !== 15) return false;
    // CNS digits 1, 7 or 8 as first digit are valid
    if (!/^[1278]/.test(c)) return false;
    return true;
}

// ─── Modal de Cadastro rápido na Recepção ────────────────────────────────────
class ReceptionCadastroModal {
    open() {
        this.close(); // remove instância anterior se existir
        window._receptionCadastroModalActive = true;
        const canEdit = !!(state.permissions?.module_reception_edit || state.permissions?.is_sys_admin);
        const overlay = document.createElement('div');
        overlay.id = 'reception-cadastro-overlay';
        overlay.className = 'fixed inset-0 bg-black/60 z-[9998] flex items-center justify-center p-3';
        overlay.innerHTML = `
            <div class="bg-white rounded-xl shadow-2xl w-full max-w-5xl flex flex-col" style="height:92vh;max-height:92vh">
                <div class="flex items-center justify-between px-5 py-3 border-b bg-green-50 rounded-t-xl flex-shrink-0">
                    <h2 class="text-base font-bold text-green-800 flex items-center gap-2">
                        <svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5" viewBox="0 0 20 20" fill="currentColor"><path d="M8 9a3 3 0 100-6 3 3 0 000 6zM8 11a6 6 0 016 6H2a6 6 0 016-6z"/><path d="M16 7a1 1 0 10-2 0v1h-1a1 1 0 100 2h1v1a1 1 0 102 0v-1h1a1 1 0 100-2h-1V7z"/></svg>
                        Cadastrar Novo Paciente
                    </h2>
                    <button id="close-rcm-btn" class="text-gray-400 hover:text-gray-700 text-2xl font-bold leading-none w-8 h-8 flex items-center justify-center rounded-full hover:bg-green-100 transition" title="Fechar">×</button>
                </div>
                <div id="rcm-body" class="overflow-y-auto flex-1 p-1">
                    ${Templates.cadastro(canEdit)}
                </div>
            </div>`;
        document.body.appendChild(overlay);
        overlay.querySelector('#close-rcm-btn').addEventListener('click', () => this.close());
        overlay.addEventListener('click', e => { if (e.target === overlay) this.close(); });
    }
    close() {
        document.getElementById('reception-cadastro-overlay')?.remove();
        window._receptionCadastroModalActive = false;
    }
}

// ─── Modal de leitura de QR Code via câmera ──────────────────────────────────
class QrScannerModal {
    constructor() { this._active = false; this._stream = null; }
    async open() {
        this.close();
        const overlay = document.createElement('div');
        overlay.id = 'qr-scanner-overlay';
        overlay.className = 'fixed inset-0 bg-black/70 z-[9999] flex items-center justify-center p-4';
        overlay.innerHTML = `
            <div class="bg-white rounded-xl shadow-2xl w-full max-w-sm overflow-hidden">
                <div class="flex items-center justify-between px-4 py-3 border-b bg-gray-50">
                    <h2 class="text-sm font-bold text-gray-800 flex items-center gap-2">📷 Ler QR Code do paciente</h2>
                    <button id="close-qrs-btn" class="text-gray-400 hover:text-gray-700 text-2xl font-bold leading-none">×</button>
                </div>
                <div class="p-4">
                    <video id="qr-video" class="w-full rounded-lg bg-black" autoplay muted playsinline style="max-height:300px"></video>
                    <p id="qr-status" class="text-xs text-center text-gray-500 mt-2">Aproxime o QR Code da câmera…</p>
                </div>
            </div>`;
        document.body.appendChild(overlay);
        overlay.querySelector('#close-qrs-btn').addEventListener('click', () => this.close());
        this._active = true;
        try {
            this._stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
            const video = document.getElementById('qr-video');
            video.srcObject = this._stream;
            await video.play();
            this._scan(video);
        } catch (err) {
            document.getElementById('qr-status').textContent = 'Câmera não disponível: ' + (err.message || err);
        }
    }
    async _scan(video) {
        // Carregar jsQR dinamicamente
        if (!window.jsQR) {
            const s = document.createElement('script');
            s.src = 'https://cdn.jsdelivr.net/npm/jsqr@1.4.0/dist/jsQR.min.js';
            document.head.appendChild(s);
            await new Promise(r => { s.onload = r; s.onerror = r; });
        }
        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d');
        const tick = () => {
            if (!this._active || !document.getElementById('qr-video')) return;
            if (video.readyState === video.HAVE_ENOUGH_DATA) {
                canvas.width = video.videoWidth;
                canvas.height = video.videoHeight;
                ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
                const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
                const code = window.jsQR?.(imageData.data, imageData.width, imageData.height);
                if (code?.data) {
                    this._handleQRData(code.data);
                    return;
                }
            }
            requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
    }
    async _handleQRData(raw) {
        this.close();
        
        try {
            const secretKey = window._unitEncryptionKey || null;
            const result = parseUniversalQRCode(raw, secretKey);
            
            if (result.isValid) {
                console.log(`[CÂMERA SCANNER] Paciente lido com sucesso! ID: ${result.idPac}`);
                if(result.isEncrypted) {
                    console.log(`[CÂMERA SCANNER] Formato Seguro (AES-256) Atendimento: ${result.idAtd}`);
                }
                
                window._processUniversalQRResult(result);
                
            } else {
                Swal.fire({
                    icon: 'error',
                    title: 'QR Code Inválido',
                    text: result.error || 'Formato de QR Code não reconhecido pelo sistema.'
                });
            }
        } catch (err) {
            console.error('Erro ao processar QR Code via câmara:', err);
            Toast.error('Erro interno ao ler o QR Code.');
        }
    }
    close() {
        this._active = false;
        this._stream?.getTracks().forEach(t => t.stop());
        this._stream = null;
        document.getElementById('qr-scanner-overlay')?.remove();
    }
}

// ─── Fuzzy ranking helper (Levenshtein distance) ────────────────────────────
function _levenshtein(a, b) {
    const m = a.length, n = b.length;
    const dp = Array.from({ length: m + 1 }, (_, i) => [i, ...Array(n).fill(0)]);
    for (let j = 0; j <= n; j++) dp[0][j] = j;
    for (let i = 1; i <= m; i++)
        for (let j = 1; j <= n; j++)
            dp[i][j] = a[i - 1] === b[j - 1] ? dp[i - 1][j - 1]
                : 1 + Math.min(dp[i - 1][j], dp[i][j - 1], dp[i - 1][j - 1]);
    return dp[m][n];
}

// ─── Cadastro Permanente — Search (multi-criteria) ─────────────────────────
async function handlePatientSearch(inputId, resultsId) {
    const raw = document.getElementById(inputId).value.trim();
    if (raw.length < 3) return Toast.error('Digite ao menos 3 caracteres.');

    const resultsContainer = document.getElementById(resultsId);
    resultsContainer.innerHTML = '<span class="text-sm text-gray-400">🔍 Pesquisando...</span>';

    const colRef = collection(db, `institutions/${state.establishmentId}/permanent_records`);
    const digits = raw.replace(/\D/g, '');
    let snap;

    try {
        if (raw.length === 20 && /^[a-zA-Z0-9]+$/.test(raw)) {
            // Scanner QR Code injeta ID do Firestore diretamente (20 caracteres alfanuméricos)
            const docRef = doc(colRef, raw);
            const docSnap = await getDoc(docRef);
            snap = docSnap.exists() ? { docs: [docSnap] } : { empty: true, docs: [] };
        } else if (digits.length === 11) {
            // Looks like a CPF — search by cpf field
            snap = await getDocs(query(colRef, where('cpf_raw', '==', digits), limit(5)));
            if (snap.empty) {
                // Fallback: stored with mask
                snap = await getDocs(query(colRef, where('cpf', '==', raw), limit(5)));
            }
        } else if (digits.length === 15) {
            // Looks like a CNS
            snap = await getDocs(query(colRef, where('cns_raw', '==', digits), limit(5)));
        } else if (/^\d{6,8}$/.test(digits) && raw === digits) {
            // Looks like a prontuário number
            const pron = digits.padStart(8, '0');
            snap = await getDocs(query(colRef, where('prontuario', '==', pron), limit(1)));
        } else {
            // Name search — normalized prefix, limit 15 para ter margem para ranking
            const term = Helpers.normalizeText(raw);
            snap = await getDocs(query(colRef, orderBy('nomeCompleto_normalized'), startAt(term), endAt(term + '\uf8ff'), limit(15)));

            // Se o termo tem espaço, também testa busca invertida (sobrenome primeiro)
            if (raw.includes(' ')) {
                const words = term.split(/\s+/).filter(Boolean);
                const lastWord = words[words.length - 1];
                try {
                    const snap2 = await getDocs(query(colRef, orderBy('nomeCompleto_normalized'), startAt(lastWord), endAt(lastWord + '\uf8ff'), limit(8)));
                    const existingIds = new Set(snap.docs.map(d => d.id));
                    snap2.docs.forEach(d => { if (!existingIds.has(d.id)) snap.docs.push(d); });
                } catch (_) { }
            }
        }
    } catch (err) {
        console.error('[handlePatientSearch]', err);
        Toast.error('Erro na pesquisa.');
        resultsContainer.innerHTML = '';
        return;
    }

    let results = snap.docs.map(d => ({ id: d.id, ...d.data() }));

    // Ranking por similaridade Levenshtein para buscas por nome
    if (digits.length < 6) {
        const term = Helpers.normalizeText(raw);
        results = results
            .map(p => ({ ...p, _score: _levenshtein(term, (p.nomeCompleto_normalized || '').slice(0, term.length)) }))
            .sort((a, b) => a._score - b._score);
    }

    state.cadastro.searchResults = results;

    const isReception = (resultsId === 'reception-search-results');
    const action = isReception ? 'select-patient-reception' : 'select-patient';

    if (!state.cadastro.searchResults.length) {
        resultsContainer.innerHTML = `
            <p class="text-sm text-gray-500 italic mt-2">Nenhum paciente encontrado para "<strong>${raw}</strong>".</p>
            ${isReception ? `<button data-action="open-reception-cadastro" class="mt-2 bg-green-600 hover:bg-green-700 text-white text-sm font-bold px-4 py-2 rounded-lg shadow-sm transition flex items-center gap-2">
                <svg xmlns="http://www.w3.org/2000/svg" class="h-4 w-4" viewBox="0 0 20 20" fill="currentColor"><path fill-rule="evenodd" d="M10 3a1 1 0 011 1v5h5a1 1 0 110 2h-5v5a1 1 0 11-2 0v-5H4a1 1 0 110-2h5V4a1 1 0 011-1z" clip-rule="evenodd"/></svg>
                Cadastrar novo paciente
            </button>` : ''}`;
        return;
    }

    resultsContainer.innerHTML = `
        <ul class="mt-2 border rounded-lg divide-y overflow-hidden shadow-sm">
            ${state.cadastro.searchResults.map(p => {
        const initials = (p.nomeCompleto || '?').split(' ').slice(0, 2).map(w => w[0]).join('');
        return `
                <li data-id="${p.id}" class="flex items-center justify-between p-3 bg-white hover:bg-blue-50 transition">
                    <div class="flex items-center gap-3">
                        <div class="w-9 h-9 rounded-full bg-blue-100 text-blue-700 font-bold text-sm flex items-center justify-center flex-shrink-0">${initials}</div>
                        <div>
                            <div class="font-bold text-gray-800 text-sm">${p.nomeCompleto}</div>
                            <div class="text-xs text-gray-500">
                                DN: ${Helpers.formatBirthdateString(p.dataNascimento)}
                                ${p.prontuario ? ` · Pront. <span class="font-mono">${p.prontuario}</span>` : ''}
                                ${p.cpf ? ` · CPF: ${p.cpf}` : ''}
                            </div>
                        </div>
                    </div>
                    <button data-action="${action}" class="bg-blue-100 hover:bg-blue-600 hover:text-white text-blue-800 px-3 py-1.5 rounded-lg text-xs font-bold transition">Selecionar</button>
                </li>`;
    }).join('')}
        </ul>
    `;
}

function importPatientToReception(id) {
    const p = state.cadastro.searchResults.find(x => x.id === id);
    if (!p) return;

    // Guardar registro completo para uso em handleAddPatient
    window._importedPatientRecord = { ...p };

    document.getElementById('patient-name').value = p.nomeCompleto || '';
    document.getElementById('patient-birthdate').value = p.dataNascimento || '';
    document.getElementById('imported-prontuario').value = p.prontuario || '';
    // Preenche CPF e CNS automaticamente se existirem no cadastro permanente
    const _cpfField = document.getElementById('patient-cpf');
    const _cnsField = document.getElementById('patient-cns');
    if (_cpfField) _cpfField.value = p.cpf || '';
    if (_cnsField) _cnsField.value = p.cns || '';

    // Pré-selecionar sexo nos botões da fila
    if (p.sexo) setTimeout(() => window._activateSexoQueueBtn?.(p.sexo), 50);

    // Mostrar idade calculada
    if (p.dataNascimento) {
        const ageEl = document.getElementById('calculated-age');
        if (ageEl) ageEl.textContent = Helpers.calculateAge(p.dataNascimento);
    }

    const initials = (p.nomeCompleto || 'P').split(' ').slice(0, 2).map(w => w[0]).join('').toUpperCase();
    const age = p.dataNascimento ? Helpers.calculateAge(p.dataNascimento) : '';

    // Dados adicionais para exibição
    const endParts = [p.logradouro, p.semNumero ? 'S/N' : p.numero, p.complemento].filter(Boolean);
    const endLine = endParts.length ? endParts.join(', ') : '';
    const cidadeUF = [p.cidade, p.uf].filter(Boolean).join('/');

    document.getElementById('reception-search-results').innerHTML = `
        <div class="mt-3 bg-emerald-50 border border-emerald-200 rounded-xl p-4 shadow-sm">
            <div class="flex items-start gap-4">
                <div class="w-14 h-14 rounded-full bg-emerald-200 text-emerald-800 font-black text-2xl flex items-center justify-center flex-shrink-0">${initials}</div>
                <div class="flex-1 min-w-0">
                    <div class="flex items-center gap-2 flex-wrap">
                        <span class="text-xs bg-emerald-500 text-white px-2 py-0.5 rounded-full font-bold">✓ Confirmado</span>
                        ${p.prontuario ? `<span class="text-xs font-mono text-gray-500">Pront. ${p.prontuario}</span>` : ''}
                        ${p.sexo ? `<span class="text-xs font-bold px-2 py-0.5 rounded-full ${p.sexo === 'M' ? 'bg-blue-100 text-blue-700' : p.sexo === 'F' ? 'bg-pink-100 text-pink-700' : 'bg-purple-100 text-purple-700'}">${p.sexo === 'M' ? '♂ Masc' : p.sexo === 'F' ? '♀ Fem' : '⚧ Ind'}</span>` : ''}
                    </div>
                    <h4 class="text-base font-black text-gray-900 mt-1">${p.nomeCompleto}</h4>
                    <div class="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-0.5 mt-1.5 text-xs text-gray-600">
                        ${p.dataNascimento ? `<span>📅 ${Helpers.formatBirthdateString(p.dataNascimento)}${age ? ' · ' + age : ''}</span>` : ''}
                        ${p.cpf ? `<span>🪪 CPF: ${p.cpf}</span>` : ''}
                        ${p.cns ? `<span>🏥 CNS: ${p.cns}</span>` : ''}
                        ${p.nomeMae ? `<span>👩 Mãe: ${p.nomeMae}</span>` : ''}
                        ${p.nomePai ? `<span>👨 Pai: ${p.nomePai}</span>` : ''}
                        ${endLine ? `<span class="sm:col-span-2">📍 ${endLine}${cidadeUF ? ' — ' + cidadeUF : ''}</span>` : (cidadeUF ? `<span>📍 ${cidadeUF}</span>` : '')}
                    </div>
                </div>
                <div class="flex flex-col gap-1.5 flex-shrink-0">
                    <button data-action="edit-imported-patient" data-id="${p.prontuario}" class="text-xs bg-white border border-gray-300 hover:border-blue-400 text-gray-700 hover:text-blue-700 px-3 py-1.5 rounded-lg font-medium transition">✏️ Editar</button>
                    <button onclick="window._importedPatientRecord=null;document.getElementById('reception-search-results').innerHTML='';document.getElementById('patient-name').value='';document.getElementById('patient-birthdate').value='';document.getElementById('imported-prontuario').value='';document.getElementById('calculated-age').textContent='';const _c=document.getElementById('patient-cpf');const _n=document.getElementById('patient-cns');if(_c)_c.value='';if(_n)_n.value='';window._activateSexoQueueBtn?.('');" class="text-xs text-red-400 hover:text-red-600 text-center transition">Alterar</button>
                </div>
            </div>
        </div>
    `;
}

async function loadPatientForEditing(prontuario) {
    const docRef = doc(db, `institutions/${state.establishmentId}/permanent_records`, prontuario);
    const docSnap = await getDoc(docRef);
    if (docSnap.exists()) {
        const patient = { id: docSnap.id, ...docSnap.data() };
        state.cadastro.searchResults = [patient];
        displayPatientData(patient.id);
    } else {
        Toast.error('Paciente não encontrado.');
    }
}

async function displayPatientData(patientId) {
    const patient = state.cadastro.searchResults.find(p => p.id === patientId);
    if (!patient) return;

    state.cadastro.currentPatientId = patient.id;
    const form = document.getElementById('permanent-patient-form');
    if (!form) return;

    const setVal = (id, val) => { const el = document.getElementById(id); if (el) el.value = val || ''; };
    const setSelect = (id, val) => { const el = document.getElementById(id); if (el) { el.value = val || ''; } };

    setVal('prontuario', patient.prontuario);
    setVal('nomeCompleto', patient.nomeCompleto || patient.name);
    // dataNascimento: Firestore guarda ISO (YYYY-MM-DD), input mostra dd/mm/aaaa
    if (patient.dataNascimento && patient.dataNascimento.includes('-')) {
        const [y, m, d] = patient.dataNascimento.split('-');
        setVal('dataNascimento', `${d}/${m}/${y}`);
    } else {
        setVal('dataNascimento', patient.dataNascimento);
    }
    // Disparar cálculo do badge de idade
    document.getElementById('dataNascimento')?.dispatchEvent(new Event('input', { bubbles: true }));
    setVal('cns', patient.cns);
    setVal('cpf', patient.cpf);
    setVal('nomeMae', patient.maeNaoConsta ? '' : (patient.nomeMae || ''));
    setVal('nomePai', patient.paiNaoConsta ? '' : (patient.nomePai || ''));
    setVal('nacionalidade', patient.nacionalidade);
    setVal('municipioNascimento', patient.municipioNascimento);
    setSelect('ufNascimento', patient.ufNascimento);

    // sexo: hidden input + botões visuais
    const sexoHidden = document.getElementById('sexo');
    if (sexoHidden) sexoHidden.value = patient.sexo || '';
    if (window._activateSexoBtn) window._activateSexoBtn(patient.sexo || null);
    // New fields
    setSelect('corEtnia', patient.corEtnia);
    setVal('profissao', patient.profissao);

    setVal('cep', patient.cep);
    setVal('logradouro', patient.logradouro);
    setVal('numero', patient.semNumero ? 'S/N' : (patient.numero || ''));
    setVal('bairro', patient.bairro);
    setVal('complemento', patient.complemento);
    setVal('cidade', patient.cidade);
    setSelect('uf', patient.uf);
    setVal('ibge', patient.ibge);
    setVal('tel1', patient.tel1);
    setVal('tel2', patient.tel2);
    setVal('email', patient.email);

    // Contato de emergência
    setVal('emergency-name', patient.emergencyName);
    setSelect('emergency-relation', patient.emergencyRelation);
    setVal('emergency-tel', patient.emergencyTel);

    // Conferência de identidade
    const docVerifiedEl = document.getElementById('doc-verified');
    if (docVerifiedEl) docVerifiedEl.checked = patient.doc_verified || false;
    const lastVerifInfo = document.getElementById('last-verification-info');
    const lastVerifDate = document.getElementById('last-verification-date');
    if (lastVerifInfo && lastVerifDate && patient.doc_verified_at) {
        const ts = patient.doc_verified_at?.toDate ? patient.doc_verified_at.toDate() : new Date(patient.doc_verified_at);
        const verifiedByName = patient.doc_verified_name ? ` por ${patient.doc_verified_name}` : '';
        lastVerifDate.textContent = ts.toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) + verifiedByName;
        lastVerifInfo.classList.remove('hidden');
    } else if (lastVerifInfo) {
        lastVerifInfo.classList.add('hidden');
    }

    const maeNaoConsta = document.getElementById('mae-nao-consta');
    if (maeNaoConsta) { maeNaoConsta.checked = patient.maeNaoConsta || false; if (patient.maeNaoConsta) { const inp = document.getElementById('nomeMae'); if (inp) inp.disabled = true; } }
    const paiNaoConsta = document.getElementById('pai-nao-consta');
    if (paiNaoConsta) { paiNaoConsta.checked = patient.paiNaoConsta || false; if (patient.paiNaoConsta) { const inp = document.getElementById('nomePai'); if (inp) inp.disabled = true; } }
    const semNumero = document.getElementById('sem-numero');
    if (semNumero) { semNumero.checked = patient.semNumero || false; if (patient.semNumero) { const inp = document.getElementById('numero'); if (inp) inp.disabled = true; } }

    // Update sticky header
    const title = document.getElementById('form-title');
    if (title) title.textContent = patient.nomeCompleto || 'Editar Cadastro';
    const badge = document.getElementById('form-prontuario-badge');
    if (badge && patient.prontuario) { badge.textContent = `Pront. ${patient.prontuario}`; badge.classList.remove('hidden'); }
    const dot = document.getElementById('form-status-dot');
    if (dot) dot.classList.replace('bg-emerald-500', 'bg-blue-500');
    document.getElementById('form-buttons').innerHTML = `
        <button type="button" data-action="save-patient-changes" class="bg-blue-600 hover:bg-blue-700 text-white font-bold py-2 px-5 rounded-lg text-sm transition shadow-sm">💾 Salvar</button>
        <button type="button" data-action="delete-permanent-patient" class="bg-red-500 hover:bg-red-600 text-white font-bold py-2 px-4 rounded-lg text-sm transition">🗑️ Excluir</button>
    `;

    try {
        const visitsSnap = await getDocs(query(
            collection(db, `institutions/${state.establishmentId}/permanent_records/${patientId}/visits`),
            orderBy('createdAt', 'desc')
        ));
        const visits = visitsSnap.docs.map(d => ({ id: d.id, ...d.data() }));
        const historyContainer = document.getElementById('patient-visit-history');
        if (historyContainer && visits.length > 0) {
            historyContainer.innerHTML = `
                <div class="bg-white rounded-xl border border-gray-200 shadow-sm p-4">
                    <h3 class="text-sm font-bold text-gray-700 uppercase tracking-wide mb-3 border-b pb-2">📋 Histórico de Atendimentos (${visits.length})</h3>
                    <div class="space-y-2">
                        ${visits.map(v => `
                            <div class="flex items-center justify-between p-3 bg-gray-50 rounded-lg border text-sm">
                                <div>
                                    <span class="font-medium text-gray-800 font-mono">${v.visitId || v.id}</span>
                                    <span class="text-gray-400 ml-2">${v.createdAt?.toDate?.().toLocaleDateString('pt-BR') || '-'}</span>
                                </div>
                                <span class="text-xs px-2 py-1 rounded-full bg-blue-100 text-blue-800">${v.status || 'finalizado'}</span>
                            </div>
                        `).join('')}
                    </div>
                </div>
            `;
        } else if (historyContainer) {
            historyContainer.innerHTML = '';
        }
    } catch (err) { console.error('Error loading visit history:', err); }
}

function collectPatientFormData() {
    const getVal = (id) => { const el = document.getElementById(id); return el ? el.value.trim() : ''; };
    const getChecked = (id) => { const el = document.getElementById(id); return el ? el.checked : false; };
    const stripMask = (v) => v.replace(/\D/g, '');

    const cpfRaw = stripMask(getVal('cpf'));
    const cnsRaw = stripMask(getVal('cns'));
    const tel1Raw = stripMask(getVal('tel1'));
    const tel2Raw = stripMask(getVal('tel2'));
    const emergencyTelRaw = stripMask(getVal('emergency-tel'));
    const nomeCompleto = getVal('nomeCompleto').toUpperCase();

    // sexo is now a <select>
    const sexo = getVal('sexo') || '';

    const data = {
        nomeCompleto,
        nomeCompleto_normalized: Helpers.normalizeText(nomeCompleto),
        dataNascimento: (() => {
            const raw = getVal('dataNascimento');
            if (raw.length === 10 && raw.includes('/')) {
                const [dd, mm, yyyy] = raw.split('/');
                return `${yyyy}-${mm}-${dd}`;
            }
            return raw;
        })(),
        sexo,
        corEtnia: getVal('corEtnia'),
        profissao: getVal('profissao').toUpperCase(),
        // Store both display (masked) and raw (digits-only) for querying
        cpf: getVal('cpf'),
        cpf_raw: cpfRaw,
        cns: getVal('cns'),
        cns_raw: cnsRaw,
        nomeMae: getChecked('mae-nao-consta') ? 'NÃO CONSTA' : getVal('nomeMae').toUpperCase(),
        maeNaoConsta: getChecked('mae-nao-consta'),
        nomePai: getChecked('pai-nao-consta') ? 'NÃO CONSTA' : getVal('nomePai').toUpperCase(),
        paiNaoConsta: getChecked('pai-nao-consta'),
        nacionalidade: getVal('nacionalidade'),
        municipioNascimento: getVal('municipioNascimento'),
        ufNascimento: getVal('ufNascimento'),
        cep: getVal('cep'),
        logradouro: getVal('logradouro').toUpperCase(),
        numero: getChecked('sem-numero') ? 'S/N' : getVal('numero'),
        semNumero: getChecked('sem-numero'),
        bairro: getVal('bairro').toUpperCase(),
        complemento: getVal('complemento'),
        cidade: getVal('cidade').toUpperCase(),
        uf: getVal('uf'),
        ibge: getVal('ibge'),
        tel1: getVal('tel1'),
        tel1_raw: tel1Raw,
        tel2: getVal('tel2'),
        tel2_raw: tel2Raw,
        email: getVal('email').toLowerCase(),
        // Contato de emergência
        emergencyName: getVal('emergency-name').toUpperCase(),
        emergencyRelation: getVal('emergency-relation'),
        emergencyTel: getVal('emergency-tel'),
        emergencyTel_raw: emergencyTelRaw,
        updatedAt: new Date()
    };

    // Conferência de identidade documental
    const docVerified = getChecked('doc-verified');
    data.doc_verified = docVerified;
    if (docVerified) {
        data.doc_verified_at = serverTimestamp();
        data.doc_verified_by = state.user?.uid || null;
        data.doc_verified_name = state.user?.displayName || null;
    }

    return data;
}

async function handleSavePatient(action) {
    const data = collectPatientFormData();
    if (!data.nomeCompleto) { Toast.error('Nome é obrigatório.'); return; }
    const _dataNascEl = document.getElementById('dataNascimento');
    if (_dataNascEl?.dataset.invalid) { Toast.error('Data de nascimento inválida.'); _dataNascEl.focus(); return; }

    // CPF validation (if filled)
    if (data.cpf_raw && !_validateCPF(data.cpf_raw)) {
        Toast.error('CPF inválido. Verifique os dígitos e tente novamente.');
        document.getElementById('cpf')?.focus();
        return;
    }
    // CNS validation (if filled)
    if (data.cns_raw && !_validateCNS(data.cns_raw)) {
        Toast.error('CNS inválido. O CNS deve ter 15 dígitos e iniciar com 1, 2, 7 ou 8.');
        document.getElementById('cns')?.focus();
        return;
    }

    try {
        const collRef = collection(db, `institutions/${state.establishmentId}/permanent_records`);

        if (action === 'save-new-patient') {
            // Generate unique prontuario in AAMM-XXXX format
            const prontuario = await gerarProntuarioUnico(db, state.establishmentId);
            data.prontuario = prontuario;
            data.createdAt = new Date();
            data.institution_id = state.establishmentId;

            const newDocRef = await addDoc(collRef, data);
            clearDraft(); // limpa rascunho após salvar novo paciente
            state.cadastro.currentPatientId = newDocRef.id;

            // Update sticky header immediately
            const prontuarioEl = document.getElementById('prontuario');
            if (prontuarioEl) prontuarioEl.value = prontuario;
            const title = document.getElementById('form-title');
            if (title) title.textContent = data.nomeCompleto;
            const badge = document.getElementById('form-prontuario-badge');
            if (badge) { badge.textContent = `Pront. ${prontuario}`; badge.classList.remove('hidden'); }
            const dot = document.getElementById('form-status-dot');
            if (dot) { dot.classList.replace('bg-emerald-500', 'bg-blue-500'); }
            document.getElementById('form-buttons').innerHTML = `
                <button type="button" data-action="save-patient-changes" class="bg-blue-600 hover:bg-blue-700 text-white font-bold py-2 px-5 rounded-lg text-sm transition shadow-sm">💾 Salvar</button>
                <button type="button" data-action="delete-permanent-patient" class="bg-red-500 hover:bg-red-600 text-white font-bold py-2 px-4 rounded-lg text-sm">🗑️ Excluir</button>
            `;
            Toast.success(`✅ Paciente cadastrado! Prontuário: ${prontuario}`);
            // Se veio do modal de recepção: fechar modal e pré-preencher busca
            if (window._receptionCadastroModalActive) {
                window._receptionCadastroModal?.close();
                const searchInput = document.getElementById('reception-search-input');
                if (searchInput) {
                    searchInput.value = data.nomeCompleto;
                    document.getElementById('reception-search-clear')?.classList.remove('hidden');
                    setTimeout(() => handlePatientSearch('reception-search-input', 'reception-search-results'), 300);
                }
            }
        } else {
            if (!state.cadastro.currentPatientId) { Toast.error('Nenhum paciente selecionado.'); return; }
            const docRef = doc(db, `institutions/${state.establishmentId}/permanent_records`, state.cadastro.currentPatientId);
            await updateDoc(docRef, data);
            const title = document.getElementById('form-title');
            if (title) title.textContent = data.nomeCompleto;
            Toast.success('Cadastro atualizado!');
        }
    } catch (err) {
        console.error('Erro ao salvar paciente:', err);
        Toast.error('Erro ao salvar: ' + err.message);
    }
}

async function handleNewPatientForm() {
    state.cadastro.currentPatientId = null;
    const form = document.getElementById('permanent-patient-form');
    if (form) {
        form.reset();
        // Re-enable any disabled fields
        ['nomeMae', 'nomePai', 'numero'].forEach(id => { const el = document.getElementById(id); if (el) el.disabled = false; });
    }
    // Resetar botões de sexo
    if (window._activateSexoBtn) window._activateSexoBtn(null);
    // Atualizar visibilidade dos botões X (campos agora vazios)
    document.querySelectorAll('.clear-input-btn').forEach(btn => btn.classList.add('hidden'));

    const title = document.getElementById('form-title');
    if (title) title.textContent = 'Novo Paciente';
    const badge = document.getElementById('form-prontuario-badge');
    if (badge) badge.classList.add('hidden');
    const dot = document.getElementById('form-status-dot');
    if (dot) dot.classList.replace('bg-blue-500', 'bg-emerald-500');
    const btnContainer = document.getElementById('form-buttons');
    if (btnContainer) btnContainer.innerHTML = `
        <button type="button" data-action="save-new-patient" class="bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-2 px-5 rounded-lg text-sm transition shadow-sm flex items-center gap-1">💾 Salvar</button>
    `;
    // Carregar rascunho se existir (após listeners serem ativados)
    setTimeout(loadDraft, 160);
}

// ─── Draft System (localStorage) ────────────────────────────────────────────
const _DRAFT_KEY = () => `draft_patient_${state.establishmentId || 'default'}`;

function saveDraft() {
    const prontuario = document.getElementById('prontuario');
    if (prontuario?.value) return; // edição de paciente existente — não sobrescreve rascunho
    const getVal = id => { const el = document.getElementById(id); return el ? el.value : ''; };
    const getChecked = id => { const el = document.getElementById(id); return el ? el.checked : false; };
    try {
        localStorage.setItem(_DRAFT_KEY(), JSON.stringify({
            nomeCompleto: getVal('nomeCompleto'), dataNascimento: getVal('dataNascimento'),
            sexo: getVal('sexo'), corEtnia: getVal('corEtnia'), profissao: getVal('profissao'),
            nomeMae: getVal('nomeMae'), maeNaoConsta: getChecked('mae-nao-consta'),
            nomePai: getVal('nomePai'), paiNaoConsta: getChecked('pai-nao-consta'),
            nacionalidade: getVal('nacionalidade'), ufNascimento: getVal('ufNascimento'),
            municipioNascimento: getVal('municipioNascimento'),
            cpf: getVal('cpf'), cns: getVal('cns'),
            cep: getVal('cep'), logradouro: getVal('logradouro'), numero: getVal('numero'),
            semNumero: getChecked('sem-numero'), bairro: getVal('bairro'),
            complemento: getVal('complemento'), cidade: getVal('cidade'), uf: getVal('uf'),
            tel1: getVal('tel1'), tel2: getVal('tel2'), email: getVal('email'),
            emergencyName: getVal('emergency-name'), emergencyRelation: getVal('emergency-relation'),
            emergencyTel: getVal('emergency-tel'), docVerified: getChecked('doc-verified'),
        }));
    } catch (_) { }
}

function loadDraft() {
    try {
        const raw = localStorage.getItem(_DRAFT_KEY());
        if (!raw) return;
        const d = JSON.parse(raw);
        const setVal = (id, v) => { const el = document.getElementById(id); if (el && v) el.value = v; };
        const setCheck = (id, v) => { const el = document.getElementById(id); if (el) el.checked = !!v; };
        const setSelectEl = (id, v) => { const el = document.getElementById(id); if (el && v) el.value = v; };
        setVal('nomeCompleto', d.nomeCompleto); setVal('dataNascimento', d.dataNascimento);
        setVal('profissao', d.profissao); setSelectEl('corEtnia', d.corEtnia);
        setVal('nomeMae', d.nomeMae); setCheck('mae-nao-consta', d.maeNaoConsta);
        setVal('nomePai', d.nomePai); setCheck('pai-nao-consta', d.paiNaoConsta);
        setVal('nacionalidade', d.nacionalidade); setSelectEl('ufNascimento', d.ufNascimento);
        setVal('municipioNascimento', d.municipioNascimento);
        setVal('cpf', d.cpf); setVal('cns', d.cns);
        setVal('cep', d.cep); setVal('logradouro', d.logradouro); setVal('numero', d.numero);
        setCheck('sem-numero', d.semNumero); setVal('bairro', d.bairro);
        setVal('complemento', d.complemento); setVal('cidade', d.cidade); setSelectEl('uf', d.uf);
        setVal('tel1', d.tel1); setVal('tel2', d.tel2); setVal('email', d.email);
        setVal('emergency-name', d.emergencyName); setSelectEl('emergency-relation', d.emergencyRelation);
        setVal('emergency-tel', d.emergencyTel); setCheck('doc-verified', d.docVerified);
        // Restaurar botões de sexo
        if (d.sexo) {
            const sexoHidden = document.getElementById('sexo');
            if (sexoHidden) sexoHidden.value = d.sexo;
            if (window._activateSexoBtn) window._activateSexoBtn(d.sexo);
        }
        // Atualizar visibilidade dos botões X para campos restaurados
        document.querySelectorAll('.clear-input-btn').forEach(btn => {
            const field = document.getElementById(btn.dataset.clearFor);
            if (field) btn.classList.toggle('hidden', !field.value);
        });
        // Disparar toggles condicionais
        document.getElementById('nacionalidade')?.dispatchEvent(new Event('input'));
        document.getElementById('mae-nao-consta')?.dispatchEvent(new Event('change'));
        document.getElementById('pai-nao-consta')?.dispatchEvent(new Event('change'));
        document.getElementById('sem-numero')?.dispatchEvent(new Event('change'));
        document.getElementById('dataNascimento')?.dispatchEvent(new Event('input', { bubbles: true }));
    } catch (_) { }
}

function clearDraft() {
    try { localStorage.removeItem(_DRAFT_KEY()); } catch (_) { }
}
// ─────────────────────────────────────────────────────────────────────────────

async function handleDeletePermanentPatient() {
    if (!state.cadastro.currentPatientId) return;
    showConfirmationModal('Excluir cadastro permanentemente?', async () => {
        await deleteDoc(doc(db, `institutions/${state.establishmentId}/permanent_records`, state.cadastro.currentPatientId));
        hideModal();
        handleNewPatientForm();
        Toast.success('Cadastro excluído.');
    });
}

// Modais
function showModal(content) { dom.modalContent.innerHTML = content; dom.modal.classList.remove('hidden'); document.body.classList.add('modal-open'); }
function hideModal() { dom.modal.classList.add('hidden'); dom.modalContent.innerHTML = ''; document.body.classList.remove('modal-open'); }
function showConfirmationModal(msg, onConfirm) {
    showModal(`
        <p class="text-lg text-gray-800">${msg}</p>
        <div class="mt-4 flex justify-end gap-3"><button data-action="close-modal" class="bg-gray-200 p-2 rounded">Cancelar</button><button id="confirm-btn" class="bg-red-600 text-white p-2 rounded">Confirmar</button></div>
    `);
    document.getElementById('confirm-btn').onclick = onConfirm;
}

function showTriageModal(patientId) {
    const p = state.patients.find(pat => pat.id === patientId);
    if (!p) return;
    showModal(`
        <h3 class="font-bold">${p.name}</h3><p>Classificação de Risco:</p>
        <div class="grid gap-2 mt-2">
            <button data-action="submit-triage-priority" data-id="${patientId}" data-priority="1" class="bg-red-600 text-white p-2 rounded">1 - EMERGÊNCIA</button>
            <button data-action="submit-triage-priority" data-id="${patientId}" data-priority="2" class="bg-orange-500 text-white p-2 rounded">2 - MUITO URGENTE</button>
            <button data-action="submit-triage-priority" data-id="${patientId}" data-priority="3" class="bg-yellow-400 text-black p-2 rounded">3 - URGENTE</button>
            <button data-action="submit-triage-priority" data-id="${patientId}" data-priority="4" class="bg-green-500 text-white p-2 rounded">4 - POUCO URGENTE</button>
            <button data-action="submit-triage-priority" data-id="${patientId}" data-priority="5" class="bg-blue-500 text-white p-2 rounded">5 - NÃO URGENTE</button>
        </div>
        <button data-action="close-modal" class="mt-4 w-full bg-gray-200 p-2 rounded">Cancelar</button>
    `);
}

function showRadiologyFinishModal(id) {
    showModal(`
        <h3 class="font-bold">Finalizar Radiologia</h3>
        <div class="grid gap-2 mt-2">
            <button data-action="rx-finish-close" data-id="${id}" class="bg-gray-500 text-white p-2 rounded">Encerrar</button>
            <button data-action="rx-finish-to-triage" data-id="${id}" class="bg-green-500 text-white p-2 rounded">Retornar p/ Triagem</button>
            <button data-action="rx-finish-to-doctor" data-id="${id}" class="bg-red-500 text-white p-2 rounded">Retornar p/ Médico</button>
        </div>
        <button data-action="close-modal" class="mt-4 bg-gray-200 p-2 rounded w-full">Cancelar</button>
    `);
}

async function showQrModal() {
    const sessionId = 'qr_' + Math.random().toString(36).substr(2, 9);
    const sessionRef = doc(db, `institutions/${state.establishmentId}/qrSessions/${sessionId}`);
    await setDoc(sessionRef, { status: 'pending', createdAt: serverTimestamp() });

    const url = `${window.location.origin}${window.location.pathname}?establishmentId=${state.user.uid}&qrSessionId=${sessionId}`;
    showModal(`<h3 class="font-bold">QR Code</h3><div class="flex justify-center my-4"><canvas id="qrcode-canvas"></canvas></div><button data-action="close-modal" class="bg-gray-200 w-full p-2 rounded">Fechar</button>`);

    if (window.QRCode) window.QRCode.toCanvas(document.getElementById('qrcode-canvas'), url, { width: 256 });

    if (state.listeners.qr) state.listeners.qr();
    state.listeners.qr = onSnapshot(sessionRef, (snap) => {
        if (snap.exists() && snap.data().status === 'completed') {
            document.getElementById('patient-name').value = snap.data().name;
            hideModal();
            deleteDoc(sessionRef);
            state.listeners.qr();
        }
    });
}

function toggleHeader() {
    const header = document.getElementById('app-header');
    const icon = document.getElementById('toggle-header-icon');
    if (!header) return;

    const isCurrentlyVisible = header.style.display !== 'none';
    header.style.display = isCurrentlyVisible ? 'none' : 'block';

    // Swap icon: X ↔ Hamburger (☰)
    if (icon) {
        if (isCurrentlyVisible) {
            icon.innerHTML = '<path stroke-linecap="round" stroke-linejoin="round" d="M4 6h16M4 12h16M4 18h16" />';
        } else {
            icon.innerHTML = '<path stroke-linecap="round" stroke-linejoin="round" d="M6 18L18 6M6 6l12 12" />';
        }
    }
}

function updateHeaderUI() {
    const hLogo = document.getElementById('header-logo');
    const hLogo2 = document.getElementById('header-logo2');
    const hName = document.getElementById('header-institution-name');
    const hSubName = document.getElementById('establishment-name-display');

    const instName = state.config?.nomeInstituicao ?? 'Sistema de Atendimento';
    if (hName) hName.textContent = instName;
    if (hSubName) hSubName.textContent = state.config?.nomeSecundaria || state.config?.nomeMantenedora || '';

    if (hLogo) {
        // Tentamos a URL do Firebase; se não existir, hLogo recebe undefined.
        const logoUrl = state.config?.logo1_url;

        if (logoUrl) {
            hLogo.src = logoUrl;
            hLogo.classList.remove('hidden');
        } else {
            // Fallback: esconde ou usa imagem padrão.
            hLogo.classList.add('hidden');
            hLogo.src = '';
        }
    }

    if (hLogo2) {
        // Tentamos a URL do Firebase; se não existir, hLogo2 recebe undefined.
        const logoUrl = state.config?.logo2_url;

        if (logoUrl) {
            hLogo2.src = logoUrl;
            hLogo.classList.remove('hidden');
        } else {
            // Fallback: esconde ou usa imagem padrão.
            hLogo2.classList.add('hidden');
            hLogo2.src = '';
        }
    }
}

function setupDoctorLocalSettings() {
    const saved = JSON.parse(localStorage.getItem('doctorSettings') || '{}');
    const u = window.state?.user || {};
    // Prioridade: localStorage → DB user
    const fill = (id, localVal, dbVal) => {
        const e = document.getElementById(id);
        if (e) e.value = localVal || dbVal || '';
    };
    if (document.getElementById('local-room-select')) document.getElementById('local-room-select').value = saved.room || '';
    fill('local-doc-name', saved.name, u.displayName);
    fill('local-doc-crm', saved.crm, u.crm);
    fill('local-doc-uf', saved.uf, u.uf);
    fill('local-doc-cns', saved.cns, u.cns);
    fill('local-doc-council-custom', saved.councilCustomAcronym, '');

    // Restaurar obs de encaminhamento do draft
    const pid = window.selectedDoctorPatientId;
    if (pid) {
        try {
            const savedObs = localStorage.getItem(`draft_ref_obs_${pid}`);
            const obsEl = document.getElementById('ref-internal-obs');
            if (obsEl && savedObs !== null) obsEl.value = savedObs;
        } catch (_) { }
    }
}

/**
 * Processa a leitura do QR Code criptografado da pulseira/ficha no módulo médico.
 * Descriptografa com AES-256, valida os campos e exibe feedback visual.
 * A chave AES vem de _unitEncryptionKey (Cloud Function getUnitSecret, carregada no login).
 * Se a chave não estiver disponível, bloqueia o scan e exibe "Sessão de Segurança Expirada".
 */
window.processDoctorQRScan = function () {
    const input = document.getElementById('doctor-qr-scan-input');
    const result = document.getElementById('doctor-qr-scan-result');
    if (!input || !result) return;

    const scanned = input.value.trim();
    if (!scanned) {
        result.innerHTML = `<div class="text-xs text-amber-600 bg-amber-50 border border-amber-200 rounded px-3 py-2">⚠ Nenhum dado lido. Aponte o scanner para o QR Code da ficha ou pulseira.</div>`;
        return;
    }

    // Bloquear operação se a chave não estiver em memória
    if (!_unitEncryptionKey) {
        result.innerHTML = `<div class="text-xs text-red-600 bg-red-50 border border-red-200 rounded px-3 py-2 font-semibold">🔒 Sessão de Segurança Expirada — Faça logout e login novamente para recarregar as credenciais de criptografia.</div>`;
        return;
    }

    try {
        const decrypted = decryptQRPayload(scanned, _unitEncryptionKey);
        const payload = parseAttendanceQRPayload(decrypted);

        // Validação cruzada com o paciente ativo no consultório
        const activePatient = state.patients?.find(p =>
            (p.status === 'em-atendimento' || p.status === 'em-retorno') &&
            p.attendedBy === state.user?.uid
        );

        let matchBadge = '';
        if (activePatient) {
            const idMatch = payload.idPac === activePatient.id;
            const prnMatch = payload.idAtd === (activePatient.prontuario || '');
            if (idMatch && prnMatch) {
                matchBadge = `<span class="ml-2 px-2 py-0.5 bg-emerald-100 text-emerald-700 rounded text-[10px] font-bold border border-emerald-200">✔ PACIENTE CONFIRMADO</span>`;
            } else {
                matchBadge = `<span class="ml-2 px-2 py-0.5 bg-red-100 text-red-700 rounded text-[10px] font-bold border border-red-200">✘ PACIENTE DIFERENTE</span>`;
            }
        }

        // Formatação da data para exibição
        const dnFmt = payload.dn
            ? (payload.dn.includes('-')
                ? (() => { const [y, m, d] = payload.dn.split('-'); return `${d}/${m}/${y}`; })()
                : payload.dn)
            : '--/--/----';

        result.innerHTML = `
            <div class="text-xs bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2 space-y-1">
                <div class="flex items-center gap-1 font-bold text-emerald-700">🔓 QR Verificado ${matchBadge}</div>
                <div class="grid grid-cols-2 gap-x-4 gap-y-0.5 text-slate-700 mt-1">
                    <div><span class="text-slate-400">Paciente:</span> <b>${payload.nm || '—'}</b></div>
                    <div><span class="text-slate-400">Atend.:</span> ${payload.idAtd || '—'}</div>
                    <div><span class="text-slate-400">DN:</span> ${dnFmt}</div>
                    <div><span class="text-slate-400">Mãe:</span> ${payload.ma || '—'}</div>
                </div>
            </div>`;

    } catch (err) {
        result.innerHTML = `<div class="text-xs bg-red-50 border border-red-200 rounded-lg px-3 py-2 text-red-700 font-bold">
            ❌ QR inválido ou chave incorreta.<br>
            <span class="font-normal text-red-500">${err.message}</span>
        </div>`;
    }
};

window.saveDoctorLocalSettings = function () {
    const settings = {
        room: document.getElementById('local-room-select')?.value || '',
        name: document.getElementById('local-doc-name')?.value || '',
        crm: document.getElementById('local-doc-crm')?.value || '',
        cpf: document.getElementById('local-doc-cpf')?.value || '',
        uf: document.getElementById('local-doc-uf')?.value || '',
        cns: document.getElementById('local-doc-cns')?.value || '',
        councilCustomAcronym: document.getElementById('local-doc-council-custom')?.value?.trim() || ''
    };
    localStorage.setItem('doctorSettings', JSON.stringify(settings));
    Toast.success('Dados do profissional salvos neste computador!');
    render();
};

window.clearDoctorLocalSettings = function () {
    ['local-doc-name', 'local-doc-crm', 'local-doc-cpf', 'local-doc-cns', 'local-doc-council-custom'].forEach(id => {
        const e = document.getElementById(id);
        if (e) { e.value = ''; e.dispatchEvent(new Event('input', { bubbles: true })); }
    });
    const uf = document.getElementById('local-doc-uf');
    if (uf) uf.value = '';
    window.saveDoctorLocalSettings();
    Toast.info('Campos do profissional limpos.');
};

// --- QUEUE TABLE PAGINATION ---
window.queuePageNav = function (pageId, direction, totalPages) {
    const currentEl = document.getElementById(`${pageId}-current`);
    if (!currentEl) return;
    let current = parseInt(currentEl.textContent) || 1;
    current += direction;
    if (current < 1) current = 1;
    if (current > totalPages) current = totalPages;
    currentEl.textContent = current;

    // Show/hide rows
    const rows = document.querySelectorAll(`[data-queue-page="${pageId}"]`);
    rows.forEach(row => {
        const rowPage = parseInt(row.dataset.page);
        row.style.display = rowPage === (current - 1) ? '' : 'none';
    });

    // Update button states
    const prevBtn = document.getElementById(`${pageId}-prev`);
    const nextBtn = document.getElementById(`${pageId}-next`);
    if (prevBtn) prevBtn.disabled = current <= 1;
    if (nextBtn) nextBtn.disabled = current >= totalPages;
};

// --- LOCAL SETTINGS (Save/Load per Module) ---
const localSettingsConfig = {
    reception: { key: 'receptionSettings', fields: ['reception-station', 'reception-name'] },
    triage: { key: 'triageSettings', fields: ['triage-station', 'triage-name'] },
    radiology: { key: 'radiologySettings', fields: ['radiology-station', 'radiology-name'] }
};

window.saveLocalSettings = function (module) {
    const cfg = localSettingsConfig[module];
    if (!cfg) return;
    const settings = {};
    cfg.fields.forEach(f => {
        const el = document.getElementById(`local-${f}`);
        if (el) settings[f] = el.value;
    });
    localStorage.setItem(cfg.key, JSON.stringify(settings));
    Toast.success('Dados salvos neste computador!');
    render();
};

function setupLocalSettings(module) {
    const cfg = localSettingsConfig[module];
    if (!cfg) return;
    const saved = JSON.parse(localStorage.getItem(cfg.key) || '{}');
    cfg.fields.forEach(f => {
        const el = document.getElementById(`local-${f}`);
        if (el) el.value = saved[f] || '';
    });
}

async function triggerAnnouncement(text) {
    if (!text) return;
    try {
        const annRef = doc(db, `institutions/${state.establishmentId}/currentAnnouncement/latest`);
        // Persiste no Firestore para que TVs pareadas também recebam o aviso
        await setDoc(annRef, { text, createdAt: serverTimestamp() });
        // Dispositivo local: enfileira com prioridade (não chama AudioService diretamente)
        queueAnnouncementPriority(text, state.config?.ttsVolume);
        // Exclui o documento após 30s: garante que TVs não fiquem presas no aviso
        // indefinidamente. panelCore.js limpa _announcement quando snap.exists() = false.
        setTimeout(async () => {
            try { await deleteDoc(annRef); } catch (_) {}
        }, 30_000);
    } catch (e) {
        Toast.error('Erro ao enviar aviso.');
    }
}

async function saveAnnouncementTemplate() {
    const text = Helpers.sanitizeInput(document.getElementById('announcement-text').value);
    if (text) {
        await addDoc(collection(db, `institutions/${state.establishmentId}/announcementTemplates`), { text, createdAt: serverTimestamp() });
        document.getElementById('announcement-text').value = '';
        Toast.success('Modelo salvo.');
    }
}

async function deleteAnnouncementTemplate(id) {
    await deleteDoc(doc(db, `institutions/${state.establishmentId}/announcementTemplates`, id));
}

// Helpers Placeholder (Funções que chamam o arquivo importado)
async function handleSearchIndicadores() {
    const dateInput = document.getElementById('indicador-date');
    const monthInput = document.getElementById('indicador-month');
    const resultsContainer = document.getElementById('indicadores-results-container');

    let dateVal = dateInput.value;
    let monthVal = monthInput.value;

    // 1. Busca por Mês (Sem Cache por enquanto, pois o mês pode não ter acabado)
    if (monthVal) {
        dateInput.value = '';
        resultsContainer.innerHTML = '<div class="text-center p-4"><p class="text-gray-500 mb-2">Presquisando...</p><div class="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-500 mx-auto"></div></div>';
        await runHotQueryForIndicadores(monthVal, 'month');
        return;
    }

    // 2. Busca por Dia (Com Cache)
    if (dateVal) {
        monthInput.value = '';
        resultsContainer.innerHTML = '<div class="text-center p-4"><p class="text-gray-500 mb-2">Presquisando...</p><div class="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-500 mx-auto"></div></div>';

        const today = new Date();
        const yyyy = today.getFullYear();
        const mm = String(today.getMonth() + 1).padStart(2, '0');
        const dd = String(today.getDate()).padStart(2, '0');
        const todayStr = `${yyyy}-${mm}-${dd}`;
        const isToday = (dateVal === todayStr);

        // Se for hoje, não usa cache (dados mudam em tempo real)
        if (isToday) {
            await runHotQueryForIndicadores(dateVal, 'day');
            return;
        }

        // Tenta buscar no Cache
        const cacheRef = doc(db, `institutions/${state.establishmentId}/indicadores_historico`, dateVal);
        try {
            const cacheSnap = await getDoc(cacheRef);

            if (cacheSnap.exists()) {
                // HIT: Encontrou no cache!
                const stats = cacheSnap.data().stats;
                const period = Helpers.formatDate(new Date(dateVal + 'T12:00:00'), true);
                resultsContainer.innerHTML = renderIndicadoresTable(stats, period + ' (Cache)');
            } else {
                // MISS: Não tem cache, calcula e salva
                const stats = await runHotQueryForIndicadores(dateVal, 'day', false);

                if (stats) {
                    // Salva no cache para a próxima vez
                    await setDoc(cacheRef, { stats: stats, createdAt: serverTimestamp() });

                    const period = Helpers.formatDate(new Date(dateVal + 'T12:00:00'), true);
                    resultsContainer.innerHTML = renderIndicadoresTable(stats, period);
                } else {
                    resultsContainer.innerHTML = '<p class="text-gray-500 p-4">Nenhum atendimento encontrado para este dia.</p>';
                }
            }
        } catch (error) {
            console.error("Erro indicadores:", error);
            resultsContainer.innerHTML = '<p class="text-red-500 p-4">Ocorreu um erro ao buscar os dados.</p>';
        }
        return;
    }

    Toast.info('Por favor, selecione uma data ou um mês.');
}

async function runHotQueryForIndicadores(queryVal, type, doRender = true) {
    const resultsContainer = document.getElementById('indicadores-results-container');
    let startDate, endDate, period;

    if (type === 'day') {
        // DEFINIÇÃO DO INICIO DO PLANTÃO: Início às 07:00 do dia selecionado
        startDate = new Date(queryVal + 'T07:00:00');

        // DEFINIÇÃO DO FIM DO PLANTÃO: Fim às 06:59:59 do dia SEGUINTE
        const nextDay = new Date(startDate);
        nextDay.setDate(nextDay.getDate() + 1); // Adiciona 1 dia
        nextDay.setHours(6, 59, 59, 999);       // Define limite da madrugada
        endDate = nextDay;

        // Ajusta o texto do período para indicar que é um plantão
        period = `${Helpers.formatDate(startDate, true)} (Plantão 07h - 07h)`;
    } else {
        const [year, month] = queryVal.split('-');
        startDate = new Date(year, parseInt(month) - 1, 1, 0, 0, 0);
        const lastDay = new Date(year, parseInt(month), 0).getDate();
        endDate = new Date(year, parseInt(month) - 1, lastDay, 23, 59, 59);
        period = `${month}/${year}`;
    }

    try {
        const qHistory = query(
            collection(db, `institutions/${state.establishmentId}/atendimentos_historico`),
            where("triageTimestamp", ">=", startDate),
            where("triageTimestamp", "<=", endDate)
        );
        const qActive = query(
            collection(db, `institutions/${state.establishmentId}/patients`),
            where("triageTimestamp", ">=", startDate),
            where("triageTimestamp", "<=", endDate)
        );

        const [snapHist, snapActive] = await Promise.all([getDocs(qHistory), getDocs(qActive)]);

        // Combine history and active patients
        const triagedPatients = [
            ...snapHist.docs.map(doc => doc.data()),
            ...snapActive.docs.map(doc => doc.data())
        ];

        if (triagedPatients.length === 0) {
            if (doRender) resultsContainer.innerHTML = '<p class="text-gray-500 p-4">Nenhum atendimento triado encontrado para este período.</p>';
            return null;
        }

        const stats = {
            madrugada: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, total: 0 },
            manha: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, total: 0 },
            tarde: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, total: 0 },
            noite: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, total: 0 },
            total: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, total: 0 }
        };

        triagedPatients.forEach(patient => {
            if (!patient.triageTimestamp || !patient.priority) return;

            // Tratamento seguro de Timestamp do Firestore vs Date JS
            const triageTime = patient.triageTimestamp.toDate ? patient.triageTimestamp.toDate() : new Date(patient.triageTimestamp.seconds * 1000);

            const timeStr = triageTime.toLocaleTimeString('pt-BR', { hour12: false });
            const risk = patient.priority;

            let turno = null;
            if (timeStr >= '00:00:00' && timeStr <= '06:59:59') turno = 'madrugada';
            else if (timeStr >= '07:00:00' && timeStr <= '12:59:59') turno = 'manha';
            else if (timeStr >= '13:00:00' && timeStr <= '18:59:59') turno = 'tarde';
            else turno = 'noite';

            if (turno && stats[turno][risk] !== undefined) {
                stats[turno][risk]++;
                stats[turno].total++;
                stats.total[risk]++;
                stats.total.total++;
            }
        });

        if (doRender) {
            resultsContainer.innerHTML = renderIndicadoresTable(stats, period);
            return null;
        } else {
            return stats;
        }

    } catch (error) {
        console.error(error);
        if (doRender) resultsContainer.innerHTML = '<p class="text-red-500 p-4">Ocorreu um erro ao buscar os dados.</p>';
        return null;
    }
}

function renderIndicadoresTable(stats, period) {
    const renderRow = (title, data) => `
        <tr class="border-b hover:bg-gray-50"> 
            <td class="py-3 px-4 font-semibold text-gray-800">${title}</td> 
            <td class="py-3 px-4 text-center text-red-700 font-medium bg-red-50">${data[1]}</td> 
            <td class="py-3 px-4 text-center text-orange-600 font-medium bg-orange-50">${data[2]}</td> 
            <td class="py-3 px-4 text-center text-yellow-600 font-medium bg-yellow-50">${data[3]}</td> 
            <td class="py-3 px-4 text-center text-green-700 font-medium bg-green-50">${data[4]}</td> 
            <td class="py-3 px-4 text-center text-blue-700 font-medium bg-blue-50">${data[5]}</td> 
            <td class="py-3 px-4 text-center font-bold bg-gray-100">${data.total}</td> 
        </tr>`;

    return ` 
        <h3 class="text-xl font-semibold mb-4 text-gray-700">Resultados para: <span class="text-blue-600">${period}</span></h3> 
        <div class="overflow-hidden border rounded-lg shadow-sm">
            <table class="w-full text-sm min-w-[700px]"> 
                <thead class="text-xs text-gray-700 uppercase bg-gray-100 border-b"> 
                    <tr> 
                        <th class="py-3 px-4 text-left">Turno</th> 
                        <th class="py-3 px-4 text-center text-red-700">Emergência</th> 
                        <th class="py-3 px-4 text-center text-orange-600">Muito Urgente</th> 
                        <th class="py-3 px-4 text-center text-yellow-600">Urgente</th> 
                        <th class="py-3 px-4 text-center text-green-700">Pouco Urgente</th> 
                        <th class="py-3 px-4 text-center text-blue-700">Não Urgente</th> 
                        <th class="py-3 px-4 text-center font-bold">Total</th> 
                    </tr> 
                </thead> 
                <tbody class="bg-white"> 
                    ${renderRow('Manhã (07h-13h)', stats.manha)} 
                    ${renderRow('Tarde (13h-19h)', stats.tarde)} 
                    ${renderRow('Noite (19h-00h)', stats.noite)} 
                    ${renderRow('Madrugada (00h-07h)', stats.madrugada)} 
                    <tr class="bg-gray-800 text-white font-bold border-t-2 border-gray-600"> 
                        <td class="py-3 px-4 text-left">TOTAL GERAL</td> 
                        <td class="py-3 px-4 text-center">${stats.total[1]}</td> 
                        <td class="py-3 px-4 text-center">${stats.total[2]}</td> 
                        <td class="py-3 px-4 text-center">${stats.total[3]}</td> 
                        <td class="py-3 px-4 text-center">${stats.total[4]}</td> 
                        <td class="py-3 px-4 text-center">${stats.total[5]}</td> 
                        <td class="py-3 px-4 text-center text-lg">${stats.total.total}</td> 
                    </tr> 
                </tbody> 
            </table>
        </div>
    `;
}

/** Converte priority (1-6) para nome de cor Manchester (espelha qrUtils._priorityToColorName). */
function _priorityToColorName(p) {
    return ({ 1: 'vermelho', 2: 'laranja', 3: 'amarelo', 4: 'verde', 5: 'azul', 6: 'branco' })[p] || '';
}

window.handlePrintPatientSheetPro = async function handlePrintPatientSheetPro(patientId, opts) {
    // Aceita ID via data-id (tabelas de fila) ou usa o paciente selecionado na recepção
    const pid = patientId || state.cadastro?.currentPatientId;
    if (!pid) {
        showToast('Nenhum paciente selecionado.', 'error');
        return;
    }
    // Busca nos pacientes da fila (state.patients) e no cache da recepção — dados completos em ambos
    let patient = (state.patients || []).find(p => p.id === pid)
        || (state.cadastro?.searchResults || []).find(p => p.id === pid);

    // Fallback Firestore: fila ativa → histórico de atendimentos
    // Necessário quando a impressão é chamada sem o paciente estar no cache local
    // (ex: impressão direta do histórico sem abrir o modal de atendimentos finalizados).
    if (!patient && state.establishmentId) {
        try {
            const _activeSnap = await getDoc(doc(db, `institutions/${state.establishmentId}/patients`, pid));
            if (_activeSnap.exists()) patient = { id: _activeSnap.id, ..._activeSnap.data() };
        } catch (_) { /* ignora erro de permissão / offline */ }
        if (!patient) {
            try {
                const _histSnap = await getDoc(doc(db, `institutions/${state.establishmentId}/atendimentos_historico`, pid));
                if (_histSnap.exists()) patient = { id: _histSnap.id, ..._histSnap.data() };
            } catch (_) { /* ignora */ }
        }
    }

    if (!patient) {
        showToast('Dados do paciente não encontrados.', 'error');
        return;
    }
    // Normaliza campo name/nomeCompleto (fila usa p.name, cadastro usa p.nomeCompleto)
    if (!patient.nomeCompleto && patient.name) patient.nomeCompleto = patient.name;
    if (!patient.name && patient.nomeCompleto) patient.name = patient.nomeCompleto;

    // Snapshot síncrono do estado do médico — blinda contra race com finalize
    // que limpa _soapEditors/_urgencyItems/selectedDoctorPatientId antes do
    // populateAndPrint assíncrono rodar. Caller pode passar opts.doctorSnapshot.
    // Se não veio por parâmetro, tenta capturar agora dos editores vivos.
    const _snap = opts?.doctorSnapshot || (() => {
        if (window.selectedDoctorPatientId !== pid) return null;
        try {
            const ed = window._soapEditors;
            return {
                subjectiveText: ed?.subjective?.getText() || '',
                objectiveText: ed?.objective?.getText() || '',
                diagnoses: (window._cid10State?.diagnoses || []).slice(),
                urgencyPrescriptions: (window._urgencyItems || []).slice(),
                condutas: (window._condutas || []).slice(),
            };
        } catch (_) { return null; }
    })();

    try {
        const response = await fetch('docs/FICHA-ATEND-PRO.html');
        if (!response.ok) {
            showToast('Erro ao carregar o modelo da ficha PRO. Verifique se o arquivo /docs/FICHA-ATEND-PRO.html existe.', 'error');
            return;
        }
        const template = await response.text();

        const printWindow = window.open('', '_blank', 'height=800,width=800');
        printWindow.document.write(template);
        printWindow.document.close();

        const populateAndPrint = async () => {
            const doc = printWindow.document;

            // Dados da instituição
            const logo1 = doc.getElementById('ficha-logo1');
            if (logo1) logo1.src = state.config?.logo1_url || '';
            const logo2 = doc.getElementById('ficha-logo2');
            if (logo2) logo2.src = state.config?.logo2_url || '';
            
            const nInst = doc.getElementById('ficha-nome-instituicao');
            if (nInst) nInst.textContent = state.config.nomeInstituicao || '';
            const nMant = doc.getElementById('ficha-nome-mantenedora');
            if (nMant) nMant.textContent = state.config.nomeMantenedora || '';
            const nMantSec = doc.getElementById('ficha-nome-mant-secundaria');
            if (nMantSec) nMantSec.textContent = state.config.nomeSecundaria || '';

            const fullAddress = [state.config.endereco, state.config.cidade, state.config.uf].filter(Boolean).join(' - ');
            const fullContact = [state.config.contato1, state.config.contato2].filter(Boolean).join(' / ');
            const endInst = doc.getElementById('ficha-endereco-instituicao');
            if (endInst) endInst.textContent = `${fullAddress} Fone: ${fullContact}`;

            // ── Helper interno ──
            // Importante: alguns mecanismos de impressão serializam o HTML antes de capturar
            // o DOM atualizado. Para garantir que inputs apareçam preenchidos no print,
            // gravamos tanto a propriedade `.value` (para a tela) quanto o atributo HTML
            // `value` (para a serialização usada na impressão). Para textareas, gravamos
            // `textContent` (atributo serializável) e `.value` (DOM atual).
            const _set = (id, val) => {
                const e = doc.getElementById(id);
                if (!e) return;
                const v = val ?? '';
                if (e.tagName === 'TEXTAREA') {
                    e.textContent = v;
                    e.value = v;
                } else {
                    e.value = v;
                    e.setAttribute('value', v);
                }
            };

            // ── Dados do atendimento: data/hora da admissão na recepção ──
            const _recepTs = patient.receptionTimestamp?.seconds
                ? new Date(patient.receptionTimestamp.seconds * 1000)
                : (patient.receptionTimestamp instanceof Date ? patient.receptionTimestamp : null);
            const _admDate = _recepTs ? _recepTs.toLocaleDateString('en-CA') : new Date().toLocaleDateString('en-CA');
            const _admTime = _recepTs ? _recepTs.toTimeString().substring(0, 5) : new Date().toTimeString().substring(0, 5);
            _set('ficha-data', _admDate);
            _set('ficha-horario', _admTime);
            _set('ficha-prontuario', patient.prontuario || '');

            // ── Atendente: quem inseriu (guardado em addedByName) ou usuário atual ──
            const _atendente = patient.addedByName || state.userDisplayName || '';
            _set('ficha-atendente', _atendente);

            // ── Dados pessoais ──
            _set('ficha-nome-paciente', patient.nomeCompleto || '');
            if (patient.sexo === 'F') { const rb = doc.getElementById('ficha-sexo-f'); if(rb) rb.checked = true; }
            if (patient.sexo === 'M') { const rb = doc.getElementById('ficha-sexo-m'); if(rb) rb.checked = true; }
            // type="date" exige YYYY-MM-DD — patient.dataNascimento já está nesse formato
            _set('ficha-data-nascimento', patient.dataNascimento || '');
            if (patient.dataNascimento) _set('ficha-idade', calculateAge(patient.dataNascimento));
            _set('ficha-cpf', patient.cpf || '');
            _set('ficha-cns', patient.cns || '');
            _set('ficha-nome-mae', patient.nomeMae || '');
            _set('ficha-telefone', patient.tel1 || patient.tel2 || '');
            _set('ficha-ubs', patient.ubs || '');
            _set('ficha-acs', patient.acs || '');

            // ── Endereço ──
            const _numStr = patient.semNumero ? 'S/N' : (patient.numero || '');
            _set('ficha-logradouro', patient.logradouro || '');
            _set('ficha-numero', _numStr);
            _set('ficha-bairro', patient.bairro || '');
            _set('ficha-municipio', [patient.cidade, patient.uf].filter(Boolean).join(' / '));

            // ── Triagem de Enfermagem ──
            // patient.triageData vem do Firestore (preenchido por submitTriageForm).
            // Fallback: draft de triagem no localStorage (salvo sincronamente a cada
            // keystroke por handleTriageChange, nunca apagado pela classificação rápida).
            // Cobre o caso em que a enfermagem usou "submit-triage-priority" (só cor) —
            // que não persiste triageData — mas havia preenchido vitais na tela.
            const tD = patient.triageData
                || (() => {
                    try {
                        const _tdRaw = localStorage.getItem(
                            `draft_triage_${state.establishmentId || 'x'}_${pid}`
                        );
                        return _tdRaw ? JSON.parse(_tdRaw) : {};
                    } catch (_) { return {}; }
                })()
                || {};

            // Pressão Arterial (stored as "120x80 ")
            const _paParts = (tD.pressao || '').split('x');
            if (_paParts[0]) _set('ficha-pas', _paParts[0].trim());
            if (_paParts[1]) _set('ficha-pad', _paParts[1].trim());

            _set('ficha-temp',  tD.temp  || '');
            _set('ficha-peso',  tD.peso  || '');
            _set('ficha-fc',    tD.fc    || '');
            _set('ficha-fr',    tD.fr    || '');
            _set('ficha-hgt',   tD.hgt   || '');
            _set('ficha-bcf',   tD.gest_bcf || '');
            _set('ficha-gcs',   tD.glasgowTotal !== undefined ? tD.glasgowTotal : (tD.glasgow?.total || ''));
            _set('ficha-spo2',  tD.spo2  || '');
            if (tD.spo2_comp) _set('ficha-spo2-comp', tD.spo2_comp);
            _set('ficha-alergia',       tD.alergias     || '');
            _set('ficha-comorbidades',  tD.comorbidades || '');

            // ── Classificação de risco: marcar radio por priority ──
            const _prioToColor = { 1: 'vermelho', 2: 'laranja', 3: 'amarelo', 4: 'verde', 5: 'azul' };
            const _classColor = _prioToColor[patient.priority];
            if (_classColor) {
                const _radioEl = doc.getElementById(`ficha-class-${_classColor}`);
                if (_radioEl) _radioEl.checked = true;
            }

            // ── Textarea livre de triagem: QP em primeira linha + histórico ──
            const _qp = tD.queixaPrincipal ? `QP: ${tD.queixaPrincipal}` : '';
            const _hist = tD.historico || '';
            const _triageText = [_qp, _hist].filter(Boolean).join('\n');
            _set('ficha-triage-textarea', _triageText);

            // ── Horário da Triagem: timestamp de finalização da triagem ──
            const _triageTs = patient.triageTimestamp?.seconds
                ? new Date(patient.triageTimestamp.seconds * 1000)
                : null;
            if (_triageTs) _set('ficha-triage-hora', _triageTs.toTimeString().substring(0, 5));

            // ── Nome do enfermeiro (a) de triagem ──
            // Mesmo padrão do ficha-atendente (Recepção): usa quem realmente fez a
            // triagem quando gravado; só cai para o usuário logado no momento da
            // impressão se o campo estiver em branco (ex: registros antigos, sem
            // este dado persistido).
            _set('ficha-enfermeiro-nome', patient.triageNurseName || state.userDisplayName || '');

            // ── Horário de Alta / encerramento do atendimento ──
            // Quando o print é disparado a partir do finalize (finishDoctorConsultation),
            // ele acontece ANTES da escrita de finishTimestamp/doctorNotes.finishedAt no
            // Firestore — nesse caso patient.* ainda não tem esse dado. _snap.finishedAt
            // (capturado sincronamente no momento do finalize) resolve isso; na ausência
            // de qualquer fonte, cai para "agora", igual ao fallback já usado em ficha-data/horario.
            const _finishRaw = _snap?.finishedAt ?? patient.finishTimestamp ?? patient.doctorNotes?.finishedAt ?? null;
            const _finishTs = _finishRaw?.seconds
                ? new Date(_finishRaw.seconds * 1000)
                : (_finishRaw instanceof Date ? _finishRaw : new Date());
            _set('ficha-hora-alta', _finishTs.toTimeString().substring(0, 5));

            // ── Médico responsável e CRM ──
            // Mesma lógica: no print disparado pelo finalize, patient.doctorNotes ainda é
            // o valor ANTERIOR (ou inexistente). Prioriza o snapshot; na ausência de
            // dado salvo, resolve a partir da sessão atual (PrintUtils.resolveDoctorInfo),
            // igual a handlePrintAIH e às demais impressões do sistema.
            const _dn = patient.doctorNotes || {};
            const _sessionDoctor = PrintUtils.resolveDoctorInfo(state.user);
            _set('ficha-medico-nome', _snap?.doctorName || _dn.attendedByName || _sessionDoctor.doctorName || '');
            _set('ficha-medico-crm',  _snap?.doctorCRM  || _dn.attendedByCRM  || _sessionDoctor.doctorCRM  || '');

            // ── Anamnese: Subjetivo (esquerda) + Objetivo/Exame Físico (direita) ──
            const notes = patient.doctorNotes || {};
            let subjText = (notes.subjectiveText || notes.subjective || '').replace(/<[^>]+>/g, '').trim();
            let objText = (notes.objectiveText || notes.objective || '').replace(/<[^>]+>/g, '').trim();

            // Snapshot capturado sincronamente (prioridade sobre globals/notes) —
            // necessário quando print dispara junto com finalize que limpa editores.
            if (_snap) {
                if (_snap.subjectiveText) subjText = _snap.subjectiveText;
                if (_snap.objectiveText) objText = _snap.objectiveText;
            } else if (window.selectedDoctorPatientId === patient.id && window._soapEditors) {
                subjText = window._soapEditors.subjective?.getText() || subjText;
                objText = window._soapEditors.objective?.getText() || objText;
            }

            // Fallback final: rascunho salvo no localStorage (fonte mais confiável
            // quando o Delta Quill estiver desatualizado e não houver snapshot).
            if (!subjText || !objText) {
                try {
                    const _localRaw = localStorage.getItem(
                        `draft_doctor_${state.establishmentId || 'x'}_${pid}`
                    );
                    if (_localRaw) {
                        const _localDraft = JSON.parse(_localRaw);
                        const _strip = h => {
                            if (!h) return '';
                            const _d = document.createElement('div');
                            _d.innerHTML = h;
                            return (_d.innerText || _d.textContent || '').trim();
                        };
                        if (!subjText && _localDraft.subjective)
                            subjText = _strip(_localDraft.subjective);
                        if (!objText && _localDraft.objective)
                            objText = _strip(_localDraft.objective);
                    }
                } catch (_) { /* rascunho indisponível */ }
            }
            
            // Limita o tamanho
            const MAX_CHARS = 800;
            if (subjText.length > MAX_CHARS) subjText = subjText.substring(0, MAX_CHARS - 3) + '...';
            if (objText.length > MAX_CHARS) objText = objText.substring(0, MAX_CHARS - 3) + '...';
            
            const subjEl = doc.getElementById('ficha-anamnese-subj');
            const objEl = doc.getElementById('ficha-anamnese-obj');
            
            // CORREÇÃO: Lógica híbrida para Ficha Padrão (1 box) vs Ficha PRO (2 boxes)
            if (subjEl && objEl) {
                // Modelo PRO: Divide o texto nas duas caixas
                subjEl.value = subjText;
                subjEl.textContent = subjText; // Fallback para o motor de impressão
                objEl.value = objText;
                objEl.textContent = objText;
            } else if (subjEl && !objEl) {
                // Modelo Padrão: Junta os dois textos na mesma caixa
                const combinedText = `S: ${subjText}\n\nO: ${objText}`.trim();
                subjEl.value = combinedText;
                subjEl.textContent = combinedText;
            }
            
            // ── Hipótese diagnóstica: até 2 CIDs formatados ──
            const diagnoses = (_snap?.diagnoses?.length ? _snap.diagnoses : notes.diagnoses) || [];
            const hipLines = diagnoses.slice(0, 2).map(d => [d.code, d.name].filter(Boolean).join(' — '));
            const hipEl = doc.getElementById('ficha-hipotese');
            
            // #ficha-hipotese é TEXTAREA no FICHA-ATEND-PRO.html — grava textContent
            // (serializável no print) além de .value (DOM atual).
            if (hipEl && hipLines.length) {
                const hipText = hipLines.join(' | ');
                hipEl.value = hipText;
                hipEl.textContent = hipText;
            }

            // ── Prescrições na Urgência e Condutas (Mescladas / Até 10 itens) ──
            // Prioridade: snapshot síncrono > notes do Firestore > globals (podem ter sido limpos).
            let urgItems = (_snap?.urgencyPrescriptions?.length ? _snap.urgencyPrescriptions : null)
                || notes.urgencyPrescriptions
                || window._urgencyItems
                || [];
            let condutaItems = (_snap?.condutas?.length ? _snap.condutas : null)
                || notes.condutas
                || window._condutas
                || [];

            const combinedItems = [
                ...urgItems.map(item => ({ desc: typeof item === 'string' ? item : (item.text || item.raw || '') })),
                ...condutaItems.map(item => ({ desc: typeof item === 'string' ? item : (item.text || '') }))
            ].filter(r => r.desc).slice(0, 10);

            const tbody = doc.getElementById('ficha-prescricoes');
            if (tbody && combinedItems.length) {
                const rows = tbody.querySelectorAll('tr');
                combinedItems.forEach((pr, i) => {
                    if (i >= rows.length) return;
                    const inputs = rows[i].querySelectorAll('input');
                    if (inputs[0]) {
                        inputs[0].value = pr.desc;
                        inputs[0].setAttribute('value', pr.desc);
                    }
                });
            }

            try {
                // Usa QR seguro (criptografado) com endereço + cor de risco
                const secureQR = generateSecureAttendanceQR(patient, patient.prontuario || '', _unitEncryptionKey);
                await renderQRToCanvas(doc, 'qr-attendance', secureQR, 220, 'M');
            } catch (e) {
                // Fallback: QR simples se chave não disponível
                try {
                    const simpleQR = generateAttendanceQRData(patient, patient.prontuario || '');
                    await renderQRToCanvas(doc, 'qr-attendance', simpleQR, 220, 'M');
                } catch (_) { /* QR não crítico */ }
            }
            setTimeout(function () {
                printWindow.print();
                printWindow.close();
            }, 250);
        };

        if (printWindow.document.readyState === 'complete') {
            populateAndPrint();
        } else {
            printWindow.onload = populateAndPrint;
            // Fallback para caso o onload falhe em capturar apos o document.write
            setTimeout(populateAndPrint, 1500); 
        }

    } catch (error) {
        console.error('Erro ao imprimir ficha PRO:', error);
        showToast('Ocorreu um erro inesperado ao gerar a ficha PRO.', 'error');
    }
}

/**
 * Gera e imprime o Laudo para Solicitação de AIH (Modelo-AIH.html).
 * Funciona tanto a partir do internamento aguardando vaga quanto da recepção.
 * @param {string} [patientId] - ID do paciente (se omitido, usa selecionado na recepção)
 */
window.handlePrintAIH = async function handlePrintAIH(patientId) {
    const pid = patientId
        || (state.patients || []).find(p => p.status === 'aguardando-internamento')?.id
        || state.cadastro?.currentPatientId;
    if (!pid) {
        showToast('Nenhum paciente para gerar AIH.', 'error');
        return;
    }

    // Busca dados do paciente — pode estar na fila ativa ou no cache da recepção
    let patient = (state.patients || []).find(p => p.id === pid)
        || (state.cadastro?.searchResults || []).find(p => p.id === pid);

    if (!patient) {
        // Fallback: em módulos como Regulação, o paciente pode não estar na listagem ativa
        try {
            const snap = await getDoc(doc(db, `institutions/${state.establishmentId}/patients`, pid));
            if (snap.exists()) {
                patient = { id: snap.id, ...snap.data() };
            }
        } catch (e) {
            console.error('Erro ao buscar paciente do DB para AIH:', e);
        }
    }

    if (!patient) {
        showToast('Dados do paciente não encontrados.', 'error');
        return;
    }
    if (!patient.nomeCompleto && patient.name) patient.nomeCompleto = patient.name;

    const { doctorName: _defName, doctorCRM: _defCRM, doctorUF: _defUF } = PrintUtils.resolveDoctorInfo(state.user);
    const aihDados = window._aihDraft || patient.aihData || {};
    const faDados = window._faDraft || patient.faData || {};
    // Priorizar dados do médico do formulário AIH, com fallback em doctorSettings
    const doctorName = aihDados.doctorName?.trim() || _defName;
    const doctorCRM = aihDados.doctorCrm?.trim() || _defCRM;
    const doctorUF = aihDados.doctorUf?.trim() || _defUF;
    const notes = patient.doctorNotes || {};

    // Monta anamnese a partir do SOAP salvo + dados da triagem
    const anamneseParts = [];
    if (notes.subjectiveText || notes.subjective) anamneseParts.push((notes.subjectiveText || notes.subjective || '').replace(/<[^>]+>/g, ''));
    if (notes.objectiveText || notes.objective) anamneseParts.push((notes.objectiveText || notes.objective || '').replace(/<[^>]+>/g, ''));
    if (patient.triageData?.queixaPrincipal) anamneseParts.unshift(`QP: ${patient.triageData.queixaPrincipal}`);
    const anamneseText = anamneseParts.filter(Boolean).join('\n\n');

    // Endereço: prioritiza FA → cadastro
    const faEndereco = [faDados.pacLogradouro, faDados.pacNumero, faDados.pacComplemento].filter(Boolean).join(', ');
    const dbEndereco = [patient.logradouro, patient.semNumero ? 'S/N' : patient.numero, patient.complemento].filter(Boolean).join(', ');
    const cepFmt = (patient.cep || '').replace(/\D/g, '').replace(/^(\d{5})(\d{3})$/, '$1-$2');

    // Labels completos em maiúsculas para Clínica e Caráter
    const CLINICA_LABEL = {
        'clinica': 'CLÍNICA MÉDICA', 'cirurgica': 'CIRÚRGICA', 'obstetrica': 'OBSTÉTRICA',
        'pediatrica': 'PEDIÁTRICA', 'psiquiatrica': 'PSIQUIÁTRICA', 'tisiologia': 'TISIOLOGIA',
        'cr-cronica': 'CRÔNICA', 'reabilitacao': 'REABILITAÇÃO',
    };
    const CARATER_LABEL = {
        'urgencia': 'URGÊNCIA', 'eletivo': 'ELETIVO',
        'acid-trabalho-empregado': 'ACIDENTE DE TRABALHO (EMPREGADO)',
        'acid-trabalho-autonomo': 'ACIDENTE DE TRABALHO (AUTÔNOMO)',
        'acid-transito': 'ACIDENTE DE TRÂNSITO',
    };

    // Formatar doc_profissional a partir do número de documento (CPF ou CNS)
    const rawDoc = aihDados.doctorDocumento || '';
    let docProfissional;
    if (rawDoc) {
        const tipoDoc = aihDados.doctorTipoDoc || 'CNS';
        docProfissional = tipoDoc === 'CPF'
            ? rawDoc.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4')
            : rawDoc.replace(/(\d{3})(\d{4})(\d{4})(\d{4})/, '$1 $2 $3 $4');
    } else {
        docProfissional = `CRM-${doctorUF} ${doctorCRM}`;
    }

    const now = new Date();
    const dataEmissao = now.toLocaleDateString('pt-BR');

    const templateData = {
        logo2: state.config?.logo2_url ? `<img src="${state.config.logo2_url}" style="max-height:100%;max-width:100%">` : '',
        // Estabelecimento: formulário → automático
        nome_estab_solicitante: aihDados.estabSolicitante || state.config?.nomeInstituicao || '',
        cnes_solicitante: aihDados.cnesSolicitante || state.config?.cnes || '',
        nome_estab_executante: aihDados.estabExecutante || state.config?.nomeInstituicao || '',
        cnes_executante: aihDados.cnesExecutante || state.config?.cnes || '',
        // Paciente: FA → banco de dados (em maiúsculas)
        nome_paciente: (faDados.pacNome || patient.nomeCompleto || '').toUpperCase(),
        prontuario: faDados.pacProntuario || patient.prontuario || '',
        cns: faDados.pacCns || patient.cns || '',
        data_nascimento: faDados.pacNascimento || (patient.dataNascimento ? Helpers.formatBirthdateString(patient.dataNascimento) : ''),
        sexo: faDados.pacSexo || patient.sexo || '',
        raca_cor: (faDados.pacRaca || patient.racaCor || patient.raca_cor || '').toUpperCase(),
        nome_mae: (faDados.pacMae || patient.nomeMae || '').toUpperCase(),
        telefone1: faDados.pacTel1 || patient.tel1 || patient.telefone || '',
        responsavel: (faDados.pacResponsavel || patient.responsavelNome || '').toUpperCase(),
        telefone2: faDados.pacTel2 || patient.tel2 || '',
        endereco: (faEndereco || dbEndereco).toUpperCase(),
        municipio: (faDados.pacMunicipio || patient.cidade || '').toUpperCase(),
        ibge: faDados.pacIbge || patient.ibge || '',
        uf: (faDados.pacUf || patient.uf || '').toUpperCase(),
        cep: faDados.pacCep || cepFmt,
        sinais_sintomas: aihDados.sinaisSintomas?.trim() || anamneseText,
        condicoes: aihDados.justificativa || '',
        resultados: aihDados.examesComp || '',
        diagnostico_inicial: aihDados.diagnosticoNome || notes.diagnosis || notes.assessment || '',
        cid_principal: aihDados.cidPrincipal || notes.cid || '',
        cid_secundario: aihDados.cidSecundario || '',
        cid_associado: '',
        procedimento_desc: aihDados.procNome || '',
        procedimento_codigo: aihDados.procCodigo || '',
        clinica: CLINICA_LABEL[aihDados.clinica] || (aihDados.clinica || 'CLÍNICA MÉDICA').toUpperCase(),
        carater_internacao: CARATER_LABEL[aihDados.carater] || (aihDados.carater || '').toUpperCase(),
        doc_tipo_31: aihDados.doctorTipoDoc || 'CNS',
        doc_profissional: docProfissional,
        nome_medico: doctorName,
        data_solicitacao: dataEmissao,
        assinatura_medico: '',
        acidente: '',
        cnpj_seguradora: '',
        num_bilhete: '',
        serie: '',
        cnpj_empresa: '',
        cnae_da_empresa: '',
        cbor: '',
        vinculo: '',
        nome_autorizador: '',
        cod_orgao_emissor: '',
        doc_tipo_48: '',
        documento_autorizador: '',
        data_autorizacao: '',
        assinatura_autorizador: '',
        num_autorizacao: aihDados.aihNumero || ''
    };

    try {
        const resp = await fetch('docs/Modelo-AIH.html');
        if (!resp.ok) { showToast('Modelo Modelo-AIH.html não encontrado.', 'error'); return; }
        const templateHtml = await resp.text();

        const aihBgUrl = `${window.location.origin}/assets/img/aih-300ppi.webp`;
        const finalHtml = templateHtml
            .replace('__AIH_BG_URL__', aihBgUrl)
            .replace(/<%=([\s\S]+?)%>/g, function (match, code) {
                try {
                    return new Function('aih', 'return (' + code + ');')(templateData) || '';
                } catch (e) {
                    console.warn("Erro ao renderizar variável na AIH: " + code, e);
                    return '';
                }
            });

        const w = window.open('', '_blank', 'width=950,height=800');
        if (!w) { showToast('Bloqueio de popup. Permita popups para imprimir.', 'error'); return; }

        w.document.write(finalHtml);
        w.document.close();
        w.onload = () => {
            setTimeout(() => { w.focus(); w.print(); }, 400);
        };
    } catch (e) {
        console.error('Erro ao gerar AIH:', e);
        showToast('Erro ao gerar Laudo AIH.', 'error');
    }
}

async function handlePrintPatientLabel() {
    if (!state.cadastro.currentPatientId) {
        showToast('Nenhum paciente selecionado.', 'error');
        return;
    }
    const patient = state.cadastro.searchResults.find(p => p.id === state.cadastro.currentPatientId);
    if (!patient) {
        showToast('Dados do paciente não encontrados.', 'error');
        return;
    }
    try {
        const response = await fetch('docs/ETIQUETA-PRONT.html');
        if (!response.ok) {
            showToast('Erro ao carregar modelo da etiqueta.', 'error');
            return;
        }
        const template = await response.text();
        const printWindow = window.open('', '_blank', 'height=300,width=500');
        printWindow.document.write(template);
        printWindow.document.close();
        const _fillLabel = async () => {
            const d = printWindow.document;
            const lNome = d.getElementById('lbl-nome'); if (lNome) lNome.textContent = patient.nomeCompleto || '';
            const lDn   = d.getElementById('lbl-dn');   if (lDn)   lDn.textContent   = patient.dataNascimento ? Helpers.formatBirthdateString(patient.dataNascimento) : '--/--/----';
            const lPrnt = d.getElementById('lbl-pront'); if (lPrnt) lPrnt.textContent = patient.prontuario || '---';
            try {
                const qrData = generatePatientQRData(patient);
                await renderQRToCanvas(d, 'qr-patient', qrData);
            } catch (e) {
                console.warn('QR geração falhou na etiqueta:', e);
            }
            setTimeout(function () { printWindow.print(); printWindow.close(); }, 250);
        };
        if (printWindow.document.readyState === 'complete') {
            _fillLabel();
        } else {
            printWindow.onload = _fillLabel;
            setTimeout(_fillLabel, 1200);
        }
    } catch (error) {
        console.error('Erro ao imprimir etiqueta:', error);
        showToast('Ocorreu um erro ao gerar a etiqueta.', 'error');
    }
}

async function handlePrintWristband() {
    if (!state.cadastro.currentPatientId) {
        showToast('Nenhum paciente selecionado.', 'error');
        return;
    }
    const patient = state.cadastro.searchResults.find(p => p.id === state.cadastro.currentPatientId);
    if (!patient) {
        showToast('Dados do paciente não encontrados.', 'error');
        return;
    }
    try {
        const response = await fetch('docs/PULSEIRA-ATEND.html');
        if (!response.ok) {
            showToast('Erro ao carregar modelo da pulseira.', 'error');
            return;
        }
        const template = await response.text();
        const printWindow = window.open('', '_blank', 'height=300,width=900');
        printWindow.document.write(template);
        printWindow.document.close();
        const _fillWristband = async () => {
            const d = printWindow.document;
            const pNome = d.getElementById('puls-nome');   if (pNome)  pNome.textContent  = patient.nomeCompleto || '';
            const pDn   = d.getElementById('puls-dn');     if (pDn)    pDn.textContent    = patient.dataNascimento ? Helpers.formatBirthdateString(patient.dataNascimento) : '--/--/----';
            const pAtd  = d.getElementById('puls-atend');  if (pAtd)   pAtd.textContent   = patient.prontuario || '---';
            const pMae  = d.getElementById('puls-mae');    if (pMae)   pMae.textContent   = patient.nomeMae || '---';
            // Alergias: campo direto no paciente ou dentro de triageData
            const _alergias = (patient.alergias || patient.triageData?.alergias || '').trim();
            const alergEl = d.getElementById('puls-alergias');
            if (alergEl && _alergias) {
                alergEl.innerHTML = `<span style="color:#cc0000;font-weight:bold;">${_alergias.toUpperCase()}</span>`;
            }
            try {
                const attendanceQR = generateAttendanceQRData(patient, patient.prontuario || '');
                await renderQRToCanvas(d, 'qr-attendance', attendanceQR);
            } catch (e) {
                console.warn('QR geração falhou na pulseira:', e);
            }
            setTimeout(function () { printWindow.print(); printWindow.close(); }, 250);
        };
        if (printWindow.document.readyState === 'complete') {
            _fillWristband();
        } else {
            printWindow.onload = _fillWristband;
            setTimeout(_fillWristband, 1200);
        }
    } catch (error) {
        console.error('Erro ao imprimir pulseira:', error);
        showToast('Ocorreu um erro ao gerar a pulseira.', 'error');
    }
}

// ─── Carteirinha do Paciente ───────────────────────────────────────────────────

function _formatCNS(cns) {
    const d = (cns || '').replace(/\D/g, '');
    if (d.length !== 15) return cns || '';
    return `${d.slice(0,3)} ${d.slice(3,7)} ${d.slice(7,11)} ${d.slice(11,15)}`;
}

function _fillCardSlot(doc, n, patient, config) {
    const nome = patient.nomeCompleto || patient.name || '';
    
    const frenteNomeEl = doc.getElementById(`card${n}-frente-nome`);
    if (frenteNomeEl) {
        frenteNomeEl.textContent = nome;
        if (nome.length > 45) {
            frenteNomeEl.style.fontSize = '9px';
            frenteNomeEl.style.lineHeight = '1.2';
        } else if (nome.length > 30) {
            frenteNomeEl.style.fontSize = '11px';
            frenteNomeEl.style.lineHeight = '1.1';
        } else {
            frenteNomeEl.style.fontSize = '';
            frenteNomeEl.style.lineHeight = '';
        }
    }

    const versoNomeEl = doc.getElementById(`card${n}-nome`);
    if (versoNomeEl) {
        versoNomeEl.textContent = nome;
        if (nome.length > 45) {
            versoNomeEl.style.fontSize = '9px';
            versoNomeEl.style.lineHeight = '1.2';
        } else if (nome.length > 30) {
            versoNomeEl.style.fontSize = '11px';
            versoNomeEl.style.lineHeight = '1.1';
        } else {
            versoNomeEl.style.fontSize = '';
            versoNomeEl.style.lineHeight = '';
        }
    }
    doc.getElementById(`card${n}-dn`).textContent           = patient.dataNascimento ? Helpers.formatBirthdateString(patient.dataNascimento) : '—';
    doc.getElementById(`card${n}-cns`).textContent          = _formatCNS(patient.cns);
    doc.getElementById(`card${n}-prontuario`).textContent   = patient.prontuario || '—';
    doc.getElementById(`card${n}-mantenedora`).textContent  = config.nomeMantenedora || '';
    doc.getElementById(`card${n}-instituicao`).textContent  = config.nomeInstituicao || '';
    const ll = doc.getElementById(`card${n}-logo-left`);
    const lr = doc.getElementById(`card${n}-logo-right`);
    if (config.logo2_url) { ll.src = config.logo2_url; ll.classList.remove('hidden'); }
    if (config.logo1_url) { lr.src = config.logo1_url; lr.classList.remove('hidden'); }
}

async function handlePrintCarteirinha() {
    if (!state.cadastro.currentPatientId) {
        showToast('Nenhum paciente selecionado.', 'error');
        return;
    }
    const patient = state.cadastro.searchResults.find(p => p.id === state.cadastro.currentPatientId);
    if (!patient) {
        showToast('Dados do paciente não encontrados.', 'error');
        return;
    }
    try {
        const response = await fetch('docs/CARTEIRINHA-PACIENTE.html');
        if (!response.ok) { showToast('Erro ao carregar modelo da carteirinha.', 'error'); return; }
        const template = await response.text();
        const parser = new DOMParser();
        const doc = parser.parseFromString(template, 'text/html');

        const cfg = state.config || {};
        _fillCardSlot(doc, 1, patient, cfg);
        // slots 2-4 ficam vazios
        for (let i = 2; i <= 4; i++) {
            const mant = doc.getElementById(`card${i}-mantenedora`);
            const inst = doc.getElementById(`card${i}-instituicao`);
            if (mant) mant.textContent = cfg.nomeMantenedora || '';
            if (inst) inst.textContent = cfg.nomeInstituicao || '';
        }
        
        try {
            await renderQRToCanvas(doc, 'card1-qr', generateCarteirinhaQRData(patient), 200, 'Q');
        } catch (e) {
            console.warn('QR carteirinha falhou:', e);
        }
        
        const finalHtml = '<!DOCTYPE html>\n' + doc.documentElement.outerHTML;
        import('./ui/PrintUtils.js').then(({ PrintUtils }) => {
            PrintUtils.openPrintWindow(finalHtml);
        });
    } catch (error) {
        console.error('Erro ao imprimir carteirinha:', error);
        showToast('Ocorreu um erro ao gerar a carteirinha.', 'error');
    }
}

async function openCarteirinhaLoteModal() {
    const { value: _ } = await Swal.fire({
        title: '🪪 Carteirinhas em Lote',
        width: 640,
        html: `
        <style>
            #cl-tabs { display:flex; gap:6px; margin-bottom:10px; }
            .cl-tab { flex:1; padding:6px 10px; border:1px solid #d1d5db; border-radius:6px; background:#f9fafb;
                       font-size:12px; font-weight:600; cursor:pointer; color:#374151; transition:all .15s; }
            .cl-tab.active { background:#1a56a0; color:#fff; border-color:#1a56a0; }
            #cl-fila-lista { max-height:180px; overflow-y:auto; border:1px solid #e5e7eb; border-radius:6px;
                              font-size:12px; text-align:left; }
            .cl-fila-item { display:flex; align-items:center; gap:8px; padding:6px 10px;
                             border-bottom:1px solid #f3f4f6; cursor:pointer; transition:background .1s; }
            .cl-fila-item:hover { background:#f0f4ff; }
            .cl-fila-item:last-child { border-bottom:none; }
            #cl-busca-wrap { position:relative; }
            #cl-busca { width:100%; padding:7px 10px; border:1px solid #d1d5db; border-radius:6px; font-size:13px; }
            #cl-busca-resultados { text-align:left; max-height:150px; overflow-y:auto; border:1px solid #e5e7eb;
                                    border-radius:6px; margin-top:4px; font-size:12px; }
            .cl-res-item { display:flex; align-items:center; gap:8px; padding:6px 10px;
                            border-bottom:1px solid #f3f4f6; cursor:pointer; transition:background .1s; }
            .cl-res-item:hover { background:#f0f4ff; }
            .cl-res-item:last-child { border-bottom:none; }
            #cl-selecionados-wrap { margin-top:10px; text-align:left; }
            #cl-chips { display:flex; flex-wrap:wrap; gap:5px; min-height:28px; padding:4px;
                         border:1px dashed #d1d5db; border-radius:6px; background:#fafafa; }
            .cl-chip { display:flex; align-items:center; gap:4px; background:#dbeafe; color:#1e40af;
                        padding:3px 8px; border-radius:20px; font-size:11px; font-weight:600; }
            .cl-chip button { background:none; border:none; cursor:pointer; color:#3b82f6; font-size:12px;
                               padding:0; line-height:1; font-weight:700; }
            #cl-contador { font-size:11px; color:#6b7280; margin-top:6px; }
        </style>
        <div id="cl-tabs">
            <button class="cl-tab active" onclick="clMostrarAba('fila')">👥 Fila Ativa</button>
            <button class="cl-tab" onclick="clMostrarAba('busca')">🔍 Buscar Cadastro</button>
        </div>
        <div id="cl-aba-fila">
            <div id="cl-fila-lista">
                <div style="padding:10px;color:#9ca3af;font-size:12px;">Carregando fila...</div>
            </div>
        </div>
        <div id="cl-aba-busca" style="display:none">
            <div id="cl-busca-wrap">
                <input id="cl-busca" placeholder="Nome, CPF, CNS ou prontuário..." autocomplete="off">
            </div>
            <div id="cl-busca-resultados"></div>
        </div>
        <div id="cl-selecionados-wrap">
            <div style="font-size:11px;font-weight:700;color:#4b5563;margin-bottom:4px;display:flex;justify-content:space-between;align-items:center;">
                <span>SELECIONADOS</span>
                <button onclick="clLimparTodos()" style="font-size:10px;color:#ef4444;background:none;border:none;cursor:pointer;font-weight:600;">Limpar tudo</button>
            </div>
            <div id="cl-chips"></div>
            <div id="cl-contador">0 paciente(s) — 0 folha(s) A4</div>
        </div>`,
        showCancelButton: true,
        confirmButtonText: '🖨 Gerar Carteirinhas',
        cancelButtonText: 'Cancelar',
        confirmButtonColor: '#1a56a0',
        didOpen: () => {
            window._clSelecionados = [];

            window.clMostrarAba = (aba) => {
                document.getElementById('cl-aba-fila').style.display  = aba === 'fila'  ? '' : 'none';
                document.getElementById('cl-aba-busca').style.display = aba === 'busca' ? '' : 'none';
                document.querySelectorAll('.cl-tab').forEach((t, i) => t.classList.toggle('active', (i === 0) === (aba === 'fila')));
            };

            window.clAtualizarContador = () => {
                const n = window._clSelecionados.length;
                document.getElementById('cl-contador').textContent =
                    `${n} paciente(s) — ${Math.ceil(n / 4) || 0} folha(s) A4`;
            };

            window.clAdicionarPaciente = (p) => {
                if (window._clSelecionados.find(x => x.id === p.id)) return;
                window._clSelecionados.push(p);
                const chips = document.getElementById('cl-chips');
                const chip = document.createElement('div');
                chip.className = 'cl-chip';
                chip.dataset.id = p.id;
                chip.innerHTML = `👤 ${p.nomeCompleto || p.name || 'Paciente'} <button onclick="clRemoverPaciente('${p.id}')">×</button>`;
                chips.appendChild(chip);
                window.clAtualizarContador();
            };

            window.clRemoverPaciente = (id) => {
                window._clSelecionados = window._clSelecionados.filter(p => p.id !== id);
                const chip = document.querySelector(`.cl-chip[data-id="${id}"]`);
                if (chip) chip.remove();
                window.clAtualizarContador();
            };

            window.clLimparTodos = () => {
                window._clSelecionados = [];
                document.getElementById('cl-chips').innerHTML = '';
                window.clAtualizarContador();
            };

            // Popula fila ativa
            const filaEl = document.getElementById('cl-fila-lista');
            const fila = (state.patients || []).filter(p => p.nomeCompleto || p.name);
            if (fila.length === 0) {
                filaEl.innerHTML = '<div style="padding:10px;color:#9ca3af;font-size:12px;">Nenhum paciente na fila.</div>';
            } else {
                filaEl.innerHTML = fila.map(p =>
                    `<div class="cl-fila-item" onclick="clAdicionarPaciente(${JSON.stringify(p).replace(/"/g, '&quot;')})">
                        <span>👤</span>
                        <div>
                            <div style="font-weight:600">${p.nomeCompleto || p.name}</div>
                            <div style="font-size:10px;color:#6b7280">DN: ${p.dataNascimento ? Helpers.formatBirthdateString(p.dataNascimento) : '—'} | Pront.: ${p.prontuario || '—'}</div>
                        </div>
                    </div>`
                ).join('');
            }

            // Busca no cadastro
            let buscaTimer;
            document.getElementById('cl-busca').addEventListener('input', (e) => {
                clearTimeout(buscaTimer);
                const val = e.target.value.trim();
                if (val.length < 3) { document.getElementById('cl-busca-resultados').innerHTML = ''; return; }
                document.getElementById('cl-busca-resultados').innerHTML = '<div style="padding:8px;color:#9ca3af">🔍 Buscando...</div>';
                buscaTimer = setTimeout(async () => {
                    try {
                        const colRef = collection(db, `institutions/${state.establishmentId}/permanent_records`);
                        const digits = val.replace(/\D/g, '');
                        let snap;
                        if (digits.length === 11) {
                            snap = await getDocs(query(colRef, where('cpf_raw', '==', digits), limit(5)));
                        } else if (digits.length === 15) {
                            snap = await getDocs(query(colRef, where('cns_raw', '==', digits), limit(5)));
                        } else if (/^\d{6,8}$/.test(digits) && val === digits) {
                            snap = await getDocs(query(colRef, where('prontuario', '==', digits.padStart(8,'0')), limit(1)));
                        } else {
                            const term = Helpers.normalizeText(val);
                            snap = await getDocs(query(colRef, orderBy('nomeCompleto_normalized'), startAt(term), endAt(term + '\uf8ff'), limit(10)));
                        }
                        const res = snap.docs.map(d => ({ id: d.id, ...d.data() }));
                        const el = document.getElementById('cl-busca-resultados');
                        if (res.length === 0) {
                            el.innerHTML = '<div style="padding:8px;color:#9ca3af;font-size:12px;">Nenhum resultado.</div>';
                        } else {
                            el.innerHTML = res.map(p =>
                                `<div class="cl-res-item" onclick="clAdicionarPaciente(${JSON.stringify(p).replace(/"/g, '&quot;')})">
                                    <span>👤</span>
                                    <div>
                                        <div style="font-weight:600">${p.nomeCompleto || '—'}</div>
                                        <div style="font-size:10px;color:#6b7280">DN: ${p.dataNascimento ? Helpers.formatBirthdateString(p.dataNascimento) : '—'} | CNS: ${p.cns || '—'}</div>
                                    </div>
                                </div>`
                            ).join('');
                        }
                    } catch (e) {
                        console.error('Busca lote:', e);
                        document.getElementById('cl-busca-resultados').innerHTML = '<div style="padding:8px;color:#ef4444">Erro na busca.</div>';
                    }
                }, 350);
            });
        },
        preConfirm: () => {
            if (!window._clSelecionados || window._clSelecionados.length === 0) {
                Swal.showValidationMessage('Selecione ao menos um paciente.');
                return false;
            }
            return window._clSelecionados;
        }
    });

    if (_) await printCarteirinhasLote(_);
}

async function printCarteirinhasLote(patients) {
    if (!patients || patients.length === 0) return;
    const cfg = state.config || {};

    // Extrai CSS do template base
    const response = await fetch('docs/CARTEIRINHA-PACIENTE.html');
    if (!response.ok) { showToast('Erro ao carregar modelo da carteirinha.', 'error'); return; }
    const baseDom = new DOMParser().parseFromString(await response.text(), 'text/html');
    const baseCSS = baseDom.querySelector('style').textContent;

    // Gera HTML de um card com ID global único (gi = índice global 0-based)
    const cardHTML = (gi, p) => {
        const nome       = (p && (p.nomeCompleto || p.name)) || '';
        let nameStyle    = '';
        if (nome.length > 45) nameStyle = ' style="font-size: 9px; line-height: 1.2;"';
        else if (nome.length > 30) nameStyle = ' style="font-size: 11px; line-height: 1.1;"';
        
        const dn         = (p && p.dataNascimento) ? Helpers.formatBirthdateString(p.dataNascimento) : '—';
        const cns        = _formatCNS(p && p.cns);
        const pront      = (p && p.prontuario) || '—';
        const manten     = cfg.nomeMantenedora || '';
        const inst       = cfg.nomeInstituicao || '';
        const logoL      = cfg.logo2_url ? `<img id="ll${gi}" class="frente-logo" src="${cfg.logo2_url}" alt="">` : '<div style="width:9mm"></div>';
        const logoR      = cfg.logo1_url ? `<img id="lr${gi}" class="frente-logo" src="${cfg.logo1_url}" alt="">` : '<div style="width:9mm"></div>';
        return `
        <div class="card${p ? '' : ' vazio'}">
            <div class="frente">
                <div class="frente-tarja">
                    ${logoL}
                    <div class="frente-titulo">${manten}<br>Carteirinha do Paciente</div>
                    ${logoR}
                </div>
                <div class="frente-corpo">
                    <div class="frente-label-cartao">Paciente</div>
                    <div class="frente-nome"${nameStyle}>${nome}</div>
                </div>
                <div class="frente-rodape">${inst}</div>
                <span class="dobra-hint">✂ dobrar</span>
            </div>
            <div class="verso">
                <div class="verso-header"><span class="verso-titulo">Dados de Identificação</span></div>
                <div class="verso-corpo">
                    <div class="verso-dados">
                        <div class="campo"><span class="campo-label">Nome</span><span class="campo-valor destaque"${nameStyle}>${nome}</span></div>
                        <div class="campo"><span class="campo-label">Data de Nascimento</span><span class="campo-valor">${dn}</span></div>
                        <div class="campo"><span class="campo-label">CNS</span><span class="campo-valor mono">${cns}</span></div>
                        <div class="campo"><span class="campo-label">Nº Prontuário</span><span class="campo-valor mono">${pront}</span></div>
                    </div>
                    <div class="verso-qr">
                        <img id="qr${gi}" alt="QR Code" style="width:22mm;height:22mm;display:block;object-fit:contain;">
                        <span class="verso-qr-label">Identificação</span>
                    </div>
                </div>
                <div class="verso-rodape">Válida mediante apresentação de documento de identidade.</div>
            </div>
        </div>`;
    };

    const corte = `<div class="corte"><div class="corte-linha"></div>✂<div class="corte-linha"></div></div>`;

    let pagesHTML = '';
    for (let i = 0; i < patients.length; i += 4) {
        const grupo = patients.slice(i, i + 4);
        let folha = '<div class="folha">';
        for (let s = 0; s < 4; s++) {
            folha += cardHTML(i + s, grupo[s] || null);
            if (s < 3) folha += corte;
        }
        folha += '</div>';
        if (i > 0) pagesHTML += '<div style="page-break-before:always"></div>';
        pagesHTML += folha;
    }

    const fullHtml = `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="UTF-8">
        <style>${baseCSS}
        @page{size:A4 portrait;margin:8mm 20mm;}
        @media print{body{background:white;}.folha{padding:0;}}
        .frente-logo{height:9mm;width:auto;max-width:18mm;object-fit:contain;filter:brightness(0) invert(1);flex-shrink:0;}
        </style></head><body>${pagesHTML}
        <script src="https://cdn.jsdelivr.net/npm/qrcode@1.5.3/build/qrcode.min.js"><\/script>
        </body></html>`;

    const parser = new DOMParser();
    const doc = parser.parseFromString(fullHtml, 'text/html');

    const qrPromises = [];
    for (let i = 0; i < patients.length; i++) {
        const p = patients[i];
        if (!p) continue;
        qrPromises.push(
            renderQRToCanvas(doc, `qr${i}`, generateCarteirinhaQRData(p), 200, 'Q')
                .catch(e => console.warn('QR lote:', e))
        );
    }
    
    await Promise.all(qrPromises);

    const finalHtml = '<!DOCTYPE html>\n' + doc.documentElement.outerHTML;
    import('./ui/PrintUtils.js').then(({ PrintUtils }) => {
        PrintUtils.openPrintWindow(finalHtml);
    });
}

// ─── fim Carteirinha ───────────────────────────────────────────────────────────

async function fetchAddressFromCEP(cep) {
    cep = cep.replace(/\D/g, '');
    if (cep.length !== 8) return;
    try {
        const response = await fetch(`https://viacep.com.br/ws/${cep}/json/`);
        const data = await response.json();
        if (!data.erro) {
            document.getElementById('logradouro').value = data.logradouro.toUpperCase();
            document.getElementById('bairro').value = data.bairro.toUpperCase();
            document.getElementById('cidade').value = data.localidade.toUpperCase();
            document.getElementById('uf').value = data.uf.toUpperCase();
            document.getElementById('numero').focus();
        } else { showToast('CEP não encontrado.', 'error'); }
    } catch (error) { console.error(error); showToast('Erro ao buscar CEP.', 'error'); }
}

function applyMask(input, mask) {
    let value = input.value.replace(/\D/g, '');
    let maskedValue = '';
    let k = 0;
    for (let i = 0; i < mask.length; i++) { if (k >= value.length) break; if (mask[i] === '0') { maskedValue += value[k++]; } else { maskedValue += mask[i]; } }
    input.value = maskedValue;
}
function applyAllMasks() { document.querySelectorAll('input[data-mask]').forEach(input => applyMask(input, input.dataset.mask)); }

// Global para prescrição
// LÓGICA DAS RECEITAS --- SALVAR E EDITAR
// --- GERENCIAMENTO DE RECEITAS NO ATENDIMENTO ---
window.savedPrescriptions = [];
window.isAttendanceFinalized = false;

// Função para desenhar a lista de receitas na tela do médico
// Função para desenhar a lista de receitas (Agora com botão de Imprimir)
window.renderPrescriptions = function () {
    const list = document.getElementById('prescription-history-list');
    if (!list) return;

    if (window.savedPrescriptions.length === 0) {
        list.innerHTML = '<p class="text-sm text-gray-500 italic">Nenhuma receita gerada ainda.</p>';
        return;
    }

    list.innerHTML = window.savedPrescriptions.map((p, index) => { const qr = qrBadgeHtml(p, index); return `
        <div class="flex justify-between items-center bg-gray-50 p-3 border rounded shadow-sm hover:shadow transition mb-2">
            <div class="flex items-center gap-3">
                <span class="text-2xl bg-blue-100 p-2 rounded-lg text-blue-600">📄</span>
                <div>
                    <div class="text-xs text-gray-400">${p.date} às ${p.time} ${qr.badge}</div>
                    <div class="font-bold text-sm text-gray-800 line-clamp-1">${p.summary || 'Receita Médica'}</div>
                </div>
            </div>
            <div class="flex gap-2">
                <button onclick="window.printSavedPrescription(${index})" class="text-purple-600 hover:text-purple-800 p-2 bg-purple-100 hover:bg-purple-200 rounded transition" title="Imprimir Receita">🖨️</button>
                
                <button onclick="window.viewPrescription(${index})" class="text-blue-500 hover:text-blue-700 p-2 bg-blue-100 rounded" title="Visualizar">👁️</button>
                <button onclick="window.editPrescription(${index})" class="text-yellow-600 hover:text-yellow-700 p-2 bg-yellow-100 rounded" title="Editar">✏️</button>
                ${qr.btn}
                <button onclick="window.deletePrescription(${index})" class="text-red-500 hover:text-red-700 p-2 bg-red-100 rounded" title="Excluir">🗑️</button>
            </div>
        </div>
    `; }).join('');
};

// 25/02/2026 17:39 - Função para desenhar a lista de receitas na tela do médico
window.renderCertificates = function () {
    // Aponta para o ID da lista de atestados que colocámos no templates.js
    const list = document.getElementById('certificate-history-list');
    if (!list) return;

    // Verifica se a array existe e se tem itens
    if (!window.savedCertificates || window.savedCertificates.length === 0) {
        list.innerHTML = '<p class="text-sm text-gray-500 italic">Nenhum atestado gerado ainda.</p>';
        return;
    }

    list.innerHTML = window.savedCertificates.map((cert, index) => `
        <div class="flex justify-between items-center bg-gray-50 p-3 border rounded shadow-sm hover:shadow transition mb-2 border-l-4 border-l-green-500">
            <div class="flex items-center gap-3">
                <span class="text-2xl bg-green-100 p-2 rounded-lg text-green-600">📝</span>
                <div>
                    <div class="text-xs text-gray-400">${cert.date} às ${cert.time}</div>
                    <div class="font-bold text-sm text-gray-800 line-clamp-1">${cert.summary || 'Atestado Médico'}</div>
                </div>
            </div>
            <div class="flex gap-2">
                <button onclick="window.printSavedCertificate(${index})" class="text-purple-600 hover:text-purple-800 p-2 bg-purple-100 hover:bg-purple-200 rounded transition" title="Imprimir Atestado">🖨️</button>
                <button onclick="window.viewCertificate(${index})" class="text-blue-500 hover:text-blue-700 p-2 bg-blue-100 rounded" title="Visualizar">👁️</button>
                <button onclick="window.editCertificate(${index})" class="text-yellow-600 hover:text-yellow-700 p-2 bg-yellow-100 rounded" title="Editar">✏️</button>
                <button onclick="window.deleteCertificate(${index})" class="text-red-500 hover:text-red-700 p-2 bg-red-100 rounded" title="Excluir">🗑️</button>
            </div>
        </div>
    `).join('');
};

// NOVO 22/02/26:: LÓGICA DE CRIAÇÃO, VISUALIZAÇÃO, EDIÇÃO E EXCLUSÃO DE RECEITAS
// Modificada 23/02/26: incluir os dados dos pacientes  
window.abrirPrescricao = function (btn) {
    if (!state.prescModal) return;

    // Lemos TODOS os dados (incluindo os novos)
    const patientData = {
        id: btn.dataset.id || 'novo',
        name: btn.dataset.nome || '',
        birthdate: btn.dataset.nasc || '',
        weight: btn.dataset.peso || '',
        cpf: btn.dataset.cpf || '',
        address: btn.dataset.endereco || '',
        gender: btn.dataset.gender || '',
        height: btn.dataset.altura || '',
        allergies: btn.dataset.alergias || '',
        // diagnósticos (CID-10) do atendimento: viram atalhos no campo CID-10 de cada medicamento
        diagnoses: (window._cid10State?.diagnoses || []).map(d => ({ code: d.code, name: d.name }))
    };

    state.prescModal.onSave = async (prescriptionData) => {
        // ASSINATURA CBO SUS: Adiciona a assinatura se o profissional tiver o campo
        if (state.profissional_cbo) {
            prescriptionData.cbo_assinatura = state.profissional_cbo;
        }

        window.savedPrescriptions.push(prescriptionData);
        window.renderPrescriptions();

        const receitasLimpas = JSON.parse(JSON.stringify(window.savedPrescriptions));
        const pData = prescriptionData.patient;

        // PREPARAMOS OS DADOS PARA ATUALIZAR O PACIENTE
        const updates = { receitas: receitasLimpas };
        if (pData.weight) updates.weight = pData.weight;
        if (pData.cpf) updates.cpf = pData.cpf;
        if (pData.address) updates.address = pData.address;
        if (pData.gender) updates.gender = pData.gender;

        try {
            // GRAVA AS RECEITAS E OS DADOS DO PACIENTE AO MESMO TEMPO!
            await updateDoc(doc(db, `institutions/${state.establishmentId}/patients`, patientData.id), updates);

            // Atualiza os dados no botão atual para que, se ele clicar de novo, já tenha os dados
            btn.dataset.peso = pData.weight || '';
            btn.dataset.cpf = pData.cpf || '';
            btn.dataset.endereco = pData.address || '';
            btn.dataset.gender = pData.gender || '';

            Toast.success("Receita e dados do paciente salvos!");
        } catch (error) {
            console.error("Erro ao salvar:", error);
            Toast.error("Erro ao sincronizar com o servidor.");
        }
    };

    state.prescModal.open(patientData);
};

window.viewPrescription = function (index) {
    if (!state.prescModal) return;
    const p = window.savedPrescriptions[index];

    state.prescModal.onSave = null; // view-only: sem callback de salvar

    // Abre em modo somente-leitura — badge, campos desabilitados, botões ocultos
    state.prescModal.open(p.patient, true);

    state.prescModal.items = [...p.items]; // Injeta os itens salvos
    state.prescModal.refreshList();
};

window.editPrescription = function (index) {
    if (!state.prescModal) return;
    const p = window.savedPrescriptions[index];

    state.prescModal.onSave = async (updatedData) => {
        updatedData.id = p.id;

        window.savedPrescriptions[index] = updatedData;
        window.renderPrescriptions();

        const receitasLimpas = JSON.parse(JSON.stringify(window.savedPrescriptions));
        const pData = updatedData.patient;

        // Na edição, também atualizamos o paciente caso ele tenha corrigido o CPF/Endereço
        const updates = { receitas: receitasLimpas };
        if (pData.weight) updates.weight = pData.weight;
        if (pData.cpf) updates.cpf = pData.cpf;
        if (pData.address) updates.address = pData.address;
        if (pData.gender) updates.gender = pData.gender;

        try {
            await updateDoc(doc(db, `institutions/${state.establishmentId}/patients`, p.patient.id), updates);
            Toast.success("Receita atualizada com sucesso!");
        } catch (error) {
            console.error(error);
            Toast.error("Erro ao sincronizar com o servidor.");
        }
    };

    const patientDataParaEdicao = { ...p.patient, receitaId: p.id, documentos: p.documentos, qr_cancelado: p.qr_cancelado };
    state.prescModal.open(patientDataParaEdicao, false); // false = modo edição
    state.prescModal.items = [...p.items];
    state.prescModal.refreshList();
};

// ── Assinatura digital ICP-Brasil da receita (Fase 6) ─────────────────────────────────────────────
// O retorno do provedor em nuvem chega como /?sessao=…&code=<credentialId>: guarda e limpa a URL logo no início
try {
    const ret = assinatura.parseCloudReturn(window.location.search);
    if (ret) {
        sessionStorage.setItem('receitaAssinaturaRetorno', JSON.stringify(ret));
        const clean = new URLSearchParams(window.location.search);
        ['sessao', 'code'].forEach(k => clean.delete(k));
        history.replaceState(null, '', window.location.pathname + (clean.toString() ? `?${clean}` : '') + window.location.hash);
    }
} catch { /* sem sessionStorage: o médico refaz a assinatura */ }

// Grava a marca "assinado" na receita do paciente (histórico) depois que o servidor confirmou
async function marcarReceitaAssinada(institutionId, patientId, receitaId, docId) {
    try {
        const ref = doc(db, `institutions/${institutionId}/patients`, patientId);
        const snap = await getDoc(ref);
        const receitas = (snap.data()?.receitas || []).map(r => (r.id === receitaId ? { ...r, documentos: assinatura.markSigned(r.documentos, docId) } : r));
        await updateDoc(ref, { receitas: JSON.parse(JSON.stringify(receitas)) });
        const local = (window.savedPrescriptions || []).find(r => r.id === receitaId);
        if (local) { local.documentos = assinatura.markSigned(local.documentos, docId); window.renderPrescriptions?.(); }
    } catch (error) { console.error(error); Toast.warning('Assinada no servidor, mas o histórico não foi atualizado. Recarregue a tela.'); }
}

window.signPrescription = async function (index) {
    const rx = window.savedPrescriptions[index];
    if (!rx || !temQrAtivo(rx)) return;
    const institutionId = state.establishmentId;
    const cpf = assinatura.prescriberCpf();
    const st = await assinatura.statusAssinatura(institutionId);
    const a1Habilitado = st.ok && st.data?.a1 === true;
    if (st.ok && window.certBadge) window.certBadge.setStatus?.(st.data);
    const bm = st.ok ? certBadgeModel(st.data, new Date()) : { estado: 'oculto' };
    const ativoInfo = bm.estado === 'ativo' ? { rotulo: bm.provedor + (bm.certificado ? ` — ${bm.certificado}` : '') } : null;
    const signed = await openSignDocumentsDialog(rx.documentos, {
        assinarAtivo: async (docId) => {
            const r = await assinatura.assinarComAtivo(institutionId, docId);
            if (!r.ok && /Ative o certificado novamente|Nenhum certificado ativo/.test(r.message || '')) window.certBadge?.refresh();
            return r;
        },
        assinarA1: async (docId, file, senha) => {
            if (cpf.length !== 11) return { ok: false, message: 'Informe o seu CPF em "Dados do profissional" antes de assinar.' };
            return assinatura.assinarComA1({ institutionId, docId, file, senha, cpf });
        },
        baixarPdf: async (docId) => {
            const r = await assinatura.baixarPdf(institutionId, docId);
            if (r.ok) assinatura.downloadBase64Pdf(r.data.pdfBase64, r.data.nome);
            return r;
        },
        baixarAssinado: async (docId) => {
            const r = await assinatura.baixarAssinado(institutionId, docId);
            if (r.ok) assinatura.downloadBase64Pdf(r.data.pdfBase64, r.data.nome);
            return r;
        },
        enviarPdf: async (docId, file) => {
            if (cpf.length !== 11) return { ok: false, message: 'Informe o seu CPF em "Dados do profissional" antes de assinar.' };
            let b64;
            try { b64 = await assinatura.fileToBase64(file); } catch (e) { return { ok: false, message: e.message }; }
            return assinatura.enviarPdfAssinado(institutionId, docId, b64, cpf);
        },
        iniciarNuvem: async (docId) => {
            if (cpf.length !== 11) return { ok: false, message: 'Informe o seu CPF em "Dados do profissional" antes de assinar.' };
            return assinatura.iniciarNuvem(institutionId, docId, cpf, assinatura.callbackUriFor(window.location.origin));
        },
        abrirProvedor: ({ docId, sessao, endpoint }) => {
            try {
                sessionStorage.setItem(assinatura.PENDING_KEY, JSON.stringify({ institutionId, docId, sessao, receitaId: rx.id, patientId: rx.patient.id }));
            } catch { return Toast.error('O navegador bloqueou o armazenamento: não foi possível continuar.'); }
            window.location.href = endpoint; // o provedor devolve o médico para esta página
        },
    }, { rotulo: (g) => GROUP_BY_KEY[g]?.label || 'Documento', a1: a1Habilitado, ativo: ativoInfo, avisoTeste: bm.teste ? bm.avisoTeste : '' });
    window.certBadge?.refresh();
    for (const docId of signed) await marcarReceitaAssinada(institutionId, rx.patient.id, rx.id, docId);
};

// ── Certificado ativo: selo no cabeçalho (ativar uma vez, assinar várias receitas) ──
(function iniciarSeloCertificado() {
    let montado = false;
    const medico = () => /m[eé]dic|doctor|prescri/i.test(String(state.userRoleName || '')) || assinatura.prescriberCpf().length === 11;
    const timer = setInterval(() => {
        const host = document.getElementById('cert-badge-host');
        if (montado || !host || !state.establishmentId || !medico()) return;
        montado = true; clearInterval(timer);
        const institutionId = state.establishmentId;
        const handle = mountCertificateBadge(host, {
            obterStatus: async () => { const r = await assinatura.statusAssinatura(institutionId); return r.ok ? r.data : null; },
            listarOpcoes: async () => {
                const cpf = assinatura.prescriberCpf();
                if (cpf.length !== 11) return { ok: false, message: 'Informe o seu CPF em "Dados do profissional" antes de ativar.' };
                return assinatura.iniciarAtivacao(institutionId, cpf, assinatura.callbackUriFor(window.location.origin));
            },
            iniciar: (op, sessao) => {
                try { sessionStorage.setItem(assinatura.ATIVACAO_KEY, JSON.stringify({ institutionId, sessao, psc: op.psc, alias: op.alias || null })); } catch { return Toast.error('O navegador bloqueou o armazenamento: não foi possível continuar.'); }
                window.location.href = op.endpoint; // o provedor devolve o médico para esta página
            },
            encerrar: () => assinatura.encerrarCertificado(institutionId),
        });
        window.certBadge = { refresh: () => handle.refresh(), setStatus: () => {} };
        handle.refresh();
    }, 2500);
})();

// Ao voltar do provedor depois de "Ativar certificado": conclui a ativação
(function retomarAtivacaoCertificado() {
    let pend; let ret;
    try {
        ret = JSON.parse(sessionStorage.getItem('receitaAssinaturaRetorno') || 'null');
        pend = JSON.parse(sessionStorage.getItem(assinatura.ATIVACAO_KEY) || 'null');
    } catch { return; }
    if (!ret || !pend) return;
    let tentativas = 0;
    const timer = setInterval(async () => {
        if (++tentativas > 120) { clearInterval(timer); return; }
        if (state.establishmentId !== pend.institutionId) return;
        clearInterval(timer);
        try { sessionStorage.removeItem('receitaAssinaturaRetorno'); sessionStorage.removeItem(assinatura.ATIVACAO_KEY); } catch { /* ok */ }
        Toast.info('Ativando o certificado digital...');
        const r = await assinatura.concluirAtivacao(pend.institutionId, ret.sessao, ret.credentialId, ret.psc || pend.psc, pend.alias);
        if (!r.ok) return Toast.error(r.message);
        Toast.success('Certificado digital ativo.');
        window.certBadge?.refresh();
    }, 500);
})();

// Ao voltar do provedor: conclui a assinatura (espera o app carregar a unidade)
(function retomarAssinaturaNuvem() {
    let pend; let ret;
    try {
        ret = JSON.parse(sessionStorage.getItem('receitaAssinaturaRetorno') || 'null');
        pend = JSON.parse(sessionStorage.getItem(assinatura.PENDING_KEY) || 'null');
    } catch { return; }
    if (!ret || !pend) return;
    let tentativas = 0;
    const timer = setInterval(async () => {
        if (++tentativas > 120) { clearInterval(timer); return; }
        if (state.establishmentId !== pend.institutionId) return;
        clearInterval(timer);
        try { sessionStorage.removeItem('receitaAssinaturaRetorno'); sessionStorage.removeItem(assinatura.PENDING_KEY); } catch { /* ok */ }
        Toast.info('Concluindo a assinatura digital...');
        const r = await assinatura.concluirNuvem(pend.institutionId, pend.docId, ret.sessao, ret.credentialId, ret.psc);
        if (!r.ok) return Toast.error(r.message);
        Toast.success(`Receita assinada digitalmente${r.data?.signatario ? ` (${r.data.signatario})` : ''}.`);
        await marcarReceitaAssinada(pend.institutionId, pend.patientId, pend.receitaId, pend.docId);
    }, 500);
})();

// Cancelar o QR (documentos verificáveis) de uma receita salva, com motivo; a receita fica no histórico
window.cancelPrescriptionQr = async function (index) {
    const rx = window.savedPrescriptions[index];
    if (!rx || !temQrAtivo(rx)) return;
    const motivo = await askCancelQrReason();
    if (!motivo) return;
    const r = await cancelarDocumentos({ institutionId: state.establishmentId, prescricaoId: rx.id, motivo });
    if (!r.ok) {
        if (r.negado) return Toast.error('Só o médico que emitiu este QR pode cancelá-lo.');
        if (r.offline) return Toast.error('Sem conexão com a internet: o QR não foi cancelado. Tente de novo quando voltar.');
        return Toast.error('Não foi possível cancelar o QR agora. Tente novamente.');
    }
    rx.qr_cancelado = { em: new Date().toISOString(), motivo };
    window.renderPrescriptions();
    try {
        await updateDoc(doc(db, `institutions/${state.establishmentId}/patients`, rx.patient.id), { receitas: JSON.parse(JSON.stringify(window.savedPrescriptions)) });
        Toast.success('QR cancelado. A receita continua no histórico.');
    } catch (error) {
        console.error(error);
        Toast.warning('QR cancelado no servidor, mas não foi possível atualizar o histórico. Recarregue a tela.');
    }
};

window.deletePrescription = function (index) {
    const rx = window.savedPrescriptions[index];
    const patientId = rx.patient.id;
    showConfirmationModal("Tem certeza que deseja excluir esta receita?", async () => {
        // Receita com QR ativo: cancela os documentos antes de excluir; se não der, o médico decide
        if (temQrAtivo(rx)) {
            for (;;) {
                const r = await cancelarDocumentos({ institutionId: state.establishmentId, prescricaoId: rx.id, motivo: 'Receita excluída pelo médico' });
                if (r.ok || r.naoEncontrado) break;
                const motivoFalha = r.negado ? 'Este QR foi emitido por outro médico e só ele pode cancelá-lo.' : (r.offline ? 'Sem conexão com a internet.' : 'O servidor não respondeu.');
                const escolha = await askDeleteWithoutCancel(motivoFalha);
                if (escolha === 'retry') continue;
                if (escolha === 'delete') break;
                hideModal();
                return;
            }
        }
        window.savedPrescriptions.splice(index, 1);
        window.renderPrescriptions();

        const receitasLimpas = JSON.parse(JSON.stringify(window.savedPrescriptions));
        try {
            await updateDoc(doc(db, `institutions/${state.establishmentId}/patients`, patientId), {
                receitas: receitasLimpas
            });
            Toast.success("Receita excluída!");
        } catch (error) {
            console.error(error);
            Toast.error("Erro ao sincronizar com o servidor.");
        }
        hideModal();
    });
};

// Lógica de Finalização de Atendimento
async function handleFinalizeAttendance() {
    const confirmedFinalize = await RegexUI.confirm(
        'Finalizar Atendimento',
        'Deseja finalizar o atendimento? Não será possível editar ou excluir receitas geradas após a finalização.',
        { confirmText: 'Sim, finalizar', icon: 'question' }
    );
    if (confirmedFinalize) {
        isAttendanceFinalized = true;
        renderPrescriptions(); // Vai redesenhar a lista ocultando os botões de Lápis(✏️) e Lixo(🗑️)
        // Salva tudo no Firebase...
    }
}

// --- NOVA FUNÇÃO: IMPRESSÃO DIRETA ---
// --- NOVA FUNÇÃO: IMPRESSÃO DIRETA (Plano Infalível) ---
window.printSavedPrescription = function (index) {
    if (!state.prescModal) return;

    // 1. Pegamos a receita salva
    const p = window.savedPrescriptions[index];

    // 2. Abrimos o modal com os dados do paciente (como se fôssemos visualizar)
    state.prescModal.open({ ...p.patient, receitaId: p.id, documentos: p.documentos, qr_cancelado: p.qr_cancelado });   // mesmo id: reimprimir reaproveita os códigos do QR
    state.prescModal.items = [...p.items];
    state.prescModal.refreshList();

    // Escondemos o botão de salvar para evitar acidentes
    const btnSave = document.getElementById('btn-save-presc');
    if (btnSave) btnSave.style.display = 'none';

    // 3. A MÁGICA: Simulamos o clique no botão "Imprimir" nativo do Modal!
    // Usamos um pequeno timeout (300ms) para dar tempo de a janela abrir perfeitamente.
    setTimeout(() => {
        const btnPrint = document.getElementById('btn-print');
        if (btnPrint) {
            btnPrint.click(); // O Modal vai perguntar o tipo e imprimir sozinho!
        } else {
            Toast.error("Erro ao localizar a impressora.");
        }
    }, 300);
};

// Adiciona esta função no teu main.js
window.preloadInstitutionLogo = async function () {
    try {
        // Vai buscar os dados da clínica
        const docRef = doc(db, 'institutions', state.establishmentId);
        const docSnap = await getDoc(docRef);

        if (docSnap.exists()) {
            const data = docSnap.data();
            // Se existir um URL de logotipo, carrega-o invisivelmente na memória
            if (data.logoUrl) {
                const img = new Image();
                img.src = data.logoUrl;
            }
            if (data.signatureUrl) {
                const img2 = new Image();
                img2.src = data.signatureUrl;
            }
        }
    } catch (e) {
        console.log("Preload de imagens ignorado.");
    }
};


// ==========================================
// --- GESTÃO DE ATESTADOS SALVOS ---
// ==========================================

// Variável global para armazenar a instância do modal de atestado
window.state.certModal = null;

// Função auxiliar para desenhar/atualizar a lista de atestados no histórico (se necessário na UI)
// (Assume que no momento em que clica no paciente, você popula window.savedCertificates)
window.renderCertificates = window.renderCertificates || function () {
    // Se você tiver uma função específica que redesenha a tela do médico, chame-a aqui.
    // Ex: se o painel for atualizado inteiro: renderDoctorScreen();
    console.log("Lista de atestados atualizada localmente.");
};


// 1. ABRIR NOVO ATESTADO
window.openCertificate = async function (btn) {
    if (!state.certModal) {
        state.certModal = new CertificateModal(state.establishmentId);
    }

    // Lê os dados do botão (exatamente como na receita)
    const patientData = {
        id: btn.dataset.id || 'novo',
        name: btn.dataset.nome || '',
        birthdate: btn.dataset.nasc || '',
        weight: btn.dataset.peso || '',
        cpf: btn.dataset.cpf || '',
        address: btn.dataset.endereco || '',
        gender: btn.dataset.gender || '',
        height: btn.dataset.altura || '',
        allergies: btn.dataset.alergias || '',
        // diagnósticos (CID-10) do atendimento: viram atalhos no campo CID-10 de cada medicamento
        diagnoses: (window._cid10State?.diagnoses || []).map(d => ({ code: d.code, name: d.name }))
    };

    state.certModal.onSave = async (certData) => {
        // Inicializa o array global se não existir
        if (!window.savedCertificates) window.savedCertificates = [];

        // Formata os dados no formato esperado para a lista
        const docToSave = {
            id: 'cert_' + Date.now() + '_' + Math.random().toString(36).substr(2, 9),
            date: new Date().toLocaleDateString('pt-BR'),
            time: new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }),
            summary: `Atestado - ${certData.cid ? 'CID: ' + certData.cid : 'Sem CID'}`,
            text: certData.text,
            html: certData.html || '',
            cid: certData.cid,
            title: certData.title || 'ATESTADO MÉDICO',
            days: certData.days,
            startDate: certData.date,
            companion: certData.companion,
            patient: patientData
        };

        // ASSINATURA CBO SUS
        if (state.profissional_cbo) {
            docToSave.cbo_assinatura = state.profissional_cbo;
        }

        window.savedCertificates.push(docToSave);
        window.renderCertificates();

        // Limpa o objeto para não causar erro de recursividade no Firebase
        const atestadosLimpos = JSON.parse(JSON.stringify(window.savedCertificates));

        try {
            await updateDoc(doc(db, `institutions/${state.establishmentId}/patients`, patientData.id), {
                atestados: atestadosLimpos
            });
            Toast.success("Atestado salvo no histórico!");
        } catch (error) {
            console.error("Erro ao salvar atestado:", error);
            Toast.error("Erro ao sincronizar com o servidor.");
        }
    };

    await state.certModal.open(patientData);
};


// 2. VISUALIZAR ATESTADO SALVO
window.viewCertificate = async function (index) {
    if (!window.savedCertificates || !window.savedCertificates[index]) return Toast.error("Atestado não encontrado.");

    if (!state.certModal) {
        state.certModal = new CertificateModal(state.establishmentId);
    }

    const cert = window.savedCertificates[index];

    // Remove a ação de salvar (Modo leitura)
    state.certModal.onSave = null;

    await state.certModal.open(cert.patient);

    // Injeta os dados no formulário (Quill)
    setTimeout(() => {
        const cidEl = document.getElementById('cert-cid');
        const cidContainer = document.getElementById('cid-container');

        if (cert.days) document.getElementById('cert-days').value = cert.days;
        if (cert.startDate) document.getElementById('cert-start-date').value = cert.startDate;
        if (cert.title) document.getElementById('cert-title-text').value = cert.title;
        if (cert.companion) {
            document.getElementById('companion-container').classList.remove('hidden');
            document.getElementById('cert-companion').value = cert.companion;
        }

        // Carrega conteúdo no Quill: prefere HTML rico, fallback para texto puro
        if (state.certModal.quill) {
            if (cert.html) {
                state.certModal.setEditorHTML(cert.html);
            } else if (cert.text) {
                state.certModal.setEditorText(cert.text);
            }
            state.certModal.isManuallyEdited = true;
            state.certModal.quill.enable(false); // Somente leitura
        }

        if (cidEl && cert.cid) {
            cidContainer.classList.remove('hidden');
            cidEl.value = cert.cid;
        }

        // Esconde botões desnecessários na visualização
        const btnSaveTemplate = document.getElementById('btn-save-cert-template');
        const btnSaveHistory = document.getElementById('btn-save-cert');
        if (btnSaveTemplate) btnSaveTemplate.style.display = 'none';
        if (btnSaveHistory) btnSaveHistory.style.display = 'none';

    }, 100);
};


// 3. EDITAR ATESTADO SALVO
window.editCertificate = async function (index) {
    if (!window.savedCertificates || !window.savedCertificates[index]) return Toast.error("Atestado não encontrado.");

    if (!state.certModal) {
        state.certModal = new CertificateModal(state.establishmentId);
    }

    const cert = window.savedCertificates[index];

    state.certModal.onSave = async (updatedData) => {
        // Atualiza TODA a informação, mantendo as datas originais de criação
        window.savedCertificates[index].text = updatedData.text;
        window.savedCertificates[index].html = updatedData.html || '';
        window.savedCertificates[index].cid = updatedData.cid;
        window.savedCertificates[index].title = updatedData.title || 'ATESTADO MÉDICO';

        window.savedCertificates[index].days = updatedData.days;
        window.savedCertificates[index].startDate = updatedData.date;
        window.savedCertificates[index].companion = updatedData.companion;

        window.savedCertificates[index].summary = `Atestado - ${updatedData.cid ? 'CID: ' + updatedData.cid : 'Sem CID'}`;

        window.renderCertificates();

        const atestadosLimpos = JSON.parse(JSON.stringify(window.savedCertificates));

        try {
            await updateDoc(doc(db, `institutions/${state.establishmentId}/patients`, cert.patient.id), {
                atestados: atestadosLimpos
            });
            Toast.success("Atestado atualizado com sucesso!");
        } catch (error) {
            console.error(error);
            Toast.error("Erro ao sincronizar com o servidor.");
        }
    };

    await state.certModal.open(cert.patient);

    // Injeta os dados para edição (Quill)
    setTimeout(() => {
        const cidEl = document.getElementById('cert-cid');
        const cidContainer = document.getElementById('cid-container');

        if (cert.days) document.getElementById('cert-days').value = cert.days;
        if (cert.startDate) document.getElementById('cert-start-date').value = cert.startDate;
        if (cert.title) document.getElementById('cert-title-text').value = cert.title;
        if (cert.companion) {
            document.getElementById('companion-container').classList.remove('hidden');
            document.getElementById('cert-companion').value = cert.companion;
        }

        // Carrega conteúdo no Quill: prefere HTML rico, fallback para texto puro
        if (state.certModal.quill) {
            if (cert.html) {
                state.certModal.setEditorHTML(cert.html);
            } else if (cert.text) {
                state.certModal.setEditorText(cert.text);
            }
            state.certModal.isManuallyEdited = true;
            state.certModal.updatePreviewIfActive();
        }

        if (cidEl && cert.cid) {
            cidContainer.classList.remove('hidden');
            cidEl.value = cert.cid;
        }
    }, 100);
};

// 4. IMPRESSÃO DIRETA
window.printSavedCertificate = async function (index) {
    if (!window.savedCertificates || !window.savedCertificates[index]) return Toast.error("Atestado não encontrado.");

    if (!state.certModal) {
        state.certModal = new CertificateModal(state.establishmentId);
    }

    // Carrega o atestado na tela (invisivelmente rápido)
    await window.viewCertificate(index);

    // Dispara a impressão do modal
    setTimeout(() => {
        const btnPrint = document.getElementById('btn-print-cert');
        if (btnPrint) {
            btnPrint.click();
        } else {
            Toast.error("Erro ao iniciar a impressão.");
        }
    }, 300);
};


// 5. EXCLUIR ATESTADO SALVO
window.deleteCertificate = function (index) {
    if (!window.savedCertificates || !window.savedCertificates[index]) return;

    const patientId = window.savedCertificates[index].patient.id;

    // Usa a sua função de modal nativo
    showConfirmationModal("Tem certeza que deseja excluir este atestado?", async () => {
        window.savedCertificates.splice(index, 1);
        window.renderCertificates();

        const atestadosLimpos = JSON.parse(JSON.stringify(window.savedCertificates));

        try {
            await updateDoc(doc(db, `institutions/${state.establishmentId}/patients`, patientId), {
                atestados: atestadosLimpos
            });
            Toast.success("Atestado excluído!");
        } catch (error) {
            console.error(error);
            Toast.error("Erro ao sincronizar com o servidor.");
        }
        hideModal();
    });
};

// --- NOVA LÓGICA DE TRIAGEM (Formulário Lateral) ---
window.selectedTriagePatientId = null;

window.selectTriagePatient = function (id) {
    if (window.selectedTriagePatientId === id) {
        // Deselecionar se clicar no mesmo
        window.selectedTriagePatientId = null;
        state.triageQueueCollapsed = false;
    } else {
        window.selectedTriagePatientId = id;
        state.triageQueueCollapsed = true;
    }
    render(); // Re-renderiza para mostrar o formulário ou esvaziá-lo
};

window.toggleTriageQueue = function () {
    state.triageQueueCollapsed = !state.triageQueueCollapsed;
    render();
};

window.updateGlasgowTotal = function () {
    const eye = document.getElementById('gcs_nt_eye')?.checked ? 0 : parseInt(document.getElementById('gcs_eye')?.value || 0);
    const verbal = document.getElementById('gcs_nt_verbal')?.checked ? 0 : parseInt(document.getElementById('gcs_verbal')?.value || 0);
    const motor = document.getElementById('gcs_nt_motor')?.checked ? 0 : parseInt(document.getElementById('gcs_motor')?.value || 0);

    const ntCount = [document.getElementById('gcs_nt_eye')?.checked, document.getElementById('gcs_nt_verbal')?.checked, document.getElementById('gcs_nt_motor')?.checked].filter(Boolean).length;

    const totalEl = document.getElementById('gcs_total_display');
    const inputEl = document.getElementById('gcs_total_input');
    if (totalEl) {
        if (ntCount === 3) {
            totalEl.textContent = 'NT';
            if (inputEl) inputEl.value = 'NT';
        } else {
            const total = eye + verbal + motor;
            totalEl.textContent = total;
            if (inputEl) inputEl.value = total;
        }
    }
};

window.selectTriageRisk = function (colorId, element) {
    try {
        const input = document.getElementById('triage_selected_risk');
        if (input) input.value = colorId;

        // Reset all
        document.querySelectorAll('.triage-risk-selector').forEach(el => {
            const circle = el.querySelector('.risk-circle');
            if (circle) {
                circle.classList.remove('scale-110', 'scale-125', 'border-white', 'border-blue-600', 'shadow-xl', 'opacity-100');
                circle.classList.add('scale-90', 'border-transparent', 'opacity-40');
            }
            const label = el.querySelector('.risk-label');
            if (label) {
                label.classList.remove('font-extrabold', 'text-gray-900', 'scale-105', 'scale-110');
                label.classList.add('font-bold', 'text-gray-500');
            }
        });

        // Activate selected
        if (element) {
            const circle = element.querySelector('.risk-circle');
            if (circle) {
                circle.classList.remove('scale-90', 'border-transparent', 'opacity-40');
                circle.classList.add('scale-125', 'border-blue-600', 'shadow-xl', 'opacity-100');
            }
            const label = element.querySelector('.risk-label');
            if (label) {
                label.classList.remove('font-bold', 'text-gray-500');
                label.classList.add('font-extrabold', 'text-gray-900', 'scale-105');
            }
        }
    } catch (e) { console.error("Erro selectTriageRisk:", e); }
};

window.toggleNegaAlergias = function (event) {
    const input = document.getElementById('triage_allergies');
    const btn = document.getElementById('allergies_btn_icon');

    if (input.value === 'NEGA ALERGIA A MEDICAMENTOS') {
        input.value = window._previousAllergiesValue || '';
        if (btn) btn.textContent = '❌';
        if (window.handleTriageChange) window.handleTriageChange(input);
    } else {
        if (input.value.trim() !== '') {
            let tooltip = document.getElementById('nega-alergia-tooltip');
            if (!tooltip) {
                tooltip = document.createElement('div');
                tooltip.id = 'nega-alergia-tooltip';
                tooltip.className = 'absolute bg-white border border-yellow-400 shadow-xl rounded-lg p-3 z-[9999] flex flex-col items-center max-w-xs transition-opacity duration-200';
                document.body.appendChild(tooltip);
            }

            tooltip.innerHTML = `
                <p class="text-sm text-gray-800 font-bold mb-2">Substituir texto?</p>
                <p class="text-xs text-gray-600 mb-3 text-center">O paciente informou que NEGA alergias? O texto atual será apagado.</p>
                <div class="flex gap-2">
                    <button id="nega-alergia-confirm" class="bg-red-500 text-white px-3 py-1 rounded text-xs font-bold hover:bg-red-600 shadow">Sim, NEGA</button>
                    <button id="nega-alergia-cancel" class="bg-gray-200 text-gray-700 px-3 py-1 rounded text-xs font-bold hover:bg-gray-300">Cancelar</button>
                </div>
            `;

            // Position exactly at the mouse pointer
            if (event) {
                const x = event.pageX;
                const y = event.pageY;
                tooltip.style.left = `${Math.max(10, Math.min(x - 50, window.innerWidth - 250))}px`;
                tooltip.style.top = `${y + 15}px`;
            } else {
                tooltip.style.top = '50%';
                tooltip.style.left = '50%';
                tooltip.style.transform = 'translate(-50%, -50%)';
            }

            document.getElementById('nega-alergia-confirm').onclick = () => {
                window._previousAllergiesValue = input.value;
                input.value = 'NEGA ALERGIA A MEDICAMENTOS';
                if (btn) btn.textContent = '✅';
                if (window.handleTriageChange) window.handleTriageChange(input);
                tooltip.remove();
            };

            document.getElementById('nega-alergia-cancel').onclick = () => tooltip.remove();
        } else {
            window._previousAllergiesValue = '';
            input.value = 'NEGA ALERGIA A MEDICAMENTOS';
            if (btn) btn.textContent = '✅';
            if (window.handleTriageChange) window.handleTriageChange(input);
        }
    }
};

// Helper para botões M/F/I na triagem
window._activateSexoTriageBtn = function (value) {
    const COLORS = {
        M: ['bg-blue-500', 'text-white', 'border-blue-500', 'shadow-md', 'scale-110'],
        F: ['bg-pink-500', 'text-white', 'border-pink-500', 'shadow-md', 'scale-110'],
        I: ['bg-purple-500', 'text-white', 'border-purple-500', 'shadow-md', 'scale-110'],
    };
    const BASE_TEXT = { M: 'text-blue-600', F: 'text-pink-600', I: 'text-purple-600' };
    const ALL_ACTIVE = ['bg-blue-500', 'bg-pink-500', 'bg-purple-500', 'text-white', 'border-blue-500', 'border-pink-500', 'border-purple-500', 'shadow-md', 'scale-110'];
    document.querySelectorAll('.triage-sexo-btn').forEach(btn => {
        btn.classList.remove(...ALL_ACTIVE);
        const base = BASE_TEXT[btn.dataset.sexoTriage];
        if (base) btn.classList.add(base);
        if (value && btn.dataset.sexoTriage === value) {
            btn.classList.remove(base);
            btn.classList.add(...(COLORS[value] || []));
        }
    });
    const inp = document.getElementById('triage_sexo');
    if (inp) inp.value = value || '';
    if (window.handleTriageChange) window.handleTriageChange(inp);
};

window.toggleNegaComorbidade = function (event) {
    const input = document.getElementById('triage_comorbidities');
    if (!input) return;
    const btn = document.getElementById('comorbidades_btn_icon');

    if (input.value === 'NEGA COMORBIDADE') {
        input.value = window._previousComorbValue || '';
        if (btn) btn.textContent = '✅';
        if (window.handleTriageChange) window.handleTriageChange(input);
    } else {
        const doNega = () => {
            window._previousComorbValue = input.value;
            input.value = 'NEGA COMORBIDADE';
            if (btn) btn.textContent = '☑️';
            if (window.handleTriageChange) window.handleTriageChange(input);
        };
        if (input.value.trim() !== '') {
            let tooltip = document.getElementById('nega-comorb-tooltip');
            if (!tooltip) {
                tooltip = document.createElement('div');
                tooltip.id = 'nega-comorb-tooltip';
                tooltip.className = 'absolute bg-white border border-yellow-400 shadow-xl rounded-lg p-3 z-[9999] flex flex-col items-center max-w-xs';
                document.body.appendChild(tooltip);
            }
            tooltip.innerHTML = `
                <p class="text-sm text-gray-800 font-bold mb-2">Substituir texto?</p>
                <p class="text-xs text-gray-600 mb-3 text-center">Marcar que o paciente NEGA comorbidades? O texto atual será apagado.</p>
                <div class="flex gap-2">
                    <button id="nega-comorb-confirm" class="bg-green-600 text-white px-3 py-1 rounded text-xs font-bold hover:bg-green-700 shadow">Sim, NEGA</button>
                    <button id="nega-comorb-cancel" class="bg-gray-200 text-gray-700 px-3 py-1 rounded text-xs font-bold hover:bg-gray-300">Cancelar</button>
                </div>`;
            if (event) {
                const x = event.pageX, y = event.pageY;
                tooltip.style.left = `${Math.max(10, Math.min(x - 50, window.innerWidth - 260))}px`;
                tooltip.style.top = `${y + 15}px`;
            } else {
                tooltip.style.top = '50%'; tooltip.style.left = '50%';
                tooltip.style.transform = 'translate(-50%, -50%)';
            }
            document.getElementById('nega-comorb-confirm').onclick = () => { doNega(); tooltip.remove(); };
            document.getElementById('nega-comorb-cancel').onclick = () => tooltip.remove();
        } else {
            doNega();
        }
    }
};

window.autoSaveTriageTimer = null;

window.collectTriageData = function () {
    const getVal = id => document.getElementById(id)?.value || '';
    const pas = getVal('vital_pas');
    const pad = getVal('vital_pad');
    const pressao = (pas && pad) ? `${pas}x${pad} ` : '';

    const triageData = {
        peso: getVal('vital_weight'),
        altura: getVal('vital_height'),
        pressao: pressao,
        temp: getVal('vital_temp'),
        fc: getVal('vital_hr'),
        fr: getVal('vital_rr'),
        hgt: getVal('vital_hgt'),
        spo2: getVal('vital_spo2'),
        spo2_comp: getVal('vital_spo2_complement'),

        glasgow: {
            aberturaOcular: document.getElementById('gcs_nt_eye')?.checked ? 'NT' : (parseInt(getVal('gcs_eye')) || 0),
            respostaVerbal: document.getElementById('gcs_nt_verbal')?.checked ? 'NT' : (parseInt(getVal('gcs_verbal')) || 0),
            respostaMotora: document.getElementById('gcs_nt_motor')?.checked ? 'NT' : (parseInt(getVal('gcs_motor')) || 0)
        },

        queixaPrincipal: getVal('triage_complaint'),
        historico: getVal('triage_notes'),
        comorbidades: getVal('triage_comorbidities'),
        alergias: getVal('triage_allergies'),

        // Dados Gestacionais
        gest_ig_sem: getVal('vital_ig_semanas'),
        gest_ig_dias: getVal('vital_ig_dias'),
        gest_method: getVal('vital_ig_metodo'),
        gest_risco: getVal('vital_gest_risco'),
        gest_vaginal: getVal('vital_vaginal'),
        gest_cesarea: getVal('vital_cesarea'),
        gest_bcf: getVal('vital_bcf'),
        gest_afu: getVal('vital_afu'),
        gest_gestas: getVal('vital_gestas'),
        gest_para: getVal('vital_para'),
        gest_abortos: getVal('vital_abortos'),
        gest_perda_liquido: document.getElementById('gest_perda_liquido')?.checked || false,
        gest_sangramento: document.getElementById('gest_sangramento')?.checked || false,
        gest_movimentacao: document.getElementById('gest_movimentacao')?.checked || false
    };

    const gcsOcular = triageData.glasgow.aberturaOcular === 'NT' ? 0 : triageData.glasgow.aberturaOcular;
    const gcsVerbal = triageData.glasgow.respostaVerbal === 'NT' ? 0 : triageData.glasgow.respostaVerbal;
    const gcsMotor = triageData.glasgow.respostaMotora === 'NT' ? 0 : triageData.glasgow.respostaMotora;
    const gcsNtCount = [triageData.glasgow.aberturaOcular, triageData.glasgow.respostaVerbal, triageData.glasgow.respostaMotora].filter(v => v === 'NT').length;

    triageData.glasgowTotal = gcsNtCount === 3 ? 'NT' : (gcsOcular + gcsVerbal + gcsMotor);
    return triageData;
};

window.handleTriageChange = function (target) {
    if (window.autoSaveTriageTimer) clearTimeout(window.autoSaveTriageTimer);

    // Auto-update select colors for gest risk if changed
    if (target && target.id === 'vital_gest_risco') {
        target.className = target.className.replace(/bg-\w+-100/g, '').replace(/text-\w+-700/g, '');
        if (target.value === 'ALTO') target.classList.add('bg-red-100', 'text-red-700');
        else if (target.value === 'MEDIO') target.classList.add('bg-yellow-100', 'text-yellow-700');
        else if (target.value === 'BAIXO') target.classList.add('bg-green-100', 'text-green-700');
        else target.classList.add('bg-white');
    }

    if (!window.selectedTriagePatientId) return;

    // Persistência síncrona no localStorage (sem debounce) — blindagem extra
    // caso um re-render escape do guard em render(): o draft é restaurado em
    // triage.js:148-153 no próximo render.
    try {
        saveTriageDraft(window.selectedTriagePatientId, window.collectTriageData());
    } catch (_) { }

    window.autoSaveTriageTimer = setTimeout(async () => {
        try {
            const triageData = window.collectTriageData();
            const updates = { triageData: triageData };

            const gender = document.getElementById('triage_sexo')?.value || '';
            if (gender) { updates.sexo = gender; updates.gender = gender; }

            const isPriority = document.getElementById('triage-is-priority')?.checked;
            if (isPriority !== undefined) updates.isPriority = isPriority;

            const selectedRiskInput = document.getElementById('triage_selected_risk');
            if (selectedRiskInput && selectedRiskInput.value) {
                updates.priority = parseInt(selectedRiskInput.value);
            }

            // Apenas atualiza silenciosamente
            await updateDoc(doc(db, `institutions/${state.establishmentId}/patients`, window.selectedTriagePatientId), updates);
            // Backup em localStorage (fallback de rede)
            saveTriageDraft(window.selectedTriagePatientId, triageData);
        } catch (e) { console.error("Erro AutoSave Triagem:", e); }
    }, 1500); // Salva após 1.5s sem digitar
};

window.submitTriageForm = async function (id) {
    const patientId = id || window.selectedTriagePatientId;
    if (!patientId || patientId === "undefined") {
        Toast.error('Nenhum paciente selecionado. Atualize a página e tente novamente.');
        return;
    }
    window.selectedTriagePatientId = patientId;

    const triageData = window.collectTriageData();

    // Validações Obrigatórias
    const selectedRiskInput = document.getElementById('triage_selected_risk');
    if (!selectedRiskInput || !selectedRiskInput.value) {
        Toast.error('Selecione uma classificação de risco (Manchester).');
        return;
    }
    const priority = parseInt(selectedRiskInput.value);

    // Validações Obrigatórias
    const gender = document.getElementById('triage_sexo')?.value || '';
    if (!gender) {
        Toast.error('A marcação de Sexo (Masc/Fem/Indet.) é obrigatória.');
        return;
    }

    if (!triageData.queixaPrincipal || triageData.queixaPrincipal.trim() === '') {
        Toast.error('A Queixa Principal é obrigatória.');
        return;
    }

    if (!triageData.alergias || triageData.alergias.trim() === '') {
        Toast.error('O campo de Alergias é obrigatório (Use o botão "NEGA ALERGIAS" se necessário).');
        return;
    }

    // Nome do(a) enfermeiro(a) responsável — usado pela Ficha de Atendimento
    // (ficha-enfermeiro-nome). Antes só era gravado no fluxo de reclassificação;
    // na triagem inicial o campo nunca era escrito, então a ficha saía sempre
    // em branco nesse campo para o caso comum (sem reclassificação).
    const _triageNurseName = (JSON.parse(localStorage.getItem('triageSettings') || '{}')['triage-name'])
        || state.user?.displayName || state.user?.email || 'Enfermagem';

    try {
        await StatusEngine.executeTransition(patientId, STATUS.AWAITING_APPOINTMENT, state.user.uid, {
            priority: priority,
            triageData: triageData,
            sexo: gender,
            gender: gender, // backward compat
            isPriority: document.getElementById('triage-is-priority')?.checked || false,
            triageTimestamp: serverTimestamp(),
            triagedBy: state.user.uid,
            triageNurseName: _triageNurseName
        });

        // care_timeline — triage Encounter event
        addTimelineEvent(state.establishmentId, patientId, 'triage', {
            priority,
            priorityLabel:    triageData.priorityLabel || `Prioridade ${priority}`,
            isPriority:       document.getElementById('triage-is-priority')?.checked || false,
            queixaPrincipal:  triageData.queixaPrincipal || null,
            alergias:         triageData.alergias       || null,
            vitalSigns: {
                bp:     triageData.pressao || null,
                hr:     triageData.fc      || null,
                temp:   triageData.temp    || null,
                spo2:   triageData.spo2    || null,
                weight: triageData.peso    || null,
                height: triageData.altura  || null,
                fr:     triageData.fr      || null,
                hgt:    triageData.hgt     || null,
            },
        }, { sector: 'triagem' });

        Toast.success('Triagem concluída com sucesso!');
        clearTriageDraft(patientId);
        window.selectedTriagePatientId = null; // Limpa seleção
        state.triageQueueCollapsed = false; // Expande ao terminar
        if (window.autoSaveTriageTimer) clearTimeout(window.autoSaveTriageTimer);
        render(); // Re-renderiza a grid
    } catch (error) {
        console.error("Erro ao salvar triagem:", error);
        Toast.error('Erro ao salvar os dados da triagem.');
    }
};

window.selectRisk = function (priority) {
    // Apenas UI feedback, a cor real é salva no submit
    document.querySelectorAll('.risk-btn').forEach(btn => btn.classList.remove('ring-4', 'ring-offset-2', 'ring-gray-400', 'scale-105'));
    const btn = document.querySelector(`.risk-btn[data-priority="${priority}"]`);
    if (btn) {
        btn.classList.add('ring-4', 'ring-offset-2', 'ring-gray-400', 'scale-105');
    }
};

/**
 * Salva a reclassificação de risco.
 * - Não altera o status do paciente (permanece em aguardando-atendimento).
 * - Move os dados anteriores para triageHistory via arrayUnion.
 * - Atualiza triageData, priority e triageTimestamp com os novos dados.
 */
window.submitReclassifyForm = async function (id) {
    const patientId = id || state.triageReclassifyPatientId;
    if (!patientId) {
        Toast.error('Nenhum paciente selecionado para reclassificação.');
        return;
    }

    // --- Validações ---
    const selectedRiskInput = document.getElementById('triage_selected_risk');
    if (!selectedRiskInput || !selectedRiskInput.value) {
        Toast.error('Selecione uma classificação de risco (Manchester).');
        return;
    }
    const newPriority = parseInt(selectedRiskInput.value);

    const newTriageData = window.collectTriageData();
    if (!newTriageData.queixaPrincipal || !newTriageData.queixaPrincipal.trim()) {
        Toast.error('A Queixa Principal é obrigatória.');
        return;
    }
    if (!newTriageData.alergias || !newTriageData.alergias.trim()) {
        Toast.error('O campo de Alergias é obrigatório (use o botão "NEGA ALERGIAS" se necessário).');
        return;
    }

    // --- Busca dados atuais do paciente para arquivar no histórico ---
    const patient = state.patients.find(p => p.id === patientId);
    if (!patient) {
        Toast.error('Paciente não encontrado na lista local. Atualize a página.');
        return;
    }

    // Enforces hierarchy: new priority must be <= previous (higher priority)
    if (patient.priority && newPriority > patient.priority) {
        Toast.error('A nova classificação deve ser igual ou de maior prioridade (cor mais grave) que a anterior.');
        return;
    }

    const triageHistoryEntry = {
        ...(patient.triageData || {}),
        priority: patient.priority || null,
        triageTimestamp: patient.triageTimestamp || null,
        triagedBy: patient.triagedBy || null,
        triageNurseName: patient.triageNurseName || null,
        archivedAt: new Date()
    };

    const nurseName = (JSON.parse(localStorage.getItem('triageSettings') || '{}')['triage-name'])
        || state.user?.displayName || state.user?.email || 'Enfermagem';

    try {
        const patientRef = doc(db, `institutions/${state.establishmentId}/patients`, patientId);
        await updateDoc(patientRef, {
            // Archive previous triage into history array
            triageHistory: arrayUnion(triageHistoryEntry),
            // Update with new triage data (status stays aguardando-atendimento)
            triageData: newTriageData,
            priority: newPriority,
            triageTimestamp: serverTimestamp(),
            triagedBy: state.user.uid,
            triageNurseName: nurseName,
            // Update isPriority flag if changed
            isPriority: document.getElementById('triage-is-priority')?.checked || false
        });

        Toast.success(`✅ Reclassificação salva! Nova prioridade: ${['', '🔴 EMERGÊNCIA', '🟠 MUITO URGENTE', '🟡 URGENTE', '🟢 POUCO URGENTE', '🔵 NÃO URGENTE', '⬜ ELETIVO'][newPriority] || newPriority}`);

        // care_timeline — reclassification triage Encounter event
        addTimelineEvent(state.establishmentId, patientId, 'triage', {
            isReclassification:  true,
            previousPriority:    patient.priority || null,
            priority:            newPriority,
            priorityLabel:       newTriageData.priorityLabel || `Prioridade ${newPriority}`,
            isPriority:          document.getElementById('triage-is-priority')?.checked || false,
            queixaPrincipal:     newTriageData.queixaPrincipal || null,
            alergias:            newTriageData.alergias || null,
            vitalSigns: {
                bp:     newTriageData.pressao || null,
                hr:     newTriageData.fc      || null,
                temp:   newTriageData.temp    || null,
                spo2:   newTriageData.spo2    || null,
                weight: newTriageData.peso    || null,
                height: newTriageData.altura  || null,
                fr:     newTriageData.fr      || null,
            },
        }, { sector: 'triagem', authorName: nurseName });

        // Clear reclassify mode
        state.triageMode = null;
        state.triageReclassifyPatientId = null;
        state.triageQueueCollapsed = false;
        if (window.autoSaveTriageTimer) clearTimeout(window.autoSaveTriageTimer);
        render();
    } catch (error) {
        console.error('[Reclassify] Erro ao salvar:', error);
        Toast.error('Erro ao salvar a reclassificação.');
    }
};



// --- CID-10 Diagnósticos ---
window._cid10State = { diagnoses: [], lastDoc: null, searchTerm: '', isCidCodeSearch: false };
window._cid10SearchTimer = null;

function _normalizeCid10Term(str) {
    return str.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');
}

// Normaliza entrada de código CID: insere ponto depois de letra+2dígitos quando ausente
// Ex: "J100" → "J10.0", "A001" → "A00.1", "J18" → "J18", "J18.1" → "J18.1"
function _normalizeCidCodeInput(input) {
    const clean = input.toUpperCase().replace(/[^A-Z0-9\.]/g, '');
    if (!clean.includes('.') && clean.length > 3 && /^[A-Z]\d\d\d/.test(clean)) {
        return clean.substring(0, 3) + '.' + clean.substring(3);
    }
    return clean;
}

// Filtra docs por múltiplas palavras, com normalização de acentos correta
function _cid10MultiWordFilter(docs, words) {
    if (words.length <= 1) return docs;
    return docs.filter(d => {
        const v = d.data();
        const codeNorm = _normalizeCid10Term(v.code || '');
        // Normaliza cada palavra do nome individualmente (preserva fronteiras de palavras)
        const nameWords = (v.name || '').split(/\s+/).map(_normalizeCid10Term).filter(Boolean);
        return words.every(w => codeNorm.includes(w) || nameWords.some(nw => nw.includes(w)));
    });
}

window._cid10Search = function (term) {
    clearTimeout(window._cid10SearchTimer);
    const dropdown = document.getElementById('cid10-dropdown');
    if (!dropdown) return;

    const trimmed = term.trim();
    if (trimmed.length < 3) {
        dropdown.classList.add('hidden');
        return;
    }

    window._cid10SearchTimer = setTimeout(async () => {
        const spinner = document.getElementById('cid10-search-spinner');
        if (spinner) spinner.classList.remove('hidden');
        try {
            const isCidCode = /^[a-zA-Z]\d/.test(trimmed);
            // Palavras normalizadas (usadas para filtro multi-palavra no cliente)
            const words = trimmed.split(/\s+/).map(_normalizeCid10Term).filter(Boolean);
            const searchWord = words[0] || '';
            let snap;

            if (isCidCode) {
                // ── Busca por código CID (J18, J100 → J10.0, A00.1) ──────────────
                const codePrefix = _normalizeCidCodeInput(trimmed);
                snap = await getDocs(query(
                    collection(db, 'official_cid10_catalog'),
                    where('code', '>=', codePrefix),
                    where('code', '<', codePrefix + '\uf8ff'),
                    orderBy('code'),
                    limit(16)
                ));

            } else if (searchWord.length >= 3) {
                // ── Busca por palavra: array-contains (prefixo indexado pelo ETL) ──
                snap = await getDocs(query(
                    collection(db, 'official_cid10_catalog'),
                    where('search_terms', 'array-contains', searchWord),
                    limit(16)
                ));

                // Fallback: range query no campo name (funciona sem reimportação,
                // encontra nomes que COMEÇAM com o termo digitado)
                if (snap.empty) {
                    const namePrefix = (trimmed.split(/\s+/)[0] || '').toUpperCase();
                    snap = await getDocs(query(
                        collection(db, 'official_cid10_catalog'),
                        where('name', '>=', namePrefix),
                        where('name', '<', namePrefix + '\uf8ff'),
                        orderBy('name'),
                        limit(16)
                    ));
                }
            } else {
                // Termo muito curto: esconde dropdown
                dropdown.classList.add('hidden');
                return;
            }

            const docs = _cid10MultiWordFilter(snap.docs, words).slice(0, 8);
            window._cid10State.lastDoc = snap.docs[snap.docs.length - 1] || null;
            window._cid10State.searchTerm = trimmed;
            window._cid10State.isCidCodeSearch = isCidCode;
            _renderCid10Dropdown(docs, !isCidCode && snap.docs.length >= 16);
        } catch (err) {
            console.error('[CID-10] Erro na busca:', err);
        } finally {
            if (spinner) spinner.classList.add('hidden');
        }
    }, 300);
};

window._cid10SearchMore = async function () {
    if (!window._cid10State.lastDoc) return;
    const trimmed = window._cid10State.searchTerm;
    const words = trimmed.split(/\s+/).map(_normalizeCid10Term).filter(Boolean);
    const searchWord = words[0] || '';
    if (!searchWord) return;

    let snap;
    if (window._cid10State.isCidCodeSearch) {
        const codePrefix = _normalizeCidCodeInput(trimmed);
        snap = await getDocs(query(
            collection(db, 'official_cid10_catalog'),
            where('code', '>=', codePrefix),
            where('code', '<', codePrefix + '\uf8ff'),
            orderBy('code'),
            startAfter(window._cid10State.lastDoc),
            limit(16)
        ));
    } else {
        snap = await getDocs(query(
            collection(db, 'official_cid10_catalog'),
            where('search_terms', 'array-contains', searchWord),
            startAfter(window._cid10State.lastDoc),
            limit(16)
        ));
    }

    const docs = _cid10MultiWordFilter(snap.docs, words).slice(0, 8);
    window._cid10State.lastDoc = snap.docs[snap.docs.length - 1] || null;
    _appendCid10Dropdown(docs, !window._cid10State.isCidCodeSearch && snap.docs.length >= 16);
};

function _renderCid10Dropdown(docs, hasMore) {
    const dropdown = document.getElementById('cid10-dropdown');
    if (!dropdown) return;
    if (!docs.length) {
        dropdown.innerHTML = '<div class="px-3 py-2 text-gray-400 text-xs">Nenhum resultado encontrado.</div>';
        dropdown.classList.remove('hidden');
        _positionCid10Dropdown(dropdown);
        return;
    }
    // Construção via DOM — evita o bug de aspas duplas no onclick inline
    // (JSON.stringify produz "..." que quebra onclick="..." no HTML)
    dropdown.innerHTML = '';
    docs.forEach(d => {
        const v = d.data();
        const alreadySelected = window._cid10State.diagnoses.some(x => x.code === v.code);
        const el = document.createElement('div');
        el.className = `flex items-center justify-between px-3 py-2 hover:bg-blue-50 cursor-pointer border-b border-gray-100 ${alreadySelected ? 'opacity-50' : ''}`;
        el.innerHTML = `<div>
            <span class="font-mono font-bold text-blue-600 text-xs">${v.code}</span>
            <span class="ml-1 text-gray-700 text-xs">${v.name}</span>
        </div>${alreadySelected ? '<span class="text-xs text-gray-400">✓</span>' : ''}`;
        el.onclick = () => window._cid10Select(v.code, v.name);
        dropdown.appendChild(el);
    });
    if (hasMore) {
        const moreBtn = document.createElement('div');
        moreBtn.className = 'px-3 py-2 text-center';
        moreBtn.innerHTML = `<button class="text-xs text-blue-600 hover:underline font-bold">Mais resultados →</button>`;
        moreBtn.querySelector('button').onclick = () => window._cid10SearchMore();
        dropdown.appendChild(moreBtn);
    }
    dropdown.classList.remove('hidden');
    _positionCid10Dropdown(dropdown);
}

function _appendCid10Dropdown(docs, hasMore) {
    const dropdown = document.getElementById('cid10-dropdown');
    if (!dropdown || !docs.length) return;
    // Remove the "mais resultados" footer if present
    const footer = dropdown.querySelector('div:last-child button');
    if (footer) footer.closest('div').remove();
    docs.forEach(d => {
        const v = d.data();
        const alreadySelected = window._cid10State.diagnoses.some(x => x.code === v.code);
        const el = document.createElement('div');
        el.className = `flex items-center justify-between px-3 py-2 hover:bg-blue-50 cursor-pointer border-b border-gray-100 ${alreadySelected ? 'opacity-50' : ''}`;
        el.innerHTML = `<div>
            <span class="font-mono font-bold text-blue-600 text-xs">${v.code}</span>
            <span class="ml-1 text-gray-700 text-xs">${v.name}</span>
        </div>${alreadySelected ? '<span class="text-xs text-gray-400">✓</span>' : ''}`;
        el.onclick = () => window._cid10Select(v.code, v.name);
        dropdown.appendChild(el);
    });
    if (hasMore) {
        const footer = document.createElement('div');
        footer.className = 'px-3 py-2 text-center';
        footer.innerHTML = `<button onclick="window._cid10SearchMore()" class="text-xs text-blue-600 hover:underline font-bold">Mais resultados →</button>`;
        dropdown.appendChild(footer);
    }
}

function _positionCid10Dropdown(dropdown) {
    // Dropdown agora usa position:absolute dentro de div.relative (CSS puro).
    // Nenhum cálculo JS necessário — top:100% + left:0 + w-full no template.
    // Função mantida como no-op para não quebrar chamadas existentes.
}

window._cid10Select = function (code, name) {
    if (window._cid10State.diagnoses.some(x => x.code === code)) return;
    window._cid10State.diagnoses.push({ code, name });
    const dropdown = document.getElementById('cid10-dropdown');
    if (dropdown) dropdown.classList.add('hidden');
    const input = document.getElementById('cid10-search-input');
    if (input) input.value = '';
    window._renderCid10List();
    window._cid10SyncHiddenInputs();
    // Salvar draft com CID-10 atualizado
    saveDoctorDraft(window.selectedDoctorPatientId);
    // Foco permanece onde estava (não redirecionar para evolução)
};

window._cid10Remove = function (idx) {
    window._cid10State.diagnoses.splice(idx, 1);
    window._renderCid10List();
    window._cid10SyncHiddenInputs();
    saveDoctorDraft(window.selectedDoctorPatientId);
};

window._cid10SetPrimary = function (idx) {
    if (idx === 0) return;
    const item = window._cid10State.diagnoses.splice(idx, 1)[0];
    window._cid10State.diagnoses.unshift(item);
    window._renderCid10List();
    window._cid10SyncHiddenInputs();
    saveDoctorDraft(window.selectedDoctorPatientId);
};

window._renderCid10List = function () {
    const container = document.getElementById('cid10-selected-list');
    if (!container) return;
    const diags = window._cid10State.diagnoses;
    if (!diags.length) {
        container.innerHTML = '<p class="text-xs text-gray-400 italic">Nenhum diagnóstico selecionado.</p>';
        return;
    }

    const primary = diags[0];
    const secondary = diags.slice(1);

    // ── Diagnóstico Principal (em destaque) ──────────────────────────
    let html = `
        <div class="bg-blue-50 border-2 border-blue-300 rounded-lg p-2.5 mb-1.5 shadow-sm">
            <div class="flex items-center justify-between gap-2">
                <div class="flex items-center gap-2 min-w-0">
                    <span class="shrink-0 px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-blue-600 text-white tracking-wide">
                        PRINCIPAL
                    </span>
                    <span class="font-mono font-bold text-blue-700 text-sm">${primary.code}</span>
                </div>
                <button onclick="window._cid10Remove(0)" class="shrink-0 text-xs text-red-400 hover:text-red-600 hover:bg-red-50 border border-red-200 rounded px-1.5 py-0.5 transition-colors" title="Remover diagnóstico principal">✕</button>
            </div>
            <p class="text-xs text-gray-700 mt-1 leading-snug">${primary.name}</p>
        </div>`;

    // ── Diagnósticos Secundários ──────────────────────────────────────
    if (secondary.length) {
        html += `<div class="space-y-1">`;
        secondary.forEach((d, si) => {
            const idx = si + 1; // índice real no array
            html += `
            <div class="flex items-center justify-between gap-2 bg-white border border-gray-200 rounded px-2 py-1.5 text-xs hover:border-gray-300 transition-colors group">
                <div class="flex items-center gap-1.5 min-w-0">
                    <span class="shrink-0 px-1.5 py-0.5 rounded text-[10px] font-bold bg-gray-100 text-gray-500">SEC</span>
                    <span class="font-mono font-bold text-blue-600">${d.code}</span>
                    <span class="text-gray-600 truncate">${d.name}</span>
                </div>
                <div class="flex items-center gap-1 shrink-0 opacity-60 group-hover:opacity-100 transition-opacity">
                    <button onclick="window._cid10SetPrimary(${idx})" class="text-[10px] text-blue-500 hover:text-white hover:bg-blue-500 border border-blue-200 rounded px-1.5 py-0.5 transition-colors" title="Tornar diagnóstico principal">⬆ Principal</button>
                    <button onclick="window._cid10Remove(${idx})" class="text-[10px] text-red-400 hover:text-white hover:bg-red-500 border border-red-200 rounded px-1.5 py-0.5 transition-colors" title="Remover">✕</button>
                </div>
            </div>`;
        });
        html += `</div>`;
    }

    container.innerHTML = html;
};

window._cid10SyncHiddenInputs = function () {
    const primary = window._cid10State.diagnoses[0];
    const cidEl = document.getElementById('doctor_cid');
    const diagEl = document.getElementById('doctor_diagnosis');
    if (cidEl) cidEl.value = primary?.code || '';
    if (diagEl) diagEl.value = primary?.name || '';
};

// Close CID-10 dropdown when clicking outside
document.addEventListener('click', (e) => {
    const dropdown = document.getElementById('cid10-dropdown');
    const input = document.getElementById('cid10-search-input');
    if (dropdown && input && !dropdown.contains(e.target) && e.target !== input) {
        dropdown.classList.add('hidden');
    }
});

// --- NOVA LÓGICA DO MÉDICO (Prontuário Lateral) ---
window.selectedDoctorPatientId = null;

window.selectDoctorPatient = function (id) {
    // 1. LIMPEZA OBRIGATÓRIA DE ESTADO CLÍNICO (Prevenção de State Bleeding)
    window.savedPrescriptions = [];
    window.savedCertificates = [];
    window._pendingExams = {};
    window._examModality = {};
    window._urgencyItems = []; // Feature 4: clear urgency items
    window._condutas = [];
    window._cid10State = { diagnoses: [], lastDoc: null, searchTerm: '', isCidCodeSearch: false };
    window._aihDraft = null; window._aihFinalized = false;
    window._faDraft = null; window._faFinalized = false;
    window._draftToastShownFor = null;


    // 2. Lógica de UI (Abrir/Fechar painel lateral)
    if (window.selectedDoctorPatientId === id) {
        window.selectedDoctorPatientId = null;
        state.doctorQueueCollapsed = false;
        // Limpar id da URL mas manter module=doctor
        if (typeof window.updateAppURL === 'function') window.updateAppURL('doctor', null);
    } else {
        window.selectedDoctorPatientId = id;
        state.doctorQueueCollapsed = true;
        // Atualizar URL com module=doctor&id=<id>
        if (typeof window.updateAppURL === 'function') window.updateAppURL('doctor', id);
    }
    render();
    if (window.selectedDoctorPatientId) {
        setTimeout(() => loadDoctorDraft(window.selectedDoctorPatientId), 200);
    }
};

window.toggleDoctorQueue = function () {
    state.doctorQueueCollapsed = !state.doctorQueueCollapsed;
    render();
};

window.importVitalsToNotes = function () {
    const activeP = state.patients.find(p => (p.status === 'em-atendimento' || p.status === 'em-retorno') && p.attendedBy === state.user.uid);
    if (!activeP || !activeP.triageData) { Toast.info('Sem dados de triagem para importar.'); return; }

    const t = activeP.triageData;
    const gcs = t.glasgow || {};

    // Build vitals block
    const parts = [];
    if (t.pressao) parts.push(`PA: ${t.pressao} mmHg`);
    if (t.fc) parts.push(`FC: ${t.fc} bpm`);
    if (t.fr) parts.push(`FR: ${t.fr} irpm`);
    if (t.temp) parts.push(`Temp: ${t.temp} °C`);
    if (t.spo2) parts.push(`SpO2: ${t.spo2}%${t.spo2_comp ? ` (${t.spo2_comp})` : ''}`);
    if (t.hgt) parts.push(`HGT: ${t.hgt} mg/dL`);
    if (t.peso) parts.push(`Peso: ${t.peso} kg`);
    if (t.glasgowTotal) {
        const gcsDetail = (gcs.ao || gcs.rv || gcs.rm)
            ? ` (AO:${gcs.ao || '?'} | RV:${gcs.rv || '?'} | RM:${gcs.rm || '?'})`
            : '';
        parts.push(`GCS: ${t.glasgowTotal}${gcsDetail}`);
    }

    let htmlBlock = `<p><strong>--- SINAIS VITAIS ADMISSIONAIS ---</strong></p><p>${parts.join(' | ')}</p>`;

    // Optional obstetric block
    if (t.dum || t.ig || t.gestacoes) {
        const obs = [];
        if (t.dum) obs.push(`DUM: ${t.dum}`);
        if (t.ig) obs.push(`IG: ${t.ig}`);
        if (t.gestacoes) obs.push(`G: ${t.gestacoes}`);
        if (t.partos) obs.push(`P: ${t.partos}`);
        if (t.abortos) obs.push(`A: ${t.abortos}`);
        htmlBlock += `<p><strong>--- DADOS OBSTÉTRICOS ---</strong></p><p>${obs.join('  ')}</p>`;
    }

    // Insert into objective Quill editor
    const objEditor = window._soapEditors?.objective;
    if (objEditor) {
        objEditor.appendHTML(htmlBlock);
    } else {
        Toast.info('Editor objetivo não disponível.');
        return;
    }

    Toast.success('Sinais vitais importados!');
};

// ─── PRESCRIÇÃO NA URGÊNCIA ───────────────────────────────────────────────
window._urgencyItems = [];
window._condutas = [];

// ─── AIH + FOLHA DE ADMISSÃO — estado em memória (per-patient, persisted via draft) ─
window._aihDraft = null;   // { carater, clinica, cidPrincipal, ... }
window._aihFinalized = false;  // true após "Finalizar AIH"
window._faDraft = null;   // { motivo, hda, antecedentes, ... }
window._faFinalized = false;  // true após "Finalizar Folha de Admissão"

window._renderUrgencyList = function () {
    const list = document.getElementById('urgency-presc-list');
    const empty = document.getElementById('urgency-presc-empty');
    if (!list) return;

    list.querySelectorAll('.urgency-item').forEach(el => el.remove());

    if (window._urgencyItems.length === 0) {
        if (empty) empty.style.display = '';
        return;
    }
    if (empty) empty.style.display = 'none';

    window._urgencyItems.forEach((item, idx) => {
        // Support both legacy string items and new structured {text, calcMemory, calcLatex}
        const itemText = typeof item === 'string' ? item : (item.text || '');
        const calcMemory = typeof item === 'object' ? item.calcMemory : null;
        const calcLatex = typeof item === 'object' ? item.calcLatex : null;

        const div = document.createElement('div');
        div.className = 'urgency-item flex items-start justify-between bg-white border border-orange-200 rounded-lg px-3 py-2 text-sm group';

        const calcBadge = calcLatex && typeof katex !== 'undefined'
            ? `<div class="katex-calc text-[10px] text-blue-600 bg-blue-50 px-2 py-0.5 rounded mt-0.5"></div>`
            : (calcMemory ? `<div class="text-[10px] text-blue-600 bg-blue-50 px-2 py-0.5 rounded mt-0.5">${calcMemory}</div>` : '');

        div.innerHTML = `
            <span class="flex items-start gap-2 min-w-0">
                <span class="shrink-0 w-5 h-5 bg-orange-200 text-orange-800 rounded-full text-[10px] font-bold flex items-center justify-center mt-0.5">${idx + 1}</span>
                <span class="min-w-0">
                    <span class="text-gray-800 truncate block">${itemText}</span>
                    ${calcBadge}
                </span>
            </span>
            <button class="shrink-0 opacity-0 group-hover:opacity-100 text-red-400 hover:text-red-600 text-xs px-1.5 py-0.5 rounded transition ml-1 mt-0.5" onclick="window.removeUrgencyItem(${idx})" title="Remover">✕</button>
        `;
        list.appendChild(div);

        // Render KaTeX after inserting into DOM
        if (calcLatex && typeof katex !== 'undefined') {
            const calcEl = div.querySelector('.katex-calc');
            if (calcEl) {
                try { katex.render(calcLatex, calcEl, { throwOnError: false }); } catch (_) { calcEl.textContent = calcMemory || ''; }
            }
        }
    });
};

window.addUrgencyItem = function () {
    const input = document.getElementById('urgency-presc-input');
    if (!input) return;
    const val = input.value.trim();
    if (!val) { Toast.info('Digite o item antes de adicionar.'); return; }

    // Resolve @{formulas} if present
    const hasFormula = /@\{[^}]+\}/.test(val);
    if (hasFormula) {
        const activeP = state.patients.find(p =>
            (p.status === 'em-atendimento' || p.status === 'em-retorno') && p.attendedBy === state.user.uid
        );
        const ctx = doctorTemplateEngine.buildContext(activeP || {}, activeP?.triageData || {});
        const resolved = doctorTemplateEngine.resolveUrgencyItem(val, ctx);
        window._urgencyItems.push(resolved);
    } else {
        window._urgencyItems.push(val);
    }

    input.value = '';
    input.focus();
    window._renderUrgencyList();
    saveDoctorDraft(window.selectedDoctorPatientId);
};

window.removeUrgencyItem = function (idx) {
    window._urgencyItems.splice(idx, 1);
    window._renderUrgencyList();
    saveDoctorDraft(window.selectedDoctorPatientId);
};

// ─── CONDUTAS / ORIENTAÇÕES ───────────────────────────────────────────────
window._renderCondutas = function () {
    const list = document.getElementById('conduta-list');
    const empty = document.getElementById('conduta-empty');
    if (!list) return;
    list.querySelectorAll('.conduta-item').forEach(el => el.remove());
    if (window._condutas.length === 0) {
        if (empty) empty.style.display = '';
        return;
    }
    if (empty) empty.style.display = 'none';
    window._condutas.forEach((text, idx) => {
        const div = document.createElement('div');
        div.className = 'conduta-item flex items-center justify-between bg-white border border-teal-200 rounded-lg px-3 py-1.5 text-xs group';
        div.innerHTML = `
            <span class="flex items-center gap-2 min-w-0">
                <span class="shrink-0 w-4 h-4 bg-teal-100 text-teal-800 rounded-full text-[9px] font-bold flex items-center justify-center">${idx + 1}</span>
                <span class="text-gray-800 truncate">${text}</span>
            </span>
            <button class="shrink-0 opacity-0 group-hover:opacity-100 text-red-400 hover:text-red-600 text-xs px-1 py-0.5 rounded transition ml-1" onclick="window.removeConduta(${idx})" title="Remover">✕</button>
        `;
        list.appendChild(div);
    });
};

window.addConduta = function () {
    const input = document.getElementById('conduta-input');
    if (!input) return;
    const val = input.value.trim();
    if (!val) { Toast.info('Digite a conduta antes de adicionar.'); return; }
    window._condutas.push(val);
    input.value = '';
    input.focus();
    window._renderCondutas();
    saveDoctorDraft(window.selectedDoctorPatientId);
};

window.removeConduta = function (idx) {
    window._condutas.splice(idx, 1);
    window._renderCondutas();
    saveDoctorDraft(window.selectedDoctorPatientId);
};

window.openUrgencyTemplates = async function () {
    if (!state.establishmentId) return;
    try {
        const snap = await getDocs(collection(db, `institutions/${state.establishmentId}/urgency_presc_templates`));
        if (snap.empty) {
            Toast.info('Nenhum modelo de urgência salvo. Adicione itens e use "Salvar como Modelo" (em breve).');
            return;
        }
        // Simple picker using existing Swal
        const { value: chosen } = await Swal.fire({
            title: 'Modelos de Urgência',
            input: 'select',
            inputOptions: Object.fromEntries(snap.docs.map(d => [d.id, d.data().name || d.id])),
            inputPlaceholder: 'Selecione um modelo...',
            showCancelButton: true,
            confirmButtonText: 'Carregar',
            cancelButtonText: 'Cancelar'
        });
        if (!chosen) return;
        const tmplDoc = snap.docs.find(d => d.id === chosen);
        const items = tmplDoc?.data()?.items || [];
        window._urgencyItems = [...window._urgencyItems, ...items];
        window._renderUrgencyList();
        saveDoctorDraft(window.selectedDoctorPatientId);
        Toast.success(`Modelo "${tmplDoc.data().name}" carregado!`);
    } catch (e) {
        console.error('Erro ao carregar modelos urgência:', e);
        Toast.error('Erro ao carregar modelos.');
    }
};

// ─── AIH — persistência local + importação + finalização ─────────────────

window._setAihDocTipo = function (tipo) {
    const hidden = document.getElementById('aih-doc-tipo-doc');
    if (hidden) hidden.value = tipo;
    const cpfBtn = document.getElementById('aih-doc-tipo-cpf-btn');
    const cnsBtn = document.getElementById('aih-doc-tipo-cns-btn');
    if (cpfBtn) {
        cpfBtn.classList.toggle('bg-violet-600', tipo === 'CPF');
        cpfBtn.classList.toggle('text-white', tipo === 'CPF');
        cpfBtn.classList.toggle('bg-white', tipo !== 'CPF');
        cpfBtn.classList.toggle('text-violet-700', tipo !== 'CPF');
    }
    if (cnsBtn) {
        cnsBtn.classList.toggle('bg-violet-600', tipo === 'CNS');
        cnsBtn.classList.toggle('text-white', tipo === 'CNS');
        cnsBtn.classList.toggle('bg-white', tipo !== 'CNS');
        cnsBtn.classList.toggle('text-violet-700', tipo !== 'CNS');
    }
    // Re-aplicar máscara ao trocar tipo
    const docInput = document.getElementById('aih-doc-documento');
    if (docInput) window._applyDocMask?.(docInput, tipo);
    else window.collectAihFromDom?.();
};

window.collectAihFromDom = function () {
    const g = id => document.getElementById(id);
    window._aihDraft = {
        carater: g('aih-carater')?.value || '',
        clinica: g('aih-clinica')?.value || '',
        cidPrincipal: (g('aih-cid-principal')?.value || '').toUpperCase(),
        diagnosticoNome: g('aih-diagnostico-nome')?.value || '',
        cidSecundario: (g('aih-cid-secundario')?.value || '').toUpperCase(),
        diagSecundarioNome: g('aih-diag-secundario-nome')?.value || '',
        procCodigo: g('aih-proc-codigo')?.value || '',
        procNome: g('aih-proc-nome')?.value || '',
        justificativa: g('aih-justificativa')?.value || '',
        examesComp: g('aih-exames-comp')?.value || '',
        sinaisSintomas: g('aih-sinais-sintomas')?.value || '',
        doctorName: g('aih-doc-nome')?.value || '',
        doctorCrm: g('aih-doc-crm')?.value || '',
        doctorUf: (g('aih-doc-uf')?.value || '').toUpperCase(),
        doctorTipoDoc: g('aih-doc-tipo-doc')?.value || 'CNS',
        // doctorDocumento: armazenar somente dígitos
        doctorDocumento: (g('aih-doc-documento')?.value || '').replace(/\D/g, ''),
        // Estabelecimento
        estabSolicitante: g('aih-estab-solicitante')?.value || '',
        cnesSolicitante: g('aih-cnes-solicitante')?.value || '',
        estabExecutante: g('aih-estab-executante')?.value || '',
        cnesExecutante: g('aih-cnes-executante')?.value || '',
        // Paciente: agora read-only vem da FA, não coletado do DOM do AIH
    };
    saveDoctorDraft(window.selectedDoctorPatientId);
};

// Máscara CPF/CNS para o campo aih-doc-documento
window._applyDocMask = function (input, tipo) {
    let v = input.value.replace(/\D/g, '');
    if (tipo === 'CPF') {
        v = v.slice(0, 11);
        v = v.replace(/(\d{3})(\d)/, '$1.$2')
            .replace(/(\d{3})(\d)/, '$1.$2')
            .replace(/(\d{3})(\d{1,2})$/, '$1-$2');
    } else { // CNS: 000 0000 0000 0000
        v = v.slice(0, 15);
        v = v.replace(/(\d{3})(\d)/, '$1 $2')
            .replace(/(\d{4})(\d)/, '$1 $2')
            .replace(/(\d{4})(\d{1,4})$/, '$1 $2');
    }
    input.value = v;
    window.collectAihFromDom?.();
};

// Importar HDA/Motivo da FA para Sinais e Sintomas da AIH
window.importFaToAihSinais = function () {
    const fa = window._faDraft || {};
    const text = [fa.hda, fa.motivo].filter(Boolean).join('\n\n');
    if (!text) { Toast.info('Nenhum dado na Ficha de Admissão para importar.'); return; }
    const el = document.getElementById('aih-sinais-sintomas');
    if (el) {
        el.value = text.slice(0, 700);
        el.dispatchEvent(new Event('input', { bubbles: true }));
        Toast.success('Sinais e Sintomas importados da FA.');
    }
};

// Importar nome do CID principal para Diagnóstico Inicial
window.importCidNomeToAih = function () {
    const diags = window._cid10State?.diagnoses || [];
    const d = diags[0];
    if (!d) { Toast.info('Nenhum CID principal selecionado na consulta.'); return; }
    const el = document.getElementById('aih-diagnostico-nome');
    if (el) {
        el.value = d.name || d.description || '';
        el.dispatchEvent(new Event('input', { bubbles: true }));
        window.collectAihFromDom?.();
    }
};

// Alias para importSoapToAihSinais (importa S/O para sinais)
window.importSoapToAihSinais = function () {
    const subj = window._soapEditors?.subjective?.root?.innerText?.trim() || '';
    const obj = window._soapEditors?.objective?.root?.innerText?.trim() || '';
    const text = [subj, obj].filter(Boolean).join('\n\n');
    if (!text) { Toast.info('Nenhum conteúdo no Subjetivo/Objetivo.'); return; }
    const el = document.getElementById('aih-sinais-sintomas');
    if (el) {
        el.value = text.slice(0, 700);
        el.dispatchEvent(new Event('input', { bubbles: true }));
        Toast.success('Sinais e Sintomas importados do prontuário.');
    }
};

window.importCidToAih = function (type) {
    const diags = window._cid10State?.diagnoses || [];
    const idx = type === 'principal' ? 0 : 1;
    const d = diags[idx];
    if (!d) { Toast.info(idx === 0 ? 'Nenhum CID principal na consulta.' : 'Nenhum CID secundário na consulta.'); return; }
    if (type === 'principal') {
        const cidEl = document.getElementById('aih-cid-principal');
        const nomEl = document.getElementById('aih-diagnostico-nome');
        if (cidEl) cidEl.value = d.code || d.cid || '';
        if (nomEl) nomEl.value = d.name || d.description || '';
    } else {
        const cidEl = document.getElementById('aih-cid-secundario');
        const nomEl = document.getElementById('aih-diag-secundario-nome');
        if (cidEl) cidEl.value = d.code || d.cid || '';
        if (nomEl) nomEl.value = d.name || d.description || '';
    }
    window.collectAihFromDom();
    Toast.success(`CID ${type === 'principal' ? 'principal' : 'secundário'} importado.`);
};

window.importSoapToAih = function () {
    const subj = window._soapEditors?.subjective?.getText?.() || '';
    const obj = window._soapEditors?.objective?.getText?.() || '';
    const assess = document.getElementById('doctor_assessment')?.value || '';
    const soText = [subj.trim(), obj.trim(), assess.trim()].filter(Boolean).join('\n\n');
    const justEl = document.getElementById('aih-justificativa');
    if (justEl && soText) justEl.value = soText;
    // Sinais vitais → examesComp
    const pat = state.patients?.find(p => p.id === window.selectedDoctorPatientId);
    const tD = pat?.triageData || {};
    const partsV = [
        tD.pressao && `PA: ${tD.pressao}`,
        tD.fc && `FC: ${tD.fc}bpm`,
        tD.fr && `FR: ${tD.fr}irpm`,
        tD.temp && `Temp: ${tD.temp}°C`,
        tD.spo2 && `SpO2: ${tD.spo2}%`,
        tD.hgt && `HGT: ${tD.hgt}`,
        tD.peso && `Peso: ${tD.peso}kg`,
    ].filter(Boolean);
    if (partsV.length) {
        const exEl = document.getElementById('aih-exames-comp');
        if (exEl) exEl.value = (exEl.value ? exEl.value + '\n' : '') + partsV.join(' | ');
    }
    window.collectAihFromDom();
    Toast.success('S/V/O importado para AIH.');
};

window.finalizeAih = function () {
    window.collectAihFromDom();
    if (!window._aihDraft?.justificativa?.trim()) {
        Toast.error('Preencha a Justificativa do Internamento antes de finalizar.'); return;
    }
    window._aihFinalized = true;
    saveDoctorDraft(window.selectedDoctorPatientId);
    const sumEl = document.getElementById('aih-sum-cid');
    if (sumEl) sumEl.textContent = [window._aihDraft.cidPrincipal, window._aihDraft.diagnosticoNome].filter(Boolean).join(' — ') || 'AIH preenchida';
    document.getElementById('aih-form-fields')?.classList.add('hidden');
    document.getElementById('aih-finalized-summary')?.classList.remove('hidden');
    // Auto-preencher hipóteses diagnósticas da Folha se estiver vazia
    const faHipEl = document.getElementById('fa-hipoteses');
    if (faHipEl && !faHipEl.value.trim()) {
        const hipParts = [
            window._aihDraft.cidPrincipal && window._aihDraft.diagnosticoNome
                ? `${window._aihDraft.cidPrincipal} – ${window._aihDraft.diagnosticoNome}` : '',
            window._aihDraft.cidSecundario && window._aihDraft.diagSecundarioNome
                ? `${window._aihDraft.cidSecundario} – ${window._aihDraft.diagSecundarioNome}` : '',
        ].filter(Boolean);
        if (hipParts.length) faHipEl.value = hipParts.join('\n');
    }
};

window.editAih = function () {
    window._aihFinalized = false;
    document.getElementById('aih-form-fields')?.classList.remove('hidden');
    document.getElementById('aih-finalized-summary')?.classList.add('hidden');
    if (window._aihDraft) {
        const set = (id, val) => { const e = document.getElementById(id); if (e) e.value = val || ''; };
        set('aih-carater', window._aihDraft.carater);
        set('aih-clinica', window._aihDraft.clinica);
        set('aih-cid-principal', window._aihDraft.cidPrincipal);
        set('aih-diagnostico-nome', window._aihDraft.diagnosticoNome);
        set('aih-cid-secundario', window._aihDraft.cidSecundario);
        set('aih-diag-secundario-nome', window._aihDraft.diagSecundarioNome);
        set('aih-proc-codigo', window._aihDraft.procCodigo);
        set('aih-proc-nome', window._aihDraft.procNome);
        set('aih-justificativa', window._aihDraft.justificativa);
        set('aih-exames-comp', window._aihDraft.examesComp);
        set('aih-sinais-sintomas', window._aihDraft.sinaisSintomas);
        set('aih-doc-nome', window._aihDraft.doctorName);
        set('aih-doc-crm', window._aihDraft.doctorCrm);
        set('aih-doc-uf', window._aihDraft.doctorUf);
        // Restaurar documento médico com máscara
        const _rawDoc = window._aihDraft.doctorDocumento || '';
        const _tipoDoc = window._aihDraft.doctorTipoDoc || 'CNS';
        window._setAihDocTipo?.(_tipoDoc);
        const _docEl = document.getElementById('aih-doc-documento');
        if (_docEl && _rawDoc) { _docEl.value = _rawDoc; window._applyDocMask?.(_docEl, _tipoDoc); }
        // Estabelecimento
        set('aih-estab-solicitante', window._aihDraft.estabSolicitante);
        set('aih-cnes-solicitante', window._aihDraft.cnesSolicitante);
        set('aih-estab-executante', window._aihDraft.estabExecutante);
        set('aih-cnes-executante', window._aihDraft.cnesExecutante);
        // Paciente: read-only (vem do template via _fa), sem inputs para restaurar
    }
    saveDoctorDraft(window.selectedDoctorPatientId);
};

window.discardAih = function () {
    showConfirmationModal('Descartar dados da AIH e Folha de Admissão?', () => {
        window._aihDraft = null; window._aihFinalized = false;
        window._faDraft = null; window._faFinalized = false;
        ['aih-carater', 'aih-clinica', 'aih-cid-principal', 'aih-diagnostico-nome',
            'aih-cid-secundario', 'aih-diag-secundario-nome', 'aih-proc-codigo',
            'aih-proc-nome', 'aih-justificativa', 'aih-exames-comp',
            'aih-sinais-sintomas', 'aih-doc-nome', 'aih-doc-crm', 'aih-doc-uf', 'aih-doc-documento',
            'aih-estab-solicitante', 'aih-cnes-solicitante', 'aih-estab-executante', 'aih-cnes-executante',
            'fa-motivo', 'fa-hda', 'fa-antecedentes', 'fa-medicamentos', 'fa-comorbidades',
            'fa-alergias', 'fa-exame-fisico', 'fa-hipoteses', 'fa-conduta-inicial',
            'fa-pac-nome', 'fa-pac-prontuario', 'fa-pac-cpf', 'fa-pac-cns', 'fa-pac-nascimento',
            'fa-pac-raca', 'fa-pac-mae', 'fa-pac-pai', 'fa-pac-tel1', 'fa-pac-tel2',
            'fa-pac-responsavel', 'fa-pac-responsavel-tel', 'fa-pac-logradouro', 'fa-pac-numero',
            'fa-pac-complemento', 'fa-pac-bairro', 'fa-pac-municipio', 'fa-pac-uf', 'fa-pac-ibge', 'fa-pac-cep',
        ].forEach(id => {
            const el = document.getElementById(id); if (el) el.value = '';
        });
        // Limpar selects e reset tipo doc médico
        const _faDscSexo = document.getElementById('fa-pac-sexo');
        if (_faDscSexo) _faDscSexo.value = '';
        window._setAihDocTipo?.('CNS');
        document.getElementById('aih-form-fields')?.classList.remove('hidden');
        document.getElementById('aih-finalized-summary')?.classList.add('hidden');
        document.getElementById('aih-fields')?.classList.add('hidden');
        document.getElementById('fa-form-fields')?.classList.remove('hidden');
        document.getElementById('fa-finalized-summary')?.classList.add('hidden');
        document.getElementById('folha-admissao-section')?.classList.remove('hidden');
        saveDoctorDraft(window.selectedDoctorPatientId);
        hideModal();
    });
};

window.openAihTemplates = async function () {
    if (!state.establishmentId) return;
    try {
        const snap = await getDocs(collection(db, `institutions/${state.establishmentId}/aih_templates`));
        if (snap.empty) {
            const { isConfirmed } = await Swal.fire({ title: 'Modelos de AIH', text: 'Nenhum modelo salvo. Deseja salvar o atual como modelo?', icon: 'info', showCancelButton: true, confirmButtonText: 'Salvar', cancelButtonText: 'Cancelar' });
            if (isConfirmed) window.saveAihAsTemplate();
            return;
        }
        const { value: result, isDenied } = await Swal.fire({
            title: 'Modelos de AIH', input: 'select',
            inputOptions: Object.fromEntries(snap.docs.map(d => [d.id, d.data().name || d.id])),
            inputPlaceholder: 'Selecione um modelo...',
            showCancelButton: true, showDenyButton: true,
            confirmButtonText: 'Carregar', denyButtonText: 'Salvar atual', cancelButtonText: 'Cancelar'
        });
        if (isDenied) { window.saveAihAsTemplate(); return; }
        if (!result) return;
        const tmpl = snap.docs.find(d => d.id === result)?.data();
        if (!tmpl) return;
        const set = (id, val) => { const e = document.getElementById(id); if (e) e.value = val || ''; };
        set('aih-carater', tmpl.carater); set('aih-clinica', tmpl.clinica);
        set('aih-cid-principal', tmpl.cidPrincipal); set('aih-diagnostico-nome', tmpl.diagnosticoNome);
        set('aih-cid-secundario', tmpl.cidSecundario); set('aih-diag-secundario-nome', tmpl.diagSecundarioNome);
        set('aih-proc-codigo', tmpl.procCodigo); set('aih-proc-nome', tmpl.procNome);
        set('aih-justificativa', tmpl.justificativa); set('aih-exames-comp', tmpl.examesComp);
        window.collectAihFromDom();
        Toast.success(`Modelo "${tmpl.name}" carregado!`);
    } catch (e) { console.error(e); Toast.error('Erro ao carregar modelos de AIH.'); }
};

window.saveAihAsTemplate = async function () {
    window.collectAihFromDom();
    const { value: name } = await Swal.fire({ title: 'Salvar Modelo de AIH', input: 'text', inputPlaceholder: 'Nome do modelo...', showCancelButton: true, confirmButtonText: 'Salvar' });
    if (!name?.trim()) return;
    try {
        const ref = doc(collection(db, `institutions/${state.establishmentId}/aih_templates`));
        await setDoc(ref, { name: name.trim(), ...(window._aihDraft || {}), createdAt: serverTimestamp() });
        Toast.success(`Modelo "${name.trim()}" salvo!`);
    } catch (e) { console.error(e); Toast.error('Erro ao salvar modelo.'); }
};

// ─── FOLHA DE ADMISSÃO — persistência + finalização + modelos ─────────────

window.collectFaFromDom = function () {
    const g = id => document.getElementById(id);
    window._faDraft = {
        motivo: g('fa-motivo')?.value || '',
        hda: g('fa-hda')?.value || '',
        comorbidades: g('fa-comorbidades')?.value || '',
        antecedentes: g('fa-antecedentes')?.value || '',
        medicamentos: g('fa-medicamentos')?.value || '',
        alergias: g('fa-alergias')?.value || '',
        exameFisico: g('fa-exame-fisico')?.value || '',
        hipoteses: g('fa-hipoteses')?.value || '',
        // Dados do paciente (conferência/edição)
        pacNome: g('fa-pac-nome')?.value || '',
        pacProntuario: g('fa-pac-prontuario')?.value || '',
        pacCpf: g('fa-pac-cpf')?.value || '',
        pacCns: g('fa-pac-cns')?.value || '',
        pacNascimento: g('fa-pac-nascimento')?.value || '',
        pacSexo: g('fa-pac-sexo')?.value || '',
        pacRaca: g('fa-pac-raca')?.value || '',
        pacMae: g('fa-pac-mae')?.value || '',
        pacPai: g('fa-pac-pai')?.value || '',
        pacLogradouro: g('fa-pac-logradouro')?.value || '',
        pacNumero: g('fa-pac-numero')?.value || '',
        pacComplemento: g('fa-pac-complemento')?.value || '',
        pacBairro: g('fa-pac-bairro')?.value || '',
        pacMunicipio: g('fa-pac-municipio')?.value || '',
        pacUf: g('fa-pac-uf')?.value || '',
        pacIbge: g('fa-pac-ibge')?.value || '',
        pacCep: g('fa-pac-cep')?.value || '',
        pacTel1: g('fa-pac-tel1')?.value || '',
        pacTel2: g('fa-pac-tel2')?.value || '',
        pacResponsavel: g('fa-pac-responsavel')?.value || '',
        pacResponsavelTel: g('fa-pac-responsavel-tel')?.value || '',
    };
    saveDoctorDraft(window.selectedDoctorPatientId);
};

// ViaCEP para o campo fa-pac-cep (chamado pelo oninput do template)
window._faViaCep = function (rawVal) {
    const cep = rawVal.replace(/\D/g, '');
    if (cep.length !== 8) return;
    const loading = document.getElementById('fa-cep-loading');
    if (loading) loading.classList.remove('hidden');
    fetch(`https://viacep.com.br/ws/${cep}/json/`)
        .then(r => r.json())
        .then(d => {
            if (loading) loading.classList.add('hidden');
            if (d.erro) { Toast.warning('CEP não encontrado.'); return; }
            const fill = (id, val) => {
                const el = document.getElementById(id);
                if (el && val) {
                    el.value = val.toUpperCase();
                    el.dispatchEvent(new Event('input', { bubbles: true }));
                    // mostra botão ×
                    const btn = el.nextElementSibling;
                    if (btn && btn.tagName === 'BUTTON') btn.classList.remove('hidden');
                }
            };
            fill('fa-pac-logradouro', d.logradouro);
            fill('fa-pac-bairro', d.bairro);
            fill('fa-pac-municipio', d.localidade);
            fill('fa-pac-uf', d.uf);
            fill('fa-pac-ibge', d.ibge);
            window.collectFaFromDom?.();
            document.getElementById('fa-pac-numero')?.focus();
        })
        .catch(() => {
            if (loading) loading.classList.add('hidden');
            Toast.error('Erro ao buscar CEP.');
        });
};

window.appendFaAntecedente = function (text) {
    const el = document.getElementById('fa-antecedentes');
    if (!el) return;
    el.value = el.value ? el.value + ', ' + text : text;
    window.collectFaFromDom();
};

window.appendFaComorbidade = function (text) {
    const el = document.getElementById('fa-comorbidades');
    if (!el) return;
    el.value = el.value ? el.value + ', ' + text : text;
    window.collectFaFromDom();
};

window.finalizeFolhaAdmissao = function () {
    window.collectFaFromDom();
    if (!window._faDraft?.motivo?.trim() && !window._faDraft?.hda?.trim()) {
        Toast.error('Preencha ao menos o Motivo ou a HDA antes de finalizar.'); return;
    }
    window._faFinalized = true;
    saveDoctorDraft(window.selectedDoctorPatientId);
    const sumEl = document.getElementById('fa-sum-text');
    if (sumEl) sumEl.textContent = (window._faDraft.motivo || window._faDraft.hda || '').substring(0, 80);
    document.getElementById('fa-form-fields')?.classList.add('hidden');
    document.getElementById('fa-finalized-summary')?.classList.remove('hidden');
    // Revelar campos AIH após salvar a Ficha
    document.getElementById('aih-fields')?.classList.remove('hidden');
    // Pré-preencher campos AIH editáveis (médico + estabelecimento) se ainda vazios
    try {
        const { doctorName: _dn, doctorCRM: _dc, doctorUF: _du } = PrintUtils.resolveDoctorInfo(state.user);
        const setIfEmpty = (id, val) => { const e = document.getElementById(id); if (e && !e.value) e.value = val || ''; };
        setIfEmpty('aih-doc-nome', _dn);
        setIfEmpty('aih-doc-crm', _dc);
        setIfEmpty('aih-doc-uf', _du);
        setIfEmpty('aih-estab-solicitante', state.config?.nomeInstituicao || '');
        setIfEmpty('aih-cnes-solicitante', state.config?.cnes || '');
        setIfEmpty('aih-estab-executante', state.config?.nomeInstituicao || '');
        setIfEmpty('aih-cnes-executante', state.config?.cnes || '');
        // Paciente: agora read-only via template (dados vêm da FA)
    } catch (_) { }
};

window.editFolhaAdmissao = function () {
    window._faFinalized = false;
    document.getElementById('fa-form-fields')?.classList.remove('hidden');
    document.getElementById('fa-finalized-summary')?.classList.add('hidden');
    // Ocultar AIH ao editar FA
    document.getElementById('aih-fields')?.classList.add('hidden');
    if (window._faDraft) {
        const set = (id, val) => { const e = document.getElementById(id); if (e) e.value = val || ''; };
        set('fa-motivo', window._faDraft.motivo);
        set('fa-hda', window._faDraft.hda);
        set('fa-comorbidades', window._faDraft.comorbidades);
        set('fa-antecedentes', window._faDraft.antecedentes);
        set('fa-medicamentos', window._faDraft.medicamentos);
        set('fa-alergias', window._faDraft.alergias);
        set('fa-exame-fisico', window._faDraft.exameFisico);
        set('fa-hipoteses', window._faDraft.hipoteses);
        // Dados do paciente
        set('fa-pac-nome', window._faDraft.pacNome);
        set('fa-pac-prontuario', window._faDraft.pacProntuario);
        set('fa-pac-cpf', window._faDraft.pacCpf);
        set('fa-pac-cns', window._faDraft.pacCns);
        set('fa-pac-nascimento', window._faDraft.pacNascimento);
        const _eSexo = document.getElementById('fa-pac-sexo');
        if (_eSexo) _eSexo.value = window._faDraft.pacSexo || '';
        set('fa-pac-raca', window._faDraft.pacRaca);
        set('fa-pac-mae', window._faDraft.pacMae);
        set('fa-pac-pai', window._faDraft.pacPai);
        set('fa-pac-logradouro', window._faDraft.pacLogradouro);
        set('fa-pac-numero', window._faDraft.pacNumero);
        set('fa-pac-complemento', window._faDraft.pacComplemento);
        set('fa-pac-bairro', window._faDraft.pacBairro);
        set('fa-pac-municipio', window._faDraft.pacMunicipio);
        set('fa-pac-uf', window._faDraft.pacUf);
        set('fa-pac-ibge', window._faDraft.pacIbge);
        set('fa-pac-cep', window._faDraft.pacCep);
        set('fa-pac-tel1', window._faDraft.pacTel1);
        set('fa-pac-tel2', window._faDraft.pacTel2);
        set('fa-pac-responsavel', window._faDraft.pacResponsavel);
        set('fa-pac-responsavel-tel', window._faDraft.pacResponsavelTel);
    }
    saveDoctorDraft(window.selectedDoctorPatientId);
};

window.discardFolhaAdmissao = function () {
    showConfirmationModal('Descartar a Folha de Admissão?', () => {
        window._faDraft = null; window._faFinalized = false;
        ['fa-motivo', 'fa-hda', 'fa-comorbidades', 'fa-antecedentes', 'fa-medicamentos',
            'fa-alergias', 'fa-exame-fisico', 'fa-hipoteses',
            'fa-pac-nome', 'fa-pac-prontuario', 'fa-pac-cpf', 'fa-pac-cns', 'fa-pac-nascimento',
            'fa-pac-raca', 'fa-pac-mae', 'fa-pac-pai', 'fa-pac-tel1', 'fa-pac-tel2',
            'fa-pac-responsavel', 'fa-pac-responsavel-tel', 'fa-pac-logradouro', 'fa-pac-numero',
            'fa-pac-complemento', 'fa-pac-bairro', 'fa-pac-municipio', 'fa-pac-uf', 'fa-pac-ibge', 'fa-pac-cep',
        ].forEach(id => {
            const el = document.getElementById(id); if (el) el.value = '';
        });
        const _sexoEl = document.getElementById('fa-pac-sexo');
        if (_sexoEl) _sexoEl.value = '';
        document.getElementById('fa-form-fields')?.classList.remove('hidden');
        document.getElementById('fa-finalized-summary')?.classList.add('hidden');
        saveDoctorDraft(window.selectedDoctorPatientId);
        hideModal();
    });
};

// ─── Funções de importação para Ficha de Admissão ────────────────────────────

window.importFaMotivo = function () {
    const qp = window._activePatient?.triageData?.queixaPrincipal
        || (state.patients || []).find(p => p.id === window.selectedDoctorPatientId)?.triageData?.queixaPrincipal
        || '';
    const el = document.getElementById('fa-motivo');
    if (el && qp) { el.value = qp; window.collectFaFromDom(); Toast.success('Queixa principal importada.'); }
    else Toast.warn('Queixa principal não disponível.');
};

window.importFaHda = function () {
    const subj = window._soapEditors?.subjective?.getText?.() || '';
    const el = document.getElementById('fa-hda');
    if (el && subj.trim()) { el.value = subj.trim(); window.collectFaFromDom(); Toast.success('Anamnese (S) importada.'); }
    else Toast.warn('Anamnese não disponível.');
};

window.importFaExameFisico = function () {
    const obj = window._soapEditors?.objective?.getText?.() || '';
    const el = document.getElementById('fa-exame-fisico');
    if (el && obj.trim()) { el.value = obj.trim(); window.collectFaFromDom(); Toast.success('Exame físico (O) importado.'); }
    else Toast.warn('Exame físico não disponível.');
};

window.importFaHipoteses = function () {
    const diags = (window._cid10State?.diagnoses || [])
        .map(d => `${d.code || d.cid} – ${d.name}`).join('\n');
    const el = document.getElementById('fa-hipoteses');
    if (el && diags) { el.value = diags; window.collectFaFromDom(); Toast.success('Diagnósticos importados.'); }
    else Toast.warn('Nenhum diagnóstico disponível.');
};

window.importFaComorbidades = function () {
    const val = (window._activePatient?.triageData?.comorbidades
        || (state.patients || []).find(p => p.id === window.selectedDoctorPatientId)?.triageData?.comorbidades
        || '');
    const el = document.getElementById('fa-comorbidades');
    if (el && val) { el.value = val; window.collectFaFromDom(); Toast.success('Comorbidades importadas da triagem.'); }
    else Toast.warn('Comorbidades não disponíveis na triagem.');
};

window.openFaTemplates = async function () {
    if (!state.establishmentId) return;
    try {
        const snap = await getDocs(collection(db, `institutions/${state.establishmentId}/folha_admissao_templates`));
        if (snap.empty) {
            const { isConfirmed } = await Swal.fire({ title: 'Modelos de Folha de Admissão', text: 'Nenhum modelo salvo. Deseja salvar o atual como modelo?', icon: 'info', showCancelButton: true, confirmButtonText: 'Salvar', cancelButtonText: 'Cancelar' });
            if (isConfirmed) window.saveFaAsTemplate();
            return;
        }
        const { value: result, isDenied } = await Swal.fire({
            title: 'Modelos de Folha de Admissão', input: 'select',
            inputOptions: Object.fromEntries(snap.docs.map(d => [d.id, d.data().name || d.id])),
            inputPlaceholder: 'Selecione um modelo...',
            showCancelButton: true, showDenyButton: true,
            confirmButtonText: 'Carregar', denyButtonText: 'Salvar atual', cancelButtonText: 'Cancelar'
        });
        if (isDenied) { window.saveFaAsTemplate(); return; }
        if (!result) return;
        const tmpl = snap.docs.find(d => d.id === result)?.data();
        if (!tmpl) return;
        const set = (id, val) => { const e = document.getElementById(id); if (e) e.value = val || ''; };
        set('fa-motivo', tmpl.motivo); set('fa-hda', tmpl.hda);
        set('fa-antecedentes', tmpl.antecedentes); set('fa-medicamentos', tmpl.medicamentos);
        set('fa-alergias', tmpl.alergias); set('fa-exame-fisico', tmpl.exameFisico);
        set('fa-hipoteses', tmpl.hipoteses);
        window.collectFaFromDom();
        Toast.success(`Modelo "${tmpl.name}" carregado!`);
    } catch (e) { console.error(e); Toast.error('Erro ao carregar modelos de Folha.'); }
};

window.saveFaAsTemplate = async function () {
    window.collectFaFromDom();
    const { value: name } = await Swal.fire({ title: 'Salvar Modelo de Folha de Admissão', input: 'text', inputPlaceholder: 'Nome do modelo...', showCancelButton: true, confirmButtonText: 'Salvar' });
    if (!name?.trim()) return;
    try {
        const ref = doc(collection(db, `institutions/${state.establishmentId}/folha_admissao_templates`));
        await setDoc(ref, { name: name.trim(), ...(window._faDraft || {}), createdAt: serverTimestamp() });
        Toast.success(`Modelo "${name.trim()}" salvo!`);
    } catch (e) { console.error(e); Toast.error('Erro ao salvar modelo.'); }
};

window.handlePrintFolhaAdmissao = async function (patientId) {
    const pid = patientId || window.selectedDoctorPatientId;
    if (!pid) { Toast.error('Nenhum paciente para gerar Folha de Admissão.'); return; }
    let patient = (state.patients || []).find(p => p.id === pid)
        || (state.cadastro?.searchResults || []).find(p => p.id === pid);
    if (!patient) { Toast.error('Dados do paciente não encontrados.'); return; }
    if (!patient.nomeCompleto && patient.name) patient.nomeCompleto = patient.name;
    const { doctorName, doctorCRM, doctorUF } = PrintUtils.resolveDoctorInfo(state.user);
    const now = new Date();
    const cfg = state.config || {};
    const _faForPrint = window._faDraft || patient.faData || {};
    const _pacEndAuto = [patient.logradouro, patient.semNumero ? 'S/N' : patient.numero, patient.complemento].filter(Boolean).join(', ');
    const data = {
        instNome: cfg.nomeInstituicao || '',
        instCnes: cfg.cnes || '',
        instCidade: cfg.cidade || '',
        instMantenedora: cfg.nomeMantenedora || '',
        instSecundaria: cfg.nomeSecundaria || '',
        instLogoLeft: cfg.logo2_url || '',
        instLogoRight: cfg.logo1_url || '',
        dataEmissao: now.toLocaleDateString('pt-BR'),
        horaEmissao: now.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }),
        pacNome: (_faForPrint.pacNome || patient.nomeCompleto || '').toUpperCase(),
        pacDN: _faForPrint.pacNascimento || (patient.dataNascimento ? Helpers.formatBirthdateString(patient.dataNascimento) : ''),
        pacSexo: _faForPrint.pacSexo || patient.sexo || '',
        pacCPF: _faForPrint.pacCpf || patient.cpf || '',
        pacCNS: _faForPrint.pacCns || patient.cns || '',
        pacRaca: (_faForPrint.pacRaca || patient.racaCor || '').toUpperCase(),
        pacMae: (_faForPrint.pacMae || patient.nomeMae || '').toUpperCase(),
        pacPai: (_faForPrint.pacPai || '').toUpperCase(),
        pacEndereco: ([_faForPrint.pacLogradouro, _faForPrint.pacNumero, _faForPrint.pacComplemento].filter(Boolean).join(', ') || _pacEndAuto).toUpperCase(),
        pacBairro: (_faForPrint.pacBairro || patient.bairro || '').toUpperCase(),
        pacMunicipio: (_faForPrint.pacMunicipio || patient.cidade || '').toUpperCase(),
        pacUf: (_faForPrint.pacUf || patient.uf || '').toUpperCase(),
        pacCep: _faForPrint.pacCep || patient.cep || '',
        pacTel1: _faForPrint.pacTel1 || patient.tel1 || patient.telefone || '',
        pacTel2: _faForPrint.pacTel2 || patient.tel2 || '',
        pacResponsavel: (_faForPrint.pacResponsavel || patient.responsavelNome || '').toUpperCase(),
        pacResponsavelTel: _faForPrint.pacResponsavelTel || '',
        medNome: doctorName,
        medCRM: `CRM-${doctorUF} ${doctorCRM}`,
        faData: _faForPrint,
        aihData: window._aihDraft || patient.aihData || {},
        patient,
    };
    try {
        const resp = await fetch('docs/FOLHA-ADMISSAO.html');
        if (!resp.ok) { Toast.error('Modelo FOLHA-ADMISSAO.html não encontrado.'); return; }
        const html = await resp.text();
        const w = window.open('', '_blank', 'width=950,height=800');
        if (!w) { Toast.error('Bloqueio de popup. Permita popups para imprimir.'); return; }
        w.document.write(html);
        w.document.close();
        w.onload = () => {
            if (typeof w.populateFolhaAdmissao === 'function') w.populateFolhaAdmissao(data);
            setTimeout(() => { w.focus(); w.print(); }, 400);
        };
    } catch (e) { console.error(e); Toast.error('Erro ao gerar Folha de Admissão.'); }
};

// ─── MODELOS DE SEÇÃO / ATENDIMENTO ──────────────────────────────────────

/**
 * Abre sidebar de modelos para uma seção específica (subjective | objective | urgency).
 * Carrega de system_doctor_section_templates e institutions/.../doctor_section_templates.
 */
window.openSectionTemplates = async function (section) {
    if (!state.establishmentId) return;
    try {
        const [sysSnap, instSnap] = await Promise.all([
            getDocs(query(collection(db, 'system_doctor_section_templates'), where('section', '==', section))),
            getDocs(query(collection(db, `institutions/${state.establishmentId}/doctor_section_templates`), where('section', '==', section)))
        ]);

        const templates = [
            ...sysSnap.docs.map(d => ({ id: d.id, ...d.data(), _scope: 'system' })),
            ...instSnap.docs.map(d => ({ id: d.id, ...d.data(), _scope: d.data().scope || 'clinic' }))
        ];

        if (!templates.length) {
            const { isConfirmed } = await Swal.fire({
                title: `Modelos de ${section === 'subjective' ? 'Subjetivo' : section === 'objective' ? 'Objetivo' : 'Urgência'}`,
                text: 'Nenhum modelo salvo. Deseja salvar o conteúdo atual como modelo?',
                icon: 'info',
                showCancelButton: true,
                confirmButtonText: 'Salvar como modelo',
                cancelButtonText: 'Cancelar'
            });
            if (isConfirmed) window.saveSectionTemplate(section);
            return;
        }

        const scopeLabel = { system: '🟣', clinic: '🔵', personal: '🟢' };
        const { value: chosen } = await Swal.fire({
            title: `Modelos — ${section === 'subjective' ? 'Subjetivo' : section === 'objective' ? 'Objetivo' : 'Urgência'}`,
            input: 'select',
            inputOptions: Object.fromEntries(
                templates.map(t => [t.id, `${scopeLabel[t._scope] || '⚪'} ${t.name || t.id}`])
            ),
            inputPlaceholder: 'Selecione um modelo...',
            showCancelButton: true,
            showDenyButton: true,
            confirmButtonText: 'Aplicar',
            denyButtonText: 'Salvar atual',
            cancelButtonText: 'Cancelar'
        });

        if (!chosen) return;
        const tmpl = templates.find(t => t.id === chosen);
        if (!tmpl) return;

        const editor = window._soapEditors?.[section === 'subjective' ? 'subjective' : 'objective'];
        if (!editor) return;

        const { isConfirmed: replace } = await Swal.fire({
            title: 'Aplicar modelo',
            text: 'Substituir o conteúdo atual ou adicionar ao final?',
            icon: 'question',
            showCancelButton: true,
            confirmButtonText: 'Substituir',
            cancelButtonText: 'Adicionar ao final'
        });

        const activeP = state.patients.find(p =>
            (p.status === 'em-atendimento' || p.status === 'em-retorno') && p.attendedBy === state.user.uid
        );
        const ctx = doctorTemplateEngine.buildContext(activeP || {}, activeP?.triageData || {});
        const resolved = doctorTemplateEngine.resolve(tmpl.content || '', ctx);

        if (replace) {
            editor.replaceHTML(resolved);
        } else {
            editor.appendHTML(resolved);
        }
        Toast.success(`Modelo "${tmpl.name}" aplicado!`);
    } catch (e) {
        console.error('Erro ao abrir modelos de seção:', e);
        Toast.error('Erro ao carregar modelos.');
    }
};

window.saveSectionTemplate = async function (section) {
    if (!state.establishmentId) { Toast.info('Nenhuma instituição selecionada.'); return; }

    let content = '';
    if (section === 'assessment') {
        content = document.getElementById('doctor_assessment')?.value?.trim() || '';
        if (!content) { Toast.info('Campo de Avaliação vazio. Nada a salvar.'); return; }
    } else {
        const editor = window._soapEditors?.[section];
        if (!editor || editor.isEmpty()) { Toast.info('Editor vazio. Nada a salvar.'); return; }
        content = editor.getHTML();
    }

    new SaveTemplateDialog({
        section,
        onConfirm: async (name, scope) => {
            try {
                await addDoc(collection(db, `institutions/${state.establishmentId}/doctor_section_templates`), {
                    name, section, content, scope,
                    createdBy: state.user?.uid || '',
                    institutionId: state.establishmentId,
                    usageCount: 0,
                    createdAt: serverTimestamp()
                });
                Toast.success(`Modelo "${name}" salvo!`);
            } catch (e) {
                console.error('[saveSectionTemplate]', e);
                Toast.error('Erro ao salvar modelo.');
            }
        }
    }).open();
};

/** Alias direto para os botões "💾 Salvar" de cada campo SOAP. */
window.saveFieldAsTemplate = function (section) {
    window.saveSectionTemplate(section);
};

/**
 * Abre picker de modelos de atendimento (bundles: S + O + urgência).
 */
window.openConsultationTemplates = async function () {
    if (!state.establishmentId) return;
    try {
        const [sysSnap, instSnap] = await Promise.all([
            getDocs(collection(db, 'system_doctor_consultation_templates')),
            getDocs(collection(db, `institutions/${state.establishmentId}/doctor_consultation_templates`))
        ]);

        const templates = [
            ...sysSnap.docs.map(d => ({ id: d.id, ...d.data(), _scope: 'system' })),
            ...instSnap.docs.map(d => ({ id: d.id, ...d.data(), _scope: d.data().scope || 'clinic' }))
        ];

        if (!templates.length) {
            Toast.info('Nenhum modelo de atendimento salvo ainda.');
            return;
        }

        const scopeLabel = { system: '🟣', clinic: '🔵', personal: '🟢' };
        const { value: chosen } = await Swal.fire({
            title: 'Modelos de Atendimento',
            input: 'select',
            inputOptions: Object.fromEntries(
                templates.map(t => [t.id, `${scopeLabel[t._scope] || '⚪'} ${t.name || t.id}`])
            ),
            inputPlaceholder: 'Selecione um modelo...',
            showCancelButton: true,
            confirmButtonText: 'Carregar',
            cancelButtonText: 'Cancelar'
        });
        if (!chosen) return;
        const tmpl = templates.find(t => t.id === chosen);
        if (!tmpl) return;

        const activeP = state.patients.find(p =>
            (p.status === 'em-atendimento' || p.status === 'em-retorno') && p.attendedBy === state.user.uid
        );
        const ctx = doctorTemplateEngine.buildContext(activeP || {}, activeP?.triageData || {});

        if (tmpl.subjective && window._soapEditors?.subjective) {
            window._soapEditors.subjective.replaceHTML(doctorTemplateEngine.resolve(tmpl.subjective, ctx));
        }
        if (tmpl.objective && window._soapEditors?.objective) {
            window._soapEditors.objective.replaceHTML(doctorTemplateEngine.resolve(tmpl.objective, ctx));
        }
        if (tmpl.urgencyItems?.length) {
            const resolved = tmpl.urgencyItems.map(i => {
                const raw = typeof i === 'string' ? i : (i.raw || i.text || '');
                if (/@\{[^}]+\}/.test(raw)) return doctorTemplateEngine.resolveUrgencyItem(raw, ctx);
                return typeof i === 'string' ? i : i;
            });
            window._urgencyItems = [...window._urgencyItems, ...resolved];
            window._renderUrgencyList();
        }
        saveDoctorDraft(window.selectedDoctorPatientId);
        Toast.success(`Modelo "${tmpl.name}" carregado!`);
    } catch (e) {
        console.error('Erro ao carregar modelos de atendimento:', e);
        Toast.error('Erro ao carregar modelos.');
    }
};

window.saveConsultationTemplate = async function () {
    if (!state.establishmentId) { Toast.info('Nenhuma instituição selecionada.'); return; }
    const subjEditor = window._soapEditors?.subjective;
    const objEditor = window._soapEditors?.objective;
    const assessment = document.getElementById('doctor_assessment')?.value?.trim() || '';

    const hasContent = !subjEditor?.isEmpty() || !objEditor?.isEmpty() || assessment;
    if (!hasContent) { Toast.info('Atendimento vazio. Preencha pelo menos um campo antes de salvar.'); return; }

    new SaveTemplateDialog({
        section: null,  // atendimento completo
        onConfirm: async (name, scope) => {
            try {
                await addDoc(collection(db, `institutions/${state.establishmentId}/doctor_consultation_templates`), {
                    name,
                    subjective: subjEditor?.getHTML() || '',
                    objective: objEditor?.getHTML() || '',
                    assessment,
                    cid10Diagnoses: window._cid10State?.diagnoses || [],
                    urgencyItems: window._urgencyItems || [],
                    scope,
                    createdBy: state.user?.uid || '',
                    institutionId: state.establishmentId,
                    usageCount: 0,
                    createdAt: serverTimestamp()
                });
                Toast.success(`Modelo "${name}" salvo!`);
            } catch (e) {
                console.error('[saveConsultationTemplate]', e);
                Toast.error('Erro ao salvar modelo de atendimento.');
            }
        }
    }).open();
};

/** Alias para o botão "💾 Salvar como Modelo" no cabeçalho SOAP. */
window.saveEncounterAsTemplate = function () {
    window.saveConsultationTemplate();
};

/** Salva os itens de urgência atuais como modelo reutilizável. */
window.saveUrgencyAsTemplate = async function () {
    if (!state.establishmentId) { Toast.info('Nenhuma instituição selecionada.'); return; }
    const items = window._urgencyItems || [];
    if (!items.length) { Toast.info('Nenhum item de urgência para salvar.'); return; }

    new SaveTemplateDialog({
        section: 'urgency',
        onConfirm: async (name, scope) => {
            try {
                await addDoc(collection(db, `institutions/${state.establishmentId}/urgency_presc_templates`), {
                    name, items, scope,
                    createdBy: state.user?.uid || '',
                    institutionId: state.establishmentId,
                    usageCount: 0,
                    createdAt: serverTimestamp()
                });
                Toast.success(`Modelo "${name}" salvo!`);
            } catch (e) {
                console.error('[saveUrgencyAsTemplate]', e);
                Toast.error('Erro ao salvar modelo de urgência.');
            }
        }
    }).open();
};

// ─── GESTÃO DE MODELOS E SNIPPETS ────────────────────────────────────────

/**
 * Abre o modal de administração de modelos e snippets.
 * Lazy-loaded: instanciado apenas na primeira chamada.
 * Visível apenas para admins/diretores (verificação feita no template doctor.js).
 */
/**
 * Abre o modal de gestão de ambientes / grafo de lotação.
 * Cria/edita/exclui hospital_locations, sempre corrigindo institution_id.
 * Visível apenas para admins (verificação feita no template settings.js).
 */
window.openLocationsAdmin = async function () {
    const { LocationsAdminModal } = await import('./ui/LocationsAdminModal.js');
    const modal = new LocationsAdminModal();
    await modal.open();
};

window.openTemplatesAdmin = async function (opts = {}) {
    if (!window._templatesAdminModal) {
        const { TemplatesAdminModal } = await import('./ui/TemplatesAdminModal.js');
        window._templatesAdminModal = new TemplatesAdminModal(state.user.uid);
    }
    window._templatesAdminModal.open(opts);
};

// ─── HELPERS ─────────────────────────────────────────────────────────────

/** Formata um Firestore Timestamp para exibição no fuso de Brasília */
function formatTimestampBR(firestoreTs, opts = {}) {
    if (!firestoreTs?.toDate) return '--';
    return firestoreTs.toDate().toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', ...opts });
}
window.formatTimestampBR = formatTimestampBR;

// ─── EXAMES LABORATORIAIS ─────────────────────────────────────────────────
window.openLabExamModal = function (patientId) {
    const patient = state.patients.find(p => p.id === patientId);
    if (!patient) { Toast.error('Paciente não encontrado.'); return; }

    if (!window._labExamModal) {
        import('./ui/LabExamModal.js')
            .then(({ LabExamModal }) => {
                window._labExamModal = new LabExamModal(state.user.uid);
                window._labExamModal.init().then(() => {
                    window._labExamModal.open(patient);
                    window._labExamModal.onSave = async (request) => {
                        try {
                            const updatedRequests = [...(patient.labRequests || []), request];
                            await updateDoc(doc(db, `institutions/${state.establishmentId}/patients`, patientId), {
                                labRequests: updatedRequests
                            });
                            Toast.success('Solicitação laboratorial salva!');
                            render();
                        } catch (e) {
                            console.error('Erro ao salvar labRequest:', e);
                            Toast.error('Erro ao salvar solicitação.');
                        }
                    };
                });
            })
            .catch(() => Toast.info('Módulo de exames laboratoriais em implementação. Em breve disponível.'));
        return;
    }

    window._labExamModal.open(patient);
    window._labExamModal.onSave = async (request) => {
        try {
            const updatedRequests = [...(patient.labRequests || []), request];
            await updateDoc(doc(db, `institutions/${state.establishmentId}/patients`, patientId), {
                labRequests: updatedRequests
            });
            Toast.success('Solicitação laboratorial salva!');
            render();
        } catch (e) {
            Toast.error('Erro ao salvar solicitação.');
        }
    };
};

window.editLabRequest = function (idx) {
    const activeP = state.patients.find(p => (p.status === 'em-atendimento' || p.status === 'em-retorno') && p.attendedBy === state.user.uid);
    if (!activeP || !activeP.labRequests) return;
    const reqToEdit = activeP.labRequests[idx];
    if (!reqToEdit) return;

    if (!window._labExamModal) {
        import('./ui/LabExamModal.js')
            .then(({ LabExamModal }) => {
                window._labExamModal = new LabExamModal(state.user.uid);
                window._labExamModal.init().then(() => {
                    window._labExamModal.open(activeP, reqToEdit);
                    window._labExamModal.onSave = async (request) => {
                        try {
                            const updatedRequests = [...activeP.labRequests];
                            updatedRequests[idx] = request;
                            await updateDoc(doc(db, `institutions/${state.establishmentId}/patients`, activeP.id), {
                                labRequests: updatedRequests
                            });
                            Toast.success('Solicitação laboratorial atualizada!');
                            render();
                        } catch (e) {
                            Toast.error('Erro ao atualizar solicitação.');
                        }
                    };
                });
            });
    } else {
        window._labExamModal.open(activeP, reqToEdit);
        window._labExamModal.onSave = async (request) => {
            try {
                const updatedRequests = [...activeP.labRequests];
                updatedRequests[idx] = request;
                await updateDoc(doc(db, `institutions/${state.establishmentId}/patients`, activeP.id), {
                    labRequests: updatedRequests
                });
                Toast.success('Solicitação laboratorial atualizada!');
                render();
            } catch (e) {
                Toast.error('Erro ao atualizar solicitação.');
            }
        };
    }
};

window.deleteLabRequest = async function (idx) {
    const activeP = state.patients.find(p => (p.status === 'em-atendimento' || p.status === 'em-retorno') && p.attendedBy === state.user.uid);
    if (!activeP) return;
    const updated = [...(activeP.labRequests || [])];
    updated.splice(idx, 1);
    try {
        await updateDoc(doc(db, `institutions/${state.establishmentId}/patients`, activeP.id), { labRequests: updated });
        Toast.success('Solicitação removida.');
        render();
    } catch (e) {
        Toast.error('Erro ao remover.');
    }
};

window.printLabRequest = function (idx) {
    const activeP = state.patients.find(p => (p.status === 'em-atendimento' || p.status === 'em-retorno') && p.attendedBy === state.user.uid);
    if (!activeP || !activeP.labRequests) return;
    const req = activeP.labRequests[idx];
    if (!req) return;

    Promise.all([import('./ui/LabExamView.js'), import('./ui/PrintUtils.js')])
        .then(([{ LabExamView }, { PrintUtils }]) => {
            const html = LabExamView.getPrintHTML(req, state.config || {}, state.user || {});
            PrintUtils.openPrintWindow(html);
        })
        .catch(() => Toast.info('Visualização de impressão em implementação.'));
};

window.openLabExamModal._importPath = './ui/LabExamModal.js';


window.setDoctorActiveTab = function (tabId) {
    // Persiste a aba ativa para sobreviver a re-renders do onSnapshot e reloads
    if (tabId) {
        state._doctorActiveTab = tabId;
        if (window.selectedDoctorPatientId) saveDoctorDraft(window.selectedDoctorPatientId);
    }
    // Hide all tab contents
    document.querySelectorAll('.doctor-tab-content').forEach(el => el.classList.add('hidden'));
    // Show selected tab content
    const activeContent = document.getElementById(`doctor-tab-${tabId}`);
    if (activeContent) activeContent.classList.remove('hidden');

    // Update tab button styles
    document.querySelectorAll('.doctor-tab').forEach(btn => {
        btn.classList.remove('bg-white', 'text-blue-600', 'border-b-2', 'border-blue-600');
        btn.classList.add('text-gray-500');
    });
    const activeBtn = document.querySelector(`.doctor-tab[data-tab="${tabId}"]`);
    if (activeBtn) {
        activeBtn.classList.remove('text-gray-500');
        activeBtn.classList.add('bg-white', 'text-blue-600', 'border-b-2', 'border-blue-600');
    }
};

window._consultationTimerInterval = null;
/**
 * Inicializa o campo de scanner QR do consultório médico.
 * Dispara processDoctorQRScan ao pressionar Enter no input.
 * Chamado após renderização da view doctor.
 */
window.initDoctorQRScanner = function () {
    const input = document.getElementById('doctor-qr-scan-input');
    if (!input) return;
    input.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
            e.preventDefault();
            window.processDoctorQRScan();
        }
    });
};

window.startConsultationTimer = function () {
    if (window._consultationTimerInterval) clearInterval(window._consultationTimerInterval);

    const activeP = state.patients.find(p => (p.status === 'em-atendimento' || p.status === 'em-retorno') && p.attendedBy === state.user.uid);
    if (!activeP || !activeP.callTimestamp) return;

    window._consultationTimerInterval = setInterval(() => {
        const timerEl = document.getElementById('doctor-consultation-timer');
        if (!timerEl) { clearInterval(window._consultationTimerInterval); return; }

        const startTime = activeP.callTimestamp?.seconds ? activeP.callTimestamp.seconds * 1000 : Date.now();
        const diff = Date.now() - startTime;
        if (diff > 0) {
            const mins = Math.floor(diff / 60000);
            const secs = Math.floor((diff % 60000) / 1000);
            const timeStr = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
            timerEl.textContent = timeStr;
            const stickyTimer = document.getElementById('doctor-sticky-timer');
            if (stickyTimer) stickyTimer.textContent = timeStr;
        }
    }, 1000);

    // IntersectionObserver: mostra/oculta a tarjeta persistente ao rolar
    const patientHeader = document.getElementById('doctor-patient-header');
    const stickyHeader = document.getElementById('doctor-sticky-header');
    const formContainer = document.getElementById('doctor-form-container');

    if (patientHeader && stickyHeader && formContainer) {
        if (window._doctorStickyObserver) window._doctorStickyObserver.disconnect();
        window._doctorStickyObserver = new IntersectionObserver(
            ([entry]) => { stickyHeader.classList.toggle('hidden', entry.isIntersecting); },
            { root: formContainer, threshold: 0 }
        );
        window._doctorStickyObserver.observe(patientHeader);
    }
};

// ─── REFERRAL TAB (Encaminhamento) GLOBAL FUNCTIONS ───────────────────────────

window._referralData = null;

window._setRefPriority = function (level, label) {
    if (!window._referralData) window._referralData = {};
    window._referralData.manchesterPriority = level;
    window._referralData.manchesterLabel = label;
    // Atualizar visual: selecionado = grande/colorido, demais = cinza/pequenos
    [1, 2, 3, 4, 5].forEach(n => {
        const btn = document.getElementById(`ref-man-btn-${n}`);
        if (!btn) return;
        if (n === level) {
            btn.classList.remove('scale-90', 'opacity-40', 'grayscale');
            btn.classList.add('scale-110', 'ring-2', 'ring-offset-2', 'ring-white');
        } else {
            btn.classList.remove('scale-110', 'ring-2', 'ring-offset-2', 'ring-white');
            btn.classList.add('scale-90', 'opacity-40', 'grayscale');
        }
    });
};

window._saveRefObsDraft = function () {
    const pid = window.selectedDoctorPatientId;
    if (!pid) return;
    const val = document.getElementById('ref-internal-obs')?.value || '';
    try { localStorage.setItem(`draft_ref_obs_${pid}`, val); } catch (_) { }
};

window._autosaveRefDraft = function () {
    if (window.selectedDoctorPatientId)
        saveDoctorDraft(window.selectedDoctorPatientId);
};

window._saveReferralData = function () {
    const get = id => document.getElementById(id)?.value?.trim() || '';
    const data = {
        manchesterPriority: window._referralData?.manchesterPriority || 4,
        manchesterLabel: window._referralData?.manchesterLabel || 'Verde',
        type: 'referencia',
        specialty: get('ref-specialty'),
        targetFacility: get('ref-target-facility'),
        justification: get('ref-justification'),
        internalObs: get('ref-internal-obs'),
    };
    window._referralData = data;
    // Persistir obs
    window._saveRefObsDraft();

    const indicator = document.getElementById('ref-saved-indicator');
    if (indicator) {
        indicator.classList.remove('hidden');
        setTimeout(() => indicator.classList.add('hidden'), 3000);
    }
    Toast.success('Dados de encaminhamento salvos! ✅');
};

window._copySoapToClipboard = function () {
    const subjEditor = window._soapEditors?.subjective;
    const objEditor = window._soapEditors?.objective;
    const assessment = document.getElementById('doctor_assessment')?.value || '';
    const diagnoses = (window._cid10State?.diagnoses || []).map(d => `${d.code} – ${d.name}`).join('\n');

    const text = [
        '=== SOAP ===',
        'S (Subjetivo):\n' + (subjEditor?.getText()?.trim() || '(vazio)'),
        'O (Objetivo):\n' + (objEditor?.getText()?.trim() || '(vazio)'),
        'A (Avaliação):\n' + (assessment.trim() || '(vazio)'),
        diagnoses ? 'CID-10:\n' + diagnoses : null,
    ].filter(Boolean).join('\n\n');

    navigator.clipboard.writeText(text)
        .then(() => Toast.success('SOAP copiado para a área de transferência! 📋'))
        .catch(() => Toast.error('Não foi possível copiar.'));
};

window._copyVitalsToClipboard = function (btn) {
    const d = btn.dataset;
    const lines = [
        '=== SINAIS VITAIS ===',
        d.pressao ? `PA: ${d.pressao}` : null,
        d.temp ? `Temp: ${d.temp} °C` : null,
        d.fc ? `FC: ${d.fc} bpm` : null,
        d.fr ? `FR: ${d.fr} irpm` : null,
        d.spo2 ? `SpO₂: ${d.spo2}%` : null,
        d.peso ? `Peso: ${d.peso} kg` : null,
        d.altura ? `Altura: ${d.altura} cm` : null,
        d.hgt ? `HGT: ${d.hgt} mg/dL` : null,
    ].filter(Boolean).join('\n');

    navigator.clipboard.writeText(lines)
        .then(() => Toast.success('Sinais vitais copiados! 📋'))
        .catch(() => Toast.error('Não foi possível copiar.'));
};

window._copyFullReferralToClipboard = function (btn) {
    const subjEditor = window._soapEditors?.subjective;
    const objEditor = window._soapEditors?.objective;
    const assessment = document.getElementById('doctor_assessment')?.value?.trim() || '';
    const diagnoses = (window._cid10State?.diagnoses || []).map(d => `${d.code} – ${d.name}`).join('\n');
    const d = btn.dataset;
    const priority = window._referralData?.manchesterLabel || '—';

    const vitals = [
        d.pressao ? `PA: ${d.pressao}` : null,
        d.temp ? `Temp: ${d.temp} °C` : null,
        d.fc ? `FC: ${d.fc} bpm` : null,
        d.fr ? `FR: ${d.fr} irpm` : null,
        d.spo2 ? `SpO₂: ${d.spo2}%` : null,
        d.peso ? `Peso: ${d.peso} kg` : null,
        d.altura ? `Altura: ${d.altura} cm` : null,
        d.hgt ? `HGT: ${d.hgt} mg/dL` : null,
    ].filter(Boolean).join(' | ');

    const text = [
        '=== ENCAMINHAMENTO MÉDICO ===',
        `Prioridade (Manchester): ${priority}`,
        `Especialidade: ${document.getElementById('ref-specialty')?.value || '—'}`,
        `Unidade destino: ${document.getElementById('ref-target-facility')?.value?.trim() || '—'}`,
        '',
        '--- SOAP ---',
        'S: ' + (subjEditor?.getText()?.trim() || '(vazio)'),
        'O: ' + (objEditor?.getText()?.trim() || '(vazio)'),
        'A: ' + (assessment || '(vazio)'),
        diagnoses ? 'CID-10: ' + diagnoses : null,
        '',
        '--- Sinais Vitais ---',
        vitals || '(não informados)',
        '',
        '--- Justificativa ---',
        document.getElementById('ref-justification')?.value?.trim() || '(não informada)',
    ].filter(s => s !== null).join('\n');

    navigator.clipboard.writeText(text)
        .then(() => Toast.success('Encaminhamento completo copiado! 📋'))
        .catch(() => Toast.error('Não foi possível copiar.'));
};

// ─────────────────────────────────────────────────────────────────────────────

window.finishDoctorConsultation = async function (patientId) {
    if (!patientId) return;

    const getVal = id => document.getElementById(id)?.value || '';

    // Read outcome selection
    const outcomeEl = document.querySelector('input[name="attendance-outcome"]:checked');
    const outcome = outcomeEl ? outcomeEl.value : 'alta-melhorada';
    const permDestEl = document.querySelector('input[name="permanencia-dest"]:checked');
    const permDest = permDestEl ? permDestEl.value : 'medicacao-observacao';

    const _outcomeConfirm = {
        'alta-melhorada': 'Finalizar atendimento com Alta Melhorada?',
        'evasao': 'Registrar evasão do paciente?',
        'alta-administrativa': 'Finalizar com Alta Administrativa?',
        'obito': '⚠️ Registrar óbito do paciente?',
        'transferencia': 'Finalizar com Transferência?',
        'atendimento-concluido': 'Finalizar como Atendimento Concluído?',
        'outro': 'Finalizar atendimento (Outro Motivo)?',
    };
    const confirmText = _outcomeConfirm[outcome] ||
        `Encaminhar paciente para ${permDest === 'exame-interno' ? 'Radiologia' : permDest === 'internamento' ? 'Internamento' : 'Medicação/Observação'}?`;

    showConfirmationModal(confirmText, async () => {
        window.isAttendanceFinalized = true;

        // Força gravação do rascunho médico no localStorage AGORA (síncrona),
        // antes de qualquer await. saveDoctorDraft usa getHTML() que lê o DOM do
        // Quill diretamente — nunca desatualizado. Garante que o fallback abaixo
        // encontre conteúdo mesmo que o debounce de 400 ms ainda não tenha disparado.
        saveDoctorDraft(patientId);

        // Resolve nome e CRM do médico ANTES do print/snapshot — reaproveitado tanto
        // na ficha impressa quanto no doctorNotes gravado no Firestore logo abaixo.
        const { doctorName: _dnName, doctorCRM: _dnCRM } = PrintUtils.resolveDoctorInfo(state.user);

        // Snapshot síncrono ANTES de qualquer await — editores Quill, CID10,
        // urgencyItems e condutas ainda vivos aqui. O finalize limpa tudo adiante,
        // e o print é async; sem snapshot, populateAndPrint leria globais zerados.
        // Inclui também nome/CRM do médico e o horário de alta: no momento do print
        // (disparado ANTES da escrita de doctorNotes/finishTimestamp no Firestore),
        // patient.doctorNotes ainda reflete o estado ANTERIOR ao atendimento atual —
        // sem este snapshot, a ficha sairia com médico/CRM/hora de alta em branco.
        const _preFinalizeSnap = (() => {
            try {
                const ed = window._soapEditors;
                // Usa _strip helper para extrair texto puro do HTML do DOM.
                const _strip = h => {
                    if (!h) return '';
                    const _t = document.createElement('div');
                    _t.innerHTML = h;
                    return (_t.innerText || _t.textContent || '').trim();
                };
                // getHTML() lê quill.root.innerHTML (DOM) — sempre atualizado.
                // getText() leria o Delta interno que pode estar desatualizado
                // se o editor foi recriado por um re-render e o debounce não
                // disparou ainda.
                let subjectiveText = _strip(ed?.subjective?.getHTML() || '');
                let objectiveText  = _strip(ed?.objective?.getHTML()  || '');

                // Fallback: localStorage (recém-atualizado pelo saveDoctorDraft acima).
                if (!subjectiveText || !objectiveText) {
                    try {
                        const _draftRaw = localStorage.getItem(
                            `draft_doctor_${state.establishmentId || 'x'}_${patientId}`
                        );
                        if (_draftRaw) {
                            const _draft = JSON.parse(_draftRaw);
                            if (!subjectiveText && _draft.subjective)
                                subjectiveText = _strip(_draft.subjective);
                            if (!objectiveText && _draft.objective)
                                objectiveText  = _strip(_draft.objective);
                        }
                    } catch (_) { /* silencioso — rascunho indisponível */ }
                }

                return {
                    subjectiveText,
                    objectiveText,
                    diagnoses: (window._cid10State?.diagnoses || []).slice(),
                    urgencyPrescriptions: (window._urgencyItems || []).slice(),
                    condutas: (window._condutas || []).slice(),
                    doctorName: _dnName || '',
                    doctorCRM: _dnCRM || '',
                    finishedAt: new Date(),
                };
            } catch (_) { return null; }
        })();

        // Prompt de Impressão da Ficha de Atendimento
        try {
            if (window.Swal) {
                const printAns = await window.Swal.fire({
                    title: 'Deseja Imprimir a Ficha?',
                    text: 'Você pode imprimir a Ficha de Atendimento agora para arquivar.',
                    icon: 'question',
                    showCancelButton: true,
                    confirmButtonText: '📄 Sim, imprimir',
                    cancelButtonText: 'Agora não',
                    reverseButtons: true
                });

                if (printAns.isConfirmed) {
                    handlePrintPatientSheetPro(patientId, { doctorSnapshot: _preFinalizeSnap });
                }
            } else {
                const wantsPrint = confirm("Deseja imprimir a Ficha de Atendimento agora?");
                if (wantsPrint) {
                    handlePrintPatientSheetPro(patientId, { doctorSnapshot: _preFinalizeSnap });
                }
            }
        } catch (e) {
            console.error('Erro no fluxo de impressão da ficha:', e);
        }

        const subjEditor = window._soapEditors?.subjective;
        const objEditor = window._soapEditors?.objective;
        // Helper: extrai texto puro do HTML do editor (DOM-based — nunca desatualizado)
        const _dnStrip = h => {
            if (!h) return '';
            const _t = document.createElement('div');
            _t.innerHTML = h;
            return (_t.innerText || _t.textContent || '').trim();
        };
        const _subjHTML = subjEditor?.getHTML() || '';
        const _objHTML  = objEditor?.getHTML()  || '';
        // Nome e CRM do médico já foram resolvidos acima (_dnName/_dnCRM), antes do
        // prompt de impressão, e reaproveitados aqui para o histórico no Firestore.
        const doctorNotes = {
            // Structured SOAP fields (rich HTML)
            subjective: _subjHTML,
            objective:  _objHTML,
            // Texto puro para relatórios/busca — usa getHTML()+strip (Delta pode estar desatualizado)
            subjectiveText: _dnStrip(_subjHTML),
            objectiveText:  _dnStrip(_objHTML),
            // Backward compat: concatenado para módulo de enfermagem/relatórios
            evolution: [_dnStrip(_subjHTML), _dnStrip(_objHTML)].filter(Boolean).join('\n\n') || getVal('doctor_evolution'),
            assessment: getVal('doctor_assessment'),
            cid: getVal('doctor_cid'),
            diagnosis: getVal('doctor_diagnosis'),
            diagnoses: window._cid10State?.diagnoses || [],
            urgencyPrescriptions: (window._urgencyItems || []).map(i => typeof i === 'string' ? { text: i } : i),
            condutas: window._condutas || [],
            templateVarsSnapshot: window._templateVarsSnapshots || [],
            // Identificação do médico — gravada no histórico para reimpressão
            attendedByName: state.userDisplayName || state.user?.displayName || _dnName || '',
            attendedByCRM:  _dnCRM || '',
            finishedAt: serverTimestamp(),
            timezone: 'America/Sao_Paulo'
        };

        const patient = state.patients.find(p => p.id === patientId);

        try {
            if (outcome === 'permanencia') {
                // Route patient based on permanência destination
                if (permDest === 'exame-interno') {
                    await StatusEngine.executeTransition(patientId, STATUS.AWAITING_RX_HOSPITALAR, state.user.uid, {
                        doctorNotes,
                        attendedBy: null,
                        doctorFinishTimestamp: serverTimestamp(),
                        previousLocation: 'consultorio',
                        outcome: 'permanencia',
                        permanenciaDest: permDest
                    });
                    Toast.success('Paciente encaminhado para Radiologia.');
                } else if (permDest === 'internamento') {
                    // Lê do draft em memória (prioridade) ou faz fallback para DOM (form ainda aberto)
                    if (!window._aihFinalized) window.collectAihFromDom?.();
                    const aihData = {
                        ...(window._aihDraft || {
                            carater: document.getElementById('aih-carater')?.value || 'urgencia',
                            clinica: document.getElementById('aih-clinica')?.value || 'clinica',
                            cidPrincipal: (document.getElementById('aih-cid-principal')?.value || '').toUpperCase(),
                            diagnosticoNome: document.getElementById('aih-diagnostico-nome')?.value || '',
                            cidSecundario: (document.getElementById('aih-cid-secundario')?.value || '').toUpperCase(),
                            diagSecundarioNome: document.getElementById('aih-diag-secundario-nome')?.value || '',
                            procCodigo: document.getElementById('aih-proc-codigo')?.value || '',
                            procNome: document.getElementById('aih-proc-nome')?.value || '',
                            justificativa: document.getElementById('aih-justificativa')?.value || '',
                            examesComp: document.getElementById('aih-exames-comp')?.value || '',
                        }),
                        emitidoEm: new Date().toISOString(),
                        emitidoPor: state.user?.uid,
                        faData: window._faDraft || null,
                    };
                    // Internamento: paciente vai para enfermagem aguardando confirmação da Regulação.
                    await StatusEngine.executeTransition(patientId, STATUS.IN_NURSING, state.user.uid, {
                        doctorNotes,
                        aihData,
                        attendedBy: null,
                        doctorFinishTimestamp: serverTimestamp(),
                        previousLocation: 'consultorio',
                        outcome: 'permanencia',
                        permanenciaDest: permDest,
                        nursingType: 'internamento',
                        awaitingRegulation: true
                    });
                    // Criar solicitação de internamento na Regulação
                    try {
                        await addDoc(collection(db, `institutions/${state.establishmentId}/regulation_requests`), {
                            patientId,
                            patientName: patient?.name || '',
                            patientCpf: patient?.cpf || '',
                            patientBirthdate: patient?.birthdate || '',
                            patientMotherName: patient?.motherName || patient?.mae || '',
                            patientCns: patient?.cns || '',
                            city: patient?.cidade || patient?.city || '',
                            uf: patient?.uf || '',
                            priority: 4,
                            priorityLabel: 'Verde',
                            type: 'internamento',
                            specialty: aihData.clinica || '',
                            targetFacility: '',
                            justification: aihData.justificativa || '',
                            internalObs: '',
                            cid: aihData.cidPrincipal || doctorNotes.cid || '',
                            diagnoses: doctorNotes.diagnoses || [],
                            aihData,
                            requestedAt: serverTimestamp(),
                            requestedBy: state.user?.uid,
                            requestedByName: state.user?.displayName || '',
                            status: 'pendente',
                            is_active: true,
                            history: [{ status: 'pendente', label: 'Pendente', action: 'criado', from: null, userId: state.user?.uid || '', userName: state.user?.displayName || '', ts: new Date().toISOString(), note: '' }],
                            doctorNotesSummary: {
                                assessment: doctorNotes.assessment || '',
                                subjectiveText: doctorNotes.subjectiveText || '',
                                objectiveText: doctorNotes.objectiveText || ''
                            }
                        });
                        Toast.warning('⚠️ Internamento enviado à Regulação — aguardando confirmação.');
                    } catch (regErr) {
                        console.error('Erro ao criar solicitação de internamento na regulação:', regErr);
                        Toast.warning('⚠️ Paciente encaminhado para internamento (Regulação offline).');
                    }
                } else if (permDest === 'medicacao') {
                    await StatusEngine.executeTransition(patientId, STATUS.IN_NURSING, state.user.uid, {
                        doctorNotes,
                        attendedBy: null,
                        doctorFinishTimestamp: serverTimestamp(),
                        previousLocation: 'consultorio',
                        outcome: 'permanencia',
                        permanenciaDest: permDest,
                        nursingType: 'medicacao'
                    });
                    Toast.success('Paciente encaminhado para Medicação.');
                } else {
                    // observacao (ou fallback legado medicacao-observacao)
                    await StatusEngine.executeTransition(patientId, STATUS.IN_NURSING, state.user.uid, {
                        doctorNotes,
                        attendedBy: null,
                        doctorFinishTimestamp: serverTimestamp(),
                        previousLocation: 'consultorio',
                        outcome: 'permanencia',
                        permanenciaDest: permDest,
                        nursingType: 'observacao'
                    });
                    Toast.success('Paciente encaminhado para Observação.');
                }
            } else {
                // Alta Melhorada ou Evasão — arquiva via engine (terminal)
                const finalStatus = outcome === 'evasao' ? STATUS.EVASION : STATUS.DISCHARGED;
                await StatusEngine.executeTransition(patientId, finalStatus, state.user.uid, {
                    receitas: window.savedPrescriptions,
                    atestados: window.savedCertificates,
                    hospitalPrescriptions: patient?.hospitalPrescriptions || [],
                    imagingRequests: patient?.imagingRequests || [],
                    doctorNotes: doctorNotes,
                    attendedBy: state.user.uid,
                    outcome: outcome,
                });
            }

            // ── Criar solicitação de regulação se médico preencheu a aba Encaminhamento ──
            const referralData = window._referralData;
            if (referralData) {
                try {
                    await addDoc(collection(db, `institutions/${state.establishmentId}/regulation_requests`), {
                        patientId,
                        patientName: patient?.name || '',
                        patientBirthdate: patient?.birthdate || '',
                        patientCpf: patient?.cpf || '',
                        patientMotherName: patient?.motherName || patient?.mae || '',
                        patientCns: patient?.cns || '',
                        city: patient?.cidade || patient?.city || '',
                        uf: patient?.uf || '',
                        priority: referralData.manchesterPriority || 4,
                        priorityLabel: referralData.manchesterLabel || 'Verde',
                        type: 'referencia',
                        specialty: referralData.specialty || '',
                        targetFacility: referralData.targetFacility || '',
                        justification: referralData.justification || '',
                        internalObs: referralData.internalObs || '',
                        cid: doctorNotes.cid || '',
                        diagnoses: doctorNotes.diagnoses || [],
                        requestedAt: serverTimestamp(),
                        requestedBy: state.user?.uid,
                        requestedByName: state.user?.displayName || '',
                        status: 'pendente',
                        is_active: true,
                        history: [{ status: 'pendente', label: 'Pendente', action: 'criado', from: null, userId: state.user?.uid || '', userName: state.user?.displayName || '', ts: new Date().toISOString(), note: '' }],
                        doctorNotesSummary: {
                            assessment: doctorNotes.assessment || '',
                            subjectiveText: doctorNotes.subjectiveText || '',
                            objectiveText: doctorNotes.objectiveText || ''
                        }
                    });
                    Toast.info('Solicitação de regulação criada.');
                } catch (regErr) {
                    console.error('Erro ao criar solicitação de regulação:', regErr);
                }
                window._referralData = null;
            }

            // care_timeline — FHIR Composition (SOAP note) event
            addTimelineEvent(state.establishmentId, patientId, 'soap_note', {
                subjective:  doctorNotes.subjectiveText || '',
                objective:   doctorNotes.objectiveText  || '',
                assessment:  doctorNotes.assessment     || '',
                plan:        (doctorNotes.urgencyPrescriptions || []).map(i => i.text || i).join('\n'),
                cid10:       doctorNotes.diagnoses?.map(d => ({ code: d.code || d.cid, display: d.display || d.name })) || [],
                condutas:    doctorNotes.condutas       || [],
                outcome,
            }, { sector: 'medico' });

            clearDoctorDraft(patientId);
            window.savedPrescriptions = [];
            window.savedCertificates = [];
            window.selectedDoctorPatientId = null;
            state.doctorQueueCollapsed = false;
            if (window._consultationTimerInterval) clearInterval(window._consultationTimerInterval);

            hideModal();
            render();
        } catch (error) {
            console.error("Erro ao finalizar atendimento:", error);
            Toast.error('Erro ao finalizar atendimento.');
        }
    });
};

// ─── GUIA DE REFERÊNCIA ───────────────────────────────────────────────────────

window.handlePrintGuia = async function (regReqId) {
    // Busca na cache local do módulo de regulação ou via Firestore
    const reqs = window._regGetRequests?.() || [];
    let req = reqs.find(r => r.id === regReqId);

    if (!req && state.establishmentId) {
        try {
            const { getDoc, doc: fsDoc } = await import(
                "https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js"
            );
            const snap = await getDoc(fsDoc(db, `institutions/${state.establishmentId}/regulation_requests`, regReqId));
            if (snap.exists()) req = { id: snap.id, ...snap.data() };
        } catch (e) {
            console.error('Erro ao buscar solicitação para guia:', e);
        }
    }

    if (!req) { Toast.error('Solicitação não encontrada.'); return; }

    const { doctorName, doctorCRM, doctorUF } = PrintUtils.resolveDoctorInfo(state.user);
    const ts = req.requestedAt?.toDate?.() ?? (req.requestedAt?.seconds ? new Date(req.requestedAt.seconds * 1000) : new Date());
    const dateStr = ts.toLocaleDateString('pt-BR');
    const timeStr = ts.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
    const instName = state.config?.nomeInstituicao || '';
    const instCnes = state.config?.cnes || '';
    const instCity = state.config?.cidade || '';
    const m = { 1: 'Vermelho – Imediato', 2: 'Laranja – Muito Urgente', 3: 'Amarelo – Urgente', 4: 'Verde – Pouco Urgente', 5: 'Azul – Não Urgente' };
    const priorityStr = m[req.priority] || 'Verde – Pouco Urgente';

    const html = `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="UTF-8">
<title>Guia de Referência</title>
<style>
  body { font-family: Arial, sans-serif; font-size: 12px; margin: 20px; color: #111; }
  h1 { font-size: 16px; margin: 0; }
  .header { display: flex; justify-content: space-between; border-bottom: 2px solid #333; padding-bottom: 8px; margin-bottom: 12px; }
  .section { margin-bottom: 12px; }
  .section h2 { font-size: 11px; text-transform: uppercase; color: #555; border-bottom: 1px solid #ccc; margin-bottom: 6px; }
  .grid2 { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; }
  .field label { font-size: 10px; color: #777; text-transform: uppercase; display: block; }
  .field span { font-weight: bold; }
  .justif { white-space: pre-wrap; background: #f9f9f9; border: 1px solid #ccc; padding: 8px; border-radius: 4px; font-size: 11px; }
  .priority { display: inline-block; padding: 4px 10px; border-radius: 12px; font-weight: bold; font-size: 11px;
    background: ${['', '#dc2626', '#f97316', '#facc15', '#22c55e', '#3b82f6'][req.priority] || '#22c55e'};
    color: ${req.priority === 3 ? '#111' : '#fff'}; }
  .footer { margin-top: 24px; border-top: 1px solid #ccc; padding-top: 8px; font-size: 10px; color: #777; }
  @media print { body { margin: 10mm; } }
</style>
</head>
<body>
<div class="header">
  <div>
    <h1>GUIA DE REFERÊNCIA / ENCAMINHAMENTO</h1>
    <div>${instName}${instCnes ? ' · CNES ' + instCnes : ''}${instCity ? ' · ' + instCity : ''}</div>
  </div>
  <div style="text-align:right">
    <div><strong>Data:</strong> ${dateStr} às ${timeStr}</div>
    <div><strong>Nº Ref:</strong> ${req.id.substring(0, 8).toUpperCase()}</div>
  </div>
</div>

<div class="section">
  <h2>Paciente</h2>
  <div class="grid2">
    <div class="field"><label>Nome</label><span>${req.patientName || '-'}</span></div>
    <div class="field"><label>CPF</label><span>${req.patientCpf || '-'}</span></div>
    <div class="field"><label>Data de Nascimento</label><span>${req.patientBirthdate || '-'}</span></div>
    <div class="field"><label>CID-10</label><span>${req.cid || '-'}</span></div>
  </div>
</div>

<div class="section">
  <h2>Encaminhamento</h2>
  <div class="grid2">
    <div class="field"><label>Especialidade / Serviço</label><span>${req.specialty || '-'}</span></div>
    <div class="field"><label>Unidade Destino</label><span>${req.targetFacility || '-'}</span></div>
    <div class="field"><label>Prioridade (Manchester)</label><span class="priority">${priorityStr}</span></div>
    <div class="field"><label>Solicitante</label><span>${req.requestedByName || doctorName}</span></div>
  </div>
</div>

${req.justification ? `
<div class="section">
  <h2>Justificativa Clínica</h2>
  <div class="justif">${req.justification}</div>
</div>` : ''}

${req.doctorNotesSummary?.assessment ? `
<div class="section">
  <h2>Avaliação / Conduta</h2>
  <div class="justif">${req.doctorNotesSummary.assessment}</div>
</div>` : ''}

<div class="footer">
  Médico Solicitante: ${doctorName}${doctorCRM ? ' · CRM-' + doctorUF + ' ' + doctorCRM : ''} &nbsp;|&nbsp;
  Documento gerado em ${dateStr} às ${timeStr}
</div>
</body>
</html>`;

    const w = window.open('', '_blank', 'width=800,height=700');
    if (!w) { Toast.error('Bloqueio de popup. Permita popups para imprimir.'); return; }
    w.document.write(html);
    w.document.close();
    w.onload = () => setTimeout(() => { w.focus(); w.print(); }, 300);
};

// ─── INPATIENT MODULE GLOBAL FUNCTIONS ───────────────────────────
window.openAdmissionModal = function (patientId = '', bedId = '') {
    const modal = document.getElementById('inpatient-admission-modal');
    if (!modal) return;
    modal.classList.remove('hidden');

    // Auto-select patient if ID provided
    const select = document.getElementById('adm-patient-id');
    if (select && patientId) select.value = patientId;
    else if (select) select.value = '';

    // Auto-select bed if ID provided
    const bedSelect = document.getElementById('adm-bed-id');
    if (bedSelect && bedId) bedSelect.value = bedId;
    else if (bedSelect) bedSelect.value = '';

    // Reset other fields
    document.getElementById('adm-cid').value = '';
    document.getElementById('adm-type').value = 'Clinico';
    document.getElementById('adm-doctor').value = state.userTitle + state.userDisplayName;
};

window.inpatientDropBed = async function (event, newBedId) {
    const admId = event.dataTransfer.getData('text/plain');
    if (!admId) return;

    try {
        const oldAdm = state.activeInpatients.find(a => a.id === admId);
        if (!oldAdm) return;

        const oldBedId = oldAdm.bed;
        if (oldBedId === newBedId) return; // Dropped on same bed

        // Update bed in internamentos_ativos
        await updateDoc(doc(db, `institutions/${state.establishmentId}/internamentos_ativos`, admId), {
            bed: newBedId,
            lastBedTransfer: serverTimestamp()
        });

        // Add old bed to dirty queue
        const dirtyBeds = state.config?.dirtyBeds || [];
        if (!dirtyBeds.includes(oldBedId)) {
            await setDoc(doc(db, `institutions/${state.establishmentId}/configurations/main`), {
                dirtyBeds: arrayUnion(oldBedId)
            }, { merge: true });
        }

        Toast.success(`Paciente transferido para o Leito ${newBedId}`);
    } catch (error) {
        console.error("Erro na transferência de leito:", error);
        Toast.error("Erro ao transferir leito.");
    }
};

window.startBedCleaning = async function (bedId) {
    try {
        // Pseudo-QR logic: normally we'd open a camera here.
        const code = prompt(`Escaneie o QR Code do Leito ${bedId} (ou digite 'OK' para simular):`);
        if (!code) return; // cancelled

        await setDoc(doc(db, `institutions/${state.establishmentId}/configurations/main`), {
            dirtyBeds: arrayRemove(bedId),
            cleaningBeds: arrayUnion(bedId)
        }, { merge: true });

        Toast.success(`Limpeza iniciada no Leito ${bedId}.`);
    } catch (error) {
        console.error("Erro ao iniciar limpeza:", error);
        Toast.error("Erro ao iniciar limpeza.");
    }
};

window.finishBedCleaning = async function (bedId) {
    try {
        await setDoc(doc(db, `institutions/${state.establishmentId}/configurations/main`), {
            cleaningBeds: arrayRemove(bedId)
        }, { merge: true });
        Toast.success(`Leito ${bedId} liberado com sucesso.`);
    } catch (e) {
        Toast.error("Erro ao liberar leito.");
    }
};

window.openPatientChart = function (patientId) {
    if (!patientId || !state.establishmentId) return;

    const adm  = state.activeInpatients?.find(a => a.patientId === patientId);
    const name = adm?.patientName || patientId;

    // Build modal shell
    let modal = document.getElementById('patient-chart-modal');
    if (!modal) {
        modal = document.createElement('div');
        modal.id = 'patient-chart-modal';
        document.body.appendChild(modal);
    }

    modal.innerHTML = `
        <div class="fixed inset-0 z-[9990] flex items-center justify-center bg-black/50 p-4">
            <div class="bg-white rounded-2xl shadow-2xl w-full max-w-2xl flex flex-col overflow-hidden" style="max-height:90vh;">
                <div class="flex items-center justify-between px-6 py-4 border-b border-gray-200 flex-shrink-0">
                    <div>
                        <h2 class="text-base font-bold text-gray-800">📋 Prontuário — ${name}</h2>
                        <p class="text-xs text-gray-400 mt-0.5">Linha do tempo clínica — Enfermaria</p>
                    </div>
                    <button id="chart-modal-close" class="text-gray-400 hover:text-gray-600 text-2xl font-bold">×</button>
                </div>
                <div id="care-timeline-inpatient"
                     class="flex-1 overflow-hidden"
                     data-care-timeline
                     data-sector="enfermaria"
                     data-patient-id="${patientId}"
                     data-inst-id="${state.establishmentId}"></div>
            </div>
        </div>`;

    modal.querySelector('#chart-modal-close')?.addEventListener('click', () => {
        const existing = _careTimelineInstances.get('care-timeline-inpatient');
        if (existing) { existing.instance.unmount(); _careTimelineInstances.delete('care-timeline-inpatient'); }
        modal.innerHTML = '';
    });

    // Mount timeline immediately
    setTimeout(_mountCareTimelines, 0);
};

window.openDischargeModal = function (admId) {
    const adm = state.activeInpatients.find(a => a.id === admId);
    if (!adm) return;

    showConfirmationModal(`Tem certeza que deseja dar ALTA/TRANSFERÊNCIA para o paciente ${adm.patientName}? O Leito ${adm.bed} será enviado para higienização e a conta fechada.`, async () => {
        try {
            await deleteDoc(doc(db, `institutions/${state.establishmentId}/internamentos_ativos`, admId));

            await setDoc(doc(db, `institutions/${state.establishmentId}/configurations/main`), {
                dirtyBeds: arrayUnion(adm.bed)
            }, { merge: true });

            if (adm.patientId) {
                await StatusEngine.executeTransition(adm.patientId, STATUS.DISCHARGED_INPATIENT, state.user.uid, {});
            }

            // Optional: update internamentos_historico status
            if (adm.mirrorId) {
                await updateDoc(doc(db, `institutions/${state.establishmentId}/internamentos_historico`, adm.mirrorId), {
                    billing_status: 'pronto-para-faturamento',
                    dischargeDate: serverTimestamp()
                });
            }

            Toast.success('Alta registrada com sucesso.');
        } catch (e) {
            console.error("Erro na alta:", e);
            Toast.error('Erro ao processar alta.');
        } finally {
            hideModal();
        }
    });
};

window.inpatientBatchDischarge = async function () {
    const selected = [...(window._inpatientSelected || [])];
    if (selected.length === 0) return;

    showConfirmationModal(
        `Confirmar encerramento (alta) de ${selected.length} paciente${selected.length > 1 ? 's' : ''} selecionado${selected.length > 1 ? 's' : ''}? Os leitos serão enviados para higienização e as contas fechadas.`,
        async () => {
            let successCount = 0;
            let errorCount = 0;

            for (const admId of selected) {
                const adm = state.activeInpatients.find(a => a.id === admId);
                if (!adm) continue;
                try {
                    await deleteDoc(doc(db, `institutions/${state.establishmentId}/internamentos_ativos`, admId));

                    await setDoc(doc(db, `institutions/${state.establishmentId}/configurations/main`), {
                        dirtyBeds: arrayUnion(adm.bed)
                    }, { merge: true });

                    if (adm.patientId) {
                        await StatusEngine.executeTransition(adm.patientId, STATUS.DISCHARGED_INPATIENT, state.user.uid, {});
                    }

                    if (adm.mirrorId) {
                        await updateDoc(doc(db, `institutions/${state.establishmentId}/internamentos_historico`, adm.mirrorId), {
                            billing_status: 'pronto-para-faturamento',
                            dischargeDate: serverTimestamp()
                        });
                    }

                    successCount++;
                } catch (e) {
                    console.error(`Erro na alta em lote para ${admId}:`, e);
                    errorCount++;
                }
            }

            window._inpatientSelected = new Set();
            window._inpatientSelMode = false;

            if (errorCount > 0) {
                Toast.warning(`${successCount} alta(s) registrada(s) com sucesso. ${errorCount} com erro.`);
            } else {
                Toast.success(`${successCount} alta${successCount > 1 ? 's' : ''} registrada${successCount > 1 ? 's' : ''} com sucesso.`);
            }
            hideModal();
        }
    );
};

// ============================================
// SAME / ARQUIVO MÉDICO E FARMÁCIA FUNÇÕES
// ============================================

async function handleSearchSAME() {
    if (!state.establishmentId) return;
    const input = document.getElementById('same-search-input');
    const container = document.getElementById('same-results');
    const term = input?.value.trim();

    if (!term || term.length < 2) {
        Toast.error('Digite ao menos 2 caracteres para buscar.');
        return;
    }

    container.innerHTML = `<div class="p-6 text-center text-slate-400"><i data-lucide="loader-2" class="w-6 h-6 animate-spin inline-block mb-2"></i><br>Buscando...</div>`;
    if (window.lucide) window.lucide.createIcons();

    try {
        const snap = await getDocs(collection(db, `institutions/${state.establishmentId}/permanent_records`));
        const all = snap.docs.map(d => ({ id: d.id, ...d.data() }));

        const termLower = term.toLowerCase();
        const results = all.filter(p => {
            return (p.nomeCompleto || '').toLowerCase().includes(termLower)
                || (p.prontuario || '').includes(term)
                || (p.cpf || '').replace(/\D/g, '').includes(term.replace(/\D/g, ''))
                || (p.cns || '').replace(/\D/g, '').includes(term.replace(/\D/g, ''));
        });

        if (results.length === 0) {
            container.innerHTML = `<div class="p-8 text-center text-slate-500"><i data-lucide="search-x" class="w-10 h-10 mb-3 opacity-30 inline-block"></i><p>Nenhum paciente encontrado para "<strong class="text-gray-800 font-bold">${term}</strong>".</p></div>`;
        } else {
            container.innerHTML = results.map(p => `
                <div class="flex items-center justify-between p-4 bg-white border border-gray-200 rounded-xl hover:border-amber-400 transition shadow-sm mb-3">
                    <div class="flex items-center gap-4">
                        <div class="w-10 h-10 bg-amber-100 text-amber-600 rounded-lg flex items-center justify-center font-bold text-sm">
                            ${(p.nomeCompleto || 'P')[0].toUpperCase()}
                        </div>
                        <div>
                            <p class="text-gray-900 font-bold">${p.nomeCompleto || 'Sem nome'}</p>
                            <p class="text-xs text-gray-500">Prontuário: ${p.prontuario || '-'} · CPF: ${p.cpf || '-'} · CNS: ${p.cns || '-'}</p>
                        </div>
                    </div>
                    <button data-action="view-patient-same" data-id="${p.id}" class="px-4 py-2 bg-gray-50 hover:bg-amber-50 text-amber-700 rounded-lg transition text-sm font-semibold border border-gray-200">
                        Ver Prontuário
                    </button>
                </div>
            `).join('');
        }
    } catch (err) {
        console.error(err);
        container.innerHTML = `<div class="p-6 text-center text-red-500">Erro ao buscar: ${err.message}</div>`;
    }
    if (window.lucide) window.lucide.createIcons();
}

// ─────────────────────────────────────────────────────────────────────────────
// DRAFT SYSTEM — localStorage auto-save for Doctor, Triage, Nursing panels
// ─────────────────────────────────────────────────────────────────────────────

function _doctorDraftKey(patientId) { return `draft_doctor_${state.establishmentId || 'x'}_${patientId}`; }
function _triageDraftKey(patientId) { return `draft_triage_${state.establishmentId || 'x'}_${patientId}`; }
function _nursEvolDraftKey(patientId) { return `draft_nurs_evol_${state.establishmentId || 'x'}_${patientId}`; }
function _nursVitalsDraftKey(patientId) { return `draft_nurs_vitals_${state.establishmentId || 'x'}_${patientId}`; }

function saveDoctorDraft(patientId) {
    // Fallback: se selectedDoctorPatientId for null (ex: reload de página), busca o paciente ativo
    const resolvedId = patientId
        || state.patients?.find(p =>
            (p.status === 'em-atendimento' || p.status === 'em-retorno') &&
            p.attendedBy === state.user?.uid
        )?.id;
    if (!resolvedId) return;
    const subjEditor = window._soapEditors?.subjective;
    const objEditor = window._soapEditors?.objective;
    const d = {
        subjective: subjEditor?.getHTML() || '',
        objective: objEditor?.getHTML() || '',
        assessment: document.getElementById('doctor_assessment')?.value || '',
        cursorAssessment: (() => { const el = document.getElementById('doctor_assessment'); return el ? { ss: el.selectionStart, se: el.selectionEnd } : null; })(),
        cid10Diagnoses: window._cid10State?.diagnoses || [],
        urgencyItems: window._urgencyItems || [],
        condutas: window._condutas || [],
        aihData: window._aihDraft || null,
        aihFinalized: window._aihFinalized || false,
        faData: window._faDraft || null,
        faFinalized: window._faFinalized || false,
        referralData: (() => {
            const r = window._referralData;
            if (!r) return null;
            return {
                manchesterPriority: r.manchesterPriority ?? 4,
                manchesterLabel: r.manchesterLabel ?? 'Verde',
                specialty: document.getElementById('ref-specialty')?.value || '',
                targetFacility: document.getElementById('ref-target-facility')?.value || '',
                justification: document.getElementById('ref-justification')?.value || '',
            };
        })(),
        outcome: document.querySelector('input[name="attendance-outcome"]:checked')?.value || 'permanencia',
        permDest: document.querySelector('input[name="permanencia-dest"]:checked')?.value || 'medicacao',
        activeTab: state._doctorActiveTab || 'prescriptions',
        selections: {
            subjective: subjEditor?.getSelection() || null,
            objective: objEditor?.getSelection() || null,
        },
        scrollQueue: document.getElementById('doctor-queue-scroll')?.scrollTop || 0,
        scrollForm: document.getElementById('doctor-form-container')?.scrollTop || 0,
        _version: 4
    };
    try { localStorage.setItem(_doctorDraftKey(resolvedId), JSON.stringify(d)); } catch (_) { }
}

function loadDoctorDraft(patientId) {
    if (!patientId) return;
    try {
        const raw = localStorage.getItem(_doctorDraftKey(patientId));
        if (!raw) return;
        const d = JSON.parse(raw);
        // Urgency items and CID state are restored directly
        if (d.urgencyItems?.length) {
            window._urgencyItems = d.urgencyItems;
            window._renderUrgencyList?.();
        }
        if (d.condutas?.length) {
            window._condutas = d.condutas;
            window._renderCondutas?.();
        }
        if (d.cid10Diagnoses?.length && window._cid10State) {
            window._cid10State.diagnoses = d.cid10Diagnoses;
        }
        // Restaurar AIH
        if (d.aihData) {
            window._aihDraft = d.aihData;
            window._aihFinalized = d.aihFinalized || false;
            const setA = (id, val) => { const e = document.getElementById(id); if (e) e.value = val || ''; };
            setA('aih-carater', d.aihData.carater);
            setA('aih-clinica', d.aihData.clinica);
            setA('aih-cid-principal', d.aihData.cidPrincipal);
            setA('aih-diagnostico-nome', d.aihData.diagnosticoNome);
            setA('aih-cid-secundario', d.aihData.cidSecundario);
            setA('aih-diag-secundario-nome', d.aihData.diagSecundarioNome);
            setA('aih-proc-codigo', d.aihData.procCodigo);
            setA('aih-proc-nome', d.aihData.procNome);
            setA('aih-justificativa', d.aihData.justificativa);
            setA('aih-exames-comp', d.aihData.examesComp);
            setA('aih-sinais-sintomas', d.aihData.sinaisSintomas);
            setA('aih-doc-nome', d.aihData.doctorName);
            setA('aih-doc-crm', d.aihData.doctorCrm);
            setA('aih-doc-uf', d.aihData.doctorUf);
            // Restaurar documento com máscara
            const _ldTipo = d.aihData.doctorTipoDoc || 'CNS';
            window._setAihDocTipo?.(_ldTipo);
            const _ldDocEl = document.getElementById('aih-doc-documento');
            if (_ldDocEl && d.aihData.doctorDocumento) {
                _ldDocEl.value = d.aihData.doctorDocumento;
                window._applyDocMask?.(_ldDocEl, _ldTipo);
            }
            // Estabelecimento
            setA('aih-estab-solicitante', d.aihData.estabSolicitante);
            setA('aih-cnes-solicitante', d.aihData.cnesSolicitante);
            setA('aih-estab-executante', d.aihData.estabExecutante);
            setA('aih-cnes-executante', d.aihData.cnesExecutante);
            // Paciente: agora read-only (exibido via template do _fa), sem inputs para restaurar
            // Sincronizar contadores de caracteres
            const _syncCount = (fieldId, countId, max) => {
                const el = document.getElementById(fieldId);
                const ct = document.getElementById(countId);
                if (el && ct) ct.textContent = el.value.length + '/' + max;
            };
            _syncCount('aih-sinais-sintomas', 'aih-sinais-count', 700);
            _syncCount('aih-justificativa', 'aih-just-count', 350);
            _syncCount('aih-exames-comp', 'aih-exam-count', 270);
            // Atualizar visibilidade dos botões × nos campos AIH
            ['aih-sinais-sintomas', 'aih-justificativa', 'aih-exames-comp',
                'aih-diagnostico-nome', 'aih-cid-principal', 'aih-cid-secundario',
                'aih-proc-codigo', 'aih-proc-nome', 'aih-doc-nome', 'aih-doc-crm'].forEach(id => {
                    const el = document.getElementById(id);
                    if (el) el.dispatchEvent(new Event('input', { bubbles: true }));
                });
            if (d.aihFinalized) { setTimeout(() => window.finalizeAih?.(), 50); }
        }
        // Restaurar Folha de Admissão
        if (d.faData) {
            window._faDraft = d.faData;
            window._faFinalized = d.faFinalized || false;
            const setF = (id, val) => { const e = document.getElementById(id); if (e) e.value = val || ''; };
            setF('fa-motivo', d.faData.motivo);
            setF('fa-hda', d.faData.hda);
            setF('fa-comorbidades', d.faData.comorbidades);
            setF('fa-antecedentes', d.faData.antecedentes);
            setF('fa-medicamentos', d.faData.medicamentos);
            setF('fa-alergias', d.faData.alergias);
            setF('fa-exame-fisico', d.faData.exameFisico);
            setF('fa-hipoteses', d.faData.hipoteses);
            // Dados do paciente da FA
            setF('fa-pac-nome', d.faData.pacNome);
            setF('fa-pac-prontuario', d.faData.pacProntuario);
            setF('fa-pac-cpf', d.faData.pacCpf);
            setF('fa-pac-cns', d.faData.pacCns);
            setF('fa-pac-nascimento', d.faData.pacNascimento);
            const _faSexoEl = document.getElementById('fa-pac-sexo');
            if (_faSexoEl && d.faData.pacSexo) _faSexoEl.value = d.faData.pacSexo;
            setF('fa-pac-raca', d.faData.pacRaca);
            setF('fa-pac-mae', d.faData.pacMae);
            setF('fa-pac-pai', d.faData.pacPai);
            setF('fa-pac-logradouro', d.faData.pacLogradouro);
            setF('fa-pac-numero', d.faData.pacNumero);
            setF('fa-pac-complemento', d.faData.pacComplemento);
            setF('fa-pac-bairro', d.faData.pacBairro);
            setF('fa-pac-municipio', d.faData.pacMunicipio);
            setF('fa-pac-uf', d.faData.pacUf);
            setF('fa-pac-ibge', d.faData.pacIbge);
            setF('fa-pac-cep', d.faData.pacCep);
            setF('fa-pac-tel1', d.faData.pacTel1);
            setF('fa-pac-tel2', d.faData.pacTel2);
            setF('fa-pac-responsavel', d.faData.pacResponsavel);
            setF('fa-pac-responsavel-tel', d.faData.pacResponsavelTel);
            if (d.faFinalized) { setTimeout(() => window.finalizeFolhaAdmissao?.(), 100); }
        } else {
            // Sem draft FA: pré-preencher campos de identificação do cadastro do paciente
            const _prePat = state.patients?.find(p => p.id === patientId);
            if (_prePat) {
                const sf = (id, val) => { const e = document.getElementById(id); if (e && !e.value && val) e.value = val; };
                sf('fa-pac-nome', _prePat.nomeCompleto || _prePat.name);
                sf('fa-pac-prontuario', _prePat.prontuario);
                sf('fa-pac-cpf', _prePat.cpf);
                sf('fa-pac-cns', _prePat.cns);
                sf('fa-pac-nascimento', _prePat.dataNascimento
                    ? (Helpers?.formatBirthdateString?.(_prePat.dataNascimento) || _prePat.dataNascimento) : '');
                const _faSexEl = document.getElementById('fa-pac-sexo');
                if (_faSexEl && !_faSexEl.value && _prePat.sexo) _faSexEl.value = _prePat.sexo;
                sf('fa-pac-raca', _prePat.racaCor || _prePat.raca_cor);
                sf('fa-pac-mae', _prePat.nomeMae);
                sf('fa-pac-logradouro', _prePat.logradouro);
                sf('fa-pac-numero', _prePat.semNumero ? 'S/N' : _prePat.numero);
                sf('fa-pac-complemento', _prePat.complemento);
                sf('fa-pac-bairro', _prePat.bairro);
                sf('fa-pac-municipio', _prePat.cidade);
                sf('fa-pac-uf', _prePat.uf);
                sf('fa-pac-ibge', _prePat.ibge);
                sf('fa-pac-cep', (_prePat.cep || '').replace(/\D/g, '').replace(/^(\d{5})(\d{3})$/, '$1-$2'));
                sf('fa-pac-tel1', _prePat.tel1 || _prePat.telefone);
                sf('fa-pac-tel2', _prePat.tel2);
                sf('fa-pac-responsavel', _prePat.responsavelNome);
            }
        }
        // Restaurar desfecho
        const outcome = d.outcome || 'permanencia';
        const permDest = d.permDest || 'medicacao';
        const outEl = document.querySelector(`input[name="attendance-outcome"][value="${outcome}"]`);
        if (outEl) {
            outEl.checked = true;
            const permOpts = document.getElementById('permanencia-options');
            if (permOpts) permOpts.classList.toggle('hidden', outcome !== 'permanencia');
        }
        const permEl = document.querySelector(`input[name="permanencia-dest"][value="${permDest}"]`);
        if (permEl) {
            permEl.checked = true;
            const aihFields = document.getElementById('aih-fields');
            // AIH só visível se internamento E ficha de admissão já foi salva
            if (aihFields) aihFields.classList.toggle('hidden', permDest !== 'internamento' || !(d.faFinalized));
        }
        // Restaurar aba ativa
        if (d.activeTab) {
            setTimeout(() => window.setDoctorActiveTab?.(d.activeTab), 0);
        }
        // Restaurar cursor Quill (subjective / objective)
        if (d.selections?.subjective) {
            setTimeout(() => {
                try { window._soapEditors?.subjective?.setSelection(d.selections.subjective); } catch (_) { }
            }, 150);
        }
        if (d.selections?.objective) {
            setTimeout(() => {
                try { window._soapEditors?.objective?.setSelection(d.selections.objective); } catch (_) { }
            }, 150);
        }
        // Restaurar cursor do textarea de avaliação/conduta
        if (d.cursorAssessment) {
            setTimeout(() => {
                const el = document.getElementById('doctor_assessment');
                if (el) { try { el.setSelectionRange(d.cursorAssessment.ss, d.cursorAssessment.se); } catch (_) { } }
            }, 150);
        }
        // Restaurar dados de encaminhamento
        if (d.referralData) {
            window._referralData = { ...d.referralData };
            setTimeout(() => {
                window._setRefPriority?.(d.referralData.manchesterPriority, d.referralData.manchesterLabel);
                const setR = (id, val) => { const e = document.getElementById(id); if (e && val) e.value = val; };
                setR('ref-specialty', d.referralData.specialty);
                setR('ref-target-facility', d.referralData.targetFacility);
                setR('ref-justification', d.referralData.justification);
            }, 0);
        }
        // Restaurar scroll dos painéis
        if (d.scrollQueue) {
            setTimeout(() => {
                const el = document.getElementById('doctor-queue-scroll');
                if (el) el.scrollTop = d.scrollQueue;
            }, 200);
        }
        if (d.scrollForm) {
            setTimeout(() => {
                const el = document.getElementById('doctor-form-container');
                if (el) el.scrollTop = d.scrollForm;
            }, 200);
        }
        const hasContent = d.subjective || d.objective || d.assessment || d.aihData;
        if (hasContent && window._draftToastShownFor !== patientId) {
            window._draftToastShownFor = patientId;
            Toast.info('📋 Rascunho médico recuperado.');
        }
    } catch (_) { }
}

function clearDoctorDraft(patientId) {
    if (!patientId) return;
    try { localStorage.removeItem(_doctorDraftKey(patientId)); } catch (_) { }
}

function saveTriageDraft(patientId, data) {
    if (!patientId || !data) return;
    try { localStorage.setItem(_triageDraftKey(patientId), JSON.stringify(data)); } catch (_) { }
}

function clearTriageDraft(patientId) {
    if (!patientId) return;
    try { localStorage.removeItem(_triageDraftKey(patientId)); } catch (_) { }
}

function saveNursEvolDraft(patientId) {
    if (!patientId) return;
    const el = document.getElementById('timeline-new-evolution');
    const d = { value: el?.value || '', ss: el?.selectionStart ?? 0, se: el?.selectionEnd ?? 0 };
    try { localStorage.setItem(_nursEvolDraftKey(patientId), JSON.stringify(d)); } catch (_) { }
}

function loadNursEvolDraft(patientId) {
    if (!patientId) return;
    try {
        const raw = localStorage.getItem(_nursEvolDraftKey(patientId));
        if (!raw) return;
        const el = document.getElementById('timeline-new-evolution');
        if (!el) return;
        // Suporta tanto o formato novo {value,ss,se} quanto o legado (string plana)
        let d;
        try { d = JSON.parse(raw); } catch (_) { d = { value: raw, ss: 0, se: 0 }; }
        const val = typeof d === 'string' ? d : (d.value || '');
        el.value = val;
        if (val && typeof d === 'object' && d.ss != null) {
            setTimeout(() => { try { el.setSelectionRange(d.ss, d.se); } catch (_) { } }, 150);
        }
    } catch (_) { }
}

function clearNursEvolDraft(patientId) {
    if (!patientId) return;
    try { localStorage.removeItem(_nursEvolDraftKey(patientId)); } catch (_) { }
}

function saveNursVitalsDraft(patientId) {
    if (!patientId) return;
    const get = id => document.getElementById(id)?.value || '';
    const d = { pa: get('nurs-pa'), fc: get('nurs-fc'), fr: get('nurs-fr'), temp: get('nurs-temp'), spo2: get('nurs-spo2'), glic: get('nurs-glic') };
    try { localStorage.setItem(_nursVitalsDraftKey(patientId), JSON.stringify(d)); } catch (_) { }
}

function loadNursVitalsDraft(patientId) {
    if (!patientId) return;
    try {
        const raw = localStorage.getItem(_nursVitalsDraftKey(patientId));
        if (!raw) return;
        const d = JSON.parse(raw);
        const set = (id, v) => { const el = document.getElementById(id); if (el && v) el.value = v; };
        set('nurs-pa', d.pa); set('nurs-fc', d.fc); set('nurs-fr', d.fr);
        set('nurs-temp', d.temp); set('nurs-spo2', d.spo2); set('nurs-glic', d.glic);
    } catch (_) { }
}

function clearNursVitalsDraft(patientId) {
    if (!patientId) return;
    try { localStorage.removeItem(_nursVitalsDraftKey(patientId)); } catch (_) { }
}

// Expose for nursing panel load (called after panel renders)
window._loadNursingDrafts = function (patientId) {
    loadNursEvolDraft(patientId);
    loadNursVitalsDraft(patientId);
};

async function handleViewPatientSAME(patientId) {
    if (!state.establishmentId) return;
    const detail = document.getElementById('same-patient-detail');
    if (!detail) return;

    detail.classList.remove('hidden');
    detail.innerHTML = `<div class="p-4 text-center text-slate-400"><i data-lucide="loader-2" class="w-6 h-6 animate-spin inline-block"></i></div>`;
    if (window.lucide) window.lucide.createIcons();

    try {
        const patSnap = await getDoc(doc(db, `institutions/${state.establishmentId}/permanent_records`, patientId));
        if (!patSnap.exists()) { detail.innerHTML = '<p class="text-red-500">Paciente não encontrado.</p>'; return; }
        const p = patSnap.data();

        const _age = p.dataNascimento ? Helpers.calculateAge(p.dataNascimento) : '';

        detail.innerHTML = `
            <div class="flex justify-between items-start mb-4">
                <div>
                    <h3 class="text-xl font-black text-gray-900">${p.nomeCompleto || 'Sem nome'}</h3>
                    <p class="text-sm text-gray-500 mt-1">
                        Prontuário: <span class="text-amber-600 font-mono font-bold">${p.prontuario || '-'}</span>
                        ${_age ? ` · <span class="font-medium text-gray-700">${_age} anos</span>` : ''}
                    </p>
                </div>
                <button onclick="document.getElementById('same-patient-detail').classList.add('hidden')" class="text-gray-400 hover:text-gray-600 p-2 bg-gray-100 rounded-lg hover:bg-gray-200 transition">
                    <i data-lucide="x" class="w-5 h-5"></i>
                </button>
            </div>

            <!-- Tabs -->
            <div class="flex border-b mb-4 gap-1">
                <button id="same-tab-dados"
                    onclick="window._sameSwitchTab('dados')"
                    class="px-4 py-2 text-sm font-bold rounded-t-lg border-b-2 border-amber-500 text-amber-700 bg-amber-50 transition">
                    👤 Dados Cadastrais
                </button>
                <button id="same-tab-historico"
                    onclick="window._sameSwitchTab('historico')"
                    class="px-4 py-2 text-sm font-bold rounded-t-lg border-b-2 border-transparent text-gray-500 hover:text-gray-700 hover:bg-gray-50 transition">
                    📋 Histórico de Atendimentos
                </button>
            </div>

            <!-- Panel: Dados Cadastrais -->
            <div id="same-panel-dados">
                <div class="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm">
                    <div><span class="text-gray-400 text-[10px] font-bold uppercase tracking-wider block mb-1">Data Nasc.</span><span class="text-gray-800 font-medium">${p.dataNascimento ? Helpers.formatBirthdateString(p.dataNascimento) : '-'}</span></div>
                    <div><span class="text-gray-400 text-[10px] font-bold uppercase tracking-wider block mb-1">Sexo</span><span class="text-gray-800 font-medium">${p.sexo === 'M' ? 'Masculino' : p.sexo === 'F' ? 'Feminino' : '-'}</span></div>
                    <div><span class="text-gray-400 text-[10px] font-bold uppercase tracking-wider block mb-1">CPF</span><span class="text-gray-800 font-mono">${p.cpf || '-'}</span></div>
                    <div><span class="text-gray-400 text-[10px] font-bold uppercase tracking-wider block mb-1">CNS</span><span class="text-gray-800 font-mono">${p.cns || '-'}</span></div>
                    <div><span class="text-gray-400 text-[10px] font-bold uppercase tracking-wider block mb-1">Mãe</span><span class="text-gray-800 font-medium">${p.nomeMae || '-'}</span></div>
                    <div><span class="text-gray-400 text-[10px] font-bold uppercase tracking-wider block mb-1">Pai</span><span class="text-gray-800 font-medium">${p.nomePai || '-'}</span></div>
                    <div><span class="text-gray-400 text-[10px] font-bold uppercase tracking-wider block mb-1">Telefone 1</span><span class="text-gray-800 font-medium">${p.tel1 || '-'}</span></div>
                    <div><span class="text-gray-400 text-[10px] font-bold uppercase tracking-wider block mb-1">Telefone 2</span><span class="text-gray-800 font-medium">${p.tel2 || '-'}</span></div>
                    <div class="col-span-2"><span class="text-gray-400 text-[10px] font-bold uppercase tracking-wider block mb-1">Endereço</span><span class="text-gray-800 font-medium">${[p.logradouro, p.numero, p.bairro, p.cidade, p.uf].filter(Boolean).join(', ') || '-'}</span></div>
                    <div><span class="text-gray-400 text-[10px] font-bold uppercase tracking-wider block mb-1">CEP</span><span class="text-gray-800 font-mono">${p.cep || '-'}</span></div>
                    <div><span class="text-gray-400 text-[10px] font-bold uppercase tracking-wider block mb-1">Email</span><span class="text-gray-800 font-medium">${p.email || '-'}</span></div>
                </div>
            </div>

            <!-- Panel: Histórico -->
            <div id="same-panel-historico" class="hidden">
                <div id="same-history-list" class="space-y-2">
                    <div class="text-center text-gray-400 py-6 text-sm">
                        <span class="animate-pulse">Carregando histórico...</span>
                    </div>
                </div>
            </div>
        `;

        // Tab switcher
        window._sameSwitchTab = (tab) => {
            document.getElementById('same-panel-dados').classList.toggle('hidden', tab !== 'dados');
            document.getElementById('same-panel-historico').classList.toggle('hidden', tab !== 'historico');
            const activeClass = 'px-4 py-2 text-sm font-bold rounded-t-lg border-b-2 border-amber-500 text-amber-700 bg-amber-50 transition';
            const idleClass = 'px-4 py-2 text-sm font-bold rounded-t-lg border-b-2 border-transparent text-gray-500 hover:text-gray-700 hover:bg-gray-50 transition';
            document.getElementById('same-tab-dados').className = tab === 'dados' ? activeClass : idleClass;
            document.getElementById('same-tab-historico').className = tab === 'historico' ? activeClass : idleClass;
            if (tab === 'historico') _loadSameHistory();
        };

        // History loader (lazy, loads once)
        let _historyLoaded = false;
        async function _loadSameHistory() {
            if (_historyLoaded) return;
            _historyLoaded = true;
            const histList = document.getElementById('same-history-list');
            if (!histList) return;
            try {
                const hq = query(
                    collection(db, `institutions/${state.establishmentId}/atendimentos_historico`),
                    where('prontuario', '==', p.prontuario),
                    orderBy('finishTimestamp', 'desc'),
                    limit(30)
                );
                const snap = await getDocs(hq);
                const records = snap.docs.map(d => ({ id: d.id, ...d.data() }));

                if (records.length === 0) {
                    histList.innerHTML = `<div class="text-center text-gray-400 py-10"><span class="text-4xl block mb-2">📭</span><p class="text-sm">Nenhum atendimento encontrado no histórico.</p></div>`;
                    return;
                }

                const _outcomeLabel = (o) => ({
                    'alta-melhorada': '🏠 Alta Melhorada',
                    'alta-administrativa': '📋 Alta Administrativa',
                    'evasao': '🚶 Evasão',
                    'evadido': '🚶 Evasão',
                    'atendido': '✅ Atendido',
                    'obito': '🕊️ Óbito',
                    'transferencia': '🚑 Transferência',
                    'atendimento-concluido': '✅ Concluído',
                    'outro': '📝 Outro',
                })[o] || o || '-';

                histList.innerHTML = records.map(r => {
                    const ts = r.finishTimestamp?.toDate?.()
                        || (r.finishTimestamp?.seconds ? new Date(r.finishTimestamp.seconds * 1000) : null);
                    const dateStr = ts ? ts.toLocaleDateString('pt-BR') : '-';
                    const timeStr = ts ? ts.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : '';
                    const cid = r.doctorNotes?.cid || r.cid || '';
                    const diag = r.doctorNotes?.diagnosis || r.doctorNotes?.assessment || '';
                    const doctor = r.attendedBy_name || r.doctorName || '';
                    const outcome = r.outcome || r.status || '-';
                    return `
                        <div class="bg-white border border-gray-200 rounded-xl p-4 hover:border-amber-300 transition shadow-sm">
                            <div class="flex justify-between items-start gap-2 flex-wrap">
                                <div class="flex items-center gap-2 flex-wrap">
                                    <span class="text-xs font-bold text-gray-500">${dateStr}${timeStr ? ' às ' + timeStr : ''}</span>
                                    <span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-700 border border-amber-200">${_outcomeLabel(outcome)}</span>
                                </div>
                                ${doctor ? `<span class="text-xs text-gray-400 shrink-0">Dr(a): ${doctor}</span>` : ''}
                            </div>
                            ${cid || diag ? `
                            <div class="mt-2 flex items-center gap-2 flex-wrap text-xs text-gray-600">
                                ${cid ? `<span class="font-mono bg-blue-50 text-blue-700 border border-blue-100 px-1.5 py-0.5 rounded">${cid}</span>` : ''}
                                ${diag ? `<span>${diag}</span>` : ''}
                            </div>` : ''}
                        </div>`;
                }).join('');
            } catch (err) {
                console.error('[_loadSameHistory]', err);
                histList.innerHTML = `<p class="text-red-500 text-sm p-2">Erro ao carregar histórico: ${err.message}</p>`;
            }
        }
    } catch (err) {
        console.error(err);
        detail.innerHTML = `<p class="text-red-500">Erro: ${err.message}</p>`;
    }
    if (window.lucide) window.lucide.createIcons();
}
