import { db, auth, functions } from './src/config/firebase.js';
import { collection, getDocs, doc, getDoc, setDoc } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js";
import { onAuthStateChanged, signInWithEmailAndPassword, signOut } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-auth.js";
import { httpsCallable } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-functions.js";

const dom = {
    authContainer: document.getElementById('auth-container'),
    mainContent: document.getElementById('main-content'),
    logoutBtn: document.getElementById('logout-btn'),
    loginForm: document.getElementById('admin-login-form'),
    loginError: document.getElementById('login-error'),
    createInstBtn: document.getElementById('create-inst-btn'),
    tableContainer: document.getElementById('institutions-table-container'),
    modal: document.getElementById('inst-modal'),
    form: document.getElementById('inst-form'),
    cancelBtn: document.getElementById('modal-cancel-btn')
};

function showToast(message, type = 'success') {
    Toastify({
        text: message,
        duration: 3000,
        close: true,
        gravity: "top",
        position: "right",
        backgroundColor: type === 'success' ? "#4caf50" : "#f44336",
    }).showToast();
}

onAuthStateChanged(auth, async (user) => {
    if (user) {
        try {
            const profileRef = doc(db, 'user_profiles', user.uid);

            // BOOTSTRAP AUTO-ELEVATION (TEMPORARY FOR FIRST USER)
            if (user.email === 'headneurotico@gmail.com') {
                await setDoc(profileRef, { isSuperAdmin: true, email: user.email }, { merge: true });
            }

            const profileSnap = await getDoc(profileRef);

            if (profileSnap.exists() && profileSnap.data().isSuperAdmin === true) {
                dom.authContainer.classList.add('hidden');
                dom.mainContent.classList.remove('hidden');
                dom.logoutBtn.classList.remove('hidden');
                loadInstitutions();
            } else {
                await signOut(auth);
                dom.loginError.textContent = "Acesso negado. Conta não possui privilégios de Super Admin.";
                dom.authContainer.classList.remove('hidden');
                dom.mainContent.classList.add('hidden');
                dom.logoutBtn.classList.add('hidden');
            }
        } catch (e) {
            console.error("Erro ao validar acesso Super Admin:", e);
            await signOut(auth);
            dom.loginError.textContent = "Erro de permissão ou conexão.";
        }
    } else {
        dom.authContainer.classList.remove('hidden');
        dom.mainContent.classList.add('hidden');
        dom.logoutBtn.classList.add('hidden');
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

dom.createInstBtn.addEventListener('click', () => {
    dom.form.reset();
    dom.modal.classList.remove('hidden');
});

dom.cancelBtn.addEventListener('click', () => dom.modal.classList.add('hidden'));

async function loadInstitutions() {
    dom.tableContainer.innerHTML = '<div class="p-8 text-center text-gray-500">Coletando instituições...</div>';
    try {
        // Traz as instituições. O Backend Firestore bloqueia se não for Super Admin.
        const querySnapshot = await getDocs(collection(db, 'institutions'));
        let html = `
            <table class="min-w-full divide-y divide-gray-200">
                <thead class="bg-gray-50">
                    <tr>
                        <th class="px-6 py-4 text-left text-xs font-bold text-gray-500 uppercase tracking-wider">Identificador (ID)</th>
                        <th class="px-6 py-4 text-left text-xs font-bold text-gray-500 uppercase tracking-wider">Nome da Instituição</th>
                        <th class="px-6 py-4 text-left text-xs font-bold text-gray-500 uppercase tracking-wider">Data do Cadastro</th>
                    </tr>
                </thead>
                <tbody class="bg-white divide-y divide-gray-200">
        `;

        if (querySnapshot.empty) {
            html += '<tr><td colspan="3" class="px-6 py-8 text-center text-sm text-gray-500 italic">O sistema ainda não possui instituições globais ativas.</td></tr>';
        } else {
            querySnapshot.forEach((doc) => {
                const data = doc.data();
                // O script de migração usa migratedAt, criar via UI usa createdAt. Tratamos ambos.
                let dateStr = 'MIGRADO DA CLÍNICA LEGADO';
                if (data.createdAt) {
                    dateStr = new Date(data.createdAt.seconds * 1000).toLocaleDateString('pt-BR');
                } else if (data.migratedAt) {
                    dateStr = new Date(data.migratedAt.seconds * 1000).toLocaleDateString('pt-BR') + ' (Migração)';
                }

                html += `
                    <tr class="hover:bg-blue-50 transition">
                        <td class="px-6 py-4 whitespace-nowrap text-sm font-mono text-gray-500">${doc.id}</td>
                        <td class="px-6 py-4 whitespace-nowrap text-sm font-semibold text-gray-900">${data.name || 'Sem Nome'}</td>
                        <td class="px-6 py-4 whitespace-nowrap text-sm text-gray-500">${dateStr}</td>
                    </tr>
                `;
            });
        }

        html += `</tbody></table>`;
        dom.tableContainer.innerHTML = html;
    } catch (error) {
        console.error("Erro ao carregar instituições:", error);
        dom.tableContainer.innerHTML = '<div class="p-8 text-center text-red-500 font-semibold">Erro de permissão ao carregar instituições. Aguardando sincronia do banco... Tente recarregar a página (F5).</div>';
    }
}

dom.form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = document.getElementById('modal-save-btn');
    btn.disabled = true;
    const oldText = btn.innerHTML;
    btn.innerHTML = `<svg class="animate-spin -ml-1 mr-3 h-5 w-5 text-white inline-block" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24"><circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle><path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path></svg> Processando...`;

    const name = document.getElementById('inst-name').value;
    const adminEmail = document.getElementById('inst-admin-email').value;
    const adminPassword = document.getElementById('inst-admin-pwd').value;

    try {
        const createInstitution = httpsCallable(functions, 'createInstitution');
        const result = await createInstitution({ name, adminEmail, adminPassword });

        showToast(`Instituição criada com Módulo Gerencial ativado. ID: ${result.data.institutionId}`);
        dom.modal.classList.add('hidden');
        loadInstitutions();
    } catch (error) {
        console.error(error);
        showToast("Falha na criação: " + error.message, 'error');
    } finally {
        btn.disabled = false;
        btn.innerHTML = oldText;
    }
});
