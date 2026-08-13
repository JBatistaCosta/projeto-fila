import { app } from "./src/config/firebase.js";
import { state } from "./src/core/firebaseConfig.js";
import { getAuth, onAuthStateChanged, signOut } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-auth.js";
import { getFirestore, doc, getDoc, collection, query, orderBy, limit, getDocs, where, addDoc, updateDoc, deleteDoc, setDoc, writeBatch, serverTimestamp } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js";
import { getStorage, ref as storageRef, uploadBytes, getDownloadURL } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-storage.js";
import { getFunctions, httpsCallable } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-functions.js";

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
import { SusDataService } from './src/services/susDataService.js';
import { RegexUI } from "./src/utils/helpers.js";
import { renderLocationTree, getLocationIcon } from './uiadmin/templates/structure.js';

const auth = getAuth(app);
const db = getFirestore(app);
const storage = getStorage(app);
const functions = getFunctions(app, 'southamerica-east1');

// Variáveis Globais da Sessão
let currentInstId = null;
let currentUserId = null;
let userRoles = [];
let isSuperAdmin = false;
let locationTypes = [];
let locations = [];
let pendingUpdates = new Map(); // id -> { field: value, ... }

function trackChange(locId, fields) {
    const existing = pendingUpdates.get(locId) || {};
    pendingUpdates.set(locId, { ...existing, ...fields });
    updateSaveButton();
}

function updateSaveButton() {
    const btn = document.getElementById('btn-save-tree');
    const count = document.getElementById('btn-save-tree-count');
    if (!btn) return;
    if (pendingUpdates.size > 0) {
        btn.classList.remove('hidden');
        btn.classList.add('flex');
        if (count) count.textContent = pendingUpdates.size;
    } else {
        btn.classList.add('hidden');
        btn.classList.remove('flex');
    }
    if (window.lucide) window.lucide.createIcons();
}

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
        style: { background: type === 'success' ? "#10b981" : "#ef4444" },
        stopOnFocus: true,
        className: "rounded-lg shadow-xl font-bold text-sm tracking-wide"
    }).showToast();
}

// Logout do painel de administrador — desloga e retorna à página inicial (4 cards).
window.adminLogout = async function () {
    try { await signOut(auth); } catch (_) { /* ignora erros de rede */ }
    window.location.href = 'index.html';
};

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

            await fetchLocationTypes();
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

// --- LOCATION TYPES (Firestore-backed) ---
async function fetchLocationTypes() {
    try {
        // Seed ensures all types exist (upsert by code as doc ID)
        await seedLocationTypes();
        const typesSnap = await getDocs(query(collection(db, 'location_types'), orderBy('name')));

        // Clean up old duplicates: docs whose ID doesn't match their code
        const docsToDelete = [];
        const seenCodes = new Set();
        const cleanDocs = [];

        typesSnap.docs.forEach(d => {
            const data = d.data();
            if (d.id !== data.code) {
                // Old random-ID doc — schedule for deletion
                docsToDelete.push(d.ref);
            } else if (!seenCodes.has(data.code)) {
                seenCodes.add(data.code);
                cleanDocs.push(data);
            }
        });

        locationTypes = cleanDocs;

        // Delete old duplicates in background
        if (docsToDelete.length > 0) {
            const batch = writeBatch(db);
            docsToDelete.forEach(ref => batch.delete(ref));
            batch.commit().then(() => console.log(`Removidos ${docsToDelete.length} tipos duplicados.`)).catch(console.error);
        }
    } catch (e) {
        console.error('Error loading location types:', e);
    }
}

async function seedLocationTypes() {
    const defaultTypes = [
        { code: 'HOSPITAL', name: 'Hospital Principal', category: 'STRUCTURE', is_bed: false, has_stock: false },
        { code: 'CLINIC', name: 'Clínica Corporativa / Filial', category: 'STRUCTURE', is_bed: false, has_stock: false },
        { code: 'BUILDING', name: 'Prédio / Edifício', category: 'STRUCTURE', is_bed: false, has_stock: false },
        { code: 'FLOOR', name: 'Andar', category: 'STRUCTURE', is_bed: false, has_stock: false },
        { code: 'WARD', name: 'Setor / Ala', category: 'STRUCTURE', is_bed: false, has_stock: false },
        { code: 'ROOM', name: 'Quarto / Enfermaria', category: 'CLINICAL', is_bed: false, has_stock: false },
        { code: 'BED_CLINICAL', name: 'Leito Clínico', category: 'CLINICAL', is_bed: true, has_stock: false },
        { code: 'BED_ICU', name: 'Leito de UTI', category: 'CLINICAL', is_bed: true, has_stock: false },
        { code: 'OBS_BED', name: 'Leito de Observação', category: 'CLINICAL', is_bed: true, has_stock: false },
        { code: 'STABILIZATION_ROOM', name: 'Sala de Estabilização', category: 'CLINICAL', is_bed: false, has_stock: false },
        { code: 'CRIB', name: 'Berço / Incubadora', category: 'CLINICAL', is_bed: true, has_stock: false },
        { code: 'BED_OBSTETRIC', name: 'Leito Obstétrico / Leito de Parto', category: 'CLINICAL', is_bed: true, has_stock: false },
        { code: 'CPN', name: 'Centro de Parto Normal (CPN)', category: 'CLINICAL', is_bed: false, has_stock: false },
        { code: 'NICU', name: 'UTI Neonatal', category: 'CLINICAL', is_bed: true, has_stock: false },
        { code: 'BED_PEDIATRIC', name: 'Leito Pediátrico', category: 'CLINICAL', is_bed: true, has_stock: false },
        { code: 'BED_PSYCHIATRIC', name: 'Leito Psiquiátrico', category: 'CLINICAL', is_bed: true, has_stock: false },
        { code: 'DIALYSIS', name: 'Sala de Hemodiálise', category: 'CLINICAL', is_bed: false, has_stock: false },
        { code: 'EMERGENCY', name: 'Pronto Socorro / Urgência', category: 'CLINICAL', is_bed: false, has_stock: false, is_attendance: true },
        { code: 'OR_CENTER', name: 'Centro Cirúrgico', category: 'CLINICAL', is_bed: false, has_stock: false },
        { code: 'OR_ROOM', name: 'Sala de Cirurgia', category: 'CLINICAL', is_bed: false, has_stock: false },
        { code: 'PROCEDURE_ROOM', name: 'Sala de Procedimentos', category: 'CLINICAL', is_bed: false, has_stock: false },
        { code: 'RPA_ROOM', name: 'Recuperação Pós-Anestésica (RPA)', category: 'CLINICAL', is_bed: false, has_stock: false },
        { code: 'TRIAGE', name: 'Sala de Triagem / Acolhimento', category: 'CLINICAL', is_bed: false, has_stock: false },
        { code: 'CONSULTATION', name: 'Consultório', category: 'CLINICAL', is_bed: false, has_stock: false, is_attendance: true },
        { code: 'MEDICATION_ROOM', name: 'Sala de Medicação', category: 'CLINICAL', is_bed: false, has_stock: false },
        { code: 'NURSING_STATION', name: 'Posto de Enfermagem', category: 'SUPPORT', is_bed: false, has_stock: false },
        { code: 'MEDICATION_POST', name: 'Posto de Medicamentos', category: 'SUPPORT', is_bed: false, has_stock: false },
        { code: 'MED_CART', name: 'Carrinho de Urgência', category: 'SUPPORT', is_bed: false, has_stock: false },
        { code: 'PHARMACY', name: 'Farmácia/Estoque', category: 'SUPPORT', is_bed: false, has_stock: true },
        { code: 'STORAGE', name: 'Almoxarifado', category: 'SUPPORT', is_bed: false, has_stock: true },
        { code: 'CME', name: 'Central de Esterilização (CME)', category: 'SUPPORT', is_bed: false, has_stock: false },
        { code: 'DIRTY_UTILITY', name: 'Expurgo / DML', category: 'SUPPORT', is_bed: false, has_stock: false },
        { code: 'CLEAN_UTILITY', name: 'Sala de Limpeza', category: 'SUPPORT', is_bed: false, has_stock: false },
        { code: 'MORGUE', name: 'Necrotério / Morgue', category: 'SUPPORT', is_bed: false, has_stock: false },
        { code: 'LAUNDRY', name: 'Lavanderia', category: 'SUPPORT', is_bed: false, has_stock: false },
        { code: 'CAFETERIA', name: 'Refeitório / Copa', category: 'SUPPORT', is_bed: false, has_stock: false },
        { code: 'LAB', name: 'Laboratório de Análises', category: 'DIAGNOSTIC', is_bed: false, has_stock: false },
        { code: 'BLOOD_DRAW', name: 'Sala de Coleta', category: 'DIAGNOSTIC', is_bed: false, has_stock: false },
        { code: 'IMAGING', name: 'Sala de Exames (Imagem)', category: 'DIAGNOSTIC', is_bed: false, has_stock: false },
        { code: 'REPORT_ROOM', name: 'Sala de Laudos', category: 'DIAGNOSTIC', is_bed: false, has_stock: false },
        { code: 'RECEPTION', name: 'Recepção / Guichê', category: 'ADMIN', is_bed: false, has_stock: false },
        { code: 'WAITING_ROOM', name: 'Sala de Espera', category: 'ADMIN', is_bed: false, has_stock: false },
        { code: 'OFFICE', name: 'Escritório Administrativo', category: 'ADMIN', is_bed: false, has_stock: false },
        { code: 'BILLING', name: 'Setor de Faturamento', category: 'ADMIN', is_bed: false, has_stock: false },
        { code: 'SAME', name: 'Arquivo Médico (SAME)', category: 'ADMIN', is_bed: false, has_stock: false }
    ];
    try {
        const batch = writeBatch(db);
        defaultTypes.forEach(t => {
            // Use code as document ID so it upserts without duplicates
            const docRef = doc(db, 'location_types', t.code);
            batch.set(docRef, t, { merge: true });
        });
        await batch.commit();
        console.log('Tipologias semeadas/atualizadas com sucesso.');
    } catch (error) {
        console.error('Erro ao semear location_types:', error);
        locationTypes = defaultTypes;
    }
}

// --- COPIAR ESTRUTURA JSON ---
window.copyStructureJSON = function () {
    function buildTree(parentId) {
        return locations
            .filter(l => l.parent_id === parentId)
            .sort((a, b) => (a.position - b.position) || a.name.localeCompare(b.name))
            .map(loc => {
                const node = {
                    name: loc.name,
                    type: loc.type_code || 'UNKNOWN'
                };
                if (loc.is_bed) node.is_bed = true;
                if (loc.has_stock) node.has_stock = true;
                if (loc.is_attendance) node.is_attendance = true;
                const children = buildTree(loc.id);
                if (children.length > 0) node.children = children;
                return node;
            });
    }

    const tree = buildTree(null);
    const json = JSON.stringify(tree, null, 2);

    navigator.clipboard.writeText(json).then(() => {
        showToast('Estrutura JSON copiada para a área de transferência!');
    }).catch(() => {
        // Fallback
        const ta = document.createElement('textarea');
        ta.value = json;
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
        showToast('Estrutura JSON copiada!');
    });
}

// --- ESTRUTURA FÍSICA ---

function buildTypeOptions(selectedCode = '') {
    let html = '<option value="">Selecione...</option>';
    const categories = ['STRUCTURE', 'CLINICAL', 'SUPPORT', 'DIAGNOSTIC', 'ADMIN'];
    categories.forEach(cat => {
        const types = locationTypes.filter(t => t.category === cat);
        if (types.length === 0) return;
        html += `<optgroup label="${cat}" class="bg-slate-900 text-slate-300 font-bold">`;
        types.forEach(t => {
            const sel = selectedCode === t.code ? 'selected' : '';
            html += `<option value="${t.code}" ${sel} class="bg-slate-950 font-normal">${t.name}</option>`;
        });
        html += '</optgroup>';
    });
    return html;
}

window.openLocationModal = function (parentId = null, editLoc = null) {
    document.getElementById('form-location').reset();
    document.getElementById('loc-parent-id').value = parentId || '';
    document.getElementById('loc-edit-id').value = '';

    const typeSelect = document.getElementById('loc-type');

    if (editLoc) {
        document.getElementById('loc-edit-id').value = editLoc.id;
        typeSelect.innerHTML = buildTypeOptions(editLoc.type_code);
        document.getElementById('loc-name').value = editLoc.name;
        document.getElementById('loc-validity-hours').value = editLoc.validity_hours || '';
        document.getElementById('loc-cutoff-time').value = editLoc.cutoff_time || '';
        document.getElementById('loc-pre-alert').value = editLoc.pre_expiration_alert_minutes || '';
        document.getElementById('modal-location-title').innerHTML = '<i data-lucide="pencil" class="w-5 h-5 text-emerald-500"></i> Editar Ambiente';
    } else {
        typeSelect.innerHTML = buildTypeOptions();
        document.getElementById('loc-validity-hours').value = '';
        document.getElementById('loc-cutoff-time').value = '';
        document.getElementById('loc-pre-alert').value = '';
        document.getElementById('modal-location-title').innerHTML = '<i data-lucide="plus" class="w-5 h-5 text-emerald-500"></i> Novo Ambiente';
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
    const typeCode = document.getElementById('loc-type').value;
    const name = document.getElementById('loc-name').value;
    const validityHours = document.getElementById('loc-validity-hours').value ? Number(document.getElementById('loc-validity-hours').value) : null;
    const cutoffTime = document.getElementById('loc-cutoff-time').value || null;
    const preAlert = document.getElementById('loc-pre-alert').value ? Number(document.getElementById('loc-pre-alert').value) : null;

    if (!name || !typeCode) {
        showToast('Preencha todos os campos.', 'error');
        btn.disabled = false;
        btn.innerHTML = oldHtml;
        return;
    }

    // Resolve type metadata
    const typeDef = locationTypes.find(t => t.code === typeCode) || {};
    const isBed = Boolean(typeDef.is_bed);
    const hasStock = Boolean(typeDef.has_stock);
    const isAttendance = Boolean(typeDef.is_attendance);

    try {
        if (editId) {
            // Atualizar também o perfil global (nome, cpf, gênero)
            // const userProfileRef = doc(db, 'user_profiles', uid);
            // await updateDoc(userProfileRef, {
            //     name: fullName, cpf, gender,
            //     councilNumber, councilUF, councilAcronym, councilCustomAcronym,
            //     updatedAt: now
            // });
            await updateDoc(doc(db, 'hospital_locations', editId), {
                name,
                type_code: typeCode,
                is_bed: isBed,
                has_stock: hasStock,
                is_attendance: isAttendance,
                validity_hours: validityHours,
                cutoff_time: cutoffTime,
                pre_expiration_alert_minutes: preAlert
            });
            showToast('Ambiente atualizado com sucesso.');
        } else {
            const newDocRef = doc(collection(db, 'hospital_locations'));
            await setDoc(newDocRef, {
                institution_id: currentInstId,
                parent_id: parentId,
                name: name,
                type_code: typeCode,
                position: 999,
                status: 'ACTIVE',
                is_bed: isBed,
                has_stock: hasStock,
                is_attendance: isAttendance,
                validity_hours: validityHours,
                cutoff_time: cutoffTime,
                pre_expiration_alert_minutes: preAlert
            });

            // Auto-create inventory config for stock locations
            if (hasStock) {
                const inventoryRef = doc(db, 'institutions', currentInstId, 'inventories', newDocRef.id);
                await setDoc(inventoryRef, {
                    name: name,
                    status: 'ACTIVE',
                    created_at: new Date()
                });
                console.log(`Inventário criado automaticamente para: ${newDocRef.id}`);
            }

            showToast('Ambiente criado com sucesso.');
        }
        window.closeModal('modal-location');
        window.loadStructure();
    } catch (err) {
        console.error(err);
        showToast('Erro ao salvar ambiente.', 'error');
    } finally {
        btn.disabled = false;
        btn.innerHTML = oldHtml;
    }
});

window.deleteLocation = async function (id) {
    const isConfirmed = await RegexUI.danger('Excluir Ambiente', 'Tem certeza que deseja excluir este ambiente?', { confirmButtonText: 'Sim, excluir' });
    if (!isConfirmed) return;
    try {
        await deleteDoc(doc(db, 'hospital_locations', id));
        showToast('Ambiente excluído.');
        window.loadStructure();
    } catch (err) {
        console.error(err);
        showToast('Erro ao excluir.', 'error');
    }
}

window.moveLocation = function (nodeId, direction) {
    const node = locations.find(l => l.id === nodeId);
    if (!node) return;

    const siblings = locations
        .filter(l => l.parent_id === node.parent_id)
        .sort((a, b) => (a.position - b.position) || a.name.localeCompare(b.name));

    const currentIndex = siblings.findIndex(s => s.id === nodeId);
    if (direction === 'MOVE-UP' && currentIndex === 0) return;

    // Clone if pressing down on last item (clone is immediate)
    if (direction === 'MOVE-DOWN' && currentIndex === siblings.length - 1) {
        window.cloneLocation(node);
        return;
    }

    const targetIndex = direction === 'MOVE-UP' ? currentIndex - 1 : currentIndex + 1;
    const temp = siblings[currentIndex];
    siblings[currentIndex] = siblings[targetIndex];
    siblings[targetIndex] = temp;

    const positionUpdates = siblings.map((sibling, index) => ({ id: sibling.id, position: index * 10 }));

    // Local update + track changes
    locations = locations.map(loc => {
        const u = positionUpdates.find(x => x.id === loc.id);
        if (u) {
            trackChange(u.id, { position: u.position });
            return { ...loc, position: u.position };
        }
        return loc;
    });
    renderTree();
}

window.cloneLocation = async function (sourceNode) {
    if (!currentInstId || !sourceNode) return;
    try {
        const newDocRef = doc(collection(db, 'hospital_locations'));
        const newData = {
            institution_id: currentInstId,
            parent_id: sourceNode.parent_id,
            name: sourceNode.name + ' (Cópia)',
            type_code: sourceNode.type_code,
            position: (sourceNode.position || 0) + 10,
            status: 'ACTIVE',
            is_bed: Boolean(sourceNode.is_bed),
            has_stock: Boolean(sourceNode.has_stock),
            is_attendance: Boolean(sourceNode.is_attendance)
        };
        await setDoc(newDocRef, newData);

        if (sourceNode.has_stock) {
            const inventoryRef = doc(db, 'institutions', currentInstId, 'inventories', newDocRef.id);
            await setDoc(inventoryRef, { name: newData.name, status: 'ACTIVE', created_at: new Date() });
        }

        // Optimistic: add locally and re-render in place (no scroll reset)
        locations.push({ id: newDocRef.id, ...newData });
        renderTree();
        showToast('Item duplicado com sucesso.');
    } catch (err) {
        console.error(err);
        showToast('Erro ao duplicar.', 'error');
    }
}

window.toggleLocationBadge = function (locId, field) {
    const node = locations.find(l => l.id === locId);
    if (!node) return;

    const newValue = !Boolean(node[field]);
    node[field] = newValue;
    trackChange(locId, { [field]: newValue });
    renderTree();
    const label = field === 'is_bed' ? 'Leito' : field === 'has_stock' ? 'Estoque' : 'Atendimento';
    showToast(`${label} ${newValue ? 'ativado' : 'desativado'} (não salvo ainda).`);
}

window.saveTreeChanges = async function () {
    if (pendingUpdates.size === 0) return;

    const btn = document.getElementById('btn-save-tree');
    const oldHtml = btn ? btn.innerHTML : '';
    if (btn) {
        btn.disabled = true;
        btn.classList.remove('animate-pulse');
        btn.innerHTML = `<i data-lucide="loader-2" class="w-4 h-4 animate-spin"></i> Salvando...`;
        if (window.lucide) window.lucide.createIcons();
    }

    try {
        const batch = writeBatch(db);
        for (const [locId, fields] of pendingUpdates) {
            batch.update(doc(db, 'hospital_locations', locId), fields);
        }
        await batch.commit();

        // Auto-create inventories for newly-enabled stock locations
        for (const [locId, fields] of pendingUpdates) {
            if (fields.has_stock === true && currentInstId) {
                const node = locations.find(l => l.id === locId);
                const inventoryRef = doc(db, 'institutions', currentInstId, 'inventories', locId);
                await setDoc(inventoryRef, { name: node?.name || 'Estoque', status: 'ACTIVE', created_at: new Date() }, { merge: true });
            }
        }

        pendingUpdates.clear();
        updateSaveButton();
        showToast(`Todas as alterações foram salvas!`);
    } catch (err) {
        console.error(err);
        showToast('Erro ao salvar. Tente novamente.', 'error');
    } finally {
        if (btn) {
            btn.disabled = false;
            btn.innerHTML = oldHtml;
            btn.classList.add('animate-pulse');
            if (window.lucide) window.lucide.createIcons();
        }
    }
}

function handleLocationTreeClick(e) {
    const btn = e.target.closest('[data-action]');
    if (!btn) return;

    const action = btn.getAttribute('data-action');
    const id = btn.getAttribute('data-id');

    if (action === 'toggle') {
        const targetId = btn.getAttribute('data-target');
        const target = document.getElementById(targetId);
        const icon = btn.querySelector('.chevron-icon');
        if (target) target.classList.toggle('hidden');
        if (icon) {
            icon.style.transform = target && target.classList.contains('hidden') ? 'rotate(-90deg)' : 'rotate(0deg)';
        }
        return;
    }

    const node = locations.find(l => l.id === id);

    if (action === 'edit') {
        const name = btn.getAttribute('data-name');
        const type = btn.getAttribute('data-type');
        window.openLocationModal(node ? node.parent_id : null, { id, name, type_code: type });
    } else if (action === 'add-child') {
        window.openLocationModal(id);
    } else if (action === 'delete') {
        window.deleteLocation(id);
    } else if (action === 'move-up' || action === 'move-down') {
        window.moveLocation(id, action.toUpperCase());
    } else if (action === 'toggle-bed') {
        window.toggleLocationBadge(id, 'is_bed');
    } else if (action === 'toggle-stock') {
        window.toggleLocationBadge(id, 'has_stock');
    } else if (action === 'toggle-attendance') {
        window.toggleLocationBadge(id, 'is_attendance');
    } else if (action === 'inline-edit') {
        e.preventDefault();
        e.stopPropagation();
        const span = btn;
        if (span.querySelector('input')) return; // Already editing

        const currentName = span.textContent.trim();
        const input = document.createElement('input');
        input.type = 'text';
        input.value = currentName;
        input.className = 'bg-slate-800 border border-indigo-500 text-white text-sm font-medium px-1 py-0.5 rounded outline-none w-full min-w-[120px]';

        span.textContent = '';
        span.appendChild(input);
        input.focus();
        input.select();

        const save = () => {
            const newName = input.value.trim();
            if (!newName || newName === currentName) {
                span.textContent = currentName;
                return;
            }
            const loc = locations.find(l => l.id === id);
            if (loc) loc.name = newName;
            trackChange(id, { name: newName });
            renderTree();
            showToast('Nome atualizado (não salvo ainda).');
        };

        input.addEventListener('blur', save, { once: true });
        input.addEventListener('keydown', (ev) => {
            if (ev.key === 'Enter') { ev.preventDefault(); input.blur(); }
            if (ev.key === 'Escape') { input.removeEventListener('blur', save); span.textContent = currentName; }
        });
    }
}

let draggedNodeId = null;

function handleDragStart(e) {
    const target = e.target.closest('[draggable="true"]');
    if (!target) return;
    draggedNodeId = target.getAttribute('data-id');
    e.dataTransfer.setData('text/plain', draggedNodeId);
    e.dataTransfer.effectAllowed = 'move';
    target.classList.add('opacity-50');
}

function handleDragOver(e) {
    e.preventDefault();
    const target = e.target.closest('[draggable="true"]');
    if (!target) return;
    if (target.getAttribute('data-id') === draggedNodeId) return;
    target.classList.add('border-indigo-500', 'bg-slate-800/80');
}

function handleDragLeave(e) {
    const target = e.target.closest('[draggable="true"]');
    if (target) target.classList.remove('border-indigo-500', 'bg-slate-800/80');
}

function handleDragEnd(e) {
    const target = e.target.closest('[draggable="true"]');
    if (target) target.classList.remove('opacity-50');
    draggedNodeId = null;
    // Clean up all highlights
    document.querySelectorAll('.border-indigo-500.bg-slate-800\\/80').forEach(el => {
        el.classList.remove('border-indigo-500', 'bg-slate-800/80');
    });
}

function isDescendant(nodeId, potentialAncestorId) {
    // Prevent dropping a parent onto its own descendant (cycle)
    let current = locations.find(l => l.id === nodeId);
    const visited = new Set();
    while (current && current.parent_id && !visited.has(current.parent_id)) {
        visited.add(current.parent_id);
        if (current.parent_id === potentialAncestorId) return true;
        current = locations.find(l => l.id === current.parent_id);
    }
    return false;
}

function handleDrop(e) {
    e.preventDefault();
    const targetElement = e.target.closest('[draggable="true"]');
    if (!targetElement) return;
    targetElement.classList.remove('border-indigo-500', 'bg-slate-800/80');

    const draggedId = e.dataTransfer.getData('text/plain');
    const targetId = targetElement.getAttribute('data-id');

    if (!draggedId || draggedId === targetId) return;

    const draggedNode = locations.find(l => l.id === draggedId);
    const targetNode = locations.find(l => l.id === targetId);
    if (!draggedNode || !targetNode) return;

    // Prevent circular reparenting
    if (isDescendant(targetId, draggedId)) {
        showToast('Não é possível mover um pai para dentro do próprio filho.', 'error');
        return;
    }

    if (draggedNode.parent_id === targetNode.parent_id) {
        // Same parent: reorder among siblings
        const siblings = locations
            .filter(l => l.parent_id === targetNode.parent_id)
            .sort((a, b) => (a.position - b.position) || a.name.localeCompare(b.name));

        const draggedIndex = siblings.findIndex(s => s.id === draggedId);
        const targetIndex = siblings.findIndex(s => s.id === targetId);
        if (draggedIndex === -1 || targetIndex === -1) return;

        const [movedItem] = siblings.splice(draggedIndex, 1);
        siblings.splice(targetIndex, 0, movedItem);

        const positionUpdates = siblings.map((sibling, index) => ({ id: sibling.id, position: index * 10 }));
        locations = locations.map(loc => {
            const u = positionUpdates.find(x => x.id === loc.id);
            if (u) {
                trackChange(u.id, { position: u.position });
                return { ...loc, position: u.position };
            }
            return loc;
        });
        showToast('Item reordenado (não salvo ainda).');
    } else {
        // Different parent: reparent — move dragged node to be a child of target
        draggedNode.parent_id = targetId;
        draggedNode.position = 999;
        trackChange(draggedId, { parent_id: targetId, position: 999 });
        showToast(`"${draggedNode.name}" movido para "${targetNode.name}" (não salvo ainda).`);
    }

    renderTree();
}

function renderTree() {
    const treeContainer = document.getElementById('locations-tree');
    if (!treeContainer) return;

    // Preserve scroll position
    const scrollTop = treeContainer.scrollTop;

    if (locations.length === 0) {
        treeContainer.innerHTML = `
            <div class="text-center mb-6 mt-16">
                <button onclick="openLocationModal(null)" class="bg-emerald-600 hover:bg-emerald-500 text-white px-6 py-3 rounded-lg text-sm font-bold shadow-lg shadow-emerald-900/20 inline-flex items-center gap-2">
                    <i data-lucide="plus" class="w-5 h-5"></i> Criar Prédio Principal
                </button>
            </div>`;
    } else {
        treeContainer.innerHTML = renderLocationTree(locations, null, locationTypes);
    }

    // Rebind click
    treeContainer.removeEventListener('click', handleLocationTreeClick);
    treeContainer.addEventListener('click', handleLocationTreeClick);

    // Rebind drag events
    treeContainer.removeEventListener('dragstart', handleDragStart);
    treeContainer.removeEventListener('dragover', handleDragOver);
    treeContainer.removeEventListener('dragleave', handleDragLeave);
    treeContainer.removeEventListener('drop', handleDrop);
    treeContainer.removeEventListener('dragend', handleDragEnd);
    treeContainer.addEventListener('dragstart', handleDragStart);
    treeContainer.addEventListener('dragover', handleDragOver);
    treeContainer.addEventListener('dragleave', handleDragLeave);
    treeContainer.addEventListener('drop', handleDrop);
    treeContainer.addEventListener('dragend', handleDragEnd);

    if (window.lucide) window.lucide.createIcons();

    // Restore scroll position
    treeContainer.scrollTop = scrollTop;
}

window.loadStructure = async function () {
    if (!currentInstId) return;
    const treeContainer = document.getElementById('locations-tree');

    // Save scroll position before replacing content
    const savedScrollTop = treeContainer.scrollTop;

    treeContainer.innerHTML = `<div class="p-4 text-emerald-400 flex items-center gap-2"><i data-lucide="loader-2" class="w-5 h-5 animate-spin"></i> Carregando mapa físico...</div>`;
    if (window.lucide) window.lucide.createIcons();

    try {
        const q = query(collection(db, 'hospital_locations'), where('institution_id', '==', currentInstId), orderBy('position'));
        const querySnapshot = await getDocs(q);
        locations = querySnapshot.docs.map(d => ({ id: d.id, ...d.data() }));
        pendingUpdates.clear();
        updateSaveButton();
        renderTree();

        // Restore scroll position after render
        treeContainer.scrollTop = savedScrollTop;
    } catch (err) {
        console.error(err);
        treeContainer.innerHTML = `<div class="p-4 text-red-400">Erro ao carregar locais.</div>`;
    }
}

// --- MÓDULOS DISPONÍVEIS (mapeados para applyPermissionsToUI em main.js) ---
const MODULE_DEFINITIONS = [
    { key: 'module_reception_view', label: 'Recepção' },
    { key: 'module_triage',         label: 'Triagem' },
    { key: 'module_medical_record', label: 'Médico' },
    { key: 'module_pharmacy',       label: 'Farmácia' },
    { key: 'module_radiology',      label: 'Radiologia' },
    { key: 'module_nursing',        label: 'Enfermaria' },
    { key: 'module_same',           label: 'SAME' },
    { key: 'module_inpatient',      label: 'Internamento' },
    { key: 'module_hygiene',        label: 'Higienização' },
    { key: 'module_billing',        label: 'Faturamento' },
    { key: 'module_indicadores',    label: 'Indicadores' },
    { key: 'module_admin',          label: 'Gestão Local' },
];

function renderRolePermissions(existingPerms = {}) {
    const grid = document.getElementById('role-permissions-grid');
    if (!grid) return;
    grid.innerHTML = MODULE_DEFINITIONS.map(m => `
        <label class="flex items-center gap-2 p-2 rounded-lg border border-slate-700 bg-slate-900 cursor-pointer hover:border-emerald-500/50 transition-colors text-xs text-slate-300">
            <input type="checkbox" name="role-perm" value="${m.key}" ${existingPerms[m.key] ? 'checked' : ''}
                class="rounded border-slate-600 text-emerald-600 focus:ring-emerald-600 bg-slate-800">
            ${m.label}
        </label>`).join('');
}

// --- CARGOS (ROLES) ---
window.createNewRole = function () {
    document.getElementById('form-role').reset();
    document.getElementById('role-edit-id').value = '';
    document.getElementById('modal-role-title').innerHTML = '<i data-lucide="briefcase" class="w-5 h-5 text-emerald-500"></i> Novo Cargo (CBO)';
    renderRolePermissions({});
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
    if (window.lucide) window.lucide.createIcons();

    const editId = document.getElementById('role-edit-id').value;

    // Collect permissions from checkboxes
    const permissions = {};
    MODULE_DEFINITIONS.forEach(m => { permissions[m.key] = false; });
    document.querySelectorAll('input[name="role-perm"]:checked').forEach(cb => {
        permissions[cb.value] = true;
    });

    const data = {
        institution_id: currentInstId,
        name: document.getElementById('role-name').value,
        cbo: document.getElementById('role-cbo').value || null,
        acronym: document.getElementById('role-acronym').value || null,
        permissions,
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
        if (window.lucide) window.lucide.createIcons();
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
            if (data.institution_id == null || data.institution_id === currentInstId) {
                count++;
                const isGlobal = data.institution_id === null;
                const permCount = data.permissions ? Object.values(data.permissions).filter(Boolean).length : 0;
                // Encode permissions as base64 JSON to pass via inline handler
                const permsEncoded = encodeURIComponent(JSON.stringify(data.permissions || {}));
                html += `
                    <div class="p-3 bg-slate-800/50 hover:bg-slate-800 rounded-lg border border-transparent hover:border-emerald-500/30 transition-colors relative group">
                        <div class="font-bold text-sm text-slate-300 pr-8">${data.name || doc.id}</div>
                        <div class="text-[10px] text-slate-500 mt-1">
                            ${data.cbo || 'Sem CBO'}
                            ${isGlobal ? '<span class="text-indigo-400 ml-2 border border-indigo-400/20 px-1 rounded bg-indigo-500/10">GLOBAL</span>' : ''}
                            <span class="text-emerald-400 ml-2">${permCount} módulo${permCount !== 1 ? 's' : ''}</span>
                        </div>
                        <button onclick="openRoleForEdit('${doc.id}', '${encodeURIComponent(data.name || '')}', '${encodeURIComponent(data.cbo || '')}', '${encodeURIComponent(data.acronym || '')}', '${permsEncoded}')"
                            class="absolute top-2 right-2 p-1 text-slate-500 hover:text-emerald-400 hover:bg-slate-700 rounded transition-colors opacity-0 group-hover:opacity-100">
                            <i data-lucide="pencil" class="w-3.5 h-3.5"></i>
                        </button>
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

window.openRoleForEdit = function (id, name, cbo, acronym, permsEncoded) {
    const perms = JSON.parse(decodeURIComponent(permsEncoded));
    document.getElementById('role-edit-id').value = id;
    document.getElementById('role-name').value = decodeURIComponent(name);
    document.getElementById('role-cbo').value = decodeURIComponent(cbo);
    document.getElementById('role-acronym').value = decodeURIComponent(acronym);
    document.getElementById('modal-role-title').innerHTML = '<i data-lucide="pencil" class="w-5 h-5 text-emerald-500"></i> Editar Cargo';
    renderRolePermissions(perms);
    window.openModal('modal-role');
    if (window.lucide) window.lucide.createIcons();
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
            if (data.institution_id == null || data.institution_id === currentInstId) {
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

    const emailValue = document.getElementById('invite-email').value;

    // Passo 1 — Confirmação de segurança antes de enviar o convite
    const confirmed = await RegexUI.confirm(
        'Enviar Convite',
        `Confirma o envio do convite para ${emailValue}?`,
        { confirmButtonText: 'Sim, enviar', cancelButtonText: 'Cancelar', icon: 'question' }
    );
    if (!confirmed) return;

    const btn = document.getElementById('btn-send-invite');
    const oldHtml = btn.innerHTML;
    btn.disabled = true;
    btn.innerHTML = `<i data-lucide="loader-2" class="w-4 h-4 animate-spin"></i> Enviando...`;

    // Passo 2 — Feedback de processamento imediato
    showToast(`Enviando convite para ${emailValue}...`, 'info');

    const selectedRoles = Array.from(document.querySelectorAll('input[name="invite-roles"]:checked')).map(cb => cb.value);

    const customFields = {};
    document.querySelectorAll('#invite-custom-fields-container input[data-custom-field]').forEach(input => {
        customFields[input.getAttribute('data-custom-field')] = input.value.trim();
    });

    const payload = {
        establishmentId: currentInstId,
        email: emailValue,
        fullName: document.getElementById('invite-name').value,
        cpf: document.getElementById('invite-cpf').value || null,
        gender: document.getElementById('invite-gender').value || 'M',
        roles: selectedRoles,
        customFields: customFields,
        observation: 'Convidado via Painel Local'
    };

    try {
        // Passo 3 — Execução da Cloud Function
        const res = await _callSecureFn('secureInviteUser', payload);
        // Passo 4 — Feedback de sucesso
        showToast('Convite enviado com sucesso!', 'success');
        window.closeModal('modal-invite');
        window.loadLocalUsers();
    } catch (err) {
        console.error(err);
        // Passo 4 (falha) — Modal de erro garantindo visibilidade ao administrador
        RegexUI.error(
            'Erro ao Enviar Convite',
            err.message || 'Ocorreu um erro inesperado ao tentar enviar o convite. Tente novamente.'
        );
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
        window.localUsersCache = {};
        if (querySnapshot.empty) {
            html = `<tr><td colspan="4" class="p-8 text-center text-slate-500">Nenhum usuário encontrado.</td></tr>`;
        } else {
            querySnapshot.forEach(doc => {
                const data = doc.data();
                const uid = doc.id;
                window.localUsersCache[uid] = { ...data, uid };
                const rolesStr = data.roles && data.roles.length
                    ? data.roles.map(r => {
                        const found = rolesCache[r];
                        return found ? found.name : r;
                    }).join(', ')
                    : 'Nenhum';

                let statusBadge = `<span class="bg-slate-800 text-slate-400 px-2 py-1 rounded text-[10px] font-bold">DESCONHECIDO</span>`;
                if (data.status === 'ACTIVE' || !data.status) statusBadge = `<span class="bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 px-2 py-1 rounded text-[10px] font-bold">ATIVO</span>`;
                if (data.status === 'REVOKED') statusBadge = `<span class="bg-red-500/10 text-red-400 border border-red-500/20 px-2 py-1 rounded text-[10px] font-bold">REVOGADO</span>`;

                const displayName = data.fullName || 'Sem Nome';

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
                             <button onclick="openManageRolesModal('${uid}')" class="p-2 text-slate-400 hover:text-white hover:bg-slate-600 rounded transition" title="Gerenciar Cargos">
                                 <i data-lucide="shield-check" class="w-4 h-4"></i>
                             </button>
                             <button onclick="resendUserAccess('${uid}')" class="p-2 text-blue-400 hover:text-white hover:bg-blue-600 rounded transition ml-1" title="Reenviar link de acesso">
                                 <i data-lucide="mail" class="w-4 h-4"></i>
                             </button>
                             ${data.status === 'REVOKED' ?
                        `<button onclick="toggleUserStatus('${uid}', '${data.email}', 'RESTORE')" class="p-2 text-emerald-500 hover:text-white hover:bg-emerald-600 rounded transition ml-1" title="Restaurar Acesso">
                                    <i data-lucide="check-circle" class="w-4 h-4"></i>
                                </button>` :
                        `<button onclick="toggleUserStatus('${uid}', '${data.email}', 'REVOKE')" class="p-2 text-red-500 hover:text-white hover:bg-red-600 rounded transition ml-1" title="Revogar Acesso">
                                    <i data-lucide="ban" class="w-4 h-4"></i>
                                </button>`
                    }
                    ${isSuperAdmin ? `<button onclick="superAdminOverride('${uid}', '${data.email}', '${(data.fullName || '').replace(/'/g, "\\\\'")}')" class="p-2 text-amber-500 hover:text-white hover:bg-amber-600 rounded transition ml-1" title="🛡️ Master Override">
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
    const actionLabel = action === 'REVOKE' ? 'REVOGAR' : 'RESTAURAR';
    const isConfirmed = action === 'REVOKE'
        ? await RegexUI.danger(
            `${actionLabel} Acesso`,
            `Tem certeza que deseja ${actionLabel.toLowerCase()} o acesso de ${email}?`,
            { confirmButtonText: `Sim, ${actionLabel.toLowerCase()}` }
          )
        : await RegexUI.confirm(
            `${actionLabel} Acesso`,
            `Tem certeza que deseja ${actionLabel.toLowerCase()} o acesso de ${email}?`,
            { confirmButtonText: `Sim, ${actionLabel.toLowerCase()}`, icon: 'question' }
          );
    if (!isConfirmed) return;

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

// --- SUPER ADMIN OVERRIDE (usa RegexUI em vez de confirm nativo) ---
window.superAdminOverride = async function (uid, email, fullName) {
    const confirmed = await RegexUI.danger(
        '🛡️ Super Admin Override',
        `Excluir usuário "${fullName}"? Esta ação será executada com privilégios de Super Admin.`,
        { confirmButtonText: 'Sim, excluir' }
    );
    if (confirmed) {
        toggleUserStatus(uid, email, 'REVOKE');
    }
}

// --- GERENCIAR CARGOS DE FUNCIONÁRIO ---

window.openManageRolesModal = async function (uid) {
    const userData = window.localUsersCache?.[uid];
    if (!userData) return;

    document.getElementById('manage-roles-user-name').textContent =
        userData.fullName || userData.email || uid;
    document.getElementById('btn-save-roles').dataset.uid = uid;

    window.openModal('modal-manage-roles');
    if (window.lucide) window.lucide.createIcons();

    const container = document.getElementById('manage-roles-container');
    container.innerHTML = `<div class="text-slate-500 text-xs text-center col-span-2 py-4">Carregando...</div>`;
    try {
        const snap = await getDocs(query(collection(db, 'app_roles')));
        let html = '';
        snap.forEach(roleDoc => {
            const d = roleDoc.data();
            if (d.institution_id == null || d.institution_id === currentInstId) {
                const checked = (userData.roles || []).includes(roleDoc.id) ? 'checked' : '';
                html += `
                    <label class="flex items-start gap-2 p-2 rounded-lg border border-slate-700 bg-slate-900 cursor-pointer hover:border-emerald-500/50 transition-colors">
                        <input type="checkbox" name="manage-role" value="${roleDoc.id}"
                            class="mt-0.5 rounded border-slate-600 text-emerald-600 focus:ring-emerald-600 bg-slate-800" ${checked}>
                        <div>
                            <div class="text-xs font-bold text-white">${d.name}</div>
                            <div class="text-[9px] text-slate-500 uppercase">${d.cbo || d.acronym || 'Sem Especialidade'}</div>
                        </div>
                    </label>`;
            }
        });
        container.innerHTML = html ||
            `<p class="text-slate-500 text-xs col-span-2 text-center py-4">Nenhum cargo disponível.</p>`;
        if (window.lucide) window.lucide.createIcons();
    } catch (err) {
        container.innerHTML = `<div class="text-red-500 text-xs text-center col-span-2 py-4">Erro ao carregar cargos.</div>`;
    }
};

window.saveUserRoles = async function () {
    const btn = document.getElementById('btn-save-roles');
    const uid = btn.dataset.uid;
    const userData = window.localUsersCache?.[uid];
    if (!uid || !userData) return;

    const newRoles = Array.from(
        document.querySelectorAll('#manage-roles-container input[name="manage-role"]:checked')
    ).map(cb => cb.value);

    const oldRoles = userData.roles || [];

    // Resolver nomes para exibição no diff
    const snap = await getDocs(query(collection(db, 'app_roles')));
    const roleNames = {};
    snap.forEach(d => { roleNames[d.id] = d.data().name || d.id; });

    const added   = newRoles.filter(r => !oldRoles.includes(r));
    const removed = oldRoles.filter(r => !newRoles.includes(r));

    if (added.length === 0 && removed.length === 0) {
        showToast('Nenhuma alteração detectada.', 'info');
        return;
    }

    const name = userData.fullName || userData.email;
    let diffMsg = `Confirma as alterações para "${name}"?\n`;
    if (added.length)   diffMsg += `\n+ Adicionando: ${added.map(r => roleNames[r] || r).join(', ')}`;
    if (removed.length) diffMsg += `\n− Removendo: ${removed.map(r => roleNames[r] || r).join(', ')}`;

    const confirmed = await RegexUI.confirm('Alterar Cargos', diffMsg, {
        confirmButtonText: 'Sim, confirmar',
        cancelButtonText: 'Cancelar',
        icon: 'question'
    });
    if (!confirmed) return;

    btn.disabled = true;
    try {
        await _callSecureFn('secureInviteUser', {
            email: userData.email,
            fullName: userData.fullName,
            roles: newRoles,
            gender: userData.gender || userData.sexo || 'M',
            cpf: userData.cpf || null,
            establishmentId: currentInstId
        });
        showToast('Cargos atualizados com sucesso!', 'success');
        window.closeModal('modal-manage-roles');
        window.loadLocalUsers();
    } catch (err) {
        showToast('Erro ao atualizar cargos: ' + (err.message || err), 'error');
    } finally {
        btn.disabled = false;
    }
};

window.resendUserAccess = async function (uid) {
    const user = window.localUsersCache?.[uid];
    const label = user?.fullName || user?.email || 'este usuário';
    const confirmed = await RegexUI.confirm(
        'Reenviar Link de Acesso',
        `Enviar link de redefinição de senha para <strong>${label}</strong>?`,
        { confirmButtonText: 'Sim, reenviar', cancelButtonText: 'Cancelar', icon: 'question' }
    );
    if (!confirmed) return;
    try {
        showToast('Enviando...', 'info');
        await _callSecureFn('resendInviteEmail', { uid, institutionId: currentInstId });
        showToast('Link de acesso reenviado com sucesso!', 'success');
    } catch (err) {
        showToast('Erro ao reenviar: ' + (err.message || err), 'error');
    }
};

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

// End of file - SAME and Pharmacy logic removed

// --- VALIDITY DASHBOARD ---
window.loadValidityDashboard = async function () {
    if (!currentInstId) return;

    try {
        const tbody = document.getElementById('validity-table-body');
        const filterSector = document.getElementById('val-filter-sector').value;

        tbody.innerHTML = `<tr><td colspan="6" class="p-8 text-center text-slate-500"><i data-lucide="loader-2" class="w-8 h-8 animate-spin mx-auto mb-3"></i>Carregando prescrições...</td></tr>`;
        if (window.lucide) window.lucide.createIcons();

        // Query active inpatient/observation prescriptions
        const q = query(
            collection(db, 'institutions', currentInstId, 'prescriptions'),
            where('status', '==', 'ACTIVE')
        );

        const snap = await getDocs(q);
        const now = new Date();
        let activeCount = 0;
        let expiringTodayCount = 0;
        let expiredCount = 0;

        let rows = [];

        snap.forEach(docSnap => {
            const data = docSnap.data();
            // We only care about inpatient or observation that have expiration tracked
            if (data.prescription_type !== 'INPATIENT' && data.prescription_type !== 'OBSERVATION') return;
            if (!data.expires_at) return;

            // Apply sector filter if valid
            if (filterSector !== 'ALL' && data.location_id !== filterSector) return;

            const expiresAt = data.expires_at.toDate();
            const issuedAt = data.created_at ? data.created_at.toDate() : null;
            const diffMs = expiresAt - now;
            const diffHours = diffMs / (1000 * 60 * 60);

            let statusBadge = '';
            let isExpired = false;

            activeCount++;

            if (diffHours < 0) {
                expiredCount++;
                isExpired = true;
                statusBadge = `<span class="bg-red-500/10 text-red-500 border border-red-500/20 px-2 py-1 rounded font-bold uppercase"><i data-lucide="x-circle" class="w-3 h-3 inline mr-1"></i>Vencida</span>`;
            } else if (diffHours <= 12) { // Less than 12 hours
                if (expiresAt.getDate() === now.getDate() && expiresAt.getMonth() === now.getMonth() && expiresAt.getFullYear() === now.getFullYear()) {
                    expiringTodayCount++;
                }
                statusBadge = `<span class="bg-indigo-500/10 text-indigo-400 border border-indigo-500/20 px-2 py-1 rounded font-bold uppercase"><i data-lucide="alert-triangle" class="w-3 h-3 inline mr-1"></i>Atenção: ${diffHours.toFixed(1)}h</span>`;
            } else {
                statusBadge = `<span class="bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 px-2 py-1 rounded font-bold uppercase"><i data-lucide="check-circle" class="w-3 h-3 inline mr-1"></i>No Prazo</span>`;
            }

            rows.push({
                docId: docSnap.id,
                patientName: data.patient_name || 'Desconhecido',
                locationName: data.location_name || 'Setor Não Informado',
                doctorName: data.created_by_name || 'Médico Não Informado',
                issuedAt: issuedAt ? issuedAt.toLocaleString('pt-BR') : 'N/A',
                expiresAt: expiresAt.toLocaleString('pt-BR'),
                statusBadge,
                diffMs
            });
        });

        // Update cards
        document.getElementById('val-total-active').innerText = activeCount;
        document.getElementById('val-expiring-today').innerText = expiringTodayCount;
        document.getElementById('val-expired').innerText = expiredCount;

        // Sort by expiration (closest first)
        rows.sort((a, b) => a.diffMs - b.diffMs);

        if (rows.length === 0) {
            tbody.innerHTML = `<tr><td colspan="6" class="p-8 text-center text-slate-500"><i data-lucide="check-circle" class="w-8 h-8 opacity-20 mx-auto mb-3"></i>Nenhuma prescrição no radar para os filtros selecionados.</td></tr>`;
        } else {
            let html = '';
            rows.forEach(r => {
                html += `
                    <tr class="hover:bg-slate-900/50 transition-colors border-b border-slate-800/50">
                        <td class="p-4 text-sm font-bold text-slate-200">${r.patientName}</td>
                        <td class="p-4 text-xs text-slate-400">${r.locationName}</td>
                        <td class="p-4 text-xs text-slate-400">${r.doctorName}</td>
                        <td class="p-4 text-xs text-slate-400">${r.issuedAt}</td>
                        <td class="p-4 text-xs font-mono text-slate-300 font-bold">${r.expiresAt}</td>
                        <td class="p-4 text-[10px]">${r.statusBadge}</td>
                    </tr>
                `;
            });
            tbody.innerHTML = html;
        }

        if (window.lucide) window.lucide.createIcons();

    } catch (error) {
        console.error("Erro ao carregar Dashboard de Validades:", error);
        showToast("Erro ao carregar prescrições.", "error");
        document.getElementById('validity-table-body').innerHTML = `<tr><td colspan="6" class="p-8 text-center text-red-500 font-bold">Erro ao processar dados.</td></tr>`;
    }
};

// Populate Sector Filter
async function populateValidityFilter() {
    if (!currentInstId) return;
    const select = document.getElementById('val-filter-sector');
    if (!select || select.options.length > 1) return; // already populated

    try {
        const q = query(collection(db, 'hospital_locations'), where('institution_id', '==', currentInstId), orderBy('name'));
        const snap = await getDocs(q);

        // Fetch clinical or ward locations
        snap.forEach(doc => {
            const data = doc.data();
            // Assuming locationTypes loaded already in global `locationTypes`
            const tDef = locationTypes.find(t => t.code === data.type_code);
            if (tDef && (tDef.category === 'CLINICAL' || tDef.category === 'STRUCTURE')) {
                const opt = document.createElement('option');
                opt.value = doc.id;
                opt.textContent = data.name;
                select.appendChild(opt);
            }
        });
    } catch (e) {
        console.error("Error populating validity filter", e);
    }
}

// Hooking into loadValidityDashboard to ensure filter is populated once
const _loadVal = window.loadValidityDashboard;
window.loadValidityDashboard = async function () {
    await populateValidityFilter();
    await _loadVal();
}

// --- SALVAR DADOS BÁSICOS DA UNIDADE (inline form in "details-form") ---
document.addEventListener('DOMContentLoaded', () => {
    const detailsForm = document.getElementById('details-form');
    if (!detailsForm) return;

    detailsForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        if (!currentInstId) return;

        const submitBtn = detailsForm.querySelector('button[type="submit"]');
        const oldHtml = submitBtn ? submitBtn.innerHTML : '';
        if (submitBtn) {
            submitBtn.disabled = true;
            submitBtn.innerHTML = `<i data-lucide="loader-2" class="w-4 h-4 animate-spin"></i> Salvando...`;
            if (window.lucide) window.lucide.createIcons();
        }

        const name     = (document.getElementById('df-name')?.value || '').trim();
        const tradeName = (document.getElementById('df-tradeName')?.value || '').trim();
        const cnpj     = (document.getElementById('df-cnpj')?.value || '').trim();
        const cnes     = (document.getElementById('df-cnes')?.value || '').trim();

        try {
            await updateDoc(doc(db, 'institutions', currentInstId), {
                name, tradeName, cnpj, cnes,
                updated_at: new Date()
            });

            const nameDisplay = document.getElementById('inst-name-display');
            if (nameDisplay) nameDisplay.innerText = name || 'Sem Nome';

            showToast('Dados da unidade atualizados com sucesso!');
        } catch (err) {
            console.error(err);
            showToast('Erro ao salvar dados da unidade.', 'error');
        } finally {
            if (submitBtn) {
                submitBtn.disabled = false;
                submitBtn.innerHTML = oldHtml;
                if (window.lucide) window.lucide.createIcons();
            }
        }
    });
});

// ═══════════════════════════════════════════════════════════════════
//  DEVICES TAB — Sub-tabs (Físicos / Filas / Painéis)
// ═══════════════════════════════════════════════════════════════════

window.switchDevicesSubtab = function (name) {
    ['physical', 'queues', 'panels'].forEach(n => {
        const pane = document.getElementById(`devsub-${n}`);
        if (pane) pane.classList.toggle('hidden', n !== name);
    });
    document.querySelectorAll('.devsub-btn').forEach(btn => {
        const active = btn.dataset.devsub === name;
        btn.classList.toggle('bg-indigo-600', active);
        btn.classList.toggle('text-white', active);
        btn.classList.toggle('bg-slate-800', !active);
        btn.classList.toggle('text-slate-300', !active);
    });
};

window.loadPanelsForPairing = async function () {
    const sel = document.getElementById('tv-pair-panel');
    if (!sel || !currentInstId) return;
    try {
        const snap = await getDocs(collection(db, `institutions/${currentInstId}/panels`));
        const opts = ['<option value="">— sem painel (legado) —</option>'];
        snap.forEach(d => {
            const data = d.data();
            opts.push(`<option value="${d.id}">${data.name || d.id}</option>`);
        });
        sel.innerHTML = opts.join('');
    } catch (e) {
        console.warn('[Devices] loadPanelsForPairing:', e);
    }
};

window.openQueuesAdmin = async function () {
    if (!currentInstId) return;
    const { QueuesAdminModal } = await import('./src/ui/admin/QueuesAdminModal.js');
    new QueuesAdminModal({ db, instId: currentInstId, toast: showToast }).open();
};

window.openPanelsAdmin = async function () {
    if (!currentInstId) return;
    const { PanelsAdminModal } = await import('./src/ui/admin/PanelsAdminModal.js');
    const modal = new PanelsAdminModal({ db, instId: currentInstId, toast: showToast });
    await modal.open();
    // Refresh pairing select after closing (in case new panels created)
    const _origClose = modal.close.bind(modal);
    modal.close = () => { _origClose(); window.loadPanelsForPairing?.(); };
};

// ═══════════════════════════════════════════════════════════════════
//  TV DEVICES — Pairing, Commands & Remote Control
// ═══════════════════════════════════════════════════════════════════

/**
 * Load all paired TV devices for the current institution
 * and render them in the devices table.
 */
window.loadPairedDevices = async function () {
    const container = document.getElementById('devices-table-container');
    if (!container || !currentInstId) return;

    container.innerHTML = `
        <div class="p-10 text-center text-slate-500 flex flex-col items-center gap-2">
            <i data-lucide="loader-2" class="w-8 h-8 animate-spin text-indigo-500"></i>
            <span class="text-sm">A carregar dispositivos…</span>
        </div>`;
    if (window.lucide) window.lucide.createIcons();

    try {
        const [snap, panelSnap] = await Promise.all([
            getDocs(
                query(
                    collection(db, 'tv_pairings'),
                    where('institution_id', '==', currentInstId)
                )
            ),
            getDocs(collection(db, `institutions/${currentInstId}/panels`)).catch(() => null),
        ]);
        const panelNames = new Map((panelSnap?.docs || []).map(d => [d.id, d.data().name || d.id]));

        if (snap.empty) {
            container.innerHTML = `
                <div class="p-10 text-center text-slate-500 flex flex-col items-center gap-2">
                    <i data-lucide="tv-2" class="w-8 h-8 text-slate-700"></i>
                    <span class="text-sm">Nenhum dispositivo vinculado ainda.</span>
                    <span class="text-xs text-slate-600">Abra tv.html num ecrã e insira o código acima.</span>
                </div>`;
            if (window.lucide) window.lucide.createIcons();
            return;
        }

        const rows = snap.docs.map(d => {
            const data = d.data();
            const linkedAt = data.linkedAt?.toDate?.()?.toLocaleDateString('pt-BR') ?? '—';
            const roomCount = (data.linked_location_ids || []).length;
            const roomsLabel = roomCount > 0
                ? `<span class="text-xs text-slate-300">${data.locationName || `${roomCount} sala(s)`}</span>`
                : `<span class="text-xs text-slate-500 italic">Todas as salas</span>`;
            const modelLabel = data.panelId
                ? `<span class="text-xs text-slate-300">${panelNames.get(data.panelId) || '(painel removido)'}</span>`
                : `<span class="text-xs text-slate-500 italic">Legado</span>`;
            const statusBadge = data.status === 'LINKED'
                ? `<span class="inline-flex items-center gap-1 bg-emerald-900/40 text-emerald-400 border border-emerald-700/50 text-[10px] font-bold px-2 py-0.5 rounded-full">
                       <span class="w-1.5 h-1.5 bg-emerald-400 rounded-full animate-pulse"></span>Vinculado
                   </span>`
                : `<span class="inline-flex items-center gap-1 bg-slate-800 text-slate-500 border border-slate-700 text-[10px] font-bold px-2 py-0.5 rounded-full">
                       <span class="w-1.5 h-1.5 bg-slate-500 rounded-full"></span>Pendente
                   </span>`;
            return `
                <tr class="border-b border-slate-800 hover:bg-slate-900/50 transition-colors">
                    <td class="px-5 py-3 text-xs font-mono text-slate-400">${d.id.slice(0,12)}…</td>
                    <td class="px-5 py-3">${modelLabel}</td>
                    <td class="px-5 py-3">${roomsLabel}</td>
                    <td class="px-5 py-3">${statusBadge}</td>
                    <td class="px-5 py-3 text-xs text-slate-500">${linkedAt}</td>
                    <td class="px-5 py-3 text-right flex items-center justify-end gap-2">
                        <button onclick="window.editTvDeviceRooms('${d.id}')"
                            class="text-xs text-indigo-400 hover:text-indigo-300 hover:bg-indigo-900/20 border border-indigo-900/30 px-3 py-1 rounded-lg transition-colors">
                            Editar
                        </button>
                        <button onclick="window.unlinkTvDevice('${d.id}')"
                            class="text-xs text-red-400 hover:text-red-300 hover:bg-red-900/20 border border-red-900/30 px-3 py-1 rounded-lg transition-colors">
                            Desvincular
                        </button>
                    </td>
                </tr>`;
        }).join('');

        container.innerHTML = `
            <div class="overflow-x-auto">
                <table class="w-full text-left">
                    <thead>
                        <tr class="bg-slate-950 text-[10px] uppercase tracking-wider text-slate-500 font-bold">
                            <th class="px-5 py-3">ID Dispositivo</th>
                            <th class="px-5 py-3">Modelo</th>
                            <th class="px-5 py-3">Salas</th>
                            <th class="px-5 py-3">Status</th>
                            <th class="px-5 py-3">Vinculado em</th>
                            <th class="px-5 py-3 text-right">Ações</th>
                        </tr>
                    </thead>
                    <tbody class="divide-y divide-slate-800/60">${rows}</tbody>
                </table>
            </div>`;

        // Populate room checkboxes in pairing form
        _populateTvRoomCheckboxes();

    } catch (err) {
        console.error('[TV] loadPairedDevices:', err);
        container.innerHTML = `<div class="p-8 text-center text-red-400 text-sm">Erro ao carregar dispositivos.</div>`;
    }
    if (window.lucide) window.lucide.createIcons();
};

/**
 * Populate the room checkboxes in the pairing form.
 */
async function _populateTvRoomCheckboxes() {
    const container = document.getElementById('tv-rooms-list');
    if (!container || !currentInstId) return;
    try {
        const snap = await getDocs(
            query(collection(db, 'hospital_locations'),
                  where('institution_id', '==', currentInstId),
                  orderBy('name'))
        );
        if (snap.empty) {
            container.innerHTML = '<p class="text-xs text-slate-500 px-2 py-1">Nenhuma sala cadastrada.</p>';
            return;
        }
        container.innerHTML = snap.docs.map(d => `
            <label class="flex items-center gap-2 cursor-pointer hover:bg-slate-800 px-2 py-1.5 rounded-lg transition-colors">
                <input type="checkbox" name="tv-room" value="${d.id}" data-name="${(d.data().name || d.id).replace(/"/g, '&quot;')}"
                    class="w-3.5 h-3.5 rounded accent-emerald-500 flex-shrink-0">
                <span class="text-xs text-slate-300 truncate">${d.data().name || d.id}</span>
            </label>`).join('');
    } catch (_) {
        container.innerHTML = '<p class="text-xs text-red-400 px-2 py-1">Erro ao carregar salas.</p>';
    }
}

const TV_CODE_TTL_MS = 5 * 60 * 1000;

/**
 * Pair a TV device using the 6-digit code entered by admin.
 */
window.pairTvDevice = async function () {
    const code = (document.getElementById('tv-pair-code')?.value || '').trim();

    if (!/^\d{6}$/.test(code)) {
        showToast('Insira um código de 6 dígitos válido.', 'error');
        return;
    }

    const checked = [...document.querySelectorAll('#tv-rooms-list input[name="tv-room"]:checked')];
    const linked_location_ids = checked.map(cb => cb.value);
    const locationName = checked.length > 0
        ? checked.map(cb => cb.dataset.name).join(', ')
        : 'Geral';

    try {
        // Find the device with this code and PENDING status
        const snap = await getDocs(
            query(collection(db, 'tv_pairings'),
                  where('code', '==', code),
                  where('status', '==', 'PENDING'),
                  limit(1))
        );

        // Além de existir e estar PENDING, o código precisa ter sido gerado/renovado
        // dentro da janela de 5 min (TV_CODE_TTL_MS). Sem isso, uma TV que ficou
        // PENDING sem nunca ser pareada (ex.: alguém desistiu no meio do processo)
        // deixaria o código antigo "válido para sempre", já que nada mais o invalida.
        const fresh = !snap.empty
            && (Date.now() - (snap.docs[0].data().updatedAt?.toMillis?.() ?? 0)) < TV_CODE_TTL_MS;

        if (!fresh) {
            // Diagnóstico mais preciso: existe algum dispositivo com este código,
            // só que não está mais PENDING (ou está PENDING mas velho demais)? Isso
            // normalmente significa que o código já rotacionou (a TV gera um novo
            // automaticamente a cada 5 minutos, mostrando um contador na tela) —
            // diferente de um código digitado errado.
            const anySnap = await getDocs(
                query(collection(db, 'tv_pairings'), where('code', '==', code), limit(1))
            );
            showToast(
                anySnap.empty
                    ? 'Código não encontrado. Confira se digitou certo.'
                    : 'Este código expirou (a TV renova automaticamente a cada 5 min). Veja o código atual na tela da TV.',
                'error'
            );
            return;
        }

        const pairingDoc = snap.docs[0];

        // Get institution name
        const instSnap = await getDoc(doc(db, 'institutions', currentInstId));
        const instName = instSnap.data()?.name || 'Clínica';

        const panelId = document.getElementById('tv-pair-panel')?.value || null;

        await updateDoc(pairingDoc.ref, {
            status:              'LINKED',
            institution_id:      currentInstId,
            panelId:             panelId,
            linked_location_ids: linked_location_ids,
            locationName,
            instName,
            linkedBy:            currentUserId,
            linkedAt:            serverTimestamp(),
            updatedAt:           serverTimestamp()
        });

        showToast('Dispositivo vinculado com sucesso!');
        document.getElementById('tv-pair-code').value = '';
        document.querySelectorAll('#tv-rooms-list input[name="tv-room"]')
            .forEach(cb => { cb.checked = false; });
        window.loadPairedDevices();
    } catch (err) {
        console.error('[TV] pairTvDevice:', err);
        showToast('Erro ao vincular dispositivo.', 'error');
    }
};

/**
 * Unlink a TV device.
 */
window.unlinkTvDevice = async function (deviceId) {
    const confirmed = await RegexUI.danger(
        'Desvincular Dispositivo',
        'Este ecrã voltará ao modo de pareamento. Continuar?',
        { confirmText: 'Desvincular' }
    );
    if (!confirmed) return;

    try {
        await updateDoc(doc(db, 'tv_pairings', deviceId), {
            status:              'PENDING',
            institution_id:      null,
            linked_location_ids: [],
            locationName:        null,
            instName:            null,
            // Limpa o código antigo: sem isso, o código usado da ÚLTIMA vez que essa
            // TV foi pareada continuava gravado no doc (a TV, uma vez LINKED, nunca
            // mais grava/rotaciona code). Um código velho — de dias atrás, por exemplo,
            // anotado ou lembrado por alguém — voltaria a "funcionar" para reparear
            // mesmo não sendo o código atual exibido na tela da TV.
            code:                null,
            updatedAt:           serverTimestamp()
        });
        showToast('Dispositivo desvinculado.');
        window.loadPairedDevices();
    } catch (err) {
        console.error('[TV] unlinkTvDevice:', err);
        showToast('Erro ao desvincular dispositivo.', 'error');
    }
};

/**
 * Edit the monitored rooms and panel/model of a paired TV device without unlinking it.
 * A regra do Firestore (Caminho 4) já permitia atualizar `panelId` de uma TV LINKED —
 * só faltava a UI para trocar o modelo sem precisar desvincular e reparear do zero.
 */
window.editTvDeviceRooms = async function (deviceId) {
    if (!currentInstId) return;

    // Load current pairing data
    let currentLinked = [];
    let currentPanelId = '';
    try {
        const pairSnap = await getDoc(doc(db, 'tv_pairings', deviceId));
        if (!pairSnap.exists()) { showToast('Dispositivo não encontrado.', 'error'); return; }
        currentLinked = pairSnap.data().linked_location_ids || [];
        currentPanelId = pairSnap.data().panelId || '';
    } catch (err) {
        showToast('Erro ao carregar dados do dispositivo.', 'error');
        return;
    }

    // Load all locations
    let locDocs = [];
    try {
        const locSnap = await getDocs(
            query(collection(db, 'hospital_locations'),
                  where('institution_id', '==', currentInstId),
                  orderBy('name'))
        );
        locDocs = locSnap.docs;
    } catch (_) {}

    // Load all panel configs (modelos)
    let panelDocs = [];
    try {
        const panelSnap = await getDocs(collection(db, `institutions/${currentInstId}/panels`));
        panelDocs = panelSnap.docs;
    } catch (_) {}

    const checkboxesHtml = locDocs.length > 0
        ? locDocs.map(d => `
            <label class="flex items-center gap-2 cursor-pointer hover:bg-slate-700/50 px-3 py-2 rounded-lg transition-colors">
                <input type="checkbox" name="edit-room" value="${d.id}"
                    data-name="${(d.data().name || d.id).replace(/"/g, '&quot;')}"
                    ${currentLinked.includes(d.id) ? 'checked' : ''}
                    class="w-4 h-4 rounded accent-emerald-500 flex-shrink-0">
                <span class="text-sm text-slate-200">${d.data().name || d.id}</span>
            </label>`).join('')
        : '<p class="text-sm text-slate-500 px-3 py-2">Nenhuma sala cadastrada.</p>';

    const panelOptionsHtml = ['<option value="">— sem painel (legado) —</option>']
        .concat(panelDocs.map(d =>
            `<option value="${d.id}" ${currentPanelId === d.id ? 'selected' : ''}>${d.data().name || d.id}</option>`
        )).join('');

    const { isConfirmed } = await Swal.fire({
        title: 'Editar Dispositivo',
        html: `<div class="text-left space-y-4">
                   <div>
                       <label class="block text-xs uppercase font-bold text-slate-500 mb-1">Modelo de painel</label>
                       <select id="edit-tv-panel" class="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-white text-sm">
                           ${panelOptionsHtml}
                       </select>
                   </div>
                   <div>
                       <p class="text-slate-400 text-sm mb-2">Salas monitoradas. Deixe tudo desmarcado para monitorar todas.</p>
                       <div class="space-y-0.5 max-h-52 overflow-y-auto border border-slate-700 rounded-xl p-2 bg-slate-900">
                           ${checkboxesHtml}
                       </div>
                   </div>
               </div>`,
        showCancelButton: true,
        confirmButtonText: 'Salvar',
        cancelButtonText: 'Cancelar',
        confirmButtonColor: '#059669',
        background: '#1e293b',
        color: '#f1f5f9',
    });

    if (!isConfirmed) return;

    const checked = [...document.querySelectorAll('.swal2-html-container input[name="edit-room"]:checked')];
    const linked_location_ids = checked.map(cb => cb.value);
    const locationName = checked.length > 0
        ? checked.map(cb => cb.dataset.name).join(', ')
        : 'Geral';
    const panelId = document.getElementById('edit-tv-panel')?.value || null;

    try {
        await updateDoc(doc(db, 'tv_pairings', deviceId), {
            linked_location_ids,
            locationName,
            panelId,
            updatedAt: serverTimestamp()
        });
        showToast('Dispositivo atualizado! A TV precisa recarregar para aplicar (use "Recarregar Painéis" ou aguarde o próximo boot).');
        window.loadPairedDevices();
    } catch (err) {
        console.error('[TV] editTvDeviceRooms:', err);
        showToast('Erro ao atualizar dispositivo.', 'error');
    }
};

/**
 * Send a remote command to all paired TV panels.
 *
 * type = 'REFRESH' → all TVs reload
 * type = 'ALERT'   → prompt for message, broadcast globalAlert
 *
 * After 35 s the globalAlert is automatically cleared (timeout-based).
 */
window.sendTvCommand = async function (type) {
    if (!currentInstId) return;

    const cmdRef = doc(db, `institutions/${currentInstId}/configurations/tv_commands`);

    if (type === 'REFRESH') {
        const ok = await RegexUI.confirm(
            'Recarregar Painéis',
            'Todos os ecrãs desta unidade serão recarregados agora. Confirmar?',
            { confirmText: 'Recarregar' }
        );
        if (!ok) return;

        try {
            await setDoc(cmdRef, {
                lastCommand: 'REFRESH',
                timestamp:   serverTimestamp()
            }, { merge: true });
            showToast('Comando de recarga enviado a todos os painéis.');
        } catch (err) {
            console.error('[TV] sendTvCommand REFRESH:', err);
            showToast('Erro ao enviar comando.', 'error');
        }
        return;
    }

    if (type === 'AUDIO_PROMPT') {
        const ok = await RegexUI.confirm(
            'Solicitar Ativação de Áudio',
            'Será enviado um pedido ao ecrã para exibir o botão de ativação de áudio. Um utilizador terá de tocar no ecrã para confirmar. Continuar?',
            { confirmText: 'Enviar' }
        );
        if (!ok) return;
        try {
            await setDoc(cmdRef, {
                lastCommand: 'AUDIO_PROMPT',
                timestamp:   serverTimestamp()
            }, { merge: true });
            showToast('Pedido de ativação de áudio enviado.');
        } catch (err) {
            console.error('[TV] sendTvCommand AUDIO_PROMPT:', err);
            showToast('Erro ao enviar comando.', 'error');
        }
        return;
    }

    if (type === 'ALERT') {
        const { value: message } = await Swal.fire({
            title: 'Alerta Geral',
            input: 'textarea',
            inputLabel: 'Mensagem a exibir nos ecrãs (30 segundos)',
            inputPlaceholder: 'Ex: Sistema do convênio fora do ar…',
            inputAttributes: { rows: 3 },
            showCancelButton: true,
            confirmButtonText: 'Enviar Alerta',
            cancelButtonText: 'Cancelar',
            confirmButtonColor: '#d97706',
            cancelButtonColor: '#dcdfe1',
            customClass: {
                popup: 'swal-regexmed-popup',
                title: 'swal-regexmed-title',
            },
            inputValidator: (v) => (!v || !v.trim()) ? 'Escreva uma mensagem.' : null
        });

        if (!message || !message.trim()) return;

        try {
            await setDoc(cmdRef, {
                globalAlert:    message.trim(),
                alertTimestamp: serverTimestamp(),
                lastCommand:    'ALERT',
                timestamp:      serverTimestamp()
            }, { merge: true });

            showToast('Alerta enviado. Os ecrãs irão exibir a mensagem.');

            // Auto-clear the globalAlert after 35 s so TVs loaded after TTL don't see stale message
            setTimeout(async () => {
                try {
                    await setDoc(cmdRef, {
                        globalAlert:    '',
                        alertTimestamp: serverTimestamp()
                    }, { merge: true });
                } catch (_) { /* silent cleanup */ }
            }, 35000);

        } catch (err) {
            console.error('[TV] sendTvCommand ALERT:', err);
            showToast('Erro ao enviar alerta.', 'error');
        }
    }
};

// ─── Configurações da Instituição ────────────────────────────────────────────

const _UFS = ['AC','AL','AP','AM','BA','CE','DF','ES','GO','MA','MT','MS','MG',
              'PA','PB','PR','PE','PI','RJ','RN','RS','RO','RR','SC','SP','SE','TO'];

/** Carrega configurações de institutions/{id}/configurations/main e preenche o form */
window.loadConfig = async function () {
    if (!currentInstId) return;
    try {
        // Popula select de UFs
        const ufSel = document.getElementById('cfg-uf');
        if (ufSel && ufSel.options.length <= 1) {
            _UFS.forEach(uf => {
                const opt = document.createElement('option');
                opt.value = uf; opt.textContent = uf;
                ufSel.appendChild(opt);
            });
        }

        // Configura preview de logo ao selecionar arquivo
        const setupLogoPreview = (inputId, previewId) => {
            const input = document.getElementById(inputId);
            const preview = document.getElementById(previewId);
            if (input && !input._previewBound) {
                input._previewBound = true;
                input.addEventListener('change', e => {
                    const file = e.target.files[0];
                    if (file && preview) {
                        preview.src = URL.createObjectURL(file);
                        preview.classList.remove('hidden');
                    }
                });
            }
        };
        setupLogoPreview('cfg-logo1-upload', 'cfg-logo1-preview');
        setupLogoPreview('cfg-logo2-upload', 'cfg-logo2-preview');

        const snap = await getDoc(doc(db, `institutions/${currentInstId}/configurations/main`));
        const cfg  = snap.exists() ? snap.data() : {};

        const set = (id, val) => { const el = document.getElementById(id); if (el) el.value = val ?? ''; };
        const setChecked = (id, val) => { const el = document.getElementById(id); if (el) el.checked = !!val; };
        const setLabel   = (id, val) => { const el = document.getElementById(id); if (el) el.textContent = val ?? ''; };

        set('cfg-nome',        cfg.nomeInstituicao);
        set('cfg-cnes',        cfg.cnes);
        set('cfg-mantenedora', cfg.nomeMantenedora);
        set('cfg-secundaria',  cfg.nomeSecundaria);
        set('cfg-endereco',    cfg.endereco);
        set('cfg-cidade',      cfg.cidade);
        set('cfg-uf',          cfg.uf);
        set('cfg-contato1',    cfg.contato1);
        set('cfg-contato2',    cfg.contato2);
        set('cfg-admin-name',  cfg.adminName);
        set('cfg-admin-email', cfg.adminEmail);

        const tts  = cfg.ttsVolume  ?? 5;
        const bell = cfg.bellVolume ?? 5;
        const vMode = cfg.volumeMode ?? 'MANUAL';
        set('cfg-tts-volume',  tts);
        set('cfg-bell-volume', bell);
        set('cfg-volume-mode', vMode);
        setLabel('cfg-tts-label',  tts);
        setLabel('cfg-bell-label', bell);
        setChecked('cfg-strict-inventory', cfg.strict_inventory_control);

        // Previews de logo existentes
        const showLogo = (url, previewId) => {
            if (!url) return;
            const el = document.getElementById(previewId);
            if (el) { el.src = url; el.classList.remove('hidden'); }
        };
        showLogo(cfg.logo1_url, 'cfg-logo1-preview');
        showLogo(cfg.logo2_url, 'cfg-logo2-preview');

        document.getElementById('cfg-save-status').textContent = '';
    } catch (err) {
        console.error('[Config] loadConfig:', err);
        showToast('Erro ao carregar configurações.', 'error');
    }
};

/** Faz upload de logo para o Storage e retorna a URL pública */
async function _uploadLogoAdmin(file, slot) {
    const path = `institutions/${currentInstId}/logos/${slot}_${Date.now()}`;
    const snap  = await uploadBytes(storageRef(storage, path), file);
    return await getDownloadURL(snap.ref);
}

/** Coleta o form e salva em Firestore */
window.saveConfigAdmin = async function () {
    if (!currentInstId) return;

    const btn    = document.querySelector('[onclick="window.saveConfigAdmin()"]');
    const status = document.getElementById('cfg-save-status');
    if (btn)    { btn.disabled = true; btn.textContent = 'Salvando…'; }
    if (status) status.textContent = '';

    try {
        const get = id => document.getElementById(id)?.value?.trim() ?? '';

        const cfg = {
            nomeInstituicao:          get('cfg-nome'),
            cnes:                     get('cfg-cnes'),
            nomeMantenedora:          get('cfg-mantenedora'),
            nomeSecundaria:           get('cfg-secundaria'),
            endereco:                 get('cfg-endereco'),
            cidade:                   get('cfg-cidade'),
            uf:                       get('cfg-uf'),
            contato1:                 get('cfg-contato1'),
            contato2:                 get('cfg-contato2'),
            adminName:                get('cfg-admin-name'),
            adminEmail:               get('cfg-admin-email'),
            volumeMode:               document.getElementById('cfg-volume-mode')?.value ?? 'MANUAL',
            ttsVolume:                document.getElementById('cfg-tts-volume')?.value ?? 5,
            bellVolume:               document.getElementById('cfg-bell-volume')?.value ?? 5,
            strict_inventory_control: document.getElementById('cfg-strict-inventory')?.checked ?? false,
        };

        // Upload de logos se novos arquivos foram selecionados
        const file1 = document.getElementById('cfg-logo1-upload')?.files[0];
        const file2 = document.getElementById('cfg-logo2-upload')?.files[0];
        if (file1) cfg.logo1_url = await _uploadLogoAdmin(file1, 'logo1');
        if (file2) cfg.logo2_url = await _uploadLogoAdmin(file2, 'logo2');

        // 1. Salva configuração local
        await setDoc(doc(db, `institutions/${currentInstId}/configurations/main`), cfg, { merge: true });

        // 2. Sincroniza campos principais no documento raiz da instituição
        await updateDoc(doc(db, 'institutions', currentInstId), {
            name:                     cfg.nomeInstituicao,
            cnes:                     cfg.cnes,
            mantenedora:              cfg.nomeMantenedora,
            adminName:                cfg.adminName,
            adminEmail:               cfg.adminEmail,
            strict_inventory_control: cfg.strict_inventory_control,
            updatedAt:                serverTimestamp(),
        });

        showToast('Configurações salvas com sucesso!');
        if (status) status.textContent = '✓ Salvo';
    } catch (err) {
        console.error('[Config] saveConfigAdmin:', err);
        showToast('Erro ao salvar configurações.', 'error');
    } finally {
        if (btn) {
            btn.disabled = false;
            btn.innerHTML = '<i data-lucide="save" class="w-4 h-4 inline-block mr-1"></i> Salvar Configurações';
            if (window.lucide) window.lucide.createIcons();
        }
    }
};

/**
 * Abre o modal de gestão de ambientes/lotação a partir do dashboard de administração.
 * Injeta currentInstId em state.establishmentId para que LocationsAdminModal funcione
 * fora do contexto do main.js.
 */
window.openLocationsAdmin = async function () {
    if (!currentInstId) { showToast('Instituição não identificada.', 'error'); return; }
    // LocationsAdminModal usa state.establishmentId (de firebaseConfig.js)
    state.establishmentId = currentInstId;
    state.config = state.config || {};
    state.config.nomeInstituicao = document.getElementById('cfg-nome')?.value || state.config.nomeInstituicao || '';
    const { LocationsAdminModal } = await import('./src/ui/LocationsAdminModal.js');
    const modal = new LocationsAdminModal();
    await modal.open();
};
