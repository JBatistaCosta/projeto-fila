import { app } from "./src/main.js";
import { getAuth, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-auth.js";
import { getFirestore, doc, getDoc, collection, query, orderBy, limit, getDocs } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js";
import { getFunctions, httpsCallable } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-functions.js";

const auth = getAuth(app);
const db = getFirestore(app);
const functions = getFunctions(app, 'southamerica-east1');

// Variáveis Globais da Sessão
let currentInstId = null;
let currentUserId = null;
let userRoles = [];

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

        // Check URL for institution ID (e.g., ?id=XYZ)
        const urlParams = new URLSearchParams(window.location.search);
        const instId = urlParams.get('id');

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

            // SuperAdmins bypass this check visually, but let's assume strict local or global check
            const isSuperAdmin = false; // TODO: Check global profile for superAdmin if needed

            if (!userInstSnap.exists() && !isSuperAdmin) {
                showToast("Acesso Negado a esta instituição.", "error");
                setTimeout(() => window.location.href = 'index.html', 2000);
                return;
            }

            if (userInstSnap.exists()) {
                userRoles = userInstSnap.data().roles || [];
                if (userInstSnap.data().status === 'REVOKED') {
                    showToast("Seu acesso a esta instituição foi revogado.", "error");
                    setTimeout(() => window.location.href = 'index.html', 2000);
                    return;
                }
            }

            // Validar se tem papel de Gestão (ADM, admin, etc)
            if (!userRoles.includes('ADM') && !userRoles.includes('admin') && !isSuperAdmin) {
                showToast("Você não possui privilégios de gestão para visualizar este painel.", "error");
                setTimeout(() => window.location.href = 'index.html', 3000);
                return;
            }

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
window.loadStructure = async function () {
    if (!currentInstId) return;
    const treeContainer = document.getElementById('locations-tree');
    treeContainer.innerHTML = `<div class="p-4 text-emerald-400">Desenvolvimento da árvore Hierárquica pendente (Firebase locations)...</div>`;
    // TODO: Fetch from hospital_locations grouped by parent_id
}

// --- CARGOS (ROLES) ---
window.loadRoles = async function () {
    if (!currentInstId) return;
    const rolesContainer = document.getElementById('roles-list');
    rolesContainer.innerHTML = `<div class="p-4 text-emerald-400">Carregando cargos (app_roles)...</div>`;

    try {
        const _query = query;
        const _collection = collection;
        const q = _query(_collection(db, 'app_roles')); // Idealmente filtrando por currentInstId ou roles globais
        const querySnapshot = await getDocs(q);

        rolesContainer.innerHTML = '';
        if (querySnapshot.empty) {
            rolesContainer.innerHTML = `<p class="text-xs text-slate-500 p-4">Nenhum cargo personalizado.</p>`;
        } else {
            querySnapshot.forEach(doc => {
                // Placeholder
                const data = doc.data();
                if (data.institution_id && data.institution_id !== currentInstId) return;
                rolesContainer.innerHTML += `
                    <div class="p-3 bg-slate-800/50 hover:bg-slate-800 rounded-lg cursor-pointer border border-transparent hover:border-emerald-500/30 transition-colors">
                        <div class="font-bold text-sm text-slate-300">${data.name || doc.id}</div>
                        <div class="text-[10px] text-slate-500 mt-1">${data.cbo || 'Sem CBO'}</div>
                    </div>
                 `;
            });
        }
    } catch (err) {
        console.error(err);
    }
}

// --- EQUIPE LOCAL (USERS) ---
window.loadLocalUsers = async function () {
    if (!currentInstId) return;
    const tbody = document.getElementById('users-table-body');
    tbody.innerHTML = `<tr><td colspan="4" class="p-8 text-center"><i data-lucide="loader-2" class="w-6 h-6 animate-spin text-emerald-500 mx-auto"></i></td></tr>`;
    if (window.lucide) window.lucide.createIcons();

    try {
        const _collection = collection;
        const querySnapshot = await getDocs(_collection(db, `institutions/${currentInstId}/users`));

        let html = '';
        if (querySnapshot.empty) {
            html = `<tr><td colspan="4" class="p-8 text-center text-slate-500">Nenhum usuário encontrado.</td></tr>`;
        } else {
            querySnapshot.forEach(doc => {
                const data = doc.data();
                const rolesStr = data.roles ? data.roles.join(', ') : 'Nenhum';

                let statusBadge = `<span class="bg-slate-800 text-slate-400 px-2 py-1 rounded text-[10px] font-bold">DESCONHECIDO</span>`;
                if (data.status === 'ACTIVE' || !data.status) statusBadge = `<span class="bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 px-2 py-1 rounded text-[10px] font-bold">ATIVO</span>`;
                if (data.status === 'REVOKED') statusBadge = `<span class="bg-red-500/10 text-red-400 border border-red-500/20 px-2 py-1 rounded text-[10px] font-bold">REVOGADO</span>`;

                html += `
                     <tr class="hover:bg-slate-800/50 transition-colors group">
                         <td class="p-5">
                            <div class="flex items-center gap-3">
                                <div class="w-8 h-8 rounded-full bg-slate-800 flex items-center justify-center text-xs font-bold text-slate-500 border border-slate-700">
                                    ${(data.fullName || data.email || 'U')[0].toUpperCase()}
                                </div>
                                <div>
                                    <div class="font-bold text-sm text-slate-200">${data.fullName || 'Sem Nome'}</div>
                                    <div class="text-xs text-slate-500">${data.email}</div>
                                </div>
                            </div>
                         </td>
                         <td class="p-5 text-sm font-mono text-emerald-400">${rolesStr}</td>
                         <td class="p-5">${statusBadge}</td>
                         <td class="p-5 text-right">
                             <button class="p-2 text-slate-500 hover:text-white hover:bg-slate-800 rounded transition" title="Editar">
                                <i data-lucide="edit-2" class="w-4 h-4"></i>
                             </button>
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
