// src/ui/HospitalPrescriptionModal.js
// Modal controller for hospital prescriptions — Contextual Interface Edition
// Pattern: Global window functions for View↔Modal communication with cleanup on close

import { getInstitutionData } from '../services/prescriptionService.js';
import { HospitalPrescriptionView } from './HospitalPrescriptionView.js';
import { Toast } from './toast.js';

export class HospitalPrescriptionModal {
    constructor(firebaseUserId) {
        this.userId = firebaseUserId;
        this.container = null;
        this.patientData = null;
        this.institutionData = {};
        this.items = []; // { category, name, dose, via, frequency, diluent, speed, observation, schedule:[], administered:false }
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

    // ── Open Modal ────────────────────────────────────────────────────
    open(patientData, editPrescription = null, editIndex = -1) {
        this.patientData = patientData;
        this.items = [];
        this.editingIndex = editIndex;

        if (editPrescription && editPrescription.items) {
            this.items = editPrescription.items.map(it => ({ ...it }));
        }

        const ageDisplay = patientData.birthdate ? this.calculateDisplayAge(patientData.birthdate) : '';
        const html = HospitalPrescriptionView.getModalHTML(patientData, ageDisplay);

        this.container = document.createElement('div');
        this.container.innerHTML = html;
        document.body.appendChild(this.container);

        // Populate edit data
        if (editPrescription) {
            const w = this.container.querySelector('#hosp-presc-weight');
            const b = this.container.querySelector('#hosp-presc-bed');
            const ins = this.container.querySelector('#hosp-presc-instructions');
            if (w && editPrescription.weight) w.value = editPrescription.weight;
            if (b && editPrescription.bed) b.value = editPrescription.bed;
            if (ins && editPrescription.instructions) ins.value = editPrescription.instructions;
        }

        this.registerGlobalFunctions();
        this.bindEvents();
        this.refreshList();
    }

    // ── Register Global Functions (View↔Modal bridge) ─────────────────
    registerGlobalFunctions() {
        // Show the inline insert form for a category
        window.__hospShowForm = (categoryId) => {
            const trigger = this.container.querySelector(`#trigger-${categoryId}`);
            const formArea = this.container.querySelector(`#insert-form-${categoryId}`);
            if (!trigger || !formArea) return;

            trigger.classList.add('hidden');
            formArea.innerHTML = HospitalPrescriptionView.getInsertFormHTML(categoryId);
            formArea.classList.remove('hidden');

            // Auto-focus the description field
            setTimeout(() => {
                const nameField = this.container.querySelector(`#field-name-${categoryId}`);
                if (nameField) nameField.focus();
            }, 100);
        };

        // Hide the inline insert form (cancel)
        window.__hospHideForm = (categoryId) => {
            const trigger = this.container.querySelector(`#trigger-${categoryId}`);
            const formArea = this.container.querySelector(`#insert-form-${categoryId}`);
            if (trigger) trigger.classList.remove('hidden');
            if (formArea) {
                formArea.innerHTML = '';
                formArea.classList.add('hidden');
            }
        };

        // Confirm and add item from inline form
        window.__hospConfirmAdd = (categoryId) => {
            const cat = HospitalPrescriptionView.CATEGORIES.find(c => c.id === categoryId);
            if (!cat) return;

            const name = this.container.querySelector(`#field-name-${categoryId}`)?.value?.trim();
            if (!name) { Toast.error('Informe a descrição do item.'); return; }

            const isSimple = cat.simple;
            let dose = '', via = '', freq = '', diluent = '', speed = '';

            if (!isSimple) {
                dose = this.container.querySelector(`#field-dose-${categoryId}`)?.value?.trim() || '';
                via = this.container.querySelector(`#field-via-${categoryId}`)?.value || '';
                freq = this.container.querySelector(`#field-freq-${categoryId}`)?.value || '';
                diluent = this.container.querySelector(`#field-diluent-${categoryId}`)?.value?.trim() || '';
                speed = this.container.querySelector(`#field-speed-${categoryId}`)?.value?.trim() || '';

                if (!dose) { Toast.error('Informe a dose/volume.'); return; }
            }

            // Map frequency value to label
            const freqLabels = {
                'continua': 'Contínua', 'dose-unica': 'Dose Única', 'sos': 'SOS',
                '4/4h': '4/4h', '6/6h': '6/6h', '8/8h': '8/8h', '12/12h': '12/12h', '24/24h': '24/24h'
            };

            const obs = this.container.querySelector(`#field-obs-${categoryId}`)?.value?.trim() || '';

            this.items.push({
                category: categoryId,
                name,
                dose,
                via,
                frequency: freqLabels[freq] || freq,
                diluent,
                speed,
                observation: obs,
                schedule: [],
                administered: false
            });

            // Hide form, refresh, show toast
            window.__hospHideForm(categoryId);
            this.refreshList();
            Toast.success(`${name} adicionado em ${cat.label}.`);
        };

        // Remove item by global index
        window.__hospRemoveItem = (globalIndex) => {
            if (globalIndex >= 0 && globalIndex < this.items.length) {
                const removed = this.items.splice(globalIndex, 1)[0];
                this.refreshList();
                Toast.info(`${removed.name} removido.`);
            }
        };
    }

    // ── Clean up global functions (prevent leaks) ─────────────────────
    cleanupGlobalFunctions() {
        delete window.__hospShowForm;
        delete window.__hospHideForm;
        delete window.__hospConfirmAdd;
        delete window.__hospRemoveItem;
    }

    // ── Bind Core Events ──────────────────────────────────────────────
    bindEvents() {
        const close = () => {
            this.cleanupGlobalFunctions();
            this.container.remove();
        };

        this.container.querySelector('#btn-close-hosp-presc').onclick = close;
        this.container.querySelector('#btn-cancel-hosp-presc').onclick = close;
        this.container.querySelector('#hosp-presc-modal-overlay').onclick = (e) => {
            if (e.target.id === 'hosp-presc-modal-overlay') close();
        };

        // Keyboard: ESC to close
        this._escHandler = (e) => { if (e.key === 'Escape') close(); };
        document.addEventListener('keydown', this._escHandler);

        // Save buttons
        this.container.querySelector('#btn-save-hosp-presc').onclick = () => this.handleSave(false);
        this.container.querySelector('#btn-save-print-hosp-presc').onclick = () => this.handleSave(true);
    }

    // ── Refresh all category lists and counters ───────────────────────
    refreshList() {
        const categories = HospitalPrescriptionView.CATEGORIES;
        let totalCount = 0;

        categories.forEach(cat => {
            const listEl = this.container.querySelector(`#list-${cat.id}`);
            const countEl = this.container.querySelector(`#count-${cat.id}`);
            if (!listEl) return;

            const catItems = this.items.filter(it => it.category === cat.id);
            totalCount += catItems.length;

            // Render item rows
            if (catItems.length === 0) {
                listEl.innerHTML = `<div class="text-center text-[11px] text-slate-300 italic py-4">Nenhum item nesta categoria</div>`;
            } else {
                listEl.innerHTML = catItems.map(item => {
                    const globalIdx = this.items.indexOf(item);
                    return HospitalPrescriptionView.renderItemRow(item, globalIdx);
                }).join('');
            }

            // Update counter badge
            if (countEl) countEl.textContent = catItems.length;
        });

        // Total counter in patient bar
        const totalEl = this.container.querySelector('#hosp-presc-total-count');
        if (totalEl) {
            totalEl.textContent = `${totalCount} ${totalCount === 1 ? 'item' : 'itens'}`;
        }
    }

    // ── Save ──────────────────────────────────────────────────────────
    handleSave(andPrint) {
        if (this.items.length === 0) {
            Toast.error('Adicione pelo menos um item à prescrição.');
            return;
        }

        const weight = this.container.querySelector('#hosp-presc-weight')?.value || '';
        const bed = this.container.querySelector('#hosp-presc-bed')?.value?.trim() || '';
        const instructions = this.container.querySelector('#hosp-presc-instructions')?.value?.trim() || '';

        const prescription = {
            items: this.items.map(it => ({ ...it })),
            weight,
            bed,
            instructions,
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

        this.cleanupGlobalFunctions();
        document.removeEventListener('keydown', this._escHandler);
        this.container.remove();
    }

    // ── Print ─────────────────────────────────────────────────────────
    printPrescription(prescription) {
        const printHTML = HospitalPrescriptionView.getPrintHTML(prescription, this.institutionData, window.state?.user || {});
        const printWin = window.open('', '_blank', 'width=1000,height=800');
        if (printWin) {
            printWin.document.write(printHTML);
            printWin.document.close();
            printWin.onload = () => { printWin.focus(); printWin.print(); };
        }
    }
}