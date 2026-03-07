import { app } from "./src/config/firebase.js";
import { getAuth, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-auth.js";
import { getFirestore, doc, getDoc, collection, query, orderBy, limit, getDocs } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js";
import { getFunctions, httpsCallable } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-functions.js";
import { SusDataService } from './src/services/susDataService.js';

const auth = getAuth(app);
const db = getFirestore(app);
const functions = getFunctions(app, 'southamerica-east1');

// Variáveis Globais da Sessão
let currentInstId = null;
let currentUserId = null;
let userRoles = [];
let isSuperAdmin = false;

// --- HELPERS PARA MODAIS ---
window.openModal = function (modalId) {
    document.getElementById('dynamic-modal').classList.remove('hidden');
    document.getElementById('dynamic-modal').classList.add('flex');
    document.querySelectorAll('#dynamic-modal > div').forEach(el => el.classList.add('hidden'));
    document.getElementById(modalId).classList.remove('hidden');
}

window.closeModal = function (modalId) {
    document.getElementById('dynamic-modal').classList.add('hidden');
    document.getElementById('dynamic-modal').classList.remove('flex');
    if (modalId) document.getElementById(modalId).classList.add('hidden');
}

function showToast(text, type = 'success') {
    Toastify({
        text: text,
        duration: 3000,
        gravity: "top",
        position: "right",
        backgroundColor: type === 'success' ? "#10b981" : "#ef4444",
        stopOnFocus: true,
        className: "rounded-lg shadow-xl font-bold text-sm tracking-wide"
    }).showToast();
}

// 1. VERIFICAÇÃO DE AUTENTICAÇÃO E ROTA
onAuthStateChanged(auth, async (user) => {
    if (user) {
        currentUserId = user.uid;

        // Check URL for institution ID (e.g., ?id=XYZ or ?inst=XYZ)
        const urlParams = new URLSearchParams(window.location.search);
        const instId = urlParams.get('id') || urlParams.get('inst');

        if (!instId) {
            // Se não tem ID na URL, busca o activeInstitutionId do perfil global
            const profileRef = doc(db, 'user_profiles', user.uid);
            const profileSnap = await getDoc(profileRef);

            if (profileSnap.exists() && profileSnap.data().activeInstitutionId) {
                window.location.href = `institution_dashboard.html?id=${profileSnap.data().activeInstitutionId}`;
                return;
            } else {
                showToast("Nenhuma instituição vinculada encontrada.", "error");
                setTimeout(() => window.location.href = 'index.html', 2000);
                return;
            }
        }

        currentInstId = instId;

        // Verifica Acesso Local na Instituição
        try {
            const userInstRef = doc(db, `institutions/${currentInstId}/users`, user.uid);
            const userInstSnap = await getDoc(userInstRef);

            // Check if SuperAdmin (Master Override)
            const globalProfileRef = doc(db, 'user_profiles', user.uid);
            const globalProfileSnap = await getDoc(globalProfileRef);
            if (globalProfileSnap.exists() && globalProfileSnap.data().isSuperAdmin === true) {
                isSuperAdmin = true;
            }

            if (!userInstSnap.exists() && !isSuperAdmin) {
                showToast("Acesso Negado a esta instituição.", "error");
                setTimeout(() => window.location.href = 'index.html', 2000);
                return;
            }

            if (userInstSnap.exists()) {
                userRoles = userInstSnap.data().roles || [];
                if (userInstSnap.data().status === 'REVOKED' && !isSuperAdmin) {
                    showToast("Seu acesso a esta instituição foi revogado.", "error");
                    setTimeout(() => window.location.href = 'index.html', 2000);
                    return;
                }
            }

            // Validar se tem papel de Gestão (ADM, admin, etc) ou é SuperAdmin
            if (!userRoles.includes('ADM') && !userRoles.includes('admin') && !isSuperAdmin) {
                showToast("Você não possui privilégios de gestão para visualizar este painel.", "error");
                setTimeout(() => window.location.href = 'index.html', 3000);
                return;
            }

            // --- CARREGAR DADOS DO SUS DINAMICAMENTE (Cache) ---
            window.susCboList = await SusDataService.getCbos();

            loadInstitutionDetails();

        } catch (error) {
            console.error("Erro de Autenticação/Permissão:", error);
            showToast("Erro ao validar permissões.", "error");
        }

    } else {
        window.location.href = "login.html";
    }
});


// 2. CARREGAR DADOS BÁSICOS
async function loadInstitutionDetails() {
    try {
        const instRef = doc(db, 'institutions', currentInstId);
        const instSnap = await getDoc(instRef);

        if (instSnap.exists()) {
            const data = instSnap.data();
            document.getElementById('inst-name-display').innerText = data.name || 'Sem Nome';

            // Popula form
            document.getElementById('df-name').value = data.name || '';
            document.getElementById('df-tradeName').value = data.tradeName || '';
            document.getElementById('df-cnpj').value = data.cnpj || '';
            document.getElementById('df-cnes').value = data.cnes || '';
        }
    } catch (error) {
        console.error("Erro ao carregar detalhes:", error);
        showToast("Falha ao ler dados da Instituição", "error");
    }
}

// 3. AUDITORIA LOCAL
window.loadLocalAudit = async function () {
    if (!currentInstId) return;

    const auditContainer = document.getElementById('local-audit-container');
    auditContainer.innerHTML = `
        <div class="p-12 text-center text-slate-500 flex flex-col items-center">
            <i data-lucide="loader-2" class="w-8 h-8 animate-spin text-emerald-500 mb-4"></i>
            Coletando logs da Instituição...
        </div>`;

    if (window.lucide) window.lucide.createIcons();

    try {
        const _query = query; // Aliasing specifically for this scope
        const _collection = collection;
        const q = _query(_collection(db, 'audit_logs'),
            // TODO: Ensure index is created for establishment_id + created_at DESC
            // where('establishment_id', '==', currentInstId),
            orderBy('created_at', 'desc'), limit(50));

        const querySnapshot = await getDocs(q);

        let html = `
            <table class="w-full text-left border-collapse">
                <thead>
                    <tr class="border-b border-slate-800 text-xs uppercase tracking-wider text-slate-500">
                        <th class="p-4 font-bold">Data/Hora</th>
                        <th class="p-4 font-bold">Ação</th>
                        <th class="p-4 font-bold rounded-lg text-[10px] font-bold">Alvo</th>
                        <th class="p-4 font-bold text-xs text-slate-400 font-mono bg-black/20 rounded p-2 m-2 inline-block border border-white/5 break-all">Detalhes</th>
                        <th class="p-4 font-bold text-right">Ator</th>
                    </tr>
                </thead>
                <tbody class="divide-y divide-slate-800/50">
        `;

        if (querySnapshot.empty) {
            html += `<tr><td colspan="5" class="p-8 text-center text-slate-500">Nenhum registro encontrado.</td></tr>`;
        } else {
            querySnapshot.forEach((doc) => {
                const data = doc.data();
                // Filter explicitly on client side if index is not ready
                if (data.establishment_id !== currentInstId) return;

                const dateStr = data.created_at ? new Date(data.created_at.seconds * 1000).toLocaleString('pt-BR') : 'N/A';

                let actionBadge = `<span class="bg-slate-800 text-slate-400 px-2 py-1 rounded text-[10px] font-bold">${data.action_type || 'UNKNOWN'}</span>`;
                if (data.action_type === 'INVITE') actionBadge = `<span class="bg-blue-500/10 text-blue-400 border border-blue-500/20 px-2 py-1 rounded text-[10px] font-bold">CONVITE</span>`;
                else if (data.action_type === 'REVOKE') actionBadge = `<span class="bg-red-500/10 text-red-400 border border-red-500/20 px-2 py-1 rounded text-[10px] font-bold">REVOGADO</span>`;
                else if (data.action_type === 'RESTORE') actionBadge = `<span class="bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 px-2 py-1 rounded text-[10px] font-bold">RESTAURADO</span>`;

                html += `
                     <tr class="hover:bg-slate-800/50 transition-colors group">
                         <td class="p-4 text-xs text-slate-400 whitespace-nowrap">${dateStr}</td>
                         <td class="p-4">${actionBadge}</td>
                         <td class="p-4 text-sm text-slate-300 font-medium">${data.target_email || data.target_uid}</td>
                         <td class="p-4 text-xs text-slate-400 font-mono break-all max-w-[200px]">${data.details || '-'}</td>
                         <td class="p-4 text-xs text-slate-500 text-right">${data.actor_email || data.actor_uid}</td>
                     </tr>
                 `;
            });
        }

        html += `</tbody></table>`;
        auditContainer.innerHTML = html;
        if (window.lucide) window.lucide.createIcons();

    } catch (err) {
        console.error(err);
        auditContainer.innerHTML = `<div class="p-8 text-center text-red-400 font-bold">Erro ao carregar auditoria.</div>`;
    }
};

// --- ESTRUTURA FÍSICA ---
import { addDoc, updateDoc, deleteDoc } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js";

window.openLocationModal = function (parentId = null, editLoc = null) {
    document.getElementById('form-location').reset();
    document.getElementById('loc-parent-id').value = parentId || '';
    document.getElementById('loc-edit-id').value = '';

    if (editLoc) {
        document.getElementById('loc-edit-id').value = editLoc.id;
        document.getElementById('loc-type').value = editLoc.type_code;
        document.getElementById('loc-name').value = editLoc.name;
        document.getElementById('loc-capacity').value = editLoc.capacity || '';
        document.getElementById('modal-location-title').innerHTML = '<i data-lucide="edit" class="w-5 h-5 text-emerald-500"></i> Editar Localização';
    } else {
        document.getElementById('modal-location-title').innerHTML = '<i data-lucide="map-pin" class="w-5 h-5 text-emerald-500"></i> Nova Localização';
    }

    window.openModal('modal-location');
    if (window.lucide) window.lucide.createIcons();
}

document.getElementById('form-location')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!currentInstId) return;

    const btn = document.getElementById('btn-save-loc');
    const oldHtml = btn.innerHTML;
    btn.disabled = true;
    btn.innerHTML = `<i data-lucide="loader-2" class="w-4 h-4 animate-spin"></i> Salvando...`;
    if (window.lucide) window.lucide.createIcons();

    const editId = document.getElementById('loc-edit-id').value;
    const parentId = document.getElementById('loc-parent-id').value || null;

    const data = {
        institution_id: currentInstId,
        parent_id: parentId,
        type_code: document.getElementById('loc-type').value,
        name: document.getElementById('loc-name').value,
        capacity: document.getElementById('loc-capacity').value ? parseInt(document.getElementById('loc-capacity').value) : null,
        updated_at: new Date()
    };

    try {
        const _collection = collection;
        if (editId) {
            await updateDoc(doc(db, 'hospital_locations', editId), data);
            showToast('Localização atualizada com sucesso.');
        } else {
            data.created_at = new Date();
            await addDoc(_collection(db, 'hospital_locations'), data);
            showToast('Localização criada com sucesso.');
        }
        window.closeModal('modal-location');
        window.loadStructure();
    } catch (err) {
        console.error(err);
        showToast('Erro ao salvar localização.', 'error');
    } finally {
        btn.disabled = false;
        btn.innerHTML = oldHtml;
    }
});

window.loadStructure = async function () {
    if (!currentInstId) return;
    const treeContainer = document.getElementById('locations-tree');
    treeContainer.innerHTML = `<div class="p-4 text-emerald-400">Carregando mapa físico...</div>`;

    try {
        const _query = query;
        const _collection = collection;
        const q = _query(_collection(db, 'hospital_locations'));
        const querySnapshot = await getDocs(q);

        let locations = [];
        querySnapshot.forEach(doc => {
            const data = doc.data();
            if (data.institution_id === currentInstId) {
                locations.push({ id: doc.id, ...data });
            }
        });

        if (locations.length === 0) {
            treeContainer.innerHTML = `<div class="text-slate-500 text-center p-8 border-2 border-dashed border-slate-800 rounded-xl">Nenhuma localização cadastrada. Clique em "Prédio / Área" para começar.</div>`;
            return;
        }

        let html = `<div class="space-y-3">`;
        locations.forEach(loc => {
            const iconMap = { 'building': 'building', 'floor': 'layers', 'sector': 'grid', 'room': 'door-open', 'bed': 'bed' };
            const icon = iconMap[loc.type_code] || 'map-pin';
            html += `
                <div class="bg-slate-900 border border-slate-700 p-4 rounded-xl flex justify-between items-center hover:border-emerald-500/30 transition-colors">
                    <div class="flex items-center gap-3">
                        <div class="bg-slate-800 p-2 rounded-lg text-slate-400"><i data-lucide="${icon}" class="w-5 h-5"></i></div>
                        <div>
                            <div class="font-bold text-white">${loc.name}</div>
                            <div class="text-xs text-slate-500 uppercase tracking-widest">${loc.type_code} ${loc.capacity ? `• Cap: ${loc.capacity}` : ''}</div>
                        </div>
                    </div>
                </div>
             `;
        });
        html += `</div>`;
        treeContainer.innerHTML = html;
        if (window.lucide) window.lucide.createIcons();

    } catch (err) {
        console.error(err);
        treeContainer.innerHTML = `<div class="p-4 text-red-400">Erro ao carregar locais.</div>`;
    }
}

// --- CARGOS (ROLES) ---
window.createNewRole = function () {
    document.getElementById('form-role').reset();
    document.getElementById('role-edit-id').value = '';
    document.getElementById('modal-role-title').innerHTML = '<i data-lucide="briefcase" class="w-5 h-5 text-emerald-500"></i> Novo Cargo (CBO)';
    window.openModal('modal-role');
    if (window.lucide) window.lucide.createIcons();
}

document.getElementById('form-role')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!currentInstId) return;

    const btn = document.getElementById('btn-save-role');
    const oldHtml = btn.innerHTML;
    btn.disabled = true;
    btn.innerHTML = `<i data-lucide="loader-2" class="w-4 h-4 animate-spin"></i> Salvando...`;

    const editId = document.getElementById('role-edit-id').value;
    const data = {
        institution_id: currentInstId,
        name: document.getElementById('role-name').value,
        cbo: document.getElementById('role-cbo').value || null,
        acronym: document.getElementById('role-acronym').value || null,
        updated_at: new Date()
    };

    try {
        const _collection = collection;
        if (editId) {
            await updateDoc(doc(db, 'app_roles', editId), data);
            showToast('Cargo atualizado com sucesso.');
        } else {
            data.created_at = new Date();
            await addDoc(_collection(db, 'app_roles'), data);
            showToast('Cargo criado com sucesso.');
        }
        window.closeModal('modal-role');
        window.loadRoles();
    } catch (err) {
        console.error(err);
        showToast('Erro ao salvar cargo.', 'error');
    } finally {
        btn.disabled = false;
        btn.innerHTML = oldHtml;
    }
});

window.loadRoles = async function () {
    if (!currentInstId) return;
    const rolesContainer = document.getElementById('roles-list');
    rolesContainer.innerHTML = `<div class="p-4 text-center"><i data-lucide="loader-2" class="w-6 h-6 animate-spin text-emerald-500 mx-auto"></i></div>`;

    try {
        const _query = query;
        const _collection = collection;
        const q = _query(_collection(db, 'app_roles'));
        const querySnapshot = await getDocs(q);

        let html = '';
        let count = 0;

        querySnapshot.forEach(doc => {
            const data = doc.data();
            if (data.institution_id === currentInstId || data.institution_id === null) {
                count++;
                const isGlobal = data.institution_id === null;
                html += `
                    <div class="p-3 bg-slate-800/50 hover:bg-slate-800 rounded-lg cursor-pointer border border-transparent hover:border-emerald-500/30 transition-colors relative group">
                        <div class="font-bold text-sm text-slate-300 pr-8">${data.name || doc.id}</div>
                        <div class="text-[10px] text-slate-500 mt-1">${data.cbo || 'Sem CBO'} ${isGlobal ? '<span class="text-indigo-400 ml-2 border border-indigo-400/20 px-1 rounded bg-indigo-500/10">GLOBAL</span>' : ''}</div>
                    </div>
                 `;
            }
        });

        if (count === 0) {
            html = `<p class="text-xs text-slate-500 p-4 text-center">Nenhum cargo. Crie o primeiro.</p>`;
        }

        rolesContainer.innerHTML = html;
        if (window.lucide) window.lucide.createIcons();
    } catch (err) {
        console.error(err);
        rolesContainer.innerHTML = `<p class="text-xs text-red-500 p-4">Erro ao carregar.</p>`;
    }
}

// --- EQUIPE LOCAL (USERS) ---
window.openInviteModal = async function () {
    document.getElementById('form-invite').reset();
    document.getElementById('invite-custom-fields-container').innerHTML = '';
    window.openModal('modal-invite');

    // Load available roles to check
    const rolesContainer = document.getElementById('invite-roles-container');
    rolesContainer.innerHTML = `<div class="text-slate-500 text-xs text-center col-span-2 py-4">Carregando...</div>`;

    try {
        const q = query(collection(db, 'app_roles'));
        const querySnapshot = await getDocs(q);
        let html = '';
        window.cachedRoles = {}; // Cache roles to quickly retrieve customFields locally

        querySnapshot.forEach(doc => {
            const data = doc.data();
            if (data.institution_id === currentInstId || data.institution_id === null) {
                window.cachedRoles[doc.id] = data;
                html += `
                    <label class="flex items-start gap-2 p-2 rounded-lg border border-slate-700 bg-slate-900 cursor-pointer hover:border-emerald-500/50 transition-colors">
                        <input type="checkbox" name="invite-roles" value="${doc.id}" onchange="handleRoleSelectionChange()" class="mt-0.5 rounded border-slate-600 text-emerald-600 focus:ring-emerald-600 bg-slate-800">
                        <div>
                            <div class="text-xs font-bold text-white">${data.name}</div>
                            <div class="text-[9px] text-slate-500 uppercase">${data.cbo || data.acronym || 'Sem Especialidade'}</div>
                        </div>
                    </label>
                `;
            }
        });
        rolesContainer.innerHTML = html;
    } catch (err) {
        rolesContainer.innerHTML = `<div class="text-red-500 text-xs text-center col-span-2 py-4">Erro ao carregar cargos.</div>`;
    }
}

window.handleRoleSelectionChange = function () {
    const selectedRoles = Array.from(document.querySelectorAll('input[name="invite-roles"]:checked')).map(cb => cb.value);
    const customFieldsContainer = document.getElementById('invite-custom-fields-container');

    // Gather all required fields from selected roles
    const fieldsMap = new Map();
    selectedRoles.forEach(roleId => {
        const roleData = window.cachedRoles[roleId];
        if (roleData && roleData.customFields && Array.isArray(roleData.customFields)) {
            roleData.customFields.forEach(field => {
                if (fieldsMap.has(field.name)) {
                    if (field.required) fieldsMap.get(field.name).required = true;
                } else {
                    fieldsMap.set(field.name, { ...field });
                }
            });
        }
    });

    if (fieldsMap.size === 0) {
        customFieldsContainer.innerHTML = '';
        return;
    }

    let html = '<label class="block text-xs uppercase font-bold text-emerald-500 mb-2 border-t border-slate-800 pt-4">Campos Adicionais Requeridos pelo Cargo</label><div class="grid grid-cols-2 gap-4">';
    fieldsMap.forEach((field, name) => {
        const requiredAttr = field.required ? 'required' : '';
        const requiredLabel = field.required ? '<span class="text-red-400">*</span>' : '<span class="text-slate-500">(Opcional)</span>';

        let inputHtml = '';
        if (field.type === 'uf') {
            inputHtml = `
                <select data-custom-field="${name}" data-custom-type="uf" ${requiredAttr} class="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white focus:border-emerald-500 outline-none transition-colors">
                    <option value="">Selecione UF</option>
                    <option value="AC">Acre</option><option value="AL">Alagoas</option><option value="AP">Amapá</option><option value="AM">Amazonas</option><option value="BA">Bahia</option><option value="CE">Ceará</option><option value="DF">Distrito Federal</option><option value="ES">Espírito Santo</option><option value="GO">Goiás</option><option value="MA">Maranhão</option><option value="MT">Mato Grosso</option><option value="MS">Mato Grosso do Sul</option><option value="MG">Minas Gerais</option><option value="PA">Pará</option><option value="PB">Paraíba</option><option value="PR">Paraná</option><option value="PE">Pernambuco</option><option value="PI">Piauí</option><option value="RJ">Rio de Janeiro</option><option value="RN">Rio Grande do Norte</option><option value="RS">Rio Grande do Sul</option><option value="RO">Rondônia</option><option value="RR">Roraima</option><option value="SC">Santa Catarina</option><option value="SP">São Paulo</option><option value="SE">Sergipe</option><option value="TO">Tocantins</option>
                </select>
            `;
        } else if (field.type === 'date') {
            inputHtml = `<input type="date" data-custom-field="${name}" data-custom-type="date" ${requiredAttr} class="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white focus:border-emerald-500 outline-none transition-colors">`;
        } else if (field.type === 'number') {
            inputHtml = `<input type="number" data-custom-field="${name}" data-custom-type="number" ${requiredAttr} placeholder="Preencher ${name}" class="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white focus:border-emerald-500 outline-none transition-colors">`;
        } else if (field.type === 'cbo_search') {
            inputHtml = `
                <div class="relative w-full">
                    <div class="absolute inset-y-0 left-0 flex items-center pl-3 pointer-events-none text-emerald-500">
                        <i data-lucide="search" class="w-4 h-4"></i>
                    </div>
                    <input type="text" data-custom-field="${name}" data-custom-type="cbo_search" ${requiredAttr} placeholder="Buscar CBO ou Cargo..." autocomplete="off" onkeyup="searchLocalCBO(this)" class="w-full bg-slate-950 border border-slate-700 rounded-lg pl-9 pr-3 py-2 text-sm text-white focus:border-emerald-500 outline-none transition-colors">
                    <ul class="cbo-autocomplete-results hidden absolute z-50 w-full bg-slate-900 border border-slate-700 rounded-lg mt-1 max-h-48 overflow-y-auto shadow-2xl custom-scrollbar text-xs text-slate-300"></ul>
                </div>
            `;
        } else {
            // Default: text
            inputHtml = `<input type="text" data-custom-field="${name}" data-custom-type="text" ${requiredAttr} placeholder="Preencher ${name}" class="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white focus:border-emerald-500 outline-none transition-colors">`;
        }

        html += `
            <div class="col-span-2 md:col-span-1 border border-slate-800 p-3 rounded-lg bg-slate-900/50">
                <label class="block text-[10px] uppercase font-bold text-slate-400 mb-1 flex justify-between items-center">${name} ${requiredLabel}</label>
                ${inputHtml}
            </div>
        `;
    });
    html += '</div>';
    customFieldsContainer.innerHTML = html;
};

document.getElementById('form-invite')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!currentInstId) return;

    const btn = document.getElementById('btn-send-invite');
    const oldHtml = btn.innerHTML;
    btn.disabled = true;
    btn.innerHTML = `<i data-lucide="loader-2" class="w-4 h-4 animate-spin"></i> Enviando...`;

    const selectedRoles = Array.from(document.querySelectorAll('input[name="invite-roles"]:checked')).map(cb => cb.value);

    const customFields = {};
    document.querySelectorAll('#invite-custom-fields-container input[data-custom-field]').forEach(input => {
        customFields[input.getAttribute('data-custom-field')] = input.value.trim();
    });

    const payload = {
        establishmentId: currentInstId,
        email: document.getElementById('invite-email').value,
        fullName: document.getElementById('invite-name').value,
        cpf: document.getElementById('invite-cpf').value || null,
        gender: document.getElementById('invite-gender').value || 'M',
        roles: selectedRoles,
        customFields: customFields, // Envia para o Cloud Function
        observation: 'Convidado via Painel Local'
    };

    try {
        const secureInviteUser = httpsCallable(functions, 'secureInviteUser');
        const res = await secureInviteUser(payload);
        showToast(`Convite enviado! Usuário ${res.data.isNewUser ? 'Criado.' : 'Atualizado.'}`);
        window.closeModal('modal-invite');
        window.loadLocalUsers();
    } catch (err) {
        console.error(err);
        showToast(err.message || 'Erro ao convidar usuário.', 'error');
    } finally {
        btn.disabled = false;
        btn.innerHTML = oldHtml;
    }
});

window.loadLocalUsers = async function () {
    if (!currentInstId) return;
    const tbody = document.getElementById('users-table-body');
    tbody.innerHTML = `<tr><td colspan="4" class="p-8 text-center"><i data-lucide="loader-2" class="w-6 h-6 animate-spin text-emerald-500 mx-auto"></i></td></tr>`;
    if (window.lucide) window.lucide.createIcons();

    try {
        const _collection = collection;
        const querySnapshot = await getDocs(_collection(db, `institutions/${currentInstId}/users`));

        // Cache global roles for title resolution
        const rolesSnap = await getDocs(_collection(db, 'app_roles'));
        const rolesCache = {};
        rolesSnap.forEach(r => rolesCache[r.id] = r.data());

        let html = '';
        if (querySnapshot.empty) {
            html = `<tr><td colspan="4" class="p-8 text-center text-slate-500">Nenhum usuário encontrado.</td></tr>`;
        } else {
            querySnapshot.forEach(doc => {
                const data = doc.data();
                const uid = doc.id;
                const rolesStr = data.roles && data.roles.length ? data.roles.join(', ') : 'Nenhum';

                let statusBadge = `<span class="bg-slate-800 text-slate-400 px-2 py-1 rounded text-[10px] font-bold">DESCONHECIDO</span>`;
                if (data.status === 'ACTIVE' || !data.status) statusBadge = `<span class="bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 px-2 py-1 rounded text-[10px] font-bold">ATIVO</span>`;
                if (data.status === 'REVOKED') statusBadge = `<span class="bg-red-500/10 text-red-400 border border-red-500/20 px-2 py-1 rounded text-[10px] font-bold">REVOGADO</span>`;

                let userTitle = '';
                if (data.roles && data.roles.length > 0) {
                    // Tries to map the first applicable role acronym
                    for (const roleCode of data.roles) {
                        const rData = rolesCache[roleCode];
                        if (rData) {
                            if (data.gender === 'F' && rData.acronym_female) {
                                userTitle = rData.acronym_female + ' ';
                                break;
                            } else if (rData.acronym) {
                                userTitle = rData.acronym + ' ';
                                break;
                            }
                        }
                    }
                }

                const displayName = userTitle + (data.fullName || 'Sem Nome');

                html += `
                     <tr class="hover:bg-slate-800/50 transition-colors group">
                         <td class="p-5">
                            <div class="flex items-center gap-3">
                                <div class="w-8 h-8 rounded-full bg-slate-800 flex items-center justify-center text-xs font-bold text-slate-500 border border-slate-700">
                                    ${(displayName || data.email || 'U')[0].toUpperCase()}
                                </div>
                                <div>
                                    <div class="font-bold text-sm text-slate-200">${displayName}</div>
                                    <div class="text-xs text-slate-500">${data.email}</div>
                                </div>
                            </div>
                         </td>
                         <td class="p-5 text-sm font-mono text-emerald-400">${rolesStr}</td>
                         <td class="p-5">${statusBadge}</td>
                         <td class="p-5 text-right">
                             ${data.status === 'REVOKED' ?
                        `<button onclick="toggleUserStatus('${uid}', '${data.email}', 'RESTORE')" class="p-2 text-emerald-500 hover:text-white hover:bg-emerald-600 rounded transition" title="Restaurar Acesso">
                                    <i data-lucide="check-circle" class="w-4 h-4"></i>
                                </button>` :
                        `<button onclick="toggleUserStatus('${uid}', '${data.email}', 'REVOKE')" class="p-2 text-red-500 hover:text-white hover:bg-red-600 rounded transition" title="Revogar Acesso">
                                    <i data-lucide="ban" class="w-4 h-4"></i>
                                </button>`
                    }
                    ${isSuperAdmin ? `<button onclick="if(confirm('Super Admin: Excluir usu\u00e1rio ${(data.fullName || '').replace(/'/g, "\\'")}'?')) toggleUserStatus('${uid}', '${data.email}', 'REVOKE')" class="p-2 text-amber-500 hover:text-white hover:bg-amber-600 rounded transition ml-1" title="🛡️ Master Override">
                                    <i data-lucide="shield" class="w-4 h-4"></i>
                                </button>` : ''}
                         </td>
                     </tr>
                 `;
            });
        }
        tbody.innerHTML = html;
        if (window.lucide) window.lucide.createIcons();

    } catch (err) {
        console.error(err);
        tbody.innerHTML = `<tr><td colspan="4" class="p-8 text-center text-red-400">Erro ao carregar usuários.</td></tr>`;
    }
}

window.toggleUserStatus = async function (uid, email, action) {
    if (!confirm(`Tem certeza que deseja ${action === 'REVOKE' ? 'REVOGAR' : 'RESTAURAR'} o acesso de ${email}?`)) return;

    try {
        showToast('Processando...', 'success');
        const manageStaffStatus = httpsCallable(functions, 'manageStaffStatus');
        await manageStaffStatus({ action, userId: uid, targetEmail: email, establishmentId: currentInstId });
        showToast('Status atualizado com sucesso!');
        loadLocalUsers();
    } catch (err) {
        console.error(err);
        showToast('Erro ao atualizar status', 'error');
    }
}

// --- BUSCA DINÂMICA DE CBO SUS ---
window.searchLocalCBO = function (inputElem) {
    const term = inputElem.value.toLowerCase().trim();
    const resultsContainer = inputElem.nextElementSibling; // A tag <ul> logo abaixo do input

    if (term.length < 2) {
        resultsContainer.innerHTML = '';
        resultsContainer.classList.add('hidden');
        return;
    }

    // `window.susCboList` será carregado de um arquivo estático para não onerar o banco
    const cbos = window.susCboList || [];

    const matches = cbos.filter(c =>
        c.nome.toLowerCase().includes(term) ||
        c.codigo.includes(term)
    ).slice(0, 50); // Limita a 50 resultados para performance

    if (matches.length === 0) {
        resultsContainer.innerHTML = '<li class="p-2 text-slate-500 italic">Nenhum CBO encontrado.</li>';
        resultsContainer.classList.remove('hidden');
        return;
    }

    let html = '';
    matches.forEach(match => {
        // Escapa aspas para evitar quebrar o HTML no onclick
        const safeName = match.nome.replace(/"/g, '&quot;');
        html += `
            <li class="p-2 hover:bg-emerald-500/20 hover:text-emerald-400 cursor-pointer border-b border-slate-800 last:border-0 transition-colors" 
                onclick="selectCBO(this, '${match.codigo}', '${safeName}')">
                <div class="font-bold flex items-center justify-between">
                    <span>${match.nome}</span>
                    <span class="text-[10px] font-mono bg-slate-800 px-1 rounded text-slate-400">${match.codigo}</span>
                </div>
            </li>
        `;
    });

    resultsContainer.innerHTML = html;
    resultsContainer.classList.remove('hidden');
};

window.selectCBO = function (liElem, codigo, nome) {
    const ul = liElem.parentElement;
    const input = ul.previousElementSibling;

    // Define o valor visual e o valor de salvamento (vamos salvar "CÓDIGO - NOME")
    input.value = `${codigo} - ${nome}`;

    // Esconde a lista
    ul.innerHTML = '';
    ul.classList.add('hidden');
};
