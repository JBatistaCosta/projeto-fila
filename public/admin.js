import { db, auth, functions, storage } from './src/config/firebase.js';
import { collection, getDocs, doc, getDoc, setDoc, updateDoc, deleteDoc } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js";
import { onAuthStateChanged, signInWithEmailAndPassword, signOut } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-auth.js";
import { httpsCallable } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-functions.js";

import { Layout } from './uiadmin/layout.js';
import { AuthUI } from './uiadmin/auth.js';
import { DashboardView } from './uiadmin/templates/dashboard.js';
import { RolesView } from './uiadmin/templates/roles.js';
import { AuditView } from './uiadmin/templates/audit.js';
import { OfficialFilesView } from './uiadmin/templates/officialFiles.js';
import { Modals } from './uiadmin/modals.js';

// 1. Mount Base UI
const appRoot = document.getElementById('app-root');
appRoot.innerHTML = Layout.render();

document.getElementById('auth-root').innerHTML = AuthUI.render();
document.getElementById('app-views').innerHTML =
    DashboardView.render() +
    RolesView.render() +
    AuditView.render() +
    OfficialFilesView.render();
document.getElementById('modals-root').innerHTML = Modals.render();

// 2. Attach Global switchTab
window.switchTab = function (tabId) {
    document.getElementById('view-dashboard').classList.add('hidden');
    document.getElementById('view-auditoria').classList.add('hidden');
    document.getElementById('view-roles').classList.add('hidden');
    document.getElementById('view-official-files').classList.add('hidden');

    document.getElementById('nav-dashboard').classList.remove('bg-indigo-600', 'text-white', 'shadow-lg', 'shadow-indigo-900/30', 'border-indigo-500');
    document.getElementById('nav-dashboard').classList.add('text-slate-400', 'border-transparent');
    document.getElementById('nav-auditoria').classList.remove('bg-indigo-600', 'text-white', 'shadow-lg', 'shadow-indigo-900/30', 'border-indigo-500');
    document.getElementById('nav-auditoria').classList.add('text-slate-400', 'border-transparent');
    document.getElementById('nav-roles').classList.remove('bg-indigo-600', 'text-white', 'shadow-lg', 'shadow-indigo-900/30', 'border-indigo-500');
    document.getElementById('nav-roles').classList.add('text-slate-400', 'border-transparent');
    document.getElementById('nav-official-files').classList.remove('bg-indigo-600', 'text-white', 'shadow-lg', 'shadow-indigo-900/30', 'border-indigo-500');
    document.getElementById('nav-official-files').classList.add('text-slate-400', 'border-transparent');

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
    }

    if (window.lucide) window.lucide.createIcons();
};

export const dom = {
    authContainer: document.getElementById('auth-container'),
    mainContent: document.getElementById('main-content'),
    sidebar: document.getElementById('main-sidebar'),
    logoutBtn: document.getElementById('logout-btn'),
    loginForm: document.getElementById('login-form'),
    loginError: document.getElementById('login-error'),
    tableContainer: document.getElementById('institutions-table-container'),
    createInstForm: document.getElementById('create-institution-form'),
    userAvatar: document.getElementById('user-avatar'),
    userEmailDisplay: document.getElementById('user-email-display'),
    editInstForm: document.getElementById('edit-inst-form'),
    totalInstitutionsCount: document.getElementById('total-institutions-count')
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

                loadInstitutions();
                injectHospitalBasics();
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
                acronym: 'MED',
                acronym_female: 'MED',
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
                acronym: 'ENF',
                acronym_female: 'ENF',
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
                acronym: 'TEC_ENF',
                acronym_female: 'TEC_ENF',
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
                acronym: 'REC',
                acronym_female: 'REC',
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
                acronym: 'DEN',
                acronym_female: 'DEN',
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
                acronym: 'FARM',
                acronym_female: 'FARM',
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
                acronym: 'FISIO',
                acronym_female: 'FISIO',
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
                acronym: 'NUTRI',
                acronym_female: 'NUTRI',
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
                acronym: 'PSI',
                acronym_female: 'PSI',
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
                acronym: 'AS',
                acronym_female: 'AS',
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
                acronym: 'AUX_ENF',
                acronym_female: 'AUX_ENF',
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
                acronym: 'MAQ',
                acronym_female: 'MAQ',
                cbo: '5151-15',
                description: 'Profissional de transporte interno de pacientes.',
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

        console.log('[injectHospitalBasics] 12 cargos padrão injetados com sucesso.');
        showToast('Cargos padrão do sistema foram criados automaticamente (12 cargos).', 'success');
    } catch (error) {
        console.error('[injectHospitalBasics] Erro ao injetar cargos padrão:', error);
    }
}

window.loadInstitutions = async function loadInstitutions() {
    dom.tableContainer.innerHTML = `
        <div class="p-12 text-center text-slate-500 flex flex-col items-center">
            <i data-lucide="loader-2" class="w-8 h-8 animate-spin text-indigo-500 mb-4"></i>
            Coletando instâncias...
        </div>`;

    // Recarrega ícones do Lucide pro loader
    if (window.lucide) window.lucide.createIcons();

    try {
        const querySnapshot = await getDocs(collection(db, 'institutions'));

        dom.totalInstitutionsCount.textContent = querySnapshot.empty ? '0' : querySnapshot.size;

        let html = `
            <table class="w-full text-left border-collapse">
                <thead>
                    <tr class="border-b border-slate-800 text-xs uppercase tracking-wider text-slate-500">
                        <th class="p-4 font-bold">Identificador Hex</th>
                        <th class="p-4 font-bold">Nome do Ambiente</th>
                        <th class="p-4 font-bold">Status</th>
                        <th class="p-4 font-bold">Plano</th>
                        <th class="p-4 font-bold">Responsável</th>
                        <th class="p-4 font-bold text-right">Data Câmbio</th>
                        <th class="p-4 font-bold text-center">Ações</th>
                    </tr>
                </thead>
                <tbody class="divide-y divide-slate-800/50">
        `;

        if (querySnapshot.empty) {
            html += `
                <tr>
                    <td colspan="6" class="p-8 text-center text-slate-500">
                        <div class="flex flex-col items-center gap-3">
                            <i data-lucide="ghost" class="w-12 h-12 text-slate-800"></i>
                            <span>Nenhuma instância provisionada até o momento.</span>
                        </div>
                    </td>
                </tr>`;
        } else {
            querySnapshot.forEach((doc) => {
                const data = doc.data();
                let dateStr = 'LEGADO (NÃO IDENTIFICADO)';

                if (data.createdAt) {
                    dateStr = new Date(data.createdAt.seconds * 1000).toLocaleDateString('pt-BR');
                } else if (data.migratedAt) {
                    dateStr = new Date(data.migratedAt.seconds * 1000).toLocaleDateString('pt-BR') + ' <span class="text-[10px] bg-amber-500/10 text-amber-500 border border-amber-500/20 px-1.5 py-0.5 rounded ml-2">MIGRADO</span>';
                }

                let statusBadge = data.status === 'ACTIVE'
                    ? '<span class="bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 px-2 py-1 rounded text-[10px] font-bold">ATIVO</span>'
                    : (data.status === 'INACTIVE' ? '<span class="bg-red-500/10 text-red-400 border border-red-500/20 px-2 py-1 rounded text-[10px] font-bold">INATIVO</span>' : '<span class="bg-slate-800 text-slate-400 px-2 py-1 rounded text-[10px] font-bold">PENDENTE</span>');

                let planBadge = `<span class="bg-indigo-500/10 text-indigo-400 border border-indigo-500/20 px-2 py-1 rounded text-[10px] font-bold">${data.plan_tier || 'FREE'}</span>`;

                const escapedData = JSON.stringify({
                    id: doc.id,
                    name: data.name || '',
                    status: data.status || 'ACTIVE',
                    plan_tier: data.plan_tier || 'FREE',
                    cnes: data.cnes || '',
                    mantenedora: data.mantenedora || '',
                    adminName: data.adminName || '',
                    adminEmail: data.adminEmail || ''
                }).replace(/"/g, '&quot;');

                html += `
                    <tr class="hover:bg-slate-800/50 transition-colors group cursor-default">
                        <td class="p-4">
                            <div class="flex items-center gap-3">
                                <i data-lucide="database" class="w-4 h-4 text-slate-600 group-hover:text-indigo-400 transition-colors"></i>
                                <span class="text-xs font-mono text-slate-400 group-hover:text-white transition-colors">${doc.id}</span>
                            </div>
                        </td>
                        <td class="p-4 text-sm font-semibold text-white">${data.name || 'Sem Rótulo'}</td>
                        <td class="p-4 text-sm">${statusBadge}</td>
                        <td class="p-4 text-sm">${planBadge}</td>
                        <td class="p-4 text-xs text-slate-400">
                            <div class="font-bold text-slate-300">${data.adminName || 'Conta Legado'}</div>
                            <div class="truncate max-w-[150px]" title="${data.adminEmail || ''}">${data.adminEmail || '-'}</div>
                        </td>
                        <td class="p-4 text-sm text-slate-400 text-right">${dateStr}</td>
                        <td class="p-4 text-center space-x-2 whitespace-nowrap">
                            <button onclick="openEditInstModal(${escapedData})" class="p-1.5 text-slate-400 hover:text-indigo-400 transition-colors rounded hover:bg-slate-800/50" title="Editar Instituição / Responsável">
                                <i data-lucide="edit" class="w-4 h-4"></i>
                            </button>
                            <button onclick="openAdminManagerModal('${doc.id}', '${(data.name || 'Sem Nome').replace(/'/g, "\\'")}')"
                                class="p-1.5 text-slate-400 hover:text-amber-400 transition-colors rounded hover:bg-slate-800/50" title="🛡️ Gerir Admins Locais">
                                <i data-lucide="shield" class="w-4 h-4"></i>
                            </button>
                            ${data.status === 'INACTIVE' ? `
                            <button onclick="deleteInstitution('${doc.id}')" class="p-1.5 text-slate-400 hover:text-red-400 transition-colors rounded hover:bg-slate-800/50" title="Excluir Instituição Inativa">
                                <i data-lucide="trash-2" class="w-4 h-4"></i>
                            </button>` : ''}
                            <a href="institution_dashboard.html?inst=${doc.id}" class="p-1.5 text-slate-400 hover:text-emerald-400 transition-colors rounded hover:bg-slate-800/50 inline-block" title="Acessar Painel da Instituição (Cargos, Usuários)">
                                <i data-lucide="external-link" class="w-4 h-4"></i>
                            </a>
                        </td>
                    </tr>
                `;
            });
        }

        html += `</tbody></table>`;
        dom.tableContainer.innerHTML = html;
        if (window.lucide) window.lucide.createIcons();
    } catch (error) {
        console.error("Erro ao carregar instituições:", error);
        dom.tableContainer.innerHTML = `
            <div class="p-8 text-center text-red-400 font-semibold bg-red-500/10 border border-red-500/20 m-6 rounded-lg">
                <i data-lucide="alert-triangle" class="w-6 h-6 mx-auto mb-2"></i>
                Permissão de Consulta Negada.<br>O Token do Google ainda não autorizou sua rede.
            </div>`;
        if (window.lucide) window.lucide.createIcons();
    }
}

// Em vez do antigo modal salva, amarramos no form inline.
dom.createInstForm.addEventListener('submit', async (e) => {
    e.preventDefault();

    const btn = e.target.querySelector('button[type="submit"]');
    const oldHtml = btn.innerHTML;
    btn.disabled = true;
    btn.innerHTML = `<i data-lucide="loader-2" class="w-4 h-4 animate-spin text-white"></i> Injetando...`;
    if (window.lucide) window.lucide.createIcons();

    const name = document.getElementById('inst-name').value;
    const adminEmail = document.getElementById('admin-email').value;
    const adminPassword = document.getElementById('admin-password').value;

    try {
        const createInstitution = httpsCallable(functions, 'createInstitution');
        const result = await createInstitution({ name, adminEmail, adminPassword });

        showToast(`Espaço provisionado: ${result.data.institutionId}`);
        dom.createInstForm.reset();
        await window.loadInstitutions();
    } catch (error) {
        console.error(error);
        if (error.code === 'functions/permission-denied') {
            showToast('Erro: Permissão negada as regras do Firebase. Acesso Revogado.', 'error');
        } else {
            showToast('Erro de Conexão. Cloud Function Falhou.', 'error');
        }
    } finally {
        btn.disabled = false;
        btn.innerHTML = oldHtml;
        if (window.lucide) window.lucide.createIcons();
    }
});

// --- EDIÇÃO DE INSTITUIÇÃO ---
window.openEditInstModal = function (instData) {
    document.getElementById('edit-inst-id').value = instData.id;
    document.getElementById('edit-inst-name').value = instData.name;
    document.getElementById('edit-inst-status').value = instData.status;
    document.getElementById('edit-inst-plan').value = instData.plan_tier;
    document.getElementById('edit-inst-cnes').value = instData.cnes;
    document.getElementById('edit-inst-mantenedora').value = instData.mantenedora;
    document.getElementById('edit-inst-admin-name').value = instData.adminName || '';
    document.getElementById('edit-inst-admin-email').value = instData.adminEmail || '';

    document.getElementById('edit-inst-modal').classList.remove('hidden');
    document.getElementById('edit-inst-modal').classList.add('flex');
    if (window.lucide) window.lucide.createIcons();
};



// Listener para Salvar Edição
if (dom.editInstForm) {
    dom.editInstForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const instId = document.getElementById('edit-inst-id').value;
        const btn = document.getElementById('edit-inst-save-btn');
        const oldHtml = btn.innerHTML;

        try {
            btn.disabled = true;
            btn.innerHTML = `<i data-lucide="loader-2" class="w-4 h-4 animate-spin"></i> Salvando...`;
            if (window.lucide) window.lucide.createIcons();

            const updatedData = {
                name: document.getElementById('edit-inst-name').value,
                status: document.getElementById('edit-inst-status').value,
                plan_tier: document.getElementById('edit-inst-plan').value,
                cnes: document.getElementById('edit-inst-cnes').value,
                mantenedora: document.getElementById('edit-inst-mantenedora').value,
                adminName: document.getElementById('edit-inst-admin-name').value,
                adminEmail: document.getElementById('edit-inst-admin-email').value,
                updatedAt: new Date()
            };

            const instRef = doc(db, 'institutions', instId);
            await updateDoc(instRef, updatedData);

            showToast('Instituição atualizada com sucesso!');
            closeEditInstModal();
            loadInstitutions();
        } catch (error) {
            console.error("Erro ao atualizar instituição:", error);
            showToast('Erro ao atualizar instituição.', 'error');
        } finally {
            btn.disabled = false;
            btn.innerHTML = oldHtml;
            if (window.lucide) window.lucide.createIcons();
        }
    });
}

window.closeEditInstModal = function () {
    document.getElementById('edit-inst-modal').classList.add('hidden');
    document.getElementById('edit-inst-modal').classList.remove('flex');
    if (dom.editInstForm) dom.editInstForm.reset();
};

// --- GESTÃO DE ADMINS LOCAIS ---
let _adminManagerInstId = null;

window.openAdminManagerModal = async function (instId, instName) {
    _adminManagerInstId = instId;
    document.getElementById('admin-manager-inst-name').textContent = instName;
    document.getElementById('admin-manager-modal').classList.remove('hidden');
    document.getElementById('admin-manager-modal').classList.add('flex');
    if (window.lucide) window.lucide.createIcons();

    const tbody = document.getElementById('admin-manager-users-body');
    tbody.innerHTML = `<tr><td colspan="4" class="p-8 text-center text-slate-500"><i data-lucide="loader-2" class="w-6 h-6 animate-spin text-indigo-500 mx-auto mb-2"></i>Carregando...</td></tr>`;
    if (window.lucide) window.lucide.createIcons();

    try {
        const usersSnap = await getDocs(collection(db, `institutions/${instId}/users`));
        let html = '';

        if (usersSnap.empty) {
            html = `<tr><td colspan="4" class="p-8 text-center text-slate-500">Nenhum usuário nesta instituição.</td></tr>`;
        } else {
            usersSnap.forEach((userDoc) => {
                const data = userDoc.data();
                const uid = userDoc.id;
                const isAdmin = data.roles && data.roles.includes('ADM');
                const rolesStr = data.roles && data.roles.length ? data.roles.join(', ') : 'Nenhum';

                let statusBadge = `<span class="bg-slate-800 text-slate-400 px-2 py-1 rounded text-[10px] font-bold">?</span>`;
                if (data.status === 'ACTIVE' || !data.status) statusBadge = `<span class="bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 px-2 py-1 rounded text-[10px] font-bold">ATIVO</span>`;
                if (data.status === 'REVOKED') statusBadge = `<span class="bg-red-500/10 text-red-400 border border-red-500/20 px-2 py-1 rounded text-[10px] font-bold">REVOGADO</span>`;

                html += `
                    <tr class="hover:bg-slate-800/50 transition-colors">
                        <td class="p-3">
                            <div class="font-bold text-sm text-slate-200">${data.fullName || 'Sem Nome'}</div>
                            <div class="text-xs text-slate-500">${data.email || uid}</div>
                        </td>
                        <td class="p-3 text-xs text-slate-400 font-mono">${rolesStr}</td>
                        <td class="p-3 text-center">${statusBadge}</td>
                        <td class="p-3 text-center">
                            <button onclick="toggleAdminRole('${instId}', '${uid}', ${isAdmin})" 
                                class="px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${isAdmin
                        ? 'bg-amber-500/10 text-amber-400 border border-amber-500/20 hover:bg-red-500/20 hover:text-red-400 hover:border-red-500/30'
                        : 'bg-slate-800 text-slate-400 border border-slate-700 hover:bg-emerald-500/20 hover:text-emerald-400 hover:border-emerald-500/30'}">
                                ${isAdmin ? '🛡️ ADM Ativo — Revogar' : '➕ Promover a ADM'}
                            </button>
                        </td>
                    </tr>
                `;
            });
        }

        tbody.innerHTML = html;
        if (window.lucide) window.lucide.createIcons();
    } catch (error) {
        console.error('Erro ao carregar usuários da instituição:', error);
        tbody.innerHTML = `<tr><td colspan="4" class="p-8 text-center text-red-400 font-bold">Erro ao carregar usuários.</td></tr>`;
    }
};

window.closeAdminManagerModal = function () {
    document.getElementById('admin-manager-modal').classList.add('hidden');
    document.getElementById('admin-manager-modal').classList.remove('flex');
    _adminManagerInstId = null;
};

window.toggleAdminRole = async function (instId, userId, isCurrentlyAdmin) {
    const action = isCurrentlyAdmin ? 'DEMOTE' : 'PROMOTE';
    const confirmMsg = isCurrentlyAdmin
        ? 'Tem certeza que deseja REVOGAR o papel de Administrador Local deste usuário?'
        : 'Tem certeza que deseja PROMOVER este usuário a Administrador Local?';

    if (!confirm(confirmMsg)) return;

    try {
        const assignAdmin = httpsCallable(functions, 'assignInstitutionAdmin');
        await assignAdmin({ institutionId: instId, userId, action });
        showToast(action === 'PROMOTE' ? 'Usuário promovido a ADM!' : 'Papel ADM revogado.');
        // Refresh the modal
        const instName = document.getElementById('admin-manager-inst-name').textContent;
        await openAdminManagerModal(instId, instName);
    } catch (error) {
        console.error('Erro ao alterar role ADM:', error);
        showToast(error.message || 'Erro ao alterar permissão.', 'error');
    }
};

document.getElementById('edit-inst-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = document.getElementById('edit-inst-save-btn');
    const oldHtml = btn.innerHTML;
    btn.disabled = true;
    btn.innerHTML = `<i data-lucide="loader-2" class="w-4 h-4 animate-spin text-white"></i> Salvando...`;

    const instId = document.getElementById('edit-inst-id').value;
    const name = document.getElementById('edit-inst-name').value;
    const status = document.getElementById('edit-inst-status').value;
    const plan_tier = document.getElementById('edit-inst-plan').value;
    const cnes = document.getElementById('edit-inst-cnes').value;
    const mantenedora = document.getElementById('edit-inst-mantenedora').value;
    const adminName = document.getElementById('edit-inst-admin-name').value;
    const adminEmail = document.getElementById('edit-inst-admin-email').value;

    try {
        const instRef = doc(db, 'institutions', instId);
        await updateDoc(instRef, {
            name,
            status,
            plan_tier,
            cnes,
            mantenedora,
            adminName,
            adminEmail
        });
        showToast('Instituição atualizada com sucesso!');
        closeEditInstModal();
        await window.loadInstitutions();
    } catch (error) {
        console.error("Erro ao atualizar instituição:", error);
        showToast('Erro ao atualizar instituição.', 'error');
    } finally {
        btn.disabled = false;
        btn.innerHTML = oldHtml;
        if (window.lucide) window.lucide.createIcons();
    }
});

// --- EXCLUSÃO DE INSTITUIÇÃO (APENAS DESENVOLVIMENTO) ---
window.deleteInstitution = async function (instId) {
    if (!confirm(`MODO DESENVOLVEDOR: Tem certeza absoluta que deseja excluir a instituição (ID: ${instId})? Esta ação é irreversível e subcoleções podem ficar orfãs no banco de dados.`)) {
        return;
    }

    try {
        await deleteDoc(doc(db, 'institutions', instId));
        showToast('Instituição excluída com sucesso!', 'success');
        await window.loadInstitutions();
    } catch (error) {
        console.error("Erro ao excluir instituição:", error);
        showToast('Erro ao excluir instituição: ' + error.message, 'error');
    }
};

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
                            ${!data.is_system ? `
                            <button onclick="deleteGlobalRole('${doc.id}', '${data.name}')" class="p-1.5 text-slate-400 hover:text-red-400 transition-colors rounded hover:bg-slate-800/50" title="Excluir Cargo">
                                <i data-lucide="trash-2" class="w-4 h-4"></i>
                            </button>
                            ` : ''}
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
    if (!confirm(`Tem certeza que deseja excluir o cargo "${roleName}"?`)) return;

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
    if (!confirm('Tem a certeza que deseja eliminar esta versão? Esta ação não pode ser desfeita e pode afetar a leitura dos dados.')) {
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
    { id: 'form-upload-cbo', fileType: 'sus_cbos', inputId: 'input-file-cbo', btnId: 'btn-upload-cbo', isSigtap: false }
];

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

    const btn = document.getElementById(config.btnId);
    const oldHtml = btn.innerHTML;
    const fileInput = document.getElementById(config.inputId);
    const fileType = config.fileType;
    const file = fileInput.files[0];

    if (!file) {
        showToast('Selecione um arquivo .json ou .csv', 'error');
        return;
    }

    const isJson = file.name.endsWith('.json') || file.type === 'application/json';
    const isCsv = file.name.endsWith('.csv') || file.type === 'text/csv';
    const isZip = file.name.endsWith('.zip') || file.type === 'application/zip' || file.type === 'application/x-zip-compressed';

    if (!isJson && !isCsv && !isZip) {
        showToast('Apenas arquivos .json, .csv ou .zip são aceitos.', 'error');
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
