// src/ui/CertificateModal.js

import { db } from '../config/firebase.js';
import { collection, getDocs, doc, setDoc, updateDoc, deleteDoc } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js";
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
        this.isManuallyEdited = false;
        this.isPreviewMode = false;
    }

    async open(patientData, isViewOnly = false) {
        this.patientData = patientData;
        this.isManuallyEdited = false;
        this.isPreviewMode = false;
        this._isViewOnly = isViewOnly;

        const html = CertificateView.getModalHTML(patientData);
        this.container = document.createElement('div');
        this.container.innerHTML = html;
        document.body.appendChild(this.container);

        this.bindEvents();
        this.generateDefaultText();

        try {
            const data = await getInstitutionData(this.userId);
            if (data) this.institutionData = data;
        } catch (e) { console.error("Erro dados instituição:", e); }

        if (isViewOnly) {
            // 1. Badge no título
            const titleEl = this.container.querySelector('h2, h3, [class*="modal-title"]');
            if (titleEl) {
                titleEl.innerHTML += ` <span class="ml-2 text-xs font-bold bg-blue-100 text-blue-700 border border-blue-300 px-2 py-0.5 rounded-full">[VISUALIZAÇÃO]</span>`;
            }
            // 2. Desabilita todos os campos
            this.container.querySelectorAll('input, select, textarea').forEach(el => {
                el.disabled = true;
                el.classList.add('opacity-60', 'cursor-not-allowed');
            });
            // 3. Oculta botões de ação
            ['btn-save-cert', 'btn-add-cert', 'btn-save-template-cert', 'cert-save-btn'].forEach(id => {
                const el = this.container.querySelector(`#${id}, .${id}`);
                if (el) el.classList.add('hidden');
            });
            return; // Não carrega templates no modo visualização
        }

        this.loadTemplates();
    }

    generateDefaultText() {
        if (this.isManuallyEdited) return;
        const textArea = document.getElementById('cert-final-text');
        if (!textArea) return;
        const text = `ATESTO PARA FINS DE JUSTIFICATIVA DE FALTA QUE @{Nome do paciente} NECESSITA DE @{Dias de afastamento} DE AFASTAMENTO DE SUAS ATIVIDADES LABORAIS/ EDUCACIONAIS POR MOTIVO DE DOENÇA A CONTAR DO DIA @{Dia de início do afastamento}.`;
        textArea.value = text;
        this.updatePreviewIfActive();
    }

    calculateDisplayAge(dateString) {
        if (!dateString) return '___';
        const today = new Date();
        const birth = new Date(dateString);
        let age = today.getFullYear() - birth.getFullYear();
        if (today.getMonth() < birth.getMonth() || (today.getMonth() === birth.getMonth() && today.getDate() < birth.getDate())) {
            age--;
        }
        return age + " anos";
    }

    getRenderedText(rawText) {
        const cid = document.getElementById('cert-cid').value.trim();
        const daysInput = document.getElementById('cert-days').value;
        const dateInput = document.getElementById('cert-start-date').value;
        const companionInput = document.getElementById('cert-companion') ? document.getElementById('cert-companion').value.trim() : '';

        const patientName = this.patientData.name ? this.patientData.name.toUpperCase() : '__________________';
        const patientAge = this.patientData.birthdate ? this.calculateDisplayAge(this.patientData.birthdate) : '____ anos';

        // Formata: "01 DIA" ou "02 DIAS"
        let days = '____ DIAS';
        if (daysInput) {
            const dInt = parseInt(daysInput, 10);
            days = dInt === 1 ? `${daysInput} DIA` : `${daysInput} DIAS`;
        }

        let formattedDate = '____/____/______';
        if (dateInput) {
            const parts = dateInput.split('-');
            if (parts.length === 3) formattedDate = `${parts[2]}/${parts[1]}/${parts[0]}`;
        }

        const finalCompanion = companionInput || '_____________________________________';

        let text = rawText;
        text = text.replace(/@\{Nome do paciente\}/gi, patientName);
        text = text.replace(/@\{Idade\}/gi, patientAge);
        text = text.replace(/@\{CPF\}/gi, this.patientData.cpf || '__________________');
        text = text.replace(/@\{CNS\}/gi, this.patientData.cns || '__________________');
        text = text.replace(/@\{Dias de afastamento\}/gi, days);
        text = text.replace(/@\{Dia de início do afastamento\}/gi, formattedDate);
        text = text.replace(/@\{CID10\}/gi, cid || '______');
        text = text.replace(/@\{Nome do Acompanhante\}/gi, finalCompanion.toUpperCase());

        return text;
    }

    updatePreviewIfActive() {
        if (this.isPreviewMode) {
            const textArea = this.container.querySelector('#cert-final-text');
            const previewBox = this.container.querySelector('#cert-preview-box');
            previewBox.innerHTML = this.getRenderedText(textArea.value).replace(/\n/g, '<br/>');
        }
    }

    bindEvents() {
        const close = () => this.container.remove();
        this.container.querySelector('#btn-close-cert-modal').onclick = close;
        this.container.querySelector('#btn-cancel-cert').onclick = close;

        const overlay = this.container.querySelector('#cert-modal-overlay');
        overlay.onclick = (e) => { if (e.target === overlay) close(); };

        this.container.querySelector('#btn-print-cert').onclick = () => this.printCertificate();

        // SALVAR NO HISTÓRICO - AGORA ENVIA TODOS OS DADOS (DIAS, DATA, ETC)
        const btnSaveHistory = this.container.querySelector('#btn-save-cert');
        if (btnSaveHistory) {
            btnSaveHistory.onclick = () => {
                const text = document.getElementById('cert-final-text').value.trim();
                const cid = document.getElementById('cert-cid').value.trim();
                const days = document.getElementById('cert-days').value;
                const date = document.getElementById('cert-start-date').value;
                const companionEl = document.getElementById('cert-companion');
                const companion = companionEl && !companionEl.parentElement.classList.contains('hidden') ? companionEl.value.trim() : '';

                if (!text) return Toast.error("O texto do atestado não pode estar vazio.");
                if (typeof this.onSave === 'function') {
                    // Manda tudo estruturado para o main.js
                    this.onSave({ text, cid, days, date, companion });
                    close();
                } else {
                    Toast.info("Função de salvamento não configurada.");
                }
            };
        }

        const btnTogglePreview = this.container.querySelector('#btn-toggle-preview');
        const textArea = this.container.querySelector('#cert-final-text');
        const previewBox = this.container.querySelector('#cert-preview-box');
        const editorTitle = this.container.querySelector('#editor-title');

        btnTogglePreview.onclick = () => {
            this.isPreviewMode = !this.isPreviewMode;
            if (this.isPreviewMode) {
                previewBox.innerHTML = this.getRenderedText(textArea.value).replace(/\n/g, '<br/>');
                textArea.classList.add('hidden');
                previewBox.classList.remove('hidden');
                btnTogglePreview.innerHTML = `✏️ Voltar ao Editor`;
                btnTogglePreview.classList.replace('bg-blue-50', 'bg-gray-800');
                btnTogglePreview.classList.replace('text-blue-600', 'text-white');
                btnTogglePreview.classList.replace('border-blue-200', 'border-gray-800');
                if (editorTitle) {
                    editorTitle.innerText = "Pré-visualização Final (Apenas Leitura)";
                    editorTitle.classList.add('text-blue-600');
                }
            } else {
                textArea.classList.remove('hidden');
                previewBox.classList.add('hidden');
                btnTogglePreview.innerHTML = `👁️ Ver Prévia`;
                btnTogglePreview.classList.replace('bg-gray-800', 'bg-blue-50');
                btnTogglePreview.classList.replace('text-white', 'text-blue-600');
                btnTogglePreview.classList.replace('border-gray-800', 'border-blue-200');
                if (editorTitle) {
                    editorTitle.innerText = "Texto do Atestado (Editável)";
                    editorTitle.classList.remove('text-blue-600');
                }
            }
        };

        textArea.addEventListener('input', () => { this.isManuallyEdited = true; });

        // --- LÓGICA DO STEPPER (BOTÕES - E + COM ZERO À ESQUERDA) ---
        const inputDays = this.container.querySelector('#cert-days');
        const btnDec = this.container.querySelector('#btn-dec-days');
        const btnInc = this.container.querySelector('#btn-inc-days');

        const updateDays = (delta) => {
            let current = parseInt(inputDays.value, 10);
            if (isNaN(current)) current = 0;
            let newVal = current + delta;
            if (newVal < 0) newVal = 0; // Impede números negativos

            // Transforma em texto e preenche com '0' à esquerda se tiver apenas 1 dígito
            inputDays.value = String(newVal).padStart(2, '0');

            this.updatePreviewIfActive();
            if (!this.isManuallyEdited) this.generateDefaultText();
        };

        btnDec.onclick = () => updateDays(-1);
        btnInc.onclick = () => updateDays(1);

        // --- LÓGICA DO BOTÃO AMANHÃ (CORRIGIDO) ---
        this.container.querySelector('#btn-cert-tomorrow').onclick = () => {
            const tomorrow = new Date();
            tomorrow.setDate(tomorrow.getDate() + 1);
            const dateEl = this.container.querySelector('#cert-start-date');
            dateEl.value = tomorrow.toISOString().split('T')[0];

            this.updatePreviewIfActive();
            if (!this.isManuallyEdited) this.generateDefaultText();
        };

        this.container.querySelector('#cert-start-date').addEventListener('change', () => {
            this.updatePreviewIfActive();
            if (!this.isManuallyEdited) this.generateDefaultText();
        });

        this.setupVariablesMenu(textArea);

        // --- LÓGICA DO ACOMPANHANTE ---
        const btnCompanion = this.container.querySelector('#btn-toggle-companion');
        const companionContainer = this.container.querySelector('#companion-container');
        const iconCompanion = this.container.querySelector('#companion-toggle-icon');
        const companionEl = this.container.querySelector('#cert-companion');

        if (btnCompanion) {
            btnCompanion.onclick = () => {
                if (companionContainer.classList.contains('hidden')) {
                    companionContainer.classList.remove('hidden');
                    iconCompanion.innerText = '➖';
                    companionEl.focus();
                } else {
                    companionContainer.classList.add('hidden');
                    iconCompanion.innerText = '➕';
                    companionEl.value = '';
                }
                this.updatePreviewIfActive();
            };
            companionEl.addEventListener('input', () => this.updatePreviewIfActive());
        }

        const btnCid = this.container.querySelector('#btn-toggle-cid');
        const cidContainer = this.container.querySelector('#cid-container');
        const iconCid = this.container.querySelector('#cid-toggle-icon');
        const cidEl = this.container.querySelector('#cert-cid');

        btnCid.onclick = () => {
            if (cidContainer.classList.contains('hidden')) {
                cidContainer.classList.remove('hidden');
                iconCid.innerText = '➖';
                cidEl.focus();
            } else {
                cidContainer.classList.add('hidden');
                iconCid.innerText = '➕';
                cidEl.value = '';
            }
            this.updatePreviewIfActive();
        };
        cidEl.addEventListener('input', () => this.updatePreviewIfActive());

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

        this.container.querySelector('#btn-manage-cert-templates').onclick = () => this.openTemplateManager();

        this.container.querySelector('#btn-save-cert-template').onclick = () => this.handleSaveTemplate();

        this.container.querySelector('#cert-template-list-container').addEventListener('click', (e) => {
            const row = e.target.closest('.template-row');
            if (!row) return;

            const templateId = row.dataset.id;
            const t = this.templates.find(temp => temp.id === templateId);
            if (!t) return;

            textArea.value = t.text || '';
            this.isManuallyEdited = true;
            this.updatePreviewIfActive();
            Toast.success("Modelo aplicado!");
            closeSidebar();
        });
    }

    setupVariablesMenu(textarea) {
        const vars = [
            '@{Nome do paciente}', '@{Idade}', '@{CPF}', '@{CNS}',
            '@{Dias de afastamento}', '@{Dia de início do afastamento}',
            '@{Nome do Acompanhante}', '@{CID10}'
        ];

        let menu = document.createElement('div');
        menu.id = 'vars-dropdown';
        menu.className = 'absolute z-[100] bg-white border border-gray-200 rounded-lg shadow-2xl hidden flex-col max-h-48 overflow-y-auto text-sm min-w-[220px] custom-scrollbar';
        textarea.parentElement.appendChild(menu);

        textarea.addEventListener('input', () => {
            const val = textarea.value;
            const cursorPos = textarea.selectionStart;
            const textBeforeCursor = val.substring(0, cursorPos);
            const match = textBeforeCursor.match(/@([a-zA-Z0-9_ çãáéíóú]*)$/);

            if (match) {
                const searchStr = match[0].toLowerCase();
                const filtered = vars.filter(v => v.replace(/[{}]/g, '').toLowerCase().includes(searchStr));

                if (filtered.length > 0) {
                    const coords = this.getCaretCoordinates(textarea, cursorPos);
                    menu.style.left = `${coords.left}px`;
                    menu.style.top = `${Math.min(coords.top + 25, textarea.offsetHeight - 50)}px`;

                    menu.classList.remove('hidden');
                    menu.classList.add('flex');

                    menu.innerHTML = filtered.map(v => `
                        <div class="p-2.5 hover:bg-blue-50 cursor-pointer border-b last:border-0 truncate transition flex items-center gap-2" data-val="${v}">
                            <span class="bg-blue-100 text-blue-700 text-[10px] font-bold px-1.5 py-0.5 rounded">V</span>
                            <span class="font-medium text-gray-700">${v}</span>
                        </div>
                    `).join('');

                    menu.querySelectorAll('div').forEach(item => {
                        item.onmousedown = (ev) => {
                            ev.preventDefault();
                            const selected = item.getAttribute('data-val');
                            const replaceStart = cursorPos - match[0].length;
                            textarea.value = val.substring(0, replaceStart) + selected + val.substring(cursorPos);

                            menu.classList.add('hidden');
                            menu.classList.remove('flex');

                            textarea.focus();
                            textarea.selectionStart = textarea.selectionEnd = replaceStart + selected.length;
                            this.isManuallyEdited = true;
                            this.updatePreviewIfActive();
                        };
                    });
                } else {
                    menu.classList.add('hidden');
                    menu.classList.remove('flex');
                }
            } else {
                menu.classList.add('hidden');
                menu.classList.remove('flex');
            }
        });

        textarea.addEventListener('blur', () => {
            setTimeout(() => { menu.classList.add('hidden'); menu.classList.remove('flex'); }, 150);
        });
    }

    getCaretCoordinates(element, position) {
        const div = document.createElement('div');
        const style = div.style;
        const computed = window.getComputedStyle(element);
        style.whiteSpace = 'pre-wrap'; style.wordWrap = 'break-word'; style.position = 'absolute'; style.visibility = 'hidden';
        const properties = ['direction', 'boxSizing', 'width', 'height', 'overflowX', 'overflowY', 'borderTopWidth', 'borderRightWidth', 'borderBottomWidth', 'borderLeftWidth', 'paddingTop', 'paddingRight', 'paddingBottom', 'paddingLeft', 'fontStyle', 'fontVariant', 'fontWeight', 'fontStretch', 'fontSize', 'fontSizeAdjust', 'lineHeight', 'fontFamily', 'textAlign', 'textTransform', 'textIndent', 'textDecoration', 'letterSpacing', 'wordSpacing'];
        properties.forEach(prop => { style[prop] = computed[prop]; });
        div.textContent = element.value.substring(0, position);
        const span = document.createElement('span');
        span.textContent = element.value.substring(position) || '.';
        div.appendChild(span);
        document.body.appendChild(div);
        const coordinates = { top: span.offsetTop + parseInt(computed['borderTopWidth']), left: span.offsetLeft + parseInt(computed['borderLeftWidth']), height: parseInt(computed['lineHeight']) };
        document.body.removeChild(div);
        return coordinates;
    }

    printCertificate() {
        const rawText = document.getElementById('cert-final-text').value.trim();
        const cid = document.getElementById('cert-cid').value.trim();

        if (!rawText) return Toast.error("O texto do atestado não pode estar vazio.");

        const renderedText = this.getRenderedText(rawText);
        const globalUser = (window.state && window.state.user) ? window.state.user : { uid: this.userId };
        const globalConfig = (window.state && window.state.config) ? window.state.config : this.institutionData;
        const certData = { patientName: this.patientData.name || 'Paciente', text: renderedText, cid: cid, institution: globalConfig };

        const html = CertificateView.getPrintHTML(certData, globalConfig, globalUser);
        const printWindow = window.open('', '', 'height=800,width=1200');
        printWindow.document.write(html);
        printWindow.document.close();
        printWindow.onload = () => { setTimeout(() => { printWindow.print(); printWindow.close(); }, 500); };
    }

    async loadTemplates() {
        try {
            const templates = [];
            const safeUid = (window.state && window.state.establishmentId) ? window.state.establishmentId : this.userId;

            const promises = [
                getDocs(collection(db, 'system_cert_templates')).catch(() => null),
                getDocs(collection(db, `institutions/${safeUid}/establishment_cert_templates`)).catch(() => null),
                getDocs(collection(db, `institutions/${this.userId}/user_cert_templates`)).catch(() => null)
            ];

            const [sysSnap, estSnap, userSnap] = await Promise.all(promises);

            if (sysSnap) sysSnap.forEach(doc => templates.push({ id: doc.id, ...doc.data(), scope: 'Sistema', dbPath: 'system_cert_templates' }));
            if (estSnap) estSnap.forEach(doc => templates.push({ id: doc.id, ...doc.data(), scope: 'Clínica', dbPath: `institutions/${safeUid}/establishment_cert_templates` }));
            if (userSnap) userSnap.forEach(doc => templates.push({ id: doc.id, ...doc.data(), scope: 'Pessoal', dbPath: `institutions/${this.userId}/user_cert_templates` }));

            this.templates = templates.sort((a, b) => (a.name || '').localeCompare(b.name || ''));
            this.renderTemplateSidebar();
        } catch (e) { console.error("Erro ao carregar modelos de atestado", e); }
    }

    getBadgeHTML(scope) {
        if (scope === 'Sistema') return '<span class="text-[10px] bg-purple-100 text-purple-700 border border-purple-200 px-2 py-0.5 rounded-full flex items-center gap-1 w-max">🌐 Global</span>';
        if (scope === 'Clínica') return '<span class="text-[10px] bg-blue-100 text-blue-700 border border-blue-200 px-2 py-0.5 rounded-full flex items-center gap-1 w-max">🏥 Local</span>';
        return '<span class="text-[10px] bg-gray-100 text-gray-600 border border-gray-200 px-2 py-0.5 rounded-full flex items-center gap-1 w-max">👤 Meu</span>';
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
                    <div class="flex justify-between items-start mb-1">
                        <h4 class="font-bold text-sm text-gray-800 line-clamp-1">${t.name}</h4>
                        ${this.getBadgeHTML(t.scope)}
                    </div>
                    <p class="text-xs text-gray-500 mt-2 line-clamp-2 italic">"${t.text}"</p>
                </div>
            </div>
        `).join('');
    }

    async handleSaveTemplate() {
        const rawText = document.getElementById('cert-final-text').value.trim();
        if (!rawText) return Toast.error("O atestado está vazio.");

        const sidebar = this.container.querySelector('#cert-template-sidebar');
        const backdrop = this.container.querySelector('#cert-template-sidebar-backdrop');
        if (sidebar) sidebar.classList.remove('translate-x-full');
        if (backdrop) backdrop.classList.remove('hidden');

        const existingInline = document.getElementById('inline-save-cert-box');
        if (existingInline) existingInline.remove();

        const inlineHtml = `
            <div id="inline-save-cert-box" class="bg-blue-50 border-b border-blue-200 p-4 shadow-inner relative flex-shrink-0 animate-fade-in z-[80]">
                <label class="block text-xs font-bold text-gray-600 mb-1">Nome do Modelo</label>
                <input type="text" id="inline-cert-name" class="w-full bg-white border border-blue-300 rounded focus:border-blue-600 outline-none text-sm font-bold text-gray-800 p-2 mb-3" placeholder="Ex: Padrão 3 Dias">
                
                <label class="block text-xs font-bold text-gray-600 mb-1">Visibilidade (Escopo)</label>
                <select id="inline-cert-scope" class="w-full bg-white border border-blue-300 rounded p-2 text-sm text-gray-700 outline-none">
                    <option value="Pessoal">👤 Pessoal (Apenas eu)</option>
                    <option value="Clínica">🏥 Local (Todos na clínica)</option>
                </select>
                
                <div class="flex justify-end gap-2 mt-4">
                    <button id="btn-inline-cert-cancel" class="text-xs text-gray-500 hover:text-red-500 font-medium px-2 transition">Cancelar</button>
                    <button id="btn-inline-cert-confirm" class="text-xs bg-blue-600 text-white px-4 py-1.5 rounded shadow hover:bg-blue-700 font-bold transition">Salvar</button>
                </div>
            </div>
        `;

        const listContainer = document.getElementById('cert-template-list-container');
        if (!listContainer) return;
        listContainer.insertAdjacentHTML('beforebegin', inlineHtml);

        const inputName = document.getElementById('inline-cert-name');
        const selectScope = document.getElementById('inline-cert-scope');
        inputName.focus();

        const saveAction = async () => {
            const name = inputName.value.trim();
            const scope = selectScope.value;
            if (!name) return Toast.error("Dê um nome ao modelo.");

            const existingTemplate = this.templates.find(t => t.name.toLowerCase() === name.toLowerCase() && t.scope === scope);

            if (existingTemplate) {
                const { isConfirmed: confirmedCertUpdate } = await Swal.fire({
                    title: 'Modelo já existe',
                    text: `Já existe um modelo chamado "${name}" no escopo ${scope}. Deseja atualizá-lo com este novo texto?`,
                    icon: 'question',
                    showCancelButton: true,
                    confirmButtonColor: '#6366f1',
                    cancelButtonColor: '#ef4444',
                    confirmButtonText: 'Sim, atualizar',
                    cancelButtonText: 'Cancelar'
                });
                if (!confirmedCertUpdate) {
                    return;
                }
            }

            inputName.disabled = true;
            document.getElementById('btn-inline-cert-confirm').innerText = "Salvando...";

            try {
                const safeUid = (window.state && window.state.establishmentId) ? window.state.establishmentId : this.userId;
                const path = scope === 'Clínica' ? `institutions/${safeUid}/establishment_cert_templates` : `institutions/${this.userId}/user_cert_templates`;

                if (existingTemplate) {
                    await updateDoc(doc(db, path, existingTemplate.id), { text: rawText });
                    Toast.success("Modelo atualizado!");
                } else {
                    await setDoc(doc(collection(db, path)), { name, text: rawText });
                    Toast.success("Novo modelo salvo!");
                }

                document.getElementById('inline-save-cert-box').remove();
                this.loadTemplates();
            } catch (e) {
                Toast.error("Erro ao salvar");
                inputName.disabled = false;
                document.getElementById('btn-inline-cert-confirm').innerText = "Salvar";
            }
        };

        document.getElementById('btn-inline-cert-confirm').onclick = saveAction;
        document.getElementById('btn-inline-cert-cancel').onclick = () => document.getElementById('inline-save-cert-box').remove();
    }

    openTemplateManager() {
        const managerHtml = `
            <div id="cert-manager-overlay" class="fixed inset-0 bg-black bg-opacity-60 flex justify-center items-center z-[95] backdrop-blur-sm animate-fade-in">
                <div class="bg-white rounded-xl shadow-2xl w-full max-w-4xl max-h-[85vh] flex flex-col overflow-hidden border border-gray-200">
                    <div class="p-4 border-b bg-gray-50 flex justify-between items-center">
                        <div>
                            <h2 class="text-lg font-bold text-gray-800 flex items-center gap-2">⚙️ Gerenciar Atestados</h2>
                            <p class="text-xs text-gray-500 mt-1">Visualize, renomeie ou exclua os modelos cadastrados.</p>
                        </div>
                        <button id="btn-close-cert-manager" class="text-gray-400 hover:text-red-500 font-bold text-2xl p-2 rounded-full hover:bg-red-50 transition">✕</button>
                    </div>
                    
                    <div class="p-0 overflow-y-auto flex-1 bg-white custom-scrollbar">
                        <table class="w-full text-left border-collapse">
                            <thead class="bg-gray-50 sticky top-0 border-b border-gray-200 z-10 text-xs text-gray-500 uppercase">
                                <tr>
                                    <th class="py-3 px-4 font-bold">Nome do Modelo</th>
                                    <th class="py-3 px-4 font-bold w-28">Escopo</th>
                                    <th class="py-3 px-4 font-bold w-32 text-right">Ações</th>
                                </tr>
                            </thead>
                            <tbody id="cert-manager-list-body" class="text-sm">
                                </tbody>
                        </table>
                    </div>
                </div>
            </div>
        `;

        document.body.insertAdjacentHTML('beforeend', managerHtml);
        const overlay = document.getElementById('cert-manager-overlay');
        const tbody = document.getElementById('cert-manager-list-body');

        const renderTable = () => {
            tbody.innerHTML = this.templates.map((t, index) => {
                const isSystem = t.scope === 'Sistema';

                return `
                <tr class="hover:bg-blue-50/50 transition group border-b border-gray-100" data-index="${index}">
                    <td class="py-3 px-4">
                        <div class="flex items-center gap-2">
                            <span class="text-gray-400">📄</span>
                            <span class="template-name-display font-medium text-gray-800">${t.name}</span>
                            <input type="text" class="template-name-input hidden w-full border-b border-blue-500 outline-none bg-transparent py-1 text-gray-800 font-medium" value="${t.name}">
                        </div>
                    </td>
                    <td class="py-3 px-4">${this.getBadgeHTML(t.scope)}</td>
                    <td class="py-3 px-4 text-right">
                        <div class="flex justify-end gap-1">
                            <button class="btn-view-details text-purple-500 hover:text-purple-700 p-1.5 rounded hover:bg-purple-100 transition" title="Ler Texto">👁️</button>
                            
                            ${!isSystem ? `
                                <button class="btn-edit-name text-blue-500 hover:text-blue-700 p-1.5 rounded hover:bg-blue-100 transition" title="Renomear">✏️</button>
                                <button class="btn-save-name hidden text-green-600 hover:text-green-800 p-1.5 rounded hover:bg-green-100 transition" title="Confirmar">💾</button>
                                <button class="btn-delete-template text-red-500 hover:text-red-700 p-1.5 rounded hover:bg-red-100 transition" title="Excluir Modelo">🗑️</button>
                            ` : `<span class="text-[10px] text-gray-400 italic flex items-center ml-2">Bloqueado</span>`}
                        </div>
                    </td>
                </tr>
                
                <tr class="template-details-row hidden bg-gray-50/80 shadow-inner border-b border-gray-200" data-details-index="${index}">
                    <td colspan="3" class="p-4">
                        <div class="border-l-2 border-purple-400 pl-4 ml-2">
                            <h5 class="text-xs font-bold text-gray-500 uppercase tracking-wider mb-2">Estrutura do Documento</h5>
                            <p class="text-sm text-gray-600 font-serif leading-relaxed italic whitespace-pre-wrap">${t.text}</p>
                        </div>
                    </td>
                </tr>
            `}).join('');
        };

        renderTable();

        document.getElementById('btn-close-cert-manager').onclick = () => overlay.remove();
        overlay.onclick = (e) => { if (e.target.id === 'cert-manager-overlay') overlay.remove(); };

        tbody.addEventListener('click', async (e) => {
            const btnExpand = e.target.closest('.btn-view-details');
            const row = e.target.closest('tr[data-index]');
            if (!row && !btnExpand) return;

            const index = row ? row.dataset.index : e.target.closest('tr').previousElementSibling.dataset.index;
            const t = this.templates[index];

            if (btnExpand) {
                const detailsRow = tbody.querySelector(`tr[data-details-index="${index}"]`);
                if (detailsRow) {
                    detailsRow.classList.toggle('hidden');
                    if (detailsRow.classList.contains('hidden')) {
                        btnExpand.classList.remove('bg-purple-100', 'ring-2', 'ring-purple-300');
                    } else {
                        btnExpand.classList.add('bg-purple-100', 'ring-2', 'ring-purple-300');
                    }
                }
                return;
            }

            if (e.target.closest('.btn-edit-name')) {
                row.querySelector('.template-name-display').classList.add('hidden');
                row.querySelector('.btn-edit-name').classList.add('hidden');
                const input = row.querySelector('.template-name-input');
                const btnSave = row.querySelector('.btn-save-name');
                input.classList.remove('hidden');
                btnSave.classList.remove('hidden');
                input.focus();
            }

            if (e.target.closest('.btn-save-name')) {
                const newName = row.querySelector('.template-name-input').value.trim();
                if (!newName) return Toast.error("O nome não pode ser vazio");

                try {
                    await updateDoc(doc(db, t.dbPath, t.id), { name: newName });
                    t.name = newName;
                    renderTable();
                    this.renderTemplateSidebar();
                    Toast.success("Nome atualizado!");
                } catch (error) {
                    console.error("Erro ao renomear:", error);
                    Toast.error("Erro ao renomear");
                }
            }

            if (e.target.closest('.btn-delete-template')) {
                const { isConfirmed: confirmedCertDelete } = await Swal.fire({
                    title: 'Excluir Modelo',
                    text: `Excluir definitivamente o modelo "${t.name}"?`,
                    icon: 'warning',
                    showCancelButton: true,
                    confirmButtonColor: '#ef4444',
                    cancelButtonColor: '#6366f1',
                    confirmButtonText: 'Sim, excluir',
                    cancelButtonText: 'Cancelar'
                });
                if (confirmedCertDelete) {
                    try {
                        await deleteDoc(doc(db, t.dbPath, t.id));
                        this.templates.splice(index, 1);
                        renderTable();
                        this.renderTemplateSidebar();
                        Toast.success("Modelo excluído!");
                    } catch (error) {
                        console.error("Erro ao excluir:", error);
                        Toast.error("Erro ao excluir o modelo");
                    }
                }
            }
        });
    }
}