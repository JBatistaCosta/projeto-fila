// src/ui/MedicationProfileModal.js
// Modal de detalhe de um medicamento específico (medication_profile).
// Mostra:
//   - Cabeçalho com nome + tarja + tipo de receita + short_code + link p/ grupo
//   - Bloco CMED (read-only)
//   - Bloco "Clínico do grupo" (read-only — botão para abrir SubstanceGroupModal)
//   - Bloco "Específico do produto" (editável: bula, manufacturer_warnings, etc.)
//   - Referências do produto

import {
    getProfileMerged, updateProfile, uploadBula, saveAiSuggestions, addReference,
    getParsedPresentation, saveCmedParsedOverride, reparseCmedStart,
    fetchBulaAnvisaOnDemand, linkBulaAnvisa, anvisaBularioUrl,
} from '../services/medicationProfileService.js';
import { EnrichmentField } from './EnrichmentField.js';
import { SubstanceGroupModal } from './SubstanceGroupModal.js';
import { getTarjaInfo } from './PrescriptionModal.js';
import { AtivosEditor } from './AtivosEditor.js';

const PRODUCT_FIELDS = [
    'product_specific.manufacturer_warnings',
    'product_specific.product_notes',
    'product_specific.storage',
];

export class MedicationProfileModal {
    constructor(medId) {
        this.medId   = medId;
        this.profile = null;
        this.group   = null;
        this.merged  = null;
        this.fields  = new Map();
        this.dirty   = new Set();
        this.element = null;
    }

    async open() {
        const data = await getProfileMerged(this.medId);
        if (!data) {
            alert(`Medicamento ${this.medId} não encontrado.`);
            return;
        }
        this.profile = data.profile;
        this.group   = data.group;
        this.merged  = data.merged;
        this._render();
        document.body.appendChild(this.element);
        if (window.lucide) window.lucide.createIcons();
    }

    close() {
        if (this.element) this.element.remove();
        this.element = null;
    }

    _render() {
        const overlay = document.createElement('div');
        overlay.className = 'fixed inset-0 bg-black/70 z-50 flex items-center justify-center p-4';
        overlay.addEventListener('click', (e) => { if (e.target === overlay) this.close(); });

        const modal = document.createElement('div');
        modal.className = 'bg-slate-950 border border-slate-700 rounded-2xl shadow-2xl w-full max-w-5xl max-h-[92vh] flex flex-col overflow-hidden';
        overlay.appendChild(modal);

        const cmed   = this.profile.cmed || {};
        const ps     = this.profile.product_specific || {};
        const tarjaInfo = getTarjaInfo(cmed.control_type);
        const groupLabel = this.group ? `${this.group.display_name} (${this.group.member_count} no grupo)` : '—';

        // Composição & Apresentação estruturada
        const parsed = getParsedPresentation(this.profile);
        const composition = renderComposition(cmed, this.group);
        const highAlertReason = this.merged?.clinical?.high_alert_reason || '';
        const matchedRules    = Array.isArray(cmed.high_alert_matched_rules) ? cmed.high_alert_matched_rules : [];
        const hasOverride     = !!this.profile.safety_override?.active;
        const highAlertTooltip = matchedRules.length > 0
            ? `Regras: ${matchedRules.join(', ')}`
            : (highAlertReason || 'Medicamento de alta vigilância');

        // Badge de origem da substância canônica
        const primaryId = cmed.primary_substance_id || null;
        const substanceBadge = (() => {
            if (!primaryId) return '';
            if (primaryId.startsWith('dcb_')) {
                const code = primaryId.replace('dcb_', '');
                return `<span class="text-[10px] px-2 py-0.5 rounded-full font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/40"
                              title="Substância canônica DCB/ANVISA — código ${escape(code)}">
                            DCB ${escape(code)}
                        </span>`;
            }
            if (primaryId.startsWith('der_')) {
                return `<span class="text-[10px] px-2 py-0.5 rounded-full font-bold bg-amber-500/10 text-amber-400 border border-amber-500/30"
                              title="Substância derivada do CMED — sem código DCB definitivo">
                            Derivada CMED
                        </span>`;
            }
            return '';
        })();

        modal.innerHTML = `
            <div class="px-6 py-4 border-b border-slate-800 flex items-start justify-between gap-4">
                <div class="flex-1 min-w-0">
                    <div class="flex items-center gap-2 mb-1 flex-wrap">
                        <span class="text-[10px] px-2 py-0.5 rounded-full font-bold border ${tarjaInfo.cls}">${escape(tarjaInfo.label)}</span>
                        ${cmed.is_high_alert ? `
                            <span class="text-[10px] px-2 py-0.5 rounded-full font-bold bg-amber-500/20 text-amber-300 border border-amber-500/40"
                                  title="${escape(highAlertTooltip)}">
                                ⚠️ High-alert${hasOverride ? ' ✏' : ''}
                            </span>
                        ` : ''}
                        ${hasOverride && !cmed.is_high_alert ? `
                            <span class="text-[10px] px-2 py-0.5 rounded-full font-bold bg-slate-600/40 text-slate-400 border border-slate-600"
                                  title="Exceção ativa: ${escape(this.profile.safety_override?.reason || '')}">
                                ✏ Exceção alto risco
                            </span>
                        ` : ''}
                        ${cmed.hospital_only ? `
                            <span class="text-[10px] px-2 py-0.5 rounded-full font-bold bg-sky-500/20 text-sky-300 border border-sky-500/40" title="Uso hospitalar exclusivo">
                                🏥 Hospitalar
                            </span>
                        ` : ''}
                        ${(()=>{
                            const PT_LABEL = { referencia:'Referência', generico:'Genérico', similar:'Similar', biologico_referencia:'Bio Ref.', biossimilar:'Biossimilar', especifico:'Específico', fitoterapico:'Fitoterápico', radiofarmaco:'Radiofarma.' };
                            const PT_CLS   = { referencia:'bg-blue-500/20 text-blue-300 border-blue-500/30', generico:'bg-emerald-500/20 text-emerald-300 border-emerald-500/30', similar:'bg-amber-500/20 text-amber-300 border-amber-500/30', biologico_referencia:'bg-violet-500/20 text-violet-300 border-violet-500/30', biossimilar:'bg-purple-500/20 text-purple-300 border-purple-500/30' };
                            const pt = cmed.product_type;
                            if (!pt || !PT_LABEL[pt]) return '';
                            return `<span class="text-[10px] px-2 py-0.5 rounded-full font-bold border ${PT_CLS[pt] || 'bg-slate-700 text-slate-300 border-slate-600'}" title="Tipo ANVISA">${PT_LABEL[pt]}</span>`;
                        })()}
                        ${substanceBadge}
                        <span class="text-xs text-slate-500 font-mono">${escape(this.profile.short_code || this.profile.med_id || '')}</span>
                    </div>
                    <h2 class="text-xl font-bold text-white truncate">${escape(cmed.trade_name || cmed.name || this.medId)}</h2>
                    <p class="text-xs text-slate-400 mt-1">
                        ${composition.subtitle}
                    </p>
                    <p class="text-xs text-slate-500 mt-0.5">
                        Grupo:
                        <button class="mp-open-group text-emerald-400 hover:text-emerald-300 underline">
                            ${escape(groupLabel)}
                        </button>
                    </p>
                </div>
                <button class="mp-close text-slate-500 hover:text-white text-2xl leading-none">×</button>
            </div>

            <div class="flex-1 overflow-y-auto custom-scrollbar">

                <!-- Composição & Apresentação (parsed) -->
                <details class="border-b border-slate-800" open>
                    <summary class="px-6 py-3 cursor-pointer text-sm font-semibold text-emerald-400 uppercase tracking-wider">
                        Composição & Apresentação
                    </summary>
                    <div class="px-6 pb-4 text-xs text-slate-300">
                        ${renderCompositionSection(cmed, this.group, parsed)}
                    </div>
                </details>

                <!-- Ativos principais (regexmed.ativos; editável) -->
                <details class="border-b border-slate-800" open>
                    <summary class="px-6 py-3 cursor-pointer text-sm font-semibold text-emerald-400 uppercase tracking-wider">
                        Ativos principais
                    </summary>
                    <div id="mp-ativos-slot" class="px-6 pb-4 text-xs text-slate-300"></div>
                </details>

                <!-- CMED (read-only) -->
                <details class="border-b border-slate-800">
                    <summary class="px-6 py-3 cursor-pointer text-sm font-semibold text-emerald-400 uppercase tracking-wider">
                        CMED (somente leitura)
                    </summary>
                    <div class="px-6 pb-4 grid grid-cols-2 gap-3 text-xs text-slate-300">
                        ${rowKV('Nome (DCB)', cmed.name)}
                        ${rowKV('Marca', cmed.trade_name)}
                        ${rowKV('Fabricante', cmed.manufacturer)}
                        ${rowAnvisa(cmed.registro_anvisa)}
                        ${rowKV('EAN', (cmed.ean_list || []).join(', '))}
                        ${rowKV('Forma', cmed.form)}
                        ${rowKV('Concentração', cmed.concentration)}
                        ${rowKV('Apresentação', cmed.presentation)}
                        ${rowTherapeuticClass(cmed.therapeutic_class)}
                        ${rowKV('ATC', cmed.atc_code)}
                    </div>
                </details>

                <!-- Alto Risco & Segurança -->
                ${cmed.is_high_alert || hasOverride ? `
                <details class="border-b border-slate-800" open>
                    <summary class="px-6 py-3 cursor-pointer text-sm font-semibold text-amber-400 uppercase tracking-wider flex items-center gap-2">
                        ⚠️ Alto Risco — Detalhes
                    </summary>
                    <div class="px-6 pb-4 space-y-3">
                        ${matchedRules.length > 0 ? `
                        <div>
                            <p class="text-xs text-slate-400 mb-2">Regras ISMP-Brasil que dispararam:</p>
                            <div class="flex flex-wrap gap-1.5">
                                ${matchedRules.map(r => `
                                    <span class="text-[10px] bg-rose-500/10 text-rose-400 border border-rose-500/20 px-2 py-0.5 rounded font-mono">${escape(r)}</span>
                                `).join('')}
                            </div>
                        </div>
                        ` : `<p class="text-xs text-slate-500">Marcado por heurística (tarja preta, ATC oncológico ou imunossupressor).</p>`}
                        ${cmed.high_alert_evaluated_at ? `
                        <p class="text-[10px] text-slate-600">Avaliado em: ${new Date(cmed.high_alert_evaluated_at?.seconds ? cmed.high_alert_evaluated_at.seconds * 1000 : cmed.high_alert_evaluated_at).toLocaleString('pt-BR')}</p>
                        ` : ''}
                        ${hasOverride ? `
                        <div class="bg-amber-900/20 border border-amber-500/20 rounded-lg px-3 py-2">
                            <p class="text-xs text-amber-400 font-semibold mb-1">✏ Exceção institucional ativa</p>
                            <p class="text-xs text-slate-300">${escape(this.profile.safety_override?.reason || '')}</p>
                            <p class="text-[10px] text-slate-500 mt-1">Por: ${escape(this.profile.safety_override?.by_name || '—')}</p>
                        </div>
                        ` : ''}
                    </div>
                </details>
                ` : ''}

                <!-- Clínico (do grupo) — read-only aqui -->
                <details class="border-b border-slate-800" open>
                    <summary class="px-6 py-3 cursor-pointer text-sm font-semibold text-emerald-400 uppercase tracking-wider flex items-center justify-between">
                        <span>Clínico (do grupo)</span>
                    </summary>
                    <div class="px-6 pb-4">
                        <p class="text-xs text-slate-500 mb-3">
                            Estes dados vêm de <code class="text-amber-400">substance_groups</code> e são compartilhados
                            por todos os medicamentos do grupo. Para editar, abra o grupo via link no cabeçalho.
                        </p>
                        <div class="grid grid-cols-2 gap-3 text-xs text-slate-300">
                            ${rowKV('Risco gravidez', this.merged.clinical.pregnancy_risk)}
                            ${rowKV('Risco lactação', this.merged.clinical.lactation_risk)}
                            ${rowKV('Vias', (this.merged.clinical.administration_route || []).join(', '))}
                            ${rowKV('Início ação (min)', this.merged.clinical.onset_minutes)}
                            ${rowKV('Duração (h)', this.merged.clinical.duration_hours)}
                            ${rowKV('Nefrotóxico', this.merged.clinical.nephrotoxic ? 'Sim' : '—')}
                            ${rowKV('Hepatotóxico', this.merged.clinical.hepatotoxic ? 'Sim' : '—')}
                            ${rowKV('Ototóxico', this.merged.clinical.ototoxic ? 'Sim' : '—')}
                        </div>
                        <div class="mt-3 text-xs">
                            <strong class="text-slate-200">Contraindicações:</strong>
                            ${(this.merged.clinical.contraindications || []).length
                                ? '<ul class="mt-1 list-disc pl-5 text-slate-300">' + (this.merged.clinical.contraindications || []).map(c => `<li>${escape(c)}</li>`).join('') + '</ul>'
                                : '<em class="text-slate-500"> não informadas</em>'
                            }
                        </div>
                        <div class="mt-3 text-xs">
                            <strong class="text-slate-200">Interações:</strong>
                            ${Array.isArray(this.merged.clinical.interactions) && this.merged.clinical.interactions.length
                                ? '<ul class="mt-1 list-disc pl-5 text-slate-300">' + this.merged.clinical.interactions.map(i =>
                                    `<li><code class="text-amber-400">${escape(i.severity || '?')}</code> com <strong>${escape(i.with || '?')}</strong>${i.recommendation ? `: ${escape(i.recommendation)}` : ''}</li>`
                                ).join('') + '</ul>'
                                : '<em class="text-slate-500"> não informadas</em>'
                            }
                        </div>
                    </div>
                </details>

                <!-- Específico do produto (editável) -->
                <details class="border-b border-slate-800" open>
                    <summary class="px-6 py-3 cursor-pointer text-sm font-semibold text-emerald-400 uppercase tracking-wider">
                        Específico do produto (editável)
                    </summary>
                    <div class="px-6 pb-4">
                        <div class="mb-4">
                            <label class="text-xs font-medium text-slate-300">Bula (PDF)</label>

                            <!-- Links existentes -->
                            <div id="mp-bula-row" class="mt-1 flex flex-col gap-1.5">
                                ${ps.bula_url ? `
                                    <div class="flex items-center gap-2">
                                        <a href="${escape(ps.bula_url)}" target="_blank" rel="noopener"
                                           class="text-emerald-400 underline text-xs">
                                            📄 ${escape(ps.bula_filename || 'Bula')}
                                            ${ps.bula_source === 'anvisa_auto'
                                                ? '<span class="text-slate-500 text-[10px] ml-1">· armazenada · IA processou</span>'
                                                : ''}
                                        </a>
                                    </div>` : ''
                                }
                                ${ps.bula_anvisa_url ? `
                                    <div class="flex items-center gap-2">
                                        <a href="${escape(ps.bula_anvisa_url)}" target="_blank" rel="noopener"
                                           class="text-sky-400 underline text-xs">
                                            🔗 ${escape(ps.bula_anvisa_name || 'Bula ANVISA')}
                                            <span class="text-slate-500 text-[10px] ml-1">· link direto ANVISA</span>
                                        </a>
                                    </div>` : ''
                                }
                                ${(() => {
                                    const bulUrl = anvisaBularioUrl(
                                        // Genérico não tem marca: busca pela substância. Referência/similar: pela marca.
                                        cmed.product_type === 'generico'
                                            ? (cmed.name || cmed.trade_name)
                                            : (cmed.trade_name || cmed.name)
                                    );
                                    return bulUrl ? `
                                        <a id="mp-bulario-link" href="${escape(bulUrl)}" target="_blank" rel="noopener"
                                           class="text-slate-400 hover:text-slate-200 underline text-xs"
                                           title="Abre o Bulário da Anvisa já buscando este medicamento. Baixe a bula do profissional e importe em Catálogo › Bulas da Anvisa.">
                                            📥 Bulário ANVISA ↗ (baixar bula)
                                        </a>` : '';
                                })()}
                                <span id="mp-bulasmed-slot"></span>
                                ${!ps.bula_url && !ps.bula_anvisa_url
                                    ? '<span class="text-slate-500 text-xs">Nenhuma bula vinculada.</span>'
                                    : ''
                                }
                            </div>

                            <!-- Ações -->
                            <div class="mt-2 flex items-center gap-2 flex-wrap">
                                <input type="file" id="mp-bula-input" accept="application/pdf" class="hidden">
                                <button id="mp-bula-btn"
                                    class="px-3 py-1.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs">
                                    ${ps.bula_url ? 'Substituir PDF' : 'Carregar PDF'}
                                </button>
                                <button id="mp-bula-link-btn"
                                    class="px-3 py-1.5 rounded bg-slate-700 hover:bg-slate-600 text-sky-300 text-xs flex items-center gap-1"
                                    title="Vincula a URL direta do PDF mais recente no Bulário ANVISA — sem baixar nem armazenar">
                                    <i data-lucide="link" class="w-3 h-3"></i> Vincular PDF ANVISA
                                </button>
                                <button id="mp-bula-anvisa-btn"
                                    class="px-3 py-1.5 rounded bg-sky-800 hover:bg-sky-700 text-white text-xs flex items-center gap-1"
                                    title="Baixa o PDF, armazena e processa com IA automaticamente">
                                    <i data-lucide="download-cloud" class="w-3 h-3"></i> Baixar + IA
                                </button>
                                <span id="mp-bula-status" class="text-xs text-slate-500"></span>
                            </div>
                        </div>
                        <div id="mp-product-fields"></div>
                    </div>
                </details>

                <!-- Referências do produto -->
                <details class="border-b border-slate-800">
                    <summary class="px-6 py-3 cursor-pointer text-sm font-semibold text-emerald-400 uppercase tracking-wider flex items-center justify-between">
                        <span>Referências (deste produto)</span>
                        <button id="mp-ref-add-btn" class="text-xs px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-emerald-400 border border-slate-700" onclick="event.stopPropagation()">+ Adicionar</button>
                    </summary>
                    <div class="px-6 pb-4">
                        <div id="mp-ref-form" class="hidden mb-3 p-3 bg-slate-900 rounded-lg border border-slate-700 space-y-2 text-xs"></div>
                        <div id="mp-references" class="text-xs text-slate-400"></div>
                    </div>
                </details>

                <!-- Histórico -->
                <details class="border-b border-slate-800">
                    <summary class="px-6 py-3 cursor-pointer text-sm font-semibold text-emerald-400 uppercase tracking-wider">
                        Histórico de edições
                    </summary>
                    <div class="px-6 pb-4 text-xs text-slate-300" id="mp-history">
                        ${renderHistory(this.profile.edit_history)}
                    </div>
                </details>

                <!-- Rodapé de rastreabilidade -->
                <div class="px-6 py-2 text-[10px] text-slate-500 flex flex-wrap gap-3 items-center bg-slate-900/30">
                    ${renderTraceability(cmed, parsed)}
                </div>
            </div>

            <div class="px-6 py-4 border-t border-slate-800 flex items-center justify-between bg-slate-900/40 gap-2">
                <span id="mp-status" class="text-xs text-slate-400 flex-1"></span>
                <div class="flex gap-2 flex-wrap justify-end">
                    ${Object.keys(this.profile.pending_ai_review || {}).length > 0 ? `
                    <button class="mp-reject-all px-3 py-1.5 rounded-lg bg-slate-700 hover:bg-slate-600 text-slate-300 text-xs">Rejeitar tudo (${Object.keys(this.profile.pending_ai_review).length})</button>
                    <button class="mp-accept-all px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 text-white text-xs font-medium">Aceitar tudo (${Object.keys(this.profile.pending_ai_review).length})</button>
                    ` : ''}
                    <button class="mp-cancel px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-sm">Cancelar</button>
                    <button class="mp-save px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-medium disabled:opacity-50" disabled>
                        Salvar mudanças
                    </button>
                </div>
            </div>
        `;

        this.element = overlay;

        // Bind general
        modal.querySelector('#mp-ativos-slot')?.appendChild(new AtivosEditor(this.medId, this.profile).el);
        modal.querySelector('.mp-close').addEventListener('click', () => this.close());
        modal.querySelector('.mp-cancel').addEventListener('click', () => this.close());
        modal.querySelector('.mp-save').addEventListener('click', () => this._handleSave());
        modal.querySelector('.mp-accept-all')?.addEventListener('click', () => this._handleAcceptAll());
        modal.querySelector('.mp-reject-all')?.addEventListener('click', () => this._handleRejectAll());
        modal.querySelector('.mp-open-group').addEventListener('click', () => {
            if (!this.profile.substance_group_id) return;
            const groupModal = new SubstanceGroupModal(this.profile.substance_group_id);
            groupModal.open();
        });

        // Classe terapêutica clicável → fecha modal e dispara filtro na página
        const classBtn = modal.querySelector('.mp-filter-class');
        if (classBtn) {
            classBtn.addEventListener('click', () => {
                const tc = classBtn.dataset.class;
                this.close();
                window.dispatchEvent(new CustomEvent('sa:filter-class', { detail: tc }));
            });
        }

        // Link para a bula no BulasMed (referência secundária). Índice grande: carregado só aqui.
        const bulasmedSlot = modal.querySelector('#mp-bulasmed-slot');
        if (bulasmedSlot) {
            const cmed = this.profile.cmed || {};
            const nomes = cmed.product_type === 'generico'
                ? [cmed.name, cmed.trade_name] : [cmed.trade_name, cmed.name];
            Promise.all([import('../data/bulasmedIndex.js'), import('../data/bulasmedVariantes.js'), import('../utils/bulasmed.js')])
                .then(([{ BULASMED_INDEX, BULASMED_PREFIXO }, { BULASMED_VARIANTES }, { bulasmedUrlPorApresentacao }]) => {
                    const dica = [cmed.presentation, cmed.concentration, cmed.form, cmed.name].filter(Boolean).join(' ');
                    const url = bulasmedUrlPorApresentacao(BULASMED_INDEX, BULASMED_VARIANTES, BULASMED_PREFIXO, nomes, dica);
                    if (!url) return;
                    bulasmedSlot.innerHTML = `
                        <a href="${escape(url)}" target="_blank" rel="noopener"
                           class="block text-slate-400 hover:text-slate-200 underline text-xs"
                           title="Site de terceiros. O próprio site avisa que é um registro histórico, que pode estar desatualizado e que não substitui a bula oficial.">
                            📄 Bula (referência secundária, BulasMed) ↗
                        </a>
                        <button type="button" id="mp-bulasmed-extract"
                           class="mt-1 text-xs px-2 py-1 rounded bg-violet-700 hover:bg-violet-600 text-white"
                           title="Lê esta bula no BulasMed e pede à IA os campos clínicos (reações, doses, interações etc.). Vai para revisão; nada é publicado sozinho. Custo médio: ~R$ 0,01.">
                            ✨ Extrair dados com IA a partir desta bula
                        </button>
                        <span id="mp-bulasmed-extract-status" class="block text-[10px] text-slate-400 mt-1"></span>`;
                    bulasmedSlot.querySelector('#mp-bulasmed-extract').addEventListener('click', async (ev) => {
                        const btn = ev.currentTarget;
                        const st = bulasmedSlot.querySelector('#mp-bulasmed-extract-status');
                        btn.disabled = true;
                        st.textContent = 'Lendo a bula e consultando a IA… (até 1 minuto)';
                        try {
                            const { extractBulaFromBulasMed } = await import('../services/medicationProfileService.js');
                            const r = await extractBulaFromBulasMed(this.medId, url);
                            st.textContent = `✓ Pronto (R$ ${Number(r.cost_brl || 0).toFixed(4)}, bula de ${r.bula_date || 'data desconhecida'}). Reabrindo para revisão…`;
                            setTimeout(() => { this.close(); new MedicationProfileModal(this.medId).open(); }, 1200);
                        } catch (err) {
                            btn.disabled = false;
                            st.textContent = `✗ ${err.message}`;
                        }
                    });
                })
                .catch(() => { /* sem o índice, só não mostra o link */ });
        }

        // Bula upload manual
        const bulaInput  = modal.querySelector('#mp-bula-input');
        const bulaBtn    = modal.querySelector('#mp-bula-btn');
        const bulaStatus = modal.querySelector('#mp-bula-status');
        bulaBtn.addEventListener('click', () => bulaInput.click());
        bulaInput.addEventListener('change', async (e) => {
            const file = e.target.files?.[0];
            if (!file) return;
            bulaStatus.textContent = 'Enviando…';
            try {
                const result = await uploadBula(this.medId, file);
                bulaStatus.textContent = `✓ Bula carregada: ${result.filename}`;
                setTimeout(() => { this.close(); this.open(); }, 800);
            } catch (err) {
                bulaStatus.textContent = `✗ ${err.message}`;
            }
        });

        // "Bulário ANVISA": abre o site (aba nova) e lembra de importar o PDF baixado (o site não pode ser embutido nem lido por robô)
        modal.querySelector('#mp-bulario-link')?.addEventListener('click', () => {
            bulaStatus.textContent = 'Baixe a "Bula do profissional" (PDF) e arraste em Catálogo › Bulas da Anvisa (ou deixe a pasta Downloads vigiada).';
        });

        // "Vincular PDF ANVISA" — só obtém a URL, sem download nem Storage
        const linkBtn = modal.querySelector('#mp-bula-link-btn');
        linkBtn?.addEventListener('click', async () => {
            linkBtn.disabled = true;
            linkBtn.innerHTML = '<i data-lucide="loader" class="w-3 h-3 animate-spin"></i> Buscando…';
            if (window.lucide) window.lucide.createIcons();
            bulaStatus.textContent = '';
            try {
                const res = await linkBulaAnvisa(this.medId);
                if (!res.found) {
                    bulaStatus.textContent = `⚠ ${res.message}`;
                } else {
                    bulaStatus.textContent = `✓ Link vinculado`;
                    setTimeout(() => { this.close(); this.open(); }, 800);
                    return;
                }
            } catch (err) {
                bulaStatus.textContent = `✗ ${err.message}`;
            }
            linkBtn.disabled = false;
            linkBtn.innerHTML = '<i data-lucide="link" class="w-3 h-3"></i> Vincular PDF ANVISA';
            if (window.lucide) window.lucide.createIcons();
        });

        // "Baixar + IA" — download completo para Storage → dispara extração IA
        const anvisaBtn = modal.querySelector('#mp-bula-anvisa-btn');
        anvisaBtn?.addEventListener('click', async () => {
            anvisaBtn.disabled = true;
            anvisaBtn.innerHTML = '<i data-lucide="loader" class="w-3 h-3 animate-spin"></i> Baixando…';
            if (window.lucide) window.lucide.createIcons();
            bulaStatus.textContent = '';
            try {
                const res = await fetchBulaAnvisaOnDemand(this.medId);
                if (!res.found) {
                    bulaStatus.textContent = `⚠ ${res.message}`;
                } else {
                    bulaStatus.textContent = `✓ ${res.message}`;
                    setTimeout(() => { this.close(); this.open(); }, 1200);
                    return;
                }
            } catch (err) {
                bulaStatus.textContent = `✗ ${err.message}`;
            }
            anvisaBtn.disabled = false;
            anvisaBtn.innerHTML = '<i data-lucide="download-cloud" class="w-3 h-3"></i> Baixar + IA';
            if (window.lucide) window.lucide.createIcons();
        });

        // References section
        this._renderProfileRefs(modal);
        modal.querySelector('#mp-ref-add-btn')?.addEventListener('click', () => this._toggleProfileRefForm(modal));

        // Product-specific fields
        const fieldsContainer = modal.querySelector('#mp-product-fields');
        const productSchemas = {
            'product_specific.manufacturer_warnings': { label: 'Avisos do fabricante', type: 'array<string>' },
            'product_specific.product_notes':         { label: 'Observações do produto', type: 'string' },
            'product_specific.storage':               { label: 'Armazenamento (objeto)', type: 'object' },
        };
        const pending = this.profile.pending_ai_review || {};
        for (const path of PRODUCT_FIELDS) {
            const value = pickByPath(this.profile, path);
            const field = new EnrichmentField({
                path,
                schema: productSchemas[path],
                value,
                target: { kind: 'profile', id: this.medId },
                onChange: () => { this.dirty.add(path); this._refreshSaveBtn(); },
                disabled: false,
                pendingSuggestion: pending[path] || null,
                references: this.profile.references || [],
            });
            this.fields.set(path, field);
            fieldsContainer.appendChild(field.render());
        }

        // Banner de bula extraction pendente (sugestões geradas pelo trigger onBulaUpload)
        const bulaExtraction = this.profile.bula_extraction;
        if (bulaExtraction && bulaExtraction.status === 'ready_review' && bulaExtraction.suggestions) {
            const banner = document.createElement('div');
            banner.className = 'mt-4 p-3 rounded-lg bg-violet-900/30 border border-violet-700/60';
            const suggCount = Object.keys(bulaExtraction.suggestions.clinical || {}).length;
            const protoCount = (bulaExtraction.suggestions.treatment_protocols || []).length;
            const refCount = (bulaExtraction.suggestions.suggested_references || []).length;
            banner.innerHTML = `
                <div class="text-xs font-bold text-violet-300 uppercase tracking-wider mb-1">📄 Sugestões da bula</div>
                <p class="text-xs text-slate-300 mb-2">
                    A IA extraiu da bula: <strong>${suggCount}</strong> campos clínicos,
                    <strong>${protoCount}</strong> protocolos, <strong>${refCount}</strong> referências.
                    Custo: R$ ${(bulaExtraction.cost_brl || 0).toFixed(4)} ·
                    Provedor: ${escape(bulaExtraction.provider || '?')}
                    ${bulaExtraction.source?.type === 'bulasmed'
                        ? `<br>Fonte: <a href="${escape(bulaExtraction.source.url)}" target="_blank" rel="noopener" class="underline text-violet-300">BulasMed</a>
                           (bula ${escape(bulaExtraction.source.audience || '')} atualizada em ${escape(bulaExtraction.source.bula_date || 'data desconhecida')}; referência secundária, confira com a bula oficial)`
                        : ''}
                </p>
                <p class="text-[10px] text-slate-500">
                    Estas sugestões aplicam-se ao <strong>grupo</strong> deste medicamento.
                    Abra o grupo e revise os campos com banner amarelo.
                </p>
            `;
            fieldsContainer.appendChild(banner);
        }
    }

    _refreshSaveBtn() {
        const btn = this.element?.querySelector('.mp-save');
        if (!btn) return;
        btn.disabled = this.dirty.size === 0;
        const status = this.element.querySelector('#mp-status');
        if (status) status.textContent = this.dirty.size > 0 ? `${this.dirty.size} alterações pendentes` : '';
    }

    _renderProfileRefs(modal) {
        const container = modal.querySelector('#mp-references');
        if (!container) return;
        const refs = this.profile.references || [];
        if (!refs.length) {
            container.innerHTML = '<em class="text-slate-500">Nenhuma referência específica deste produto.</em>';
        } else {
            container.innerHTML = '<ul class="space-y-1.5">' + refs.map(r => `
                <li class="flex items-start gap-2">
                    <span class="text-emerald-400 mt-0.5">•</span>
                    <div>
                        <strong class="text-slate-200">${escape(r.citation || '?')}</strong>
                        ${r.year ? `<span class="text-slate-500"> (${escape(String(r.year))})</span>` : ''}
                        ${r.url ? `<a href="${escape(r.url)}" target="_blank" class="text-emerald-400 ml-2 underline">link</a>` : ''}
                        ${(r.fields_covered || []).length ? `<div class="text-[10px] text-slate-500 mt-0.5">Cobre: ${r.fields_covered.map(escape).join(', ')}</div>` : ''}
                    </div>
                </li>
            `).join('') + '</ul>';
        }
    }

    _toggleProfileRefForm(modal) {
        const form = modal.querySelector('#mp-ref-form');
        if (!form.classList.contains('hidden')) {
            form.classList.add('hidden');
            form.innerHTML = '';
            return;
        }
        form.classList.remove('hidden');
        form.innerHTML = `
            <div class="grid grid-cols-2 gap-2">
                <div class="col-span-2">
                    <label class="text-slate-400 block mb-0.5">Citação *</label>
                    <input id="mprf-citation" type="text" placeholder="Autor, Título, Journal, ano"
                        class="w-full bg-slate-800 border border-slate-600 rounded px-2 py-1 text-white">
                </div>
                <div>
                    <label class="text-slate-400 block mb-0.5">Fonte</label>
                    <select id="mprf-source" class="w-full bg-slate-800 border border-slate-600 rounded px-2 py-1 text-white">
                        <option value="Outro">Outro</option>
                        <option value="PubMed">PubMed</option>
                        <option value="UpToDate">UpToDate</option>
                        <option value="Micromedex">Micromedex</option>
                        <option value="Bula">Bula oficial</option>
                        <option value="ANVISA">ANVISA</option>
                        <option value="Diretrizes">Diretrizes clínicas</option>
                    </select>
                </div>
                <div>
                    <label class="text-slate-400 block mb-0.5">Ano</label>
                    <input id="mprf-year" type="number" placeholder="2024" min="1900" max="2100"
                        class="w-full bg-slate-800 border border-slate-600 rounded px-2 py-1 text-white">
                </div>
                <div class="col-span-2">
                    <label class="text-slate-400 block mb-0.5">URL (opcional)</label>
                    <input id="mprf-url" type="url" placeholder="https://..."
                        class="w-full bg-slate-800 border border-slate-600 rounded px-2 py-1 text-white">
                </div>
                <div class="col-span-2">
                    <label class="text-slate-400 block mb-0.5">Campos cobertos</label>
                    <select id="mprf-fields" multiple size="3"
                        class="w-full bg-slate-800 border border-slate-600 rounded px-2 py-1 text-white text-[10px]">
                        <option value="product_specific.manufacturer_warnings">manufacturer_warnings</option>
                        <option value="product_specific.product_notes">product_notes</option>
                        <option value="product_specific.storage">storage</option>
                        <option value="product_specific.bula_url">bula_url</option>
                    </select>
                </div>
            </div>
            <div class="flex gap-2 justify-end mt-2">
                <button id="mprf-cancel" class="px-3 py-1 text-xs rounded bg-slate-700 hover:bg-slate-600 text-slate-300">Cancelar</button>
                <button id="mprf-save" class="px-3 py-1 text-xs rounded bg-emerald-600 hover:bg-emerald-500 text-white font-medium">Salvar referência</button>
            </div>
            <div id="mprf-status" class="text-[10px] text-slate-400 mt-1"></div>
        `;
        form.querySelector('#mprf-cancel').addEventListener('click', () => {
            form.classList.add('hidden');
            form.innerHTML = '';
        });
        form.querySelector('#mprf-save').addEventListener('click', async () => {
            const citation = form.querySelector('#mprf-citation').value.trim();
            if (!citation) { form.querySelector('#mprf-status').textContent = 'Citação obrigatória.'; return; }
            const yearRaw = form.querySelector('#mprf-year').value;
            const fieldsEl = form.querySelector('#mprf-fields');
            const ref = {
                citation,
                source:        form.querySelector('#mprf-source').value,
                url:           form.querySelector('#mprf-url').value.trim() || null,
                year:          yearRaw ? parseInt(yearRaw, 10) : null,
                fields_covered: Array.from(fieldsEl.selectedOptions).map(o => o.value),
            };
            const statusEl = form.querySelector('#mprf-status');
            statusEl.textContent = 'Salvando…';
            try {
                await addReference('profile', this.medId, ref);
                statusEl.textContent = '✓ Referência adicionada.';
                const data = await import('../services/medicationProfileService.js');
                const fresh = await data.getProfile(this.medId);
                this.profile = { ...this.profile, references: fresh?.references || [] };
                form.classList.add('hidden');
                form.innerHTML = '';
                this._renderProfileRefs(modal);
            } catch (err) {
                statusEl.textContent = `✗ ${err.message}`;
            }
        });
    }

    async _handleAcceptAll() {
        const pending = this.profile.pending_ai_review || {};
        const paths = Object.keys(pending);
        if (!paths.length) return;
        const status = this.element.querySelector('#mp-status');
        const suggestions = {};
        for (const path of paths) {
            suggestions[path] = pending[path].value;
        }
        try {
            status.textContent = 'Aceitando todas as sugestões…';
            await saveAiSuggestions('profile', this.medId, suggestions, { source: 'batch_review' });
            status.textContent = `✓ ${paths.length} campo${paths.length === 1 ? '' : 's'} aceito${paths.length === 1 ? '' : 's'}`;
            setTimeout(() => { this.close(); new MedicationProfileModal(this.medId).open(); }, 800);
        } catch (err) {
            status.textContent = `✗ ${err.message}`;
        }
    }

    async _handleRejectAll() {
        const pending = this.profile.pending_ai_review || {};
        const paths = Object.keys(pending);
        if (!paths.length) return;
        const status = this.element.querySelector('#mp-status');
        try {
            status.textContent = 'Rejeitando todas as sugestões…';
            await saveAiSuggestions('profile', this.medId, {}, { reject_paths: paths, source: 'batch_review_reject' });
            status.textContent = `✓ ${paths.length} sugestão${paths.length === 1 ? '' : 'ões'} rejeitada${paths.length === 1 ? '' : 's'}`;
            setTimeout(() => { this.close(); new MedicationProfileModal(this.medId).open(); }, 800);
        } catch (err) {
            status.textContent = `✗ ${err.message}`;
        }
    }

    async _handleSave() {
        const patch = {};
        for (const path of this.dirty) {
            const field = this.fields.get(path);
            if (!field) continue;
            setByPath(patch, path, field.value);
        }
        const status = this.element.querySelector('#mp-status');
        try {
            status.textContent = 'Salvando…';
            await updateProfile(this.medId, patch, {
                fieldsChanged: Array.from(this.dirty),
                note: null,
            });
            status.textContent = '✓ Salvo';
            this.dirty.clear();
            this._refreshSaveBtn();
            setTimeout(() => this.close(), 600);
        } catch (err) {
            console.error('[MedicationProfileModal] erro ao salvar:', err);
            status.textContent = `✗ Erro: ${err.message}`;
        }
    }
}

function rowKV(k, v) {
    const value = (v == null || v === '') ? '<em class="text-slate-500">—</em>' : escape(String(v));
    return `<div><span class="text-slate-500">${escape(k)}:</span> <span class="text-slate-200">${value}</span></div>`;
}

function rowAnvisa(reg) {
    if (!reg) return rowKV('Reg. ANVISA', null);
    const url = `https://consultas.anvisa.gov.br/#/medicamentos/?nrProcesso=${encodeURIComponent(reg)}`;
    return `<div><span class="text-slate-500">Reg. ANVISA:</span>
        <a href="${escape(url)}" target="_blank" rel="noopener noreferrer" class="text-emerald-400 hover:text-emerald-300 underline">${escape(reg)} ↗</a>
    </div>`;
}

function rowTherapeuticClass(tc) {
    if (!tc) return rowKV('Classe terapêutica', null);
    return `<div><span class="text-slate-500">Classe terapêutica:</span>
        <button type="button" class="mp-filter-class text-emerald-400 hover:text-emerald-300 underline text-left"
            data-class="${escape(tc)}">${escape(tc)}</button>
    </div>`;
}

/**
 * Render do subtítulo do cabeçalho + composição estruturada na seção.
 * Retorna { subtitle, sectionHtml }.
 */
function renderComposition(cmed, group) {
    const subs = Array.isArray(cmed.substances_detailed) ? cmed.substances_detailed : [];
    const assoc = Array.isArray(group?.associated_substances) ? group.associated_substances : [];

    let subtitle;
    if (subs.length >= 2) {
        // Associação com dosagens
        subtitle = subs
            .map(s => `${escape(s.name || '')} ${escape(s.dosage || '')}`.trim())
            .join(' + ') + (cmed.form ? ` · ${escape(cmed.form)}` : '');
    } else if (subs.length === 1) {
        const s = subs[0];
        subtitle = `${escape(s.name || cmed.name || '')} ${escape(s.dosage || cmed.concentration || '')}`.trim() +
            (cmed.form ? ` · ${escape(cmed.form)}` : '');
    } else {
        subtitle = `${escape(cmed.name || '')} · ${escape(cmed.concentration || '')} · ${escape(cmed.form || '')}`;
    }

    return { subtitle, subs, assoc };
}

/**
 * Bloco completo "Composição & Apresentação" — substâncias + dados parseados
 * da apresentação (forma detalhada, via, embalagem, recipiente, volume,
 * acessórios, flags).
 */
function renderCompositionSection(cmed, group, parsed) {
    const { subs, assoc } = renderComposition(cmed, group);

    // Lista de substâncias
    let substanceListHtml;
    if (subs.length > 0) {
        substanceListHtml = '<ul class="list-disc pl-5 space-y-0.5 text-slate-200">' +
            subs.map(s => `<li><strong>${escape(s.name || '?')}</strong>${s.dosage ? ` <span class="text-slate-400">${escape(s.dosage)}</span>` : ''}</li>`).join('') +
            '</ul>';
    } else if (assoc.length > 0) {
        substanceListHtml = '<ul class="list-disc pl-5 space-y-0.5 text-slate-200">' +
            assoc.map(n => `<li>${escape(n)}</li>`).join('') +
            '</ul>';
    } else {
        substanceListHtml = '<em class="text-slate-500">Substâncias não estruturadas no CMED.</em>';
    }

    if (!parsed) {
        return `
            <div class="mb-3">
                <div class="text-slate-400 mb-1 font-semibold">Substâncias ativas</div>
                ${substanceListHtml}
            </div>
            <div class="mt-3"><em class="text-slate-500">Apresentação ainda não foi parseada. Rode o reparse na página principal.</em></div>
        `;
    }

    const formaDetalhada = [parsed.form_base, ...(parsed.form_modifiers || [])].filter(Boolean).join(' ');
    const routeLabel = parsed.implicit_route
        ? `${parsed.implicit_route}${parsed.route_source === 'default_by_form' ? ' *' : ''}`
        : '';
    const specRouteLabel = (parsed.specific_routes || []).join(' · ');
    const outerStack = (parsed.packaging?.outer_stack || []).join(' > ');
    const primaryStack = (parsed.packaging?.primary_stack || []).join(' > ');
    const material = [parsed.packaging?.material, parsed.packaging?.material_secondary].filter(Boolean).join(' / ');
    const materialCompound = parsed.packaging?.material_compound;
    const volume = parsed.unit_volume ? `${parsed.unit_volume.value} ${parsed.unit_volume.unit}` : null;
    const qty = parsed.unit_quantity ? `${parsed.unit_quantity.value} ${parsed.unit_quantity.unit}` : null;
    const accessories = parsed.accessories || [];
    const flags = parsed.flags || {};

    const flagBadges = [];
    if (flags.photosensitive) flagBadges.push('<span class="px-1.5 py-0.5 rounded bg-yellow-900/40 text-yellow-300 border border-yellow-700/40 text-[10px]">🌑 Fotossensível</span>');
    if (flags.requires_preparation) flagBadges.push('<span class="px-1.5 py-0.5 rounded bg-amber-900/40 text-amber-300 border border-amber-700/40 text-[10px]">🧪 Requer preparo</span>');
    if (flags.single_dose) flagBadges.push('<span class="px-1.5 py-0.5 rounded bg-emerald-900/40 text-emerald-300 border border-emerald-700/40 text-[10px]">💉 Dose única</span>');

    const confPct = Math.round((parsed.extraction?.confidence || 0) * 100);
    const confColor = confPct >= 80 ? 'text-emerald-400' : confPct >= 60 ? 'text-amber-400' : 'text-rose-400';

    return `
        <div class="mb-3">
            <div class="text-slate-400 mb-1 font-semibold">Substâncias ativas</div>
            ${substanceListHtml}
        </div>

        <div class="grid grid-cols-2 gap-3 mt-3">
            ${rowKV('Forma detalhada', formaDetalhada)}
            ${rowKV('Via (coarse)', routeLabel)}
            ${specRouteLabel ? rowKV('Vias específicas', specRouteLabel) : ''}
            ${rowKV('Embalagem', outerStack)}
            ${rowKV('Recipiente', primaryStack)}
            ${rowKV('Material', materialCompound || material)}
            ${rowKV('Cor recipiente', parsed.container_color)}
            ${volume ? rowKV('Volume unitário', volume) : ''}
            ${qty ? rowKV('Quantidade', qty) : ''}
        </div>

        ${accessories.length ? `
        <div class="mt-3">
            <span class="text-slate-500">Acessórios:</span>
            <span class="text-slate-200">${accessories.map(a => escape(a)).join(' · ')}</span>
        </div>
        ` : ''}

        ${flagBadges.length ? `
        <div class="mt-3 flex flex-wrap gap-1.5">
            ${flagBadges.join(' ')}
        </div>
        ` : ''}

        <div class="mt-3 pt-2 border-t border-slate-800 text-[10px] text-slate-500 flex items-center gap-2 flex-wrap">
            <span>Apresentação:</span>
            <code class="text-slate-400 bg-slate-900 px-1 py-0.5 rounded">${escape(cmed.presentation || '—')}</code>
            <span class="ml-auto">extraído via <strong class="${confColor}">${escape(parsed.extraction?.method || 'regex')} (${confPct}%)</strong> · ${escape(parsed.extraction?.version || 'v1')}</span>
        </div>
    `;
}

function renderTraceability(cmed, parsed) {
    const parts = [];
    if (cmed.last_synced_at) {
        const d = cmed.last_synced_at?.toDate ? cmed.last_synced_at.toDate() : null;
        if (d) parts.push(`Sincronizado em ${d.toLocaleString('pt-BR')}`);
    }
    if (cmed.source_version_number) parts.push(`CMED v${cmed.source_version_number}`);
    if (cmed.registro_anvisa) parts.push(`ANVISA ${cmed.registro_anvisa}`);
    if (parsed?.extraction) {
        const conf = Math.round((parsed.extraction.confidence || 0) * 100);
        parts.push(`Apresentação ${parsed.extraction.method} ${parsed.extraction.version} (${conf}%)`);
    }
    return parts.map(p => `<span>${escape(p)}</span>`).join('<span>·</span>');
}

function renderHistory(history) {
    if (!Array.isArray(history) || !history.length) {
        return '<em class="text-slate-500">Sem edições registradas.</em>';
    }
    const last = history.slice(-10).reverse();
    return '<ul class="space-y-1">' + last.map(h => {
        const at = h.at?.toDate ? h.at.toDate() : (h.at instanceof Date ? h.at : null);
        const dateStr = at ? at.toLocaleString('pt-BR') : '?';
        return `<li class="text-xs">
            <span class="text-slate-500">${escape(dateStr)}</span> ·
            <strong class="text-slate-200">${escape(h.user_name || h.user_uid || '?')}</strong>:
            ${escape((h.fields || []).join(', ') || 'edição')}
        </li>`;
    }).join('') + '</ul>';
}

function pickByPath(obj, path) {
    if (!obj) return undefined;
    return path.split('.').reduce((cur, p) => (cur == null ? cur : cur[p]), obj);
}

function setByPath(obj, path, value) {
    const parts = path.split('.');
    let cur = obj;
    for (let i = 0; i < parts.length - 1; i++) {
        const p = parts[i];
        if (cur[p] == null || typeof cur[p] !== 'object') cur[p] = {};
        cur = cur[p];
    }
    cur[parts[parts.length - 1]] = value;
}

function escape(s) {
    return String(s ?? '').replace(/[&<>"']/g, m => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    })[m]);
}
