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
    // Portal dinâmico e Anonimização LGPD
    activePortal: null,          // 'ADMIN' | 'CLINICAL' | 'BILLING' | 'TV'
    selectedPortal: null,        // 'admin' | 'hospital' | 'billing' | 'panel'
    strictAnonymization: false   // LGPD: mascarar dados sensíveis no portal Faturamento
};

// Expose state globally for legacy inline HTML handlers to work
window.state = state;

export { app, auth, db, storage, functions };
