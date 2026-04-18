// users.js

// IMPORTAÇÃO CORRETA: Usa a instância já inicializada no config
import { db, auth, functions } from './src/config/firebase.js';
import { collection, getDocs, addDoc, deleteDoc, doc, getDoc, updateDoc, setDoc, query, orderBy, onSnapshot, where, enableIndexedDbPersistence } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js";
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-auth.js";
import { httpsCallable } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-functions.js";

const _SECURE_FN_BASE = 'https://southamerica-east1-fila-atendimento-472912.cloudfunctions.net';
async function _callSecureFn(fnName, payload) {
    const token = await auth.currentUser.getIdToken();
    const response = await fetch(`${_SECURE_FN_BASE}/${fnName}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
        body: JSON.stringify(payload),
    });
    const json = await response.json();
    if (!response.ok) throw new Error(json.error || `Erro ${response.status}`);
    return json;
}

// Lógica de autenticação e banco de dados
onAuthStateChanged(auth, async (user) => {
    if (user) {
        console.log("Usuário logado:", user.uid);
        // loadUsers(user.uid); // Comentado pois loadUsers não existe, a lógica principal usa initializeManager
    } else {
        window.location.href = 'index.html';
    }
});


// --- ATIVAR PERSISTÊNCIA OFFLINE ---
enableIndexedDbPersistence(db).catch((err) => {
    if (err.code == 'failed-precondition') {
        // Múltiplas abas abertas, a persistência só pode ser ativada em uma aba por vez.
        console.warn("Persistência offline falhou: Múltiplas abas abertas.");
    } else if (err.code == 'unimplemented') {
        // O navegador atual não suporta todos os recursos necessários
        console.warn("Persistência offline não suportada pelo navegador.");
    }
});

const state = {
    user: null,
    establishmentId: null,
    roles: [],
    users: [],
    editingUserId: null,
    rolesListener: null,
    usersListener: null,
    currentUserRoles: [],
    isSuperAdmin: false
};

const dom = {
    mainContent: document.getElementById('main-content'),
    authContainer: document.getElementById('auth-container'),
    establishmentNameDisplay: document.getElementById('establishment-name-display'),
    rolesList: document.getElementById('roles-list'),
    addRoleForm: document.getElementById('add-role-form'),
    newRoleNameInput: document.getElementById('new-role-name'),
    usersTableContainer: document.getElementById('users-table-container'),
    addUserBtn: document.getElementById('add-user-btn'),
    userModal: document.getElementById('user-modal'),
    userModalTitle: document.getElementById('user-modal-title'),
    userForm: document.getElementById('user-form'),
    modalCancelBtn: document.getElementById('modal-cancel-btn'),
    passwordInput: document.getElementById('user-password'),
};

onAuthStateChanged(auth, async (user) => {
    if (user && !user.isAnonymous) {
        state.user = user;

        // --- NOVA LÓGICA: Ler estabelecimento do Perfil Global ---
        try {
            const profileRef = doc(db, 'user_profiles', user.uid);
            const profileSnap = await getDoc(profileRef);

            if (profileSnap.exists()) {
                const data = profileSnap.data();
                if (data.activeInstitutionId) {
                    state.establishmentId = data.activeInstitutionId;
                } else if (data.institutions && data.institutions.length > 0) {
                    state.establishmentId = data.institutions[0];
                }
            }
        } catch (error) {
            console.error("Erro ao buscar global user_profile:", error);
        }

        if (!state.establishmentId) {
            console.error("Usuário sem Instituição vinculada.", user.email);
            dom.establishmentNameDisplay.textContent = "Usuário sem vínculo institucional ativo.";
            return;
        }

        // Fetch current user's local roles for permission checks
        try {
            const myInstDoc = await getDoc(doc(db, `institutions/${state.establishmentId}/users`, user.uid));
            if (myInstDoc.exists()) {
                state.currentUserRoles = myInstDoc.data().roles || [];
            }
        } catch (e) {
            console.warn('Erro ao buscar roles locais do usuário:', e);
        }

        // Check if SuperAdmin (Master Override)
        try {
            const profileSnap2 = await getDoc(doc(db, 'user_profiles', user.uid));
            if (profileSnap2.exists() && profileSnap2.data().isSuperAdmin === true) {
                state.isSuperAdmin = true;
            }
        } catch (e) {
            console.warn('Erro ao verificar SuperAdmin:', e);
        }

        dom.authContainer.style.display = 'none';
        dom.mainContent.style.display = 'block';
        await fetchEstablishmentName();
        initializeManager();
        initializeDefaultRoles();
    } else {
        state.user = null;
        state.establishmentId = null;
        dom.authContainer.style.display = 'block';
        dom.mainContent.style.display = 'none';
        if (state.rolesListener) state.rolesListener();
        if (state.usersListener) state.usersListener();
    }
});

async function fetchEstablishmentName() {
    if (!state.establishmentId) return;
    try {
        const docRef = doc(db, 'institutions', state.establishmentId);
        const docSnap = await getDoc(docRef);
        if (docSnap.exists()) {
            dom.establishmentNameDisplay.textContent = docSnap.data().name || 'Nome não encontrado';
        } else {
            dom.establishmentNameDisplay.textContent = 'Não Registrado';
        }
    } catch (error) {
        console.error("Error fetching establishment name:", error);
        dom.establishmentNameDisplay.textContent = 'Erro ao carregar';
    }
}

function initializeManager() {
    if (!state.establishmentId) return;

    // Usa a coleção global app_roles para garantir correlação com o superadmin (InstitutionsManager)
    const rolesRef = collection(db, 'app_roles');
    const usersRef = collection(db, `institutions/${state.establishmentId}/users`);

    // Listener para Funções
    state.rolesListener = onSnapshot(query(rolesRef, orderBy('name')), (snapshot) => {
        state.roles = snapshot.docs.map(d => ({ id: d.id, ...d.data() }));
        renderRoles();
        renderUsersTable(); // Atualiza a tabela de usuários se as funções mudarem
    });

    // Listener para Usuários
    state.usersListener = onSnapshot(query(usersRef, orderBy('fullName')), (snapshot) => {
        state.users = snapshot.docs.map(d => ({ id: d.id, ...d.data() }));
        renderUsersTable();
    });
}

function escapeHtml(text) {
    if (!text) return text;
    return text
        .toString()
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#039;");
}

// --- RENDERIZAÇÃO ---

function renderRoles() {
    dom.rolesList.innerHTML = state.roles.map(role => `
        <div class="flex items-center justify-between p-2 bg-gray-50 rounded-md">
            <span class="font-medium">${escapeHtml(role.name)}</span>
            <button data-action="delete-role" data-id="${role.id}" class="text-gray-400 hover:text-red-600 p-1 rounded-full">
                <svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5" viewBox="0 0 20 20" fill="currentColor"><path fill-rule="evenodd" d="M9 2a1 1 0 00-.894.553L7.382 4H4a1 1 0 000 2v10a2 2 0 002 2h8a2 2 0 002-2V6a1 1 0 100-2h-3.382l-.724-1.447A1 1 0 0011 2H9zM7 8a1 1 0 012 0v6a1 1 0 11-2 0V8zm4 0a1 1 0 012 0v6a1 1 0 11-2 0V8z" clip-rule="evenodd" /></svg>
            </button>
        </div>
    `).join('') || '<p>Nenhuma função cadastrada.</p>';
}

function renderUsersTable() {
    const tableHeader = `
        <thead class="text-xs text-gray-700 uppercase bg-gray-50">
            <tr>
                <th class="py-3 px-4 text-left">Nome Completo</th>
                <th class="py-3 px-4 text-left">Login (Email)</th>
                <th class="py-3 px-4 text-left">Funções</th>
                <th class="py-3 px-4 text-center">Ações</th>
            </tr>
        </thead>`;

    const tableBody = state.users.map(user => {
        const userRoles = user.roles.map(roleId => {
            // Corresponde por slug (acronym || id) alinhado ao formato do InstitutionsManager
            const role = state.roles.find(r => (r.acronym || r.id) === roleId || r.id === roleId);
            if (!role) return '';

            // Lógica para ajustar o nome da função com base no sexo do usuário
            let displayRoleName = role.name;
            const parts = role.name.split('/');

            if (parts.length > 1) {
                // Tenta extrair a abreviação entre parênteses para preservá-la
                const abrevMatch = role.name.match(/\(([^)]+)\)$/);
                const abrev = abrevMatch ? abrevMatch[1] : '';

                // Remove a abreviação da string original para processar os nomes
                const namesOnly = role.name.replace(/\s*\([^)]+\)$/, '');
                const namesParts = namesOnly.split('/');

                if (namesParts.length === 2) {
                    const maleName = namesParts[0].trim();
                    const femaleName = namesParts[1].trim();

                    if (user.sexo === 'F') {
                        displayRoleName = `${femaleName} (${abrev})`;
                    } else {
                        displayRoleName = `${maleName} (${abrev})`;
                    }
                }
            }

            return `<span class="bg-blue-100 text-blue-800 text-xs font-semibold mr-2 px-2.5 py-0.5 rounded">${escapeHtml(displayRoleName)}</span>`;
        }).join('');

        return `
            <tr class="bg-white border-b hover:bg-gray-50">
                <td class="py-3 px-4 font-medium">
                    ${escapeHtml(user.fullName)}
                    ${user.councilNumber ? `<span class="text-xs text-gray-500 ml-1">(${escapeHtml(user.councilCustomAcronym || user.councilAcronym || 'CR')} ${escapeHtml(user.councilNumber)})</span>` : ''}
                </td>
                <td class="py-3 px-4 text-sm text-gray-600">${escapeHtml(user.email)}</td>
                <td class="py-3 px-4">${userRoles}</td>
                <td class="py-3 px-4 text-center space-x-2">
                    <button data-action="resend-invite" data-email="${user.email}" data-id="${user.id}" class="text-green-600 hover:underline text-sm mr-2">Reenviar Convite</button>
                    <button data-action="edit-user" data-id="${user.id}" class="text-blue-600 hover:underline text-sm">Editar</button>
                    ${(state.isSuperAdmin || state.currentUserRoles.includes('ADM') || state.currentUserRoles.includes('SYS_ADMIN'))
                ? `<button data-action="delete-user" data-id="${user.id}" class="text-red-600 hover:underline text-sm">Excluir</button>`
                : ''}
                </td>
            </tr>`;
    }).join('');

    dom.usersTableContainer.innerHTML = `
        <table class="w-full text-sm">
            ${tableHeader}
            <tbody class="bg-white divide-y">${tableBody}</tbody>
        </table>
    `;
}

function renderRoleCheckboxes(selectedRoles = []) {
    const container = document.getElementById('user-roles-checkboxes');
    // Usa role.acronym || role.id como slug, alinhado ao InstitutionsManager (superadmin)
    container.innerHTML = state.roles.map(role => {
        const slug = role.acronym || role.id;
        return `
        <label class="flex items-center">
            <input type="checkbox" name="role" value="${slug}" class="h-4 w-4 text-blue-600 border-gray-300 rounded" ${selectedRoles.includes(slug) ? 'checked' : ''}>
            <span class="ml-2 text-sm text-gray-700">${escapeHtml(role.name)}</span>
        </label>`;
    }).join('');
}

// --- MANIPULAÇÃO DE DADOS (CRUD) ---

async function handleAddRole(e) {
    e.preventDefault();
    const roleName = dom.newRoleNameInput.value.trim();
    if (!roleName || !state.establishmentId) return;

    try {
        const rolesRef = collection(db, 'app_roles');
        await addDoc(rolesRef, { name: roleName });
        showToast(`Função "${roleName}" adicionada.`, 'success');
        dom.newRoleNameInput.value = '';
    } catch (error) {
        console.error("Erro ao adicionar função:", error);
        showToast("Erro ao adicionar função.", 'error');
    }
}

async function handleDeleteRole(roleId) {
    const confirmedRole = await RegexUI.danger('Excluir Função', 'Tem certeza que deseja excluir esta função? Isso pode afetar usuários existentes.', { confirmText: 'Sim, excluir' });
    if (!confirmedRole) return;

    try {
        const roleRef = doc(db, 'app_roles', roleId);
        await deleteDoc(roleRef);
        showToast("Função excluída.", 'info');
    } catch (error) {
        console.error("Erro ao excluir função:", error);
        showToast("Erro ao excluir função.", 'error');
    }
}

async function handleUserFormSubmit(e) {
    e.preventDefault();
    const form = e.target;
    const userId = form.querySelector('#user-id').value;
    const password = dom.passwordInput.value;

    const selectedRoles = Array.from(form.querySelectorAll('input[name="role"]:checked')).map(cb => cb.value);
    if (selectedRoles.length === 0) {
        showToast('Selecione pelo menos uma função para o usuário.', 'error');
        return;
    }

    // Captura o sexo selecionado
    const sexoElement = form.querySelector('input[name="sexo"]:checked');
    const sexo = sexoElement ? sexoElement.value : 'M'; // Default Masculino se não selecionado (mas é required)

    const userData = {
        fullName: form.querySelector('#user-fullname').value,
        birthDate: form.querySelector('#user-birthdate').value,
        cpf: form.querySelector('#user-cpf').value,
        councilNumber: form.querySelector('#user-councel-number').value,
        councilAcronym: form.querySelector('#user-councel-acronym').value,
        councilCustomAcronym: form.querySelector('#user-council-custom').value,
        email: form.querySelector('#user-email').value,
        sexo: sexo, // Salva o sexo
        roles: selectedRoles
    };

    // Validação da senha apenas para novos usuários
    if (!userId && (!password || password.length < 6)) {
        showToast('A senha é obrigatória e deve ter no mínimo 6 caracteres.', 'error');
        return;
    }

    try {
        await _callSecureFn('secureInviteUser', {
            email: userData.email,
            fullName: userData.fullName,
            roles: userData.roles,
            cpf: userData.cpf,
            gender: userData.sexo,
            councilNumber: userData.councilNumber,
            councilAcronym: userData.councilAcronym,
            councilCustomAcronym: userData.councilCustomAcronym,
            establishmentId: state.establishmentId
        });

        showToast(userId ? 'Usuário atualizado!' : 'Usuário criado!', 'success');
        closeUserModal();
    } catch (error) {
        console.error('Erro ao salvar usuário:', error);
        showToast(error.message || 'Erro ao salvar usuário.', 'error');
    }
}

async function handleDeleteUser(userId) {
    const confirmedRevoke = await RegexUI.danger('Revogar Acesso', 'Tem certeza que deseja revogar o acesso deste usuário? O acesso poderá ser restaurado posteriormente.', { confirmText: 'Sim, revogar' });
    if (!confirmedRevoke) return;

    try {
        const manageStatus = httpsCallable(functions, 'manageStaffStatus');
        await manageStatus({ userId, establishmentId: state.establishmentId, action: 'REVOKE' });
        showToast("Acesso do usuário revogado com sucesso.", 'info');
    } catch (error) {
        console.error('Erro ao revogar usuário:', error);
        showToast(error.message || 'Não foi possível revogar o acesso.', 'error');
    }
}

// --- MODAL ---

function openUserModal(userId = null) {
    state.editingUserId = userId;
    dom.userForm.reset();
    document.getElementById('user-email').disabled = false;
    dom.passwordInput.placeholder = "Obrigatório para novos usuários";

    if (userId) {
        const user = state.users.find(u => u.id === userId);
        if (user) {
            dom.userModalTitle.textContent = 'Editar Usuário';
            document.getElementById('user-id').value = user.id;
            document.getElementById('user-fullname').value = user.fullName || '';
            document.getElementById('user-birthdate').value = user.birthDate || '';
            document.getElementById('user-cpf').value = user.cpf || '';
            document.getElementById('user-councel-number').value = user.councilNumber || '';
            document.getElementById('user-councel-acronym').value = user.councilAcronym || '';
            document.getElementById('user-council-custom').value = user.councilCustomAcronym || '';
            document.getElementById('user-email').value = user.email || '';
            document.getElementById('user-email').disabled = true; // Não permite alterar o email

            // Preenche o sexo
            if (user.sexo) {
                const sexoRadio = document.querySelector(`input[name="sexo"][value="${user.sexo}"]`);
                if (sexoRadio) sexoRadio.checked = true;
            } else {
                // Fallback para usuários antigos
                document.getElementById('user-sexo-m').checked = true;
            }

            dom.passwordInput.placeholder = "Deixe em branco para não alterar";
            renderRoleCheckboxes(user.roles);
        }
    } else {
        dom.userModalTitle.textContent = 'Adicionar Novo Usuário';
        document.getElementById('user-sexo-m').checked = true; // Default Masculino
        renderRoleCheckboxes();
    }
    dom.userModal.classList.remove('hidden');
}

function closeUserModal() {
    dom.userModal.classList.add('hidden');
    state.editingUserId = null;
}

// --- EVENT LISTENERS ---

dom.addRoleForm.addEventListener('submit', handleAddRole);
dom.addUserBtn.addEventListener('click', () => openUserModal());
dom.userForm.addEventListener('submit', handleUserFormSubmit);
dom.modalCancelBtn.addEventListener('click', closeUserModal);

document.getElementById('roles-list').addEventListener('click', e => {
    const button = e.target.closest('button[data-action="delete-role"]');
    if (button) {
        handleDeleteRole(button.dataset.id);
    }
});

document.getElementById('users-table-container').addEventListener('click', e => {
    const button = e.target.closest('button');
    if (!button) return;
    const action = button.dataset.action;
    const id = button.dataset.id;

    if (action === 'edit-user') {
        openUserModal(id);
    }
    if (action === 'resend-invite') {
        const confirmed = confirm('Deseja reenviar o convite por e-mail para este usuário?');
        if (confirmed) {
            showToast('A processar envio...', 'info');
            _callSecureFn('resendInviteEmail', { uid: id, institutionId: state.establishmentId })
                .then(() => showToast('Convite reenviado com sucesso!', 'success'))
                .catch(err => showToast('Erro ao reenviar convite: ' + err.message, 'error'));
        }
    }
    if (action === 'delete-user') {
        handleDeleteUser(id);
    }
});

function showToast(message, type = 'info', duration = 4000) {
    const container = document.getElementById('toast-container');
    if (!container) return;
    const toast = document.createElement('div');
    const styles = {
        success: { bg: 'bg-green-500', text: 'text-white' },
        error: { bg: 'bg-red-500', text: 'text-white' },
        info: { bg: 'bg-blue-500', text: 'text-white' }
    };
    const style = styles[type] || styles['info'];
    toast.className = `w-full ${style.bg} ${style.text} rounded-lg shadow-lg p-4 transition-all duration-300 ease-in-out transform opacity-0 translate-x-10`;
    toast.innerHTML = `<div class="flex items-start"><span class="flex-1">${message}</span><button class="ml-2 text-xl font-semibold leading-none outline-none focus:outline-none">&times;</button></div>`;

    const removeToast = () => {
        toast.classList.add('opacity-0');
        toast.classList.remove('translate-x-10');
        setTimeout(() => {
            toast.remove();
        }, 300);
    };

    container.appendChild(toast);
    setTimeout(() => {
        toast.classList.remove('opacity-0', 'translate-x-10');
    }, 10);

    toast.querySelector('button').addEventListener('click', removeToast);
    setTimeout(removeToast, duration);
}

// --- INICIALIZANDO FUNÇÕES PADRÃO ---
async function initializeDefaultRoles() {
    if (!state.establishmentId) return;

    // Verifica e popula funções padrão na coleção global (app_roles)
    const rolesRef = collection(db, 'app_roles');
    const snapshot = await getDocs(rolesRef);
    if (snapshot.empty) {
        const defaultRoles = [
            'Médico/Médica (MED)',
            'Enfermeiro/Enfermeira (ENF)',
            'Técnico de enfermagem / Técnica de enfermagem (TECENF)',
            'Farmacêutico / Farmacêutica (FARM)',
            'Técnico em Farmácia/ Técnica em Farmácia (TECFARM)',
            'Auxiliar Administrativo / Auxiliar Administrativa (AUXADM)',
            'Recepcionista (RECEP)',
            'Coordenador / Coordenadora (COORD)',
            'Diretor Administrativo (DIRADM)',
            'Técnico em Radiologia /Técnica em Radiologia (TECRAD)',
            'Motorista (MOT)',
            'Fisioterapeuta (FISIOT)'
        ];

        try {
            await Promise.all(defaultRoles.map(name => addDoc(rolesRef, { name })));
            console.log("Funções padrão inicializadas com sucesso.");
        } catch (error) {
            console.error("Erro ao inicializar funções padrão: ", error);
        }
    }
}
