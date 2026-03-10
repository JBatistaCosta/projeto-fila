// src/main.js
import { auth, db, storage } from './config/firebase.js';
import {
    onAuthStateChanged,
    signInWithEmailAndPassword,
    createUserWithEmailAndPassword,
    signOut
} from "https://www.gstatic.com/firebasejs/11.6.1/firebase-auth.js";
import {
    collection, addDoc, onSnapshot, doc, updateDoc, setDoc, getDoc,
    serverTimestamp, query, orderBy, deleteDoc, where, getDocs,
    limit, startAt, endAt, runTransaction, increment, arrayUnion, Timestamp
} from "https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js";
import { ref, uploadBytes, getDownloadURL } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-storage.js";

// UI e Serviços
import { CertificateModal } from './ui/CertificateModal.js';
import { PrescriptionModal } from './ui/PrescriptionModal.js';
import { ExamModal } from './ui/ExamModal.js';
import { HospitalPrescriptionModal } from './ui/HospitalPrescriptionModal.js';
import { Templates } from './ui/templates.js';
import { AudioService } from './services/audioService.js';
import { SusDataService } from './services/susDataService.js';
import * as Helpers from './utils/helpers.js';
import { Layout } from './ui/layout.js';
import { billingMirror } from './ui/templates/billingMirrorTemplate.js';
import { billingMirrorInt } from './ui/templates/billingMirrorInt.js';
import { generateTISS, generateBPA, downloadFile } from './services/exportService.js';
import { billingDashboard, getBillingChartData } from './ui/templates/billingDashboard.js';
import { Toast } from './ui/toast.js';

// --- CONFIGURAÇÃO PADRÃO ---
const defaultConfig = {
    ttsVolume: 10,
    bellVolume: 6,
    logo1_url: '',
    logo2_url: '',
    nomeInstituicao: 'Pronto Socorro - Gestão de Fila',
    cnes: '', // CNES da instituição.
    nomeMantenedora: '',
    nomeSecundaria: '',
    endereco: '',
    cidade: '',
    uf: '',
    contato1: '',
    contato2: '',
    adminName: '',
    adminEmail: '',
    roomCount: 5,
    rooms: ['CONSULTÓRIO 1', 'CONSULTÓRIO 2', 'CONSULTÓRIO 3', 'CONSULTÓRIO 4', 'CONSULTÓRIO 5'],
};

// --- ESTADO GLOBAL ---
const state = {
    prescModal: null,
    user: null,
    patients: [],
    attendedToday: [],
    announcementTemplates: [],
    currentAnnouncement: null,
    currentView: 'reception',
    lastCalledPatientId: null,
    hospitalLocations: [],
    unsubscribe: null,
    isPanelAudioActive: false,
    config: { ...defaultConfig },
    cadastro: {
        currentPatientId: null,
        searchResults: [],
        patientToLoad: null
    },
    triageQueueCollapsed: false,
    doctorQueueCollapsed: false,
    radiologyQueueCollapsed: false,
    // Listeners para limpeza
    listeners: {
        announcements: null,
        currentAnnouncement: null,
        attendedToday: null,
        qr: null,
        activeInpatients: null,
        locations: null
    }
};

window.state = state;
window.renderCurrentView = function () { render(); };

// --- INICIALIZAÇÃO DO LAYOUT ---
document.getElementById('app').innerHTML = Layout.render();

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

// --- INICIALIZAÇÃO E ROTEAMENTO ---
const urlParams = new URLSearchParams(window.location.search);
const qrSessionId = urlParams.get('qrSessionId');
const establishmentId = urlParams.get('establishmentId');

if (qrSessionId && establishmentId) {
    handleQrCodeMode();
} else {
    // Modo Normal (Estabelecimento)
    onAuthStateChanged(auth, async (user) => {
        if (user && !user.isAnonymous) {
            await handleUserLogin(user);
        } else {
            handleUserLogout(user);
        }
    });
}

// --- LÓGICA DE LOGIN/LOGOUT ---

async function handleUserLogin(user) {
    state.user = user;

    // --- NOVA LÓGICA: Ler estabelecimento do Perfil Global ---
    try {
        const profileRef = doc(db, 'user_profiles', user.uid);
        const profileSnap = await getDoc(profileRef);

        if (profileSnap.exists()) {
            const data = profileSnap.data();
            // Suporte para o fallback do isSuperAdmin caso não tenha institution.
            if (data.activeInstitutionId) {
                state.establishmentId = data.activeInstitutionId;
            } else if (data.institutions && data.institutions.length > 0) {
                state.establishmentId = data.institutions[0]; // Pega a primeira que achar
            }
        } else {
            // FALLBACK LEGADO (Para o admin inicial não ficar trancado caso tenha apagado o perfil)
            const oldRef = doc(db, 'users', user.uid);
            const oldSnap = await getDoc(oldRef);
            if (oldSnap.exists() && oldSnap.data().instituicao) {
                state.establishmentId = oldSnap.data().instituicao;
            }
        }
    } catch (e) {
        console.error("Erro lendo perfil global:", e);
    }
    // -----------------------------------------------------

    // REMOVIDO: O bloco "HARDCODE TEMPORÁRIO PARA NÃO TRAVAR O ADMIN CENTRAL"

    if (!state.establishmentId) {
        console.error("Usuário sem Instituição vinculada.", user.email);

        // Verifica se é Super Admin para redirecionar de forma inteligente
        const profileRef = doc(db, 'user_profiles', user.uid);
        const profileSnap = await getDoc(profileRef);
        if (profileSnap.exists() && profileSnap.data().isSuperAdmin === true) {
            Toast.info('Redirecionando para o Painel Super Admin...');
            setTimeout(() => { window.location.href = '/admin.html'; }, 1500);
            return;
        }

        Toast.error('Sua conta não possui uma instituição vinculada. Contate o Suporte.');
        await signOut(auth);
        return;
    }

    try {
        const userDoc = await getDoc(doc(db, "institutions", state.establishmentId));
        let institutionData = {};
        if (userDoc.exists()) {
            institutionData = userDoc.data();
            dom.establishmentNameDisplay.textContent = institutionData.name || 'Instituição';
        }

        const configRef = doc(db, `institutions/${state.establishmentId}/configurations/main`);
        const configSnap = await getDoc(configRef);
        if (configSnap.exists()) {
            const configData = configSnap.data();
            // Mescla dados do documento de instituição (topo) com a config interna (subcoleção)
            state.config = {
                ...defaultConfig,
                ...configData,
                nomeInstituicao: institutionData.name || configData.nomeInstituicao || defaultConfig.nomeInstituicao,
                cnes: institutionData.cnes || configData.cnes || '',
                nomeMantenedora: institutionData.mantenedora || configData.nomeMantenedora || '',
                adminName: institutionData.adminName || configData.adminName || '',
                adminEmail: institutionData.adminEmail || configData.adminEmail || ''
            };
        } else {
            // Se a config/main ainda não existir, usa o do topo como base
            state.config = {
                ...defaultConfig,
                nomeInstituicao: institutionData.name || defaultConfig.nomeInstituicao,
                cnes: institutionData.cnes || '',
                nomeMantenedora: institutionData.mantenedora || '',
                adminName: institutionData.adminName || '',
                adminEmail: institutionData.adminEmail || ''
            };
        }
        updateHeaderUI();

        // --- SISTEMA DE PERMISSÕES RBAC ---
        state.permissions = {
            module_reception_view: false,
            module_triage: false,
            module_medical_record: false,
            module_pharmacy: false,
            module_admin: false,
            module_inpatient: false,
            module_hygiene: false,
            is_sys_admin: false // Super admin ou criador da clínica
        };

        // 1. Tentar pegar as roles do usuário nesta instituição
        const instUserRef = doc(db, `institutions/${state.establishmentId}/users`, user.uid);
        const instUserSnap = await getDoc(instUserRef);

        let userRoles = [];
        if (instUserSnap.exists()) {
            const userData = instUserSnap.data();
            userRoles = userData.roles || [];

            // Administradores de sistema (donos/criadores) tem acesso full
            if (userRoles.includes('SYS_ADMIN') || userRoles.includes('ADM')) {
                state.permissions.is_sys_admin = true;
                Object.keys(state.permissions).forEach(k => state.permissions[k] = true);
            }

            // --- Integração SUS: Tenta achar o CBO nos customFields ---
            if (userData.customFields && typeof userData.customFields === 'object') {
                // Procura alguma chave que lembre CBO na estrutura (dependendo de como foi salvo)
                state.profissional_cbo = userData.customFields['CBO_Especialidade'] ||
                    userData.customFields['CBO SUS'] ||
                    userData.customFields['cbo_search'] ||
                    null;

                // Busca fallback iterando os valores caso a key tenha mudado
                if (!state.profissional_cbo) {
                    const cboKey = Object.keys(userData.customFields).find(k => k.toLowerCase().includes('cbo'));
                    if (cboKey) state.profissional_cbo = userData.customFields[cboKey];
                }
            }
        }

        state.userTitle = '';
        state.userDisplayName = user.displayName || 'Usuário';

        if (userRoles.length > 0 || state.permissions.is_sys_admin) {
            const rolesSnap = await getDocs(collection(db, 'app_roles'));

            rolesSnap.forEach(roleDoc => {
                const roleData = roleDoc.data();

                // Se o usuário possui este cargo
                if (userRoles.includes(roleDoc.id)) {
                    // Copiar todas as permissões concedidas neste cargo(módulos = true) para o state
                    if (!state.permissions.is_sys_admin && roleData.permissions) {
                        Object.keys(roleData.permissions).forEach(permKey => {
                            if (roleData.permissions[permKey] === true) {
                                state.permissions[permKey] = true;
                            }
                        });
                    }

                    // Identificador visual (Dra., Enfº)
                    const uData = instUserSnap.exists() ? instUserSnap.data() : {};
                    if (!state.userTitle) {
                        if (uData.gender === 'F' && roleData.acronym_female) {
                            state.userTitle = roleData.acronym_female + ' ';
                        } else if (roleData.acronym) {
                            state.userTitle = roleData.acronym + ' ';
                        }
                    }
                }
            });
        }

        const uData = instUserSnap.exists() ? instUserSnap.data() : {};
        state.userDisplayName = state.userTitle + (uData.fullName || user.displayName || 'Usuário');

        applyPermissionsToUI();
        // ----------------------------------

        // Instanciar dados vitais do SUS
        window.susCboList = await SusDataService.getCbos();

        dom.authContainer.classList.add('hidden');
        dom.mainAppContainer.classList.remove('hidden');

        const savedView = localStorage.getItem('lastView');
        const targetView = (savedView && Templates[savedView]) ? savedView : 'reception';

        // Inicializar Prescrição
        state.prescModal = new PrescriptionModal(state.establishmentId);
        state.prescModal.init();

        navigateTo(targetView);
        setupAllListeners();
        startClock();
        restoreSidebarState();

        // Configura o desbloqueio de áudio no primeiro clique
        AudioService.setupAutoUnlock();
        // Pré-carregamento das logo.
        if (typeof window.preloadInstitutionLogo === 'function') {
            window.preloadInstitutionLogo();
        }

    } catch (error) {
        console.error("Erro setup inicial:", error);
        Toast.error('Erro ao carregar dados.');
        await signOut(auth);
    }
}

function applyPermissionsToUI() {
    const p = state.permissions;

    // Mapeamento Botões -> Permissões Necessárias
    // Se o usuário for is_sys_admin, p.module_* já estarão todos true pelo código do login.
    const viewPermissions = {
        'reception': p.module_reception_view,
        'triage': p.module_triage,
        'doctor': p.module_medical_record,
        'historico': p.module_medical_record || p.module_admin, // Histórico pode ser visto por médicos ou admins locais
        'monitoring': p.module_reception_view || p.module_admin, // Painel de monitoramento
        'panel': true, // Painel de TV sempre liberado para quem tem acesso
        'cadastro': p.module_reception_view || p.module_triage || p.module_medical_record, // Quase todos precisam de cadastro
        'config': p.module_admin, // Configurações da clínica
        'billing': p.module_billing || p.module_admin, // Faturamento
        'inpatient': p.module_inpatient || p.module_admin, // Internamento
        'hygiene': p.module_hygiene || p.module_admin // Higienização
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
        // Acha a primeira view permitida
        const allowedViews = Object.keys(viewPermissions).filter(k => viewPermissions[k]);
        if (allowedViews.length > 0) {
            navigateTo(allowedViews[0]);
        } else {
            // Nenhuma permissão
            Toast.error("Você não tem permissão para acessar nenhum módulo.");
        }
    }

    // --- VISIBILIDADE DE LINKS DE GESTÃO ---
    const instLink = document.getElementById('nav-inst-dash-link');
    const usersLink = document.getElementById('nav-users-link');
    if (state.permissions.is_sys_admin) {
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
    state.user = null;
    state.prescModal = null;
    clearAllListeners();
    state.patients = [];

    if (dom.loginForm) dom.loginForm.reset();
    if (dom.registerForm) dom.registerForm.reset();
    if (dom.loginError) dom.loginError.textContent = '';
    if (dom.registerError) dom.registerError.textContent = '';

    dom.authContainer.classList.remove('hidden');
    dom.mainAppContainer.classList.add('hidden');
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

function render() {
    if (!state.user || !state.currentView) return;

    const activeViewElement = document.getElementById(`${state.currentView}-view`);
    if (activeViewElement && Templates[state.currentView]) {
        // Triagem precisa do objeto state completo como 3° argumento para ler triageQueueCollapsed
        if (state.currentView === 'triage') {
            activeViewElement.innerHTML = Templates.triage(
                state.patients,
                state.user.uid,
                state
            );
        } else if (state.currentView === 'doctor') {
            activeViewElement.innerHTML = Templates.doctor(
                state.patients,
                state.user.uid,
                state
            );
        } else if (state.currentView === 'radiology') {
            activeViewElement.innerHTML = Templates.radiology(
                state.patients,
                state.user.uid,
                state
            );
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
        } else {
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
        // Auto-expand evolution textarea
        setupAutoExpand();
    }
    // Setup local settings for modules with config panels
    if (['reception', 'triage', 'radiology'].includes(state.currentView)) {
        setupLocalSettings(state.currentView);
    }
    // Setup exam form listeners for doctor and radiology
    if (state.currentView === 'doctor' || state.currentView === 'radiology') {
        setupExamFormListeners();
    }

    // Auto-initialize pharmacy module when tab is rendered
    if (state.currentView === 'pharmacy') {
        initPharmacyModule();
    }

    // Update sidebar badge with latest patient counts
    updateSidebarUI();

    // Setup nursing timeline auto-expand
    if (state.currentView === 'nursing') {
        setupAutoExpand();
    }
}

// ─── BILLING MODULE HELPERS ──────────────────────────────────────
// Initialize billing state
if (!state.billingData) {
    state.billingData = { records: [], stats: { total: 0, bpai: 0, pending: 0, value: 0 }, isLoading: false };
}

window.switchBillingTab = function (tabId) {
    document.querySelectorAll('.billing-tab').forEach(tab => {
        tab.classList.remove('border-indigo-500', 'text-indigo-600', 'bg-indigo-50/50');
        tab.classList.add('border-transparent', 'text-slate-400');
    });
    document.querySelectorAll('.billing-content').forEach(c => c.classList.add('hidden'));

    const activeTab = document.getElementById(`billing-tab-${tabId}`);
    const activeContent = document.getElementById(`billing-content-${tabId}`);
    if (activeTab) {
        activeTab.classList.add('border-indigo-500', 'text-indigo-600', 'bg-indigo-50/50');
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

    if (!confirm(`Tem certeza que deseja ENCERRAR a competência ${periodLabel}?\n\nEsta ação impedirá novas edições em prontuários deste período.`)) return;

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
                return `<div class="flex items-center gap-2 p-1.5 hover:bg-indigo-50 rounded cursor-pointer transition text-xs"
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
                <div class="w-4 h-4 border-2 border-indigo-300 border-t-indigo-600 rounded-full animate-spin"></div>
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
                <div class="flex items-center gap-3 p-3 hover:bg-indigo-50 rounded-lg cursor-pointer transition group border-b border-slate-50 last:border-0"
                    onclick="window.quickAddSigtapItem('${code}', '${safeDesc}', ${valorNum})">
                    <div class="flex-shrink-0 w-8 h-8 bg-indigo-100 rounded-lg flex items-center justify-center text-indigo-600 text-xs font-bold group-hover:bg-indigo-500 group-hover:text-white transition">
                        📋
                    </div>
                    <div class="flex-1 min-w-0">
                        <div class="flex items-center gap-2">
                            <span class="font-mono text-xs bg-indigo-50 text-indigo-700 px-2 py-0.5 rounded border border-indigo-200 font-bold">${code}</span>
                            <span class="text-[10px] text-slate-400">SIGTAP</span>
                        </div>
                        <p class="text-xs text-slate-700 mt-0.5 truncate">${desc}</p>
                    </div>
                    ${valorNum > 0 ? `
                    <div class="flex-shrink-0 text-right">
                        <p class="text-xs font-bold text-emerald-700">R$ ${valorNum.toFixed(2).replace('.', ',')}</p>
                        <p class="text-[9px] text-slate-400">valor SUS</p>
                    </div>` : ''}
                    <div class="flex-shrink-0 text-indigo-400 group-hover:text-indigo-600 transition">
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
    if (!confirm('Deseja finalizar e marcar este prontuário como FATURADO? Esta ação impedirá cobranças duplicadas.')) return;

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
    if (!confirm('Deseja finalizar e marcar esta internação como FATURADA?')) return;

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
            const modColors = { RX: 'bg-purple-200 text-purple-800', TC: 'bg-blue-200 text-blue-800', RNM: 'bg-indigo-200 text-indigo-800', USG: 'bg-teal-200 text-teal-800', ECG: 'bg-green-200 text-green-800' };

            const div = document.createElement('div');
            div.className = 'pending-exam-item flex items-center justify-between bg-indigo-50 border border-indigo-100 rounded-lg px-2 py-1.5 group';
            div.innerHTML = `
                <div class="flex items-center gap-2 min-w-0">
                    <span class="w-4 h-4 bg-indigo-200 text-indigo-800 rounded-full text-[9px] font-bold flex items-center justify-center shrink-0">${i + 1}</span>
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
    // Bloquear navegação via JS para rotas sem permissão
    if (state.permissions) {
        const p = state.permissions;
        const viewPermissions = {
            'reception': p.module_reception_view,
            'triage': p.module_triage,
            'doctor': p.module_medical_record,
            'historico': p.module_medical_record || p.module_admin,
            'monitoring': p.module_reception_view || p.module_admin,
            'panel': true,
            'cadastro': p.module_reception_view || p.module_triage || p.module_medical_record,
            'config': p.module_admin,
            'billing': p.module_billing || p.module_admin,
            'reports': p.module_admin,
            'nursing': p.module_inpatient || p.module_admin,
            'inpatient': p.module_inpatient || p.module_admin,
            'hygiene': p.module_hygiene || p.module_admin
        };
        if (viewPermissions[view] === false) {
            Toast.error("Acesso negado a este módulo.");
            return;
        }
    }

    state.currentView = view;
    localStorage.setItem('lastView', view);

    dom.views.forEach(v => v.classList.remove('active'));
    const viewEl = document.getElementById(`${view}-view`);
    if (viewEl) viewEl.classList.add('active');

    // Sidebar + Mobile nav active state
    dom.navButtons.forEach(btn => {
        if (btn.classList.contains('sidebar-nav-item')) {
            btn.classList.toggle('active', btn.dataset.view === view);
        } else if (btn.classList.contains('mobile-nav-item')) {
            btn.classList.toggle('active', btn.dataset.view === view);
        } else {
            btn.classList.toggle('ring-2', btn.dataset.view === view);
        }
    });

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

        // Verificar chamadas para som
        const lastCalledOld = state.patients.find(p => p.id === state.lastCalledPatientId);
        const lastCalledNew = newPatients.find(p => p.status.startsWith('chamado-'));

        if (lastCalledNew && (!lastCalledOld || lastCalledNew.callTimestamp?.seconds > (lastCalledOld.callTimestamp?.seconds || 0))) {
            state.lastCalledPatientId = lastCalledNew.id;
            if (state.currentView === 'panel' && state.isPanelAudioActive) {
                playCallSound(lastCalledNew);
            }
        }
        state.patients = newPatients;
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
                if ((!state.currentAnnouncement || state.currentAnnouncement.createdAt?.seconds !== data.createdAt?.seconds)) {
                    state.currentAnnouncement = data;
                    AudioService.speak(data.text, state.config.ttsVolume);
                    render();
                    setTimeout(() => { state.currentAnnouncement = null; render(); }, 15000);
                }
            }
        }
    });
}

function setupAttendedTodayListener() {
    if (state.listeners.attendedToday) state.listeners.attendedToday();
    const todayStart = new Date(); todayStart.setHours(0, 0, 0, 0);
    const todayEnd = new Date(); todayEnd.setHours(23, 59, 59, 999);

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
        case 'logout': signOut(auth); break;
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
        case 'edit-imported-patient':
            state.cadastro.patientToLoad = id; // id aqui é o prontuário no botão
            navigateTo('cadastro');
            break;
        case 'show-qr': showQrModal(); break;
        case 'listen-name': Helpers.startSpeechRecognition(document.getElementById('patient-name')); break;
        case 'listen-birthdate': Helpers.startSpeechRecognition(document.getElementById('patient-birthdate'), 'date'); break;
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
            await updatePatientStatus(id, 'em-triagem', { triagedBy: state.user.uid, callTimestamp: serverTimestamp() });
            window.selectTriagePatient(id);
            state.triageQueueCollapsed = true;
            render();
            break;
        case 'submit-triage-form':
            window.submitTriageForm(id);
            break;
        case 'attend-patient-direct':
            await updatePatientStatus(id, 'em-atendimento', { attendedBy: state.user.uid, callTimestamp: serverTimestamp() });
            window.selectDoctorPatient(id);
            state.doctorQueueCollapsed = true;
            render();
            break;
        case 'start-consultation':
            const p = state.patients.find(pat => pat.id === id);
            const status = p.status.includes('retorno') ? 'em-retorno' : 'em-atendimento';
            await updatePatientStatus(id, status, { callTimestamp: serverTimestamp() });
            window.selectDoctorPatient(id);
            state.doctorQueueCollapsed = true;
            render();
            break;
        // atendimento radiologia
        case 'attend-radiology-ambulatorial':
            await updatePatientStatus(id, 'em-rx-ambulatorial', {
                attendedBy: state.user.uid,
                startAttendanceTimestamp: serverTimestamp()
            });
            state.radiologyQueueCollapsed = true;
            render();
            break;
        case 'attend-radiology-hospitalar':
            await updatePatientStatus(id, 'em-rx-hospitalar', {
                attendedBy: state.user.uid,
                startAttendanceTimestamp: serverTimestamp()
            });
            state.radiologyQueueCollapsed = true;
            render();
            break;
        case 'attend-radiology':
            // Legacy fallback
            await updatePatientStatus(id, 'em-rx-ambulatorial', {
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

        // ─── Exam Request Modal ────────────────────────────────────────
        case 'open-exam-modal': {
            const activeP = state.patients.find(pt => (pt.status === 'em-atendimento' || pt.status === 'em-retorno') && pt.attendedBy === state.user.uid);
            if (!activeP) { Toast.error('Nenhum paciente em atendimento ativo.'); break; }
            if (!state.examModal) {
                state.examModal = new ExamModal(state.establishmentId);
                await state.examModal.init();
            }
            state.examModal.onSave = async (request, editIndex) => {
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
                const finalPresc = {
                    ...prescription,
                    dispensationStatus: prescription.dispensationStatus || 'PENDING_DISPENSATION'
                };
                if (editIndex >= 0) prescs[editIndex] = finalPresc;
                else prescs.push(finalPresc);
                await updateDoc(doc(db, `institutions/${state.establishmentId}/patients/${hpPat.id}`), { hospitalPrescriptions: prescs });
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
                    const finalPresc = {
                        ...prescription,
                        dispensationStatus: prescription.dispensationStatus || 'PENDING_DISPENSATION'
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


        // Finalização
        case 'finish-consultation':
            window.finishDoctorConsultation(id);
            break;
        case 'delete-patient': showConfirmationModal('Remover da fila?', async () => {
            await archiveAndRemovePatient(id, { status: 'cancelado-usuario', deletedBy: state.user.uid });
            hideModal();
        }); break;
        case 'no-show-triage': showConfirmationModal('Não compareceu?', async () => { await archiveAndRemovePatient(id, { status: 'nao-compareceu-triagem' }); hideModal(); }); break;
        case 'no-show-doctor': showConfirmationModal('Não compareceu?', async () => { await archiveAndRemovePatient(id, { status: 'nao-compareceu-medico' }); hideModal(); }); break;
        case 'no-show-radiology': showConfirmationModal('Não compareceu?', async () => { await archiveAndRemovePatient(id, { status: 'nao-compareceu-rx' }); hideModal(); }); break;

        // Cancelamentos
        case 'cancel-call-doctor':
        case 'cancel-call-triage':
        case 'cancel-attendance':
        case 'cancel-call-radiology':
        case 'cancel-attend-radiology':
            await revertPatientStatus(id);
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
            await archiveAndRemovePatient(patId, { status: 'internado', internamentoTimestamp: serverTimestamp() });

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
            await updatePatientStatus(id, 'aguardando-atendimento', { priority: prio, triageTimestamp: serverTimestamp() });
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
            await archiveAndRemovePatient(id, { status: 'atendido-rx', rxFinishedAt: serverTimestamp() });
            state.radiologyQueueCollapsed = false;
            Toast.success('Atendimento encerrado. Paciente liberado.');
            render();
            break;
        }
        case 'rx-finish-to-triage': {
            const notes2 = document.getElementById('rx-notes')?.value || '';
            await updateDoc(doc(db, `institutions/${state.establishmentId}/patients/${id}`), { rxNotes: notes2 });
            await updatePatientStatus(id, 'aguardando-triagem', { priority: null, returnOrigin: 'Radiologia' });
            state.radiologyQueueCollapsed = false;
            Toast.success('Paciente encaminhado para Triagem.');
            render();
            break;
        }
        case 'rx-finish-to-doctor': {
            const notes3 = document.getElementById('rx-notes')?.value || '';
            await updateDoc(doc(db, `institutions/${state.establishmentId}/patients/${id}`), { rxNotes: notes3 });
            await updatePatientStatus(id, 'aguardando-retorno', { returnOrigin: 'Radiologia', returnTimestamp: serverTimestamp() });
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
            await updatePatientStatus(id, 'aguardando-retorno', { returnOrigin: 'Radiologia', returnTimestamp: serverTimestamp() });
            state.radiologyQueueCollapsed = false;
            Toast.success(`Paciente retornando para ${originName}.`);
            render();
            break;
        }

        // Config e Indicadores
        case 'save-config': handleSaveConfig(); break;
        case 'search-indicadores': handleSearchIndicadores(); break;
        case 'print-sheet': handlePrintPatientSheet(); break;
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
            Toast.success('Evolução registrada na timeline.');
            render();
            break;
        }

        case 'nursing-administer-med': {
            const patId = btn.dataset.patientId;
            const pi = parseInt(btn.dataset.prescIndex);
            const mi = parseInt(btn.dataset.medIndex);
            const adminPat = state.patients.find(p => p.id === patId);
            if (!adminPat) break;

            const prescs = [...(adminPat.hospitalPrescriptions || [])];
            if (prescs[pi] && prescs[pi].items[mi]) {
                const wasAdministered = prescs[pi].items[mi].administered;
                prescs[pi].items[mi].administered = !wasAdministered;
                const medName = prescs[pi].items[mi].name;
                const medDose = prescs[pi].items[mi].dose || '';
                const medVia = prescs[pi].items[mi].via || '';

                const updates = { hospitalPrescriptions: prescs };

                // Auto-generate timeline entry if administering (not un-administering)
                if (!wasAdministered) {
                    const autoEntry = {
                        id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
                        type: 'medication',
                        timestamp: new Date().toISOString(),
                        authorName: state.userDisplayName || 'Enfermagem',
                        authorRole: 'enfermeiro',
                        content: `${medName} ${medDose} ${medVia} administrada`.trim(),
                        metadata: { prescIndex: pi, medIndex: mi }
                    };
                    updates.timeline = arrayUnion(autoEntry);
                }

                await updateDoc(doc(db, `institutions/${state.establishmentId}/patients/${patId}`), updates);
                Toast.success(!wasAdministered ? `${medName} administrada ✓` : `${medName} desmarcada`);
                render();
            }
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
            await updatePatientStatus(id, 'aguardando-retorno', { returnOrigin: 'Enfermaria', returnTimestamp: serverTimestamp() });
            state.nursingQueueCollapsed = false;
            Toast.success('Paciente encaminhado para retorno médico.');
            render();
            break;
        }

        case 'nursing-discharge': {
            showConfirmationModal('Dar alta da enfermaria?', async () => {
                await archiveAndRemovePatient(id, { status: 'alta-enfermaria', nursingDischargedAt: serverTimestamp() });
                state.nursingQueueCollapsed = false;
                hideModal();
                Toast.success('Paciente liberado da enfermaria.');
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

// --- SUBMITS ---
document.body.addEventListener('submit', async (e) => {
    if (e.target.id === 'add-patient-form') {
        e.preventDefault();
        handleAddPatient(e.target);
    }
    else if (e.target.id === 'login-form') {
        e.preventDefault();
        const email = e.target['login-email'].value;
        const pass = e.target['login-password'].value;
        try { await signInWithEmailAndPassword(auth, email, pass); }
        catch (err) { if (dom.loginError) dom.loginError.textContent = 'Erro de credenciais.'; }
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
});

// Adicione 'async' aqui para permitir o upload
document.body.addEventListener('change', async (e) => {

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
        Helpers.fetchAddressFromCEP(e.target.value);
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

    const btn = form.querySelector('button[type="submit"]');
    btn.disabled = true; btn.textContent = "Salvando...";

    try {
        const visitId = await generateVisitId();
        const isReturn = form['is-return'].checked;
        const status = isReturn ? 'aguardando-retorno' : 'aguardando-triagem';

        await addDoc(collection(db, `institutions/${state.establishmentId}/patients`), {
            name, birthdate,
            age: Helpers.calculateAge(birthdate),
            isPriority: form['is-priority'].checked,
            status,
            receptionTimestamp: serverTimestamp(),
            prontuario: form['imported-prontuario'].value || null,
            returnOrigin: isReturn ? 'Recepção' : null,
            visitId
        });

        Toast.success('Paciente adicionado!');
        form.reset();
        document.getElementById('calculated-age').textContent = '';
        document.getElementById('reception-search-results').innerHTML = '';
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
            visitId
        });
        Toast.success('Paciente enviado para Radiologia!');
        form.reset();
        document.getElementById('calculated-age').textContent = '';
        document.getElementById('reception-search-results').innerHTML = '';
    } catch (error) {
        console.error(error);
        Toast.error('Erro ao enviar para radiologia.');
    }
}

async function makeCall(patientId, callType) {
    const patient = state.patients.find(p => p.id === patientId);
    if (!patient) return;

    // Check if patient is locked by another user
    if (patient.callLockUntil && patient.attendedBy && patient.attendedBy !== state.user.uid) {
        const lockTime = patient.callLockUntil.seconds ? patient.callLockUntil.seconds * 1000 : 0;
        if (lockTime > Date.now()) {
            Toast.error(`Paciente já foi chamado por outro profissional. Aguarde ou selecione outro.`);
            return;
        }
    }

    // Revert previously called patient (if different)
    const currentlyCalled = state.patients.find(p => p.status.startsWith('chamado-'));
    if (currentlyCalled && currentlyCalled.id !== patientId) {
        let backStatus = 'aguardando-atendimento';
        if (currentlyCalled.status.includes('triagem')) backStatus = 'aguardando-triagem';
        else if (currentlyCalled.status.includes('rx')) backStatus = 'aguardando-rx-ambulatorial';
        else if (currentlyCalled.status.includes('retorno')) backStatus = 'aguardando-retorno';
        await updateDoc(doc(db, `institutions/${state.establishmentId}/patients`, currentlyCalled.id), { status: backStatus, callLockUntil: null, calledByRoom: null });
    }

    // Get room name from localStorage (saved in doctorSettings)
    const doctorSettings = JSON.parse(localStorage.getItem('doctorSettings') || '{}');
    const roomName = doctorSettings.room || '';

    // Build update payload
    const updates = {
        callTimestamp: serverTimestamp(),
        calledByRoom: roomName,
        callLockUntil: Timestamp.fromDate(new Date(Date.now() + 5 * 60000)), // 5 min lock
        numeroChamados: increment(1),
        chamados: arrayUnion({
            ts: new Date().toISOString(),
            uid: state.user.uid,
            sala: roomName
        })
    };

    if (callType === 'doctor') {
        updates.status = patient.status === 'aguardando-retorno' ? 'chamado-retorno' : 'chamado-medico';
        updates.attendedBy = state.user.uid;
    } else if (callType === 'triage') {
        updates.status = 'chamado-triagem';
        updates.triagedBy = state.user.uid;
    } else if (callType === 'radiology') updates.status = 'chamado-rx-ambulatorial';

    await updateDoc(doc(db, `institutions/${state.establishmentId}/patients`, patientId), updates);
    queueCallForPanel({ ...patient, ...updates, calledByRoom: roomName });
}

// --- CALL QUEUE SYSTEM ---
if (!state.callQueue) state.callQueue = [];
let _isProcessingCallQueue = false;

function queueCallForPanel(patient) {
    state.callQueue.push(patient);
    if (!_isProcessingCallQueue) processCallQueue();
}

async function processCallQueue() {
    _isProcessingCallQueue = true;
    while (state.callQueue.length > 0) {
        const patient = state.callQueue.shift();
        await playCallSound(patient);
        // Minimum 5 second interval between calls
        await new Promise(resolve => setTimeout(resolve, 5000));
    }
    _isProcessingCallQueue = false;
}

function playCallSound(patient) {
    return new Promise(resolve => {
        const roomName = patient.calledByRoom || '';
        let dest = roomName || 'Atendimento';
        if (!roomName) {
            if (patient.status.includes('triagem')) dest = 'Triagem';
            else if (patient.status.includes('medico') || patient.status.includes('retorno')) dest = 'Consultório Médico';
            else if (patient.status.includes('rx')) dest = 'Radiologia';
        }

        const textToSpeak = `${patient.name}, dirija-se para ${dest}.`;

        AudioService.playFile('audio/som-header.mp3', state.config.bellVolume)
            .then((sound) => {
                if (sound) {
                    sound.onended = () => {
                        AudioService.speak(textToSpeak, state.config.ttsVolume)
                            .then(resolve).catch(resolve);
                    };
                    // Fallback timeout in case onended never fires
                    setTimeout(resolve, 10000);
                } else {
                    AudioService.speak(textToSpeak, state.config.ttsVolume)
                        .then(resolve).catch(resolve);
                }
            })
            .catch(() => {
                AudioService.speak(textToSpeak, state.config.ttsVolume)
                    .then(resolve).catch(resolve);
            });
    });
}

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

async function updatePatientStatus(id, status, extraFields = {}) {
    await updateDoc(doc(db, `institutions/${state.establishmentId}/patients`, id), { status, ...extraFields });
}

async function revertPatientStatus(id) {
    const p = state.patients.find(pat => pat.id === id);
    if (!p) return;
    let newStatus = 'aguardando-atendimento';
    if (p.status.includes('triagem')) newStatus = 'aguardando-triagem';
    if (p.status.includes('rx')) newStatus = 'aguardando-rx-ambulatorial';
    if (p.status.includes('retorno')) newStatus = 'aguardando-retorno';
    await updatePatientStatus(id, newStatus);
}

async function archiveAndRemovePatient(id, finalData) {
    const refLive = doc(db, `institutions/${state.establishmentId}/patients`, id);
    const snap = await getDoc(refLive);
    if (snap.exists()) {
        const data = { ...snap.data(), ...finalData, finishTimestamp: serverTimestamp() };
        await setDoc(doc(db, `institutions/${state.establishmentId}/atendimentos_historico`, id), data);
        await deleteDoc(refLive);
    }
}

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

// Funções para Cadastro Permanente
async function handlePatientSearch(inputId, resultsId) {
    const term = Helpers.normalizeText(document.getElementById(inputId).value);
    if (term.length < 3) return Toast.error('Digite 3 letras.');

    const resultsContainer = document.getElementById(resultsId);
    resultsContainer.innerHTML = 'Pesquisando...';

    const colRef = collection(db, `institutions/${state.establishmentId}/permanent_records`);
    const q = query(colRef, orderBy('nomeCompleto_normalized'), startAt(term), endAt(term + '\uf8ff'), limit(5));
    const snap = await getDocs(q);

    state.cadastro.searchResults = snap.docs.map(d => ({ id: d.id, ...d.data() }));

    if (state.cadastro.searchResults.length === 0) {
        resultsContainer.innerHTML = 'Nada encontrado.';
        return;
    }

    const isReception = (resultsId === 'reception-search-results');
    const action = isReception ? 'select-patient-reception' : 'select-patient';

    resultsContainer.innerHTML = `
        <ul class="border rounded divide-y">
            ${state.cadastro.searchResults.map(p => `
                <li data-id="${p.id}" class="p-2 flex justify-between">
                    <div>
                        <div class="font-bold">${p.nomeCompleto}</div>
                        <div class="text-xs text-gray-500">DN: ${Helpers.formatBirthdateString(p.dataNascimento)}</div>
                    </div>
                    <button data-action="${action}" class="bg-blue-100 text-blue-800 px-2 rounded text-xs font-bold">Selecionar</button>
                </li>
            `).join('')}
        </ul>
    `;
}

function importPatientToReception(id) {
    const p = state.cadastro.searchResults.find(x => x.id === id);
    if (p) {
        document.getElementById('patient-name').value = p.nomeCompleto;
        document.getElementById('patient-birthdate').value = p.dataNascimento;
        document.getElementById('imported-prontuario').value = p.prontuario;
        document.getElementById('reception-search-results').innerHTML = `<div class="bg-green-100 p-2 rounded text-green-800">Paciente ${p.nomeCompleto} selecionado. <button data-action="edit-imported-patient" data-id="${p.prontuario}" class="ml-2 text-xs underline">Editar Cadastro</button></div>`;
    }
}

async function loadPatientForEditing(prontuario) {
    const docRef = doc(db, `institutions/${state.establishmentId}/permanent_records`, prontuario);
    const docSnap = await getDoc(docRef);
    if (docSnap.exists()) {
        const patient = { id: docSnap.id, ...docSnap.data() };
        state.cadastro.searchResults = [patient];
        displayPatientData(patient.id);
    } else {
        Toast.error("Paciente não encontrado.");
    }
}

async function displayPatientData(patientId) {
    const patient = state.cadastro.searchResults.find(p => p.id === patientId);
    if (!patient) return;

    state.cadastro.currentPatientId = patient.id;
    const form = document.getElementById('permanent-patient-form');
    if (!form) return;

    // Personal data
    const setVal = (id, val) => { const el = document.getElementById(id); if (el) el.value = val || ''; };
    setVal('prontuario', patient.prontuario);
    setVal('nomeCompleto', patient.nomeCompleto || patient.name);
    setVal('dataNascimento', patient.dataNascimento);
    setVal('cns', patient.cns);
    setVal('cpf', patient.cpf);
    setVal('nomeMae', patient.nomeMae);
    setVal('nomePai', patient.nomePai);
    setVal('nacionalidade', patient.nacionalidade);
    setVal('municipioNascimento', patient.municipioNascimento);
    setVal('ufNascimento', patient.ufNascimento);

    // Sex radio
    const sexM = document.getElementById('sexo-m');
    const sexF = document.getElementById('sexo-f');
    if (sexM) sexM.checked = patient.sexo === 'M';
    if (sexF) sexF.checked = patient.sexo === 'F';

    // Address
    setVal('cep', patient.cep);
    setVal('logradouro', patient.logradouro);
    setVal('numero', patient.numero);
    setVal('bairro', patient.bairro);
    setVal('complemento', patient.complemento);
    setVal('cidade', patient.cidade);
    setVal('uf', patient.uf);

    // Contact
    setVal('tel1', patient.tel1);
    setVal('tel2', patient.tel2);
    setVal('email', patient.email);

    // Checkboxes
    const maeNaoConsta = document.getElementById('mae-nao-consta');
    if (maeNaoConsta) maeNaoConsta.checked = patient.maeNaoConsta || false;
    const paiNaoConsta = document.getElementById('pai-nao-consta');
    if (paiNaoConsta) paiNaoConsta.checked = patient.paiNaoConsta || false;
    const semNumero = document.getElementById('sem-numero');
    if (semNumero) semNumero.checked = patient.semNumero || false;

    document.getElementById('form-title').textContent = 'Editar Cadastro';
    document.getElementById('form-buttons').innerHTML = `
        <button type="button" data-action="save-patient-changes" class="bg-blue-500 hover:bg-blue-600 text-white font-bold py-2 px-4 rounded-lg text-sm">Salvar Alterações</button>
        <button type="button" data-action="delete-permanent-patient" class="bg-red-500 hover:bg-red-600 text-white font-bold py-2 px-4 rounded-lg text-sm">Excluir</button>
    `;

    // Load visit history
    try {
        const visitsSnap = await getDocs(query(
            collection(db, `institutions/${state.establishmentId}/permanent_records/${patientId}/visits`),
            orderBy('createdAt', 'desc')
        ));
        const visits = visitsSnap.docs.map(d => ({ id: d.id, ...d.data() }));
        const historyContainer = document.getElementById('patient-visit-history');
        if (historyContainer && visits.length > 0) {
            historyContainer.innerHTML = `
                <div class="bg-white p-4 rounded-lg shadow-md">
                    <h3 class="text-lg font-semibold mb-3 border-b pb-2">Histórico de Atendimentos (${visits.length})</h3>
                    <div class="space-y-2">
                        ${visits.map(v => `
                            <div class="flex items-center justify-between p-3 bg-gray-50 rounded-lg border">
                                <div>
                                    <span class="font-medium text-gray-800">${v.visitId || v.id}</span>
                                    <span class="text-sm text-gray-500 ml-2">${v.createdAt?.toDate?.().toLocaleDateString('pt-BR') || '-'}</span>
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
    } catch (err) {
        console.error('Error loading visit history:', err);
    }
}

function collectPatientFormData() {
    const getVal = (id) => { const el = document.getElementById(id); return el ? el.value.trim() : ''; };
    const getChecked = (id) => { const el = document.getElementById(id); return el ? el.checked : false; };

    return {
        nomeCompleto: getVal('nomeCompleto'),
        dataNascimento: getVal('dataNascimento'),
        sexo: document.querySelector('input[name="sexo"]:checked')?.value || '',
        cns: getVal('cns'),
        cpf: getVal('cpf'),
        nomeMae: getChecked('mae-nao-consta') ? 'NÃO CONSTA' : getVal('nomeMae'),
        maeNaoConsta: getChecked('mae-nao-consta'),
        nomePai: getChecked('pai-nao-consta') ? 'NÃO CONSTA' : getVal('nomePai'),
        paiNaoConsta: getChecked('pai-nao-consta'),
        nacionalidade: getVal('nacionalidade'),
        municipioNascimento: getVal('municipioNascimento'),
        ufNascimento: getVal('ufNascimento'),
        cep: getVal('cep'),
        logradouro: getVal('logradouro'),
        numero: getChecked('sem-numero') ? 'S/N' : getVal('numero'),
        semNumero: getChecked('sem-numero'),
        bairro: getVal('bairro'),
        complemento: getVal('complemento'),
        cidade: getVal('cidade'),
        uf: getVal('uf'),
        tel1: getVal('tel1'),
        tel2: getVal('tel2'),
        email: getVal('email'),
        updatedAt: new Date()
    };
}

async function handleSavePatient(action) {
    const form = document.getElementById('permanent-patient-form');
    if (!form.reportValidity()) return;

    const data = collectPatientFormData();
    if (!data.nomeCompleto) { Toast.error('Nome é obrigatório.'); return; }

    try {
        const collRef = collection(db, `institutions/${state.establishmentId}/permanent_records`);

        if (action === 'save-new-patient') {
            // Generate prontuário number
            const counterRef = doc(db, `institutions/${state.establishmentId}/counters`, 'prontuario');
            const counterSnap = await getDoc(counterRef);
            let nextNum = 1;
            if (counterSnap.exists()) {
                nextNum = (counterSnap.data().current || 0) + 1;
            }
            await setDoc(counterRef, { current: nextNum }, { merge: true });

            const prontuario = String(nextNum).padStart(8, '0');
            data.prontuario = prontuario;
            data.createdAt = new Date();
            data.institution_id = state.establishmentId;

            const newDocRef = await addDoc(collRef, data);
            state.cadastro.currentPatientId = newDocRef.id;

            document.getElementById('prontuario').value = prontuario;
            document.getElementById('form-title').textContent = 'Editar Cadastro';
            document.getElementById('form-buttons').innerHTML = `
                <button type="button" data-action="save-patient-changes" class="bg-blue-500 hover:bg-blue-600 text-white font-bold py-2 px-4 rounded-lg text-sm">Salvar Alterações</button>
                <button type="button" data-action="delete-permanent-patient" class="bg-red-500 hover:bg-red-600 text-white font-bold py-2 px-4 rounded-lg text-sm">Excluir</button>
            `;
            Toast.success(`Paciente cadastrado! Prontuário: ${prontuario}`);
        } else {
            // Update existing
            if (!state.cadastro.currentPatientId) { Toast.error('Nenhum paciente selecionado.'); return; }
            const docRef = doc(db, `institutions/${state.establishmentId}/permanent_records`, state.cadastro.currentPatientId);
            await updateDoc(docRef, data);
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
        document.getElementById('form-title').textContent = 'Novo Paciente';
        document.getElementById('form-buttons').innerHTML = `<button type="button" data-action="save-new-patient" class="bg-green-500 hover:bg-green-600 text-white font-bold py-2 px-4 rounded-lg text-sm">Salvar Novo</button>`;
    }
}

async function handleDeletePermanentPatient() {
    if (!state.cadastro.currentPatientId) return;
    showConfirmationModal('Excluir cadastro?', async () => {
        await deleteDoc(doc(db, `institutions/${state.establishmentId}/permanent_records`, state.cadastro.currentPatientId));
        hideModal();
        handleNewPatientForm();
        Toast.success('Excluído.');
    });
}

// Modais
function showModal(content) { dom.modalContent.innerHTML = content; dom.modal.classList.remove('hidden'); }
function hideModal() { dom.modal.classList.add('hidden'); dom.modalContent.innerHTML = ''; }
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

    if (hName) hName.textContent = state.config?.nomeInstituicao ?? 'Sistema de Atendimento';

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
    if (document.getElementById('local-room-select')) document.getElementById('local-room-select').value = saved.room || '';
    if (document.getElementById('local-doc-name')) document.getElementById('local-doc-name').value = saved.name || '';
    if (document.getElementById('local-doc-crm')) document.getElementById('local-doc-crm').value = saved.crm || '';
    if (document.getElementById('local-doc-uf')) document.getElementById('local-doc-uf').value = saved.uf || '';
    if (document.getElementById('local-doc-cns')) document.getElementById('local-doc-cns').value = saved.cns || '';
    if (document.getElementById('local-doc-council-custom')) document.getElementById('local-doc-council-custom').value = saved.councilCustomAcronym || '';
}

window.saveDoctorLocalSettings = function () {
    const settings = {
        room: document.getElementById('local-room-select')?.value || '',
        name: document.getElementById('local-doc-name')?.value || '',
        crm: document.getElementById('local-doc-crm')?.value || '',
        uf: document.getElementById('local-doc-uf')?.value || '',
        cns: document.getElementById('local-doc-cns')?.value || '',
        councilCustomAcronym: document.getElementById('local-doc-council-custom')?.value?.trim() || ''
    };
    localStorage.setItem('doctorSettings', JSON.stringify(settings));
    Toast.success('Dados do profissional salvos neste computador!');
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
        await setDoc(doc(db, `institutions/${state.establishmentId}/currentAnnouncement/latest`), { text, createdAt: serverTimestamp() });
        AudioService.speak(text, state.config.ttsVolume);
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

async function handlePrintPatientSheet() {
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
        const response = await fetch('src/docs/FICHA-ATEND.html');
        if (!response.ok) {
            showToast('Erro ao carregar o modelo da ficha. Verifique se o arquivo /docs/FICHA-ATEND.html existe.', 'error');
            return;
        }
        const template = await response.text();

        const printWindow = window.open('', '_blank', 'height=800,width=800');
        printWindow.document.write(template);

        // Preencher dados da instituição
        printWindow.document.getElementById('ficha-logo1').src = state.config?.logo1_url || '';
        printWindow.document.getElementById('ficha-logo2').src = state.config?.logo2_url || '';
        printWindow.document.getElementById('ficha-nome-instituicao').textContent = state.config.nomeInstituicao || '';
        printWindow.document.getElementById('ficha-nome-mantenedora').textContent = state.config.nomeMantenedora || '';
        printWindow.document.getElementById('ficha-nome-mant-secundaria').textContent = state.config.nomeSecundaria || '';

        const fullAddress = [state.config.endereco, state.config.cidade, state.config.uf].filter(Boolean).join(' - ');
        const fullContact = [state.config.contato1, state.config.contato2].filter(Boolean).join(' / ');
        printWindow.document.getElementById('ficha-endereco-instituicao').textContent = `${fullAddress} Fone: ${fullContact}`;

        // Preencher dados do atendimento
        const now = new Date();
        printWindow.document.getElementById('ficha-data').value = now.toISOString().split('T')[0];
        printWindow.document.getElementById('ficha-horario').value = now.toTimeString().split(' ')[0].substring(0, 5);
        printWindow.document.getElementById('ficha-prontuario').value = patient.prontuario || '';

        // Preencher dados do paciente
        printWindow.document.getElementById('ficha-nome-paciente').value = patient.nomeCompleto || '';
        if (patient.sexo === 'F') printWindow.document.getElementById('ficha-sexo-f').checked = true;
        if (patient.sexo === 'M') printWindow.document.getElementById('ficha-sexo-m').checked = true;
        printWindow.document.getElementById('ficha-data-nascimento').value = patient.dataNascimento || '';
        if (patient.dataNascimento) printWindow.document.getElementById('ficha-idade').value = calculateAge(patient.dataNascimento);
        printWindow.document.getElementById('ficha-cpf').value = patient.cpf || '';
        printWindow.document.getElementById('ficha-cns').value = patient.cns || '';
        printWindow.document.getElementById('ficha-nome-mae').value = patient.nomeMae || '';
        printWindow.document.getElementById('ficha-telefone').value = patient.tel1 || patient.tel2 || '';
        printWindow.document.getElementById('ficha-endereco').value = `${patient.logradouro || ''}, ${patient.numero || ''}`;
        printWindow.document.getElementById('ficha-bairro').value = patient.bairro || '';
        printWindow.document.getElementById('ficha-municipio').value = patient.cidade || '';

        printWindow.document.close();

        printWindow.onload = function () {
            setTimeout(function () {
                printWindow.print();
                printWindow.close();
            }, 250); // Um pequeno atraso para garantir que as imagens carreguem
        };

    } catch (error) {
        console.error("Erro ao imprimir ficha:", error);
        showToast('Ocorreu um erro inesperado ao gerar a ficha.', 'error');
    }
}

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

    list.innerHTML = window.savedPrescriptions.map((p, index) => `
        <div class="flex justify-between items-center bg-gray-50 p-3 border rounded shadow-sm hover:shadow transition mb-2">
            <div class="flex items-center gap-3">
                <span class="text-2xl bg-blue-100 p-2 rounded-lg text-blue-600">📄</span>
                <div>
                    <div class="text-xs text-gray-400">${p.date} às ${p.time}</div>
                    <div class="font-bold text-sm text-gray-800 line-clamp-1">${p.summary || 'Receita Médica'}</div>
                </div>
            </div>
            <div class="flex gap-2">
                <button onclick="window.printSavedPrescription(${index})" class="text-purple-600 hover:text-purple-800 p-2 bg-purple-100 hover:bg-purple-200 rounded transition" title="Imprimir Receita">🖨️</button>
                
                <button onclick="window.viewPrescription(${index})" class="text-blue-500 hover:text-blue-700 p-2 bg-blue-100 rounded" title="Visualizar">👁️</button>
                <button onclick="window.editPrescription(${index})" class="text-yellow-600 hover:text-yellow-700 p-2 bg-yellow-100 rounded" title="Editar">✏️</button>
                <button onclick="window.deletePrescription(${index})" class="text-red-500 hover:text-red-700 p-2 bg-red-100 rounded" title="Excluir">🗑️</button>
            </div>
        </div>
    `).join('');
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
        gender: btn.dataset.gender || ''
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

    // Limpa a função de salvar, pois é só visualização
    state.prescModal.onSave = null;

    // 3. ABRIR COM DADOS REAIS: Passamos o "p.patient" em vez do texto genérico
    state.prescModal.open(p.patient);

    state.prescModal.items = [...p.items]; // Injeta os itens salvos
    state.prescModal.refreshList();

    // Esconde o botão de salvar durante a visualização
    const btnSave = document.getElementById('btn-save-presc');
    if (btnSave) btnSave.style.display = 'none';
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

    const patientDataParaEdicao = { ...p.patient, receitaId: p.id };
    state.prescModal.open(patientDataParaEdicao);
    state.prescModal.items = [...p.items];
    state.prescModal.refreshList();
};

window.deletePrescription = function (index) {
    const patientId = window.savedPrescriptions[index].patient.id;
    showConfirmationModal("Tem certeza que deseja excluir esta receita?", async () => {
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
function handleFinalizeAttendance() {
    if (confirm("Deseja finalizar o atendimento? Não será possível editar ou excluir receitas geradas após a finalização.")) {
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
    state.prescModal.open(p.patient);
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
        gender: btn.dataset.gender || ''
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
            cid: certData.cid,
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

    // Injeta os dados no formulário
    setTimeout(() => {
        const textEl = document.getElementById('cert-final-text');
        const cidEl = document.getElementById('cert-cid');
        const cidContainer = document.getElementById('cid-container');

        if (cert.days) document.getElementById('cert-days').value = cert.days;
        if (cert.date) document.getElementById('cert-start-date').value = cert.date;
        if (cert.companion) {
            document.getElementById('companion-container').classList.remove('hidden');
            document.getElementById('cert-companion').value = cert.companion;
        }

        if (textEl) {
            textEl.value = cert.text || '';
            state.certModal.isManuallyEdited = true;
        }
        if (cidEl && cert.cid) {
            cidContainer.classList.remove('hidden');
            cidEl.value = cert.cid;
        }

        // Esconde botões desnecessários na visualização
        const btnSaveTemplate = document.getElementById('btn-save-cert-template');
        const btnSaveHistory = document.getElementById('btn-save-cert');
        if (btnSaveTemplate) btnSaveTemplate.style.display = 'none';
        if (btnSaveHistory) btnSaveHistory.style.display = 'none'; // <-- NOVO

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
        window.savedCertificates[index].cid = updatedData.cid;

        // <-- NOVOS CAMPOS ADICIONADOS AQUI -->
        window.savedCertificates[index].days = updatedData.days;
        window.savedCertificates[index].date = updatedData.date;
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

    // Injeta os dados para edição
    setTimeout(() => {
        const textEl = document.getElementById('cert-final-text');
        const cidEl = document.getElementById('cert-cid');
        const cidContainer = document.getElementById('cid-container');

        if (cert.days) document.getElementById('cert-days').value = cert.days;
        if (cert.date) document.getElementById('cert-start-date').value = cert.date;
        if (cert.companion) {
            document.getElementById('companion-container').classList.remove('hidden');
            document.getElementById('cert-companion').value = cert.companion;
        }

        if (textEl) {
            textEl.value = cert.text || '';
            state.certModal.isManuallyEdited = true;
            // Atualiza a prévia visual logo ao abrir a edição
            if (state.certModal.updatePreviewIfActive) state.certModal.updatePreviewIfActive();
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

    window.autoSaveTriageTimer = setTimeout(async () => {
        try {
            const triageData = window.collectTriageData();
            const updates = { triageData: triageData };

            const gender = document.querySelector('input[name="sex"]:checked')?.value;
            if (gender) updates.gender = gender;

            const isPriority = document.getElementById('triage-is-priority')?.checked;
            if (isPriority !== undefined) updates.isPriority = isPriority;

            const selectedRiskInput = document.getElementById('triage_selected_risk');
            if (selectedRiskInput && selectedRiskInput.value) {
                updates.priority = parseInt(selectedRiskInput.value);
            }

            // Apenas atualiza silenciosamente
            await updateDoc(doc(db, `institutions / ${state.establishmentId}/patients`, window.selectedTriagePatientId), updates);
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
    const sexInput = document.querySelector('input[name="sex"]:checked');
    if (!sexInput) {
        Toast.error('A marcação de Sexo (Masc/Fem/Indet.) é obrigatória.');
        return;
    }
    const gender = sexInput.value;

    if (!triageData.queixaPrincipal || triageData.queixaPrincipal.trim() === '') {
        Toast.error('A Queixa Principal é obrigatória.');
        return;
    }

    if (!triageData.alergias || triageData.alergias.trim() === '') {
        Toast.error('O campo de Alergias é obrigatório (Use o botão "NEGA ALERGIAS" se necessário).');
        return;
    }

    try {
        await updatePatientStatus(patientId, 'aguardando-atendimento', {
            priority: priority,
            triageData: triageData,
            gender: gender,
            isPriority: document.getElementById('triage-is-priority')?.checked || false,
            triageTimestamp: serverTimestamp(),
            triagedBy: state.user.uid
        });

        Toast.success('Triagem concluída com sucesso!');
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

// --- NOVA LÓGICA DO MÉDICO (Prontuário Lateral) ---
window.selectedDoctorPatientId = null;

window.selectDoctorPatient = function (id) {
    // 1. LIMPEZA OBRIGATÓRIA DE ESTADO CLÍNICO (Prevenção de State Bleeding)
    window.savedPrescriptions = [];
    window.savedCertificates = [];
    window._pendingExams = {};
    window._examModality = {};

    // 2. Lógica de UI (Abrir/Fechar painel lateral)
    if (window.selectedDoctorPatientId === id) {
        window.selectedDoctorPatientId = null;
        state.doctorQueueCollapsed = false;
    } else {
        window.selectedDoctorPatientId = id;
        state.doctorQueueCollapsed = true;
    }
    render();
};

window.toggleDoctorQueue = function () {
    state.doctorQueueCollapsed = !state.doctorQueueCollapsed;
    render();
};

window.importVitalsToNotes = function () {
    const activeP = state.patients.find(p => (p.status === 'em-atendimento' || p.status === 'em-retorno') && p.attendedBy === state.user.uid);
    if (!activeP || !activeP.triageData) { Toast.info('Sem dados de triagem para importar.'); return; }

    const evolField = document.getElementById('doctor_evolution');
    if (!evolField) return;

    const t = activeP.triageData;
    let text = "\nSINAIS VITAIS ADMISSIONAIS:\n";
    const parts = [];
    if (t.pressao) parts.push(`PA: ${t.pressao} mmHg`);
    if (t.fc) parts.push(`FC: ${t.fc} bpm`);
    if (t.fr) parts.push(`FR: ${t.fr} irpm`);
    if (t.temp) parts.push(`Temp: ${t.temp} °C`);
    if (t.hgt) parts.push(`HGT: ${t.hgt} mg/dL`);
    if (t.spo2) parts.push(`SpO2: ${t.spo2}%${t.spo2_comp ? ` (${t.spo2_comp})` : ''}`);
    if (t.peso) parts.push(`Peso: ${t.peso} kg`);
    if (t.glasgowTotal) parts.push(`Glasgow: ${t.glasgowTotal}`);
    text += parts.join(", ") + ".\n";

    evolField.value = evolField.value ? evolField.value + '\n' + text : text;
    Toast.success('Sinais vitais importados para a evolução!');
};

window.setDoctorActiveTab = function (tabId) {
    // Hide all tab contents
    document.querySelectorAll('.doctor-tab-content').forEach(el => el.classList.add('hidden'));
    // Show selected tab content
    const activeContent = document.getElementById(`doctor-tab-${tabId}`);
    if (activeContent) activeContent.classList.remove('hidden');

    // Update tab button styles
    document.querySelectorAll('.doctor-tab').forEach(btn => {
        btn.classList.remove('bg-white', 'text-indigo-600', 'border-b-2', 'border-indigo-600');
        btn.classList.add('text-gray-500');
    });
    const activeBtn = document.querySelector(`.doctor-tab[data-tab="${tabId}"]`);
    if (activeBtn) {
        activeBtn.classList.remove('text-gray-500');
        activeBtn.classList.add('bg-white', 'text-indigo-600', 'border-b-2', 'border-indigo-600');
    }
};

window._consultationTimerInterval = null;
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
            timerEl.textContent = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
        }
    }, 1000);
};

window.finishDoctorConsultation = async function (patientId) {
    if (!patientId) return;

    const getVal = id => document.getElementById(id)?.value || '';

    // Read outcome selection
    const outcomeEl = document.querySelector('input[name="attendance-outcome"]:checked');
    const outcome = outcomeEl ? outcomeEl.value : 'alta-melhorada';
    const permDestEl = document.querySelector('input[name="permanencia-dest"]:checked');
    const permDest = permDestEl ? permDestEl.value : 'medicacao-observacao';

    const confirmText = outcome === 'alta-melhorada'
        ? 'Finalizar atendimento com Alta Melhorada?'
        : outcome === 'evasao'
            ? 'Registrar evasão do paciente?'
            : `Encaminhar paciente para ${permDest === 'exame-interno' ? 'Radiologia' : permDest === 'internamento' ? 'Internamento' : 'Medicação/Observação'}?`;

    showConfirmationModal(confirmText, async () => {
        window.isAttendanceFinalized = true;

        const doctorNotes = {
            evolution: getVal('doctor_evolution'),
            assessment: getVal('doctor_assessment'),
            cid: getVal('doctor_cid'),
            diagnosis: getVal('doctor_diagnosis')
        };

        const patient = state.patients.find(p => p.id === patientId);

        try {
            if (outcome === 'permanencia') {
                // Route patient based on permanência destination
                if (permDest === 'exame-interno') {
                    // Send to radiology queue (hospitalar)
                    await updateDoc(doc(db, `institutions/${state.establishmentId}/patients/${patientId}`), {
                        status: 'aguardando-rx-hospitalar',
                        doctorNotes,
                        attendedBy: null,
                        doctorFinishTimestamp: serverTimestamp(),
                        previousLocation: 'consultorio',
                        outcome: 'permanencia',
                        permanenciaDest: permDest
                    });
                    Toast.success('Paciente encaminhado para Radiologia.');
                } else if (permDest === 'internamento') {
                    // Send to inpatient queue
                    await updateDoc(doc(db, `institutions/${state.establishmentId}/patients/${patientId}`), {
                        status: 'aguardando-internamento',
                        doctorNotes,
                        attendedBy: null,
                        doctorFinishTimestamp: serverTimestamp(),
                        previousLocation: 'consultorio',
                        outcome: 'permanencia',
                        permanenciaDest: permDest
                    });
                    Toast.success('Paciente encaminhado para Internamento (Aguardando Vaga).');
                } else {
                    // Send to nursing station (medicação/observação)
                    await updateDoc(doc(db, `institutions/${state.establishmentId}/patients/${patientId}`), {
                        status: 'em-enfermaria',
                        doctorNotes,
                        attendedBy: null,
                        doctorFinishTimestamp: serverTimestamp(),
                        previousLocation: 'consultorio',
                        outcome: 'permanencia',
                        permanenciaDest: permDest,
                        nursingType: 'observacao'
                    });
                    Toast.success('Paciente encaminhado para Medicação/Observação.');
                }
            } else {
                // Alta Melhorada or Evasão — archive
                const archiveStatus = outcome === 'evasao' ? 'evadido' : 'atendido';
                await archiveAndRemovePatient(patientId, {
                    status: archiveStatus,
                    receitas: window.savedPrescriptions,
                    atestados: window.savedCertificates,
                    hospitalPrescriptions: patient?.hospitalPrescriptions || [],
                    imagingRequests: patient?.imagingRequests || [],
                    doctorNotes: doctorNotes,
                    attendedBy: state.user.uid,
                    outcome: outcome,
                    finishTimestamp: serverTimestamp()
                });
            }

            window.savedPrescriptions = [];
            window.savedCertificates = [];
            window.selectedDoctorPatientId = null;
            if (window._consultationTimerInterval) clearInterval(window._consultationTimerInterval);

            hideModal();
            render();
        } catch (error) {
            console.error("Erro ao finalizar atendimento:", error);
            Toast.error('Erro ao finalizar atendimento.');
        }
    });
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
                await archiveAndRemovePatient(adm.patientId, { status: 'alta-internamento' });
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

        detail.innerHTML = `
            <div class="flex justify-between items-start mb-6 border-b pb-4">
                <div>
                    <h3 class="text-xl font-black text-gray-900">${p.nomeCompleto || 'Sem nome'}</h3>
                    <p class="text-sm text-gray-500 mt-1">Prontuário: <span class="text-amber-600 font-mono font-bold">${p.prontuario || '-'}</span></p>
                </div>
                <button onclick="document.getElementById('same-patient-detail').classList.add('hidden')" class="text-gray-400 hover:text-gray-600 p-2 bg-gray-100 rounded-lg hover:bg-gray-200 transition">
                    <i data-lucide="x" class="w-5 h-5"></i>
                </button>
            </div>
            <div class="grid grid-cols-2 md:grid-cols-4 gap-6 text-sm">
                <div><span class="text-gray-400 text-[10px] font-bold uppercase tracking-wider block mb-1">Data Nasc.</span><span class="text-gray-800 font-medium">${p.dataNascimento || '-'}</span></div>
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
        `;
    } catch (err) {
        console.error(err);
        detail.innerHTML = `<p class="text-red-500">Erro: ${err.message}</p>`;
    }
    if (window.lucide) window.lucide.createIcons();
}

// Estado local do módulo de farmácia
state.pharmacy = {
    locationId: '',
    currentTab: 'dispensation-queue', // 'dispensation-queue' | 'local-stock'
    inventories: {},
    locations: []
};

function openAddStockModal() {
    const modal = document.getElementById('modal-add-stock');
    if (!modal) return;

    // Reset Form
    document.getElementById('form-add-stock').reset();
    document.getElementById('stock-search-results').classList.add('hidden');
    document.getElementById('stock-selected-preview').classList.add('hidden');
    document.getElementById('stock-details-section').classList.add('hidden');

    // Strict Inventory Fields
    const strictSection = document.getElementById('strict-inventory-fields');
    if (state.config.strict_inventory_control) {
        strictSection.classList.remove('hidden');
        strictSection.classList.add('grid');
    } else {
        strictSection.classList.add('hidden');
        strictSection.classList.remove('grid');
    }

    modal.classList.remove('hidden');
    requestAnimationFrame(() => {
        modal.classList.remove('opacity-0');
        modal.children[0].classList.remove('scale-95');

        // Focar no campo de busca ou no campo de barras se estrito
        if (state.config.strict_inventory_control) {
            document.getElementById('stock-barcode')?.focus();
        } else {
            document.getElementById('stock-search-input')?.focus();
        }
    });

    // Setup autocomplete one time
    if (!modal.dataset.listenerAttached) {
        modal.dataset.listenerAttached = 'true';
        setupStockAutocomplete();
    }
}

function closeAddStockModal() {
    const modal = document.getElementById('modal-add-stock');
    if (!modal) return;
    modal.classList.add('opacity-0');
    modal.children[0].classList.add('scale-95');
    setTimeout(() => {
        modal.classList.add('hidden');
    }, 300);
}

function setupStockAutocomplete() {
    const searchInput = document.getElementById('stock-search-input');
    const resultsDiv = document.getElementById('stock-search-results');
    let debounceTimer;

    searchInput.addEventListener('input', (e) => {
        clearTimeout(debounceTimer);
        const term = e.target.value.trim().toLowerCase();

        if (term.length < 3) {
            resultsDiv.classList.add('hidden');
            return;
        }

        debounceTimer = setTimeout(async () => {
            try {
                // Em produção usar text-search como Algolia, ou Array-contains query no Search Terms
                // Aqui faremos uma query por `name` ou search_terms se houver index (aprox)
                // O Ideal para autocomplete parcial é puxar uns docs e iterar no front pra esse MVP
                const catalogRef = collection(db, 'global_medication_catalog');

                // Firestore limit is usually exact match or array contains. To emulate LIKE '%term%' we fetch a chunk and filter
                // Alternativa melhor para firebase MVPs: where('search_terms', 'array-contains', term) - requires writing terms
                const q = query(catalogRef, limit(100));
                const snap = await getDocs(q);

                const matches = [];
                snap.forEach(d => {
                    const data = d.data();
                    const nameLower = (data.name || '').toLowerCase();
                    const sigtap = (data.sigtap_code || '').toLowerCase();
                    const tuss = (data.tuss_code || '').toLowerCase();

                    if (nameLower.includes(term) || sigtap.includes(term) || tuss.includes(term)) {
                        matches.push({ id: d.id, ...data });
                    }
                });

                if (matches.length > 0) {
                    resultsDiv.innerHTML = matches.slice(0, 8).map(m => `
                        <div class="px-4 py-3 hover:bg-slate-50 cursor-pointer border-b border-slate-100 last:border-0" data-catalog-id="${m.id}" data-catalog-json='${JSON.stringify(m).replace(/'/g, "&apos;")}'>
                            <p class="text-sm font-bold text-slate-800">${m.name}</p>
                            <p class="text-xs text-slate-500">${m.concentration || ''} - ${m.form || ''} | SIGTAP: ${m.sigtap_code || 'N/A'}</p>
                        </div>
                    `).join('');
                    resultsDiv.classList.remove('hidden');

                    // Bind clicks
                    Array.from(resultsDiv.children).forEach(child => {
                        child.addEventListener('click', () => {
                            const data = JSON.parse(child.dataset.catalogJson);
                            selectStockAutocomplete(data);
                            resultsDiv.classList.add('hidden');
                            searchInput.value = '';
                        });
                    });
                } else {
                    resultsDiv.innerHTML = `<div class="p-4 text-sm text-slate-500 text-center">Nenhum medicamento encontrado.</div>`;
                    resultsDiv.classList.remove('hidden');
                }

            } catch (err) {
                console.error("Autocomplete Erro:", err);
            }
        }, 400);
    });
}

function selectStockAutocomplete(item) {
    document.getElementById('stock-details-section').classList.remove('hidden');
    document.getElementById('stock-selected-preview').classList.remove('hidden');
    document.getElementById('btn-save-stock').disabled = false;

    document.getElementById('preview-med-name').textContent = item.name;
    document.getElementById('preview-med-desc').textContent = `${item.concentration} - ${item.form}`;
    document.getElementById('preview-med-sigtap').textContent = `SIGTAP: ${item.sigtap_code || '-'}`;
    document.getElementById('preview-med-class').textContent = item.therapeutic_class || 'S/ Classe';

    document.getElementById('stock-hidden-item-id').value = item.id;
    document.getElementById('stock-hidden-item-data').value = JSON.stringify(item);

    // Auto-fill manufacturer if available
    const mnfInput = document.getElementById('stock-manufacturer');
    if (mnfInput) {
        mnfInput.value = item.default_manufacturer || item.trade_name || '';
    }

    document.getElementById('stock-unit-label').textContent = item.form?.substring(0, 2).toUpperCase() || 'UN';

    // Focus no próximo campo obrigatório
    if (state.config.strict_inventory_control && !document.getElementById('stock-barcode').value) {
        document.getElementById('stock-barcode').focus();
    } else {
        document.getElementById('stock-quantity-in').focus();
    }
}

// Global click wireup for save button inside modal (cannot easily use dataset inside a form without preventDefault tricks)
document.addEventListener('DOMContentLoaded', () => {
    // We bind it globally since UI injected via html string replaces
    document.body.addEventListener('click', async (e) => {
        if (e.target.closest('#btn-save-stock')) {
            e.preventDefault();
            await saveAddStock();
        }
        if (e.target.closest('#btn-confirm-return')) {
            e.preventDefault();
            await confirmMedicationReturn();
        }
    });
});

async function saveAddStock() {
    if (!state.pharmacy.locationId) {
        Toast.error('Selecione uma farmácia de destino antes de continuar.');
        return;
    }

    const medId = document.getElementById('stock-hidden-item-id').value;
    const medDataRaw = document.getElementById('stock-hidden-item-data').value;
    const quantityIn = parseInt(document.getElementById('stock-quantity-in').value || '0', 10);
    const unitCost = parseFloat(document.getElementById('stock-unit-cost').value || '0');

    if (!medId || quantityIn <= 0) {
        Toast.error('Selecione um medicamento válido e informe uma quantidade maior que zero.');
        return;
    }

    const btn = document.getElementById('btn-save-stock');
    btn.disabled = true;
    btn.innerHTML = '<i data-lucide="loader-2" class="w-4 h-4 animate-spin"></i> Salvando...';
    if (window.lucide) window.lucide.createIcons();

    try {
        const invRef = doc(db, `institutions/${state.establishmentId}/inventories`, state.pharmacy.locationId);

        let batchInfo = null;
        if (state.config.strict_inventory_control) {
            const barcode = document.getElementById('stock-barcode').value.trim();
            const batchNum = document.getElementById('stock-batch-number').value.trim().toUpperCase();
            const expDate = document.getElementById('stock-expiration-date').value;
            const manufacturer = document.getElementById('stock-manufacturer').value.trim();

            if (!batchNum || !expDate || !manufacturer) {
                throw new Error("Modo Rigoroso exige Fabricante, Lote e Data de Validade preenchidos.");
            }
            batchInfo = { barcode, batchNum, expDate, manufacturer, quantity: quantityIn, unitCost };
        }

        const medData = JSON.parse(medDataRaw);

        await runTransaction(db, async (transaction) => {
            const invDoc = await transaction.get(invRef);

            if (!invDoc.exists()) {
                // Initialize if not exists
                const initialData = { balances: {}, batches: {}, itemsMetadata: {} };
                initialData.balances[medData.name] = quantityIn;
                initialData.itemsMetadata[medData.name] = {
                    is_high_alert: medData.is_high_alert || false,
                    storage_condition: medData.storage_condition || '',
                    control_type: medData.control_type || '',
                    therapeutic_class: medData.therapeutic_class || ''
                };

                if (batchInfo) {
                    initialData.batches[medData.name] = [{ ...batchInfo, addedAt: serverTimestamp() }];
                }

                transaction.set(invRef, {
                    ...initialData,
                    locationName: state.pharmacy.locations.find(l => l.id === state.pharmacy.locationId)?.name || 'Farmácia',
                    updatedAt: serverTimestamp()
                });
            } else {
                const data = invDoc.data();
                const balances = data.balances || {};
                const batchesMap = data.batches || {};

                // Atualizar Saldo Total Simplificado
                balances[medData.name] = (balances[medData.name] || 0) + quantityIn;

                // Se Modo Rigoroso, atualiza lista de lotes (FEFO arrays)
                if (batchInfo) {
                    const itemBatches = batchesMap[medData.name] || [];

                    // Verifica se já existe o mesmo lote e funde quantidades ou apenas apensa?
                    // Para rastreabilidade financeira (custos diferentes), geralmente apensa os logs ou junta se o custo/lote for exatamente o mesmo.
                    // Aqui faremos um append simples para permitir múltiplas entradas.
                    itemBatches.push({ ...batchInfo, addedAt: new Date().getTime() });

                    // Ordena sempre FEFO (First-Expire First-Out)
                    itemBatches.sort((a, b) => new Date(a.expDate) - new Date(b.expDate));

                    batchesMap[medData.name] = itemBatches;
                }

                const metaMap = data.itemsMetadata || {};
                metaMap[medData.name] = {
                    is_high_alert: medData.is_high_alert || false,
                    storage_condition: medData.storage_condition || '',
                    control_type: medData.control_type || '',
                    therapeutic_class: medData.therapeutic_class || ''
                };

                transaction.update(invRef, {
                    balances,
                    itemsMetadata: metaMap,
                    ...(batchInfo ? { batches: batchesMap } : {}),
                    updatedAt: serverTimestamp()
                });
            }
        });

        Toast.success('Estoque Atualizado!');
        closeAddStockModal();
        initPharmacyModule();

    } catch (err) {
        console.error("Add Stock Error:", err);
        Toast.error(err.message || "Erro ao salvar estoque.");
    } finally {
        btn.disabled = false;
        btn.innerHTML = '<i data-lucide="check" class="w-4 h-4"></i> Confirmar Entrada';
        if (window.lucide) window.lucide.createIcons();
    }
}

async function initPharmacyModule() {
    if (!state.establishmentId) return;
    const container = document.getElementById('pharmacy-content-area');
    const select = document.getElementById('pharmacy-location-select');
    if (!container || !select) return;

    if (window.lucide) window.lucide.createIcons();

    try {
        // 1. Load Locations with Stock (Query simplificada, sem orderBy para evitar complex index error)
        const q = query(collection(db, 'hospital_locations'), where('institution_id', '==', state.establishmentId), where('has_stock', '==', true));
        const locSnap = await getDocs(q);

        state.pharmacy.locations = locSnap.docs.map(d => ({ id: d.id, ...d.data() }));

        if (state.pharmacy.locations.length === 0) {
            select.innerHTML = '<option value="" disabled selected class="text-red-500">Nenhum ambiente configurado como Estoque/Farmácia. Peça ao administrador para criar uma Farmácia no menu Estrutura.</option>';
            select.disabled = true;
            select.classList.add('border-red-300', 'bg-red-50', 'text-red-600');

            container.innerHTML = `
                <div class="h-full flex flex-col items-center justify-center text-red-400 p-8 text-center">
                    <i data-lucide="alert-triangle" class="w-16 h-16 mb-4 text-red-300"></i>
                    <p class="text-lg font-bold text-red-600">Nenhuma Farmácia Encontrada</p>
                    <p class="text-sm mt-2 text-red-500">O sistema requer pelo menos um Ambiente (Typology) configurado com "Possui Estoque".</p>
                </div>
            `;
            if (window.lucide) window.lucide.createIcons();
            return; // Interrompe o fluxo sem exibir tela principal quebrada
        }

        // Reseta caso venha de erro anterior
        select.disabled = false;
        select.classList.remove('border-red-300', 'bg-red-50', 'text-red-600');

        // Populate select
        select.innerHTML = '<option value="">Selecione uma Farmácia...</option>' +
            state.pharmacy.locations.map(l => `<option value="${l.id}">${l.name}</option>`).join('');

        // Restore previous selection if valid
        if (state.pharmacy.locationId && state.pharmacy.locations.find(l => l.id === state.pharmacy.locationId)) {
            select.value = state.pharmacy.locationId;
        } else {
            state.pharmacy.locationId = select.value;
        }

        // Listener for select change
        select.removeEventListener('change', onPharmacyLocationChange); // prevent duplicates
        select.addEventListener('change', onPharmacyLocationChange);

        // 2. Load Inventories (local stock state)
        container.innerHTML = `<div class="p-6 text-center text-slate-400"><i data-lucide="loader-2" class="w-6 h-6 animate-spin inline-block mb-2"></i><br>Consultando saldos...</div>`;
        if (window.lucide) window.lucide.createIcons();

        const invSnap = await getDocs(collection(db, `institutions/${state.establishmentId}/inventories`));
        state.pharmacy.inventories = {};
        invSnap.docs.forEach(d => { state.pharmacy.inventories[d.id] = d.data(); });

        // 3. Render current tab
        renderPharmacyCurrentTab();

    } catch (err) {
        console.error("Erro no módulo Farmácia:", err);
        Toast.error("Erro ao carregar locais.");
        if (select) {
            select.innerHTML = '<option value="">Erro de Carregamento</option>';
            select.disabled = true;
            select.classList.add('border-red-300', 'bg-red-50', 'text-red-600');
        }
        container.innerHTML = `<div class="p-6 flex flex-col items-center text-center text-red-500 bg-red-50 rounded-xl m-6 border border-red-200">
            <i data-lucide="alert-circle" class="w-10 h-10 mb-2"></i>
            <p class="font-bold">Falha de Conexão ou Permissão</p>
            <p class="text-sm">${err.message}</p>
        </div>`;
        if (window.lucide) window.lucide.createIcons();
    }
}

function onPharmacyLocationChange(e) {
    state.pharmacy.locationId = e.target.value;
    renderPharmacyCurrentTab();
}

function handlePharmacyTabSwitch(tabName) {
    state.pharmacy.currentTab = tabName;

    // Update UI tabs
    document.querySelectorAll('.pharmacy-tab-btn').forEach(btn => {
        if (btn.dataset.tab === tabName) {
            btn.classList.add('border-violet-600', 'text-violet-600', 'bg-slate-50');
            btn.classList.remove('border-transparent', 'text-slate-500');
        } else {
            btn.classList.remove('border-violet-600', 'text-violet-600', 'bg-slate-50');
            btn.classList.add('border-transparent', 'text-slate-500');
        }
    });

    renderPharmacyCurrentTab();
}

async function renderPharmacyCurrentTab() {
    const container = document.getElementById('pharmacy-content-area');
    if (!container) return;

    if (state.pharmacy.currentTab === 'dispensation-queue') {
        renderPharmacyDispensationQueue(container);
    } else if (state.pharmacy.currentTab === 'local-stock') {
        renderPharmacyLocalStock(container);
    } else if (state.pharmacy.currentTab === 'returns') {
        renderPharmacyReturns(container);
    }
}

function renderPharmacyReturns(container) {
    if (!state.pharmacy.locationId) {
        container.innerHTML = `
            <div class="h-full flex flex-col items-center justify-center text-slate-400 p-8">
                <i data-lucide="map-pin" class="w-16 h-16 mb-4 text-slate-300"></i>
                <p class="text-lg">Selecione uma farmácia de operação antes de processar devoluções.</p>
            </div>`;
        if (window.lucide) window.lucide.createIcons();
        return;
    }

    container.innerHTML = `
        <div class="max-w-4xl mx-auto">
            <div class="bg-white rounded-xl shadow-sm border border-slate-200 p-6 mb-6 relative overflow-hidden">
                <div class="absolute top-0 right-0 w-32 h-32 bg-rose-500/5 rounded-bl-full -z-10"></div>
                <h3 class="text-lg font-bold text-slate-800 flex items-center gap-2 mb-4">
                    <i data-lucide="search" class="w-5 h-5 text-rose-500"></i>
                    Buscar Conta de Paciente para Estorno
                </h3>
                
                <div class="flex gap-3">
                    <div class="relative flex-1">
                        <div class="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                            <i data-lucide="user" class="w-4 h-4 text-slate-400"></i>
                        </div>
                        <input type="text" id="pharmacy-return-search" placeholder="Digite o Prontuário, Nome ou Código do Leito..." 
                            class="w-full pl-10 pr-4 py-3 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:ring-2 focus:ring-rose-500 focus:border-transparent transition-all outline-none font-medium">
                    </div>
                    <button id="btn-search-returns" class="bg-rose-600 hover:bg-rose-700 text-white px-6 py-3 rounded-xl font-bold transition-colors shadow-sm flex items-center gap-2">
                        Buscar Fatura
                    </button>
                </div>
            </div>

            <div id="pharmacy-return-results" class="space-y-4">
                <div class="text-center p-8 border border-dashed border-slate-200 rounded-xl text-slate-400 bg-white/50">
                    <i data-lucide="receipt" class="w-12 h-12 mx-auto mb-3 opacity-50"></i>
                    <p>Faça uma busca para visualizar os medicamentos dispensados nas últimas horas.</p>
                </div>
            </div>
        </div>
    `;

    if (window.lucide) window.lucide.createIcons();

    const searchInput = document.getElementById('pharmacy-return-search');
    const searchBtn = document.getElementById('btn-search-returns');

    searchBtn.addEventListener('click', () => {
        const query = searchInput.value.trim();
        if (query) loadPatientBillingForReturn(query);
    });

    searchInput.addEventListener('keypress', (e) => {
        if (e.key === 'Enter') {
            const query = searchInput.value.trim();
            if (query) loadPatientBillingForReturn(query);
        }
    });
}

async function loadPatientBillingForReturn(searchQuery) {
    const resultsDiv = document.getElementById('pharmacy-return-results');
    const btn = document.getElementById('btn-search-returns');
    if (!resultsDiv) return;

    btn.disabled = true;
    btn.innerHTML = `<i data-lucide="loader-2" class="w-4 h-4 animate-spin"></i> Buscando...`;
    if (window.lucide) window.lucide.createIcons();

    try {
        const qStr = searchQuery.toLowerCase();
        // 1. Find the patient in 'internamentos_ativos' prioritizing local state
        let matchedPatient = null;
        for (const p of state.activeInpatients) {
            if (p.prontuario.toLowerCase() === qStr ||
                (p.nomeCompleto && p.nomeCompleto.toLowerCase().includes(qStr)) ||
                (p.bedCode && p.bedCode.toLowerCase() === qStr)) {
                matchedPatient = p;
                break;
            }
        }

        if (!matchedPatient) {
            resultsDiv.innerHTML = `
                <div class="p-6 text-center border border-rose-200 bg-rose-50 rounded-xl text-rose-600">
                    <i data-lucide="user-x" class="w-8 h-8 mx-auto mb-2 text-rose-400"></i>
                    <p class="font-bold">Paciente não encontrado</p>
                    <p class="text-sm text-rose-500">Certifique-se de que o paciente está internado (Ativo) e tente novamente.</p>
                </div>
            `;
            if (window.lucide) window.lucide.createIcons();
            return;
        }

        if (!matchedPatient.mirrorId) {
            resultsDiv.innerHTML = `
                <div class="p-6 text-center border border-amber-200 bg-amber-50 rounded-xl text-amber-600">
                    <i data-lucide="alert-triangle" class="w-8 h-8 mx-auto mb-2 text-amber-400"></i>
                    <p class="font-bold">Conta não vinculada</p>
                    <p class="text-sm text-amber-600">Este paciente não possui um espelho de faturamento ativo.</p>
                </div>
            `;
            if (window.lucide) window.lucide.createIcons();
            return;
        }

        // 2. Fetch "conta_paciente"
        const billingRef = collection(db, `institutions/${state.establishmentId}/internamentos_historico/${matchedPatient.mirrorId}/conta_paciente`);

        // Em um sistema real poderíamos filtrar via query where('category', '==', 'MEDICACAO'), aqui fazemos manual se o index não existir
        const billingSnap = await getDocs(billingRef);

        const validItems = [];
        billingSnap.forEach(d => {
            const item = d.data();
            // Apenas MEDICAÇÃO que tem quantidade > 0 e que não foi totalmente retornada
            if (item.category === 'MEDICACAO' && item.quantity > 0 && item.status !== 'RETURNED') {
                validItems.push({ id: d.id, ...item });
            }
        });

        if (validItems.length === 0) {
            resultsDiv.innerHTML = `
                <div class="p-6 text-center border border-slate-200 bg-slate-50 rounded-xl text-slate-500">
                    <i data-lucide="check-circle" class="w-8 h-8 mx-auto mb-2 text-slate-400"></i>
                    <p class="font-bold">Nenhum item faturado</p>
                    <p class="text-sm text-slate-500">O paciente ${matchedPatient.nomeCompleto} não possui medicamentos passíveis de devolução nesta conta.</p>
                </div>
            `;
            if (window.lucide) window.lucide.createIcons();
            return;
        }

        // 3. Render Table
        // Sort items: Most recent first (we can use timestamp if available, else fall back)
        validItems.sort((a, b) => (b.timestamp?.toMillis?.() || 0) - (a.timestamp?.toMillis?.() || 0));

        resultsDiv.innerHTML = `
            <div class="flex items-center gap-4 mb-4 bg-slate-100 p-4 rounded-xl border border-slate-200">
                <div class="w-12 h-12 bg-white rounded-lg flex items-center justify-center text-slate-600 font-bold shadow-sm">
                    ${(matchedPatient.nomeCompleto || 'P')[0]}
                </div>
                <div>
                    <h4 class="font-bold text-slate-800">${matchedPatient.nomeCompleto}</h4>
                    <p class="text-sm text-slate-500">Prontuário: <span class="font-mono text-slate-700">${matchedPatient.prontuario || '-'}</span> | Leito: <span class="font-bold text-slate-700">${matchedPatient.bedCode || '-'}</span></p>
                </div>
            </div>

            <div class="bg-white border text-left rounded-xl shadow-sm overflow-hidden">
                <table class="w-full text-left border-collapse">
                    <thead>
                        <tr class="bg-slate-50 border-b border-slate-200 text-slate-500 text-sm font-bold uppercase tracking-wider">
                            <th class="p-4">Medicamento / Item</th>
                            <th class="p-4">Dispensação</th>
                            <th class="p-4 text-center">Qtd Atual</th>
                            <th class="p-4 text-right">Ações</th>
                        </tr>
                    </thead>
                    <tbody class="text-sm border-slate-100">
                        ${validItems.map(item => `
                            <tr class="hover:bg-slate-50 border-b border-slate-100 last:border-0 transition-colors group">
                                <td class="p-4">
                                    <p class="font-bold text-slate-800">${item.serviceName}</p>
                                    ${item.dispensationBatch ? `<span class="inline-flex items-center text-[10px] bg-slate-100 text-slate-600 px-2 py-0.5 rounded mt-1 border border-slate-200 font-mono">Lote: ${item.dispensationBatch}</span>` : ''}
                                </td>
                                <td class="p-4 text-slate-500">
                                    <div class="flex flex-col">
                                        <span class="text-xs">${item.timestamp ? new Date(item.timestamp.toDate()).toLocaleString('pt-BR') : '-'}</span>
                                        <span class="text-[10px] text-slate-400 truncate w-32" title="${item.dispensationDesc || '-'}">${item.dispensationDesc || '-'}</span>
                                    </div>
                                </td>
                                <td class="p-4 text-center">
                                    <span class="inline-flex items-center justify-center min-w-[32px] px-2 py-1 rounded bg-slate-100 text-slate-700 font-black border border-slate-200">
                                        ${item.quantity}
                                    </span>
                                </td>
                                <td class="p-4 text-right">
                                    <button data-action="open-return-modal" 
                                            data-patient-id="${matchedPatient.mirrorId}" 
                                            data-bill-id="${item.id}"
                                            data-med-name="${item.serviceName}"
                                            data-max-qty="${item.quantity}"
                                            data-batch="${item.dispensationBatch || ''}"
                                            class="bg-white border border-rose-200 text-rose-600 hover:bg-rose-50 hover:text-rose-700 px-3 py-1.5 rounded-lg font-bold shadow-sm transition-colors text-xs opacity-0 group-hover:opacity-100 focus:opacity-100">
                                        Devolver
                                    </button>
                                </td>
                            </tr>
                        `).join('')}
                    </tbody>
                </table>
            </div>
        `;

        if (window.lucide) window.lucide.createIcons();

    } catch (err) {
        console.error("Erro listando devoluções:", err);
        Toast.error("Erro ao carregar conta do paciente.");
    } finally {
        btn.disabled = false;
        btn.innerHTML = `Buscar Fatura`;
    }
}

function renderPharmacyLocalStock(container) {
    if (!state.pharmacy.locationId) {
        container.innerHTML = `
            <div class="h-full flex flex-col items-center justify-center text-slate-400 p-8">
                <i data-lucide="map-pin" class="w-16 h-16 mb-4 text-slate-300"></i>
                <p class="text-lg">Selecione uma farmácia acima para visualizar o estoque local.</p>
            </div>`;
        if (window.lucide) window.lucide.createIcons();
        return;
    }

    const inventory = state.pharmacy.inventories[state.pharmacy.locationId];
    if (!inventory || !inventory.balances || Object.keys(inventory.balances).length === 0) {
        container.innerHTML = `
            <div class="h-full flex flex-col items-center justify-center text-slate-400 p-8">
                <i data-lucide="package-x" class="w-16 h-16 mb-4 text-slate-300"></i>
                <p class="text-lg">Esta farmácia não possui itens em estoque.</p>
            </div>`;
        if (window.lucide) window.lucide.createIcons();
        return;
    }

    // Retrieve Metadata if available
    const metadata = inventory.itemsMetadata || {};

    // Sort balances manually or just render
    const rows = Object.entries(inventory.balances).map(([medId, qt]) => {
        const isLow = qt < 10;
        const meta = metadata[medId] || {};

        let badgesHtml = '';
        if (meta.is_high_alert) badgesHtml += `<span class="px-2 py-0.5 rounded text-[10px] font-bold bg-red-100 text-red-700 border border-red-200" title="Medicamento de Alto Risco">Alto Risco</span>`;
        if (meta.storage_condition?.toLowerCase().includes('refriger') || meta.storage_condition?.toLowerCase().includes('2 a 8') || meta.storage_condition?.toLowerCase().includes('termol')) {
            badgesHtml += `<span class="px-2 py-0.5 rounded text-[10px] font-bold bg-blue-100 text-blue-700 border border-blue-200" title="Termolábil / Refrigerado">Refrigerado</span>`;
        }
        if (meta.control_type) {
            badgesHtml += `<span class="px-2 py-0.5 rounded text-[10px] font-bold bg-slate-800 text-slate-100 border border-slate-900" title="Controle Especial">Controlado</span>`;
        }

        return `
            <tr class="hover:bg-slate-50 transition border-b border-slate-100 last:border-0 font-medium">
                <td class="p-4">
                    <div class="flex flex-col">
                        <span class="text-slate-800">${medId} <span class="text-xs text-slate-400 font-normal ml-1">(Ativo/Descrição)</span></span>
                        <div class="flex gap-2 mt-1">
                            ${badgesHtml}
                        </div>
                    </div>
                </td>
                <td class="p-4 text-right">
                    <span class="inline-flex items-center justify-center px-3 py-1 rounded-full text-sm font-bold ${isLow ? 'bg-red-100 text-red-700' : 'bg-emerald-100 text-emerald-700'}">
                        ${qt} unw
                    </span>
                </td>
            </tr>
        `;
    }).join('');

    container.innerHTML = `
        <div class="flex flex-col sm:flex-row justify-between items-center mb-4 gap-4">
            <div class="flex gap-2">
                <button data-action="filter-stock" data-filter="all" class="px-3 py-1.5 text-xs font-bold bg-slate-100 border border-slate-300 rounded-lg text-slate-700 shadow-sm transition-colors">Todos</button>
                <button data-action="filter-stock" data-filter="refrigerated" class="px-3 py-1.5 text-xs font-bold bg-white border border-blue-200 rounded-lg text-blue-600 hover:bg-blue-50 hover:border-blue-300 shadow-sm flex items-center gap-1 transition-colors"><div class="w-2 h-2 rounded-full bg-blue-500"></div> Refrigerados</button>
                <button data-action="filter-stock" data-filter="controlled" class="px-3 py-1.5 text-xs font-bold bg-white border border-slate-300 rounded-lg text-slate-700 hover:bg-slate-100 shadow-sm flex items-center gap-1 transition-colors"><div class="w-2 h-2 rounded-full bg-slate-800"></div> Controlados</button>
            </div>
            
            <button data-action="open-add-stock" class="bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2 rounded-lg text-sm font-bold shadow-md transition-all flex items-center gap-2">
                <i data-lucide="plus-circle" class="w-4 h-4"></i> Adicionar Estoque
            </button>
        </div>
        <div class="bg-white border text-left rounded-xl shadow-sm overflow-hidden">
            <table class="w-full text-left border-collapse">
                <thead>
                    <tr class="bg-slate-50 border-b border-slate-200 text-slate-500 text-sm font-bold uppercase tracking-wider">
                        <th class="p-4">Medicamento / Item</th>
                        <th class="p-4 text-right">Qtd Atual</th>
                    </tr>
                </thead>
                <tbody>
                    ${rows}
                </tbody>
            </table>
        </div>
    `;
    if (window.lucide) window.lucide.createIcons();

    // Add Event Listeners to filters
    const filterBtns = container.querySelectorAll('[data-action="filter-stock"]');
    filterBtns.forEach(btn => {
        btn.addEventListener('click', (e) => {
            const filterType = e.currentTarget.dataset.filter;

            // Update active state class
            filterBtns.forEach(b => {
                const isAll = b.dataset.filter === 'all';
                b.className = isAll ?
                    'px-3 py-1.5 text-xs font-bold bg-white border border-slate-200 rounded-lg text-slate-600 hover:bg-slate-50 shadow-sm transition-colors' :
                    b.className.replace('bg-blue-100 border-blue-400 text-blue-800', 'bg-white border-blue-200 text-blue-600 hover:bg-blue-50')
                        .replace('bg-slate-200 border-slate-400 text-slate-900', 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100');
            });

            if (filterType === 'all') {
                e.currentTarget.className = "px-3 py-1.5 text-xs font-bold bg-slate-100 border border-slate-300 rounded-lg text-slate-700 shadow-sm transition-colors";
            } else if (filterType === 'refrigerated') {
                e.currentTarget.className = "px-3 py-1.5 text-xs font-bold bg-blue-100 border border-blue-400 rounded-lg text-blue-800 shadow-sm flex items-center gap-1 transition-colors";
            } else if (filterType === 'controlled') {
                e.currentTarget.className = "px-3 py-1.5 text-xs font-bold bg-slate-200 border border-slate-400 rounded-lg text-slate-900 shadow-sm flex items-center gap-1 transition-colors";
            }

            // Filter rows
            const trs = container.querySelectorAll('tbody tr');
            trs.forEach(tr => {
                if (filterType === 'all') {
                    tr.style.display = '';
                    return;
                }
                const html = tr.innerHTML.toLowerCase();
                const hasRefrig = html.includes('refrigerado');
                const hasCtrl = html.includes('controlado');

                if (filterType === 'refrigerated' && hasRefrig) {
                    tr.style.display = '';
                } else if (filterType === 'controlled' && hasCtrl) {
                    tr.style.display = '';
                } else {
                    tr.style.display = 'none';
                }
            });
        });
    });
}

function renderPharmacyDispensationQueue(container) {
    // Cross patients and active patients for pending dispensations
    let pendingPrescriptions = [];

    const aggregate = (patList) => {
        patList.forEach(pat => {
            if (pat.hospitalPrescriptions && Array.isArray(pat.hospitalPrescriptions)) {
                pat.hospitalPrescriptions.forEach((presc, idx) => {
                    if (presc.dispensationStatus === 'PENDING_DISPENSATION') {
                        pendingPrescriptions.push({ patient: pat, prescription: presc, index: idx });
                    }
                });
            }
        });
    };

    aggregate(state.patients);
    aggregate(state.activeInpatients);

    // Filter out duplicates if a patient exists in both (rare, but possible due to caching arrays)
    const uniquePending = Array.from(new Map(pendingPrescriptions.map(item => [item.prescription.createdAt + item.patient.id, item])).values());

    // Update Badge
    const badge = document.getElementById('pharmacy-queue-badge');
    if (badge) {
        badge.textContent = uniquePending.length;
        if (uniquePending.length > 0) badge.classList.remove('hidden');
        else badge.classList.add('hidden');
    }

    if (!state.pharmacy.locationId) {
        container.innerHTML = `
            <div class="h-full flex flex-col items-center justify-center text-slate-400 p-8 bg-white border rounded-xl border-dashed">
                <i data-lucide="alert-circle" class="w-16 h-16 mb-4 text-amber-300"></i>
                <p class="text-lg">Atenção Farmacêutico!</p>
                <p class="text-sm">Por favor, selecione em qual <strong>farmácia</strong> você está operando hoje no menu superior para poder realizar dispensações.</p>
            </div>`;
        if (window.lucide) window.lucide.createIcons();
        return;
    }

    if (uniquePending.length === 0) {
        container.innerHTML = `
            <div class="h-full flex flex-col items-center justify-center text-slate-400 p-8">
                <i data-lucide="check-circle-2" class="w-16 h-16 mb-4 text-emerald-300"></i>
                <p class="text-lg text-emerald-600 font-bold">Fila Vazia</p>
                <p class="text-sm text-slate-500">Nenhuma prescrição pendente de dispensação no momento.</p>
            </div>`;
        if (window.lucide) window.lucide.createIcons();
        return;
    }

    container.innerHTML = `
        <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            ${uniquePending.map(item => `
                <div class="bg-white border text-slate-800 rounded-xl overflow-hidden shadow-sm hover:shadow-md transition-shadow relative">
                    <div class="absolute top-0 right-0 p-3">
                        <span class="bg-amber-100 text-amber-700 text-[10px] font-black uppercase tracking-widest px-2 py-1 rounded-full shadow-sm animate-pulse">Pendente</span>
                    </div>
                    <div class="p-5 border-b bg-slate-50/50">
                        <div class="flex items-center gap-3 mb-2 pt-2">
                            <div class="w-10 h-10 bg-slate-200 text-slate-600 rounded-lg flex items-center justify-center font-bold">
                                ${(item.patient.name || item.patient.nomeCompleto || 'P')[0].toUpperCase()}
                            </div>
                            <div>
                                <p class="font-bold text-sm leading-tight text-slate-900">${item.patient.name || item.patient.nomeCompleto || 'Sem nome'}</p>
                                <p class="text-xs text-slate-500">Prontuário: <span class="font-mono text-slate-700">${item.patient.prontuario || '-'}</span></p>
                            </div>
                        </div>
                        <div class="text-[11px] text-slate-400 flex justify-between mt-3 font-medium">
                            <span>MÉDICO: Dr(a) Prescritor</span>
                            <span>${new Date(item.prescription.createdAt).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}</span>
                        </div>
                    </div>
                    <div class="p-5">
                        <p class="text-xs font-bold text-slate-400 uppercase tracking-widest mb-3">Itens Solicitados</p>
                        <ul class="space-y-3 mb-5">
                            ${(item.prescription.items || []).filter(it => it.category === 'medicamentos' || it.category === 'soros').map(med => `
                                <li class="flex justify-between items-start gap-2 border-b border-dashed border-slate-100 pb-2 last:border-0 last:pb-0">
                                    <div class="text-xs font-semibold text-slate-700">
                                        <i data-lucide="pill" class="w-3 h-3 inline-block text-violet-400 mr-1"></i>
                                        ${med.name}
                                    </div>
                                    <span class="text-[10px] bg-slate-100 text-slate-600 px-2 py-0.5 rounded font-bold whitespace-nowrap">${med.dose}</span>
                                </li>
                            `).join('')}
                            ${(item.prescription.items || []).filter(it => it.category === 'medicamentos' || it.category === 'soros').length === 0 ? '<li class="text-xs text-slate-400 italic">Sem medicamentos farmacológicos.</li>' : ''}
                        </ul>
                        
                        <button data-action="dispense-prescription" data-pat-id="${item.patient.id}" data-presc-index="${item.index}"
                            class="w-full bg-violet-600 hover:bg-violet-700 text-white font-bold py-3 rounded-xl transition shadow-sm text-sm flex items-center justify-center gap-2">
                            <i data-lucide="package-check" class="w-4 h-4"></i>
                            Dispensar Lote
                        </button>
                    </div>
                </div>
            `).join('')}
        </div>
    `;
    if (window.lucide) window.lucide.createIcons();
}

async function handleDispensePrescription(patientId, prescIndex) {
    if (!state.pharmacy.locationId) {
        Toast.error("Escolha a farmácia de operação antes de dispensar.");
        return;
    }

    const locName = state.pharmacy.locations.find(l => l.id === state.pharmacy.locationId)?.name || 'Local Desconhecido';

    showConfirmationModal(`Confirma a dispensação deste lote via <strong>${locName}</strong>? O estoque será deduzido automaticamente.`, async () => {
        try {
            // Check patient ref first
            let patRef = doc(db, `institutions/${state.establishmentId}/patients/${patientId}`);
            let patSnap = await getDoc(patRef);
            let isInternamento = false;

            // Fallback (se for internamento, procurar na outra colecao)
            if (!patSnap.exists()) {
                patRef = doc(db, `institutions/${state.establishmentId}/internamentos_ativos`, patientId);
                patSnap = await getDoc(patRef);
                isInternamento = patSnap.exists();
                if (!isInternamento) throw new Error("Paciente não encontrado no sistema ativo.");
            }

            const patData = patSnap.data();
            const prescs = [...(patData.hospitalPrescriptions || [])];
            const presc = prescs[prescIndex];

            if (!presc || presc.dispensationStatus === 'DISPENSED') {
                Toast.error('Prescrição inválida ou já dispensada.');
                hideModal();
                return;
            }

            // Filtrar apenas medicamentos e soros
            const pharmItems = (presc.items || []).filter(it => it.category === 'medicamentos' || it.category === 'soros');
            if (pharmItems.length === 0) {
                // Caso não tenha fármacos, apenas baixa a prescrição.
                presc.dispensationStatus = 'DISPENSED';
                await updateDoc(patSnap.ref, { hospitalPrescriptions: prescs });
                Toast.success('Prescrição não exigia itens da farmácia. Status atualizado.');
                hideModal();
                initPharmacyModule(); // recarrega a UI
                return;
            }

            // Transactional Check & Deduction
            const invRef = doc(db, `institutions/${state.establishmentId}/inventories`, state.pharmacy.locationId);

            // Aqui estamos usando o nome do medicamento temporariamente para debitar. (Em PROD seria ID do medicamento)
            const deductionMap = {};
            pharmItems.forEach(item => {
                const qtdStr = item.dose.replace(/\D/g, '');
                const qt = qtdStr ? parseInt(qtdStr) : 1;
                deductionMap[item.name] = (deductionMap[item.name] || 0) + qt;
            });

            await runTransaction(db, async (transaction) => {
                const invDoc = await transaction.get(invRef);
                if (!invDoc.exists()) throw new Error("Inventário não inicializado para este local.");
                const invData = invDoc.data();
                const balances = invData.balances || {};
                const batchesMap = invData.batches || {};

                // Validando estoque e deduzindo
                for (const [itemName, qtRequired] of Object.entries(deductionMap)) {
                    let currentBal = balances[itemName] || 0;
                    if (currentBal < qtRequired) {
                        throw new Error(`Estoque Insuficiente para '${itemName}'. Disp: ${currentBal}, Solicitado: ${qtRequired}`);
                    }

                    if (state.config.strict_inventory_control) {
                        let remainingToDeduct = qtRequired;
                        const itemBatches = batchesMap[itemName] || [];

                        // Garante ordenação FEFO
                        itemBatches.sort((a, b) => new Date(a.expDate) - new Date(b.expDate));

                        for (let i = 0; i < itemBatches.length && remainingToDeduct > 0; i++) {
                            const b = itemBatches[i];
                            if (b.quantity > 0) {
                                const deduction = Math.min(b.quantity, remainingToDeduct);
                                b.quantity -= deduction;
                                remainingToDeduct -= deduction;
                            }
                        }

                        if (remainingToDeduct > 0) {
                            throw new Error(`Inconsistência de Lotes: '${itemName}' tem saldo total mas não há lotes suficientes para deduzir ${qtRequired}.`);
                        }

                        // Limpa lotes zerados opcionalmente (vamos manter zerados por histórico ou remover? Melhor remover se quantity === 0 para não sobrecarregar array)
                        batchesMap[itemName] = itemBatches.filter(b => b.quantity > 0);
                    }

                    balances[itemName] = currentBal - qtRequired;
                }

                // Sucesso: Atualizar documento do inventário
                transaction.update(invRef, { balances, batches: batchesMap });

                // Registrando consumo na aba de faturamento (conta_paciente) se for internamento e tiver espelho associado
                if (patData.mirrorId) {
                    const billingItemsRef = collection(db, `institutions/${state.establishmentId}/internamentos_historico/${patData.mirrorId}/conta_paciente`);

                    for (const [itemName, qtRequired] of Object.entries(deductionMap)) {
                        const newDocRef = doc(billingItemsRef);
                        transaction.set(newDocRef, {
                            serviceName: itemName,
                            category: 'MEDICACAO',
                            quantity: qtRequired,
                            unitPrice: 0, // Necessário cruzar com medication_catalog no futuro
                            timestamp: serverTimestamp(),
                            professionalId: state.user.uid,
                            dispensationDesc: `Lote Prescrição #${prescIndex}`
                        });
                    }
                }

                // Baixar status da prescriçao no array
                presc.dispensationStatus = 'DISPENSED';
                transaction.update(patRef, { hospitalPrescriptions: prescs });
            });

            Toast.success('Lote dispensado com sucesso! Saldo abatido e lançado na conta.');
            initPharmacyModule(); // Atualiza a UI para remover da fila
        } catch (error) {
            console.error('Erro na dispensação:', error);
            Toast.error(error.message || 'Erro ao processar transação.');
        } finally {
            hideModal();
        }
    });
}
