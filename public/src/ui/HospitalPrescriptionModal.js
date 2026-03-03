// src/ui/HospitalPrescriptionModal.js
// Modal class for hospital (nursing) prescriptions

import { getInstitutionData } from '../services/prescriptionService.js';
import { HospitalPrescriptionView } from './HospitalPrescriptionView.js';
import { Toast } from './toast.js';

export class HospitalPrescriptionModal {
    constructor(firebaseUserId) {
        this.userId = firebaseUserId;
        this.container = null;
        this.patientData = null;
        this.institutionData = {};
        this.items = []; // Now items will have { type, schedule: [], ... }
        this.editingIndex = -1;
        this.currentCategory = 'diet';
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
        // Default category in the new select element
        this.currentCategory = 'fixed';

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
            const instrEl = this.container.querySelector('#hosp-presc-instructions');
            if (weightEl && editPrescription.weight) weightEl.value = editPrescription.weight;
            if (instrEl && editPrescription.instructions) instrEl.value = editPrescription.instructions;
        }

        this.bindEvents();
        this.refreshList();
        this.updateCategoryUI();
    }

    bindEvents() {
        const close = () => this.container.remove();

        this.container.querySelector('#btn-close-hosp-presc').onclick = close;
        this.container.querySelector('#btn-cancel-hosp-presc').onclick = close;
        this.container.querySelector('#hosp-presc-modal-overlay').onclick = (e) => {
            if (e.target.id === 'hosp-presc-modal-overlay') close();
        };

        // Category selection change
        const catSelect = this.container.querySelector('#hosp-item-category');
        if (catSelect) {
            catSelect.onchange = (e) => {
                this.currentCategory = e.target.value;
                this.updateCategoryUI();
            };
        }

        // Copy previous prescription
        const btnCopy = this.container.querySelector('#btn-copy-prev-presc');
        if (btnCopy) {
            btnCopy.onclick = () => {
                if (typeof this.onCopyPrevious === 'function') {
                    this.onCopyPrevious();
                } else {
                    Toast.info('Processando cópia da última prescrição...');
                }
            };
        }

        // Add item
        this.container.querySelector('#btn-add-hosp-item').onclick = () => {
            const category = this.container.querySelector('#hosp-item-category')?.value;
            const name = this.container.querySelector('#hosp-item-name')?.value?.trim();
            const dose = this.container.querySelector('#hosp-item-dose')?.value?.trim();
            const via = this.container.querySelector('#hosp-item-via')?.value;
            const freq = this.container.querySelector('#hosp-item-freq')?.value;
            const diluent = this.container.querySelector('#hosp-item-diluent')?.value?.trim() || '';
            const speed = this.container.querySelector('#hosp-item-speed')?.value?.trim() || '';
            const obs = this.container.querySelector('#hosp-item-obs')?.value?.trim() || '';

            if (!name) { Toast.error('Informe a descrição do item.'); return; }

            const freqLabels = {
                'continua': 'Contínua', 'dose-unica': 'Dose Única', 'sos': 'SOS',
                '4/4h': '4/4h', '6/6h': '6/6h', '8/8h': '8/8h', '12/12h': '12/12h', '24/24h': '24/24h'
            };

            this.items.push({
                type: category,
                name, dose, via,
                frequency: freqLabels[freq] || freq,
                diluent, speed, observation: obs,
                schedule: [],
                administered: false
            });

            // Ensure the accordion for this category is open
            const details = this.container.querySelector(`#details-${category}`);
            if (details) details.open = true;

            this.refreshList();
            this.clearFields();
            Toast.success('Item adicionado à prescrição.');
        };

        // Save actions
        this.container.querySelector('#btn-save-hosp-presc').onclick = () => this.handleSave(false);
        this.container.querySelector('#btn-save-print-hosp-presc').onclick = () => this.handleSave(true);
    }

    updateCategoryUI() {
        // Toggle visibility of fields based on category
        const extraFields = this.container.querySelector('#extra-fields');
        const medFields = this.container.querySelector('#med-specific-fields');
        const freqFields = this.container.querySelector('#freq-fields');

        if (this.currentCategory === 'nursing' || this.currentCategory === 'diet') {
            if (extraFields) extraFields.classList.add('hidden');
            if (medFields && this.currentCategory === 'nursing') medFields.classList.add('hidden');
            if (freqFields && this.currentCategory === 'diet') freqFields.classList.add('hidden');
            if (medFields && this.currentCategory === 'diet') medFields.classList.remove('hidden');
        } else {
            if (extraFields) extraFields.classList.remove('hidden');
            if (medFields) medFields.classList.remove('hidden');
            if (freqFields) freqFields.classList.remove('hidden');
        }
    }

    handleSave(andPrint) {
        if (this.items.length === 0) { Toast.error('Adicione pelo menos um item.'); return; }

        const weight = this.container.querySelector('#hosp-presc-weight')?.value || '';
        const instructions = this.container.querySelector('#hosp-presc-instructions')?.value?.trim() || '';

        const prescription = {
            items: [...this.items],
            weight, instructions,
            createdAt: new Date().toISOString(),
            patient: {
                name: this.patientData?.name || '',
                birthdate: this.patientData?.birthdate || '',
                age: this.calculateDisplayAge(this.patientData?.birthdate),
                gender: this.patientData?.gender || ''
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
        }
    }

    refreshList() {
        const categories = ['diet', 'hydration', 'fixed', 'sos', 'nursing'];
        const totalCountEl = this.container.querySelector('#hosp-presc-item-count');

        if (totalCountEl) totalCountEl.textContent = `${this.items.length} ${this.items.length === 1 ? 'ITEM' : 'ITENS'}`;

        categories.forEach(cat => {
            const section = this.container.querySelector(`#list-${cat}`);
            const countEl = this.container.querySelector(`#count-${cat}`);
            if (!section) return;

            const catItems = this.items.filter(it => it.type === cat);

            // Update counter in summary
            if (countEl) {
                countEl.textContent = catItems.length > 0 ? `${catItems.length} ${catItems.length === 1 ? 'Item' : 'Itens'}` : 'Vazio';
                countEl.classList.toggle('text-emerald-500', catItems.length > 0);
                countEl.classList.toggle('text-slate-300', catItems.length === 0);
            }

            if (catItems.length === 0) {
                section.innerHTML = `<p class="text-[10px] text-slate-300 italic py-2 pl-9">Nenhum item adicionado...</p>`;
            } else {
                section.innerHTML = '';
                catItems.forEach((it) => {
                    const globalIdx = this.items.indexOf(it);
                    const div = document.createElement('div');
                    div.innerHTML = HospitalPrescriptionView.renderItemRowHTML(it, globalIdx);

                    const row = div.firstElementChild;
                    row.querySelector('[data-action="remove-hosp-item"]').onclick = () => {
                        this.items.splice(globalIdx, 1);
                        this.refreshList();
                    };

                    section.appendChild(row);
                });
            }
        });
    }

    clearFields() {
        ['hosp-item-name', 'hosp-item-dose', 'hosp-item-diluent', 'hosp-item-speed', 'hosp-item-obs'].forEach(id => {
            const el = document.getElementById(id);
            if (el) el.value = '';
        });
        const viaEl = document.getElementById('hosp-item-via');
        if (viaEl) viaEl.selectedIndex = 0;
        const freqEl = document.getElementById('hosp-item-freq');
        if (freqEl) freqEl.selectedIndex = 0;

        document.getElementById('hosp-item-name')?.focus();
    }
}
}
