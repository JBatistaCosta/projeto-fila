// src/ui/HospitalPrescriptionModal.js
// Modal class for hospital (nursing) prescriptions
// Follows the PrescriptionModal pattern

import { getInstitutionData } from '../services/prescriptionService.js';
import { HospitalPrescriptionView } from './HospitalPrescriptionView.js';
import { Toast } from './toast.js';

export class HospitalPrescriptionModal {
    constructor(firebaseUserId) {
        this.userId = firebaseUserId;
        this.container = null;
        this.patientData = null;
        this.institutionData = {};
        this.items = [];
        this.editingIndex = -1;
    }

    async init() {
        try {
            const instData = await getInstitutionData(this.userId).catch(() => null);
            if (instData) this.institutionData = instData;
        } catch (e) { console.error('HospitalPrescriptionModal init error:', e); }
    }

    calculateDisplayAge(dateString) {
        if (!dateString) return '';
        const birth = new Date(dateString);
        const today = new Date();
        let years = today.getFullYear() - birth.getFullYear();
        const monthDiff = today.getMonth() - birth.getMonth();
        if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < birth.getDate())) years--;
        if (years < 1) {
            let months = (today.getFullYear() - birth.getFullYear()) * 12 + today.getMonth() - birth.getMonth();
            if (today.getDate() < birth.getDate()) months--;
            return months <= 0 ? 'RN' : `${months} meses`;
        }
        return `${years} anos`;
    }

    /**
     * Opens the modal for a new or editing prescription
     */
    open(patientData, editPrescription = null, editIndex = -1) {
        this.patientData = patientData;
        this.items = [];
        this.editingIndex = editIndex;

        if (editPrescription && editPrescription.items) {
            this.items = [...editPrescription.items];
        }

        const ageDisplay = patientData.birthdate ? this.calculateDisplayAge(patientData.birthdate) : '';
        const html = HospitalPrescriptionView.getModalHTML(patientData, ageDisplay);

        this.container = document.createElement('div');
        this.container.innerHTML = html;
        document.body.appendChild(this.container);

        // Populate edit data
        if (editPrescription) {
            const weightEl = this.container.querySelector('#hosp-presc-weight');
            const bedEl = this.container.querySelector('#hosp-presc-bed');
            const instrEl = this.container.querySelector('#hosp-presc-instructions');
            if (weightEl && editPrescription.weight) weightEl.value = editPrescription.weight;
            if (bedEl && editPrescription.bed) bedEl.value = editPrescription.bed;
            if (instrEl && editPrescription.instructions) instrEl.value = editPrescription.instructions;
        }

        this.bindEvents();
        this.refreshList();
    }

    bindEvents() {
        const close = () => this.container.remove();

        this.container.querySelector('#btn-close-hosp-presc').onclick = close;
        this.container.querySelector('#btn-cancel-hosp-presc').onclick = close;
        this.container.querySelector('#hosp-presc-modal-overlay').onclick = (e) => {
            if (e.target.id === 'hosp-presc-modal-overlay') close();
        };

        // Add medication
        this.container.querySelector('#btn-add-hosp-med').onclick = () => {
            const name = this.container.querySelector('#hosp-med-name')?.value?.trim();
            const dose = this.container.querySelector('#hosp-med-dose')?.value?.trim();
            const via = this.container.querySelector('#hosp-med-via')?.value;
            const freq = this.container.querySelector('#hosp-med-freq')?.value;
            const diluent = this.container.querySelector('#hosp-med-diluent')?.value?.trim() || '';
            const speed = this.container.querySelector('#hosp-med-speed')?.value?.trim() || '';
            const obs = this.container.querySelector('#hosp-med-obs')?.value?.trim() || '';

            if (!name) { Toast.error('Informe o medicamento.'); return; }
            if (!dose) { Toast.error('Informe a dose.'); return; }

            // Format frequency for display
            const freqLabels = {
                'continua': 'Contínua', 'dose-unica': 'Dose Única', 'sos': 'SOS',
                '4/4h': '4/4h', '6/6h': '6/6h', '8/8h': '8/8h', '12/12h': '12/12h', '24/24h': '24/24h'
            };

            this.items.push({
                name, dose, via,
                frequency: freqLabels[freq] || freq,
                diluent, speed, observation: obs,
                administered: false
            });

            this.refreshList();
            this.clearFields();
            Toast.success(`${name} adicionado.`);
        };

        // Save
        this.container.querySelector('#btn-save-hosp-presc').onclick = () => this.handleSave(false);
        this.container.querySelector('#btn-save-print-hosp-presc').onclick = () => this.handleSave(true);
    }

    handleSave(andPrint) {
        if (this.items.length === 0) { Toast.error('Adicione pelo menos uma medicação.'); return; }

        const weight = this.container.querySelector('#hosp-presc-weight')?.value || '';
        const bed = this.container.querySelector('#hosp-presc-bed')?.value?.trim() || '';
        const instructions = this.container.querySelector('#hosp-presc-instructions')?.value?.trim() || '';

        const prescription = {
            items: [...this.items],
            weight, bed, instructions,
            createdAt: new Date().toISOString(),
            patient: {
                name: this.patientData?.name || '',
                birthdate: this.patientData?.birthdate || '',
                age: this.calculateDisplayAge(this.patientData?.birthdate),
                gender: this.patientData?.gender || '',
                cpf: this.patientData?.cpf || '',
                cns: this.patientData?.cns || ''
            }
        };

        if (typeof this.onSave === 'function') {
            this.onSave(prescription, this.editingIndex);
        }

        if (andPrint) {
            this.printPrescription(prescription);
        }

        this.container.remove();
    }

    printPrescription(prescription) {
        const printHTML = HospitalPrescriptionView.getPrintHTML(prescription, this.institutionData, window.state?.user || {});
        const printWin = window.open('', '_blank', 'width=900,height=700');
        if (printWin) {
            printWin.document.write(printHTML);
            printWin.document.close();
            printWin.onload = () => { printWin.focus(); printWin.print(); };
        }
    }

    refreshList() {
        const container = this.container.querySelector('#hosp-presc-items-list');
        const countEl = this.container.querySelector('#hosp-presc-item-count');
        const emptyEl = this.container.querySelector('#hosp-presc-empty');

        if (countEl) countEl.textContent = `${this.items.length} itens`;
        if (emptyEl) emptyEl.style.display = this.items.length > 0 ? 'none' : '';

        if (container) {
            container.querySelectorAll('.hosp-presc-item').forEach(el => el.remove());

            this.items.forEach((it, i) => {
                const viaBadgeColors = {
                    'EV': 'bg-red-100 text-red-800', 'IM': 'bg-orange-100 text-orange-800',
                    'VO': 'bg-blue-100 text-blue-800', 'SC': 'bg-pink-100 text-pink-800',
                    'SL': 'bg-purple-100 text-purple-800', 'Inalatória': 'bg-cyan-100 text-cyan-800',
                    'Tópica': 'bg-lime-100 text-lime-800', 'Retal': 'bg-amber-100 text-amber-800'
                };
                const viaClass = viaBadgeColors[it.via] || 'bg-gray-100 text-gray-800';

                const div = document.createElement('div');
                div.className = 'hosp-presc-item bg-white border rounded-lg shadow-sm p-3 group hover:shadow-md transition';
                div.innerHTML = `
                    <div class="flex items-start justify-between gap-3">
                        <div class="flex-1 min-w-0">
                            <div class="flex items-center gap-2 flex-wrap">
                                <span class="w-5 h-5 bg-emerald-200 text-emerald-800 rounded-full text-[10px] font-bold flex items-center justify-center shrink-0">${i + 1}</span>
                                <span class="font-bold text-sm text-gray-800">${it.name}</span>
                                <span class="text-xs font-bold text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-200">${it.dose}</span>
                                <span class="text-[10px] font-black px-1.5 py-0.5 rounded ${viaClass}">${it.via}</span>
                                <span class="text-xs text-gray-500">⏰ ${it.frequency}</span>
                            </div>
                            ${it.diluent ? `<div class="text-[11px] text-gray-500 mt-1">💧 ${it.diluent} ${it.speed ? '| ⏱ ' + it.speed : ''}</div>` : ''}
                            ${it.observation ? `<div class="text-[10px] text-gray-400 italic mt-0.5">💬 ${it.observation}</div>` : ''}
                        </div>
                        <div class="flex gap-1 shrink-0">
                            <button class="btn-move-up p-1 text-gray-400 hover:text-blue-600 text-xs">▲</button>
                            <button class="btn-move-down p-1 text-gray-400 hover:text-blue-600 text-xs">▼</button>
                            <button class="btn-remove opacity-0 group-hover:opacity-100 p-1 text-red-400 hover:text-red-600 text-xs transition">✕</button>
                        </div>
                    </div>
                `;

                div.querySelector('.btn-move-up').onclick = () => { if (i > 0) { [this.items[i], this.items[i - 1]] = [this.items[i - 1], this.items[i]]; this.refreshList(); } };
                div.querySelector('.btn-move-down').onclick = () => { if (i < this.items.length - 1) { [this.items[i], this.items[i + 1]] = [this.items[i + 1], this.items[i]]; this.refreshList(); } };
                div.querySelector('.btn-remove').onclick = () => { this.items.splice(i, 1); this.refreshList(); };

                container.appendChild(div);
            });
        }
    }

    clearFields() {
        ['hosp-med-name', 'hosp-med-dose', 'hosp-med-diluent', 'hosp-med-speed', 'hosp-med-obs'].forEach(id => {
            const el = document.getElementById(id);
            if (el) el.value = '';
        });
        const viaEl = document.getElementById('hosp-med-via');
        if (viaEl) viaEl.selectedIndex = 0;
        const freqEl = document.getElementById('hosp-med-freq');
        if (freqEl) freqEl.selectedIndex = 0;
        // Focus back to name
        document.getElementById('hosp-med-name')?.focus();
    }
}
