// src/ui/HospitalPrescriptionModal.js
// Modal controller for hospital prescriptions — Contextual Interface v2
// Features: Drag & drop, edit inline, reorder, delete with confirmation, global function cleanup

import { getInstitutionData } from '../services/prescriptionService.js';
import { HospitalPrescriptionView } from './HospitalPrescriptionView.js';
import { Toast } from './toast.js';
import { db } from '../config/firebase.js';
import { collection, query, where, getDocs, limit, doc, getDoc } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js";
import { getActiveCatalogRef } from '../services/catalogResolver.js';
import { getPrescriptionItemBadgeHtml, createStandardizedAlertHtml, getSourceBadgeHtml, createJustificationModalHtml } from '../modules/prescriptionModule.js';
import { searchMedications, loadInstitutionalStandardizedIds, loadActiveCatalog } from '../services/medicationSearchService.js';
import { formatMedicalName } from '../modules/catalogModule.js';
import { formatBrandName } from '../utils/medicalName.js';
import { genericizeResults } from '../utils/genericSearch.js';
import { HospOrderForm, newOrder, orderFromItem } from './HospOrderForm.js';
import { recalcItemsForPatient } from '../utils/hospOrder.js';
import { HospOrderChips } from './HospOrderChips.js';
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
        // Cache para busca multi-fonte (carregados no init)
        this._institutionalIds = new Map();
    }

    async init() {
        try {
            const institutionId = window.state?.establishmentId ?? null;
            const [instData] = await Promise.all([
                getInstitutionData(this.userId).catch(() => null),
            ]);
            if (instData) this.institutionData = instData;

            // Pré-carrega IDs padronizados em background
            loadInstitutionalStandardizedIds(institutionId)
                .then(ids => { this._institutionalIds = ids; })
                .catch(() => {});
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
            const h = this.container.querySelector('#hosp-presc-height');
            if (h && editPrescription.height) h.value = editPrescription.height;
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
            formArea.classList.remove('hidden');
            if (this._isOrderCategory(categoryId)) { this._openOrderForm(categoryId, formArea, newOrder(), false); return; }
            formArea.innerHTML = HospitalPrescriptionView.getInsertFormHTML(categoryId);

            setTimeout(() => {
                const inputEl = this.container.querySelector(`#field-name-${categoryId}`);
                if (inputEl) inputEl.focus();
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
            formArea.classList.remove('hidden');
            if (this._isOrderCategory(categoryId)) { this._openOrderForm(categoryId, formArea, orderFromItem(item), true, item); return; }
            formArea.innerHTML = HospitalPrescriptionView.getInsertFormHTML(categoryId, item);

            setTimeout(() => {
                const inputEl = this.container.querySelector(`#field-name-${categoryId}`);
                if (inputEl) inputEl.focus();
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
        window.__hospRemoveItem = async (globalIndex) => {
            const item = this.items[globalIndex];
            if (!item) return;

            const isConfirmed = await RegexUI.danger('Remover Item', `Remover "${item.name}" da prescrição?`, { confirmText: 'Sim, remover' });
            if (isConfirmed) {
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

    _ageYears() {
        const b = this.patientData?.birthdate;
        if (!b) return null;
        const d = new Date(b);
        if (Number.isNaN(d.getTime())) return null;
        return (Date.now() - d.getTime()) / (365.25 * 24 * 3600 * 1000);
    }

    // ── Formulário linear em caixas (medicamentos e hidratação) ───────
    _isOrderCategory(categoryId) {
        return HospitalPrescriptionView.CATEGORIES.find(c => c.id === categoryId)?.simple === false;
    }

    /** Modo da prescrição hospitalar escolhido pelo usuário: 'caixas' (padrão) ou 'chips'. */
    _orderMode() {
        try { return localStorage.getItem('hospOrderMode') === 'chips' ? 'chips' : 'caixas'; } catch { return 'caixas'; }
    }

    _openOrderForm(categoryId, formArea, order, isEdit, original = null) {
        const mode = this._orderMode();
        const modeBtn = (m, label) => `<button type="button" data-hosp-mode="${m}" class="px-3 py-1 text-[11px] font-bold rounded-md ${mode === m ? 'bg-emerald-500 text-white' : 'bg-white text-slate-600 border border-slate-200'}">${label}</button>`;
        formArea.innerHTML = `<div class="flex items-center gap-2 mt-3"><span class="text-[10px] font-black uppercase tracking-wider text-slate-400">Modo</span>${modeBtn('caixas', 'Caixas')}${modeBtn('chips', 'Chips')}</div><div data-hosp-form></div>`;
        const Form = mode === 'chips' ? HospOrderChips : HospOrderForm;
        const form = new Form({
            root: formArea.querySelector('[data-hosp-form]'),
            order,
            isEdit,
            getPatient: () => ({
                weightKg: this.container.querySelector('#hosp-presc-weight')?.value,
                heightCm: this.container.querySelector('#hosp-presc-height')?.value,
                ageYears: this._ageYears(),
            }),
            attachAutocomplete: (inputEl, resultsEl, onPick) => this._setupMedicationAutocomplete(categoryId, inputEl, resultsEl, onPick),
            onCancel: () => window.__hospHideForm(categoryId),
            onSubmit: ({ fields, meta }) => {
                const item = {
                    category: categoryId,
                    ...fields,
                    is_special_request: meta.special,
                    is_high_alert: meta.highAlert,
                    lista_344: meta.lista,
                    justification: meta.justification || original?.justification || null,
                    schedule: original?.schedule || [],
                    administered: original?.administered || false,
                };
                if (isEdit && this._editingItemIndex >= 0) this.items[this._editingItemIndex] = item;
                else this.items.push(item);
                this._editingItemIndex = -1;
                window.__hospHideForm(categoryId);
                this.refreshList();
                Toast.success(`${item.name} ${isEdit ? 'atualizado' : 'adicionado'}.`);
            },
        });
        // Trocar de modo mantém o que já foi preenchido (as duas telas editam a mesma ordem)
        formArea.querySelectorAll('[data-hosp-mode]').forEach((b) => {
            b.onclick = () => {
                try { localStorage.setItem('hospOrderMode', b.dataset.hospMode); } catch { /* sem armazenamento: vale só agora */ }
                if (b.dataset.hospMode !== mode) this._openOrderForm(categoryId, formArea, form.order, isEdit, original);
            };
        });
        form.render();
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
        const isSpecialStr = this.container.querySelector(`#field-special-${categoryId}`)?.value;
        const isSpecial = isSpecialStr === 'true';

        const isHighAlert = this.container.querySelector(`#field-high-alert-${categoryId}`)?.value === 'true';
        const lista344   = this.container.querySelector(`#field-lista-344-${categoryId}`)?.value || null;

        return {
            category: categoryId,
            name, dose, via,
            frequency: freqLabels[freq] || freq,
            diluent, speed,
            observation: obs,
            is_special_request: isSpecial,
            is_high_alert: isHighAlert,
            lista_344: lista344 || null,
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

    // ── Contextual Medication Autocomplete (Hospitalar) ─────────────────
    // Por defeito: apenas padronizados da instituição.
    // Modo excepcional: inclui catálogo global com justificativa obrigatória.
    _setupMedicationAutocomplete(categoryId, inputEl, resultsContainer, onPick) {
        let timeout = null;
        let exceptionalMode = false; // activado por botão quando não há padronizados

        const triggerSearch = (term) => {
            if (timeout) clearTimeout(timeout);
            timeout = setTimeout(async () => {
                resultsContainer.innerHTML = `<div class="p-3 text-xs text-slate-400 flex items-center gap-2"><i data-lucide="loader-2" class="w-4 h-4 animate-spin"></i> Consultando padronizados...</div>`;
                if (window.lucide) window.lucide.createIcons();
                resultsContainer.classList.remove('hidden');

                const institutionId = window.state?.establishmentId ?? null;

                try {
                    let results = await searchMedications(term, 'prescricao', {
                        userId: null,
                        institutionId,
                        includeGlobal: exceptionalMode,
                        institutionalCache: this._institutionalIds,
                    });
                    // O item prescrito é o princípio ativo/associação (apresentação distinta); a marca só serve para achá-lo
                    results = genericizeResults(results, await loadActiveCatalog());

                    // Header do modo excepcional
                    let modeHeader = '';
                    if (exceptionalMode) {
                        modeHeader = `
                        <div class="px-3 py-1.5 bg-amber-50 border-b border-amber-200 flex items-center justify-between">
                            <span class="text-[10px] font-bold text-amber-700 uppercase tracking-wider">Modo Excepcional — Catálogo Global</span>
                            <button type="button" class="btn-back-std text-[10px] text-slate-500 hover:text-slate-700 underline">
                                &#8592; Voltar para Padronizados
                            </button>
                        </div>`;
                    }

                    if (results.length === 0 && !exceptionalMode) {
                        // Sem resultados nos padronizados — oferecer visão excepcional
                        resultsContainer.innerHTML = `
                            <div class="p-3 space-y-2">
                                <p class="text-xs text-slate-500">Nenhum item padronizado encontrado.</p>
                                <button type="button" class="btn-exceptional text-xs font-bold text-amber-700 bg-amber-50 border border-amber-200 px-3 py-1.5 rounded-lg w-full hover:bg-amber-100 transition flex items-center justify-center gap-2">
                                    <i data-lucide="search" class="w-3 h-3"></i>
                                    Buscar no Catálogo Global (Excepcional)
                                </button>
                                <button type="button" class="btn-use-custom text-xs font-bold text-emerald-600 bg-emerald-50 px-3 py-1.5 rounded-lg w-full hover:bg-emerald-100 transition">
                                    Usar texto digitado
                                </button>
                            </div>`;
                        if (window.lucide) window.lucide.createIcons();
                        resultsContainer.querySelector('.btn-exceptional').onclick = () => {
                            exceptionalMode = true;
                            triggerSearch(inputEl.value.trim().toLowerCase());
                        };
                        resultsContainer.querySelector('.btn-use-custom').onclick = () => {
                            resultsContainer.classList.add('hidden');
                            const specHidden = this.container.querySelector(`#field-special-${categoryId}`);
                            if (specHidden) specHidden.value = "true";
                        };
                        return;
                    }

                    if (results.length === 0 && exceptionalMode) {
                        resultsContainer.innerHTML = modeHeader + `
                            <div class="p-3 text-xs text-slate-500">Nenhum resultado encontrado no catálogo global.</div>`;
                        if (window.lucide) window.lucide.createIcons();
                        resultsContainer.querySelector('.btn-back-std')?.addEventListener('click', () => {
                            exceptionalMode = false;
                            triggerSearch(inputEl.value.trim().toLowerCase());
                        });
                        return;
                    }

                    // Agrupa por substância para facilitar identificação clínica
                    const grouped = {};
                    results.forEach(({ source, data: v, id }) => {
                        const substanceKey = (v.name || '').toUpperCase();
                        if (!grouped[substanceKey]) grouped[substanceKey] = { substance: substanceKey, variants: [] };
                        grouped[substanceKey].variants.push({ source, id, data: v });
                    });

                    let html = modeHeader;
                    Object.values(grouped).forEach(g => {
                        html += `<div class="bg-slate-50 px-3 py-1.5 border-b border-slate-100 text-[10px] font-black tracking-widest text-slate-400 uppercase sticky top-0 backdrop-blur-sm bg-slate-50/90">${g.substance}</div>`;

                        g.variants.forEach(({ source, id, data: v }) => {
                            const sourceBadge = getSourceBadgeHtml(source);
                            const highAlert = v.is_high_alert
                                ? `<span class="bg-rose-100 text-rose-700 px-1 py-0.5 rounded text-[9px] font-bold ml-1">ALTO RISCO</span>`
                                : '';
                            const tradeDisplay = v.trade_name ? formatBrandName(v.trade_name) : formatMedicalName(v.name || '');
                            const nProdutos = v.generic_count > 1 ? `${v.generic_count} produtos` : '';
                            const isExceptional = source === 'global_exceptional';

                            html += `
                            <div class="p-3 border-b border-slate-50 hover:bg-emerald-50 cursor-pointer transition flex flex-col gap-1 med-option ${isExceptional ? 'hover:bg-amber-50' : ''}"
                                 data-name="${tradeDisplay}" data-dose="${v.concentration || ''} ${v.form || ''}"
                                 data-special="${isExceptional}" data-source="${source}" data-id="${id}"
                                 data-high-alert="${v.is_high_alert ? 'true' : 'false'}"
                                 data-lista-344="${v.lista_344 || ''}">
                                <div class="flex items-center justify-between">
                                    <strong class="text-xs text-slate-700">${tradeDisplay}</strong>
                                    <div class="flex items-center gap-1">${highAlert}${sourceBadge}</div>
                                </div>
                                <div class="text-[10px] text-slate-500 flex justify-between">
                                    <span>${v.concentration || ''} ${v.form || ''} ${v.unit_volume ? '(' + v.unit_volume + ')' : ''}</span>
                                    <span>${nProdutos || v.default_manufacturer || ''}</span>
                                </div>
                            </div>`;
                        });
                    });

                    resultsContainer.innerHTML = html;
                    if (window.lucide) window.lucide.createIcons();

                    // Voltar para padronizados
                    resultsContainer.querySelector('.btn-back-std')?.addEventListener('click', () => {
                        exceptionalMode = false;
                        triggerSearch(inputEl.value.trim().toLowerCase());
                    });

                    // Bind clicks nas opções
                    resultsContainer.querySelectorAll('.med-option').forEach(el => {
                        el.onclick = () => {
                            if (el.dataset.source === 'global_exceptional') {
                                // Requer justificativa clínica antes de aceitar
                                this._showJustificationModal(el, categoryId, inputEl, resultsContainer, onPick);
                            } else {
                                this._selectMedOption(el, categoryId, inputEl, resultsContainer, onPick);
                            }
                        };
                    });

                } catch (err) {
                    console.error('Erro na busca de medicamentos:', err);
                    resultsContainer.innerHTML = `<div class="p-3 text-xs text-red-500">Erro na consulta: ${err.message}</div>`;
                }
            }, 600);
        };

        inputEl.addEventListener('input', (e) => {
            const term = e.target.value.trim().toLowerCase();
            // Mínimo dinâmico: 6 dígitos para EAN/ANVISA, 3 chars para texto
            const minLen = /^\d+$/.test(term) ? 6 : 3;
            if (term.length < minLen) {
                resultsContainer.classList.add('hidden');
                resultsContainer.innerHTML = '';
                return;
            }
            triggerSearch(term);
        });

        // Hide when clicking outside
        document.addEventListener('click', (e) => {
            if (!inputEl.contains(e.target) && !resultsContainer.contains(e.target)) {
                resultsContainer.classList.add('hidden');
            }
        });
    }

    // ── Seleciona opção padronizada diretamente ──────────────────────────
    _pickPayload(el, justification = null) {
        return {
            name: el.dataset.name, dose: el.dataset.dose,
            special: el.dataset.special === 'true', highAlert: el.dataset.highAlert === 'true',
            lista: el.dataset.lista344 || null, justification,
        };
    }

    _selectMedOption(el, categoryId, inputEl, resultsContainer, onPick) {
        if (onPick) { onPick(this._pickPayload(el)); resultsContainer.classList.add('hidden'); return; }
        inputEl.value = el.dataset.name;
        const doseInput = this.container.querySelector(`#field-dose-${categoryId}`);
        if (doseInput && !doseInput.value) doseInput.value = el.dataset.dose;

        const specHidden = this.container.querySelector(`#field-special-${categoryId}`);
        if (specHidden) specHidden.value = el.dataset.special === "true" ? "true" : "false";

        // Persistir flags clínicas para cálculo de pharmacy_status
        this._setHidden(categoryId, 'high-alert', el.dataset.highAlert || 'false');
        this._setHidden(categoryId, 'lista-344',  el.dataset.lista344 || '');

        resultsContainer.classList.add('hidden');
    }

    _setHidden(categoryId, key, value) {
        const id = `field-${key}-${categoryId}`;
        let el = this.container.querySelector(`#${id}`);
        if (!el) {
            el = document.createElement('input');
            el.type = 'hidden';
            el.id = id;
            const form = this.container.querySelector(`#insert-form-${categoryId}`);
            if (form) form.appendChild(el);
        }
        el.value = value;
    }

    // ── Modal de justificativa clínica para prescrição excepcional ───────
    _showJustificationModal(el, categoryId, inputEl, resultsContainer, onPick) {
        const itemName = el.dataset.name;

        // Remove justificativa anterior se existir
        const existingJust = this.container.querySelector('.exceptional-justification-block');
        if (existingJust) existingJust.remove();

        // Insere bloco de justificativa acima do campo de nome
        const nameWrapper = inputEl.closest('.relative, [class*="mb-"], [class*="mt-"]') || inputEl.parentElement;
        const justBlock = document.createElement('div');
        justBlock.className = 'exceptional-justification-block';
        justBlock.innerHTML = createJustificationModalHtml(itemName);
        nameWrapper.insertAdjacentElement('beforebegin', justBlock);
        if (window.lucide) window.lucide.createIcons();

        resultsContainer.classList.add('hidden');

        // Confirmar
        justBlock.querySelector('#btn-confirm-exceptional').onclick = () => {
            const justText = justBlock.querySelector('#exceptional-justification')?.value?.trim();
            const confirmed = justBlock.querySelector('#chk-exceptional-confirm')?.checked;

            if (!justText) {
                Toast.error('Por favor, descreva a justificativa clínica.');
                return;
            }
            if (!confirmed) {
                Toast.error('Confirme que se trata de prescrição excepcional.');
                return;
            }

            if (onPick) {
                onPick(this._pickPayload(el, justText));
                justBlock.remove();
                Toast.info('Prescrição excepcional confirmada com justificativa.', 4000);
                return;
            }
            // Preenche campo e marca como especial
            inputEl.value = itemName;
            const doseInput = this.container.querySelector(`#field-dose-${categoryId}`);
            if (doseInput && !doseInput.value) doseInput.value = el.dataset.dose;

            const specHidden = this.container.querySelector(`#field-special-${categoryId}`);
            if (specHidden) specHidden.value = "true";

            // Armazena justificativa num campo oculto para inclusão na prescrição
            let justHidden = this.container.querySelector(`#field-justification-${categoryId}`);
            if (!justHidden) {
                justHidden = document.createElement('input');
                justHidden.type = 'hidden';
                justHidden.id = `field-justification-${categoryId}`;
                nameWrapper.appendChild(justHidden);
            }
            justHidden.value = justText;

            justBlock.remove();
            Toast.info('Prescrição excepcional confirmada com justificativa.', 4000);
        };

        // Cancelar
        justBlock.querySelector('#btn-cancel-exceptional').onclick = () => {
            justBlock.remove();
        };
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

        this.container.querySelector('#btn-hosp-recalc').onclick = () => this.recalcDoses();
        this.container.querySelector('#btn-hosp-clear').onclick = () => this.clearPrescription();
        this.container.querySelector('#btn-save-hosp-presc').onclick = () => this.handleSave(false);
        this.container.querySelector('#btn-save-print-hosp-presc').onclick = () => this.handleSave(true);

        // Reset opacity on dragend (global listener)
        this.container.addEventListener('dragend', (e) => {
            e.target.style.opacity = '1';
        });
    }

    /** Esvazia a prescrição em montagem; dados do paciente ficam. Pede confirmação. */
    clearPrescription() {
        if (!this.items.length) return Toast.info('A prescrição já está vazia.');
        const n = this.items.length;
        if (!confirm(`Limpar a prescrição? Os ${n} ${n === 1 ? 'item será removido' : 'itens serão removidos'}. Os dados do paciente continuam. Não dá para desfazer.`)) return;
        this.items = [];
        this.refreshList();
        Toast.success('Prescrição limpa.');
    }

    /** Refaz as doses por kg/m² com o peso e a altura atuais; mostra o antes e depois e só aplica se a pessoa confirmar. */
    recalcDoses() {
        const patient = {
            weightKg: this.container.querySelector('#hosp-presc-weight')?.value,
            heightCm: this.container.querySelector('#hosp-presc-height')?.value,
            ageYears: this._ageYears(),
        };
        const r = recalcItemsForPatient(this.items, patient);
        if (!r.changes.length && !r.skipped.length) {
            return Toast.info(r.unchanged ? 'As doses já estão corretas para este peso.' : 'Nenhum item tem dose por kg ou por m² para recalcular.');
        }
        const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
        const li = (html) => `<li class="py-1 border-b border-slate-100 text-xs">${html}</li>`;
        const overlay = document.createElement('div');
        overlay.className = 'fixed inset-0 z-[10000] flex items-center justify-center bg-black/40 p-4';
        overlay.innerHTML = `<div class="bg-white rounded-xl shadow-xl max-w-lg w-full max-h-[80vh] flex flex-col">
            <div class="px-5 py-3 border-b border-slate-100 font-bold text-slate-700">Recalcular doses com peso ${esc(patient.weightKg || '--')} kg</div>
            <div class="px-5 py-3 overflow-y-auto text-slate-700">
                ${r.changes.length ? `<div class="text-[11px] font-bold uppercase text-slate-400 mb-1">Vão mudar</div><ul>${r.changes.map((c) => li(`<b>${esc(c.name)}</b>: ${esc(c.before)} → <b class="text-emerald-700">${esc(c.after)}</b>`)).join('')}</ul>` : ''}
                ${r.alerts.length ? `<div class="text-[11px] font-bold uppercase text-amber-600 mt-3 mb-1">Confira</div><ul>${r.alerts.map((a) => li(`⚠️ <b>${esc(a.name)}</b>: ${esc(a.message)}`)).join('')}</ul>` : ''}
                ${r.skipped.length ? `<div class="text-[11px] font-bold uppercase text-red-500 mt-3 mb-1">Não recalculados</div><ul>${r.skipped.map((s) => li(`<b>${esc(s.name)}</b>: ${esc(s.reason)}`)).join('')}</ul>` : ''}
            </div>
            <div class="px-5 py-3 border-t border-slate-100 flex justify-end gap-2">
                <button type="button" data-act="cancel" class="px-4 py-2 rounded-lg text-xs font-bold text-slate-500 hover:bg-slate-100">${r.changes.length ? 'Cancelar' : 'Fechar'}</button>
                ${r.changes.length ? '<button type="button" data-act="apply" class="px-4 py-2 rounded-lg text-xs font-bold bg-emerald-500 text-white hover:bg-emerald-600">Aplicar novas doses</button>' : ''}
            </div></div>`;
        overlay.onclick = (e) => {
            const act = e.target.closest('[data-act]')?.dataset.act;
            if (e.target === overlay || act === 'cancel') return overlay.remove();
            if (act === 'apply') {
                this.items = r.items;
                this.refreshList();
                overlay.remove();
                Toast.success(`${r.changes.length} ${r.changes.length === 1 ? 'dose recalculada' : 'doses recalculadas'}.`);
            }
        };
        this.container.appendChild(overlay);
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
        const height = this.container.querySelector('#hosp-presc-height')?.value || '';
        const bed = this.container.querySelector('#hosp-presc-bed')?.value?.trim() || '';
        const instructions = this.container.querySelector('#hosp-presc-instructions')?.value?.trim() || '';

        const prescription = {
            items: this.items.map(it => ({ ...it })),
            weight, height, bed, instructions,
            createdAt: new Date().toISOString(),
            patient: {
                name: this.patientData?.name || '',
                birthdate: this.patientData?.birthdate || '',
                age: this.calculateDisplayAge(this.patientData?.birthdate),
                gender: this.patientData?.gender || '',
                cpf: this.patientData?.cpf || '',
                cns: this.patientData?.cns || '',
                address: this.patientData?.address || ''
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
        const config = window.state?.config || this.institutionData;
        const printHTML = HospitalPrescriptionView.getPrintHTML(prescription, config, window.state?.user || {});
        import('./PrintUtils.js').then(({ PrintUtils }) => PrintUtils.openPrintWindow(printHTML));
    }
}