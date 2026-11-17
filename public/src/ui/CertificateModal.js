// src/ui/CertificateModal.js

import { nomeParaImpressao, formatarNomePessoa } from '../utils/pacientesMedico.js';
import { botaoOlho } from './olhoRevelar.js';
import { db } from '../config/firebase.js';
import { collection, getDocs, doc, setDoc, updateDoc, deleteDoc } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js";
import { getInstitutionData } from '../services/prescriptionService.js';
import { CertificateView } from './CertificateView.js';
import { Toast } from './toast.js';
import { institutionNow } from '../utils/helpers.js';
import { diasPorExtenso } from '../utils/numeroExtenso.js';
import { textoInicialDoTipo, TIPOS_EXTRAS } from '../utils/documentosMedico.js';
import { escapeHtml as esc } from '../utils/escapeHtml.js';
import { idadeParaTexto } from '../utils/idade.js';
import { caminhoModelosAtestado, montarExportacaoAtestado, lerImportacaoAtestado, juntarCid } from '../utils/modelosAtestado.js';
import { nomeLivre } from '../utils/modelosReceita.js';
import { searchCid10 } from '../services/cid10SearchService.js';

// ── Format customizado de espaçamento entre linhas ──────────────────────────
// Quill não tem "line-height" nativo. Registra um StyleAttributor de bloco uma
// única vez (Quill.register com overwrite=true torna chamadas repetidas
// seguras — initQuill() roda de novo a cada abertura do modal). O valor vira
// style="line-height: X" no próprio elemento de bloco (<p>, <li>...), que é
// preservado literalmente no HTML impresso (getRenderedText só troca
// @{variáveis}, não mexe em tags/atributos).
const LINEHEIGHT_VALUES = ['1', '1.15', '1.5', '2'];
let LINEHEIGHT_FORMAT_AVAILABLE = false;
if (typeof Quill !== 'undefined') {
    try {
        const Parchment = Quill.import('parchment');
        const LineHeightStyle = new Parchment.StyleAttributor('lineheight', 'line-height', {
            scope: Parchment.Scope.BLOCK,
            whitelist: LINEHEIGHT_VALUES,
        });
        Quill.register(LineHeightStyle, true);
        LINEHEIGHT_FORMAT_AVAILABLE = true;
    } catch (e) {
        // Nunca deixa uma falha aqui (ex: mudança de API numa versão futura do
        // Quill) derrubar o import do módulo inteiro — só perde-se o controle
        // de espaçamento, o resto do editor de atestado continua funcionando.
        console.warn('[CertificateModal] Falha ao registrar format de espaçamento entre linhas:', e);
    }
}

export class CertificateModal {
    constructor(firebaseUserId) {
        this.userId = firebaseUserId;
        this.container = null;
        this.patientData = null;
        this.institutionData = {};
        this.templates = [];
        this.isManuallyEdited = false;
        this.isPreviewMode = false;
        /** @type {Quill|null} */
        this.quill = null;
        // Módulo Prescrição do médico (sem unidade): sem modelos nem "salvar no histórico" da unidade; o histórico é gravado ao imprimir
        this.soloMode = false;
        /** Conteúdo inicial (reimprimir): { html, cid, days, date, companion, title } */
        this.initial = null;
        /** Chamado depois de imprimir (fora do modo teste) com os dados do atestado. */
        this.onIssued = null;
        /** Chamado ao voltar (fechar) o atestado. */
        this.onClose = null;
        /** Modo teste já ligado ao abrir (vem da receita). */
        this.testModeInitial = false;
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

        if (!this.soloMode) document.body.classList.add('modal-open');   // médico solo: página inteira, a página precisa rolar

        this.initQuill();
        this.bindEvents();
        this.generateDefaultText();
        if (this.soloMode) {
            if (this.initial) this._applyDraft(this.initial);
            this.setupSoloMode();
        } else {
            this._loadDraft();
            try {
                const data = await getInstitutionData(this.userId);
                if (data) this.institutionData = data;
            } catch (e) { console.error("Erro dados instituição:", e); }
        }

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

        this.loadTemplates();   // médico sem unidade: só os modelos pessoais dele
    }

    /**
     * Médico sem unidade: o atestado abre em PÁGINA INTEIRA (CSS `body.cert-page-on` em prescricao.html), com o botão Voltar,
     * a identificação do paciente no alto (editável), a barra fina fixa ao rolar (nome, idade, peso, altura, alergias) e o
     * rodapé de ações fixo. Sem modelos nem "salvar no histórico" da unidade.
     */
    setupSoloMode() {
        ['btn-save-cert', 'btn-import-cid-from-consult']
            .forEach(id => this.container.querySelector('#' + id)?.classList.add('hidden'));
        const card = this.container.querySelector('#cert-modal-overlay > div');
        const header = card?.firstElementChild;
        const footer = card?.lastElementChild;
        const body = header?.nextElementSibling;
        if (!card || !header || !footer || !body) return;
        card.id = 'cert-card';
        const preset = this.container.querySelector('#cert-title-preset');
        if (preset) for (const t of TIPOS_EXTRAS) { const o = document.createElement('option'); o.value = t.titulo; o.textContent = t.rotulo; preset.appendChild(o); }
        document.body.classList.add('cert-page-on');
        this._scrollAntes = window.scrollY;
        window.scrollTo(0, 0);

        header.querySelector('h2 + p')?.remove();   // "Paciente: ..." sai do cabeçalho: o nome fica na identificação
        const voltar = this.container.querySelector('#btn-close-cert-modal');
        if (voltar) { voltar.innerHTML = '← Voltar'; voltar.className = 'text-sm font-bold text-blue-700 bg-white hover:bg-blue-50 rounded px-3 py-1'; voltar.title = 'Voltar'; }
        const titulo = header.querySelector('h2');
        if (titulo) {
            const lbl = document.createElement('label');
            lbl.style.cssText = 'display:inline-flex;align-items:center;gap:4px;margin-left:12px;font-size:12px;font-weight:700;background:rgba(255,255,255,.2);border-radius:999px;padding:2px 10px;cursor:pointer;vertical-align:middle';
            lbl.title = 'Permite imprimir sem nome de paciente. Nada vai ao histórico.';
            lbl.innerHTML = '<input id="cert-test-mode" type="checkbox"> 🧪 Modo teste';
            lbl.querySelector('input').checked = !!this.testModeInitial;
            titulo.appendChild(lbl);
        }

        // Cabeçalho + barra fina num bloco fixo no topo
        const sticky = document.createElement('div');
        sticky.id = 'cert-sticky-top';
        header.replaceWith(sticky);
        sticky.appendChild(header);
        const bar = document.createElement('div');
        bar.id = 'cert-thin-bar';
        bar.hidden = true;
        sticky.appendChild(bar);
        footer.id = 'cert-sticky-bottom';

        // Identificação do paciente (vem da receita ou do cadastro; editável aqui)
        const p = this.patientData;
        const campo = (id, rotulo, valor, extra = '', span = 1) =>
            `<label class="ci-campo" style="grid-column:span ${span}"><span>${rotulo}</span><input id="${id}" value="${String(valor ?? '').replace(/"/g, '&quot;')}" ${extra}></label>`;
        const ident = document.createElement('fieldset');
        ident.id = 'cert-ident';
        ident.innerHTML = `<legend>IDENTIFICAÇÃO</legend>
            ${campo('cert-patient-name', 'Nome <span style="color:#dc2626">*</span>', p.name, 'placeholder="Nome do paciente" autocomplete="off"', 2)}
            ${campo('cert-patient-dob', 'Nascimento <span id="cert-patient-age" style="color:#475569"></span>', p.birthdate, 'type="date"')}
            ${campo('cert-patient-cpf', 'CPF', p.cpf, 'placeholder="000.000.000-00"')}
            ${campo('cert-patient-cns', 'CNS', p.cns)}
            ${campo('cert-patient-weight', 'Peso (kg)', p.weight)}
            ${campo('cert-patient-height', 'Altura (cm)', p.height)}
            ${campo('cert-patient-allergies', 'Alergias', p.allergies, 'placeholder="Ex.: dipirona"', 2)}`;
        sticky.after(ident);

        const val = (id) => (this.container.querySelector('#' + id)?.value || '').trim();
        const chip = (txt, cls = '') => `<span class="pb-chip ${cls}">${esc(txt)}</span>`;
        const atualizar = () => {
            p.name = this.container.querySelector('#cert-patient-name').value;
            p.birthdate = val('cert-patient-dob');
            p.cpf = val('cert-patient-cpf'); p.cns = val('cert-patient-cns');
            p.weight = val('cert-patient-weight'); p.height = val('cert-patient-height'); p.allergies = val('cert-patient-allergies');
            const idade = p.birthdate ? this.calculateDisplayAge(p.birthdate) : '';
            const ageEl = this.container.querySelector('#cert-patient-age');
            if (ageEl) ageEl.textContent = idade ? `(${idade})` : '';
            bar.innerHTML = `<b class="pb-name">${esc(p.name.trim() || 'Sem nome')}</b>`
                + chip(idade || 'sem idade', idade ? '' : 'pb-warn')
                + chip(p.weight ? `${p.weight} kg` : 'sem peso', p.weight ? '' : 'pb-warn')
                + chip(p.height ? `${p.height} cm` : 'sem altura', p.height ? '' : 'pb-warn')
                + (p.allergies ? chip(`⚠ ${p.allergies}`, 'pb-allergy') : '')
                + '<button type="button" id="cert-bar-edit" class="pb-edit">✎ editar</button>';
            bar.querySelector('#cert-bar-edit').onclick = () => { window.scrollTo({ top: 0, behavior: 'smooth' }); setTimeout(() => this.container.querySelector('#cert-patient-name')?.focus(), 300); };
            this.updatePreviewIfActive();
        };
        ident.addEventListener('input', atualizar);
        atualizar();
        this.bindPatientLookup(ident, atualizar);

        this._barObserver = new IntersectionObserver(([e]) => { bar.hidden = e.isIntersecting || e.boundingClientRect.top >= 0; }, { threshold: 0 });
        this._barObserver.observe(ident);
    }

    /**
     * Busca de CID-10 (opcional) para o médico sem unidade: um campo de pesquisa por código ou palavras (pneumonia, J18)
     * logo abaixo do campo do CID; clicar no resultado soma o código ao campo (vários separados por " / ").
     * O campo do CID continua livre para digitar à mão.
     */
    setupCidSearch(cidEl) {
        const box = cidEl.parentElement;
        const wrap = document.createElement('div');
        wrap.style.cssText = 'position:relative;margin-top:6px';
        wrap.innerHTML = `<input type="text" id="cert-cid-search" autocomplete="off" class="w-full border border-gray-300 rounded-lg p-2 text-sm focus:ring-2 focus:ring-blue-500 outline-none" placeholder="🔍 Buscar CID-10 (código ou nome)">
            <div id="cert-cid-results" class="hidden bg-white border border-gray-200 rounded-lg shadow-lg" style="position:absolute;left:0;right:0;top:100%;z-index:60;max-height:240px;overflow:auto"></div>`;
        box.appendChild(wrap);
        const input = wrap.querySelector('#cert-cid-search');
        const list = wrap.querySelector('#cert-cid-results');
        let timer = null; let seq = 0;
        const fechar = () => list.classList.add('hidden');
        input.addEventListener('input', () => {
            clearTimeout(timer);
            const termo = input.value.trim();
            if (termo.length < 3) return fechar();
            timer = setTimeout(async () => {
                const mine = ++seq;
                try {
                    const rows = await searchCid10(termo);
                    if (mine !== seq) return;
                    list.innerHTML = rows.length ? '' : '<div class="px-3 py-2 text-gray-400 text-xs">Nenhum resultado. Você pode digitar o código no campo acima.</div>';
                    rows.forEach((r) => {
                        const el = document.createElement('div');
                        el.className = 'px-3 py-2 hover:bg-blue-50 cursor-pointer border-b border-gray-100 text-xs';
                        el.innerHTML = `<span class="font-mono font-bold text-blue-600">${esc(r.code)}</span> <span class="ml-1 text-gray-700">${esc(r.name)}</span>`;
                        el.onmousedown = (e) => {
                            e.preventDefault();
                            cidEl.value = juntarCid(cidEl.value, r.code);
                            input.value = '';
                            fechar();
                            this.updatePreviewIfActive();
                        };
                        list.appendChild(el);
                    });
                    list.classList.remove('hidden');
                } catch (err) {
                    console.error('[CID-10] Erro na busca:', err);
                    list.innerHTML = '<div class="px-3 py-2 text-red-500 text-xs">Não foi possível buscar agora. Digite o código no campo acima.</div>';
                    list.classList.remove('hidden');
                }
            }, 300);
        });
        input.addEventListener('blur', () => setTimeout(fechar, 150));
        input.addEventListener('keydown', (e) => { if (e.key === 'Escape') fechar(); });
    }

    /** Fecha o atestado (Voltar): a receita ou o módulo por trás reaparece onde estava. */
    close() {
        this._barObserver?.disconnect();
        document.body.classList.remove('modal-open', 'cert-page-on');
        this.container?.remove();
        if (this.soloMode && this._scrollAntes != null) window.scrollTo(0, this._scrollAntes);
        if (typeof this.onClose === 'function') this.onClose();
    }

    isTestMode() { return !!this.container?.querySelector('#cert-test-mode')?.checked; }

    // ── Quill initialization ──────────────────────────────────────────
    initQuill() {
        const editorEl = this.container.querySelector('#cert-quill-editor');
        if (!editorEl || typeof Quill === 'undefined') {
            console.warn('[CertificateModal] Quill not available, fallback disabled');
            return;
        }
        this.quill = new Quill(editorEl, {
            theme: 'snow',
            placeholder: 'O texto do atestado aparecerá aqui...',
            modules: {
                toolbar: [
                    ['bold', 'italic', 'underline'],
                    [{ 'size': ['small', false, 'large', 'huge'] }],
                    [{ 'align': [] }],
                    [{ 'list': 'ordered' }, { 'list': 'bullet' }],
                    ['clean']
                ]
            }
        });

        // Escuta alterações manuais do editor
        this.quill.on('text-change', () => {
            this.isManuallyEdited = true;
            this.updatePreviewIfActive();
        });

        // Menu de variáveis @{...} dentro do Quill
        this.setupQuillVariablesMenu();

        // Controle de espaçamento entre linhas — não existe como botão nativo do
        // Quill, então é injetado manualmente na toolbar já montada.
        if (LINEHEIGHT_FORMAT_AVAILABLE) this.setupLineHeightControl();
    }

    /**
     * Adiciona um <select> de espaçamento entre linhas na toolbar do Quill.
     * Aplica-se ao(s) parágrafo(s)/item(ns) da seleção atual (mesmo padrão de
     * "Alinhar" e "Lista"): selecione o texto (ou Ctrl+A para o atestado
     * inteiro) e escolha o espaçamento desejado.
     */
    setupLineHeightControl() {
        const toolbarEl = this.container.querySelector('.ql-toolbar');
        if (!toolbarEl) return;

        const wrap = document.createElement('span');
        wrap.className = 'ql-formats';
        wrap.innerHTML = `
            <select id="cert-lineheight-select" class="text-xs border border-gray-300 rounded px-1 py-0.5 bg-white" title="Espaçamento entre linhas">
                <option value="">Espaçamento</option>
                <option value="1">Simples</option>
                <option value="1.15">Normal</option>
                <option value="1.5">1,5 linhas</option>
                <option value="2">Duplo</option>
            </select>
        `;
        toolbarEl.appendChild(wrap);

        const select = wrap.querySelector('#cert-lineheight-select');
        select.addEventListener('change', () => {
            const value = select.value || false; // '' remove o format (volta ao padrão do CSS)
            try { this.quill.format('lineheight', value); } catch (e) { console.warn('[CertificateModal] lineheight format:', e); }
            select.value = '';
            this.quill.focus();
        });
    }

    // ── Helpers: get/set conteúdo do editor ───────────────────────────
    /** Retorna o HTML produzido pelo Quill */
    getEditorHTML() {
        if (!this.quill) return '';
        return this.quill.root.innerHTML;
    }

    /** Retorna texto puro (sem HTML) */
    getEditorText() {
        if (!this.quill) return '';
        return this.quill.getText().trim();
    }

    /** Define conteúdo do editor a partir de HTML */
    setEditorHTML(html) {
        if (!this.quill) return;
        this.quill.root.innerHTML = html;
    }

    /** Define conteúdo como texto puro */
    setEditorText(text) {
        if (!this.quill) return;
        this.quill.setText('');
        this.quill.insertText(0, text);
    }

    /** Médico sem unidade: ao escolher o tipo do documento, troca o texto inicial (pergunta antes se o texto já foi editado). */
    trocarTextoDoTipo() {
        if (!this.soloMode) return;
        const titulo = this.container.querySelector('#cert-title-text')?.value;
        if (this.isManuallyEdited) {
            if (!window.confirm('Trocar o texto pelo modelo deste tipo de documento? O texto atual será perdido.')) return;
            this.isManuallyEdited = false;
        }
        this.generateDefaultText();
        // o atestado volta ao texto padrão; os outros tipos trazem lacunas ____ para o médico preencher
        if (textoInicialDoTipo(titulo)) Toast.info('Texto inicial colocado: preencha as lacunas (____).');
    }

    // ── Default text ─────────────────────────────────────────────────
    generateDefaultText() {
        if (this.isManuallyEdited) return;

        // Médico sem unidade: declaração, encaminhamento, laudo e relatório têm texto inicial próprio (utils/documentosMedico.js)
        const proprio = this.soloMode ? textoInicialDoTipo(this.container?.querySelector('#cert-title-text')?.value) : null;
        const text = proprio || `ATESTO PARA FINS DE JUSTIFICATIVA DE FALTA QUE @{Nome do paciente} NECESSITA DE @{Dias de afastamento} DE AFASTAMENTO DE SUAS ATIVIDADES LABORAIS/ EDUCACIONAIS POR MOTIVO DE DOENÇA A CONTAR DO DIA @{Dia de início do afastamento}.`;
        this.setEditorText(text);
        // Resetar flag — o setEditorText dispara text-change
        this.isManuallyEdited = false;
        this.updatePreviewIfActive();
    }

    // ── Cálculos de idade / data ──────────────────────────────────────
    calculateDisplayAge(dateString) {
        const now = institutionNow();
        return idadeParaTexto(dateString, { year: now.year, month: now.month, day: now.day }) || '___';
    }

    // ── Rendering de variáveis ────────────────────────────────────────
    /**
     * Recebe HTML bruto e substitui as @{variáveis} pelos valores reais.
     * Opera em HTML, preservando as tags de formatação.
     */
    getRenderedText(rawHTML) {
        const cid = document.getElementById('cert-cid').value.trim();
        const daysInput = document.getElementById('cert-days').value;
        const dateInput = document.getElementById('cert-start-date').value;
        const companionInput = document.getElementById('cert-companion') ? document.getElementById('cert-companion').value.trim() : '';

        const patientName = this.patientData.name ? (this.printNameMode ? nomeParaImpressao(this.patientData.name, this.printNameMode) : this.patientData.name.toUpperCase()) : '__________________';
        const patientAge = this.patientData.birthdate ? this.calculateDisplayAge(this.patientData.birthdate) : '____ anos';

        let days = '____ DIAS';
        if (daysInput) {
            const dInt = parseInt(daysInput, 10);
            days = dInt === 1 ? `${daysInput} DIA` : `${daysInput} DIAS`;
            // Médico sem unidade: período por extenso ("2 (DOIS) DIAS"), que evita adulteração
            if (this.soloMode && diasPorExtenso(dInt)) days = diasPorExtenso(dInt).toUpperCase();
        }

        let formattedDate = '____/____/______';
        if (dateInput) {
            const parts = dateInput.split('-');
            if (parts.length === 3) formattedDate = `${parts[2]}/${parts[1]}/${parts[0]}`;
        }

        const finalCompanion = companionInput || '_____________________________________';

        let text = rawHTML;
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
            const rawHTML = this.getEditorHTML();
            const previewBox = this.container.querySelector('#cert-preview-box');
            previewBox.innerHTML = this.getRenderedText(rawHTML);
        }
    }

    // ── Event binding ─────────────────────────────────────────────────
    bindEvents() {
        const close = () => this.close();
        this.container.querySelector('#btn-close-cert-modal').onclick = close;
        this.container.querySelector('#btn-cancel-cert').onclick = close;

        const overlay = this.container.querySelector('#cert-modal-overlay');
        overlay.onclick = (e) => { if (e.target === overlay && !this.soloMode) close(); };

        this.container.querySelector('#btn-print-cert').onclick = () => this.printCertificate();

        // --- TIPO DE DOCUMENTO (Atestado/Declaração/Laudo/Relatório) ---
        // O select é só um atalho de preenchimento — o campo de texto ao lado
        // continua livremente editável a qualquer momento.
        const titlePreset = this.container.querySelector('#cert-title-preset');
        const titleText = this.container.querySelector('#cert-title-text');
        if (titlePreset && titleText) {
            titlePreset.addEventListener('change', () => {
                titleText.value = titlePreset.value;
                this.trocarTextoDoTipo();
                this.updatePreviewIfActive();
            });
            titleText.addEventListener('input', () => this.updatePreviewIfActive());
        }

        // SALVAR NO HISTÓRICO
        const btnSaveHistory = this.container.querySelector('#btn-save-cert');
        if (btnSaveHistory) {
            btnSaveHistory.onclick = () => {
                const html = this.getEditorHTML();
                const plainText = this.getEditorText();
                const cid = document.getElementById('cert-cid').value.trim();
                const title = document.getElementById('cert-title-text')?.value.trim() || 'ATESTADO MÉDICO';
                const days = document.getElementById('cert-days').value;
                const date = document.getElementById('cert-start-date').value;
                const companionEl = document.getElementById('cert-companion');
                const companion = companionEl && !companionEl.parentElement.classList.contains('hidden') ? companionEl.value.trim() : '';

                if (!plainText) return Toast.error("O texto do atestado não pode estar vazio.");
                if (typeof this.onSave === 'function') {
                    // Manda HTML rico + texto plano para o main.js
                    this.onSave({ text: plainText, html, cid, title, days, date, companion });
                    Toast.success('Atestado salvo com sucesso! ✅');
                } else {
                    Toast.info("Função de salvamento não configurada.");
                }
            };
        }

        // TOGGLE PREVIEW
        const btnTogglePreview = this.container.querySelector('#btn-toggle-preview');
        const editorContainer = this.container.querySelector('#cert-quill-editor');
        const quillToolbar = this.container.querySelector('.ql-toolbar');
        const previewBox = this.container.querySelector('#cert-preview-box');
        const editorTitle = this.container.querySelector('#editor-title');

        btnTogglePreview.onclick = () => {
            this.isPreviewMode = !this.isPreviewMode;
            if (this.isPreviewMode) {
                previewBox.innerHTML = this.getRenderedText(this.getEditorHTML());
                // style.display inline vence a especificidade do CSS (#cert-quill-editor { display: flex })
                if (editorContainer) editorContainer.style.display = 'none';
                if (quillToolbar) quillToolbar.style.display = 'none';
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
                // Restaura display explícito para vencer qualquer regra CSS residual
                if (editorContainer) editorContainer.style.display = 'flex';
                if (quillToolbar) quillToolbar.style.display = 'block';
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

        // --- LÓGICA DO STEPPER (DIAS) ---
        const inputDays = this.container.querySelector('#cert-days');
        const btnDec = this.container.querySelector('#btn-dec-days');
        const btnInc = this.container.querySelector('#btn-inc-days');

        const updateDays = (delta) => {
            let current = parseInt(inputDays.value, 10);
            if (isNaN(current)) current = 0;
            let newVal = current + delta;
            if (newVal < 0) newVal = 0;
            inputDays.value = String(newVal).padStart(2, '0');
            this.updatePreviewIfActive();
            if (!this.isManuallyEdited) this.generateDefaultText();
        };

        btnDec.onclick = () => updateDays(-1);
        btnInc.onclick = () => updateDays(1);

        // --- LÓGICA DO BOTÃO AMANHÃ (fuso da instituição) ---
        this.container.querySelector('#btn-cert-tomorrow').onclick = () => {
            const now = institutionNow();
            const tomorrow = new Date(now.year, now.month - 1, now.day + 1);
            const iso = `${tomorrow.getFullYear()}-${String(tomorrow.getMonth() + 1).padStart(2, '0')}-${String(tomorrow.getDate()).padStart(2, '0')}`;
            this.container.querySelector('#cert-start-date').value = iso;
            this.updatePreviewIfActive();
            if (!this.isManuallyEdited) this.generateDefaultText();
        };

        this.container.querySelector('#cert-start-date').addEventListener('change', () => {
            this.updatePreviewIfActive();
            if (!this.isManuallyEdited) this.generateDefaultText();
        });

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

        // --- CID-10 ---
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
        if (this.soloMode) this.setupCidSearch(cidEl);

        // Importar CID-10 da consulta (apenas códigos, separados por /)
        const btnImportCid = this.container.querySelector('#btn-import-cid-from-consult');
        if (btnImportCid) {
            btnImportCid.onclick = () => {
                const diags = window._cid10State?.diagnoses || [];
                if (!diags.length) {
                    Toast.info('Nenhum diagnóstico CID-10 selecionado no atendimento.');
                    return;
                }
                // Importa apenas os códigos, separados por "/"
                cidEl.value = diags.map(d => d.code).join(' / ');
                if (cidContainer.classList.contains('hidden')) {
                    cidContainer.classList.remove('hidden');
                    iconCid.innerText = '➖';
                }
                this.updatePreviewIfActive();
            };
        }

        // --- SIDEBAR DE MODELOS ---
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

            // Suporta templates salvos como HTML ou texto puro
            if (t.html) {
                this.setEditorHTML(t.html);
            } else {
                this.setEditorText(t.text || '');
            }
            // Título/tipo do documento salvo junto com o modelo. Templates salvos
            // antes deste campo existir não têm t.title — mantém o que já estava
            // no campo (não força de volta para "ATESTADO MÉDICO").
            if (t.title) {
                const titleEl = this.container.querySelector('#cert-title-text');
                if (titleEl) titleEl.value = t.title;
            }
            this.isManuallyEdited = true;
            this.updatePreviewIfActive();
            Toast.success("Modelo aplicado!");
            closeSidebar();
        });

        // ── Rascunho automático (draft) ───────────────────────────────
        let _certDraftTimer;
        const _saveCertDraft = () => {
            clearTimeout(_certDraftTimer);
            _certDraftTimer = setTimeout(() => this._saveDraft(), 400);
        };
        ['cert-cid', 'cert-companion', 'cert-title-text'].forEach(id => {
            const el = this.container.querySelector(`#${id}`);
            if (el) el.addEventListener('input', _saveCertDraft);
        });
        this.container.querySelector('#cert-start-date')?.addEventListener('change', _saveCertDraft);
        titlePreset?.addEventListener('change', _saveCertDraft);
        btnDec.addEventListener('click', _saveCertDraft);
        btnInc.addEventListener('click', _saveCertDraft);
        if (this.quill) this.quill.on('text-change', _saveCertDraft);
    }

    // ── Draft (rascunho) ──────────────────────────────────────────────
    /**
     * Campo Nome também é de busca (só quando quem abriu definiu `patientSearch(termo)`): digitar mostra os pacientes
     * cadastrados e escolher um preenche a identificação. Mudar o nome depois solta o vínculo com o cadastro.
     */
    bindPatientLookup(ident, atualizar) {
        if (typeof this.patientSearch !== 'function') return;
        const input = ident.querySelector('#cert-patient-name');
        if (!input) return;
        const holder = input.parentElement;
        holder.style.position = 'relative';
        const p = this.patientData;
        let nomeEscolhido = p.id && p.id !== 'novo' ? String(p.name || '').trim() : null;
        const list = document.createElement('div');
        list.id = 'cert-patient-lookup';
        list.hidden = true;
        list.style.cssText = 'position:absolute;left:0;right:0;top:100%;z-index:50;background:#fff;border:1px solid #cbd5e1;border-radius:8px;box-shadow:0 6px 18px rgba(0,0,0,.15);max-height:240px;overflow:auto';
        holder.appendChild(list);
        const hide = () => { list.hidden = true; list.innerHTML = ''; };
        let pedido = 0;
        const show = async () => {
            const term = input.value.trim();
            if (term.length < 2) return hide();
            const meu = ++pedido;
            let found = [];
            try { found = (await this.patientSearch(term)) || []; } catch (e) { console.warn('[Atestado] busca de paciente:', e); }
            if (meu !== pedido || !found.length) return meu === pedido ? hide() : undefined;
            const aberto = this.revealSensitive === true;
            list.innerHTML = `<div style="padding:4px 8px;border-bottom:1px solid #f1f5f9;text-align:right">${botaoOlho(aberto)}</div>`
                + found.map((f, i) => `<div data-i="${i}" style="padding:7px 10px;cursor:pointer;font-size:13px;border-bottom:1px solid #f1f5f9">
                <b>${esc(formatarNomePessoa(f.paciente.name))}</b><span style="display:block;font-size:11px;color:#64748b">${esc((aberto && f.detalheCompleto) || f.detalhe || '')}</span></div>`).join('');
            list.querySelector('[data-olho]').addEventListener('mousedown', (ev) => { ev.preventDefault(); this.revealSensitive = !aberto; if (typeof this.onRevealChange === 'function') this.onRevealChange(this.revealSensitive); show(); });
            list.hidden = false;
            list.querySelectorAll('[data-i]').forEach(row => row.addEventListener('mousedown', (ev) => {
                ev.preventDefault();
                const c = found[Number(row.dataset.i)].paciente;
                const set = (id, v) => { const el = ident.querySelector('#' + id); if (el) el.value = v ?? ''; };
                set('cert-patient-name', c.name); set('cert-patient-dob', c.birthdate); set('cert-patient-cpf', c.cpf); set('cert-patient-cns', c.cns);
                set('cert-patient-weight', c.weight); set('cert-patient-height', c.height); set('cert-patient-allergies', c.allergies);
                p.id = c.id;
                nomeEscolhido = String(c.name || '').trim();
                atualizar();
                hide();
            }));
        };
        input.addEventListener('input', () => {
            if (nomeEscolhido && input.value.trim() !== nomeEscolhido) { nomeEscolhido = null; p.id = 'novo'; }   // mudou o nome: já não é o paciente escolhido
            clearTimeout(this._lookupTimer);
            this._lookupTimer = setTimeout(show, 200);
        });
        input.addEventListener('blur', () => setTimeout(hide, 150));
        input.addEventListener('keydown', (ev) => { if (ev.key === 'Escape') hide(); });
    }

    _draftKey() { return `draft_cert_${this.patientData?.id || 'unknown'}`; }

    _saveDraft() {
        if (this._isViewOnly || this.soloMode) return;
        const draft = {
            days: this.container?.querySelector('#cert-days')?.value || '',
            date: this.container?.querySelector('#cert-start-date')?.value || '',
            cid: this.container?.querySelector('#cert-cid')?.value || '',
            title: this.container?.querySelector('#cert-title-text')?.value || '',
            companion: this.container?.querySelector('#cert-companion')?.value || '',
            html: this.quill?.root.innerHTML || '',
            isManuallyEdited: this.isManuallyEdited,
        };
        try { localStorage.setItem(this._draftKey(), JSON.stringify(draft)); } catch (_) {}
    }

    _loadDraft() {
        const raw = localStorage.getItem(this._draftKey());
        if (!raw) return false;
        try {
            if (!this._applyDraft(JSON.parse(raw))) return false;
            Toast.info('Rascunho anterior do atestado recuperado.');
            return true;
        } catch (_) { return false; }
    }

    /** Preenche os campos e o editor com { days, date, cid, title, companion, html }. */
    _applyDraft(d) {
        try {
            if (d.days) { const el = this.container.querySelector('#cert-days'); if (el) el.value = d.days; }
            if (d.date) { const el = this.container.querySelector('#cert-start-date'); if (el) el.value = d.date; }
            if (d.cid) {
                const el = this.container.querySelector('#cert-cid');
                if (el) { el.value = d.cid; this.container.querySelector('#cid-container')?.classList.remove('hidden'); this.container.querySelector('#cid-toggle-icon') && (this.container.querySelector('#cid-toggle-icon').innerText = '➖'); }
            }
            if (d.title) {
                const el = this.container.querySelector('#cert-title-text');
                if (el) el.value = d.title;
            }
            if (d.companion) {
                const el = this.container.querySelector('#cert-companion');
                if (el) { el.value = d.companion; this.container.querySelector('#companion-container')?.classList.remove('hidden'); this.container.querySelector('#companion-toggle-icon') && (this.container.querySelector('#companion-toggle-icon').innerText = '➖'); }
            }
            if (d.html && this.quill) {
                this.quill.root.innerHTML = d.html;
                this.isManuallyEdited = d.isManuallyEdited ?? true;
            }
            return true;
        } catch (_) { return false; }
    }

    _clearDraft() { try { localStorage.removeItem(this._draftKey()); } catch (_) {} }

    // ── Menu de variáveis @{...} para Quill ──────────────────────────
    setupQuillVariablesMenu() {
        if (!this.quill) return;

        const vars = [
            '@{Nome do paciente}', '@{Idade}', '@{CPF}', '@{CNS}',
            '@{Dias de afastamento}', '@{Dia de início do afastamento}',
            '@{Nome do Acompanhante}', '@{CID10}'
        ];

        const menu = document.createElement('div');
        menu.id = 'vars-dropdown';
        menu.className = 'absolute z-[100] bg-white border border-gray-200 rounded-lg shadow-2xl hidden flex-col max-h-48 overflow-y-auto text-sm min-w-[220px] custom-scrollbar';
        this.quill.root.parentElement.appendChild(menu);

        this.quill.on('text-change', (_delta, _oldDelta, source) => {
            if (source !== 'user') return;
            const sel = this.quill.getSelection();
            if (!sel) { this._hideVarMenu(menu); return; }

            const fullText = this.quill.getText();
            const beforeCursor = fullText.substring(0, sel.index);
            const match = beforeCursor.match(/@([a-zA-Z0-9_ çãáéíóú]*)$/);

            if (match) {
                const searchStr = match[0].toLowerCase();
                const filtered = vars.filter(v => v.replace(/[{}]/g, '').toLowerCase().includes(searchStr));

                if (filtered.length > 0) {
                    // Posiciona o menu próximo ao cursor
                    const bounds = this.quill.getBounds(sel.index);
                    menu.style.left = `${bounds.left}px`;
                    menu.style.top = `${bounds.top + bounds.height + 4}px`;
                    menu.classList.remove('hidden');
                    menu.classList.add('flex');

                    menu.innerHTML = filtered.map(v => `
                        <div class="p-2.5 hover:bg-blue-50 cursor-pointer border-b last:border-0 truncate transition flex items-center gap-2" data-val="${v}">
                            <span class="bg-blue-100 text-blue-700 text-[10px] font-bold px-1.5 py-0.5 rounded">V</span>
                            <span class="font-medium text-gray-700">${v}</span>
                        </div>
                    `).join('');

                    menu.querySelectorAll('div[data-val]').forEach(item => {
                        item.onmousedown = (ev) => {
                            ev.preventDefault();
                            const selected = item.getAttribute('data-val');
                            const replaceStart = sel.index - match[0].length;
                            this.quill.deleteText(replaceStart, match[0].length);
                            this.quill.insertText(replaceStart, selected);
                            this.quill.setSelection(replaceStart + selected.length, 0);
                            this._hideVarMenu(menu);
                        };
                    });
                } else {
                    this._hideVarMenu(menu);
                }
            } else {
                this._hideVarMenu(menu);
            }
        });

        // Esconde ao perder foco
        this.quill.root.addEventListener('blur', () => {
            setTimeout(() => this._hideVarMenu(menu), 200);
        });
    }

    _hideVarMenu(menu) {
        menu.classList.add('hidden');
        menu.classList.remove('flex');
    }

    // ── Print ─────────────────────────────────────────────────────────
    printCertificate() {
        const rawHTML = this.getEditorHTML();
        const plainText = this.getEditorText();

        if (!plainText) return Toast.error("O texto do atestado não pode estar vazio.");
        const teste = this.soloMode && this.isTestMode();
        if (this.soloMode && !teste && !(this.patientData.name || '').trim()) {
            this.container.querySelector('#cert-patient-name')?.focus();
            return Toast.error("Informe o nome do paciente (ou ligue o Modo teste).");
        }

        const renderedHTML = this.getRenderedText(rawHTML);
        const cid = document.getElementById('cert-cid').value.trim();
        const title = document.getElementById('cert-title-text')?.value.trim() || 'ATESTADO MÉDICO';
        const globalUser = (window.state && window.state.user) ? window.state.user : { uid: this.userId };
        const globalConfig = (window.state && window.state.config) ? window.state.config : this.institutionData;
        const certData = {
            patientName: nomeParaImpressao(this.patientData.name || (teste ? 'TESTE (sem paciente)' : 'Paciente'), this.printNameMode),
            text: renderedHTML,
            cid: cid,
            title: title,
            institution: globalConfig,
            isHTML: true
        };

        const html = CertificateView.getPrintHTML(certData, globalConfig, globalUser);
        import('./PrintUtils.js').then(({ PrintUtils }) => PrintUtils.openPrintWindow(html));

        if (this.soloMode && !teste && typeof this.onIssued === 'function') {
            const val = (id) => this.container.querySelector('#' + id)?.value || '';
            const companionEl = this.container.querySelector('#cert-companion');
            const companion = companionEl && !companionEl.parentElement.classList.contains('hidden') ? companionEl.value.trim() : '';
            try {
                Promise.resolve(this.onIssued({
                    paciente: { id: this.patientData.id, name: this.patientData.name },
                    cert: { text: renderedHTML, html: rawHTML, cid, title, days: val('cert-days'), date: val('cert-start-date'), companion },
                })).catch(e => console.warn('[Atestado] histórico não gravado:', e));
            } catch (e) { console.warn('[Atestado] histórico não gravado:', e); }
        }
    }

    // ── Templates ─────────────────────────────────────────────────────
    async loadTemplates() {
        try {
            const templates = [];
            if (this.soloMode) {
                // Médico sem unidade: só os modelos pessoais, guardados no perfil dele (valem em qualquer aparelho).
                const path = caminhoModelosAtestado(this.userId);
                const snap = await getDocs(collection(db, path)).catch(() => null);
                if (snap) snap.forEach(d => templates.push({ id: d.id, ...d.data(), scope: 'Pessoal', dbPath: path }));
                this.templates = templates.sort((a, b) => (a.name || '').localeCompare(b.name || ''));
                this.renderTemplateSidebar();
                return;
            }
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
                    ${t.title && t.title !== 'ATESTADO MÉDICO' ? `<span class="text-[10px] font-bold text-indigo-600 uppercase">${t.title}</span>` : ''}
                    <p class="text-xs text-gray-500 mt-2 line-clamp-2 italic">"${t.text || ''}"</p>
                </div>
            </div>
        `).join('');
    }

    async handleSaveTemplate() {
        const rawHTML = this.getEditorHTML();
        const plainText = this.getEditorText();
        const title = this.container.querySelector('#cert-title-text')?.value.trim() || 'ATESTADO MÉDICO';
        if (!plainText) return Toast.error("O atestado está vazio.");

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
                    ${this.soloMode ? '' : '<option value="Clínica">🏥 Local (Todos na clínica)</option>'}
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
                const confirmedCertUpdate = await RegexUI.confirm(
                    'Modelo já existe',
                    `Já existe um modelo chamado "${name}" no escopo ${scope}. Deseja atualizá-lo com este novo texto?`,
                    { confirmText: 'Sim, atualizar' }
                );
                if (!confirmedCertUpdate) {
                    return;
                }
            }

            inputName.disabled = true;
            document.getElementById('btn-inline-cert-confirm').innerText = "Salvando...";

            try {
                const safeUid = (window.state && window.state.establishmentId) ? window.state.establishmentId : this.userId;
                const path = this.soloMode ? caminhoModelosAtestado(this.userId)
                    : scope === 'Clínica' ? `institutions/${safeUid}/establishment_cert_templates` : `institutions/${this.userId}/user_cert_templates`;

                const templateData = { name, text: plainText, html: rawHTML, title };

                if (existingTemplate) {
                    await updateDoc(doc(db, path, existingTemplate.id), templateData);
                    Toast.success("Modelo atualizado!");
                } else {
                    await setDoc(doc(collection(db, path)), templateData);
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

    /** Baixa um arquivo com os modelos de atestado pessoais do médico. */
    exportPersonalTemplates() {
        const dados = montarExportacaoAtestado(this.templates);
        if (!dados.modelos.length) return Toast.error('Você ainda não tem modelos de atestado para exportar.');
        const blob = new Blob([JSON.stringify(dados, null, 2)], { type: 'application/json' });
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = `modelos-atestado-${new Date().toISOString().slice(0, 10)}.json`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(a.href), 1000);
        Toast.success(`${dados.modelos.length} modelo(s) exportado(s).`);
    }

    /** Lê um arquivo exportado e grava os modelos como pessoais (nome repetido ganha "(2)"). Devolve true se importou algum. */
    async importPersonalTemplates(file) {
        let lido;
        try { lido = lerImportacaoAtestado(await file.text()); } catch { lido = { erro: 'Não foi possível ler o arquivo.' }; }
        if (lido.erro) { Toast.error(lido.erro); return false; }
        if (!lido.modelos.length) { Toast.error(lido.avisos[0] || 'O arquivo não tem modelos.'); return false; }
        const path = caminhoModelosAtestado(this.userId);
        const nomes = this.templates.map(t => t.name);
        try {
            for (const m of lido.modelos) {
                const name = nomeLivre(m.name, nomes);
                nomes.push(name);
                await setDoc(doc(collection(db, path)), { name, title: m.title, text: m.text, html: m.html });
            }
        } catch (e) {
            console.error('Erro ao importar modelos de atestado:', e);
            Toast.error('Não foi possível importar tudo. Confira a conexão e tente de novo.');
            await this.loadTemplates();
            return false;
        }
        await this.loadTemplates();
        Toast.success(`${lido.modelos.length} modelo(s) importado(s).` + (lido.avisos.length ? ` ${lido.avisos.length} ignorado(s).` : ''));
        return true;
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
                        ${this.soloMode ? `<div class="flex items-center gap-2 mr-auto ml-6">
                            <button id="btn-export-cert-templates" class="text-xs font-bold text-blue-700 border border-blue-300 rounded px-3 py-1.5 hover:bg-blue-50">⬇ Exportar</button>
                            <button id="btn-import-cert-templates" class="text-xs font-bold text-blue-700 border border-blue-300 rounded px-3 py-1.5 hover:bg-blue-50">⬆ Importar</button>
                            <input type="file" id="file-import-cert-templates" accept="application/json,.json" class="hidden">
                        </div>` : ''}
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
                            <p class="text-sm text-gray-600 font-serif leading-relaxed italic whitespace-pre-wrap">${t.text || ''}</p>
                        </div>
                    </td>
                </tr>
            `}).join('');
        };

        renderTable();

        document.getElementById('btn-close-cert-manager').onclick = () => overlay.remove();
        if (this.soloMode) {
            const fileEl = document.getElementById('file-import-cert-templates');
            document.getElementById('btn-export-cert-templates').onclick = () => this.exportPersonalTemplates();
            document.getElementById('btn-import-cert-templates').onclick = () => fileEl.click();
            fileEl.onchange = async () => {
                const f = fileEl.files?.[0];
                fileEl.value = '';
                if (f && await this.importPersonalTemplates(f)) renderTable();
            };
        }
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
                const confirmedCertDelete = await RegexUI.danger(
                    'Excluir Modelo',
                    `Excluir definitivamente o modelo "${t.name}"?`,
                    { confirmText: 'Sim, excluir' }
                );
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
