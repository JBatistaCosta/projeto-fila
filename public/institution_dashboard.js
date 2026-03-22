import { app } from "./src/config/firebase.js";
import { getAuth, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-auth.js";
import { getFirestore, doc, getDoc, collection, query, orderBy, limit, getDocs, where, addDoc, updateDoc, deleteDoc, setDoc, writeBatch, serverTimestamp } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js";
import { getFunctions, httpsCallable } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-functions.js";
import { SusDataService } from './src/services/susDataService.js';
import { renderLocationTree, getLocationIcon } from './uiadmin/templates/structure.js';

const auth = getAuth(app);
const db = getFirestore(app);
const functions = getFunctions(app);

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


// 2. CARREGAR DADOS BíSICOS
async function loadInstitutionDetails() {
    try {
        const instRef = doc(db, 'institutions', currentInstId);
        const instSnap = await getDoc(instRef);

        if (instSnap.exists()) {
            const data = instSnap.data();
            const instName = data.name || data.tradeName || 'Sem Nome';
            const nameEl = document.getElementById('inst-name-display');
            if (nameEl) {
                nameEl.innerText = instName;
                nameEl.title = instName; // tooltip para nomes longos
            }
            document.title = `IronHealth â€” ${instName}`;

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
                // Old random-ID doc â€” schedule for deletion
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

// --- ESTRUTURA FíSICA ---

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
        // Different parent: reparent â€” move dragged node to be a child of target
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

// --- MÓDULOS DISPONíVEIS (mapeados para applyPermissionsToUI em main.js) ---
const MODULE_DEFINITIONS = [
    { key: 'module_reception_view', label: 'Recepção (Apenas Ver)' },
    { key: 'module_reception_edit', label: 'Recepção (Adicionar/Editar)' },
    { key: 'module_triage_view', label: 'Triagem (Apenas Ver)' },
    { key: 'module_triage_edit', label: 'Triagem (Classificar)' },
    { key: 'module_medical_record', label: 'Médico (Total)' },
    { key: 'module_pharmacy', label: 'Farmácia' },
    { key: 'module_radiology', label: 'Radiologia' },
    { key: 'module_nursing', label: 'Enfermaria' },
    { key: 'module_same', label: 'SAME' },
    { key: 'module_inpatient', label: 'Internamento' },
    { key: 'module_hygiene', label: 'Higienização' },
    { key: 'module_billing', label: 'Faturamento' },
    { key: 'module_indicadores', label: 'Indicadores' },
    { key: 'module_admin', label: 'Gestão Local' },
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
            if (data.institution_id === currentInstId || data.institution_id === null) {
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
window._editingUserId = null; // Flag para distinguir edição de criação

window.openInviteModal = async function () {
    // Reset modo edição
    window._editingUserId = null;
    const emailField = document.getElementById('invite-email');
    if (emailField) { emailField.removeAttribute('readonly'); emailField.classList.remove('opacity-50', 'cursor-not-allowed'); }

    // Restaurar título e botão para modo criação
    const modalTitle = document.querySelector('#modal-invite .text-xl');
    if (modalTitle) modalTitle.innerHTML = '<i data-lucide="user-plus" class="w-5 h-5 text-emerald-500"></i> Convidar Membro';
    const submitBtn = document.getElementById('btn-send-invite');
    if (submitBtn) submitBtn.innerHTML = '<i data-lucide="send" class="w-4 h-4"></i> Enviar Convite';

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

window.openEditUserModal = async function (uid) {
    if (!currentInstId || !uid) return;

    try {
        // 1. Buscar dados do usuário
        const userRef = doc(db, `institutions/${currentInstId}/users`, uid);
        const userSnap = await getDoc(userRef);
        if (!userSnap.exists()) { showToast('Usuário não encontrado.', 'error'); return; }
        const userData = userSnap.data();

        // 2. Abrir o modal (carrega cargos e reseta form)
        await window.openInviteModal();

        // 3. Setar flag de edição
        window._editingUserId = uid;

        // 4. Alterar título e botão para modo edição
        const modalTitle = document.querySelector('#modal-invite .text-xl');
        if (modalTitle) modalTitle.innerHTML = '<i data-lucide="pencil" class="w-5 h-5 text-blue-400"></i> Editar Membro';
        const submitBtn = document.getElementById('btn-send-invite');
        if (submitBtn) submitBtn.innerHTML = '<i data-lucide="save" class="w-4 h-4"></i> Salvar Altera&ccedil;&otilde;es';

        // 5. Preencher campos básicos
        document.getElementById('invite-name').value = userData.fullName || '';
        const emailField = document.getElementById('invite-email');
        emailField.value = userData.email || '';
        emailField.setAttribute('readonly', true);
        emailField.classList.add('opacity-50', 'cursor-not-allowed');

        document.getElementById('invite-cpf').value = userData.cpf || '';
        document.getElementById('invite-gender').value = userData.gender || 'M';

        // 6. Marcar cargos atuais (aguardar renderização dos checkboxes)
        await new Promise(r => setTimeout(r, 200)); // Espera cargos renderizarem
        if (Array.isArray(userData.roles)) {
            userData.roles.forEach(roleId => {
                const cb = document.querySelector(`input[name="invite-roles"][value="${roleId}"]`);
                if (cb) cb.checked = true;
            });
        }

        // 7. Disparar renderização de campos customizados
        window.handleRoleSelectionChange();

        // 8. Preencher campos customizados (aguardar renderização)
        if (userData.customFields && typeof userData.customFields === 'object') {
            await new Promise(r => setTimeout(r, 100));
            Object.entries(userData.customFields).forEach(([key, value]) => {
                const input = document.querySelector(`[data-custom-field="${key}"]`);
                if (input) input.value = value || '';
            });
        }

        if (window.lucide) window.lucide.createIcons();

    } catch (err) {
        console.error('Erro ao abrir edição:', err);
        showToast('Erro ao carregar dados do usuário.', 'error');
    }
}

window.handleRoleSelectionChange = function () {
    const selectedRoles = Array.from(document.querySelectorAll('input[name="invite-roles"]:checked')).map(cb => cb.value);
    const customFieldsContainer = document.getElementById('invite-custom-fields-container');

    // Gather all required fields from selected roles
    // Prioriza required_fields (padrão), fallback para customFields (retrocompatibilidade)
    const fieldsMap = new Map();
    selectedRoles.forEach(roleId => {
        const roleData = window.cachedRoles[roleId];
        if (!roleData) return;
        const fields = (Array.isArray(roleData.required_fields) && roleData.required_fields.length > 0)
            ? roleData.required_fields
            : (Array.isArray(roleData.customFields) ? roleData.customFields : []);
        fields.forEach(field => {
            const mapKey = field.key || field.name;
            if (fieldsMap.has(mapKey)) {
                if (field.required) fieldsMap.get(mapKey).required = true;
            } else {
                fieldsMap.set(mapKey, { ...field });
            }
        });
    });

    if (fieldsMap.size === 0) {
        customFieldsContainer.innerHTML = '';
        return;
    }

    let html = '<label class="block text-xs uppercase font-bold text-emerald-500 mb-2 border-t border-slate-800 pt-4">Campos Adicionais Requeridos pelo Cargo</label><div class="grid grid-cols-2 gap-4">';
    fieldsMap.forEach((field, mapKey) => {
        const fieldKey = field.key || mapKey;       // chave para data-custom-field
        const fieldLabel = field.name || field.label || mapKey; // rótulo exibido
        const requiredAttr = field.required ? 'required' : '';
        const requiredLabel = field.required ? '<span class="text-red-400">*</span>' : '<span class="text-slate-500">(Opcional)</span>';

        let inputHtml = '';
        if (field.type === 'uf') {
            inputHtml = `
                <select data-custom-field="${fieldKey}" data-custom-type="uf" ${requiredAttr} class="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white focus:border-emerald-500 outline-none transition-colors">
                    <option value="">Selecione UF</option>
                    <option value="AC">Acre</option><option value="AL">Alagoas</option><option value="AP">Amapá</option><option value="AM">Amazonas</option><option value="BA">Bahia</option><option value="CE">Ceará</option><option value="DF">Distrito Federal</option><option value="ES">Espírito Santo</option><option value="GO">Goiás</option><option value="MA">Maranhão</option><option value="MT">Mato Grosso</option><option value="MS">Mato Grosso do Sul</option><option value="MG">Minas Gerais</option><option value="PA">Pará</option><option value="PB">Paraíba</option><option value="PR">Paraná</option><option value="PE">Pernambuco</option><option value="PI">Piauí</option><option value="RJ">Rio de Janeiro</option><option value="RN">Rio Grande do Norte</option><option value="RS">Rio Grande do Sul</option><option value="RO">Rondônia</option><option value="RR">Roraima</option><option value="SC">Santa Catarina</option><option value="SP">São Paulo</option><option value="SE">Sergipe</option><option value="TO">Tocantins</option>
                </select>
            `;
        } else if (field.type === 'date') {
            inputHtml = `<input type="date" data-custom-field="${fieldKey}" data-custom-type="date" ${requiredAttr} class="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white focus:border-emerald-500 outline-none transition-colors">`;
        } else if (field.type === 'number') {
            inputHtml = `<input type="number" data-custom-field="${fieldKey}" data-custom-type="number" ${requiredAttr} placeholder="Preencher ${fieldLabel}" class="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white focus:border-emerald-500 outline-none transition-colors">`;
        } else if (field.type === 'cbo_search') {
            inputHtml = `
                <div class="relative w-full">
                    <div class="absolute inset-y-0 left-0 flex items-center pl-3 pointer-events-none text-emerald-500">
                        <i data-lucide="search" class="w-4 h-4"></i>
                    </div>
                    <input type="text" data-custom-field="${fieldKey}" data-custom-type="cbo_search" ${requiredAttr} placeholder="Buscar CBO ou Cargo..." autocomplete="off" onkeyup="searchLocalCBO(this)" class="w-full bg-slate-950 border border-slate-700 rounded-lg pl-9 pr-3 py-2 text-sm text-white focus:border-emerald-500 outline-none transition-colors">
                    <ul class="cbo-autocomplete-results hidden absolute z-50 w-full bg-slate-900 border border-slate-700 rounded-lg mt-1 max-h-48 overflow-y-auto shadow-2xl custom-scrollbar text-xs text-slate-300"></ul>
                </div>
            `;
        } else {
            // Default: text
            inputHtml = `<input type="text" data-custom-field="${fieldKey}" data-custom-type="text" ${requiredAttr} placeholder="Preencher ${fieldLabel}" class="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white focus:border-emerald-500 outline-none transition-colors">`;
        }

        html += `
            <div class="col-span-2 md:col-span-1 border border-slate-800 p-3 rounded-lg bg-slate-900/50">
                <label class="block text-[10px] uppercase font-bold text-slate-400 mb-1 flex justify-between items-center">${fieldLabel} ${requiredLabel}</label>
                ${inputHtml}
            </div>
        `;
    });
    html += '</div>';
    customFieldsContainer.innerHTML = html;
};

// Utilitário: restaurar modal de convite para estado inicial após fechar no modo edição
function _resetInviteModal() {
    window._editingUserId = null;
    const emailField = document.getElementById('invite-email');
    if (emailField) {
        emailField.removeAttribute('readonly');
        emailField.classList.remove('opacity-50', 'cursor-not-allowed');
    }
    const modalTitle = document.querySelector('#modal-invite .text-xl');
    if (modalTitle) modalTitle.innerHTML = '<i data-lucide="user-plus" class="w-5 h-5 text-emerald-400"></i> Convidar Membro';
    const submitBtn = document.getElementById('btn-send-invite');
    if (submitBtn) submitBtn.innerHTML = '<i data-lucide="send" class="w-4 h-4"></i> Enviar Convite';
}

const _origCloseModal = window.closeModal;
window.closeModal = function (modalId) {
    if (modalId === 'modal-invite') _resetInviteModal();
    _origCloseModal(modalId);
};

document.getElementById('form-invite')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!currentInstId) return;

    const emailValue = document.getElementById('invite-email').value;

    // Passo 1 â€” Confirmação de segurança antes de enviar o convite
    const confirmed = await RegexUI.confirm(
        'Enviar Convite',
        `Confirma o envio do convite para ${emailValue}?`,
        { confirmButtonText: 'Sim, enviar', cancelButtonText: 'Cancelar', icon: 'question' }
    );
    if (!confirmed) return;

    const btn = document.getElementById('btn-send-invite');
    const oldHtml = btn.innerHTML;
    btn.disabled = true;

    // Passo 2 â€” Feedback de processamento imediato
    showToast(`Enviando convite para ${emailValue}...`, 'info');

    const selectedRoles = Array.from(document.querySelectorAll('input[name="invite-roles"]:checked')).map(cb => cb.value);
    const customFields = {};
    document.querySelectorAll('#invite-custom-fields-container [data-custom-field]').forEach(input => {
        customFields[input.getAttribute('data-custom-field')] = input.value?.trim() || '';
    });

    // â”€â”€ MODO EDIÇÃO â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
    if (window._editingUserId) {
        btn.innerHTML = `<i data-lucide="loader-2" class="w-4 h-4 animate-spin"></i> Salvando...`;
        const uid = window._editingUserId;
        const fullName = document.getElementById('invite-name').value.trim();
        const cpf = document.getElementById('invite-cpf').value.trim() || null;
        const gender = document.getElementById('invite-gender').value || 'M';
        const now = new Date();

        // Campos de conselho profissional vindos dos custom fields
        const councilNumber = customFields['councilNumber'] || null;
        const councilUF = customFields['councilUF'] || null;
        const councilAcronym = customFields['councilAcronym'] || null;
        const councilCustomAcronym = customFields['councilCustomAcronym'] || null;

        try {
            const userInstRef = doc(db, `institutions/${currentInstId}/users`, uid);
            await updateDoc(userInstRef, {
                fullName, cpf, gender, roles: selectedRoles,
                councilNumber, councilUF, councilAcronym, councilCustomAcronym,
                customFields, updatedAt: now
            });

            // Atualizar também o perfil global (nome, cpf, gênero)
            // const userProfileRef = doc(db, 'user_profiles', uid);
            // await updateDoc(userProfileRef, {
            //     name: fullName, cpf, gender,
            //     councilNumber, councilUF, councilAcronym, councilCustomAcronym,
            //     updatedAt: now
            // });

            showToast('Usuário atualizado com sucesso!');
            window.closeModal('modal-invite');
            window.loadLocalUsers();
        } catch (err) {
            console.error(err);
            showToast(err.message || 'Erro ao salvar alterações.', 'error');
        } finally {
            btn.disabled = false;
            btn.innerHTML = oldHtml;
        }
        return; // não continuar para o bloco de convite
    }

    // â”€â”€ MODO CONVITE (padrão) â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
    btn.innerHTML = `<i data-lucide="loader-2" class="w-4 h-4 animate-spin"></i> Enviando...`;

    const payload = {
        establishmentId: currentInstId,
        email: emailValue,
        fullName: document.getElementById('invite-name').value,
        cpf: document.getElementById('invite-cpf').value || null,
        gender: document.getElementById('invite-gender').value || 'M',
        roles: selectedRoles,
        customFields,
        observation: 'Convidado via Painel Local'
    };

    try {
        // Passo 3 â€” Execução da Cloud Function
        const secureInviteUser = httpsCallable(functions, 'secureInviteUser');
        const res = await secureInviteUser(payload);
        // Passo 4 â€” Feedback de sucesso
        showToast('Convite enviado com sucesso!', 'success');
        window.closeModal('modal-invite');
        window.loadLocalUsers();
    } catch (err) {
        console.error(err);
        // Passo 4 (falha) â€” Modal de erro garantindo visibilidade ao administrador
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

        // Cache roles da instituição (globais + específicos desta inst)
        const rolesSnap = await getDocs(_collection(db, 'app_roles'));
        const rolesCache = {};
        rolesSnap.forEach(r => {
            const d = r.data();
            if (d.institution_id === currentInstId || d.institution_id === null || d.institution_id === undefined) {
                rolesCache[r.id] = d;
            }
        });

        let html = '';
        if (querySnapshot.empty) {
            html = `<tr><td colspan="4" class="p-8 text-center text-slate-500">Nenhum usuário encontrado.</td></tr>`;
        } else {
            querySnapshot.forEach(doc => {
                const data = doc.data();
                const uid = doc.id;
                const rolesStr = data.roles && data.roles.length
                    ? data.roles.map(r => {
                        const rd = rolesCache[r];
                        return rd ? (rd.name || rd.acronym || r) : `<span class="text-slate-600 text-[10px]" title="ID: ${r}">Cargo não identificado</span>`;
                    }).join(', ')
                    : 'Nenhum';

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
                         <td class="p-5 text-right flex items-center justify-end gap-1">
                             <button onclick="openEditUserModal('${uid}')" class="p-2 text-blue-400 hover:text-white hover:bg-blue-600 rounded transition" title="Editar">
                                    <i data-lucide="pencil" class="w-4 h-4"></i>
                                </button>
                             <button onclick="resendInvite('${uid}', '${data.email}')" class="p-2 text-amber-400 hover:text-white hover:bg-amber-600 rounded transition" title="Reenviar Convite por Email">
                                    <i data-lucide="mail" class="w-4 h-4"></i>
                                </button>
                             ${data.status === 'REVOKED' ?
                        `<button onclick="toggleUserStatus('${uid}', '${data.email}', 'RESTORE')" class="p-2 text-emerald-500 hover:text-white hover:bg-emerald-600 rounded transition" title="Restaurar Acesso">
                                    <i data-lucide="check-circle" class="w-4 h-4"></i>
                                </button>` :
                        `<button onclick="toggleUserStatus('${uid}', '${data.email}', 'REVOKE')" class="p-2 text-red-500 hover:text-white hover:bg-red-600 rounded transition" title="Revogar Acesso">
                                    <i data-lucide="ban" class="w-4 h-4"></i>
                                </button>`
                    }
                    ${isSuperAdmin ? `<button onclick="superAdminOverride('${uid}', '${data.email}', '${(data.fullName || '').replace(/'/g, "\\\\'")}')" class="p-2 text-amber-500 hover:text-white hover:bg-amber-600 rounded transition ml-1" title="ðŸ›¡ï¸ Master Override">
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

window.resendInvite = async function (uid, email) {
    if (!confirm(`Reenviar email de convite para ${email}?`)) return;
    try {
        showToast('Reenviando convite...', 'success');
        const resendFn = httpsCallable(functions, 'resendInviteEmail');
        await resendFn({ uid, institutionId: currentInstId });
        showToast(`Convite reenviado para ${email}`, 'success');
    } catch (err) {
        console.error(err);
        showToast('Erro ao reenviar convite: ' + (err.message || err), 'error');
    }
};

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
        'ðŸ›¡ï¸ Super Admin Override',
        `Excluir usuário "${fullName}"? Esta ação será executada com privilégios de Super Admin.`,
        { confirmButtonText: 'Sim, excluir' }
    );
    if (confirmed) {
        toggleUserStatus(uid, email, 'REVOKE');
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

// NOTE: switchTab é declarado no HTML inline <script>. Não sobrescrever aqui.

// ─── FUNÇÕES / ATRIBUIÇÕES ────────────────────────────────────────────────────

async function _populateFunctionRoleSelect() {
    const sel = document.getElementById('function-role-select');
    if (!sel) return;
    const snap = await getDocs(query(collection(db, 'app_roles')));
    const roles = snap.docs
        .filter(d => d.data().institution_id === currentInstId || d.data().institution_id === null)
        .map(d => ({ id: d.id, name: d.data().name || d.id }));
    sel.innerHTML = `<option value="">Selecione um cargo...</option>` +
        roles.map(r => `<option value="${r.id}" data-name="${r.name}">${r.name}</option>`).join('');
}

window.loadFunctions = async function () {
    if (!currentInstId) return;
    const container = document.getElementById('functions-table-body');
    container.innerHTML = `<div class="p-4 text-center"><i data-lucide="loader-2" class="w-5 h-5 animate-spin text-violet-400 mx-auto"></i></div>`;
    if (window.lucide) window.lucide.createIcons();

    try {
        await _populateFunctionRoleSelect();

        const q = query(
            collection(db, 'hospital_functions'),
            where('institution_id', '==', currentInstId),
            orderBy('name')
        );
        const snap = await getDocs(q);

        if (snap.empty) {
            container.innerHTML = `<p class="text-sm text-slate-500 text-center py-6">Nenhuma função cadastrada ainda.</p>`;
            return;
        }

        container.innerHTML = snap.docs.map(d => {
            const fn = d.data();
            const isInactive = fn.status === 'INACTIVE';
            return `
                <div class="flex items-center justify-between p-3 bg-slate-800/50 rounded-lg border border-transparent hover:border-violet-500/30 transition-colors ${isInactive ? 'opacity-50' : ''}">
                    <div>
                        <div class="text-sm font-bold text-slate-200">${fn.name}</div>
                        <div class="text-[10px] text-slate-500 mt-0.5">${fn.role_name || fn.role_id || '—'}</div>
                    </div>
                    <div class="flex items-center gap-2">
                        <span class="text-[10px] px-2 py-0.5 rounded-full border ${isInactive ? 'text-slate-500 border-slate-600' : 'text-emerald-400 border-emerald-500/30 bg-emerald-500/10'}">
                            ${isInactive ? 'Inativa' : 'Ativa'}
                        </span>
                        <button onclick="window.toggleFunctionStatus('${d.id}', '${fn.status}')"
                            class="p-1.5 text-slate-500 hover:text-amber-400 hover:bg-slate-700 rounded transition"
                            title="${isInactive ? 'Ativar' : 'Inativar'}">
                            <i data-lucide="${isInactive ? 'eye' : 'eye-off'}" class="w-3.5 h-3.5"></i>
                        </button>
                        <button onclick="window.deleteFunction('${d.id}', '${fn.name.replace(/'/g, "\\'")}')"
                            class="p-1.5 text-slate-500 hover:text-red-400 hover:bg-slate-700 rounded transition" title="Excluir">
                            <i data-lucide="trash-2" class="w-3.5 h-3.5"></i>
                        </button>
                    </div>
                </div>
            `;
        }).join('');
        if (window.lucide) window.lucide.createIcons();
    } catch (err) {
        console.error(err);
        container.innerHTML = `<p class="text-sm text-red-400 p-4">Erro ao carregar funções.</p>`;
    }
};

window.toggleFunctionStatus = async function (id, currentStatus) {
    const newStatus = currentStatus === 'INACTIVE' ? 'ACTIVE' : 'INACTIVE';
    try {
        await updateDoc(doc(db, 'hospital_functions', id), { status: newStatus });
        showToast(`Função ${newStatus === 'ACTIVE' ? 'ativada' : 'inativada'}.`);
        await window.loadFunctions();
    } catch (err) { showToast('Erro ao atualizar.', 'error'); }
};

window.deleteFunction = async function (id, name) {
    if (!confirm(`Excluir a função "${name}"?`)) return;
    try {
        await deleteDoc(doc(db, 'hospital_functions', id));
        showToast('Função excluída.');
        await window.loadFunctions();
    } catch (err) { showToast('Erro ao excluir.', 'error'); }
};

document.getElementById('form-function')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!currentInstId) return;
    const btn = e.submitter;
    const name = document.getElementById('function-name').value.trim();
    const sel = document.getElementById('function-role-select');
    const roleId = sel.value;
    const roleName = sel.selectedOptions[0]?.dataset.name || '';
    if (!name || !roleId) { showToast('Preencha todos os campos.', 'error'); return; }

    btn.disabled = true;
    try {
        await addDoc(collection(db, 'hospital_functions'), {
            name,
            role_id: roleId,
            role_name: roleName,
            institution_id: currentInstId,
            status: 'ACTIVE',
            createdAt: serverTimestamp()
        });
        showToast('Função adicionada com sucesso.');
        e.target.reset();
        await window.loadFunctions();
    } catch (err) {
        showToast('Erro ao salvar função.', 'error');
    } finally {
        btn.disabled = false;
    }
});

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

// --- SALVAR DADOS BíSICOS DA UNIDADE (inline form in "details-form") ---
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

        const name = (document.getElementById('df-name')?.value || '').trim();
        const tradeName = (document.getElementById('df-tradeName')?.value || '').trim();
        const cnpj = (document.getElementById('df-cnpj')?.value || '').trim();
        const cnes = (document.getElementById('df-cnes')?.value || '').trim();

        try {
            const instData = { name, tradeName, cnpj, cnes, updated_at: new Date() };

            await updateDoc(doc(db, 'institutions', currentInstId), instData);

            // Sincroniza também com o sub-documento de configurações para leitura pelo dashboard
            await setDoc(
                doc(db, 'institutions', currentInstId, 'configurations', 'main'),
                instData,
                { merge: true }
            );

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

// ─────────────────────────────────────────────────────────────────────────────
// TV DEVICES — Pareamento e Gestão de Painéis de Chamada
// ─────────────────────────────────────────────────────────────────────────────

// Rate limiting: máx 5 tentativas em 5 minutos
const _tvPairAttempts = { count: 0, resetAt: 0 };
const TV_MAX_ATTEMPTS = 5;
const TV_COOLDOWN_MS  = 5 * 60 * 1000; // 5 min

function _tvCheckRateLimit() {
    const now = Date.now();
    if (now > _tvPairAttempts.resetAt) {
        _tvPairAttempts.count   = 0;
        _tvPairAttempts.resetAt = now + TV_COOLDOWN_MS;
    }
    if (_tvPairAttempts.count >= TV_MAX_ATTEMPTS) {
        const waitSec = Math.ceil((_tvPairAttempts.resetAt - now) / 1000);
        const waitMin = Math.ceil(waitSec / 60);
        throw new Error(`Muitas tentativas. Aguarde ${waitMin} minuto(s).`);
    }
    _tvPairAttempts.count++;
}

function _tvShowError(msg) {
    const el = document.getElementById('pair-error');
    if (!el) return;
    el.textContent = msg;
    el.classList.remove('hidden');
    setTimeout(() => el.classList.add('hidden'), 6000);
}

// Carrega a lista de TVs vinculadas a esta instituição
window.loadDevices = async function () {
    if (!currentInstId) return;
    const container = document.getElementById('devices-list');
    if (!container) return;
    container.innerHTML = `<div class="flex items-center justify-center gap-2 py-8 text-slate-600">
        <i data-lucide="loader-2" class="w-4 h-4 animate-spin"></i> Carregando...
    </div>`;
    if (window.lucide) window.lucide.createIcons();

    try {
        const q = query(
            collection(db, 'tv_pairings'),
            where('institution_id', '==', currentInstId),
            where('status', '==', 'LINKED'),
            orderBy('linkedAt', 'desc'),
            limit(20)
        );
        const snap = await getDocs(q);

        if (snap.empty) {
            container.innerHTML = `<p class="text-slate-600 text-sm text-center py-8">Nenhuma TV vinculada ainda.</p>`;
            return;
        }

        // Buscar nomes dos locais em paralelo
        const locationIds = [...new Set(snap.docs.map(d => d.data().location_id).filter(Boolean))];
        const locationNames = {};
        await Promise.all(locationIds.map(async id => {
            try {
                const locSnap = await getDoc(doc(db, 'hospital_locations', id));
                if (locSnap.exists()) locationNames[id] = locSnap.data().name || id;
            } catch (_) {}
        }));

        container.innerHTML = snap.docs.map(d => {
            const data = d.data();
            const locName = locationNames[data.location_id] || 'Local desconhecido';
            const linkedAt = data.linkedAt?.toDate?.()?.toLocaleString('pt-BR') ?? '—';
            return `
            <div class="flex items-center justify-between p-4 bg-slate-950 border border-slate-800 rounded-xl hover:border-slate-700 transition-colors group">
                <div class="flex items-center gap-4">
                    <div class="w-10 h-10 bg-emerald-500/10 border border-emerald-500/20 rounded-xl flex items-center justify-center flex-shrink-0">
                        <i data-lucide="tv-2" class="w-5 h-5 text-emerald-400"></i>
                    </div>
                    <div>
                        <div class="text-sm font-bold text-white">${locName}</div>
                        <div class="text-[10px] text-slate-600 font-mono mt-0.5">ID: ${data.deviceId?.substring(0,16)}…</div>
                    </div>
                </div>
                <div class="flex items-center gap-4">
                    <div class="text-right hidden sm:block">
                        <div class="text-[10px] text-slate-600">Vinculado em</div>
                        <div class="text-xs text-slate-500">${linkedAt}</div>
                    </div>
                    <button onclick="window.unlinkTvDevice('${d.id}', '${locName}')"
                        class="opacity-0 group-hover:opacity-100 p-2 text-slate-600 hover:text-red-400 hover:bg-red-500/10 rounded-lg transition-all"
                        title="Desvincular TV">
                        <i data-lucide="unlink" class="w-4 h-4"></i>
                    </button>
                </div>
            </div>`;
        }).join('');

    } catch (err) {
        console.error(err);
        container.innerHTML = `<p class="text-red-400 text-sm text-center py-8">Erro ao carregar dispositivos.</p>`;
    }
    if (window.lucide) window.lucide.createIcons();
};

// Passo 1: Valida o código e abre modal de seleção de local
window.linkTvDevice = async function () {
    const code = (document.getElementById('pair-code-input')?.value || '').trim();

    if (!/^\d{6}$/.test(code)) {
        _tvShowError('Digite exatamente 6 dígitos numéricos.');
        return;
    }

    try {
        _tvCheckRateLimit();
    } catch (limitErr) {
        _tvShowError(limitErr.message);
        return;
    }

    const btn = document.getElementById('btn-pair-tv');
    const oldHtml = btn?.innerHTML;
    if (btn) {
        btn.disabled = true;
        btn.innerHTML = `<i data-lucide="loader-2" class="w-4 h-4 animate-spin"></i> Buscando...`;
        if (window.lucide) window.lucide.createIcons();
    }

    try {
        // Código válido há no máximo 10 minutos
        const cutoff = new Date(Date.now() - 10 * 60 * 1000);

        const q = query(
            collection(db, 'tv_pairings'),
            where('code', '==', code),
            where('status', '==', 'PENDING')
        );
        const snap = await getDocs(q);

        // Filtrar por expiração no cliente (evita index composto extra)
        const validDoc = snap.docs.find(d => {
            const created = d.data().createdAt?.toDate?.();
            return created && created > cutoff;
        });

        if (!validDoc) {
            _tvShowError('Código inválido, já utilizado ou expirado (>10 min).');
            return;
        }

        // Armazenar doc ID temporariamente
        document.getElementById('pair-tv-doc-id').value = validDoc.id;

        // Preencher o select de locais
        const locSelect = document.getElementById('pair-tv-location');
        locSelect.innerHTML = '<option value="">Carregando...</option>';

        const locsSnap = await getDocs(query(
            collection(db, 'hospital_locations'),
            where('institution_id', '==', currentInstId),
            orderBy('name')
        ));
        locSelect.innerHTML = '<option value="">Selecione o local...</option>' +
            locsSnap.docs.map(d => `<option value="${d.id}">${d.data().name || d.id}</option>`).join('');

        // Abrir modal
        window.openModal('modal-pair-tv');
        if (window.lucide) window.lucide.createIcons();

    } catch (err) {
        console.error(err);
        _tvShowError('Erro ao buscar código. Tente novamente.');
    } finally {
        if (btn) {
            btn.disabled = false;
            btn.innerHTML = oldHtml;
            if (window.lucide) window.lucide.createIcons();
        }
    }
};

// Passo 2: Confirma o pareamento gravando no Firestore
window.confirmTvPairing = async function () {
    const docId      = document.getElementById('pair-tv-doc-id')?.value;
    const locationId = document.getElementById('pair-tv-location')?.value;
    const locationName = document.getElementById('pair-tv-location')
        ?.selectedOptions[0]?.text || 'Local';

    if (!docId || !locationId) {
        showToast('Selecione um local antes de confirmar.', 'error');
        return;
    }

    const btn = document.querySelector('#modal-pair-tv button[onclick*="confirmTvPairing"]');
    const oldHtml = btn?.innerHTML;
    if (btn) {
        btn.disabled = true;
        btn.innerHTML = `<i data-lucide="loader-2" class="w-4 h-4 animate-spin"></i> Vinculando...`;
        if (window.lucide) window.lucide.createIcons();
    }

    try {
        await updateDoc(doc(db, 'tv_pairings', docId), {
            status:         'LINKED',
            institution_id: currentInstId,
            location_id:    locationId,
            linkedBy:       currentUserId,
            linkedAt:       serverTimestamp(),
        });

        window.closeModal('modal-pair-tv');
        document.getElementById('pair-code-input').value = '';
        showToast(`✅ TV vinculada com sucesso à ${locationName}!`);
        window.loadDevices();

    } catch (err) {
        console.error(err);
        showToast('Erro ao vincular TV. Tente novamente.', 'error');
    } finally {
        if (btn) {
            btn.disabled = false;
            btn.innerHTML = oldHtml;
            if (window.lucide) window.lucide.createIcons();
        }
    }
};

// Desvincular TV (reverte status para UNLINKED)
window.unlinkTvDevice = async function (docId, locationName) {
    const confirmed = await Swal.fire({
        title: 'Desvincular TV?',
        text: `A TV em "${locationName}" exibirá o código de pareamento novamente.`,
        icon: 'warning',
        showCancelButton: true,
        confirmButtonColor: '#ef4444',
        cancelButtonColor: '#475569',
        confirmButtonText: 'Sim, desvincular',
        cancelButtonText: 'Cancelar',
        background: '#0f172a',
        color: '#f1f5f9',
    });
    if (!confirmed.isConfirmed) return;

    try {
        await updateDoc(doc(db, 'tv_pairings', docId), {
            status:     'UNLINKED',
            unlinkedBy: currentUserId,
            unlinkedAt: serverTimestamp(),
        });
        showToast('TV desvinculada. O pareamento será solicitado novamente.');
        window.loadDevices();
    } catch (err) {
        console.error(err);
        showToast('Erro ao desvincular TV.', 'error');
    }
};
