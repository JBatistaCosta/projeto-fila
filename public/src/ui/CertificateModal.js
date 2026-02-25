// src/ui/CertificateModal.js

import { db } from '../config/firebase.js';
import { collection, getDocs, doc, setDoc, deleteDoc } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js";
import { getInstitutionData } from '../services/prescriptionService.js';
import { CertificateView } from './CertificateView.js';
import { Toast } from './toast.js';

export class CertificateModal {
    constructor(firebaseUserId) {
        this.userId = firebaseUserId;
        this.container = null;
        this.patientData = null;
        this.institutionData = {};
        this.templates = [];
        this.isManuallyEdited = false; // Deteta se o médico alterou o texto manualmente
    }

    async open(patientData) {
        this.patientData = patientData;
        this.isManuallyEdited = false;

        const html = CertificateView.getModalHTML(patientData);
        this.container = document.createElement('div');
        this.container.innerHTML = html;
        document.body.appendChild(this.container);

        this.bindEvents();
        this.generateDefaultText(); // Gera o texto inicial ao abrir

        try {
            const data = await getInstitutionData(this.userId);
            if (data) this.institutionData = data;
        } catch (e) { console.error("Erro dados instituição:", e); }

        this.loadTemplates();
    }

    // A MÁGICA DO TEXTO DINÂMICO
    generateDefaultText() {
        if (this.isManuallyEdited) return; // Se o médico já mexeu no texto, não sobrepomos!

        const daysInput = document.getElementById('cert-days').value;
        const dateInput = document.getElementById('cert-start-date').value;
        const textArea = document.getElementById('cert-final-text');

        if (!textArea) return;

        const patientName = this.patientData.name ? this.patientData.name.toUpperCase() : '__________________';
        const days = daysInput ? `${daysInput} DIAS` : '____ DIAS';
        
        // Formatar a data (YYYY-MM-DD para DD/MM/YYYY)
        let formattedDate = '____/____/______';
        if (dateInput) {
            const parts = dateInput.split('-');
            if (parts.length === 3) formattedDate = `${parts[2]}/${parts[1]}/${parts[0]}`;
        }

        const text = `ATESTO PARA FINS DE JUSTIFICATIVA DE FALTA QUE ${patientName} NECESSITA DE ${days} DE AFASTAMENTO DE SUAS ATIVIDADES LABORAIS/ EDUCACIONAIS POR MOTIVO DE DOENÇA A CONTAR DO DIA ${formattedDate}.`;

        textArea.value = text;
    }

    bindEvents() {
        const close = () => this.container.remove();
        this.container.querySelector('#btn-close-cert-modal').onclick = close;
        this.container.querySelector('#btn-cancel-cert').onclick = close;

        this.container.querySelector('#btn-save-cert').onclick = () => {
            const text = document.getElementById('cert-final-text').value.trim();
            const cid = document.getElementById('cert-cid').value.trim();
            
            if (!text) return Toast.error("O texto do atestado não pode estar vazio.");
            
            if (typeof this.onSave === 'function') {
                this.onSave({ text, cid });
                close(); // Fecha o modal após salvar
            } else {
                Toast.info("Função de salvamento não configurada.");
            }
        };     

        // Fechar ao clicar no fundo escuro
        const overlay = this.container.querySelector('#cert-modal-overlay');
        overlay.onclick = (e) => { if(e.target === overlay) close(); };

        // IMPRESSÃO
        this.container.querySelector('#btn-print-cert').onclick = () => this.printCertificate();

        // ATUALIZAÇÃO AUTOMÁTICA DO TEXTO
        const daysEl = this.container.querySelector('#cert-days');
        const dateEl = this.container.querySelector('#cert-start-date');
        const cidEl = this.container.querySelector('#cert-cid');
        const textEl = this.container.querySelector('#cert-final-text');

        daysEl.addEventListener('input', () => this.generateDefaultText());
        dateEl.addEventListener('change', () => this.generateDefaultText());

        // Botão Amanhã
        this.container.querySelector('#btn-cert-tomorrow').onclick = () => {
            const tomorrow = new Date();
            tomorrow.setDate(tomorrow.getDate() + 1);
            dateEl.value = tomorrow.toISOString().split('T')[0];
            this.generateDefaultText();
        };

        // Detetar edição manual
        textEl.addEventListener('input', () => {
            this.isManuallyEdited = true;
        });

        // Alternar CID
        const btnCid = this.container.querySelector('#btn-toggle-cid');
        const cidContainer = this.container.querySelector('#cid-container');
        const iconCid = this.container.querySelector('#cid-toggle-icon');
        
        btnCid.onclick = () => {
            if (cidContainer.classList.contains('hidden')) {
                cidContainer.classList.remove('hidden');
                iconCid.innerText = '➖';
                cidEl.focus();
            } else {
                cidContainer.classList.add('hidden');
                iconCid.innerText = '➕';
                cidEl.value = ''; // Limpa o CID se ocultar
            }
        };

        // --- GESTÃO DE MODELOS (OFF-CANVAS) ---
        const sidebar = this.container.querySelector('#cert-template-sidebar');
        const backdrop = this.container.querySelector('#cert-template-sidebar-backdrop');
        
        const openSidebar = () => {
            sidebar.classList.remove('translate-x-full');
            backdrop.classList.remove('hidden');
        };
        const closeSidebar = () => {
            sidebar.classList.add('translate-x-full');
            backdrop.classList.add('hidden');
        };

        this.container.querySelector('#btn-open-cert-templates').onclick = openSidebar;
        this.container.querySelector('#btn-close-cert-templates').onclick = closeSidebar;
        backdrop.onclick = closeSidebar;

        // Salvar Modelo (Balão Inline)
        this.container.querySelector('#btn-save-cert-template').onclick = () => this.handleSaveTemplate();

        // Aplicar Modelo da Lista
        this.container.querySelector('#cert-template-list-container').addEventListener('click', (e) => {
            const row = e.target.closest('.template-row');
            if (!row) return;
            
            const templateId = row.dataset.id;
            const t = this.templates.find(temp => temp.id === templateId);
            if (!t) return;

            // Substitui a variável @{Nome do paciente} pelo nome real, se existir no modelo
            let appliedText = t.text || '';
            const patientName = this.patientData.name ? this.patientData.name.toUpperCase() : '__________________';
            appliedText = appliedText.replace(/@\{Nome do paciente\}/gi, patientName);

            textEl.value = appliedText;
            this.isManuallyEdited = true; // Marca como editado para as automações de data não estragarem o modelo
            Toast.success("Modelo aplicado!");
            closeSidebar();
        });
    }

    // --- LÓGICA DE IMPRESSÃO ---
    printCertificate() {
        const text = document.getElementById('cert-final-text').value.trim();
        const cid = document.getElementById('cert-cid').value.trim();

        if (!text) {
            return Toast.error("O texto do atestado não pode estar vazio.");
        }

        const globalUser = (window.state && window.state.user) ? window.state.user : { uid: this.userId };
        const certData = {
            patientName: this.patientData.name || 'Paciente',
            text: text,
            cid: cid,
            institution: this.institutionData
        };

        const html = CertificateView.getPrintHTML(certData, {}, globalUser);
        
        const printWindow = window.open('', '', 'height=800,width=1200');
        printWindow.document.write(html);
        printWindow.document.close();
        
        printWindow.onload = () => {
            setTimeout(() => { 
                printWindow.print(); 
                printWindow.close(); 
            }, 500);
        };
    }

    // --- LÓGICA DE MODELOS (FIREBASE) ---
    async loadTemplates() {
        try {
            const templates = [];
            // Coleção separada para atestados: 'user_cert_templates'
            const snap = await getDocs(collection(db, `establishments/${this.userId}/user_cert_templates`));
            snap.forEach(doc => templates.push({ id: doc.id, ...doc.data() }));

            this.templates = templates;
            this.renderTemplateSidebar();
        } catch (e) { console.error("Erro ao carregar modelos de atestado", e); }
    }

    renderTemplateSidebar() {
        const container = this.container.querySelector('#cert-template-list-container');
        if (!container) return;

        if (this.templates.length === 0) {
            container.innerHTML = '<p class="text-sm text-gray-500 italic text-center mt-5">Nenhum modelo salvo.</p>';
            return;
        }

        container.innerHTML = this.templates.map(t => `
            <div class="template-row bg-white border border-gray-200 rounded-lg shadow-sm overflow-hidden mb-2 cursor-pointer hover:border-blue-400 transition" data-id="${t.id}">
                <div class="p-3">
                    <h4 class="font-bold text-sm text-gray-800">${t.name}</h4>
                    <p class="text-xs text-gray-500 mt-1 line-clamp-2">${t.text}</p>
                </div>
            </div>
        `).join('');
    }

    async handleSaveTemplate() {
        const text = document.getElementById('cert-final-text').value.trim();
        if (!text) return Toast.error("O atestado está vazio.");

        const name = prompt("Nome para este modelo de atestado:");
        if (!name) return;

        try {
            const docRef = doc(collection(db, `establishments/${this.userId}/user_cert_templates`));
            await setDoc(docRef, { name, text });
            Toast.success("Modelo salvo!");
            this.loadTemplates();
        } catch (e) {
            Toast.error("Erro ao salvar o modelo.");
        }
    }
}