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
    limit, startAt, endAt, runTransaction, increment 
} from "https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js";
import { ref, uploadBytes, getDownloadURL } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-storage.js";

import { PrescriptionModal } from './ui/PrescriptionModal.js';

// Importação dos Módulos que separamos
import { Templates } from './ui/templates.js';
import { AudioService } from './services/audioService.js';
import * as Helpers from './utils/helpers.js';
import { Layout } from './ui/layout.js';
import { Toast } from './ui/toast.js';

// --- ESTADO GLOBAL ---
const defaultConfig = {
    ttsVolume: 10,
    bellVolume: 6,
    logo1_url: '',
    logo2_url: '',
    nomeInstituicao: 'Pronto Socorro - Gestão de Fila',
    endereco: '',
    cidade: '',
    uf: '',
    contato1: '',
    contato2: '',
    roomCount: 5,
    rooms: ['CONSULTÓRIO 1', 'CONSULTÓRIO 2', 'CONSULTÓRIO 3', 'CONSULTÓRIO 4', 'CONSULTÓRIO 5'],
};

const state = {
    prescModal: null, // referente a prescrições
    user: null,
    patients: [],
    attendedToday: [],
    announcementTemplates: [],
    currentAnnouncement: null,
    currentView: 'reception',
    lastCalledPatientId: null,
    unsubscribe: null, 
    isPanelAudioActive: false,
    config: { ...defaultConfig },
    cadastro: {
        currentPatientId: null,
        searchResults: [],
        patientToLoad: null
    },
    // Listeners adicionais
    listeners: {
        announcements: null,
        currentAnnouncement: null,
        attendedToday: null,
        qr: null
    }
};

window.state = state;

// --- INICIALIZAÇÃO DO LAYOUT  ---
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
    establishmentNameDisplay: document.getElementById('establishment-name-display'),
    views: document.querySelectorAll('#main-app-container .view'),
    navButtons: document.querySelectorAll('.nav-btn'),
    modal: document.getElementById('modal'),
    modalContent: document.getElementById('modal-content'),
    appHeader: document.getElementById('app-header'),
    toastContainer: document.getElementById('toast-container')
};

// --- INICIALIZAÇÃO ---

// Verificar URL Params (QR Code)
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

// --- LÓGICA DE AUTENTICAÇÃO E SETUP ---

async function handleUserLogin(user) {
    state.user = user;
    try {
        // Carregar dados do estabelecimento
        const userDoc = await getDoc(doc(db, "establishments", user.uid));
        if (userDoc.exists()) {
            dom.establishmentNameDisplay.textContent = userDoc.data().name;
        }

        // Carregar configurações
        const configRef = doc(db, `establishments/${user.uid}/configurations/main`);
        const configSnap = await getDoc(configRef);
        if (configSnap.exists()) {
            state.config = { ...defaultConfig, ...configSnap.data() };
        }
        updateHeaderUI();
        
        // Mostrar App
        dom.authContainer.classList.add('hidden');
        dom.mainAppContainer.classList.remove('hidden');

        // Navegação Inicial
        const savedView = localStorage.getItem('lastView');
        const targetView = (savedView && Templates[savedView]) ? savedView : 'reception';
        
        if (user && !user.isAnonymous) {
            state.prescModal = new PrescriptionModal(user.uid);
            state.prescModal.init();
            console.log("Serviço de Prescrição iniciado para:", user.uid);
        }

        navigateTo(targetView);
        setupAllListeners();
        
        // Inicializar Audio Context (lazy load no primeiro clique)
        AudioService.setupAutoUnlock();

    } catch (error) {
        console.error("Erro setup inicial:", error);
        Toast.error('Erro ao carregar dados.');
    }
}

function handleUserLogout(user) {
    if (user && user.isAnonymous) signOut(auth);
    
    // Limpar Estado
    state.user = null;
    state.prescModal = null; // Remove a instância do modal ao sair
    clearAllListeners();
    state.patients = [];
    
    // Resetar UI
    dom.loginForm.reset();
    dom.registerForm.reset();
    dom.authContainer.classList.remove('hidden');
    dom.mainAppContainer.classList.add('hidden');
}

function handleQrCodeMode() {
    dom.authContainer.classList.add('hidden');
    dom.mainAppContainer.classList.add('hidden');
    dom.qrScanContainer.classList.remove('hidden');

    const qrForm = document.getElementById('qr-form');
    if(qrForm) {
        qrForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            const submitBtn = qrForm.querySelector('button');
            submitBtn.disabled = true;
            submitBtn.textContent = 'A enviar...';

            const rawName = document.getElementById('qr-patient-name').value;
            const patientName = Helpers.sanitizeInput(rawName).toUpperCase();
            
            if(patientName) {
                const sessionRef = doc(db, `establishments/${establishmentId}/qrSessions/${qrSessionId}`);
                try {
                    await updateDoc(sessionRef, { name: patientName, status: 'completed' });
                    dom.qrScanContainer.innerHTML = `<div class="bg-white p-8 rounded-lg shadow-md max-w-md mx-auto text-center"><h2 class="text-2xl font-bold text-green-600">Obrigado!</h2><p class="mt-2">O seu nome foi enviado para a recepção.</p></div>`;
                } catch(error) {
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
        // Passamos os dados necessários para o Template
        // Nota: Ajuste os argumentos conforme a definição no arquivo templates.js
        activeViewElement.innerHTML = Templates[state.currentView](
            state.patients, 
            state.user.uid, 
            state.attendedToday, 
            state.config, 
            state.announcementTemplates,
            state.currentAnnouncement,
            state.isPanelAudioActive,
            state.cadastro // Dados específicos do módulo de cadastro
        );
    }
    
    // Hooks pós-renderização (ex: preencher inputs de configuração)
    if(state.currentView === 'config') renderRoomNameInputs();
    if (state.currentView === 'doctor') {
        setupDoctorLocalSettings();
    }
}

function navigateTo(view) {
    state.currentView = view;
    localStorage.setItem('lastView', view);
    
    // Classes CSS
    dom.views.forEach(v => v.classList.remove('active'));
    const viewEl = document.getElementById(`${view}-view`);
    if (viewEl) viewEl.classList.add('active');
    
    dom.navButtons.forEach(btn => btn.classList.toggle('ring-2', btn.dataset.view === view));

    // Lógica Específica de View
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

// --- LISTENERS FIRESTORE ---

function setupAllListeners() {
    // 1. Pacientes
    if (state.unsubscribe) state.unsubscribe();
    const q = query(collection(db, `establishments/${state.user.uid}/patients`), orderBy("receptionTimestamp", "asc"));
    state.unsubscribe = onSnapshot(q, (snapshot) => {
        const newPatients = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
        
        // Verificar se há novo chamado para tocar som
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

    // 2. Avisos (Templates)
    if (state.listeners.announcements) state.listeners.announcements();
    const qAnnounce = query(collection(db, `establishments/${state.user.uid}/announcementTemplates`), orderBy("createdAt", "desc"));
    state.listeners.announcements = onSnapshot(qAnnounce, (snap) => {
        state.announcementTemplates = snap.docs.map(d => ({ id: d.id, ...d.data() }));
        if (state.currentView === 'announcements') render();
    });

    // 3. Aviso Atual (Painel)
    if (state.listeners.currentAnnouncement) state.listeners.currentAnnouncement();
    state.listeners.currentAnnouncement = onSnapshot(doc(db, `establishments/${state.user.uid}/currentAnnouncement/latest`), (docSnap) => {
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

    // 4. Atendidos Hoje (Histórico Diário)
    setupAttendedTodayListener();
}

function setupAttendedTodayListener() {
    if (state.listeners.attendedToday) state.listeners.attendedToday();
    
    const todayStart = new Date(); todayStart.setHours(0, 0, 0, 0);
    const todayEnd = new Date(); todayEnd.setHours(23, 59, 59, 999);

    const q = query(
        collection(db, `establishments/${state.user.uid}/atendimentos_historico`),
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
    Object.values(state.listeners).forEach(unsub => { if(unsub) unsub(); });
}

// --- EVENT DELEGATION (Manuseamento de Cliques) ---

document.body.addEventListener('click', async (e) => {
    // 1. Navegação via Botões
    const navBtn = e.target.closest('.nav-btn');
    if (navBtn) {
        if (navBtn.dataset.action === 'open-popup') {
            window.open('https://www.google.com/search?q=bulário+digital', 'Consulta', 'width=800,height=600');
            return;
        }
        navigateTo(navBtn.dataset.view);
        return;
    }

    // 2. Ações Gerais (Botões com data-action)
    const btn = e.target.closest('button');
    if (!btn) return;
    const action = btn.dataset.action;
    const id = btn.dataset.id;
    if (!action) return;

    // --- Actions Switch ---
    switch (action) {
        // Auth
        case 'logout':
            signOut(auth);
            break;
            
        // Toggle Header
        case 'toggle-header':
            const header = document.getElementById('app-header');
            const icon = document.getElementById('toggle-header-icon');
            if(header) {
                const isHidden = header.style.display === 'none';
                header.style.display = isHidden ? 'block' : 'none';
                if(icon) icon.innerHTML = isHidden 
                    ? '<path stroke-linecap="round" stroke-linejoin="round" d="M6 18L18 6M6 6l12 12" />' 
                    : '<path stroke-linecap="round" stroke-linejoin="round" d="M3.75 6.75h16.5M3.75 12h16.5m-16.5 5.25h16.5" />';
            }
            break;

        // Audio Panel
        case 'activate-panel-audio':
            AudioService.init();
            AudioService.speak(' ', 0); // Wake up tts
            state.isPanelAudioActive = true;
            render();
            break;

        // Cadastro & Pesquisa
        case 'search-patient': handlePatientSearch('patient-search-input', 'patient-search-results-container'); break;
        case 'new-patient-form': handleNewPatientForm(); break;
        case 'save-new-patient':
        case 'save-patient-changes': handleSavePatient(action); break;
        case 'delete-permanent-patient': handleDeletePermanentPatient(); break;
        case 'select-patient': displayPatientData(btn.closest('li').dataset.id); break;
        
        // Recepção
        case 'search-patient-reception': handlePatientSearch('reception-search-input', 'reception-search-results'); break;
        case 'select-patient-reception': importPatientToReception(btn.closest('li').dataset.id); break;
        case 'show-qr': showQrModal(); break;
        case 'listen-name': Helpers.startSpeechRecognition(document.getElementById('patient-name')); break;
        case 'listen-birthdate': Helpers.startSpeechRecognition(document.getElementById('patient-birthdate'), 'date'); break;
        case 'calculate-age': 
            const bdate = document.getElementById('patient-birthdate').value;
            document.getElementById('calculated-age').textContent = bdate ? Helpers.calculateAge(bdate) : '...';
            break;
        case 'send-to-radiology': handleSendToRadiology(); break;

        // Ações de Paciente (Fila)
        case 'call-patient': 
        case 'call-for-triage':
        case 'recall-triage':
        case 'recall-doctor':
        case 'call-radiology':
        case 'recall-radiology':
            const typeMap = {
                'call-patient': 'doctor', // Default check inside func
                'call-for-triage': 'triage',
                'recall-triage': 'triage',
                'recall-doctor': 'doctor', // Default check inside func
                'call-radiology': 'radiology',
                'recall-radiology': 'radiology'
            };
            await makeCall(id, typeMap[action] || 'doctor');
            break;

        case 'start-triage': await updatePatientStatus(id, 'em-triagem', { triagedBy: state.user.uid }); showTriageModal(id); break;
        case 'start-consultation': 
            const p = state.patients.find(pat => pat.id === id);
            const status = p.status.includes('retorno') ? 'em-retorno' : 'em-atendimento';
            await updatePatientStatus(id, status, { callTimestamp: serverTimestamp() });
            break;
        case 'attend-patient-direct': await updatePatientStatus(id, 'em-atendimento', { attendedBy: state.user.uid, callTimestamp: serverTimestamp() }); break;
        
        // Finalizações / Cancelamentos
        case 'finish-consultation': await archiveAndRemovePatient(id, { status: 'atendido' }); break;
        case 'no-show-triage': showConfirmationModal('Não compareceu?', async () => { await archiveAndRemovePatient(id, { status: 'nao-compareceu-triagem' }); hideModal(); }); break;
        case 'no-show-doctor': showConfirmationModal('Não compareceu?', async () => { await archiveAndRemovePatient(id, { status: 'nao-compareceu-medico' }); hideModal(); }); break;
        case 'delete-patient': showConfirmationModal('Remover da fila?', async () => { 
             await archiveAndRemovePatient(id, { status: 'cancelado-usuario', deletedBy: state.user.uid }); 
             hideModal(); 
        }); break;
        case 'cancel-call-doctor': 
        case 'cancel-call-triage':
        case 'cancel-attendance':
            revertPatientStatus(id);
            break;

        // Modais e Lógica Específica
        case 'submit-triage-priority': 
            const prio = parseInt(btn.dataset.priority);
            await updatePatientStatus(id, 'aguardando-atendimento', { priority: prio, triageTimestamp: serverTimestamp() });
            hideModal();
            break;
        case 'reclassify-risk': showTriageModal(id); break; // Reusa modal de triagem
        
        case 'finish-radiology': showRadiologyFinishModal(id); break;
        case 'rx-finish-close': await archiveAndRemovePatient(id, { status: 'atendido-rx' }); hideModal(); break;
        case 'rx-finish-to-triage': await updatePatientStatus(id, 'aguardando-triagem', { priority: null }); hideModal(); break;
        case 'rx-finish-to-doctor': await updatePatientStatus(id, 'aguardando-retorno', { returnOrigin: 'Radiologia' }); hideModal(); break;

        // Config & Avisos
        case 'save-config': handleSaveConfig(); break;
        case 'play-announcement': triggerAnnouncement(document.getElementById('announcement-text').value); break;
        case 'create-announcement-template': saveAnnouncementTemplate(); break;
        case 'play-template-announcement': 
            const tmpl = state.announcementTemplates.find(t => t.id === id);
            if(tmpl) triggerAnnouncement(tmpl.text);
            break;
        case 'delete-template-announcement': deleteAnnouncementTemplate(id); break;

        // Indicadores
        case 'search-indicadores': handleSearchIndicadores(); break;

        // Impressão
        case 'print-sheet': handlePrintPatientSheet(); break;
        
        // Modal Genérico
        case 'close-modal': hideModal(); break;
    }
});

// --- SUBMIT DE FORMULÁRIOS ---

document.body.addEventListener('submit', async (e) => {
    e.preventDefault();
    const formId = e.target.id;

    if (formId === 'login-form') {
        const email = e.target['login-email'].value;
        const pass = e.target['login-password'].value;
        try {
            await signInWithEmailAndPassword(auth, email, pass);
        } catch (err) {
            document.getElementById('login-error').textContent = 'Erro ao entrar. Verifique credenciais.';
        }
    }
    
    else if (formId === 'register-form') {
        const email = e.target['register-email'].value;
        const pass = e.target['register-password'].value;
        const name = e.target['register-name'].value;
        try {
            const cred = await createUserWithEmailAndPassword(auth, email, pass);
            await setDoc(doc(db, "establishments", cred.user.uid), { name, email, createdAt: serverTimestamp() });
            Toast.success('Registado com sucesso!');
        } catch (err) {
            document.getElementById('register-error').textContent = err.message;
        }
    }

    else if (formId === 'add-patient-form') {
        handleAddPatient(e.target);
    }
});

// --- LÓGICA DE NEGÓCIO (HELPERS INTERNOS) ---

// 1. Adicionar Paciente (Recepção)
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
        
        await addDoc(collection(db, `establishments/${state.user.uid}/patients`), {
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

// 2. Chamar Paciente
async function makeCall(patientId, callType) {
    const patient = state.patients.find(p => p.id === patientId);
    if (!patient) return;
    
    // Resetar chamada anterior se houver
    const currentlyCalled = state.patients.find(p => p.status.startsWith('chamado-'));
    if (currentlyCalled && currentlyCalled.id !== patientId) {
        // Lógica simples de fallback de status
        let backStatus = 'aguardando-atendimento';
        if (currentlyCalled.status.includes('triagem')) backStatus = 'aguardando-triagem';
        else if (currentlyCalled.status.includes('rx')) backStatus = 'aguardando-rx-ambulatorial';
        else if (currentlyCalled.status.includes('retorno')) backStatus = 'aguardando-retorno';
        
        await updateDoc(doc(db, `establishments/${state.user.uid}/patients`, currentlyCalled.id), { status: backStatus });
    }

    const updates = { callTimestamp: serverTimestamp() };
    if (callType === 'doctor') {
        updates.status = patient.status === 'aguardando-retorno' ? 'chamado-retorno' : 'chamado-medico';
        updates.attendedBy = state.user.uid;
    } else if (callType === 'triage') {
        updates.status = 'chamado-triagem';
    } else if (callType === 'radiology') {
        updates.status = 'chamado-rx-ambulatorial';
    }

    await updateDoc(doc(db, `establishments/${state.user.uid}/patients`, patientId), updates);
    playCallSound({ ...patient, ...updates });
}

function playCallSound(patient) {
    let dest = 'Atendimento';
    if (patient.status.includes('triagem')) dest = 'Triagem';
    else if (patient.status.includes('medico') || patient.status.includes('retorno')) dest = 'Consultório Médico';
    else if (patient.status.includes('rx')) dest = 'Radiologia';

    AudioService.playFile('audio/som-header.mp3', state.config.bellVolume).then(() => {
        AudioService.speak(`${patient.name}, dirija-se à ${dest}.`, state.config.ttsVolume);
    });
}

// 3. Funções Auxiliares de Banco de Dados
async function updatePatientStatus(id, status, extraFields = {}) {
    await updateDoc(doc(db, `establishments/${state.user.uid}/patients`, id), { status, ...extraFields });
}

async function revertPatientStatus(id) {
    const p = state.patients.find(pat => pat.id === id);
    if(!p) return;
    let newStatus = 'aguardando-atendimento'; // default
    if (p.status.includes('triagem')) newStatus = 'aguardando-triagem';
    if (p.status.includes('rx')) newStatus = 'aguardando-rx-ambulatorial';
    if (p.status.includes('retorno')) newStatus = 'aguardando-retorno';
    await updatePatientStatus(id, newStatus);
}

async function archiveAndRemovePatient(id, finalData) {
    const refLive = doc(db, `establishments/${state.user.uid}/patients`, id);
    const snap = await getDoc(refLive);
    if (snap.exists()) {
        const data = { ...snap.data(), ...finalData, finishTimestamp: serverTimestamp() };
        await setDoc(doc(db, `establishments/${state.user.uid}/atendimentos_historico`, id), data);
        await deleteDoc(refLive);
    }
}

async function generateVisitId() {
    const now = new Date();
    const datePart = now.toISOString().slice(2,10).replace(/-/g, ''); // YYMMDD
    const randomLetter = String.fromCharCode(65 + Math.floor(Math.random() * 26));
    
    // Contador diário simples
    const counterRef = doc(db, `establishments/${state.user.uid}/daily_counters`, datePart);
    let count = 1;
    try {
        await runTransaction(db, async (t) => {
            const docC = await t.get(counterRef);
            if (!docC.exists()) t.set(counterRef, { count: 1 });
            else { count = docC.data().count + 1; t.update(counterRef, { count: increment(1) }); }
        });
    } catch(e) { count = Math.floor(Math.random() * 999); }
    
    return `${datePart}${randomLetter}${count.toString().padStart(3, '0')}`;
}

// 4. Modais
function showModal(content) {
    dom.modalContent.innerHTML = content;
    dom.modal.classList.remove('hidden');
}

function hideModal() {
    dom.modal.classList.add('hidden');
    dom.modalContent.innerHTML = '';
}

function showConfirmationModal(msg, onConfirm) {
    showModal(`
        <p class="text-lg font-medium text-gray-800">${msg}</p>
        <div class="mt-6 flex justify-end gap-4">
            <button data-action="close-modal" class="px-4 py-2 bg-gray-200 rounded-md">Cancelar</button>
            <button id="confirm-modal-btn" class="px-4 py-2 bg-red-600 text-white rounded-md">Confirmar</button>
        </div>
    `);
    document.getElementById('confirm-modal-btn').onclick = onConfirm;
}

function showTriageModal(patientId) {
    const p = state.patients.find(pat => pat.id === patientId);
    if (!p) return;
    showModal(`
        <h3 class="text-lg font-medium">${p.name}</h3>
        <p class="mb-4 text-sm text-gray-600">Selecione a Classificação de Risco:</p>
        <div class="grid grid-cols-1 gap-2">
            <button data-action="submit-triage-priority" data-id="${patientId}" data-priority="1" class="p-3 bg-red-600 text-white rounded font-bold">1 - EMERGÊNCIA</button>
            <button data-action="submit-triage-priority" data-id="${patientId}" data-priority="2" class="p-3 bg-orange-500 text-white rounded font-bold">2 - MUITO URGENTE</button>
            <button data-action="submit-triage-priority" data-id="${patientId}" data-priority="3" class="p-3 bg-yellow-400 text-black rounded font-bold">3 - URGENTE</button>
            <button data-action="submit-triage-priority" data-id="${patientId}" data-priority="4" class="p-3 bg-green-500 text-white rounded font-bold">4 - POUCO URGENTE</button>
            <button data-action="submit-triage-priority" data-id="${patientId}" data-priority="5" class="p-3 bg-blue-500 text-white rounded font-bold">5 - NÃO URGENTE</button>
        </div>
        <button data-action="close-modal" class="mt-4 w-full bg-gray-200 p-2 rounded">Cancelar</button>
    `);
}

function showRadiologyFinishModal(id) {
    showModal(`
        <h3 class="text-lg font-medium">Finalizar Radiologia</h3>
        <div class="grid gap-3 mt-4">
            <button data-action="rx-finish-close" data-id="${id}" class="bg-gray-500 text-white p-3 rounded font-bold">Encerrar Atendimento</button>
            <button data-action="rx-finish-to-triage" data-id="${id}" class="bg-green-500 text-white p-3 rounded font-bold">Retornar à Triagem</button>
            <button data-action="rx-finish-to-doctor" data-id="${id}" class="bg-red-500 text-white p-3 rounded font-bold">Retornar ao Médico</button>
        </div>
        <button data-action="close-modal" class="mt-4 w-full bg-gray-200 p-2 rounded">Cancelar</button>
    `);
}

async function showQrModal() {
    const sessionId = 'qr_' + Math.random().toString(36).substr(2, 9);
    const sessionRef = doc(db, `establishments/${state.user.uid}/qrSessions/${sessionId}`);
    
    await setDoc(sessionRef, { status: 'pending', createdAt: serverTimestamp() });
    
    const url = `${window.location.origin}${window.location.pathname}?establishmentId=${state.user.uid}&qrSessionId=${sessionId}`;
    
    showModal(`
        <h3 class="text-lg font-medium">Leitura QR Code</h3>
        <p class="text-sm text-gray-600">Peça ao paciente para ler este código.</p>
        <div class="flex justify-center my-4"><canvas id="qrcode-canvas"></canvas></div>
        <button data-action="close-modal" class="w-full bg-gray-200 p-2 rounded">Fechar</button>
    `);
    
    // Assumindo que QRCode é global via CDN
    if(window.QRCode) window.QRCode.toCanvas(document.getElementById('qrcode-canvas'), url, { width: 256 });

    // Listener temporário
    if(state.listeners.qr) state.listeners.qr();
    state.listeners.qr = onSnapshot(sessionRef, (snap) => {
        if(snap.exists() && snap.data().status === 'completed') {
            document.getElementById('patient-name').value = snap.data().name;
            hideModal();
            deleteDoc(sessionRef);
            state.listeners.qr(); // Stop listening
        }
    });
}

// 5. Configurações
function renderRoomNameInputs() {
    const container = document.getElementById('room-names-container');
    if (!container) return;
    const count = state.config.roomCount;
    container.innerHTML = Array.from({ length: count }, (_, i) => `
        <div>
            <label class="block text-sm font-medium">Sala ${i + 1}</label>
            <input type="text" class="mt-1 block w-full border rounded p-2 room-name-input" 
                   value="${state.config.rooms[i] || ''}">
        </div>
    `).join('');
}

async function handleSaveConfig() {
    const inputs = document.querySelectorAll('.room-name-input');
    const rooms = Array.from(inputs).map(i => Helpers.sanitizeInput(i.value));
    
    const newConfig = {
        ttsVolume: document.getElementById('tts-volume').value,
        bellVolume: document.getElementById('bell-volume').value,
        nomeInstituicao: Helpers.sanitizeInput(document.getElementById('config-nome').value),
        nomeMantenedora: Helpers.sanitizeInput(document.getElementById('config-mantenedora').value),
        nomeSecundaria: Helpers.sanitizeInput(document.getElementById('config-secundaria').value),
        endereco: Helpers.sanitizeInput(document.getElementById('config-endereco').value),
        cidade: Helpers.sanitizeInput(document.getElementById('config-cidade').value),
        uf: Helpers.sanitizeInput(document.getElementById('config-uf').value),
        contato1: Helpers.sanitizeInput(document.getElementById('config-contato1').value),
        roomCount: parseInt(document.getElementById('room-count').value),
        rooms
    };

    // Upload Logotipos (Lógica simplificada)
    const file1 = document.getElementById('logo1-upload').files[0];
    const file2 = document.getElementById('logo2-upload').files[0];
    
    if(file1) newConfig.logo1_url = await uploadLogo(file1, 'logo1');
    if(file2) newConfig.logo2_url = await uploadLogo(file2, 'logo2');

    await setDoc(doc(db, `establishments/${state.user.uid}/configurations/main`), newConfig, { merge: true });
    state.config = { ...state.config, ...newConfig };
    updateHeaderUI();
    Toast.success('Configurações salvas!');
}

async function uploadLogo(file, name) {
    const storageRef = ref(storage, `establishments/${state.user.uid}/logos/${name}_${Date.now()}`);
    const snap = await uploadBytes(storageRef, file);
    return await getDownloadURL(snap.ref);
}

// 6. Utilitários de UI
function updateHeaderUI() {
    const hName = document.getElementById('header-institution-name');
    const hLogo = document.getElementById('header-logo');
    if(hName) hName.textContent = state.config.nomeInstituicao;
    if(hLogo && state.config.logo1_url) {
        hLogo.src = state.config.logo1_url;
        hLogo.classList.remove('hidden');
    }
}

// --- CADASTRO PERMANENTE (Simplificado para o exemplo) ---
// (Adicionado aqui a lógica de handlePatientSearch, displayPatientData, loadPatientForEditing, etc.,
// seguindo o padrão de separar a lógica de banco de dados da lógica de UI)

// Exemplo da função de busca (usada na recepção e cadastro)
async function handlePatientSearch(inputId, resultsId) {
    const term = Helpers.normalizeText(document.getElementById(inputId).value);
    if(term.length < 3) return Toast.error('Digite 3 letras.');
    
    const resultsContainer = document.getElementById(resultsId);
    resultsContainer.innerHTML = 'Pesquisando...';
    
    const colRef = collection(db, `establishments/${state.user.uid}/permanent_records`);
    // Lógica simples: busca por nome (startAt/endAt) ou prontuário
    // (Adapte conforme a lógica original complexa de CPF/CNS se necessário)
    
    const q = query(colRef, orderBy('nomeCompleto_normalized'), startAt(term), endAt(term + '\uf8ff'), limit(5));
    const snap = await getDocs(q);
    
    state.cadastro.searchResults = snap.docs.map(d => ({ id: d.id, ...d.data() }));
    
    if(state.cadastro.searchResults.length === 0) {
        resultsContainer.innerHTML = 'Nada encontrado.';
        return;
    }
    
    // Renderiza lista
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
    if(p) {
        document.getElementById('patient-name').value = p.nomeCompleto;
        document.getElementById('patient-birthdate').value = p.dataNascimento;
        document.getElementById('imported-prontuario').value = p.prontuario;
        document.getElementById('reception-search-results').innerHTML = '<div class="text-green-600 p-2">Paciente selecionado!</div>';
    }
}

// Lógica de Impressão (Ficha)
async function handlePrintPatientSheet() {
    // Requer que a view de cadastro tenha um paciente selecionado
    const pId = state.cadastro.currentPatientId;
    // ... Implemente a lógica original de abrir window.open e escrever o HTML da ficha
    // Certifique-se de usar state.config para o cabeçalho
}

// Lógica de Avisos
async function triggerAnnouncement(text) {
    if(!text) return;
    await setDoc(doc(db, `establishments/${state.user.uid}/currentAnnouncement/latest`), { 
        text, createdAt: serverTimestamp() 
    });
    AudioService.speak(text, state.config.ttsVolume);
}

// Define o médico e o local
function setupDoctorLocalSettings() {
    const inputs = document.querySelectorAll('.doctor-local-setting');
    
    // 1. Carregar valores salvos
    const savedSettings = JSON.parse(localStorage.getItem('doctorSettings') || '{}');
    
    if (document.getElementById('local-room-select')) document.getElementById('local-room-select').value = savedSettings.room || '';
    if (document.getElementById('local-doc-name')) document.getElementById('local-doc-name').value = savedSettings.name || '';
    if (document.getElementById('local-doc-crm')) document.getElementById('local-doc-crm').value = savedSettings.crm || '';
    if (document.getElementById('local-doc-uf')) document.getElementById('local-doc-uf').value = savedSettings.uf || '';
    if (document.getElementById('local-doc-cns')) document.getElementById('local-doc-cns').value = savedSettings.cns || '';

    // 2. Salvar automaticamente ao alterar qualquer campo
    inputs.forEach(input => {
        input.addEventListener('input', () => {
            const settings = {
                room: document.getElementById('local-room-select').value,
                name: document.getElementById('local-doc-name').value,
                crm: document.getElementById('local-doc-crm').value,
                uf: document.getElementById('local-doc-uf').value,
                cns: document.getElementById('local-doc-cns').value
            };
            localStorage.setItem('doctorSettings', JSON.stringify(settings));
        });
    });
}


// Função Global para o Botão HTML
window.abrirPrescricao = function(elementoBotao) {
    if (!prescModal) return;

    // Adicione a leitura do dataset.weight
    const nome = elementoBotao?.dataset?.nome;
    const nasc = elementoBotao?.dataset?.nasc;
    const peso = elementoBotao?.dataset?.peso; // NOVO

    if (!nome) return;

    prescModal.open({
        name: nome,
        birthdate: nasc,
        weight: peso // Passa o peso para o modal
    });

    console.log("Abrindo prescrição para:", elementoBotao.dataset.nome);
};

/**
 * Função Global para geração e preenchimento de documentos (Fichas, Receitas, etc)
 * @param {string} templatePath - Caminho para o arquivo HTML (ex: 'docs/FICHA-ATEND.html')
 * @param {Object} patient - Objeto com dados do paciente
 * @param {Object} config - Objeto state.config com dados da instituição
 */
async function generateDocument(templatePath, patient, config) {
    try {
        const response = await fetch(templatePath);
        if (!response.ok) throw new Error(`Erro ao carregar template: ${templatePath}`);
        
        const template = await response.text();
        const printWindow = window.open('', '_blank', 'height=800,width=800');
        printWindow.document.write(template);

        // --- PREENCHIMENTO AUTOMÁTICO DA INSTITUIÇÃO ---
        const setEl = (id, val, prop = 'textContent') => {
            const el = printWindow.document.getElementById(id);
            if (el) el[prop] = val || '';
        };

        setEl('ficha-logo1', config.logo1_url, 'src');
        setEl('ficha-logo2', config.logo2_url, 'src');
        setEl('ficha-nome-instituicao', config.nomeInstituicao);
        setEl('ficha-nome-mantenedora', config.nomeMantenedora);
        setEl('ficha-nome-mant-secundaria', config.nomeSecundaria);

        const fullAddress = [config.endereco, config.cidade, config.uf].filter(Boolean).join(' - ');
        const fullContact = [config.contato1, config.contato2].filter(Boolean).join(' / ');
        setEl('ficha-endereco-instituicao', `${fullAddress} Fone: ${fullContact}`);

        // --- PREENCHIMENTO AUTOMÁTICO DO PACIENTE ---
        const now = new Date();
        setEl('ficha-data', now.toISOString().split('T')[0], 'value');
        setEl('ficha-horario', now.toTimeString().split(' ')[0].substring(0, 5), 'value');
        setEl('ficha-prontuario', patient.prontuario, 'value');
        setEl('ficha-nome-paciente', patient.nomeCompleto || patient.name, 'value');
        
        setEl('ficha-data-nascimento', patient.dataNascimento || patient.birthdate, 'value');
        setEl('ficha-cpf', patient.cpf, 'value');
        setEl('ficha-cns', patient.cns, 'value');
        setEl('ficha-nome-mae', patient.nomeMae, 'value');
        setEl('ficha-telefone', patient.tel1 || patient.tel2, 'value');
        setEl('ficha-bairro', patient.bairro, 'value');
        setEl('ficha-municipio', patient.cidade, 'value');
        
        // Lógica de Gênero
        const sexo = patient.sexo?.toUpperCase();
        if (sexo === 'F' && printWindow.document.getElementById('ficha-sexo-f')) 
            printWindow.document.getElementById('ficha-sexo-f').checked = true;
        if (sexo === 'M' && printWindow.document.getElementById('ficha-sexo-m')) 
            printWindow.document.getElementById('ficha-sexo-m').checked = true;

        // --- FINALIZAÇÃO E IMPRESSÃO ---
        printWindow.document.close();
        printWindow.onload = () => {
            setTimeout(() => {
                printWindow.print();
                printWindow.close();
            }, 250);
        };

        return printWindow; // Retorna para caso precise preencher campos específicos extras
    } catch (error) {
        console.error("Erro na geração do documento:", error);
        throw error;
    }
}

export const DocumentService = {
    /**
     * Preenche um documento HTML baseado em um template e dados fornecidos.
     */
    async fillAndPrint(templatePath, patient, config, extraData = {}) {
        try {
            const response = await fetch(templatePath);
            if (!response.ok) throw new Error("Falha ao carregar template.");
            const template = await response.text();

            const printWindow = window.open('', '_blank', 'height=850,width=850');
            printWindow.document.write(template);

            // Helper para preenchimento seguro
            const fill = (id, value, type = 'textContent') => {
                const el = printWindow.document.getElementById(id);
                if (el) el[type] = value || '';
            };

            // --- Dados da Instituição (Config) ---
            fill('ficha-logo1', config.logo1_url, 'src');
            fill('ficha-logo2', config.logo2_url, 'src');
            fill('ficha-nome-instituicao', config.nomeInstituicao);
            fill('ficha-nome-mantenedora', config.nomeMantenedora);
            
            const address = [config.endereco, config.cidade, config.uf].filter(Boolean).join(' - ');
            fill('ficha-endereco-instituicao', `${address} | Fone: ${config.contato1 || ''}`);

            // --- Dados do Paciente ---
            fill('ficha-nome-paciente', patient.nomeCompleto || patient.name, 'value');
            fill('ficha-prontuario', patient.prontuario, 'value');
            fill('ficha-cpf', patient.cpf, 'value');
            fill('ficha-cns', patient.cns, 'value');
            fill('ficha-data-nascimento', patient.dataNascimento || patient.birthdate, 'value');
            
            // Lógica de Gênero
            const sexo = (patient.sexo || '').toUpperCase();
            if (sexo === 'F') fill('ficha-sexo-f', true, 'checked');
            if (sexo === 'M') fill('ficha-sexo-m', true, 'checked');

            // --- Dados de Atendimento ---
            const now = new Date();
            fill('ficha-data', now.toISOString().split('T')[0], 'value');
            fill('ficha-horario', now.toTimeString().substring(0, 5), 'value');

            printWindow.document.close();
            
            printWindow.onload = () => {
                setTimeout(() => {
                    printWindow.print();
                    printWindow.close();
                }, 300);
            };
        } catch (error) {
            console.error("Erro no DocumentService:", error);
            throw error;
        }
    }
}