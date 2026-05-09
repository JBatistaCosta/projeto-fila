// src/ui/MedicationProfileModal.js
// Modal de detalhe de um medicamento específico (medication_profile).
// Mostra:
//   - Cabeçalho com nome + tarja + tipo de receita + short_code + link p/ grupo
//   - Bloco CMED (read-only)
//   - Bloco "Clínico do grupo" (read-only — botão para abrir SubstanceGroupModal)
//   - Bloco "Específico do produto" (editável: bula, manufacturer_warnings, etc.)
//   - Referências do produto

import { getProfileMerged, updateProfile, uploadBula, saveAiSuggestions } from '../services/medicationProfileService.js';
import { EnrichmentField } from './EnrichmentField.js';
import { SubstanceGroupModal } from './SubstanceGroupModal.js';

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
        const tarja  = cmed.control_type || '—';
        const tarjaCls = cmed.control_type ? 'bg-rose-800/40 text-rose-200' : 'bg-slate-700 text-slate-400';
        const groupLabel = this.group ? `${this.group.display_name} (${this.group.member_count} no grupo)` : '—';

        modal.innerHTML = `
            <div class="px-6 py-4 border-b border-slate-800 flex items-start justify-between gap-4">
                <div class="flex-1 min-w-0">
                    <div class="flex items-center gap-2 mb-1">
                        <span class="text-[10px] px-2 py-0.5 rounded-full font-bold ${tarjaCls}">${escape(tarja)}</span>
                        <span class="text-xs text-slate-500 font-mono">${escape(this.profile.short_code || this.profile.med_id || '')}</span>
                    </div>
                    <h2 class="text-xl font-bold text-white truncate">${escape(cmed.trade_name || cmed.name || this.medId)}</h2>
                    <p class="text-xs text-slate-400 mt-1">
                        ${escape(cmed.name || '')} · ${escape(cmed.concentration || '')} · ${escape(cmed.form || '')}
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

                <!-- CMED (read-only) -->
                <details class="border-b border-slate-800" open>
                    <summary class="px-6 py-3 cursor-pointer text-sm font-semibold text-emerald-400 uppercase tracking-wider">
                        CMED (somente leitura)
                    </summary>
                    <div class="px-6 pb-4 grid grid-cols-2 gap-3 text-xs text-slate-300">
                        ${rowKV('Nome (DCB)', cmed.name)}
                        ${rowKV('Marca', cmed.trade_name)}
                        ${rowKV('Fabricante', cmed.manufacturer)}
                        ${rowKV('Reg. ANVISA', cmed.registro_anvisa)}
                        ${rowKV('EAN', (cmed.ean_list || []).join(', '))}
                        ${rowKV('Forma', cmed.form)}
                        ${rowKV('Concentração', cmed.concentration)}
                        ${rowKV('Apresentação', cmed.presentation)}
                        ${rowKV('Classe terapêutica', cmed.therapeutic_class)}
                        ${rowKV('ATC', cmed.atc_code)}
                        ${rowKV('High-alert', cmed.is_high_alert ? 'Sim' : 'Não')}
                        ${rowKV('Hospitalar', cmed.hospital_only ? 'Sim' : 'Não')}
                    </div>
                </details>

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
                            <div id="mp-bula-row" class="mt-1 flex items-center gap-3">
                                ${ps.bula_url
                                    ? `<a href="${escape(ps.bula_url)}" target="_blank" class="text-emerald-400 underline text-xs">📄 ${escape(ps.bula_filename || 'Bula')}</a>`
                                    : '<span class="text-slate-500 text-xs">Nenhuma bula carregada.</span>'
                                }
                                <input type="file" id="mp-bula-input" accept="application/pdf" class="hidden">
                                <button id="mp-bula-btn" class="px-3 py-1.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs">
                                    ${ps.bula_url ? 'Substituir' : 'Carregar PDF'}
                                </button>
                                <span id="mp-bula-status" class="text-xs text-slate-500"></span>
                            </div>
                        </div>
                        <div id="mp-product-fields"></div>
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

        // Bula upload
        const bulaInput = modal.querySelector('#mp-bula-input');
        const bulaBtn   = modal.querySelector('#mp-bula-btn');
        const bulaStatus = modal.querySelector('#mp-bula-status');
        bulaBtn.addEventListener('click', () => bulaInput.click());
        bulaInput.addEventListener('change', async (e) => {
            const file = e.target.files?.[0];
            if (!file) return;
            bulaStatus.textContent = 'Enviando…';
            try {
                const result = await uploadBula(this.medId, file);
                bulaStatus.textContent = `✓ Bula carregada: ${result.filename}`;
                // Recarrega profile p/ mostrar link novo
                setTimeout(() => { this.close(); this.open(); }, 800);
            } catch (err) {
                bulaStatus.textContent = `✗ ${err.message}`;
            }
        });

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
