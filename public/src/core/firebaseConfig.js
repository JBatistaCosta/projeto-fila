import { app, auth, db, storage, functions } from '../config/firebase.js';

// --- CONFIGURAÇÃO PADRÃO ---
export const defaultConfig = {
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
export const state = {
    prescModal: null,
    user: null,
    patients: [],
    activeInpatients: [],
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
    pharmacy: {
        locations: [],
        locationId: null,
        inventories: {},
        currentTab: 'dispensation-queue'
    },
    // Listeners para limpeza
    listeners: {
        announcements: null,
        currentAnnouncement: null,
        attendedToday: null,
        qr: null,
        activeInpatients: null,
        locations: null
    },
    // Permissões RBAC carregadas no login
    permissions: {},
    // Portal de acesso selecionado na tela de login
    selectedPortal: null,      // 'admin' | 'hospital' | 'panel' | 'billing'
    activePortal: null,        // 'ADMIN' | 'CLINICAL' | 'BILLING' | 'TV'
    strictAnonymization: false, // LGPD: mascarar dados sensíveis no portal Faturamento
    // Contexto de trabalho escolhido no modal pós-login
    currentEnvironment: {
        portal: null,
        institutionId: null,
        institutionName: null,
        roleId: null,
        roleName: null,
        roomId: null,
        roomName: null,
    }
};

// Expose state globally for legacy inline HTML handlers to work
window.state = state;

export { app, auth, db, storage, functions };
