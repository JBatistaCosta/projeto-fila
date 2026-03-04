// src/ui/HospitalPrescriptionModal.js
// Modal controller for hospital prescriptions — Contextual Interface v2
// Features: Drag & drop, edit inline, reorder, delete with confirmation, global function cleanup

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
        this.editingIndex = -1;       // prescription-level edit index
        this._editingItemIndex = -1;  // item-level inline edit index
        this._dragIndex = -1;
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

    // ── Register Global Functions ─────────────────────────────────────
    registerGlobalFunctions() {
        // Show inline insert form
        window.__hospShowForm = (categoryId) => {
            this._editingItemIndex = -1;
            const trigger = this.container.querySelector(`#trigger-${categoryId}`);
            const formArea = this.container.querySelector(`#insert-form-${categoryId}`);
            if (!trigger || !formArea) return;

            trigger.classList.add('hidden');
            formArea.innerHTML = HospitalPrescriptionView.getInsertFormHTML(categoryId);
            formArea.classList.remove('hidden');

            setTimeout(() => {
                this.container.querySelector(`#field-name-${categoryId}`)?.focus();
            }, 100);
        };

        // Hide inline form
        window.__hospHideForm = (categoryId) => {
            this._editingItemIndex = -1;
            const trigger = this.container.querySelector(`#trigger-${categoryId}`);
            const formArea = this.container.querySelector(`#insert-form-${categoryId}`);
            if (trigger) trigger.classList.remove('hidden');
            if (formArea) { formArea.innerHTML = ''; formArea.classList.add('hidden'); }
        };

        // Confirm add new item
        window.__hospConfirmAdd = (categoryId) => {
            const item = this._collectFormData(categoryId);
            if (!item) return;

            this.items.push(item);
            window.__hospHideForm(categoryId);
            this.refreshList();
            Toast.success(`${item.name} adicionado.`);
        };

        // Edit item: open inline form with pre-filled data
        window.__hospEditItem = (globalIndex) => {
            const item = this.items[globalIndex];
            if (!item) return;

            this._editingItemIndex = globalIndex;
            const categoryId = item.category;
            const trigger = this.container.querySelector(`#trigger-${categoryId}`);
            const formArea = this.container.querySelector(`#insert-form-${categoryId}`);
            if (!trigger || !formArea) return;

            trigger.classList.add('hidden');
            formArea.innerHTML = HospitalPrescriptionView.getInsertFormHTML(categoryId, item);
            formArea.classList.remove('hidden');

            setTimeout(() => {
                this.container.querySelector(`#field-name-${categoryId}`)?.focus();
            }, 100);
        };

        // Confirm edit (update in-place)
        window.__hospConfirmEdit = (categoryId) => {
            const item = this._collectFormData(categoryId);
            if (!item) return;

            if (this._editingItemIndex >= 0 && this._editingItemIndex < this.items.length) {
                // Preserve schedule from original
                item.schedule = this.items[this._editingItemIndex].schedule || [];
                item.administered = this.items[this._editingItemIndex].administered || false;
                this.items[this._editingItemIndex] = item;
            }

            this._editingItemIndex = -1;
            window.__hospHideForm(categoryId);
            this.refreshList();
            Toast.success(`${item.name} atualizado.`);
        };

        // Remove item with confirmation
        window.__hospRemoveItem = (globalIndex) => {
            const item = this.items[globalIndex];
            if (!item) return;

            if (confirm(`Remover "${item.name}" da prescrição?`)) {
                this.items.splice(globalIndex, 1);
                this.refreshList();
                Toast.info(`${item.name} removido.`);
            }
        };

        // Move item up/down within same category
        window.__hospMoveItem = (globalIndex, direction) => {
            const targetIndex = globalIndex + direction;
            if (targetIndex < 0 || targetIndex >= this.items.length) return;

            // Only swap within same category
            if (this.items[globalIndex].category !== this.items[targetIndex].category) return;

            [this.items[globalIndex], this.items[targetIndex]] = [this.items[targetIndex], this.items[globalIndex]];
            this.refreshList();
        };

        // Drag & Drop
        window.__hospDragStart = (event, globalIndex) => {
            this._dragIndex = globalIndex;
            event.dataTransfer.effectAllowed = 'move';
            event.dataTransfer.setData('text/plain', globalIndex);
            event.target.style.opacity = '0.4';
        };

        window.__hospDragOver = (event) => {
            event.preventDefault();
            event.dataTransfer.dropEffect = 'move';
        };

        window.__hospDrop = (event, dropIndex) => {
            event.preventDefault();
            const dragIndex = this._dragIndex;
            if (dragIndex < 0 || dragIndex === dropIndex) return;

            // Only allow dropping within same category
            if (this.items[dragIndex]?.category !== this.items[dropIndex]?.category) {
                Toast.error('Arraste apenas dentro da mesma categoria.');
                return;
            }

            const [moved] = this.items.splice(dragIndex, 1);
            this.items.splice(dropIndex > dragIndex ? dropIndex - 1 : dropIndex, 0, moved);
            this._dragIndex = -1;
            this.refreshList();
        };
    }

    // ── Collect form data from inline fields ──────────────────────────
    _collectFormData(categoryId) {
        const cat = HospitalPrescriptionView.CATEGORIES.find(c => c.id === categoryId);
        if (!cat) return null;

        const name = this.container.querySelector(`#field-name-${categoryId}`)?.value?.trim();
        if (!name) { Toast.error('Informe a descrição do item.'); return null; }

        const isSimple = cat.simple;
        let dose = '', via = '', freq = '', diluent = '', speed = '';

        if (!isSimple) {
            dose = this.container.querySelector(`#field-dose-${categoryId}`)?.value?.trim() || '';
            via = this.container.querySelector(`#field-via-${categoryId}`)?.value || '';
            freq = this.container.querySelector(`#field-freq-${categoryId}`)?.value || '';
            diluent = this.container.querySelector(`#field-diluent-${categoryId}`)?.value?.trim() || '';
            speed = this.container.querySelector(`#field-speed-${categoryId}`)?.value?.trim() || '';

            if (!dose) { Toast.error('Informe a dose/volume.'); return null; }
        }

        const freqLabels = {
            'continua': 'Contínua', 'dose-unica': 'Dose Única', 'sos': 'SOS',
            '4/4h': '4/4h', '6/6h': '6/6h', '8/8h': '8/8h', '12/12h': '12/12h', '24/24h': '24/24h'
        };

        const obs = this.container.querySelector(`#field-obs-${categoryId}`)?.value?.trim() || '';

        return {
            category: categoryId,
            name, dose, via,
            frequency: freqLabels[freq] || freq,
            diluent, speed,
            observation: obs,
            schedule: [],
            administered: false
        };
    }

    // ── Cleanup global functions ──────────────────────────────────────
    cleanupGlobalFunctions() {
        const fns = ['__hospShowForm', '__hospHideForm', '__hospConfirmAdd', '__hospConfirmEdit',
            '__hospRemoveItem', '__hospEditItem', '__hospMoveItem',
            '__hospDragStart', '__hospDragOver', '__hospDrop'];
        fns.forEach(fn => delete window[fn]);
    }

    // ── Bind core events ──────────────────────────────────────────────
    bindEvents() {
        const close = () => {
            this.cleanupGlobalFunctions();
            document.removeEventListener('keydown', this._escHandler);
            this.container.remove();
        };

        this.container.querySelector('#btn-close-hosp-presc').onclick = close;
        this.container.querySelector('#btn-cancel-hosp-presc').onclick = close;
        this.container.querySelector('#hosp-presc-modal-overlay').onclick = (e) => {
            if (e.target.id === 'hosp-presc-modal-overlay') close();
        };

        this._escHandler = (e) => { if (e.key === 'Escape') close(); };
        document.addEventListener('keydown', this._escHandler);

        this.container.querySelector('#btn-save-hosp-presc').onclick = () => this.handleSave(false);
        this.container.querySelector('#btn-save-print-hosp-presc').onclick = () => this.handleSave(true);

        // Reset opacity on dragend (global listener)
        this.container.addEventListener('dragend', (e) => {
            e.target.style.opacity = '1';
        });
    }

    // ── Refresh all category lists ────────────────────────────────────
    refreshList() {
        const categories = HospitalPrescriptionView.CATEGORIES;
        let totalCount = 0;

        categories.forEach(cat => {
            const listEl = this.container.querySelector(`#list-${cat.id}`);
            const countEl = this.container.querySelector(`#count-${cat.id}`);
            if (!listEl) return;

            const catItems = this.items.filter(it => it.category === cat.id);
            totalCount += catItems.length;

            if (catItems.length === 0) {
                listEl.innerHTML = `<div class="text-center text-[11px] text-slate-300 italic py-4 px-5">Nenhum item nesta categoria</div>`;
            } else {
                let seq = 1;
                listEl.innerHTML = catItems.map(item => {
                    const globalIdx = this.items.indexOf(item);
                    return HospitalPrescriptionView.renderItemRow(item, globalIdx, seq++);
                }).join('');
            }

            if (countEl) countEl.textContent = catItems.length;
        });

        const totalEl = this.container.querySelector('#hosp-presc-total-count');
        if (totalEl) totalEl.textContent = `${totalCount} ${totalCount === 1 ? 'item' : 'itens'}`;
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

        if (andPrint) this.printPrescription(prescription);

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