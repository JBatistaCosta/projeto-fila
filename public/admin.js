import { db, auth, functions } from './src/config/firebase.js';
import { collection, getDocs, doc, getDoc, setDoc } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js";
import { onAuthStateChanged, signInWithEmailAndPassword, signOut } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-auth.js";
import { httpsCallable } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-functions.js";

const dom = {
    authContainer: document.getElementById('auth-container'),
    mainContent: document.getElementById('main-content'),
    sidebar: document.getElementById('main-sidebar'),
    logoutBtn: document.getElementById('logout-btn'),
    loginForm: document.getElementById('login-form'),
    loginError: document.getElementById('login-error'),
    tableContainer: document.getElementById('institutions-table-container'),
    createInstForm: document.getElementById('create-institution-form'),
    totalInstitutionsCount: document.getElementById('total-institutions-count'),
    userEmailDisplay: document.getElementById('user-email-display'),
    userAvatar: document.getElementById('user-avatar')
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
                        <th class="p-4 font-bold text-right">Data Câmbio</th>
                    </tr>
                </thead>
                <tbody class="divide-y divide-slate-800/50">
        `;

        if (querySnapshot.empty) {
            html += `
                <tr>
                    <td colspan="3" class="p-8 text-center text-slate-500">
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

                html += `
                    <tr class="hover:bg-slate-800/50 transition-colors group cursor-default">
                        <td class="p-4">
                            <div class="flex items-center gap-3">
                                <i data-lucide="database" class="w-4 h-4 text-slate-600 group-hover:text-indigo-400 transition-colors"></i>
                                <span class="text-xs font-mono text-slate-400 group-hover:text-white transition-colors">${doc.id}</span>
                            </div>
                        </td>
                        <td class="p-4 text-sm font-semibold text-white">${data.name || 'Sem Rótulo'}</td>
                        <td class="p-4 text-sm text-slate-400 text-right">${dateStr}</td>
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
