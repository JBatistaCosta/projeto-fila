// src/ui/PrescriptionModal.js

import { resumoDeReceita } from '../utils/resumoDocumento.js';
import { db, auth } from '../config/firebase.js';
import { caminhoModelosPessoais, montarExportacao, lerImportacao, nomeLivre } from '../utils/modelosReceita.js';
import {
    collection,
    getDocs,
    doc,
    updateDoc,
    setDoc,
    increment,
    deleteDoc // Adicionado para permitir exclusão no Manager
} from "https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js";
import { query, where, limit } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js";
import { getActiveCatalogRef } from '../services/catalogResolver.js';
import {
    searchMedications,
    addToFavorites,
    loadUserFavorites,
    loadInstitutionalStandardizedIds,
    resolveControlType,
    loadActiveCatalog,
    searchGenericPresentations,
} from '../services/medicationSearchService.js';
import { matchCatalog } from '../utils/genericSearch.js';
import { ligarBuscaAlergia } from './AlergiaPicker.js';
import { ligarBuscaPacienteNoCampo } from './PacienteLookup.js';
import { aprimorarCampoData, primeiraDataInvalida } from './CampoData.js';
import { ligarMascara } from './MascaraCampo.js';
import { formatarNomePessoa, nomeParaImpressao } from '../utils/pacientesMedico.js';
import { alergiasDoItem } from '../utils/alergias.js';
import { escapeHtml as esc } from '../utils/escapeHtml.js';
import { isStandardizedForInstitution } from '../utils/standardization.js';
import { inferPrescUnit, composeTotalString, parseTotalString } from '../utils/prescUnits.js';
import { computeTotal } from '../utils/totalCalc.js';
import { getTarjaInfo, getTipoReceita, getReceitaBadge, exigeReceitaEspecial } from '../utils/controlType.js';
import { rankByQuery, medFields } from '../utils/medFuzzy.js';
import { buildMedDisplay, medDisplayLines, findSharedIngredients, formatConcentration, NOME_RECEITA } from '../utils/medDisplay.js';
import { idadeParaTexto } from '../utils/idade.js';
import { suggestAdministration } from '../utils/medSuggest.js';
import { pickedMedFromDataset, restorePickedMed, pickedCardModel } from '../utils/pickedMed.js';
import { validatePosology, composePosology } from '../utils/posology.js';
import { bindPosologyBlocks } from './PosologyBlocks.js';
import { bindBarraComando } from './BarraComando.js';
import { interpretarPosologia } from '../utils/interpretaPosologia.js';
import { bindPartesPosologia } from './PartesPosologia.js';
import { estadoDePartes, parteParaBlocos, substituirParte } from '../utils/partesPosologia.js';
import { bindCasesPanel } from './CasesPanel.js';
import { bindMatrixPicker } from './MatrixPicker.js';
import { bindTotalSigma } from './TotalSigma.js';
import { dosesPerDay, usesDosesPerDay } from '../utils/doseFormulas.js';

// Reexportado: MedicationProfileModal importa daqui
export { getTarjaInfo };

import {
    getMedicationCatalog,
    savePrescriptionTemplate,
    getUserTemplates,
    getInstitutionData,
    incrementMedicationUsage,
    updateMedicationInCatalog
} from '../services/prescriptionService.js';
import { MedicationManager } from './MedicationManager.js';
import { formulaEngine } from '../services/FormulaEngine.js';
import { showFormulaHelp } from './FormulaHelp.js';
import { PrescriptionView } from './PrescriptionView.js';
import { Toast } from './toast.js';
import { getPrescriptionItemBadgeHtml, getSourceBadgeHtml } from '../modules/prescriptionModule.js';
import { formatMedicalName } from '../modules/catalogModule.js';
import { formatBrandName } from '../utils/medicalName.js';
import { receitaParaTexto } from '../utils/receitaTexto.js';
import { ImportReceitaDialog } from './ImportReceitaDialog.js';
import { candidatosDoCatalogo, nomesAlternativos } from '../utils/importCatalogo.js';
import { altoCustoLme, altoCustoNota } from '../utils/altoCusto.js';
import { gruposDoMedicamento } from '../utils/ceafFichas.js';
import { gruposDaLista } from '../utils/ceafLista.js';
import { bodySurfaceArea } from '../utils/bodySurface.js';
import { parseAllergies, describeCondition, ASPECTS } from '../utils/caseLogic.js';
import { applyCasesToItem, buildCaseResult } from '../utils/caseItem.js';
import { recalcReceitaItems } from '../utils/recalcReceita.js';
import { checkReceitaRequirements, isAnabolizante, isValidCid10 } from '../utils/receitaRules.js';
import { bindCidSearch } from './CidSearch.js';
import { searchCid10 } from '../services/cid10SearchService.js';
import { openPrintDocumentsDialog } from './PrintDocumentsDialog.js';
import { buildEmissionPayload, attachCodes, emitirDocumentos, qrDataUrl, mergeDocumentos } from '../services/receitaEmissionService.js';
import { perguntar, avisarErro } from './dialogos.js';

export class PrescriptionModal {
    constructor(firebaseUserId) {
        this.userId = firebaseUserId;
        this.items = [];
        this.medCatalog = [];
        this.templates = [];
        this.container = null;
        this.institutionData = {};
        this.selectedMedication = null;
        // Dados do catálogo do medicamento escolhido na busca (vão para o item da receita)
        this._pickedMed = null;
        this._outsideClickListener = null;
        // Cache para busca multi-fonte (carregados no init)
        this._favoritesCache = new Map();
        this._institutionalIds = new Map();
    }

    async init() {
        const institutionId = window.state?.establishmentId ?? null;

        // Dispara o carregamento do Catálogo, dos Protocolos, da Instituição e dos caches EM PARALELO!
        const [catalogData, _, instData] = await Promise.all([
            getMedicationCatalog().catch(() => []),
            this.loadTemplates(), // Chama os templates sem travar o resto
            // Módulo Prescrição do médico (sem unidade): o cabeçalho vem do local escolhido, não de uma instituição
            this.institutionOverride ? Promise.resolve(this.institutionOverride) : getInstitutionData(this.userId).catch(() => null)
        ]);

        this.medCatalog = catalogData || [];

        // Ordena catálogo: Mais usados primeiro -> Depois ordem alfabética
        this.medCatalog.sort((a, b) => {
            const countA = a.usageCount || 0;
            const countB = b.usageCount || 0;
            if (countA !== countB) return countB - countA;
            return a.name.localeCompare(b.name);
        });

        if (instData) this.institutionData = instData;

        // Pré-carrega caches de busca multi-fonte em background (não bloqueia abertura do modal)
        Promise.all([
            loadUserFavorites(this.userId).catch(() => new Map()),
            loadInstitutionalStandardizedIds(institutionId).catch(() => new Map()),
        ]).then(([favMap, stdIds]) => {
            this._favoritesCache = favMap;
            this._institutionalIds = stdIds;
        });
    }

    open(patientData, isViewOnly = false) {
        this.patientData = patientData;
        this.items = [];
        this._isViewOnly = isViewOnly;
        this._prescricaoId = null;   // id estável da receita nesta abertura (emissão de QR e Salvar usam o mesmo)
        this._emitted = [];          // documentos (QR) emitidos nesta abertura

        this.render(patientData);
        // Sem unidade não há atendimento para anexar a receita: some o "Salvar no atend."
        if (this.soloMode) this.container.querySelector('#btn-save-presc')?.classList.add('hidden');
        if (!isViewOnly) this.bindPatientLookup();

        if (isViewOnly) {
            // 1. Badge no título
            const titleEl = this.container.querySelector('#presc-modal-title, .presc-modal-title, h2, h3');
            if (titleEl) {
                titleEl.innerHTML += ` <span class="ml-2 text-xs font-bold bg-blue-100 text-blue-700 border border-blue-300 px-2 py-0.5 rounded-full">[VISUALIZAÇÃO]</span>`;
            }
            // 2. Desabilita todos os campos editáveis
            this.container.querySelectorAll('.pos-chip').forEach(el => { el.disabled = true; el.classList.add('opacity-60', 'cursor-not-allowed'); });
            this.container.querySelectorAll('input, select, textarea').forEach(el => {
                el.disabled = true;
                el.classList.add('opacity-60', 'cursor-not-allowed');
            });
            // 3. Oculta botões de ação (salvar, adicionar)
            const hideIds = ['btn-save-presc', 'btn-add-med', 'btn-add-obs', 'btn-save-template', 'btn-manage-meds', 'btn-open-templates', 'btn-insert-bullet', 'btn-show-help', 'btn-pos-generate', 'btn-import-receita', 'btn-recalc-doses', 'btn-clear-presc'];
            hideIds.forEach(id => {
                const el = this.container.querySelector(`#${id}`);
                if (el) el.classList.add('hidden');
            });
            return; // Skip draft recovery in view mode
        }

        // RECUPERAÇÃO DE RASCUNHO (somente em modo de edição)
        const draftKey = `draft_presc_${patientData.id || 'novo'}`;
        const draftRaw = localStorage.getItem(draftKey);

        if (draftRaw) {
            try {
                const draft = JSON.parse(draftRaw);
                if (draft.items) { this.items = draft.items; this.refreshList(); }
                if (draft.weight) { const el = document.getElementById('presc-weight'); if (el) el.value = draft.weight; }
                if (draft.address) { const el = document.getElementById('presc-address'); if (el) el.value = draft.address; }
                Toast.info("Rascunho anterior recuperado!");
            } catch (e) { /* draft corrompido — ignora */ }
        }
        this.bindBodyMetrics();
        this.bindTestMode();
        document.getElementById('presc-cpf')?.addEventListener('input', () => this.updateRequirementsNote());
        this.bindNoCpfFields();
        // CID-10 do item: pesquisa no catálogo oficial, com atalhos dos diagnósticos do atendimento
        this._cidSearch = bindCidSearch(this.container, {
            search: (term) => searchCid10(term),
            getSuggestions: () => this.patientData?.diagnoses || [],
        });
        this.updateRequirementsNote();
    }

    /** CPF do profissional prescritor, guardado em "Dados do profissional" (doctorSettings, neste computador). */
    getPrescriberCpf() {
        try { return JSON.parse(localStorage.getItem('doctorSettings') || '{}').cpf || ''; } catch { return ''; }
    }

    /** Sem CPF: passaporte (estrangeiro) ou justificativa da ausência do documento, conforme o modo escolhido. */
    readNoCpfFields() {
        const mode = document.getElementById('presc-nocpf-mode')?.value || '';
        const v = (id) => (document.getElementById(id)?.value || '').trim();
        return {
            passaporte: mode === 'passaporte' ? v('presc-passaporte') : '',
            passaportePais: mode === 'passaporte' ? v('presc-passaporte-pais') : '',
            justificativaSemCpf: mode === 'justificativa' ? v('presc-justificativa') : '',
        };
    }

    /** Mostra os campos "Sem CPF" quando a receita exige CPF e ele não foi informado (ou já há passaporte/justificativa). */
    bindNoCpfFields() {
        const mode = document.getElementById('presc-nocpf-mode');
        const show = () => {
            const m = mode?.value || '';
            const pass = document.getElementById('presc-passaporte-wrap');
            const just = document.getElementById('presc-just-wrap');
            if (pass) pass.style.display = m === 'passaporte' ? 'inline-flex' : 'none';
            if (just) just.style.display = m === 'justificativa' ? 'inline-flex' : 'none';
            this.updateRequirementsNote();
        };
        mode?.addEventListener('change', show);
        ['presc-passaporte', 'presc-passaporte-pais', 'presc-justificativa'].forEach(id =>
            document.getElementById(id)?.addEventListener('input', () => this.updateRequirementsNote()));
    }

    /** Dados obrigatórios conforme os medicamentos da receita (CPF do paciente e do prescritor, e o CID-10 de cada anabolizante). */
    checkRequirements() {
        return checkReceitaRequirements({
            items: this.items,
            patientCpf: document.getElementById('presc-cpf')?.value || '',
            prescriberCpf: this.getPrescriberCpf(),
            ...this.readNoCpfFields(),
        });
    }

    /** Mostra, sob o cabeçalho, o que falta preencher e marca os campos obrigatórios. */
    updateRequirementsNote() {
        const note = document.getElementById('presc-req-note');
        if (!note) return;
        const r = this.checkRequirements();
        note.classList.toggle('hidden', r.problems.length === 0);
        const nc = this.readNoCpfFields();
        const hasCpf = !!(document.getElementById('presc-cpf')?.value || '').replace(/\D/g, '');
        const row = document.getElementById('presc-nocpf-row');
        if (row) row.style.display = (r.needs.patientCpf && !hasCpf) || nc.passaporte || nc.justificativaSemCpf ? '' : 'none';
        note.innerHTML = r.problems.map(p => `⚠ ${esc(p)}`).join('<br>');
        const mark = (id, bad) => document.getElementById(id)?.classList.toggle('border-red-400', !!bad);
        mark('presc-cpf', r.needs.patientCpf && r.problems.some(p => p.includes('do paciente')));
    }

    /** Modo teste (interruptor no cabeçalho): deixa copiar/imprimir sem nome do paciente e não grava histórico nem cadastra paciente. */
    isTestMode() {
        return !!document.getElementById('presc-test-mode')?.checked;
    }

    bindTestMode() {
        const box = document.getElementById('presc-test-mode');
        const wrap = document.getElementById('presc-test-wrap');
        if (!box) return;
        box.addEventListener('change', () => {
            wrap?.classList.toggle('bg-amber-100', box.checked);
            wrap?.classList.toggle('border-amber-400', box.checked);
            wrap?.classList.toggle('text-amber-700', box.checked);
            document.getElementById('presc-name-req')?.classList.toggle('hidden', box.checked);   // sem nome é permitido no modo teste
            if (box.checked) {
                document.getElementById('presc-name')?.classList.remove('border-red-400');
                Toast.info('Modo teste ligado: dá para copiar e imprimir sem nome do paciente. Nada é gravado no histórico.', 6000);
            }
            this.updateRequirementsNote?.();
        });
    }

    /** Bloqueia salvar/imprimir enquanto faltar dado obrigatório. */
    ensureRequirements() {
        const dataRuim = primeiraDataInvalida(this.container);
        if (dataRuim) { Toast.error(dataRuim); return false; }
        if (!this.isTestMode() && !(document.getElementById('presc-name')?.value || '').trim()) {
            document.getElementById('presc-name')?.classList.add('border-red-400');
            Toast.error("Informe o nome do paciente.");
            return false;
        }
        this.updateRequirementsNote();
        const r = this.checkRequirements();
        if (!r.ok) { Toast.error(r.problems[0]); return false; }
        (this.items || []).forEach(i => this._avisarAlergia(i));   // receita aberta do histórico/uso contínuo não passa por _insertItem
        return true;
    }

    /**
     * Campo Nome também é de busca: se quem abriu a receita definiu `patientSearch(termo)` (devolve [{ paciente, detalhe }]),
     * digitar mostra os pacientes cadastrados e escolher um preenche os dados. Digitar outro nome depois solta o vínculo.
     */
    bindPatientLookup() {
        if (typeof this.patientSearch !== 'function') return;
        const input = this.container.querySelector('#presc-name');
        if (!input) return;
        const idAtual = this.patientData?.id;
        this._lookup = ligarBuscaPacienteNoCampo({
            input,
            idLista: 'presc-patient-lookup',
            buscar: (t) => this.patientSearch(t),
            aoEscolher: (c) => this.applyPatient(c),
            aoCadastrar: typeof this.patientCreate === 'function' ? (n) => this.patientCreate(n) : null,
            aoSoltar: () => {
                this.patientData = { ...this.patientData, id: 'novo' };
                this.clearPatientFields();   // não deixa dados do paciente escolhido sob outro nome
            },
            revelado: () => this.revealSensitive === true,
            definirRevelado: (v) => { this.revealSensitive = v; if (typeof this.onRevealChange === 'function') this.onRevealChange(v); },
            vinculadoA: idAtual && idAtual !== 'novo' ? input.value.trim() : null,   // receita aberta já com paciente escolhido
        });
    }

    /** Aviso embaixo do peso (ex.: peso medido há mais de 6 meses). Vazio remove. Só informa; não bloqueia. */
    showWeightNote(text) {
        const w = document.getElementById('presc-weight');
        if (!w) return;
        let n = document.getElementById('presc-weight-note');
        if (!text) { n?.remove(); return; }
        if (!n) { n = document.createElement('div'); n.id = 'presc-weight-note'; n.style.cssText = 'font-size:11px;color:#92400e;background:#fef3c7;border-radius:4px;padding:2px 6px;margin-top:2px'; w.parentElement.appendChild(n); }
        n.textContent = '⚠ ' + text;
    }

    /** Limpa os campos do paciente (menos o nome) ao trocar de paciente. */
    clearPatientFields() {
        this.showWeightNote('');
        ['presc-gender', 'presc-cpf', 'presc-weight', 'presc-height', 'presc-allergies', 'presc-address', 'presc-passaporte', 'presc-passaporte-pais', 'presc-nocpf-mode'].forEach(id => {
            const el = document.getElementById(id);
            if (el && el.value) { el.value = ''; el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); }
        });
        const dob = document.getElementById('presc-dob');
        if (dob) { dob.value = ''; const idade = document.getElementById('presc-age'); if (idade) idade.textContent = ''; }
        this.updateRequirementsNote?.();
    }

    /** Coloca os dados de um paciente cadastrado nos campos da receita e liga a receita a ele. */
    applyPatient(p) {
        const set = (id, v) => { const el = document.getElementById(id); if (el) { el.value = v ?? ''; el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); } };
        set('presc-name', p.name);
        set('presc-gender', p.gender);
        set('presc-cpf', p.cpf);
        set('presc-weight', p.weight);
        this.showWeightNote(p.weightNote);
        set('presc-height', p.height);
        set('presc-allergies', p.allergies);
        set('presc-address', p.address);
        const dob = document.getElementById('presc-dob');
        if (dob) {
            dob.value = p.birthdate || '';
            const idade = document.getElementById('presc-age');
            if (idade) idade.textContent = p.birthdate ? this.calculateDisplayAge(p.birthdate) : '';
        }
        if (p.passaporte) {
            set('presc-nocpf-mode', 'passaporte');
            set('presc-passaporte', p.passaporte);
            set('presc-passaporte-pais', p.passaportePais);
        }
        this.patientData = { ...this.patientData, id: p.id };
        this._lookup?.definirVinculo(p.name);
        this.updateRequirementsNote?.();
        Toast.success(`Dados de ${p.name} carregados.`);
    }

    /** Superfície corporal (SC) mostrada no cabeçalho; recalcula ao mudar peso, altura ou fórmula. */
    bindBodyMetrics() {
        const ids = ['presc-weight', 'presc-height', 'presc-bsa-formula'];
        const update = () => {
            const out = document.getElementById('presc-bsa');
            if (!out) return;
            const w = parseFloat(String(document.getElementById('presc-weight')?.value || '').replace(',', '.'));
            const h = parseFloat(String(document.getElementById('presc-height')?.value || '').replace(',', '.'));
            const f = document.getElementById('presc-bsa-formula')?.value || 'mosteller';
            const sc = bodySurfaceArea(w, h, f);
            out.textContent = sc ? `${String(sc).replace('.', ',')} m²` : '—';
        };
        ids.forEach(id => {
            const el = document.getElementById(id);
            if (el) { el.addEventListener('input', update); el.addEventListener('change', update); }
        });
        update();
        // Data de nascimento digitada à mão (ex.: receita avulsa): atualiza a idade mostrada
        const dob = document.getElementById('presc-dob');
        if (dob) {
            const mostrarIdade = () => { const idade = document.getElementById('presc-age'); if (idade) idade.textContent = dob.value ? this.calculateDisplayAge(dob.value) : ''; this.updateRequirementsNote?.(); };
            dob.addEventListener('input', mostrarIdade);
            dob.addEventListener('change', mostrarIdade);
        }
    }

    /** Coloca a prescrição de um caso nos campos da receita (usage, total e blocos); null limpa os campos. */
    loadCaseRx(rx) {
        const usage = document.getElementById('input-med-usage');
        const qty = document.getElementById('input-med-qty');
        const unit = document.getElementById('input-med-unit');
        this._totalSigma?.hide();
        if (!rx) {
            if (usage) usage.value = '';
            if (qty) qty.value = '';
            if (unit) unit.value = '';
            this.clearStructuredPosology();
            return;
        }
        this.fillStructuredPosology(rx.posology || null, rx.posology?.in_sync ? String(rx.usage || '').trim() : '');
        if (usage) usage.value = rx.usage || '';
        if (qty) qty.value = rx.qty || '';
        if (unit) unit.value = rx.unit || '';
    }

    /** Dados do paciente usados pelos casos (idade em anos, peso, altura, SC, alergias). */
    /**
     * Modo página (módulo Prescrição do médico): a receita ocupa a página inteira em vez de janela.
     * O CSS fica em prescricao.html (`body.presc-page-on`). A identificação fica larga no topo; ao rolar, some e aparece uma
     * barra fina fixa (nome, idade, peso, altura, alergias). A barra de ações fica fixa embaixo. Os campos são os mesmos da janela.
     */
    setupPageMode() {
        const card = this.container.querySelector('#presc-modal-overlay > div');
        const header = card?.firstElementChild;
        const ident = this.container.querySelector('fieldset');
        const footer = card?.lastElementChild;
        if (!card || !header || !ident || !footer) return;
        card.id = 'presc-card';
        document.body.classList.add('presc-page-on');
        window.scrollTo(0, 0);

        const voltar = this.container.querySelector('#btn-close-modal');
        if (voltar) { voltar.innerHTML = '← Voltar'; voltar.className = 'text-sm font-bold text-blue-700 hover:bg-blue-50 border border-blue-200 rounded px-3 py-1'; voltar.title = 'Voltar para o módulo Prescrição'; }

        // Cabeçalho + barra fina dentro de um bloco fixo no topo
        const sticky = document.createElement('div');
        sticky.id = 'presc-sticky-top';
        header.replaceWith(sticky);
        sticky.appendChild(header);
        const bar = document.createElement('div');
        bar.id = 'presc-thin-bar';
        bar.hidden = true;
        sticky.appendChild(bar);
        footer.id = 'presc-sticky-bottom';

        const count = document.createElement('span');
        count.id = 'presc-count';
        count.className = 'text-xs text-gray-500 font-semibold';
        footer.querySelector('#btn-print')?.parentElement?.prepend(count);

        // Atestado do mesmo paciente (módulo do médico): a receita fica guardada por trás e volta como estava
        const certBtn = this.container.querySelector('#btn-open-cert');
        if (certBtn && typeof this.onOpenCertificate === 'function') {
            certBtn.style.display = '';
            certBtn.onclick = () => this.onOpenCertificate({
                id: this.patientData?.id,
                name: document.getElementById('presc-name')?.value || '',
                birthdate: document.getElementById('presc-dob')?.value || '',
                cpf: document.getElementById('presc-cpf')?.value || '',
                weight: document.getElementById('presc-weight')?.value || '',
                height: document.getElementById('presc-height')?.value || '',
                allergies: document.getElementById('presc-allergies')?.value || '',
                testMode: this.isTestMode(),
            });
        }

        // LME (medicamento de alto custo do SUS): só no módulo do médico; abre a janela de conferência com os itens da receita que têm o selo LME
        const lmeBtn = this.container.querySelector('#btn-open-lme');
        if (lmeBtn && typeof this.onOpenLme === 'function') {
            lmeBtn.style.display = '';
            lmeBtn.onclick = () => this.onOpenLme({
                id: this.patientData?.id,
                name: document.getElementById('presc-name')?.value || '',
                weight: document.getElementById('presc-weight')?.value || '',
                height: document.getElementById('presc-height')?.value || '',
                cpf: document.getElementById('presc-cpf')?.value || '',
                items: this.items,
            });
        }

        // Esquema do tratamento (módulo do médico): folha gráfica para o paciente, feita da própria receita
        const planoBtn = this.container.querySelector('#btn-open-plano');
        if (planoBtn && this.soloMode) {
            planoBtn.style.display = '';
            planoBtn.onclick = () => this.imprimirPlanoTratamento();
        }

        const val = (id) => (document.getElementById(id)?.value || '').trim();
        const chip = (txt, cls = '') => `<span class="pb-chip ${cls}">${esc(txt)}</span>`;
        const refresh = () => {
            const dob = val('presc-dob');
            const idade = dob ? this.calculateDisplayAge(dob) : '';
            const w = val('presc-weight'), h = val('presc-height'), al = val('presc-allergies');
            bar.innerHTML = `<b class="pb-name">${esc(val('presc-name') || 'Sem nome')}</b>`
                + chip(idade || 'sem idade', idade ? '' : 'pb-warn')
                + chip(w ? `${w} kg` : 'sem peso', w ? '' : 'pb-warn')
                + chip(h ? `${h} cm` : 'sem altura', h ? '' : 'pb-warn')
                + (al ? chip(`⚠ ${al}`, 'pb-allergy') : '')
                + '<button type="button" id="presc-bar-edit" class="pb-edit">✎ editar</button>';
            bar.querySelector('#presc-bar-edit').onclick = () => { window.scrollTo({ top: 0, behavior: 'smooth' }); setTimeout(() => document.getElementById('presc-name')?.focus(), 300); };
            const n = this.items.filter(i => !i.isObs).length;
            count.textContent = n ? `${n} ${n === 1 ? 'item' : 'itens'}` : '';
        };
        this._refreshPageBar = refresh;
        ['input', 'change'].forEach(ev => this.container.addEventListener(ev, refresh));
        refresh();
        this.setupGuidedEntry();

        // Barra fina só aparece depois que a identificação saiu da tela por cima
        this._barObserver = new IntersectionObserver(([e]) => { bar.hidden = e.isIntersecting || e.boundingClientRect.top >= 0; }, { threshold: 0 });
        this._barObserver.observe(ident);

        this._teardownPage = () => {
            this._barObserver?.disconnect();
            document.body.classList.remove('presc-page-on');
            this._teardownPage = null;
            this._refreshPageBar = null;
            this._guided = false;
        };
    }

    // ── Entrada guiada (só na página do médico) ───────────────────────────────
    // Guiada: só a busca aparece; ao escolher o medicamento surgem Total e Posologia; ao adicionar, o item sobe para a
    // lista e a caixa de busca volta vazia para o fim. Clássica: painel completo acima da lista. Os campos são os mesmos.

    _guidedOn() { return !!this.pageMode && this._guided === true; }

    /** Insere o item novo: no lugar do item que está sendo editado (modo guiado) ou no fim da lista. */
    _insertItem(item) {
        if (this._editAt != null) {
            this.items.splice(Math.min(this._editAt, this.items.length), 0, item);
            this._editAt = null; this._editItem = null;
        } else {
            this.items.push(item);
        }
        this._avisarAlergia(item);
    }

    /** Só avisa (nunca bloqueia): o medicamento tem o mesmo ativo, ou ativo da classe, de uma alergia do paciente. */
    _avisarAlergia(item) {
        const achadas = alergiasDoItem(item, document.getElementById('presc-allergies')?.value || '');
        if (achadas.length) Toast.warning(`⚠ Paciente com alergia a ${achadas.join(', ')}: confira "${item.name}" antes de prescrever.`);
    }

    /** Mostra só a busca (recolhido) ou o painel inteiro, conforme o modo e o que já foi escolhido. */
    _guidedSync() {
        const panel = document.getElementById('presc-add-panel');
        if (!panel) return;
        const guided = this._guidedOn();
        const name = document.getElementById('input-med-name');
        const expanded = !guided || !!this._pickedMed || name?.dataset.freeText === 'true' || this._editAt != null || this._guidedForce === true;
        panel.classList.toggle('pg-guided', guided);
        panel.classList.toggle('pg-collapsed', guided && !expanded);
        const banner = document.getElementById('presc-edit-banner');
        if (banner) banner.style.display = this._editItem ? 'flex' : 'none';
        const toggle = document.getElementById('presc-entry-toggle');
        toggle?.querySelectorAll('[data-m]').forEach(b => b.classList.toggle('pe-on', (b.dataset.m === 'guiada') === guided));
    }

    /** Tira a caixa de dentro da lista (antes de a lista ser redesenhada). */
    _guidedDock() {
        const panel = document.getElementById('presc-add-panel');
        const list = document.getElementById('medication-list');
        const section = document.getElementById('presc-items-section');
        if (panel && list && section && list.contains(panel)) section.after(panel);
    }

    /** Põe a caixa de busca no lugar certo: depois da lista (guiado), no lugar do item em edição, ou acima da lista (clássico). */
    _guidedPlace() {
        const panel = document.getElementById('presc-add-panel');
        const list = document.getElementById('medication-list');
        const section = document.getElementById('presc-items-section');
        if (!panel || !list || !section) return;
        if (!this._guidedOn()) { if (panel.nextElementSibling !== section) section.before(panel); return; }
        if (this._editAt != null) {
            const rows = [...list.querySelectorAll(':scope > .med-item-draggable')];
            const ref = rows[this._editAt];
            if (ref) ref.before(panel); else list.appendChild(panel);
            return;
        }
        if (panel.previousElementSibling !== section) section.after(panel);
    }

    /** Rola a página para a caixa de busca ficar visível (o rodapé fixo não a cobre). */
    _guidedReveal() {
        if (!this._guidedOn()) return;
        const panel = document.getElementById('presc-add-panel');
        setTimeout(() => panel?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }), 50);
    }

    /** O item que estava em edição volta para o lugar dele, sem mudanças. */
    _restoreEditItem() {
        if (!this._editItem) return;
        this.items.splice(Math.min(this._editAt, this.items.length), 0, this._editItem);
        this._editAt = null; this._editItem = null;
    }

    /** Cancela a edição no lugar: o item volta como estava e a caixa de busca é esvaziada. */
    _cancelEdit() {
        this._restoreEditItem();
        this._guidedResetForm();
        this.refreshList();
        this._guidedSync();
        this._guidedReveal();
    }

    _guidedResetForm() {
        const set = (id, v) => { const el = document.getElementById(id); if (el) el.value = v; };
        set('input-med-name', ''); set('input-med-usage', ''); set('input-med-qty', ''); set('input-med-unit', '');
        set('input-med-special', 'false');
        const name = document.getElementById('input-med-name');
        if (name) { name.dataset.fromCatalog = ''; }
        this.selectedMedication = null;
        this._clearPicked();
        this._totalSigma?.hide();
        this.clearStructuredPosology();
        this._cases?.clear();
        this._cidSearch?.clear();
        document.getElementById('med-selected-card')?.classList.add('hidden');
        document.getElementById('med-name-input-wrapper')?.classList.remove('hidden');
        document.getElementById('btn-clear-med-name')?.classList.add('hidden');
        this._guidedForce = false;
        this._guidedEndFreeText();
    }

    /** Guiado: cada item novo começa pela busca; o "texto livre" é desligado depois de adicionar. */
    _guidedEndFreeText() {
        if (!this._guidedOn()) return;
        const name = document.getElementById('input-med-name');
        const btn = document.getElementById('btn-free-text');
        document.getElementById('search-results-ambulatory')?.classList.add('hidden');
        if (name) name.dataset.freeText = '';
        btn?.classList.remove('border-solid', 'border-blue-400', 'text-blue-600');
        btn?.classList.add('border-dashed', 'border-gray-300', 'text-gray-400');
    }

    /** Liga o interruptor Guiada | Clássica e os atalhos de teclado (Enter escolhe/adiciona, Esc cancela). */
    setupGuidedEntry() {
        let saved = null;
        try { saved = localStorage.getItem('presc_entry_mode'); } catch (_) {}
        this._guided = saved !== 'classica';
        this._editAt = null; this._editItem = null; this._guidedForce = false;

        const wrap = this.container.querySelector('#presc-test-wrap');
        const toggle = document.createElement('span');
        toggle.id = 'presc-entry-toggle';
        toggle.className = 'pe-toggle';
        toggle.title = 'Guiada: só a busca aparece e o restante surge depois de escolher o medicamento. Clássica: painel completo.';
        toggle.innerHTML = '<span class="pe-label">Entrada:</span><button type="button" data-m="guiada">Guiada</button><button type="button" data-m="classica">Clássica</button>';
        (wrap?.parentElement || this.container.querySelector('#presc-sticky-top > *'))?.insertBefore(toggle, wrap?.nextSibling || null);
        toggle.querySelectorAll('[data-m]').forEach(b => b.onclick = () => {
            if (this._editItem) this._cancelEdit();
            this._guided = b.dataset.m === 'guiada';
            try { localStorage.setItem('presc_entry_mode', b.dataset.m); } catch (_) {}
            this.refreshList();
            this._guidedSync();
            this._guidedReveal();
        });
        this.container.querySelector('#btn-cancel-edit')?.addEventListener('click', () => this._cancelEdit());

        this.container.addEventListener('keydown', (e) => {
            if (!this._guidedOn() || e.isComposing) return;
            const panel = document.getElementById('presc-add-panel');
            if (!panel || !panel.contains(e.target)) return;
            const results = document.getElementById('search-results-ambulatory');
            const resultsOpen = results && !results.classList.contains('hidden');
            const nameEl = document.getElementById('input-med-name');
            if (e.key === 'Escape') {
                if (resultsOpen) { results.classList.add('hidden'); e.preventDefault(); return; }
                if (this._editItem) { e.preventDefault(); this._cancelEdit(); return; }
                const card = document.getElementById('med-selected-card');
                if (card && !card.classList.contains('hidden')) { e.preventDefault(); document.getElementById('btn-clear-selected-card')?.click(); return; }
                if (nameEl?.value) { e.preventDefault(); document.getElementById('btn-clear-med-name')?.click(); nameEl.focus(); }
                return;
            }
            if (e.key !== 'Enter') return;
            if (e.target === nameEl) {
                e.preventDefault();
                if (this._pickedMed) return;
                const first = results?.querySelector('.med-option');
                if (resultsOpen && first) { first.click(); return; }
                if (nameEl.value.trim() && nameEl.dataset.freeText !== 'true') document.getElementById('btn-free-text')?.click();
                return;
            }
            const expanded = !panel.classList.contains('pg-collapsed');
            if (!expanded) return;
            if (e.target.id === 'input-med-qty' || e.ctrlKey || e.metaKey) { e.preventDefault(); this.handleAddMedication(); }
        });

        this._guidedPlace();
        this._guidedSync();
    }

    /** Esvazia a receita em montagem (itens e rascunho); dados do paciente ficam. Pede confirmação. */
    async clearPrescription() {
        if (!this.items.length) return Toast.info('A receita já está vazia.');
        const n = this.items.length;
        if (!(await perguntar('Limpar a receita?', `Os ${n} ${n === 1 ? 'item será removido' : 'itens serão removidos'}. Os dados do paciente continuam. Não dá para desfazer.`, { confirmar: 'Sim, limpar', perigo: true }))) return;
        this.items = [];
        this.refreshList();
        Toast.success('Receita limpa.');
    }

    /** Refaz as fórmulas e os casos dos itens da lista com o peso, altura e idade atuais; mostra antes e depois e só aplica se confirmar. */
    recalcDoses() {
        const weightVal = document.getElementById('presc-weight')?.value || '';
        const dobVal = document.getElementById('presc-dob')?.value || '';
        const patient = this.readPatientForCases();
        const r = recalcReceitaItems(this.items, {
            resolve: (text, posCtx) => this.resolveFormulas(text, weightVal, dobVal, posCtx),
            applyCases: (item) => applyCasesToItem(item, patient),
        });
        if (!r.changes.length && !r.skipped.length) {
            return Toast.info(r.unchanged ? 'As doses já estão corretas para este paciente.' : 'Nenhum item usa fórmula nem casos para recalcular.');
        }
        const li = (html) => `<li class="py-1 border-b border-gray-100 text-xs">${html}</li>`;
        const overlay = document.createElement('div');
        overlay.className = 'fixed inset-0 z-[10000] flex items-center justify-center bg-black/40 p-4';
        overlay.innerHTML = `<div class="bg-white rounded-xl shadow-xl max-w-lg w-full max-h-[80vh] flex flex-col">
            <div class="px-5 py-3 border-b border-gray-100 font-bold text-gray-700">Recalcular doses com peso ${esc(weightVal || '--')} kg</div>
            <div class="px-5 py-3 overflow-y-auto text-gray-700">
                ${r.changes.length ? `<div class="text-[11px] font-bold uppercase text-gray-400 mb-1">Vão mudar</div><ul>${r.changes.map((c) => li(`<b>${esc(c.name)}</b>: ${esc(c.before)} → <b class="text-emerald-700">${esc(c.after)}</b>`)).join('')}</ul>` : ''}
                ${r.alerts.length ? `<div class="text-[11px] font-bold uppercase text-amber-600 mt-3 mb-1">Confira</div><ul>${r.alerts.map((a) => li(`⚠️ <b>${esc(a.name)}</b>: ${esc(a.message)}`)).join('')}</ul>` : ''}
                ${r.skipped.length ? `<div class="text-[11px] font-bold uppercase text-red-500 mt-3 mb-1">Não recalculados</div><ul>${r.skipped.map((s) => li(`<b>${esc(s.name)}</b>: ${esc(s.reason)}`)).join('')}</ul>` : ''}
            </div>
            <div class="px-5 py-3 border-t border-gray-100 flex justify-end gap-2">
                <button type="button" data-act="cancel" class="px-4 py-2 rounded-lg text-xs font-bold text-gray-500 hover:bg-gray-100">${r.changes.length ? 'Cancelar' : 'Fechar'}</button>
                ${r.changes.length ? '<button type="button" data-act="apply" class="px-4 py-2 rounded-lg text-xs font-bold bg-emerald-600 text-white hover:bg-emerald-700">Aplicar novas doses</button>' : ''}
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
        document.body.appendChild(overlay);
    }

    readPatientForCases() {
        const ctx = this.prepareContext(document.getElementById('presc-weight')?.value || '', document.getElementById('presc-dob')?.value || '');
        const h = parseFloat(String(document.getElementById('presc-height')?.value || '').replace(',', '.'));
        const f = document.getElementById('presc-bsa-formula')?.value || 'mosteller';
        const peso = ctx.peso > 0 ? ctx.peso : null;
        return {
            idade: document.getElementById('presc-dob')?.value ? ctx.anos + ctx.meses % 12 / 12 : null,
            peso,
            altura: h > 0 ? h : null,
            sc: bodySurfaceArea(peso, h > 0 ? h : null, f),
            alergias: parseAllergies(document.getElementById('presc-allergies')?.value || ''),
        };
    }

    render(p) {
        const ageDisplay = p.birthdate ? this.calculateDisplayAge(p.birthdate) : '';
        const html = PrescriptionView.getModalHTML(p, ageDisplay, this.medCatalog);

        this.container = document.createElement('div');
        this.container.innerHTML = html;
        document.body.appendChild(this.container);
        ligarMascara(document.getElementById('presc-cpf'), 'cpf');
        aprimorarCampoData(document.getElementById('presc-dob'), { nascimento: true });   // digitar/colar dd/mm/aaaa; futuro não vale

        this.bindEvents();
        this.refreshList();
        if (this.pageMode) this.setupPageMode();

        this.renderTemplateSidebar();

        // ATIVA O EDITOR INTELIGENTE NOS CAMPOS DE FÓRMULA
        const usageInput = this.container.querySelector('#input-med-usage');
        const totalInput = this.container.querySelector('#input-med-qty'); // campo Qty do novo total dividido

        this.enableAutoClose(usageInput);
        this.enableAutoClose(totalInput);

        // Preview de fórmulas
        this.enableFormulaPreview(usageInput, 'preview-usage');
        this.enableFormulaPreview(totalInput, 'preview-total');
    }

    enableAutoClose(input) {
        if (!input) return;
        input.addEventListener('keydown', (e) => {
            if (e.key === '(') {
                e.preventDefault();
                const start = input.selectionStart;
                const end = input.selectionEnd;
                const val = input.value;

                input.value = val.substring(0, start) + "()" + val.substring(end);
                input.selectionStart = input.selectionEnd = start + 1;

                input.dispatchEvent(new Event('input'));
            }
        });
    }

    /** Esquece o medicamento escolhido na busca (e as sugestões de via/unidade que vieram dele). */
    _clearPicked() {
        if (this._pickedMed) { this._posology?.setSuggestions(null); this._totalSigma?.hide(); }
        this._pickedMed = null;
        this.updateCidRequirement();
        this._guidedSync?.();
    }

    /**
     * Mostra (ou esconde) o card do medicamento vinculado no lugar do campo de nome.
     * Usado ao escolher na busca e ao editar um item que já tem o código do medicamento.
     */
    _showPickedCard(name) {
        const card       = document.getElementById('med-selected-card');
        const cardName   = document.getElementById('med-selected-card-name');
        const cardDet    = document.getElementById('med-selected-card-detail');
        const cardBadges = document.getElementById('med-selected-card-badges');
        const wrapper    = document.getElementById('med-name-input-wrapper');
        if (!card || !cardName) return;

        if (!this._pickedMed) {
            card.classList.add('hidden');
            wrapper?.classList.remove('hidden');
            this._guidedSync?.();
            return;
        }

        // Três níveis: marca + concentração (pt-BR), apresentação em itálico e, abaixo, as substâncias
        const model = pickedCardModel(this._pickedMed, name);
        cardName.innerHTML = `${esc(model.title)}`
            + (model.presentation ? ` <span class="text-xs italic font-normal text-blue-500">${esc(model.presentation)}</span>` : '');
        if (cardDet) {
            cardDet.textContent = model.substances || (model.favorite ? '★ Favorito pessoal' : '');
            cardDet.classList.toggle('text-xs', !!model.substances);
        }
        if (cardBadges) {
            const badgeCls = 'inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold border';
            cardBadges.innerHTML = model.badges.map(b =>
                `<span class="${badgeCls} ${b.cls}"${b.title ? ` title="${esc(b.title)}"` : ''}>${esc(b.text)}</span>`
            ).join('');
        }
        wrapper?.classList.add('hidden');
        card.classList.remove('hidden');
        this._guidedSync?.();
    }

    /** O medicamento escolhido é anabolizante (C5)? Então o CID-10 do item é obrigatório (asterisco no campo). */
    updateCidRequirement() {
        const need = isAnabolizante(this._pickedMed?.control_type);
        document.getElementById('med-cid-req')?.classList.toggle('hidden', !need);
        return need;
    }

    /**
     * Dados para o Σ do Total: posologia estruturada válida e dose numérica (resolvendo fórmula com peso/idade).
     * `problems` explica o que falta.
     */
    _totalInput() {
        const posology = this.readStructuredPosology();
        if (!posology) return { problems: ['Monte a posologia em blocos (dose, frequência e duração) para calcular o total.'] };
        const errors = validatePosology(posology);
        if (errors.length) return { problems: [errors[0]] };

        const weightVal = document.getElementById('presc-weight')?.value || '';
        const dobVal = document.getElementById('presc-dob')?.value || '';
        let doseText = String(posology.dose?.qty ?? '');
        if (doseText.includes('${')) {
            const r = this.resolveFormulas(doseText, weightVal, dobVal, { doses_dia: dosesPerDay(posology.frequency) });
            if (r.problems.length) return { problems: [`Dose: ${r.problems[0]}`] };
            doseText = r.text;
        }
        const doseValue = parseFloat(doseText.replace(',', '.'));
        return { posology, doseValue, display: this._pickedMed?.display || null, problems: [] };
    }

    enableFormulaPreview(input, previewId) {
        if (!input) return;

        let previewEl = document.getElementById(previewId);
        if (!previewEl) {
            previewEl = document.createElement('div');
            previewEl.id = previewId;
            previewEl.className = "text-[10px] text-gray-500 mt-1 h-3 overflow-hidden transition-all italic";
            input.parentNode.appendChild(previewEl);
        }

        const updatePreview = () => {
            const val = input.value;
            if (val.includes('${')) {
                const weightVal = document.getElementById('presc-weight').value;
                const dobVal = document.getElementById('presc-dob').value;
                const posCtx = { doses_dia: dosesPerDay(this.readStructuredPosology()?.frequency) };
                const { text, problems } = this.resolveFormulas(val, weightVal, dobVal, posCtx);

                const isProblem = problems.length > 0;
                previewEl.innerText = isProblem ? problems[0] : "Prévia: " + text;
                previewEl.classList.toggle('text-red-500', isProblem);
                previewEl.classList.toggle('text-blue-500', !isProblem);
            } else {
                previewEl.innerText = "";
            }
        };

        input.addEventListener('input', updatePreview);
        input.addEventListener('focus', updatePreview);
    }

    _getActiveSearchSources() {
        return Array.from(this.container.querySelectorAll('.med-source-toggle.active'))
            .map(b => b.dataset.source);
    }

    bindEvents() {
        ligarBuscaAlergia(document.getElementById('presc-allergies'));
        this.showWeightNote(this.patientData?.weightNote);
        document.getElementById('presc-weight')?.addEventListener('input', () => this.showWeightNote(''));   // digitou outro peso: o aviso deixa de valer
        const close = () => {
            if (this._outsideClickListener) {
                document.removeEventListener('click', this._outsideClickListener);
            }
            this._teardownPage?.();
            this.container.remove();
            if (typeof this.onClose === 'function') this.onClose();
        };

        this.container.querySelector('#btn-close-modal').onclick = close;
        this.container.querySelector('#btn-cancel').onclick = close;
        this.container.querySelector('#presc-modal-overlay').onclick = (e) => { if (e.target.id === 'presc-modal-overlay' && !this.soloMode) close(); };   // em página inteira, clicar ao lado não pode perder a receita

        this.container.querySelector('#btn-show-help').onclick = (e) => { e.preventDefault(); showFormulaHelp(); };

        this.container.querySelector('#btn-add-med').onclick = () => this.handleAddMedication();
        this.container.querySelector('#btn-add-obs').onclick = () => this.handleAddObservation();

        this.container.querySelector('#btn-print').onclick = async () => {
            await this.printPrescription();
        };

        if (this.soloMode) import('./PrintUtils.js').then(({ PrintUtils }) => PrintUtils.inserirBotaoEnviar(this.container.querySelector('#btn-print'), () => this.printPrescription(null, { enviar: true })));

        this.container.querySelector('#btn-copy-text').onclick = () => this.copyPrescriptionText();
        this.container.querySelector('#btn-import-receita').onclick = () => this.openImportDialog();
        this.container.querySelector('#btn-recalc-doses').onclick = () => this.recalcDoses();
        this.container.querySelector('#btn-clear-presc').onclick = () => this.clearPrescription();

        this.container.querySelector('#btn-save-template').onclick = () => this.handleSaveTemplate();

        this.container.querySelector('#btn-manage-meds').onclick = () => {
            const manager = new MedicationManager();
            manager.onClose = () => this.init();
            manager.open();
        };

        // Posologia estruturada → gera o texto da posologia (e sugere o total, se estiver vazio)
        this._posology = bindPosologyBlocks(this.container, {
            getContext: () => {
                const dob = document.getElementById('presc-dob')?.value || '';
                const c = this.prepareContext(document.getElementById('presc-weight')?.value || '', dob);
                return { peso: c.peso, sc: c.sc, anos: c.anos, meses: c.meses, hasAge: !!dob };
            },
            previewFormula: (formula, extra) => this.resolveFormulas(formula, document.getElementById('presc-weight')?.value || '', document.getElementById('presc-dob')?.value || '', extra),
            onHelp: () => showFormulaHelp(),
        });
        // Barra extra de digitação rápida ("1cp vo 8/8h 7d"): preenche a caixa de blocos e gera o texto
        this._cmd = bindBarraComando(this.container, {
            getContexto: () => ({ hoje: new Date(), itens: this.items }),
            aplicar: async ({ fases, frase, total, inicio, ciclo, diasMes, horarios }) => {
                this._ciclo = ciclo || null; this._diasMes = diasMes || null; this._horarios = horarios || null;
                const usageEl = document.getElementById('input-med-usage');
                this._inicio = inicio ? { ...inicio.parsed, data: inicio.iso } : null;
                this._inicioData = inicio?.iso || '';
                if (fases.length === 1 && !ciclo && !diasMes && !horarios) {
                    this._fases = null;
                    this._posology.fill(fases[0]);
                    await this.handleGeneratePosology();
                    // frase do início no fim do texto (o texto já estava gerado; só acrescenta se ainda não está)
                    if (inicio && usageEl && !usageEl.value.includes(inicio.texto)) { usageEl.value = `${usageEl.value.trim()} ${inicio.texto}`.trim(); usageEl.dispatchEvent(new Event('input', { bubbles: true })); }
                    this._inicioTexto = inicio?.texto || '';
                    this._partes?.refresh();
                    return;
                }
                // Várias fases: os blocos mostram a 1ª fase; o texto (editável) e o total vêm de todas as fases
                const atual = (usageEl?.value || '').trim();
                if (atual && atual !== frase) {
                    const ok = await perguntar('Substituir posologia', 'O campo de posologia já tem texto. Substituir pelas fases digitadas?', { confirmar: 'Substituir' });
                    if (!ok) return;
                }
                this._posology.fill(fases[0]);
                this._posology.resetAuto();
                if (usageEl) { usageEl.value = frase; usageEl.dispatchEvent(new Event('input', { bubbles: true })); }
                const qtyEl2 = document.getElementById('input-med-qty'), unitEl2 = document.getElementById('input-med-unit');
                if (total && qtyEl2 && unitEl2 && !qtyEl2.value.trim()) { qtyEl2.value = total.qty; unitEl2.value = total.unit; qtyEl2.dispatchEvent(new Event('input', { bubbles: true })); }
                this._fases = fases; this._fasesTexto = frase; this._inicioTexto = inicio?.texto || '';
                this._partes?.refresh();
                Toast.info(horarios ? 'Doses por horário aplicadas. Os blocos mostram a 1ª dose; o texto acima tem todas.' : ciclo || diasMes ? 'Ciclo/dias do mês aplicado. O texto e o total acima conferem todo o tratamento.' : `${fases.length} fases aplicadas. Os blocos mostram a 1ª fase; o texto acima tem todas.`, 6000);
            },
        });
        // Lista de partes (fases, ciclo, dias do mês, doses por horário): cada parte pode ser editada nos blocos
        this._partes = bindPartesPosologia(this.container, {
            getEstado: () => this._estadoPartes(),
            onEditar: (i) => { const e = this._estadoPartes(); if (!e) return; this._posology.fill(parteParaBlocos(e, i)); this._posology.resetAuto(); },
            onSalvar: (i) => this._salvarParte(i),
            onCancelar: () => { const e = this._estadoPartes(); if (e) { this._posology.fill(parteParaBlocos(e, 0)); this._posology.resetAuto(); } },
        });
        document.getElementById('input-med-usage')?.addEventListener('input', () => this._partes?.refresh());
        // Casos: prescrição por idade, peso, altura, SC ou alergia (cada caso usa os mesmos campos de posologia e total)
        this._cases = bindCasesPanel(this.container, {
            captureRx: () => ({
                usage: document.getElementById('input-med-usage')?.value || '',
                qty: document.getElementById('input-med-qty')?.value || '',
                unit: document.getElementById('input-med-unit')?.value || '',
                posology: this.readStructuredPosology(),
            }),
            loadRx: (rx) => this.loadCaseRx(rx),
            getPatient: () => this.readPatientForCases(),
        });
        bindMatrixPicker(this.container, { kind: 'total', hiddenId: 'input-med-unit' });
        // Σ do Total: calcula pela posologia + embalagem e deixa ajustar a fórmula em chips
        this._totalSigma = bindTotalSigma(this.container, {
            getInput: () => this._totalInput(),
            getPeso: () => this.prepareContext(document.getElementById('presc-weight')?.value || '', document.getElementById('presc-dob')?.value || '').peso,
            evaluate: (formula, vars) => formulaEngine.evaluate(
                formula,
                { ...this.prepareContext(document.getElementById('presc-weight')?.value || '', document.getElementById('presc-dob')?.value || ''), ...vars }
            ),
        });
        if (this._isViewOnly) { this._cmd?.setReadOnly(true); this._partes?.setReadOnly(true); this._posology.setReadOnly(true); this._totalSigma.setReadOnly(true); this._cases.setReadOnly(true); }
        // "Estruturar texto": lê a posologia escrita por extenso e leva para a barra de digitação rápida (o médico confere e aplica)
        const btnEstruturar = this.container.querySelector('#btn-pos-estruturar');
        if (btnEstruturar) btnEstruturar.onclick = () => {
            const texto = (document.getElementById('input-med-usage')?.value || '').trim();
            if (!texto) { Toast.info('Escreva a posologia no campo de texto primeiro.'); return; }
            const r = interpretarPosologia(texto);
            if (!r.resultado.posologias.length) { Toast.info('Não consegui estruturar este texto. Use a barra de digitação rápida ou os blocos.', 6000); return; }
            this._cmd?.setTexto(r.comando);
            if (r.avisos?.length) Toast.info(`Atenção na escrita: ${r.avisos.join(' ')}`, 12000);
            Toast.info(r.completo ? 'Entendi. Confira a barra de digitação rápida e clique em Aplicar.' : 'Entendi só em parte. Veja o aviso em vermelho na barra de digitação rápida e corrija antes de aplicar.', 7000);
        };
        const btnPosGen = this.container.querySelector('#btn-pos-generate');
        if (btnPosGen) btnPosGen.onclick = () => this.handleGeneratePosology();

        const btnBullet = this.container.querySelector('#btn-insert-bullet');
        if (btnBullet) {
            btnBullet.onclick = () => {
                const usageInput = document.getElementById('input-med-usage');
                const start = usageInput.selectionStart;
                const end = usageInput.selectionEnd;
                const val = usageInput.value;
                const bullet = "• ";

                usageInput.value = val.substring(0, start) + bullet + val.substring(end);
                usageInput.focus();
                usageInput.selectionStart = usageInput.selectionEnd = start + bullet.length;
                usageInput.dispatchEvent(new Event('input'));
            };
        }

        // Salvar prescrição
        this.container.querySelector('#btn-save-presc').onclick = () => {
            if (this.items.length === 0) return Toast.error("A receita está vazia!");
            if (!this.ensureRequirements()) return;

            if (typeof this.onSave === 'function') {
                const summary = this.items.filter(i => !i.isObs).map(i => i.name).join(', ');

                const updatedPatientData = {
                    id: this.patientData?.id || 'novo',
                    name: document.getElementById('presc-name')?.value || '',
                    gender: document.getElementById('presc-gender')?.value || '',
                    cpf: document.getElementById('presc-cpf')?.value || '',
                    weight: document.getElementById('presc-weight')?.value || '',
                    address: document.getElementById('presc-address')?.value || '',
                    birthdate: document.getElementById('presc-dob')?.value || '',
                    ...this.readNoCpfFields()
                };

                // Mesmo id da emissão do QR: é o que liga a receita salva aos documentos verificáveis (cancelar/substituir)
                const receitaId = this.getPrescricaoId();
                const documentos = mergeDocumentos(this.patientData?.documentos, this._emitted);
                const emitiuNovos = documentos.length > (this.patientData?.documentos?.length || 0);

                this.onSave({
                    id: receitaId,
                    ...(documentos.length ? { documentos } : {}),
                    // QR cancelado antes: se este salvamento trouxe documentos novos, deixa de estar cancelado
                    ...(this.patientData?.qr_cancelado && !emitiuNovos ? { qr_cancelado: this.patientData.qr_cancelado } : {}),
                    items: [...this.items],
                    summary: summary,
                    date: new Date().toLocaleDateString('pt-BR'),
                    time: new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }),
                    patient: updatedPatientData
                });

                Toast.success('Receita salva com sucesso! ✅');
            } else {
                Toast.info("Função de salvamento não configurada.");
            }
        };

        const nameInput = this.container.querySelector('#input-med-name');

        nameInput.addEventListener('change', () => {
            if (!nameInput.dataset.fromCatalog) this.handleMedicationSelect(nameInput.value, false);
        });

        // ── Autocomplete Multi-fonte Ambulatorial (Pessoal → Institucional → Global) ──
        const resultsContainer = this.container.querySelector('#search-results-ambulatory');
        let searchTimeout = null;

        nameInput.addEventListener('input', (e) => {
            nameInput.dataset.fromCatalog = ''; // Reseta flag ao digitar manualmente
            this._clearPicked();                // nome digitado à mão: deixa de ser o item do catálogo

            // Mostrar/ocultar botão X
            const clearBtnEl = document.getElementById('btn-clear-med-name');
            if (clearBtnEl) clearBtnEl.classList.toggle('hidden', !e.target.value.trim());

            // Modo texto livre — não dispara busca no catálogo
            if (nameInput.dataset.freeText === 'true') return;

            const term = e.target.value.trim().toLowerCase();
            this.closeProtocolDropdown();

            // Mínimo dinâmico: 6 dígitos para EAN/ANVISA, 3 chars para texto
            const minLen = /^\d+$/.test(term) ? 6 : 3;
            if (term.length < minLen) {
                if (resultsContainer) {
                    resultsContainer.classList.add('hidden');
                    resultsContainer.innerHTML = '';
                }
                return;
            }

            if (searchTimeout) clearTimeout(searchTimeout);
            searchTimeout = setTimeout(async () => {
                if (!resultsContainer) return;
                resultsContainer.innerHTML = `<div class="p-3 text-xs text-slate-400 flex items-center gap-2">Consultando...</div>`;
                resultsContainer.classList.remove('hidden');

                const institutionId = window.state?.establishmentId ?? null;
                const activeSources = this._getActiveSearchSources();

                if (activeSources.length === 0) {
                    resultsContainer.innerHTML = `<div class="p-3 text-xs text-amber-600 bg-amber-50 rounded">
                        Nenhuma fonte de busca ativa. Ative ao menos uma fonte nos botões acima.
                    </div>`;
                    return;
                }

                try {
                    const results = await searchMedications(term, 'receita', {
                        userId: activeSources.includes('personal') ? this.userId : null,
                        institutionId: activeSources.includes('institutional') || activeSources.includes('regular') ? institutionId : null,
                        includeGlobal: activeSources.includes('global'),
                        includeInstitutional: activeSources.includes('institutional'),
                        includeRegular: activeSources.includes('regular'),
                        favoritesCache: this._favoritesCache,
                        institutionalCache: this._institutionalIds,
                    });

                    // Injeta medicamentos do catálogo local (MedicationManager) que casem com o termo
                    const seenNames = new Set(results.map(r => (r.data.name || '').toLowerCase()));
                    // Tolerante a acento, ordem das palavras, erro de digitação e som parecido (utils/medFuzzy.js); mais relevantes primeiro
                    const catalogMatches = rankByQuery(
                        (this.medCatalog || []).filter(m => !seenNames.has((m.name || '').toLowerCase())),
                        term,
                        (m) => [...medFields(m), { text: (m.ingredients || []).map(i => i.name).join(' '), weight: 0.9 }],
                        { minScore: 50 },
                    )
                        .map(({ item: m }) => ({ source: 'catalog', id: m.id, data: { ...m, trade_name: m.brandName || m.name, control_type: resolveControlType(m) } }));
                    catalogMatches.reverse();   // o unshift abaixo inverte a ordem de volta
                    catalogMatches.forEach(r => results.unshift(r));

                    // Busca por genérico: se o texto casa com um princípio ativo/associação do catálogo interno,
                    // lista no topo as apresentações distintas (concentração + forma + volume) dele
                    try {
                        const entries = matchCatalog(term, await loadActiveCatalog(), 2);
                        const generic = [];
                        for (const entry of entries) {
                            const rows = await searchGenericPresentations(entry);
                            rows.forEach(r => generic.push({ source: 'generic', id: r.id, data: r.data }));
                        }
                        for (let i = generic.length - 1; i >= 0; i--) results.unshift(generic[i]);
                    } catch (err) {
                        console.warn('[Receita] Busca por genérico indisponível:', err.message);
                    }

                    if (results.length === 0) {
                        resultsContainer.innerHTML = `
                            <div class="p-3">
                                <p class="text-xs text-slate-500 mb-2">Nenhum resultado direto.</p>
                                <button type="button" class="text-xs font-bold text-blue-600 bg-blue-50 px-3 py-1.5 rounded w-full hover:bg-blue-100 btn-use-custom">
                                    Usar texto digitado (Livre)
                                </button>
                            </div>`;
                        resultsContainer.querySelector('.btn-use-custom').onclick = () => {
                            resultsContainer.classList.add('hidden');
                            document.getElementById('input-med-special').value = "true";
                            this.handleMedicationSelect(nameInput.value, true);
                        };
                        return;
                    }

                    // Agrupa resultados por fonte para headers separadores
                    const groups = [
                        { key: 'generic',       label: 'Por princípio ativo (genérico)', color: 'text-amber-700 bg-amber-50 border-amber-100' },
                        { key: 'personal',      label: 'Favoritos Pessoais',        color: 'text-violet-700 bg-violet-50 border-violet-100' },
                        { key: 'catalog',       label: 'Catálogo de Medicamentos',  color: 'text-emerald-700 bg-emerald-50 border-emerald-100' },
                        { key: 'regular',       label: 'Personalizadas',            color: 'text-pink-700 bg-pink-50 border-pink-100' },
                        { key: 'institutional', label: 'Padronizados',              color: 'text-teal-700 bg-teal-50 border-teal-100' },
                        { key: 'global',        label: 'Catálogo Global',           color: 'text-blue-700 bg-blue-50 border-blue-100' },
                    ];

                    let html = '';
                    groups.forEach(({ key, label, color }) => {
                        const groupItems = results.filter(r => r.source === key);
                        if (groupItems.length === 0) return;

                        html += `<div class="px-3 py-1 text-[10px] font-bold uppercase tracking-wider border-b ${color}">${label}</div>`;

                        groupItems.forEach(({ source, data: v, id }) => {
                            const sourceBadge = getSourceBadgeHtml(source);
                            const highAlert = v.is_high_alert
                                ? `<span class="bg-rose-100 text-rose-700 px-1 py-0.5 rounded text-[9px] font-bold">ALTO RISCO</span>`
                                : '';
                            const lmeSelo = altoCustoLme(v)
                                ? `<span class="bg-teal-100 text-teal-800 px-1 py-0.5 rounded text-[9px] font-bold" title="Medicamento do Componente Especializado (alto custo SUS): costuma exigir LME. Lista da SES-SP, a conferir.${altoCustoNota(v) ? ' ' + esc(altoCustoNota(v)) : ''}${(() => { const g = gruposDoMedicamento(altoCustoLme(v) || ''); if (g.length) return ' Grupo ' + g.join(' / ') + ' (ficha da SES-SP).'; const gl = gruposDaLista(altoCustoLme(v) || ''); return gl.length ? ' Grupo ' + gl.join(' / ') + ' (lista do Ministério, 2022, a conferir).' : ''; })()}">LME</span>`
                                : '';
                            const isFav = source === 'personal';
                            const favBtn = isFav
                                ? `<span class="text-violet-500 shrink-0" title="Nos seus favoritos">&#9733;</span>`
                                : `<button type="button" class="btn-add-fav text-slate-300 hover:text-violet-500 transition shrink-0" data-med-id="${esc(id)}" title="Adicionar aos Favoritos">&#9734;</button>`;

                            const tradeDisplay = v.trade_name ? formatBrandName(v.trade_name) : formatMedicalName(v.name || '');
                            const genericDisplay = v.trade_name && v.trade_name !== v.name
                                ? formatMedicalName(v.name)
                                : '';
                            // Especial = fora da lista padronizada da instituição (null = sem lista: não marca)
                            const isSpec = isStandardizedForInstitution({
                                source, id, data: v, institutionalIds: this._institutionalIds,
                            }) === false;

                            html += `
                            <div class="p-3 border-b hover:bg-blue-50 cursor-pointer transition flex flex-col gap-1 med-option"
                                 data-name="${esc(tradeDisplay)}" data-generic="${esc(v.name)}"
                                 data-concentration="${esc(v.concentration)}"
                                 data-form="${esc(v.form)}"
                                 data-packaging="${esc(Array.isArray(v.packaging_expanded) ? v.packaging_expanded.join('|') : v.packaging_expanded)}"
                                 data-custom-posology="${esc(v.custom_posology)}"
                                 data-control-type="${esc(resolveControlType(v))}"
                                 data-registro="${esc(v.registro_anvisa)}"
                                 data-therapeutic-class="${esc(v.therapeutic_class)}"
                                 data-is-high-alert="${v.is_high_alert ? 'true' : 'false'}"
                                 data-hospital-only="${v.hospital_only ? 'true' : 'false'}"
                                 data-ativos-ids="${esc((v.ativos_ids || []).join('|'))}" data-associacao-id="${esc(v.associacao_id)}"
                                 data-ativo-catalogo-id="${esc(v.ativo_catalogo_id)}" data-primary-substance-id="${esc(v.primary_substance_id)}"
                                 data-substance-ids="${esc((v.substance_ids || []).join('|'))}"
                                 data-display="${esc(JSON.stringify(buildMedDisplay(v) || null))}"
                                 data-special="${isSpec}" data-id="${esc(id)}" data-source="${esc(source)}">
                                <div class="flex items-center justify-between gap-2">
                                    <div class="flex items-center gap-1.5 min-w-0">
                                        ${favBtn}
                                        <strong class="text-sm text-blue-800 truncate">${esc(tradeDisplay)}</strong>
                                    </div>
                                    <div class="flex items-center gap-1 shrink-0">${highAlert}${lmeSelo}${source === 'generic' && v.generic_count ? `<span class="text-[9px] text-slate-500" title="Produtos com esta apresentação no catálogo">${v.generic_count} ${v.generic_count === 1 ? 'produto' : 'produtos'}</span>` : ''}${sourceBadge}</div>
                                </div>
                                <div class="text-xs text-gray-500 flex justify-between items-center">
                                    <span>${esc(v.concentration)} ${esc(v.form)} ${v.unit_volume ? '(' + esc(v.unit_volume) + ')' : ''}</span>
                                    ${genericDisplay ? `<span class="italic text-[10px] bg-gray-100 px-1 rounded">Gen: ${esc(genericDisplay)}</span>` : ''}
                                </div>
                                ${(() => { const pr = buildMedDisplay(v)?.presentation; return pr ? `<div class="text-[11px] italic text-blue-500 truncate" title="Apresentação">${esc(pr)}</div>` : ''; })()}
                                ${source === 'personal' && v.custom_posology ? `<div class="text-[10px] text-violet-600 bg-violet-50 px-2 py-0.5 rounded">Posologia: ${esc(v.custom_posology)}</div>` : ''}
                            </div>`;
                        });
                    });

                    resultsContainer.innerHTML = html;

                    // Selecionar medicamento ao clicar na linha
                    resultsContainer.querySelectorAll('.med-option').forEach(el => {
                        el.addEventListener('click', (ev) => {
                            // Ignora clique no botão de favorito
                            if (ev.target.closest('.btn-add-fav')) return;

                            const selectedName = el.dataset.name;
                            const selectedConc = (el.dataset.concentration || '').trim();
                            const selectedForm = (el.dataset.form || '').trim();
                            const isSpecial    = el.dataset.special === "true";

                            // Guarda dados do catálogo para o item da receita
                            this._pickedMed = pickedMedFromDataset(el.dataset);
                            this.updateCidRequirement();

                            // Compõe: Nome + Concentração + Forma farmacêutica
                            nameInput.value = [selectedName, formatConcentration(selectedConc), selectedForm]
                                .filter(Boolean)
                                .join(' ');
                            nameInput.dataset.fromCatalog = 'true';
                            document.getElementById('input-med-special').value = isSpecial ? "true" : "false";

                            // Auto-selecionar unidade de medida
                            const unitEl = document.getElementById('input-med-unit');
                            if (unitEl) {
                                unitEl.value = inferPrescUnit(
                                    el.dataset.packaging || '',
                                    el.dataset.form      || ''
                                );
                            }

                            // Auto-preencher posologia de favorito pessoal
                            const customPosology = (el.dataset.customPosology || '').trim();
                            const usageInputEl   = document.getElementById('input-med-usage');
                            if (el.dataset.source === 'personal' && customPosology &&
                                usageInputEl && !usageInputEl.value.trim()) {
                                usageInputEl.value = customPosology;
                            }

                            if (isSpecial) Toast.info("Insumo Não-padronizado. Marcado como Pedido Especial.", 3000);

                            // Mostrar card de confirmação (substitui o textarea)
                            this._showPickedCard(nameInput.value);

                            resultsContainer.classList.add('hidden');

                            // Via e unidade sugeridas pela forma farmacêutica: a caixa de blocos marca com ★ e o médico confirma
                            const picked = this._pickedMed.display;
                            this._posology?.setSuggestions(suggestAdministration({
                                form: picked?.form || el.dataset.form || '',
                                presentation: picked?.presentation || '',
                            }));
                            if (el.dataset.hospitalOnly === 'true') {
                                Toast.warning('Medicamento de uso hospitalar: confira se é adequado para esta receita.', 5000);
                            }

                            this.handleMedicationSelect(nameInput.value, isSpecial);
                        });
                    });

                    // Botão "Adicionar aos Favoritos" (☆)
                    resultsContainer.querySelectorAll('.btn-add-fav').forEach(btn => {
                        btn.addEventListener('click', async (e) => {
                            e.stopPropagation();
                            const medId = btn.dataset.medId;
                            const entry = results.find(r => r.id === medId);
                            if (!entry) return;

                            const posology = window.prompt('Posologia personalizada (opcional — ex: 8/8h VO):') ?? null;
                            try {
                                await addToFavorites(this.userId, medId, entry.data, posology || null);
                                // Atualiza cache local
                                this._favoritesCache = await loadUserFavorites(this.userId);
                                btn.textContent = '★';
                                btn.classList.remove('text-slate-300', 'hover:text-violet-500');
                                btn.classList.add('text-violet-500');
                                btn.title = 'Nos seus favoritos';
                                Toast.success('Adicionado aos favoritos!');
                            } catch (err) {
                                console.error('[PrescriptionModal] Erro ao adicionar favorito:', err);
                                Toast.error('Não foi possível salvar o favorito.');
                            }
                        });
                    });

                } catch (err) {
                    if (err.message?.includes('permission') || err.code === 'permission-denied') {
                        console.warn('[PrescriptionModal] Sem permissão para ler catálogo. Verifique as Security Rules do Firestore.');
                        resultsContainer.innerHTML = `<div class="p-3 text-xs text-amber-600 bg-amber-50 rounded">
                            &#9888; Catálogo indisponível — Verifique as regras de segurança do Firestore para <code>catalog_versions</code>.
                            <button type="button" class="block mt-2 text-xs font-bold text-blue-600 bg-blue-50 px-3 py-1.5 rounded w-full hover:bg-blue-100 btn-use-custom">
                                Usar texto digitado (Livre)
                            </button>
                        </div>`;
                        resultsContainer.querySelector('.btn-use-custom').onclick = () => {
                            resultsContainer.classList.add('hidden');
                            document.getElementById('input-med-special').value = "true";
                            this.handleMedicationSelect(nameInput.value, true);
                        };
                    } else {
                        console.error('Erro na consulta ao catálogo:', err);
                        resultsContainer.innerHTML = `<div class="p-3 text-xs text-red-500">Erro na consulta: ${esc(err.message)}</div>`;
                    }
                }
            }, 600);
        });

        // ── Toggle de fontes de busca ──────────────────────────────────────
        const sourceColors = {
            personal:      { on: ['bg-violet-100','text-violet-700','border-violet-300'], off: ['bg-gray-100','text-gray-400','border-gray-200'] },
            regular:       { on: ['bg-pink-100','text-pink-700','border-pink-300'],       off: ['bg-gray-100','text-gray-400','border-gray-200'] },
            institutional: { on: ['bg-teal-100','text-teal-700','border-teal-300'],       off: ['bg-gray-100','text-gray-400','border-gray-200'] },
            global:        { on: ['bg-blue-100','text-blue-700','border-blue-300'],       off: ['bg-gray-100','text-gray-400','border-gray-200'] },
        };

        this.container.querySelectorAll('.med-source-toggle').forEach(btn => {
            btn.addEventListener('click', () => {
                btn.classList.toggle('active');
                const source = btn.dataset.source;
                const isActive = btn.classList.contains('active');
                const c = sourceColors[source];
                btn.classList.remove(...c.on, ...c.off);
                btn.classList.add(...(isActive ? c.on : c.off));
                btn.style.textDecoration = isActive ? '' : 'line-through';
                btn.style.opacity = isActive ? '1' : '0.6';

                // Persistir preferência
                try {
                    localStorage.setItem('presc_search_sources', JSON.stringify(this._getActiveSearchSources()));
                } catch (_) {}
            });
        });

        // Restaurar preferência salva
        try {
            const saved = JSON.parse(localStorage.getItem('presc_search_sources'));
            if (saved && Array.isArray(saved)) {
                ['personal','regular','institutional','global'].forEach(src => {
                    if (!saved.includes(src)) {
                        const btn = this.container.querySelector(`.med-source-toggle[data-source="${src}"]`);
                        if (btn) btn.click();
                    }
                });
            }
        } catch (_) {}

        // ── X: limpar campo de medicamento ────────────────────────────────────
        const clearMedNameBtn = this.container.querySelector('#btn-clear-med-name');
        if (clearMedNameBtn) {
            clearMedNameBtn.addEventListener('click', () => {
                nameInput.value = '';
                nameInput.dataset.fromCatalog = '';
                nameInput.dataset.freeText = '';
                this._clearPicked();
                clearMedNameBtn.classList.add('hidden');
                const card = document.getElementById('med-selected-card');
                if (card) card.classList.add('hidden');
                const wrapper = document.getElementById('med-name-input-wrapper');
                if (wrapper) wrapper.classList.remove('hidden');
                resultsContainer.classList.add('hidden');
                nameInput.focus();
            });
        }

        // ── Modo texto livre ───────────────────────────────────────────────────
        const freeTextBtn = this.container.querySelector('#btn-free-text');
        if (freeTextBtn) {
            freeTextBtn.addEventListener('click', () => {
                const isActive = nameInput.dataset.freeText === 'true';
                if (isActive) {
                    nameInput.dataset.freeText = '';
                    freeTextBtn.classList.remove('border-solid', 'border-blue-400', 'text-blue-600');
                    freeTextBtn.classList.add('border-dashed', 'border-gray-300', 'text-gray-400');
                } else {
                    nameInput.dataset.freeText = 'true';
                    freeTextBtn.classList.remove('border-dashed', 'border-gray-300', 'text-gray-400');
                    freeTextBtn.classList.add('border-solid', 'border-blue-400', 'text-blue-600');
                    resultsContainer.classList.add('hidden');
                }
                this._guidedSync?.();
                nameInput.focus();
            });
        }

        // ── Dismiss do card de confirmação ────────────────────────────────────
        const clearCardBtn = this.container.querySelector('#btn-clear-selected-card');
        if (clearCardBtn) {
            clearCardBtn.addEventListener('click', () => {
                if (this._editItem) { this._cancelEdit(); return; }
                const card = document.getElementById('med-selected-card');
                if (card) card.classList.add('hidden');
                const wrapper = document.getElementById('med-name-input-wrapper');
                if (wrapper) wrapper.classList.remove('hidden');
                nameInput.value = '';
                nameInput.dataset.fromCatalog = '';
                this._clearPicked();
                if (clearMedNameBtn) clearMedNameBtn.classList.add('hidden');
                nameInput.focus();
            });
        }

        this._outsideClickListener = (e) => {
            if (
                !e.target.closest('.protocol-dropdown') &&
                !e.target.closest('.catalog-dropdown') &&
                !e.target.closest('#input-med-name') &&
                !e.target.closest('#input-med-usage') &&
                !e.target.closest('#template-sidebar')
            ) {
                this.closeProtocolDropdown();
                this.closeCatalogDropdown();
            }
        };
        document.addEventListener('click', this._outsideClickListener);

        const usageInput = this.container.querySelector('#input-med-usage');
        usageInput.addEventListener('click', () => {
            if (this.selectedMedication && this.selectedMedication.protocols && this.selectedMedication.protocols.length > 0) {
                if (!document.querySelector('.protocol-dropdown')) {
                    this.showProtocolDropdown(this.selectedMedication.protocols);
                }
            }
        });

        const sidebar = this.container.querySelector('#template-sidebar');
        const backdrop = this.container.querySelector('#template-sidebar-backdrop');

        const openSidebar = () => {
            if (sidebar) sidebar.classList.remove('translate-x-full');
            if (backdrop) backdrop.classList.remove('hidden');

            this.renderTemplateSidebar();
        };

        const closeSidebar = () => {
            if (sidebar) sidebar.classList.add('translate-x-full');
            if (backdrop) backdrop.classList.add('hidden');
        };

        this.container.querySelector('#btn-open-templates')?.addEventListener('click', (e) => {
            e.preventDefault();
            openSidebar();
        });

        this.container.querySelector('#btn-close-templates')?.addEventListener('click', closeSidebar);
        backdrop?.addEventListener('click', closeSidebar);


        this.container.querySelector('#btn-manage-templates')?.addEventListener('click', () => {
            this.openTemplateManager();
        });

        const searchInput = this.container.querySelector('#input-search-templates');
        if (searchInput) {
            searchInput.addEventListener('input', (e) => {
                this.renderTemplateSidebar(e.target.value);
            });
        }

        this.container.querySelector('#template-list-container')?.addEventListener('click', async (e) => {
            const row = e.target.closest('.template-row');
            if (!row) return;

            if (e.target.closest('.template-header') && !e.target.closest('.btn-apply-template')) {
                const preview = row.querySelector('.template-preview');
                const icon = row.querySelector('.icon-expand');

                if (preview.classList.contains('hidden')) {
                    preview.classList.remove('hidden');
                    icon.classList.add('rotate-180');
                } else {
                    preview.classList.add('hidden');
                    icon.classList.remove('rotate-180');
                }
                return;
            }

            if (e.target.closest('.btn-apply-template')) {
                const templateId = row.dataset.id;
                const t = this.templates.find(temp => temp.id === templateId);
                if (!t || !t.items) return;

                const weightVal = document.getElementById('presc-weight')?.value || '';
                const dobVal = document.getElementById('presc-dob')?.value || '';
                // Calcula todos os itens antes de adicionar; se algum falhar, nada é aplicado
                const problems = [];
                const patientForCases = this.readPatientForCases();
                const newItems = t.items.map(rawItem => {
                    if (rawItem.isObs) return { ...rawItem };
                    // Item com casos: vale só o caso aplicável ao paciente atual (o texto salvo pelo autor do modelo não conta)
                    let item = rawItem;
                    if (rawItem.cases) {
                        const r = applyCasesToItem(rawItem, patientForCases);
                        if (!r.ok) { problems.push(`${rawItem.name}: ${r.message}`); return { ...rawItem }; }
                        r.overlaps.forEach(o => Toast.warning(`${rawItem.name}: ${o} valem juntos; usei o primeiro.`, 6000));
                        item = r.item;
                    }
                    const baseUsage = item.originalUsage || item.usage || '';
                    const baseTotal = item.originalTotal || item.total || '';
                    let processedUsage = baseUsage;
                    let processedTotal = baseTotal;
                    const posCtx = { doses_dia: dosesPerDay(item.posology?.frequency) };

                    if (baseUsage.includes('${')) {
                        const r = this.resolveFormulas(baseUsage, weightVal, dobVal, posCtx);
                        r.problems.forEach(pr => problems.push(`${item.name}: ${pr}`));
                        processedUsage = r.text;
                    }
                    if (baseTotal.includes('${')) {
                        const r = this.resolveFormulas(baseTotal, weightVal, dobVal, posCtx);
                        r.problems.forEach(pr => problems.push(`${item.name} (total): ${pr}`));
                        processedTotal = r.text;
                    }
                    return { ...item, usage: processedUsage, originalUsage: baseUsage, total: processedTotal, originalTotal: baseTotal };
                });

                if (problems.length) {
                    return Toast.error(`Protocolo não aplicado. ${problems[0]}`);
                }

                this.items = [...this.items, ...newItems];
                this.refreshList();
                Toast.success(`Protocolo aplicado!`);
                closeSidebar();

                try {
                    await updateDoc(doc(db, t.dbPath, templateId), { usageCount: increment(1) });
                    this.loadTemplates();
                } catch (error) { console.error("Erro ao atualizar ranking", error); }
            }
        });

    }

    handleMedicationSelect(val, isSpecial = false) {
        this.closeProtocolDropdown();

        // O legacy mode procurava no array this.medCatalog. 
        // Como agora buscamos do firebase trade_name, podemos simular o 'selectedMedication'
        this.selectedMedication = this.medCatalog.find(m =>
            m.name === val || (m.brandName && m.brandName === val) || (m.trade_name && m.trade_name === val)
        );

        if (this.selectedMedication) {
            if (this.selectedMedication.protocols && this.selectedMedication.protocols.length > 0) {
                this.showProtocolDropdown(this.selectedMedication.protocols);
            } else if (this.selectedMedication.usage) {
                this.setUsageInputValue(this.selectedMedication.usage);
                if (this.selectedMedication.volume) {
                    this.setTotalInputValue(this.selectedMedication.volume);
                }
            }
        }
    }

    /** Id do usuário logado (dono dos modelos pessoais), em qualquer módulo. */
    ownerUid() {
        return window.state?.user?.uid || auth?.currentUser?.uid || null;
    }

    async loadTemplates() {
        try {
            const templates = [];

            // Modelos pessoais pertencem ao USUÁRIO (user_profiles/{uid}/modelos_receita): valem em qualquer módulo.
            // Os antigos (institutions/{unidade}/user_templates) ainda aparecem no hospital/clínica até serem exportados e importados.
            const uid = this.ownerUid();
            const promises = [
                getDocs(collection(db, 'system_templates')).catch(() => null),
                state.establishmentId ? getDocs(collection(db, `institutions/${state.establishmentId}/establishment_templates`)).catch(() => null) : Promise.resolve(null),
                uid ? getDocs(collection(db, caminhoModelosPessoais(uid))).catch(() => null) : Promise.resolve(null),
                state.establishmentId ? getDocs(collection(db, `institutions/${state.establishmentId}/user_templates`)).catch(() => null) : Promise.resolve(null),
                getUserTemplates(this.userId).catch(() => null) // Modelos legados
            ];

            const [sysSnap, estSnap, userSnap, unitSnap, legacySnap] = await Promise.all(promises);

            if (sysSnap) {
                sysSnap.forEach(doc => templates.push({ id: doc.id, ...doc.data(), scope: 'Sistema', color: 'bg-purple-100 text-purple-700 border-purple-200', dbPath: 'system_templates' }));
            }
            if (estSnap) {
                estSnap.forEach(doc => templates.push({ id: doc.id, ...doc.data(), scope: 'Clínica', color: 'bg-blue-100 text-blue-700 border-blue-200', dbPath: `institutions/${state.establishmentId}/establishment_templates` }));
            }
            if (userSnap) {
                userSnap.forEach(doc => templates.push({ id: doc.id, ...doc.data(), scope: 'Pessoal', color: 'bg-green-100 text-green-700 border-green-200', dbPath: caminhoModelosPessoais(uid) }));
            }
            if (unitSnap) {
                unitSnap.forEach(doc => templates.push({ id: doc.id, ...doc.data(), scope: 'Pessoal', unidade: true, color: 'bg-green-100 text-green-700 border-green-200', dbPath: `institutions/${state.establishmentId}/user_templates` }));
            }
            if (legacySnap) {
                legacySnap.forEach(t => {
                    if (!templates.find(x => x.id === t.id)) {
                        templates.push({ id: t.id, ...t, scope: 'Meu', color: 'bg-gray-100 text-gray-600 border-gray-200', dbPath: 'legacy' });
                    }
                });
            }

            // ORDENAÇÃO: Do mais usado para o menos usado
            this.templates = templates.sort((a, b) => (b.usageCount || 0) - (a.usageCount || 0));

            // Atualiza a interface visualmente
            this.renderTemplateSidebar();
        } catch (error) {
            console.error("Erro geral ao carregar protocolos:", error);
        }
    }

    renderTemplateSidebar(searchTerm = '') {
        const container = document.getElementById('template-list-container');
        if (!container) return;

        const filteredTemplates = this.templates.filter(t =>
            (t.name || t.templateName || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
            (t.items || []).some(i => i.name.toLowerCase().includes(searchTerm.toLowerCase()))
        );

        if (filteredTemplates.length === 0) {
            container.innerHTML = '<p class="text-sm text-gray-500 italic text-center mt-5">Nenhum modelo encontrado.</p>';
            return;
        }

        const getBadge = (scope) => {
            if (scope === 'Sistema') return '<span class="text-[10px] bg-purple-100 text-purple-700 border border-purple-200 px-2 py-0.5 rounded-full flex items-center gap-1">🌐 Global</span>';
            if (scope === 'Clínica') return '<span class="text-[10px] bg-blue-100 text-blue-700 border border-blue-200 px-2 py-0.5 rounded-full flex items-center gap-1">🏥 Local</span>';
            return '<span class="text-[10px] bg-gray-100 text-gray-600 border border-gray-200 px-2 py-0.5 rounded-full flex items-center gap-1">👤 Meu</span>';
        };

        container.innerHTML = filteredTemplates.map(t => `
            <div class="template-row bg-white border border-gray-200 rounded-lg shadow-sm overflow-hidden mb-2" data-id="${esc(t.id)}">
                <div class="p-3 flex justify-between items-center hover:bg-gray-50 transition cursor-pointer template-header">
                    <div class="flex-1">
                        <div class="flex items-center gap-2 mb-1">
                            <h4 class="font-bold text-sm text-gray-800">${esc(t.name || t.templateName || 'Sem Nome')}</h4>
                            ${getBadge(t.scope)}
                        </div>
                        <div class="text-[10px] text-gray-400 font-medium">Usado ${t.usageCount || 0} vezes</div>
                    </div>
                    <div class="flex items-center gap-3">
                        <button class="btn-apply-template text-xs font-bold bg-blue-50 text-blue-600 px-3 py-1.5 rounded hover:bg-blue-600 hover:text-white transition">Aplicar</button>
                        <span class="transform transition-transform duration-200 text-gray-400 text-sm icon-expand">▼</span>
                    </div>
                </div>
                
                <div class="template-preview hidden bg-gray-50 p-3 border-t border-gray-100 text-xs text-gray-600">
                    <ul class="space-y-2">
                        ${(t.items || []).map(i => `
                            <li class="pl-2 border-l-2 ${i.isObs ? 'border-yellow-400' : 'border-blue-400'}">
                                <strong>${esc(i.name)}</strong><br>
                                ${i.cases ? this.casesPreviewHtml(i.cases) : `<span class="text-gray-500">${esc(i.usage || i.originalUsage)}</span>`}
                            </li>
                        `).join('')}
                    </ul>
                </div>
            </div>
        `).join('');
    }

    openTemplateManager() {
        const managerHtml = `
            <div id="template-manager-overlay" class="fixed inset-0 bg-black bg-opacity-60 flex justify-center items-center z-[90] backdrop-blur-sm animate-fade-in">
                <div class="bg-white rounded-xl shadow-2xl w-full max-w-3xl max-h-[85vh] flex flex-col overflow-hidden border border-gray-200">
                    <div class="p-4 border-b bg-gray-50 flex justify-between items-center">
                        <div>
                            <h2 class="text-lg font-bold text-gray-800 flex items-center gap-2">⚙️ Gerenciar Protocolos</h2>
                            <p class="text-xs text-gray-500 mt-1">Visualize, edite o nome ou exclua os protocolos cadastrados. Os modelos pessoais são seus: valem em qualquer módulo.</p>
                        </div>
                        <div class="flex items-center gap-2">
                            <button id="btn-export-templates" class="text-xs font-bold bg-white border border-gray-300 text-gray-700 px-3 py-1.5 rounded-lg hover:bg-gray-100 transition" title="Baixar seus modelos pessoais em um arquivo">⬇ Exportar meus modelos</button>
                            <button id="btn-import-templates" class="text-xs font-bold bg-white border border-gray-300 text-gray-700 px-3 py-1.5 rounded-lg hover:bg-gray-100 transition" title="Trazer modelos de um arquivo exportado">⬆ Importar</button>
                            <input type="file" id="input-import-templates" accept="application/json,.json" class="hidden">
                        <button id="btn-close-manager" class="text-gray-400 hover:text-red-500 font-bold text-2xl p-2 rounded-full hover:bg-red-50 transition">✕</button>
                        </div>
                    </div>
                    
                    <div class="p-0 overflow-y-auto flex-1 bg-white custom-scrollbar">
                        <table class="w-full text-left border-collapse">
                            <thead class="bg-gray-50 sticky top-0 border-b border-gray-200 z-10 text-xs text-gray-500 uppercase">
                                <tr>
                                    <th class="py-3 px-4 font-bold">Nome do Modelo</th>
                                    <th class="py-3 px-4 font-bold w-24">Escopo</th>
                                    <th class="py-3 px-4 font-bold w-20 text-center">Itens</th>
                                    <th class="py-3 px-4 font-bold w-32 text-right">Ações</th>
                                </tr>
                            </thead>
                            <tbody id="manager-list-body" class="text-sm">
                                </tbody>
                        </table>
                    </div>
                </div>
            </div>
        `;

        document.body.insertAdjacentHTML('beforeend', managerHtml);
        const overlay = document.getElementById('template-manager-overlay');
        const tbody = document.getElementById('manager-list-body');

        const getBadge = (scope) => {
            if (scope === 'Sistema') return '<span class="text-[10px] bg-purple-100 text-purple-700 border border-purple-200 px-2 py-0.5 rounded-full">🌐 Global</span>';
            if (scope === 'Clínica') return '<span class="text-[10px] bg-blue-100 text-blue-700 border border-blue-200 px-2 py-0.5 rounded-full">🏥 Local</span>';
            return '<span class="text-[10px] bg-gray-100 text-gray-600 border border-gray-200 px-2 py-0.5 rounded-full">👤 Meu</span>';
        };

        const renderTable = () => {
            tbody.innerHTML = this.templates.map((t, index) => {
                const isSystem = t.scope === 'Sistema';

                return `
                <tr class="hover:bg-blue-50/50 transition group border-b border-gray-100" data-index="${index}">
                    <td class="py-3 px-4">
                        <div class="flex items-center gap-2">
                            <span class="text-gray-400">📄</span>
                            <span class="template-name-display font-medium text-gray-800">${esc(t.name || t.templateName || 'Sem Nome')}</span>
                            <input type="text" class="template-name-input hidden w-full border-b border-blue-500 outline-none bg-transparent py-1 text-gray-800 font-medium" value="${esc(t.name || t.templateName)}">
                        </div>
                    </td>
                    <td class="py-3 px-4">${getBadge(t.scope)}</td>
                    <td class="py-3 px-4 text-center text-gray-500 font-mono text-xs">${t.items ? t.items.length : 0}</td>
                    <td class="py-3 px-4 text-right">
                        <div class="flex justify-end gap-1">
                            <button class="btn-view-details text-purple-500 hover:text-purple-700 p-1.5 rounded hover:bg-purple-100 transition" title="Ver Detalhes do Modelo">👁️</button>
                            
                            ${!isSystem ? `
                                <button class="btn-edit-name text-blue-500 hover:text-blue-700 p-1.5 rounded hover:bg-blue-100 transition" title="Renomear">✏️</button>
                                <button class="btn-save-name hidden text-green-600 hover:text-green-800 p-1.5 rounded hover:bg-green-100 transition" title="Confirmar">💾</button>
                                <button class="btn-delete-template text-red-500 hover:text-red-700 p-1.5 rounded hover:bg-red-100 transition" title="Excluir Modelo">🗑️</button>
                            ` : `<span class="text-[10px] text-gray-400 italic flex items-center ml-2">Bloqueado</span>`}
                        </div>
                    </td>
                </tr>
                
                <tr class="template-details-row hidden bg-gray-50/80 shadow-inner border-b border-gray-200" data-details-index="${index}">
                    <td colspan="4" class="p-4">
                        <div class="border-l-2 border-purple-400 pl-4 ml-2">
                            <h5 class="text-xs font-bold text-gray-500 uppercase tracking-wider mb-2">Conteúdo do Protocolo</h5>
                            <ul class="space-y-2 text-sm">
                                ${(t.items || []).map(i => `
                                    <li class="flex flex-col">
                                        <div class="flex items-baseline gap-2">
                                            <span class="font-bold ${i.isObs ? 'text-yellow-600' : 'text-gray-800'}">${esc(i.name || 'Observação')}</span>
                                            ${i.originalTotal || i.total ? `<span class="text-[10px] font-mono bg-white border border-gray-200 px-1.5 py-0.5 rounded text-gray-500">Qtd: ${esc(i.originalTotal || i.total)}</span>` : ''}
                                        </div>
                                        ${i.cases ? this.casesPreviewHtml(i.cases) : `<span class="text-gray-600 text-xs mt-0.5">${esc(i.originalUsage || i.usage)}</span>`}
                                    </li>
                                `).join('')}
                            </ul>
                        </div>
                    </td>
                </tr>
            `}).join('');
        };

        renderTable();

        document.getElementById('btn-export-templates').onclick = () => this.exportPersonalTemplates();
        const fileInput = document.getElementById('input-import-templates');
        document.getElementById('btn-import-templates').onclick = () => fileInput.click();
        fileInput.onchange = async () => {
            const file = fileInput.files?.[0];
            fileInput.value = '';
            if (!file) return;
            if (await this.importPersonalTemplates(file)) { renderTable(); this.renderTemplateSidebar(); }
        };

        document.getElementById('btn-close-manager').onclick = () => overlay.remove();
        overlay.onclick = (e) => { if (e.target.id === 'template-manager-overlay') overlay.remove(); };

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
                    await updateDoc(doc(db, t.dbPath, t.id), { name: newName, templateName: newName });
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
                const confirmedDelete = await RegexUI.danger(
                    'Excluir Modelo',
                    `Tem a certeza que deseja excluir o modelo "${t.name || t.templateName}" permanentemente?`,
                    { confirmText: 'Sim, excluir' }
                );
                if (confirmedDelete) {
                    try {
                        await deleteDoc(doc(db, t.dbPath, t.id));
                        this.templates.splice(index, 1);
                        renderTable();
                        this.renderTemplateSidebar();
                        Toast.success("Modelo excluído com sucesso!");
                    } catch (error) {
                        console.error("Erro ao excluir:", error);
                        Toast.error("Erro ao excluir o modelo");
                    }
                }
            }
        });
    }

    /** Baixa um arquivo com os modelos pessoais do usuário (os da unidade/sistema não entram). */
    exportPersonalTemplates() {
        const dados = montarExportacao(this.templates);
        if (!dados.modelos.length) return Toast.error('Você ainda não tem modelos pessoais para exportar.');
        const blob = new Blob([JSON.stringify(dados, null, 2)], { type: 'application/json' });
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = `modelos-receita-${new Date().toISOString().slice(0, 10)}.json`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(a.href), 1000);
        Toast.success(`${dados.modelos.length} modelo(s) exportado(s).`);
    }

    /** Lê um arquivo exportado e grava os modelos como pessoais do usuário (nome repetido ganha "(2)"). Devolve true se importou algum. */
    async importPersonalTemplates(file) {
        const uid = this.ownerUid();
        if (!uid) { Toast.error('Entre na sua conta para importar modelos.'); return false; }
        let lido;
        try { lido = lerImportacao(await file.text()); } catch { lido = { erro: 'Não foi possível ler o arquivo.' }; }
        if (lido.erro) { Toast.error(lido.erro); return false; }
        if (!lido.modelos.length) { Toast.error(lido.avisos[0] || 'O arquivo não tem modelos.'); return false; }
        const path = caminhoModelosPessoais(uid);
        const nomes = this.templates.filter(t => t.dbPath === path).map(t => t.name || t.templateName);
        try {
            for (const m of lido.modelos) {
                const name = nomeLivre(m.name, nomes);
                nomes.push(name);
                await setDoc(doc(collection(db, path)), { name, templateName: name, items: m.items, usageCount: 0 });
            }
        } catch (e) {
            console.error('Erro ao importar modelos:', e);
            Toast.error('Não foi possível importar tudo. Confira a conexão e tente de novo.');
            await this.loadTemplates();
            return false;
        }
        await this.loadTemplates();
        Toast.success(`${lido.modelos.length} modelo(s) importado(s).` + (lido.avisos.length ? ` ${lido.avisos.length} ignorado(s).` : ''));
        return true;
    }

    showCatalogDropdown(matches) {
        const nameInput = document.getElementById('input-med-name');
        const parent = nameInput.parentElement;
        parent.style.position = 'relative';

        const dropdown = document.createElement('div');
        dropdown.className = "catalog-dropdown absolute z-[60] bg-white border border-gray-200 rounded-lg shadow-xl w-full max-h-48 overflow-y-auto mt-1 custom-scrollbar";
        dropdown.style.top = '100%';
        dropdown.style.left = '0';

        dropdown.innerHTML = matches.map((m, idx) => {
            const badges = [];
            if (m.is_high_alert) badges.push('<span class="bg-red-600 text-white text-[9px] font-bold px-1.5 py-0.5 rounded uppercase tracking-wide" title="Medicamento Potencialmente Perigoso (ISMP)">⚠️ Alto Risco</span>');
            if (m.lista_344) badges.push(`<span class="bg-yellow-100 text-yellow-800 border border-yellow-300 text-[9px] font-bold px-1.5 py-0.5 rounded uppercase" title="Portaria 344/98">${esc(m.lista_344)}</span>`);
            if (m.tarja === 'preta') badges.push('<span class="bg-black text-white text-[9px] font-bold px-1.5 py-0.5 rounded uppercase">Tarja Preta</span>');
            else if (m.tarja === 'vermelha') badges.push('<span class="bg-red-100 text-red-700 border border-red-300 text-[9px] font-bold px-1.5 py-0.5 rounded uppercase">Tarja Vermelha</span>');
            return `
            <div class="p-3 border-b hover:bg-blue-50 cursor-pointer transition text-sm flex justify-between items-center" data-idx="${idx}">
                <div>
                    <div class="font-bold text-gray-800 flex items-center gap-1.5 flex-wrap">${esc(m.name)} ${badges.join(' ')}</div>
                    ${m.brandName && m.brandName !== m.name ? `<div class="text-xs text-blue-600">Marca: ${esc(m.brandName)}</div>` : ''}
                </div>
                <div class="text-[10px] text-gray-400 bg-gray-100 px-2 py-1 rounded">Selecionar</div>
            </div>
        `;}).join('');

        dropdown.querySelectorAll('div[data-idx]').forEach(item => {
            item.onclick = (e) => {
                e.stopPropagation();

                const m = matches[item.getAttribute('data-idx')];
                nameInput.value = m.name;
                this.closeCatalogDropdown();
                this.handleMedicationSelect(m.name);
            };
        });

        parent.appendChild(dropdown);
    }

    closeCatalogDropdown() {
        const existing = document.querySelector('.catalog-dropdown');
        if (existing) existing.remove();
    }

    showProtocolDropdown(protocols) {
        const sortedProtos = [...protocols].sort((a, b) => (b.count || 0) - (a.count || 0));

        const dropdown = document.createElement('div');
        dropdown.className = "protocol-dropdown absolute z-50 bg-white border border-gray-200 rounded-lg shadow-xl animate-fade-in custom-scrollbar";
        dropdown.style.width = document.getElementById('input-med-usage').offsetWidth + 'px';
        dropdown.style.maxHeight = '200px';
        dropdown.style.overflowY = 'auto';

        const usageInput = document.getElementById('input-med-usage');

        const parent = usageInput.parentElement;
        parent.style.position = 'relative';
        dropdown.style.top = '100%';
        dropdown.style.left = '0';
        dropdown.style.marginTop = '4px';

        dropdown.innerHTML = sortedProtos.map((p, idx) => `
            <div class="p-3 border-b hover:bg-blue-50 cursor-pointer transition group last:border-0" data-idx="${idx}">
                <div class="font-mono text-sm text-gray-800 mb-1 leading-snug">${esc(p.text)}</div>
                <div class="flex justify-between items-center mt-1">
                    <span class="text-[10px] font-bold text-gray-500 uppercase tracking-wider bg-gray-100 px-2 py-0.5 rounded border border-gray-200 group-hover:bg-white">
                        ${esc(p.label || 'Padrão')}
                    </span>
                    <div class="flex items-center gap-2">
                        ${p.cases ? `<span class="text-[9px] text-blue-700 bg-blue-50 px-1 border border-blue-200 rounded" title="A prescrição muda conforme o paciente">🔀 casos</span>` : ''}
                        ${p.total ? `<span class="text-[9px] text-gray-500 bg-gray-50 px-1 border rounded">Qtd: ${esc(p.total)}</span>` : ''}
                        <span class="text-[9px] text-gray-300 group-hover:text-blue-400 transition">
                            ${p.count || 0} usos
                        </span>
                    </div>
                </div>
            </div>
        `).join('');

        dropdown.querySelectorAll('div[data-idx]').forEach(item => {
            item.onclick = () => {
                const idx = item.getAttribute('data-idx');
                const selectedProto = sortedProtos[idx];

                if (selectedProto.cases) {
                    // Posologia com casos: carrega o painel Casos; o caso aplicável é escolhido ao adicionar o item
                    this._cases.setTree(selectedProto.cases);
                    const det = document.getElementById('cases-details');
                    if (det) det.open = true;
                    if (!selectedProto.count) selectedProto.count = 0;
                    selectedProto.count++;
                    this.incrementProtocolUsage(this.selectedMedication, selectedProto);
                    this.closeProtocolDropdown();
                    return;
                }
                this.setUsageInputValue(selectedProto.text);

                let finalTotal = '';

                if (selectedProto.qty) {
                    const unit = selectedProto.unit || '';
                    finalTotal = unit ? `${selectedProto.qty} ${unit}` : selectedProto.qty;
                } else if (selectedProto.total) {
                    finalTotal = selectedProto.total;
                } else if (this.selectedMedication.volume) {
                    finalTotal = this.selectedMedication.volume;
                }

                if (!finalTotal && this.selectedMedication.supply && this.selectedMedication.supply.unit) {
                    finalTotal = this.selectedMedication.supply.unit;
                }

                if (finalTotal) this.setTotalInputValue(finalTotal);

                if (!selectedProto.count) selectedProto.count = 0;
                selectedProto.count++;

                this.incrementProtocolUsage(this.selectedMedication, selectedProto);

                this.closeProtocolDropdown();
            };
        });

        parent.appendChild(dropdown);
    }

    closeProtocolDropdown() {
        const existing = document.querySelector('.protocol-dropdown');
        if (existing) existing.remove();
    }

    setUsageInputValue(text) {
        const input = document.getElementById('input-med-usage');
        if (input) {
            input.value = text;
            input.focus();
            input.dispatchEvent(new Event('input'));
        }
    }

    setTotalInputValue(text) {
        const qtyEl  = document.getElementById('input-med-qty');
        const unitEl = document.getElementById('input-med-unit');
        if (!qtyEl) return;
        const { qty, unit } = parseTotalString(text);
        qtyEl.value = qty;
        if (unitEl) unitEl.value = unit;
        qtyEl.dispatchEvent(new Event('input'));
    }

    async incrementProtocolUsage(med, proto) {
        if (!med || !med.protocols) return;

        const protoIndex = med.protocols.findIndex(p => p.text === proto.text && p.label === proto.label);

        if (protoIndex !== -1) {
            med.protocols[protoIndex].count = (med.protocols[protoIndex].count || 0) + 1;
            med.usageCount = (med.usageCount || 0) + 1;

            try {
                await updateMedicationInCatalog(med.id, {
                    protocols: med.protocols,
                    usageCount: med.usageCount
                });
            } catch (e) {
                console.error("Erro ao salvar contagem de protocolo", e);
            }
        }
    }

    /** Estado das partes (fases, ciclo, dias do mês, doses por horário) enquanto o texto ainda é o gerado pela barra; senão null. */
    _estadoPartes() {
        const usage = (document.getElementById('input-med-usage')?.value || '').trim();
        if (!this._fases || !this._fasesTexto || usage !== this._fasesTexto) return null;
        return estadoDePartes({ fases: this._fases, ciclo: this._ciclo, diasMes: this._diasMes, horarios: this._horarios });
    }

    /** "Salvar parte": troca a parte `i` pelo que está nos blocos e refaz texto e total do item inteiro. */
    _salvarParte(i) {
        const e = this._estadoPartes();
        if (!e) return;
        const r = substituirParte(e, i, this._posology.read());
        if (r.erro) { Toast.info(r.erro); return; }
        const frase = [r.frase, this._inicioTexto].filter(Boolean).join(' ');
        const usageEl = document.getElementById('input-med-usage');
        if (usageEl) { usageEl.value = frase; }
        this._fases = r.estado.fases; this._horarios = r.estado.horarios || this._horarios; this._fasesTexto = frase;
        const qtyEl = document.getElementById('input-med-qty'), unitEl = document.getElementById('input-med-unit');
        if (r.total && qtyEl && unitEl) {
            if (!qtyEl.value.trim()) { qtyEl.value = r.total.qty; unitEl.value = r.total.unit; qtyEl.dispatchEvent(new Event('input', { bubbles: true })); }
            else if (qtyEl.value.trim() !== r.total.qty) Toast.info(`O total sugerido agora é ${r.total.qty} ${r.total.unit}; o campo Total já tinha outro valor e não foi mudado.`, 6000);
        }
        this._posology.resetAuto();
        this._partes?.fim();
        Toast.success('Parte salva. O texto foi refeito com todas as partes.');
    }

    /** Lê a posologia estruturada do formulário (null se nada foi preenchido) */
    readStructuredPosology() {
        return this._posology ? this._posology.read() : null;
    }

    /** `item` (opcional): item que está sendo editado; se o texto dele ainda correspondia à estrutura, o painel volta a acompanhá-lo */
    fillStructuredPosology(p, syncedText = '') {
        this._posology?.fill(p, { syncedText });
    }

    clearStructuredPosology() {
        this._posology?.clear();
    }

    /** Botão "Refazer texto": gera o texto de novo a partir dos botões */
    async handleGeneratePosology() {
        if (!this._posology) return;
        const composta = !!this._estadoPartes();
        const msg = composta
            ? 'O texto tem várias partes (fases, ciclo ou doses por horário). Substituir por um texto de uma dose só, a dos blocos? As outras partes serão perdidas. Para mudar uma parte, use "Editar nos blocos" na lista de partes.'
            : 'O campo de posologia já tem texto. Substituir pelo texto gerado?';
        const confirmFn = async () => window.RegexUI?.confirm
            ? window.RegexUI.confirm('Substituir posologia', msg, { confirmText: 'Substituir' })
            : perguntar('Substituir posologia', msg, { confirmar: 'Substituir' });
        const r = await this._posology.regenerate(confirmFn);
        if (!r.ok && r.message) Toast.info(r.message);
        if (r.ok && composta) { this._fases = null; this._ciclo = null; this._diasMes = null; this._horarios = null; this._fasesTexto = ''; this._partes?.fim(); }
    }

    handleAddObservation() {
        const nameInput = document.getElementById('input-med-name');
        const usageInput = document.getElementById('input-med-usage');

        const usage = usageInput.value;
        const name = nameInput.value;

        if (usage) {
            this._insertItem({
                name: name,
                usage: usage,
                isObs: true
            });
            this.refreshList();

            nameInput.value = ''; usageInput.value = '';
            const qtyElObs  = document.getElementById('input-med-qty');
            const unitElObs = document.getElementById('input-med-unit');
            if (qtyElObs)  qtyElObs.value  = '';
            if (unitElObs) unitElObs.value = '';
            const obsCard = document.getElementById('med-selected-card');
            if (obsCard) obsCard.classList.add('hidden');
            const obsWrapper = document.getElementById('med-name-input-wrapper');
            if (obsWrapper) obsWrapper.classList.remove('hidden');
            const obsClearBtn = document.getElementById('btn-clear-med-name');
            if (obsClearBtn) obsClearBtn.classList.add('hidden');
            this._guidedForce = false;
            this._guidedEndFreeText();
            this._guidedSync?.();
            this._guidedReveal?.();
            usageInput.focus();
        } else {
            Toast.info("Escreva o texto da observação no campo posologia.");
            this._guidedForce = true;   // modo guiado: mostra o campo de texto para a observação
            this._guidedSync?.();
            usageInput.focus();
        }
    }

    handleAddMedication() {
        const nameInput  = document.getElementById('input-med-name');
        const usageInput = document.getElementById('input-med-usage');
        const qtyEl      = document.getElementById('input-med-qty');
        const unitEl     = document.getElementById('input-med-unit');

        const weightVal = document.getElementById('presc-weight').value;
        const dobVal    = document.getElementById('presc-dob').value;

        const name  = nameInput.value;
        let usage = usageInput.value;
        // Compõe total a partir dos dois novos campos
        let total = composeTotalString(qtyEl?.value || '', unitEl?.value || '');
        const isSpecialStr = document.getElementById('input-med-special')?.value;
        const isSpecial    = isSpecialStr === 'true';

        // Casos: vale só a prescrição do caso aplicável ao paciente; sem caso ou sem dado, bloqueia
        let casesTree = null, caseResult = null, casePosology;
        if (this._cases?.enabled()) {
            const chk = this._cases.check();
            if (!chk.ok) return Toast.error(`Casos: ${chk.problems[0]}`);
            const ev = this._cases.evaluate();
            if (!ev.ok) return Toast.error(`Casos: ${ev.message}`);
            ev.overlaps.forEach(o => Toast.warning(`Casos: ${o} valem juntos; usei o primeiro.`, 6000));
            usage = ev.rx.usage;
            total = composeTotalString(ev.rx.qty || '', ev.rx.unit || '');
            casePosology = ev.rx.posology || null;
            casesTree = this._cases.getTree();
            caseResult = buildCaseResult(ev, this.readPatientForCases());
        }

        // CID-10 do item (indicação): obrigatório para anabolizante (lista C5)
        const cidSel = this._cidSearch?.getValue() || null;
        const cid = cidSel?.code || '';
        const cidName = cidSel?.name || '';
        if (name && usage) {
            if (!cid && this._cidSearch?.text()) { this._cidSearch.markInvalid(); return Toast.error('Escolha o CID-10 na lista (ou digite o código completo, ex.: E29.1).'); }
            if (!cid && this.updateCidRequirement()) { this._cidSearch?.markInvalid(); return Toast.error('Informe o CID-10 deste medicamento (obrigatório para anabolizante).'); }
            let processedUsage = usage;
            let processedTotal = total;
            const pickedDisplayForTotal = this._pickedMed?.display || null;

            // Posologia estruturada (opcional): lida antes para as fórmulas poderem usar `doses_dia`
            let posology = casesTree ? casePosology : this.readStructuredPosology();
            let originalDoseQty;
            const posCtx = { doses_dia: dosesPerDay(posology?.frequency) };

            if (usage.includes('${')) {
                const r = this.resolveFormulas(usage, weightVal, dobVal, posCtx);
                if (r.problems.length) return Toast.error(`Posologia: ${r.problems[0]}`);
                processedUsage = r.text;
            }

            if (total.includes('${')) {
                const r = this.resolveFormulas(total, weightVal, dobVal, posCtx);
                if (r.problems.length) return Toast.error(`Total: ${r.problems[0]}`);
                processedTotal = r.text;
            }

            // Posologia estruturada: valida, confere se o texto ainda corresponde a ela e resolve fórmulas da dose
            if (posology) {
                const posErrors = validatePosology(posology);
                if (posErrors.length) return Toast.error(`Posologia estruturada: ${posErrors[0]}`);

                const inSync = composePosology(posology) === usage.trim();
                if (posology.dose.qty.includes('${')) {
                    originalDoseQty = posology.dose.qty;
                    const r = this.resolveFormulas(posology.dose.qty, weightVal, dobVal, posCtx);
                    if (r.problems.length) return Toast.error(`Dose: ${r.problems[0]}`);
                    posology = { ...posology, dose: { ...posology.dose, qty: r.text } };
                }
                posology = { ...posology, in_sync: inSync };
            }

            // Total vazio: calcula a partir da posologia estruturada e da embalagem (sugestão com a conta à mostra)
            const inicioValido = this._inicio && this._inicioTexto && usage.includes(this._inicioTexto) ? this._inicio : null;
            const fasesValidas = this._fases && usage.trim() === this._fasesTexto ? this._fases : null;
            if (!String(processedTotal || '').trim() && posology && !fasesValidas) {
                const doseValue = parseFloat(String(posology.dose?.qty ?? '').replace(',', '.'));
                const t = computeTotal({ posology, doseValue, display: pickedDisplayForTotal });
                if (t.ok) {
                    processedTotal = composeTotalString(String(t.qty), t.unit);
                    total = processedTotal;
                    Toast.info(`Total calculado: ${processedTotal} (${t.memory})`, 9000);
                } else {
                    Toast.warning(`Total não calculado: ${t.message}`, 6000);
                }
            } else if (!String(processedTotal || '').trim()) {
                Toast.warning('Total não calculado: monte a posologia em blocos (dose, frequência e duração) ou digite o total.', 6000);
            }

            // Aviso de duplicata (não bloqueia), só após a validação e antes de inserir o item
            const nameLower = name.trim().toLowerCase();
            const alreadyInList = this.items.some(
                item => !item.isObs && item.name.trim().toLowerCase() === nameLower
            );
            if (alreadyInList) {
                Toast.warning(`"${name}" já está na receita. Verifique se é intencional.`);
            }

            // Dados do catálogo guardados no item: `display` (marca, concentração, apresentação, substâncias) e `catalog` (resto)
            const { display: pickedDisplay = null, ...pickedCatalog } = this._pickedMed || {};

            // Aviso de princípio ativo repetido (não bloqueia): mesma substância com nome comercial diferente
            findSharedIngredients(pickedDisplay, this.items).forEach(dup => {
                Toast.warning(`Princípio ativo repetido: ${dup.shared.join(', ')} já está em "${dup.name}".`, 6000);
            });

            this._insertItem({
                name,
                display: pickedDisplay,
                usage: processedUsage,
                originalUsage: usage,
                total: processedTotal,
                originalTotal: total,
                ...(originalDoseQty ? { originalDoseQty } : {}),
                is_special_request: isSpecial,
                // Posologia estruturada (null se não usada). `in_sync`: o texto `usage` ainda corresponde a ela
                posology,
                // Fases em sequência (desmame etc.): uma posologia por fase; null se não usa
                fases: fasesValidas,
                ciclo: fasesValidas ? this._ciclo || null : null,
                dias_mes: fasesValidas ? this._diasMes || null : null,
                horarios: fasesValidas ? this._horarios || null : null,
                // Início em data/após outro item (calculado na barra de comando); null se não usa
                inicio: inicioValido,
                inicio_data: inicioValido?.data || null,
                inicio_texto: inicioValido ? this._inicioTexto : null,
                // Casos (árvore condição → prescrição) e o caso que valeu para este paciente; null se não usa casos
                cases: casesTree,
                case_result: caseResult,
                // CID-10 (indicação) deste medicamento: código e nome; vazio se não informado
                cid,
                cid_name: cidName,
                // Dados do catálogo (tarja, registro...) quando o item foi escolhido na busca; null se digitado à mão
                catalog: this._pickedMed ? pickedCatalog : null,
                isObs: false
            });

            // Só conta o uso depois que o item passou na validação
            if (!this.selectedMedication) {
                const medInCatalog = this.medCatalog.find(m => m.name === name);
                if (medInCatalog) {
                    incrementMedicationUsage(medInCatalog.id).catch(console.error);
                }
            }

            this._fases = null; this._ciclo = null; this._diasMes = null; this._horarios = null; this._fasesTexto = ''; this._inicio = null; this._inicioTexto = ''; this._inicioData = ''; this._partes?.fim();
            this.refreshList();
            Toast.success("Adicionado!");

            nameInput.value = '';
            usageInput.value = '';
            if (qtyEl)  qtyEl.value  = '';
            if (unitEl) unitEl.value = '';
            document.getElementById('input-med-special').value = 'false';
            this.selectedMedication = null;
            this._clearPicked();
            this._totalSigma?.hide();
            this.clearStructuredPosology();
            this._cases?.clear();
            this._cidSearch?.clear();
            const addCard = document.getElementById('med-selected-card');
            if (addCard) addCard.classList.add('hidden');
            const addWrapper = document.getElementById('med-name-input-wrapper');
            if (addWrapper) addWrapper.classList.remove('hidden');
            const addClearBtn = document.getElementById('btn-clear-med-name');
            if (addClearBtn) addClearBtn.classList.add('hidden');
            this._guidedForce = false;
            this._guidedEndFreeText();
            this._guidedSync?.();
            nameInput.focus();
            this._guidedReveal?.();
        } else {
            Toast.error("Preencha nome e posologia");
        }
    }

    /** Itens para guardar como modelo: o resultado do caso (`case_result`) é do paciente atual, não do modelo. */
    itemsForTemplate() {
        return this.items.map(({ case_result, cid, cid_name, ...rest }) => rest);
    }

    /** Resumo dos casos de um item para as prévias dos modelos. */
    casesPreviewHtml(cases) {
        if (!cases) return '';
        const line = (label, slot) => `<div class="ml-2">• ${esc(label)}: ${slot?.node ? `outro conjunto (${esc(ASPECTS[slot.node.aspect]?.label?.toLowerCase() || '')})` : esc(slot?.rx?.usage || '(vazio)')}</div>`;
        return `<div class="text-[11px] text-blue-800 mt-1">🔀 Casos por ${esc(ASPECTS[cases.aspect]?.label?.toLowerCase() || '')}:
            ${cases.cases.map((c, i) => line(`Caso ${i + 1} (${describeCondition(c.when)})`, c.then)).join('')}
            ${cases.otherwise ? line('Caso contrário', cases.otherwise) : ''}</div>`;
    }

    /** Copia a receita em texto simples (para o prontuário). */
    /** Janela para colar a receita de outro sistema (PEC...) e importar as medicações depois da conferência. */
    openImportDialog() {
        const institutionId = window.state?.establishmentId ?? null;
        const buscarCatalogo = async (it) => {
            const opcoes = {
                userId: this.userId,
                institutionId,
                includeGlobal: true,
                includeInstitutional: !!institutionId,
                includeRegular: !!institutionId,
                favoritesCache: this._favoritesCache,
                institutionalCache: this._institutionalIds,
            };
            // buscas: o nome, nome + forma (para a forma certa, ex.: comprimido) e os apelidos do catálogo (ex.: NPH = Isofana)
            const termos = [it.nome, ...nomesAlternativos(it.nome)];
            const consultas = termos.flatMap((t) => (it.forma ? [t, `${t} ${it.forma}`] : [t]));
            const results = [];
            const vistos = new Set();
            for (const c of consultas) {
                const lote = await searchMedications(c, 'receita', opcoes).catch(() => []);
                lote.forEach(r => { const k = `${r.source}:${r.id}`; if (!vistos.has(k)) { vistos.add(k); results.push(r); } });
            }
            // Genérico (princípio ativo/associação) primeiro, como na busca da receita
            try {
                const generic = [];
                const catalogo = await loadActiveCatalog();
                for (const t of termos) {
                    for (const entry of matchCatalog(t, catalogo, 2)) {
                        const rows = await searchGenericPresentations(entry);
                        rows.forEach(r => generic.push({ source: 'generic', id: r.id, data: r.data }));
                    }
                }
                results.unshift(...generic);
            } catch (err) {
                console.warn('[Importar] Busca por genérico indisponível:', err.message);
            }
            return candidatosDoCatalogo(it, results, { resolveControlType, formatMedicalName });
        };
        new ImportReceitaDialog({
            buscarCatalogo,
            onImport: (itens) => {
                this.items = [...this.items, ...itens];
                this.refreshList();
                Toast.success(`${itens.length} ${itens.length === 1 ? 'medicação importada' : 'medicações importadas'}. Confira antes de imprimir.`);
            },
        }).open();
    }

    async copyPrescriptionText() {
        if (this.items.length === 0) return Toast.error("A receita está vazia!");
        if (!this.ensureRequirements()) return;
        const texto = receitaParaTexto(this.items);
        try {
            await navigator.clipboard.writeText(texto);
        } catch (_) {
            const ta = document.createElement('textarea');   // plano B quando o navegador bloqueia a área de transferência
            ta.value = texto;
            ta.style.cssText = 'position:fixed;opacity:0';
            document.body.appendChild(ta);
            ta.select();
            const ok = document.execCommand('copy');
            ta.remove();
            if (!ok) return Toast.error("Não foi possível copiar. Tente de novo.");
        }
        // Copiar texto não conta como receita emitida: não grava no histórico (só imprimir grava)
        Toast.success("Receita copiada em texto. Cole no prontuário.");
    }

    /** Avisa quem abriu a receita (módulo Prescrição grava o histórico do paciente). Erro do ouvinte nunca atrapalha a impressão. */
    notifyIssued(acao, extra = {}) {
        if (typeof this.onIssued !== 'function' || this.isTestMode()) return;   // modo teste não grava histórico nem cadastra paciente
        try {
            Promise.resolve(this.onIssued({
                acao, prescricaoId: this.getPrescricaoId(), items: this.items,
                paciente: {
                    id: this.patientData?.id,
                    name: document.getElementById('presc-name')?.value || '',
                    weight: document.getElementById('presc-weight')?.value || '',
                    height: document.getElementById('presc-height')?.value || '',
                    allergies: document.getElementById('presc-allergies')?.value || '',
                },
                ...extra,
            })).catch(e => console.warn('[Receita] histórico não gravado:', e));
        } catch (e) { console.warn('[Receita] histórico não gravado:', e); }
    }

    async handleSaveTemplate() {
        if (this.items.length === 0) return Toast.error("A receita está vazia!");

        const sidebar = this.container.querySelector('#template-sidebar');
        const backdrop = this.container.querySelector('#template-sidebar-backdrop');
        if (sidebar) sidebar.classList.remove('translate-x-full');
        if (backdrop) backdrop.classList.remove('hidden');

        const existingInline = document.getElementById('inline-save-box');
        if (existingInline) existingInline.remove();

        const inlineHtml = `
            <div id="inline-save-box" class="bg-blue-50 border-b border-blue-200 p-4 shadow-inner relative flex-shrink-0 animate-fade-in z-[80]">
                <label class="block text-xs font-bold text-gray-600 mb-1">Nome do Protocolo</label>
                <input type="text" id="inline-template-name" class="w-full bg-white border border-blue-300 rounded focus:border-blue-600 outline-none text-sm font-bold text-gray-800 p-2 mb-3" placeholder="Ex: Protocolo Amigdalite">
                
                <label class="block text-xs font-bold text-gray-600 mb-1">Visibilidade (Escopo)</label>
                <select id="inline-template-scope" class="w-full bg-white border border-blue-300 rounded p-2 text-sm text-gray-700 outline-none">
                    <option value="Pessoal">👤 Pessoal (Apenas eu)</option>
                    ${this.soloMode || !window.state?.establishmentId ? '' : '<option value="Clínica">🏥 Local (Todos na clínica)</option>'}
                </select>
                
                <div class="flex justify-end gap-2 mt-4">
                    <button id="btn-inline-cancel" class="text-xs text-gray-500 hover:text-red-500 font-medium px-2 transition">Cancelar</button>
                    <button id="btn-inline-confirm" class="text-xs bg-blue-600 text-white px-4 py-1.5 rounded shadow hover:bg-blue-700 font-bold transition">Salvar Modelo</button>
                </div>
            </div>
        `;

        const listContainer = document.getElementById('template-list-container');
        if (!listContainer) return;
        listContainer.insertAdjacentHTML('beforebegin', inlineHtml);

        const inputName = document.getElementById('inline-template-name');
        const selectScope = document.getElementById('inline-template-scope');

        inputName.focus();

        const saveAction = async () => {
            const name = inputName.value.trim();
            const scope = selectScope.value;
            if (!name) return Toast.error("O nome não pode estar vazio.");

            const safeUid = (window.state && window.state.establishmentId) ? window.state.establishmentId : this.userId;
            const ownerUid = this.ownerUid();
            if (scope !== 'Clínica' && !ownerUid) return Toast.error("Entre na sua conta para salvar modelos pessoais.");
            const path = scope === 'Clínica' ? `institutions/${safeUid}/establishment_templates` : caminhoModelosPessoais(ownerUid);
            const existingTemplate = this.templates.find(t =>
                ((t.name || t.templateName || '').toLowerCase() === name.toLowerCase()) &&
                t.dbPath === path
            );

            if (existingTemplate) {
                const confirmedUpdate = await RegexUI.confirm(
                    'Modelo já existe',
                    `Já existe um modelo chamado "${name}" no escopo ${scope}. Deseja atualizá-lo com esta nova receita?`,
                    { confirmText: 'Sim, atualizar' }
                );
                if (!confirmedUpdate) {
                    return;
                }
            }

            inputName.disabled = true;
            document.getElementById('btn-inline-confirm').innerText = "Salvando...";

            try {
                if (existingTemplate) {
                    await updateDoc(doc(db, path, existingTemplate.id), { items: this.itemsForTemplate() });
                    Toast.success("Modelo atualizado com sucesso!");
                } else {
                    await setDoc(doc(collection(db, path)), { name, templateName: name, items: this.itemsForTemplate(), usageCount: 0 });
                    Toast.success("Novo modelo salvo com sucesso!");
                }

                document.getElementById('inline-save-box').remove();
                await this.loadTemplates();
            } catch (e) {
                console.error("Erro ao salvar modelo: ", e);
                Toast.error("Erro ao salvar");
                inputName.disabled = false;
                document.getElementById('btn-inline-confirm').innerText = "Salvar Modelo";
            }
        };

        document.getElementById('btn-inline-confirm').onclick = saveAction;
        document.getElementById('btn-inline-cancel').onclick = () => document.getElementById('inline-save-box').remove();
    }

    askPrescriptionType() {
        return new Promise((resolve) => {
            const modalHtml = `
                <div id="type-selection-overlay" class="fixed inset-0 bg-black bg-opacity-60 flex justify-center items-center z-[60] backdrop-blur-sm animate-fade-in">
                    <div class="bg-white p-6 rounded-xl shadow-2xl max-w-sm w-full text-center border border-gray-200 transform transition-all scale-100">
                        <div class="mb-4 text-blue-600 text-5xl">📄</div>
                        <h3 class="text-xl font-bold text-gray-800 mb-2">Qual o modelo de impressão?</h3>
                        <p class="text-gray-500 text-sm mb-6">Selecione o layout adequado para os medicamentos prescritos.</p>
                        
                        <div class="flex flex-col gap-3">
                            <button id="btn-type-common" class="w-full bg-blue-50 text-blue-700 font-bold py-3 px-4 rounded-lg border border-blue-200 hover:bg-blue-100 transition flex items-center justify-center gap-2 group">
                                <span>Receita Simples (Comum)</span>
                                <span class="group-hover:translate-x-1 transition-transform">→</span>
                            </button>
                            <button id="btn-type-special" class="w-full bg-yellow-50 text-yellow-700 font-bold py-3 px-4 rounded-lg border border-yellow-200 hover:bg-yellow-100 transition flex items-center justify-center gap-2 group">
                                <span>Receita de Controle Especial</span>
                                <span class="text-xs bg-yellow-200 px-2 py-0.5 rounded text-yellow-800 uppercase tracking-wider">C1/C5</span>
                            </button>
                        </div>
                        <button id="btn-type-cancel" class="mt-4 text-gray-400 text-sm hover:text-red-500 underline decoration-dotted">Cancelar Impressão</button>
                    </div>
                </div>
            `;

            const wrapper = document.createElement('div');
            wrapper.innerHTML = modalHtml;
            document.body.appendChild(wrapper);

            const close = (value) => {
                wrapper.remove();
                resolve(value);
            };

            wrapper.querySelector('#btn-type-common').onclick = () => close('comum');
            wrapper.querySelector('#btn-type-special').onclick = () => close('especial');
            wrapper.querySelector('#btn-type-cancel').onclick = () => close(null);
            wrapper.querySelector('#type-selection-overlay').onclick = (e) => {
                if (e.target.id === 'type-selection-overlay') close(null);
            }
        });
    }

    /** Folha "Seu tratamento" (quadro do dia + linha do tempo): antes, o médico confere "para que serve" de cada medicamento. */
    async imprimirPlanoTratamento() {
        const meds = this.items.filter((i) => !i.isObs && String(i.name || '').trim());
        if (!meds.length) { Toast.error('Adicione ao menos um medicamento à receita.'); return; }
        const [{ montarPlano }, { PlanoTratamentoView }, { PrintUtils }, { abrirPlanoDialog }] = await Promise.all([
            import('../utils/planoTratamento.js'), import('./PlanoTratamentoView.js'), import('./PrintUtils.js'), import('./PlanoTratamentoDialog.js'),
        ]);
        const limpa = (t) => String(t ?? '').replace(/\s+/g, ' ').trim();
        const nomeDe = (i) => limpa(medDisplayLines(i.display, i.name, NOME_RECEITA).title) || limpa(i.name);
        abrirPlanoDialog(meds.map((i) => ({ nome: nomeDe(i), finalidade: i.finalidade || '', classe: i.catalog?.therapeutic_class || '' })), (finalidades, rodape) => {
            meds.forEach((i, k) => { i.finalidade = finalidades[k]; });   // lembra durante a receita; não vai para a impressão da receita
            const plano = montarPlano(this.items, { nomeDe });
            const info = PrintUtils.resolveDoctorInfo({});
            PrintUtils.openPrintWindow(PlanoTratamentoView.getPrintHTML(plano, { paciente: { name: document.getElementById('presc-name')?.value || '' }, medico: { nome: info.doctorName }, rodape }),
                this.soloMode && !this.isTestMode() ? { tipo: 'esquema', paciente: { id: this.patientData?.id, name: document.getElementById('presc-name')?.value || '' } } : null);
        });
    }

    async printPrescription(tipoReceitaPreDefinido = null, { enviar = false } = {}) {
        if (enviar && this.isTestMode()) return Toast.error('Modo teste: a receita de teste não é enviada ao paciente.');
        if (!this.ensureRequirements()) return;
        // Uma prescrição, vários documentos: a tela agrupa os itens por tipo de receita (e deixa ajustar) antes de imprimir.
        // `tipoReceitaPreDefinido` ('comum'/'especial'): imprime tudo num documento só, sem a tela (uso programático).
        let documents = null;
        let withQr = false;
        if (!tipoReceitaPreDefinido) {
            const choice = await openPrintDocumentsDialog(this.items, { locais: this.locaisOpcoes || [], localId: this.localAtualId || '' });
            if (!choice || !choice.documents.length) return;
            if (this.onTrocarLocal && choice.localId && choice.localId !== this.localAtualId) {   // médico escolheu outro local para o cabeçalho
                const novo = this.onTrocarLocal(choice.localId);
                if (novo) { this.institutionData = novo; this.localAtualId = choice.localId; }
            }
            documents = choice.documents;
            withQr = choice.withQr;
        }

        const globalConfig = (window.state && window.state.config) ? window.state.config : {};
        const globalUser = (window.state && window.state.user) ? window.state.user : { uid: this.userId };

        const pData = {
            name: nomeParaImpressao(document.getElementById('presc-name')?.value || (this.isTestMode() ? 'TESTE (sem paciente)' : ''), this.printNameMode),   // modo do médico (módulo Prescrição); sem modo = como digitado
            gender: document.getElementById('presc-gender')?.value || '',
            cpf: document.getElementById('presc-cpf')?.value || '',
            weight: document.getElementById('presc-weight')?.value || '',
            address: document.getElementById('presc-address')?.value || '',
            birthdate: (() => {
                const v = document.getElementById('presc-dob')?.value || '';
                if (!v) return '';
                // Se YYYY-MM-DD → converte para dd/mm/aaaa sem passar por Date (evita UTC -1 dia)
                if (/^\d{4}-\d{2}-\d{2}$/.test(v)) {
                    const [y, m, d] = v.split('-');
                    return `${d}/${m}/${y}`;
                }
                return v; // Já está no formato dd/mm/aaaa
            })(),
            age: document.getElementById('presc-dob')?.value
                ? this.calculateDisplayAge(document.getElementById('presc-dob').value)
                : '',
            items: this.items,
            prescriberCpf: this.getPrescriberCpf(),
            institution: this.institutionData,
            ...this.readNoCpfFields()
        };

        // Fase 2 do QR: registra os documentos no servidor e imprime com QR/código; sem conexão, imprime "sem verificação"
        // Sem QR por escolha do médico: não consulta o servidor e a folha sai só para assinar à mão
        if (documents && withQr) documents = await this.emitDocuments(documents, pData);

        if (typeof PrescriptionView !== 'undefined' && typeof PrescriptionView.getPrintHTML === 'function') {
            const html = documents
                ? PrescriptionView.getPrintDocumentsHTML(pData, globalConfig, globalUser, documents)
                : PrescriptionView.getPrintHTML(pData, globalConfig, globalUser, tipoReceitaPreDefinido);
            const ctxEnvio = this.soloMode && !this.isTestMode() ? {
                tipo: 'receita', paciente: { id: this.patientData?.id, name: document.getElementById('presc-name')?.value || '' },
                enviarDireto: enviar,
                resumo: resumoDeReceita(this.items),
                controleEspecial: (documents || []).some(d => String(d.printType || '').toUpperCase() === 'ESPECIAL') || String(tipoReceitaPreDefinido || '').toUpperCase() === 'ESPECIAL',
            } : null;
            import('./PrintUtils.js').then(({ PrintUtils }) => PrintUtils.openPrintWindow(html, ctxEnvio));
            this.notifyIssued(enviar ? 'enviada' : 'impressa', { tipos: (documents || []).map(d => d.printType) });
        } else {
            console.error("Classe PrescriptionView não encontrada!");
            avisarErro('Erro interno', 'Visualizador de impressão não configurado.');
        }
    }

    /** Id estável da prescrição durante a edição (reimprimir não gera documentos novos se nada mudou). */
    getPrescricaoId() {
        const saved = this.patientData?.receitaId;
        if (saved) return saved;
        if (!this._prescricaoId) this._prescricaoId = 'rx_' + Date.now() + '_' + Math.random().toString(36).slice(2, 9);
        return this._prescricaoId;
    }

    /** Pede ao servidor os códigos de cada documento e anexa `verification` (QR, código curto, hash). */
    async emitDocuments(documents, pData) {
        const institutionId = window.state?.establishmentId ?? null;
        let codes = null;
        if (institutionId) {
            let ds = {};
            try { ds = JSON.parse(localStorage.getItem('doctorSettings') || '{}'); } catch { /* sem dados do profissional */ }
            const payload = buildEmissionPayload({
                institutionId,
                prescricaoId: this.getPrescricaoId(),
                documents,
                patient: { id: this.patientData?.id, name: pData.name, cpf: pData.cpf, passaporte: pData.passaporte, passaportePais: pData.passaportePais, justificativaSemCpf: pData.justificativaSemCpf },
                emitente: { nome: ds.name || window.state?.userDisplayName || '', conselho: ds.councilCustomAcronym || 'CRM', numero: ds.crm || '', uf: ds.uf || '' },
            });
            const res = await emitirDocumentos(payload);
            if (res.ok) codes = res.documentos;
            else console.warn('[Receita] emissão indisponível:', res.error || 'offline');
        }
        if (!codes) Toast.warning('Sem conexão com o servidor: a receita será impressa sem QR (não verificável).', 6000);
        else this._emitted = mergeDocumentos(this._emitted, codes);
        const qrs = codes ? await Promise.all(documents.map(d => {
            const c = codes.find(x => x.ref === (d.id || d.key));
            return c ? qrDataUrl(c.url) : '';
        })) : [];
        return attachCodes(documents, codes, qrs);
    }

    /**
     * Resolve as fórmulas ${...} de um texto usando peso e nascimento do paciente.
     * Retorna o texto calculado e a lista de problemas (dado ausente ou fórmula com erro).
     * Quando há problemas, o texto NÃO deve ser gravado na receita.
     */
    resolveFormulas(text, weightVal, dobVal, extra = {}) {
        // `extra`: variáveis da posologia (ex.: doses_dia, vindo da frequência)
        const ctx = { ...this.prepareContext(weightVal, dobVal), ...extra };
        const problems = [];

        if (usesDosesPerDay(text) && !(ctx.doses_dia > 0)) {
            problems.push('A fórmula usa doses_dia: escolha a frequência "a cada X horas" ou "X vezes ao dia" na posologia estruturada.');
            return { text, problems };
        }

        const missing = formulaEngine.missingInputs(text, { peso: ctx.peso, hasAge: !!dobVal });
        if (missing.includes('peso')) problems.push('Informe o peso do paciente para calcular a fórmula.');
        if (missing.includes('idade')) problems.push('Informe a data de nascimento do paciente para calcular a fórmula.');

        const { text: resolved, errors } = formulaEngine.parseTextDetailed(text, ctx);
        errors.forEach(f => problems.push(`Erro na fórmula: ${f}`));

        return { text: resolved, problems };
    }

    prepareContext(weightString, birthDateString) {
        const altura = parseFloat(String(document.getElementById('presc-height')?.value || '').replace(',', '.')) || 0;
        const safeWeight = weightString ? weightString.toString().replace(',', '.') : '0';
        const weight = parseFloat(safeWeight) || 0;
        let anos = 0; let meses = 0;

        if (birthDateString) {
            const today = new Date(); const birth = new Date(birthDateString);
            anos = today.getFullYear() - birth.getFullYear();
            const m = today.getMonth() - birth.getMonth();
            if (m < 0 || (m === 0 && today.getDate() < birth.getDate())) anos--;
            meses = (anos * 12) + (today.getMonth() - birth.getMonth());
            if (today.getDate() < birth.getDate()) meses--;
            meses = Math.max(0, meses); anos = Math.max(0, anos);
        }
        return formulaEngine.buildPatientContext({ peso: weight, anos, meses, altura, sc: bodySurfaceArea(weight, altura, document.getElementById('presc-bsa-formula')?.value || 'mosteller') || 0 });
    }

    calculateDisplayAge(dateString) {
        // Idade com concordância e meses/dias para crianças (utils/idade.js), no fuso de São Paulo
        return idadeParaTexto(dateString) || '---';
    }

    refreshList() {
        this.updateRequirementsNote?.();
        this._refreshPageBar?.();
        const listEl = document.getElementById('medication-list');
        if (!listEl) return;

        const draftKey = `draft_presc_${this.patientData?.id || 'novo'}`;
        if (this.items.length > 0) {
            const draft = {
                items: this.items,
                weight: document.getElementById('presc-weight')?.value || '',
                address: document.getElementById('presc-address')?.value || '',
            };
            try { localStorage.setItem(draftKey, JSON.stringify(draft)); } catch (_) {}
        } else {
            localStorage.removeItem(draftKey);
        }

        this._guidedDock?.();   // a caixa de busca não pode ficar dentro da lista que vai ser redesenhada
        listEl.innerHTML = PrescriptionView.getListHTML(this.items);
        this._guidedPlace?.();

        // ── Drag-and-Drop para reordenar itens ────────────────────────────────
        let dndSrc = null;
        listEl.querySelectorAll('.med-item-draggable').forEach(el => {
            el.addEventListener('dragstart', (e) => {
                dndSrc = parseInt(el.dataset.index, 10);
                e.dataTransfer.effectAllowed = 'move';
                setTimeout(() => el.classList.add('opacity-40'), 0);
            });
            el.addEventListener('dragend', () => {
                el.classList.remove('opacity-40');
                listEl.querySelectorAll('.med-item-draggable').forEach(x => x.classList.remove('ring-2', 'ring-blue-400'));
            });
            el.addEventListener('dragover', (e) => {
                e.preventDefault();
                e.dataTransfer.dropEffect = 'move';
                listEl.querySelectorAll('.med-item-draggable').forEach(x => x.classList.remove('ring-2', 'ring-blue-400'));
                el.classList.add('ring-2', 'ring-blue-400');
            });
            el.addEventListener('drop', (e) => {
                e.preventDefault();
                const dst = parseInt(el.dataset.index, 10);
                if (dndSrc !== null && dndSrc !== dst) {
                    const moved = this.items.splice(dndSrc, 1)[0];
                    this.items.splice(dst, 0, moved);
                    this.refreshList();
                }
            });
        });

        // Clique no card do medicamento (fora dos botões e campos): abre a barra lateral com a bula (banco de bulas, BulasMed)
        listEl.onclick = (e) => {
            if (e.target.closest('button, a, input, textarea, select, .cursor-grab')) return;
            const card = e.target.closest('.med-item-draggable');
            const item = card ? this.items[parseInt(card.dataset.index, 10)] : null;
            if (!item || item.isObs) return;
            import('./BulaSidebar.js').then(({ openBulaSidebar }) => openBulaSidebar(item)).catch(console.error);
        };

        window.removeMedItem = (idx) => {
            this.items.splice(idx, 1);
            if (this._editAt != null && idx < this._editAt) this._editAt--;
            this.refreshList();
        };
        window.moveMedItem = (idx, direction) => {
            const newIdx = idx + direction;
            if (newIdx < 0 || newIdx >= this.items.length) return;
            [this.items[idx], this.items[newIdx]] = [this.items[newIdx], this.items[idx]];
            this.refreshList();
        };

        window.editMedItem = (idx) => {
            // Já editando outro item: ele volta para o lugar dele antes de abrir este
            if (this._editItem) {
                const back = this._editAt;
                this._restoreEditItem();
                if (idx >= back) idx++;
            }
            const item = this.items[idx];
            const medNameInput = document.getElementById('input-med-name');
            medNameInput.value = item.name;
            // Item vinculado (com código do medicamento): mantém o vínculo e mostra o card, como na hora de escolher.
            // Item sem código (texto livre ou receita antiga): continua texto livre.
            this._clearPicked();
            this._pickedMed = restorePickedMed(item);
            medNameInput.dataset.fromCatalog = this._pickedMed ? 'true' : '';
            this._showPickedCard(item.name);
            document.getElementById('btn-clear-med-name')?.classList.toggle('hidden', !item.name?.trim());
            this.fillStructuredPosology(item.posology || null, item.posology?.in_sync ? (item.originalUsage || item.usage || '').trim() : '');
            document.getElementById('input-med-usage').value = item.originalUsage || item.usage;
            // Item composto (fases, ciclo, dias do mês, doses por horário): a lista de partes volta enquanto o texto não for mudado
            this._fases = null; this._ciclo = null; this._diasMes = null; this._horarios = null; this._fasesTexto = ''; this._inicio = null; this._inicioTexto = ''; this._inicioData = '';
            if (Array.isArray(item.fases) && item.fases.length) {
                this._fases = item.fases; this._ciclo = item.ciclo || null; this._diasMes = item.dias_mes || null; this._horarios = item.horarios || null;
                this._fasesTexto = String(item.originalUsage || item.usage || '').trim();
                this._inicio = item.inicio || null; this._inicioData = item.inicio_data || ''; this._inicioTexto = item.inicio_texto || '';
            }
            this._partes?.refresh();
            if (this._pickedMed) { // via/unidade sugeridas pela apresentação, como ao escolher na busca
                const d = this._pickedMed.display;
                this._posology?.setSuggestions(suggestAdministration({ form: d?.form || '', presentation: d?.presentation || '' }));
            }
            // Restaura total nos dois campos separados
            const { qty: editQty, unit: editUnit } = parseTotalString(item.originalTotal || item.total || '');
            const editQtyEl  = document.getElementById('input-med-qty');
            const editUnitEl = document.getElementById('input-med-unit');
            if (editQtyEl)  editQtyEl.value  = editQty;
            if (editUnitEl) editUnitEl.value = editUnit;

            this.items.splice(idx, 1);
            if (this._guidedOn()) { this._editAt = idx; this._editItem = item; document.getElementById('search-results-ambulatory')?.classList.add('hidden'); }   // guiado: edita no próprio lugar
            this.refreshList();
            this._guidedSync();
            this._guidedReveal();

            this._cases?.setTree(item.cases || null);
            this._cidSearch?.setValue(item.cid ? { code: item.cid, name: item.cid_name || '' } : null);
            this.updateCidRequirement();
            document.getElementById('input-med-usage').focus();
        };
    }
}