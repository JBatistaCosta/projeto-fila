import { initializeApp } from "firebase/app";
import { getFirestore, collection, getDocs, addDoc, query, where } from "firebase/firestore";

const app = initializeApp({
    apiKey: "AIzaSyB7vn_hqxOIbdi3NjF54_l_wUdHR166wxY",
    authDomain: "fila-atendimento-472912.firebaseapp.com",
    projectId: "fila-atendimento-472912",
    storageBucket: "fila-atendimento-472912.firebasestorage.app",
    messagingSenderId: "3576032082",
    appId: "1:3576032082:web:82a9beeef02344889da88b",
});
const db = getFirestore(app);

const defaultRoles = [
    {
        name: 'Médico', name_female: 'Médica', acronym: 'Dr.', acronym_female: 'Dra.',
        cbo: '2251-25', description: 'Profissional médico com CRM.',
        is_system: true, institution_id: null,
        permissions: {
            module_medical_record: true, module_inpatient: true,
            module_radiology: true, module_pharmacy: true,
            module_same: true, module_indicadores: true
        },
        allowedModules: ['doctor', 'inpatient', 'radiology', 'pharmacy', 'same', 'monitoring', 'panel'],
        required_fields: [
            { key: 'councilNumber',        name: 'Número do Conselho', type: 'text', required: true,  label: 'Número do Conselho' },
            { key: 'councilUF',            name: 'UF do Conselho',     type: 'uf',   required: true,  label: 'UF do Conselho' },
            { key: 'councilAcronym',       name: 'Sigla do Conselho',  type: 'text', required: false, label: 'Sigla do Conselho' },
            { key: 'councilCustomAcronym', name: 'Sigla Customizada',  type: 'text', required: false, label: 'Sigla Customizada' }
        ],
        created_at: new Date()
    },
    {
        name: 'Enfermeiro', name_female: 'Enfermeira', acronym: 'ENF', acronym_female: 'ENF',
        cbo: '2235-05', description: 'Profissional de enfermagem com COREN.',
        is_system: true, institution_id: null,
        permissions: {
            module_triage: true, module_nursing: true,
            module_inpatient: true, module_medical_record: true
        },
        allowedModules: ['triage', 'nursing', 'inpatient', 'cadastro', 'monitoring', 'panel'],
        required_fields: [
            { key: 'councilNumber',        name: 'Número do Conselho', type: 'text', required: true,  label: 'Número do Conselho' },
            { key: 'councilUF',            name: 'UF do Conselho',     type: 'uf',   required: true,  label: 'UF do Conselho' },
            { key: 'councilAcronym',       name: 'Sigla do Conselho',  type: 'text', required: false, label: 'Sigla do Conselho' },
            { key: 'councilCustomAcronym', name: 'Sigla Customizada',  type: 'text', required: false, label: 'Sigla Customizada' }
        ],
        created_at: new Date()
    },
    {
        name: 'Recepcionista', name_female: 'Recepcionista', acronym: 'REC', acronym_female: 'REC',
        cbo: '4221-10', description: 'Profissional responsável pela recepção e fila de espera.',
        is_system: true, institution_id: null,
        permissions: {
            module_reception_view: true, module_triage: false, module_medical_record: false
        },
        allowedModules: ['reception', 'cadastro', 'monitoring', 'panel', 'announcements'],
        required_fields: [
            { key: 'councilNumber',        name: 'Número do Conselho', type: 'text', required: false, label: 'Número do Conselho' },
            { key: 'councilUF',            name: 'UF do Conselho',     type: 'uf',   required: false, label: 'UF do Conselho' },
            { key: 'councilAcronym',       name: 'Sigla do Conselho',  type: 'text', required: false, label: 'Sigla do Conselho' },
            { key: 'councilCustomAcronym', name: 'Sigla Customizada',  type: 'text', required: false, label: 'Sigla Customizada' }
        ],
        created_at: new Date()
    },
    {
        name: 'Faturista', name_female: 'Faturista', acronym: 'FAT', acronym_female: 'FAT',
        cbo: '4131-10', description: 'Responsável por faturamento, SAME e relatórios.',
        is_system: true, institution_id: null,
        permissions: {
            module_billing: true, module_same: true, module_indicadores: true
        },
        allowedModules: ['billing', 'same', 'reports', 'indicadores', 'monitoring', 'panel'],
        required_fields: [
            { key: 'councilNumber',        name: 'Número do Conselho', type: 'text', required: false, label: 'Número do Conselho' },
            { key: 'councilUF',            name: 'UF do Conselho',     type: 'uf',   required: false, label: 'UF do Conselho' },
            { key: 'councilAcronym',       name: 'Sigla do Conselho',  type: 'text', required: false, label: 'Sigla do Conselho' },
            { key: 'councilCustomAcronym', name: 'Sigla Customizada',  type: 'text', required: false, label: 'Sigla Customizada' }
        ],
        created_at: new Date()
    },
    {
        name: 'Administrador Hospitalar', name_female: 'Administradora Hospitalar', acronym: 'ADM', acronym_female: 'ADM',
        cbo: '2521-05', description: 'Profissional responsável pela gestão administrativa e técnica da unidade.',
        is_system: true, institution_id: null,
        permissions: {
            module_admin: true,
            module_billing: true,
            module_indicadores: true
        },
        allowedModules: ['admin', 'billing', 'reports', 'indicadores', 'monitoring', 'panel'],
        required_fields: [
            { key: 'councilNumber',        name: 'Número do Conselho', type: 'text', required: false, label: 'Número do Conselho' },
            { key: 'councilUF',            name: 'UF do Conselho',     type: 'uf',   required: false, label: 'UF do Conselho' },
            { key: 'councilAcronym',       name: 'Sigla do Conselho',  type: 'text', required: false, label: 'Sigla do Conselho' },
            { key: 'councilCustomAcronym', name: 'Sigla Customizada',  type: 'text', required: false, label: 'Sigla Customizada' }
        ],
        created_at: new Date()
    },
    {
        name: 'Painel (TV)', name_female: 'Painel (TV)', acronym: 'PAINEL', acronym_female: 'PAINEL',
        cbo: null, description: 'Perfil restrito para exibição no painel de chamadas.',
        is_system: true, institution_id: null,
        permissions: { module_reception_view: false, module_triage: false, module_medical_record: false },
        allowedModules: ['panel'],
        required_fields: [
            { key: 'councilNumber',        name: 'Número do Conselho', type: 'text', required: false, label: 'Número do Conselho' },
            { key: 'councilUF',            name: 'UF do Conselho',     type: 'uf',   required: false, label: 'UF do Conselho' },
            { key: 'councilAcronym',       name: 'Sigla do Conselho',  type: 'text', required: false, label: 'Sigla do Conselho' },
            { key: 'councilCustomAcronym', name: 'Sigla Customizada',  type: 'text', required: false, label: 'Sigla Customizada' }
        ],
        created_at: new Date()
    },
    {
        name: 'Farmacêutico Clínico', name_female: 'Farmacêutica Clínica', acronym: 'Farm.C', acronym_female: 'Farma.C',
        cbo: '2234-05', description: 'Farmacêutico responsável pela validação clínica de prescrições, intervenções farmacêuticas e monitoramento de segurança.',
        is_system: true, institution_id: null,
        permissions: {
            module_pharmacy: true,
            module_pharmacy_validate: true,
            module_pharmacy_controlled: true,
            module_medical_record: true
        },
        allowedModules: ['pharmacy', 'pharmacy_validate', 'pharmacy_controlled', 'monitoring', 'panel'],
        required_fields: [
            { key: 'councilNumber',        name: 'Número do CRF',     type: 'text', required: true,  label: 'Número do CRF' },
            { key: 'councilUF',            name: 'UF do CRF',         type: 'uf',   required: true,  label: 'UF do CRF' },
            { key: 'councilAcronym',       name: 'Sigla do Conselho', type: 'text', required: false, label: 'Sigla do Conselho' },
            { key: 'councilCustomAcronym', name: 'Sigla Customizada', type: 'text', required: false, label: 'Sigla Customizada' }
        ],
        created_at: new Date()
    },
    {
        name: 'Farmacêutico de Logística', name_female: 'Farmacêutica de Logística', acronym: 'Farm.L', acronym_female: 'Farma.L',
        cbo: '2234-05', description: 'Farmacêutico responsável pela gestão de estoque, controlados (Lista 344/SNGPC), recebimento e dispensação.',
        is_system: true, institution_id: null,
        permissions: {
            module_pharmacy: true,
            module_pharmacy_stock: true,
            module_pharmacy_dispense: true,
            module_pharmacy_controlled: true
        },
        allowedModules: ['pharmacy', 'pharmacy_stock', 'pharmacy_dispense', 'pharmacy_controlled', 'monitoring', 'panel'],
        required_fields: [
            { key: 'councilNumber',        name: 'Número do CRF',     type: 'text', required: true,  label: 'Número do CRF' },
            { key: 'councilUF',            name: 'UF do CRF',         type: 'uf',   required: true,  label: 'UF do CRF' },
            { key: 'councilAcronym',       name: 'Sigla do Conselho', type: 'text', required: false, label: 'Sigla do Conselho' },
            { key: 'councilCustomAcronym', name: 'Sigla Customizada', type: 'text', required: false, label: 'Sigla Customizada' }
        ],
        created_at: new Date()
    },
    {
        name: 'Auxiliar de Farmácia', name_female: 'Auxiliar de Farmácia', acronym: 'Aux.', acronym_female: 'Aux.',
        cbo: '3251-05', description: 'Técnico ou auxiliar de farmácia responsável por separação, fracionamento e entrega de doses ao setor.',
        is_system: true, institution_id: null,
        permissions: {
            module_pharmacy: true,
            module_pharmacy_dispense: true
        },
        allowedModules: ['pharmacy', 'pharmacy_dispense', 'panel'],
        required_fields: [
            { key: 'councilNumber',        name: 'Número do Conselho', type: 'text', required: false, label: 'Número do Conselho' },
            { key: 'councilUF',            name: 'UF do Conselho',     type: 'uf',   required: false, label: 'UF do Conselho' },
            { key: 'councilAcronym',       name: 'Sigla do Conselho',  type: 'text', required: false, label: 'Sigla do Conselho' },
            { key: 'councilCustomAcronym', name: 'Sigla Customizada',  type: 'text', required: false, label: 'Sigla Customizada' }
        ],
        created_at: new Date()
    }
];

async function run() {
    console.log("Checando roles globais...");
    const q = query(collection(db, 'app_roles'), where('institution_id', '==', null));
    const snap = await getDocs(q);
    const existingNames = new Set(snap.docs.map(d => d.data().name));
    console.log(`Encontrados ${snap.size} roles globais existentes.`);

    const missing = defaultRoles.filter(r => !existingNames.has(r.name));
    if (missing.length === 0) {
        console.log("Nenhuma role nova para injetar.");
    } else {
        console.log(`Injetando ${missing.length} role(s) nova(s): ${missing.map(r => r.name).join(', ')}`);
        for (const r of missing) {
            await addDoc(collection(db, 'app_roles'), r);
        }
        console.log("Injeção completada.");
    }
    process.exit(0);
}
run().catch(console.error);
