// src/ui/SubstanceGroupModal.js
// Modal de edição do grupo de princípio ativo (substance_groups).
// Edição aqui afeta TODOS os medicamentos do grupo (via merge na leitura do profile).

import { getSubstanceGroup, updateSubstanceGroup, saveAiSuggestions, addReference, listProfiles } from '../services/medicationProfileService.js';
import { EnrichmentField } from './EnrichmentField.js';
import { TreatmentProtocolsEditor } from './TreatmentProtocolsEditor.js';
import { AiBatchModal } from './AiBatchModal.js';

const CLINICAL_FIELDS = [
    'clinical.administration_route',
    'clinical.pregnancy_risk',
    'clinical.lactation_risk',
    'clinical.contraindications',
    'clinical.food_interactions',
    'clinical.interactions',
    'clinical.onset_minutes',
    'clinical.duration_hours',
    'clinical.high_alert_reason',
    'clinical.boxed_warnings',
    'clinical.monitoring',
    'clinical.nephrotoxic',
    'clinical.hepatotoxic',
    'clinical.ototoxic',
    'clinical.photosensitive',
    'clinical.notes',
    'clinical.adverse_reactions',
    'clinical.overdose',
    'clinical.mechanism_of_action',
    'clinical.pharmacokinetics',
    'clinical.special_populations',
    'clinical.iv_administration',
    'clinical.lab_interference',
    'clinical.lifestyle_restrictions',
    'clinical.source_excerpts',
    'clinical.bula_info',
];

export class SubstanceGroupModal {
    constructor(groupId) {
        this.groupId = groupId;
        this.group   = null;
        this.fields  = new Map();          // path → EnrichmentField
        this.dirty   = new Set();          // paths que foram alterados
        this.batchMode  = false;
        this.batchSet   = new Set();
        this.element    = null;
    }

    async open() {
        this.group = await getSubstanceGroup(this.groupId);
        if (!this.group) {
            alert(`Grupo ${this.groupId} não encontrado.`);
            return;
        }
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
        modal.className = 'bg-slate-950 border border-slate-700 rounded-2xl shadow-2xl w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden';
        overlay.appendChild(modal);

        const memberCount = this.group.member_count || 0;
        modal.innerHTML = `
            <div class="px-6 py-4 border-b border-slate-800 flex items-start justify-between">
                <div>
                    <div class="text-xs text-rose-400 font-bold uppercase tracking-wider mb-1">Grupo de Princípio Ativo</div>
                    <h2 class="text-xl font-bold text-white">${escape(this.group.display_name || this.group.id)}</h2>
                    <p class="text-xs text-slate-400 mt-1">
                        ${escape(this.group.substance || '?')} ·
                        ${escape(this.group.concentration || '?')} ·
                        ${escape(this.group.form || '?')} ·
                        <strong class="text-amber-400">${memberCount} medicamentos no grupo</strong>
                    </p>
                </div>
                <button class="sg-close text-slate-500 hover:text-white text-2xl leading-none">×</button>
            </div>

            <div class="px-6 py-2 border-b border-slate-800 bg-amber-900/10 text-xs text-amber-200">
                ⚠️ Mudanças aqui afetam todos os ${memberCount} medicamentos deste grupo.
            </div>

            <div class="px-6 py-3 border-b border-slate-800 flex items-center gap-3 text-sm">
                <label class="flex items-center gap-2 text-slate-300">
                    <input type="checkbox" id="sg-batch-toggle" class="accent-amber-500">
                    <span>Modo seleção em lote</span>
                </label>
                <span id="sg-batch-counter" class="text-xs text-slate-500"></span>
                <button id="sg-batch-run" class="hidden ml-auto px-3 py-1.5 rounded bg-amber-600 hover:bg-amber-500 text-white text-xs font-medium">
                    Preencher selecionados com IA…
                </button>
            </div>

            <div class="flex-1 overflow-y-auto custom-scrollbar">
                <details class="border-b border-slate-800">
                    <summary class="px-6 py-3 cursor-pointer text-sm font-semibold text-emerald-400 uppercase tracking-wider flex items-center justify-between">
                        <span>Medicamentos do grupo</span>
                        <span class="text-slate-500 font-normal text-xs">${memberCount} membros — clique para listar</span>
                    </summary>
                    <div id="sg-members" class="px-6 pb-4"></div>
                </details>
                <div class="px-6 py-5">
                    <h3 class="text-sm font-semibold text-emerald-400 uppercase tracking-wider mb-3">Clínico geral</h3>
                    <div id="sg-fields"></div>
                </div>
                <div class="px-6 py-5 border-t border-slate-800">
                    <h3 class="text-sm font-semibold text-emerald-400 uppercase tracking-wider mb-3 flex items-center justify-between">
                        <span>Protocolos de tratamento</span>
                        <span id="sg-protocols-pending-badge"></span>
                    </h3>
                    <div id="sg-protocols"></div>
                </div>
                <div class="px-6 py-5 border-t border-slate-800">
                    <h3 class="text-sm font-semibold text-emerald-400 uppercase tracking-wider mb-3 flex items-center justify-between">
                        <span>Referências bibliográficas</span>
                        <button id="sg-ref-add-btn" class="text-xs px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-emerald-400 border border-slate-700">+ Adicionar</button>
                    </h3>
                    <div id="sg-ref-form" class="hidden mb-3 p-3 bg-slate-900 rounded-lg border border-slate-700 space-y-2 text-xs"></div>
                    <div id="sg-references" class="text-xs text-slate-400"></div>
                </div>
                <details class="border-t border-slate-800">
                    <summary class="px-6 py-3 cursor-pointer text-sm font-semibold text-emerald-400 uppercase tracking-wider">
                        Histórico de edições
                    </summary>
                    <div class="px-6 pb-4 text-xs text-slate-300" id="sg-history"></div>
                </details>
            </div>

            <div class="px-6 py-4 border-t border-slate-800 flex items-center justify-between bg-slate-900/40 gap-2">
                <span id="sg-status" class="text-xs text-slate-400 flex-1"></span>
                <div class="flex gap-2 flex-wrap justify-end">
                    ${Object.keys(this.group.pending_ai_review || {}).length > 0 ? `
                    <button class="sg-reject-all px-3 py-1.5 rounded-lg bg-slate-700 hover:bg-slate-600 text-slate-300 text-xs">Rejeitar tudo (${Object.keys(this.group.pending_ai_review).length})</button>
                    <button class="sg-accept-all px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 text-white text-xs font-medium">Aceitar tudo (${Object.keys(this.group.pending_ai_review).length})</button>
                    ` : ''}
                    <button class="sg-cancel px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-sm">Cancelar</button>
                    <button class="sg-save px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-medium disabled:opacity-50" disabled>
                        Salvar mudanças
                    </button>
                </div>
            </div>
        `;

        this.element = overlay;

        // Bind
        modal.querySelector('.sg-close').addEventListener('click', () => this.close());
        modal.querySelector('.sg-cancel').addEventListener('click', () => this.close());
        modal.querySelector('.sg-save').addEventListener('click', () => this._handleSave());
        modal.querySelector('#sg-batch-toggle').addEventListener('change', (e) => this._toggleBatchMode(e.target.checked));
        modal.querySelector('#sg-batch-run').addEventListener('click', () => this._handleBatchRun());
        modal.querySelector('.sg-accept-all')?.addEventListener('click', () => this._handleAcceptAll());
        modal.querySelector('.sg-reject-all')?.addEventListener('click', () => this._handleRejectAll());

        // Renderiza campos clínicos
        const fieldsContainer = modal.querySelector('#sg-fields');
        const pending = this.group.pending_ai_review || {};
        for (const path of CLINICAL_FIELDS) {
            const initialValue = pickByPath(this.group, path);
            const field = new EnrichmentField({
                path,
                value: initialValue,
                target: { kind: 'group', id: this.groupId },
                onChange: () => { this.dirty.add(path); this._refreshSaveBtn(); },
                onBatchToggle: (checked) => this._handleBatchToggle(path, checked),
                batchMode: this.batchMode,
                pendingSuggestion: pending[path] || null,
                references: this.group.references || [],
            });
            this.fields.set(path, field);
            fieldsContainer.appendChild(field.render());
        }

        // Protocolos — editor visual estruturado
        const protocolsContainer = modal.querySelector('#sg-protocols');
        const protoEditor = new TreatmentProtocolsEditor({
            value: this.group.treatment_protocols || [],
            references: this.group.references || [],
            onChange: (next) => {
                this._protocolsValue = next;
                this.dirty.add('treatment_protocols');
                this._refreshSaveBtn();
            },
        });
        this._protocolsEditor = protoEditor;
        this._protocolsValue  = this.group.treatment_protocols || [];
        protocolsContainer.appendChild(protoEditor.render());

        // Banner de sugestão IA pendente para treatment_protocols (fica abaixo do editor)
        if (pending['treatment_protocols']) {
            const ps = pending['treatment_protocols'];
            const banner = document.createElement('div');
            banner.className = 'mt-3 p-2 rounded-lg bg-amber-900/20 border border-amber-700/50';
            const cost = ps.cost_brl != null ? `R$ ${Number(ps.cost_brl).toFixed(5)}` : '';
            banner.innerHTML = `
                <div class="flex items-center justify-between mb-1">
                    <span class="text-[10px] font-bold text-amber-300 uppercase tracking-wider">
                        ✨ Protocolos sugeridos pela IA · ${escape(ps.provider || '?')} · ${escape(cost)}
                    </span>
                </div>
                <pre class="bg-slate-950/50 rounded p-1.5 text-xs text-amber-100 max-h-40 overflow-auto whitespace-pre-wrap">${escape(JSON.stringify(ps.value, null, 2))}</pre>
                <div class="flex gap-2 justify-end mt-2">
                    <button class="sg-proto-reject px-2 py-1 text-xs rounded bg-slate-800 hover:bg-slate-700 text-slate-300">Rejeitar</button>
                    <button class="sg-proto-accept px-2 py-1 text-xs rounded bg-emerald-600 hover:bg-emerald-500 text-white font-medium">Aceitar</button>
                </div>
            `;
            banner.querySelector('.sg-proto-accept').addEventListener('click', async () => {
                try {
                    await saveAiSuggestions('group', this.groupId, { treatment_protocols: ps.value }, { source: 'batch_review' });
                    protoEditor.setValue(ps.value);
                    this._protocolsValue = ps.value;
                    banner.remove();
                } catch (err) { alert('Erro ao aceitar: ' + err.message); }
            });
            banner.querySelector('.sg-proto-reject').addEventListener('click', async () => {
                try {
                    await saveAiSuggestions('group', this.groupId, {}, { reject_paths: ['treatment_protocols'], source: 'batch_review_reject' });
                    banner.remove();
                } catch (err) { alert('Erro ao rejeitar: ' + err.message); }
            });
            protocolsContainer.appendChild(banner);
        }

        // Referências
        this._renderRefs(modal);

        // Botão + formulário Add Reference
        modal.querySelector('#sg-ref-add-btn').addEventListener('click', () => this._toggleRefForm(modal));

        // Member list — carrega na primeira abertura do <details>
        const membersDetails = modal.querySelector('details');
        let membersLoaded = false;
        membersDetails?.addEventListener('toggle', () => {
            if (membersDetails.open && !membersLoaded) {
                membersLoaded = true;
                this._loadMembers(modal);
            }
        });

        // Histórico de edições
        const historyEl = modal.querySelector('#sg-history');
        if (historyEl) historyEl.innerHTML = renderHistory(this.group.edit_history);
    }

    async _loadMembers(modal) {
        const container = modal.querySelector('#sg-members');
        if (!container) return;
        container.innerHTML = '<p class="text-xs text-slate-500 py-2">Carregando…</p>';
        try {
            const { items } = await listProfiles({ filters: { substanceGroupId: this.groupId }, pageSize: 100 });
            if (!items.length) {
                container.innerHTML = '<p class="text-xs text-slate-500 py-2">Nenhum medicamento associado.</p>';
                return;
            }
            const ul = document.createElement('ul');
            ul.className = 'divide-y divide-slate-800';
            for (const item of items) {
                const cmed = item.cmed || {};
                const li = document.createElement('li');
                li.className = 'flex items-center justify-between py-2 gap-3 cursor-pointer hover:bg-slate-800/40 -mx-6 px-6 rounded';
                li.innerHTML = `
                    <div class="flex-1 min-w-0">
                        <div class="text-sm text-white truncate">${escape(cmed.trade_name || cmed.name || item.id)}</div>
                        <div class="text-[10px] text-slate-500">${escape(item.short_code || '')} · ${escape(cmed.manufacturer || '')}</div>
                    </div>
                    <span class="text-emerald-500 text-xs shrink-0">→</span>
                `;
                li.addEventListener('click', async () => {
                    // import dinâmico evita dependência circular com MedicationProfileModal
                    const { MedicationProfileModal } = await import('./MedicationProfileModal.js');
                    new MedicationProfileModal(item.id).open();
                });
                ul.appendChild(li);
            }
            container.innerHTML = '';
            container.appendChild(ul);
        } catch (err) {
            container.innerHTML = `<p class="text-xs text-rose-400 py-2">Erro: ${escape(err.message)}</p>`;
        }
    }

    _renderRefs(modal) {
        const refsContainer = modal.querySelector('#sg-references');
        if (!refsContainer) return;
        const refs = this.group.references || [];
        if (!refs.length) {
            refsContainer.innerHTML = '<em class="text-slate-500">Nenhuma referência cadastrada.</em>';
        } else {
            refsContainer.innerHTML = '<ul class="space-y-1.5">' + refs.map(r => `
                <li class="flex items-start gap-2">
                    <span class="text-emerald-400 mt-0.5">•</span>
                    <div>
                        <strong class="text-slate-200">${escape(r.citation || '?')}</strong>
                        ${r.year ? `<span class="text-slate-500"> (${escape(String(r.year))})</span>` : ''}
                        ${r.url ? `<a href="${escape(r.url)}" target="_blank" class="text-emerald-400 ml-2 underline">link</a>` : ''}
                        ${(r.fields_covered || []).length ? `<div class="text-[10px] text-slate-500 mt-0.5">Cobre: ${(r.fields_covered || []).map(escape).join(', ')}</div>` : ''}
                    </div>
                </li>
            `).join('') + '</ul>';
        }
    }

    _toggleRefForm(modal) {
        const form = modal.querySelector('#sg-ref-form');
        if (!form.classList.contains('hidden')) {
            form.classList.add('hidden');
            form.innerHTML = '';
            return;
        }
        form.classList.remove('hidden');
        const fieldOpts = CLINICAL_FIELDS.map(f => `<option value="${f}">${f}</option>`).join('');
        form.innerHTML = `
            <div class="grid grid-cols-2 gap-2">
                <div class="col-span-2">
                    <label class="text-slate-400 block mb-0.5">Citação *</label>
                    <input id="sgrf-citation" type="text" placeholder="Autor, Título, Journal, ano"
                        class="w-full bg-slate-800 border border-slate-600 rounded px-2 py-1 text-white">
                </div>
                <div>
                    <label class="text-slate-400 block mb-0.5">Fonte</label>
                    <select id="sgrf-source" class="w-full bg-slate-800 border border-slate-600 rounded px-2 py-1 text-white">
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
                    <input id="sgrf-year" type="number" placeholder="2024" min="1900" max="2100"
                        class="w-full bg-slate-800 border border-slate-600 rounded px-2 py-1 text-white">
                </div>
                <div class="col-span-2">
                    <label class="text-slate-400 block mb-0.5">URL (opcional)</label>
                    <input id="sgrf-url" type="url" placeholder="https://..."
                        class="w-full bg-slate-800 border border-slate-600 rounded px-2 py-1 text-white">
                </div>
                <div class="col-span-2">
                    <label class="text-slate-400 block mb-0.5">Campos cobertos</label>
                    <select id="sgrf-fields" multiple size="4"
                        class="w-full bg-slate-800 border border-slate-600 rounded px-2 py-1 text-white text-[10px]">
                        ${fieldOpts}
                        <option value="treatment_protocols">treatment_protocols</option>
                    </select>
                    <p class="text-[10px] text-slate-500 mt-0.5">Ctrl+clique para selecionar múltiplos</p>
                </div>
            </div>
            <div class="flex gap-2 justify-end mt-2">
                <button id="sgrf-cancel" class="px-3 py-1 text-xs rounded bg-slate-700 hover:bg-slate-600 text-slate-300">Cancelar</button>
                <button id="sgrf-save" class="px-3 py-1 text-xs rounded bg-emerald-600 hover:bg-emerald-500 text-white font-medium">Salvar referência</button>
            </div>
            <div id="sgrf-status" class="text-[10px] text-slate-400 mt-1"></div>
        `;
        form.querySelector('#sgrf-cancel').addEventListener('click', () => {
            form.classList.add('hidden');
            form.innerHTML = '';
        });
        form.querySelector('#sgrf-save').addEventListener('click', async () => {
            const citation = form.querySelector('#sgrf-citation').value.trim();
            if (!citation) { form.querySelector('#sgrf-status').textContent = 'Citação obrigatória.'; return; }
            const yearRaw = form.querySelector('#sgrf-year').value;
            const fieldsEl = form.querySelector('#sgrf-fields');
            const fields_covered = Array.from(fieldsEl.selectedOptions).map(o => o.value);
            const ref = {
                citation,
                source:   form.querySelector('#sgrf-source').value,
                url:      form.querySelector('#sgrf-url').value.trim() || null,
                year:     yearRaw ? parseInt(yearRaw, 10) : null,
                fields_covered,
            };
            const statusEl = form.querySelector('#sgrf-status');
            statusEl.textContent = 'Salvando…';
            try {
                await addReference('group', this.groupId, ref);
                statusEl.textContent = '✓ Referência adicionada.';
                // Recarrega grupo para exibir nova ref
                this.group = await getSubstanceGroup(this.groupId);
                form.classList.add('hidden');
                form.innerHTML = '';
                this._renderRefs(modal);
            } catch (err) {
                statusEl.textContent = `✗ ${err.message}`;
            }
        });
    }

    _refreshSaveBtn() {
        const btn = this.element?.querySelector('.sg-save');
        if (!btn) return;
        btn.disabled = this.dirty.size === 0;
        const status = this.element.querySelector('#sg-status');
        if (status) status.textContent = this.dirty.size > 0 ? `${this.dirty.size} alterações pendentes` : '';
    }

    _toggleBatchMode(enabled) {
        this.batchMode = enabled;
        this.batchSet.clear();
        // Re-renderiza apenas para mostrar/esconder checkboxes (forma simples: refresh inteiro)
        const open = !!this.element;
        if (open) {
            this.close();
            this.open();
            // restaura toggle
            requestAnimationFrame(() => {
                const cb = this.element?.querySelector('#sg-batch-toggle');
                if (cb) cb.checked = enabled;
            });
        }
    }

    _handleBatchToggle(path, checked) {
        if (checked) this.batchSet.add(path);
        else this.batchSet.delete(path);
        const counter = this.element.querySelector('#sg-batch-counter');
        if (counter) counter.textContent = this.batchSet.size > 0 ? `${this.batchSet.size} campos selecionados` : '';
        const runBtn = this.element.querySelector('#sg-batch-run');
        if (runBtn) runBtn.classList.toggle('hidden', this.batchSet.size === 0);
    }

    _handleBatchRun() {
        const fields = Array.from(this.batchSet);
        if (!fields.length) return;
        const batchModal = new AiBatchModal({
            targets: [{ target: 'group', id: this.groupId, fields }],
            onComplete: ({ status }) => {
                if (status === 'completed') {
                    setTimeout(() => {
                        this.close();
                        new SubstanceGroupModal(this.groupId).open();
                    }, 800);
                }
            },
        });
        batchModal.open();
    }

    async _handleAcceptAll() {
        const pending = this.group.pending_ai_review || {};
        const paths = Object.keys(pending);
        if (!paths.length) return;
        const status = this.element.querySelector('#sg-status');
        const suggestions = {};
        for (const path of paths) {
            suggestions[path] = pending[path].value;
        }
        try {
            status.textContent = 'Aceitando todas as sugestões…';
            await saveAiSuggestions('group', this.groupId, suggestions, { source: 'batch_review' });
            status.textContent = `✓ ${paths.length} campo${paths.length === 1 ? '' : 's'} aceito${paths.length === 1 ? '' : 's'}`;
            setTimeout(() => { this.close(); new SubstanceGroupModal(this.groupId).open(); }, 800);
        } catch (err) {
            status.textContent = `✗ ${err.message}`;
        }
    }

    async _handleRejectAll() {
        const pending = this.group.pending_ai_review || {};
        const paths = Object.keys(pending);
        if (!paths.length) return;
        const status = this.element.querySelector('#sg-status');
        try {
            status.textContent = 'Rejeitando todas as sugestões…';
            await saveAiSuggestions('group', this.groupId, {}, { reject_paths: paths, source: 'batch_review_reject' });
            status.textContent = `✓ ${paths.length} sugestão${paths.length === 1 ? '' : 'ões'} rejeitada${paths.length === 1 ? '' : 's'}`;
            setTimeout(() => { this.close(); new SubstanceGroupModal(this.groupId).open(); }, 800);
        } catch (err) {
            status.textContent = `✗ ${err.message}`;
        }
    }

    async _handleSave() {
        const patch = {};
        for (const path of this.dirty) {
            if (path === 'treatment_protocols') {
                patch.treatment_protocols = this._protocolsValue || [];
                continue;
            }
            const field = this.fields.get(path);
            if (!field) continue;
            setByPath(patch, path, field.value);
        }
        const status = this.element.querySelector('#sg-status');
        try {
            status.textContent = 'Salvando…';
            await updateSubstanceGroup(this.groupId, patch, {
                fieldsChanged: Array.from(this.dirty),
                note: null,
            });
            status.textContent = '✓ Salvo';
            this.dirty.clear();
            this._refreshSaveBtn();
            setTimeout(() => this.close(), 600);
        } catch (err) {
            console.error('[SubstanceGroupModal] erro ao salvar:', err);
            status.textContent = `✗ Erro: ${err.message}`;
        }
    }
}

// ── Helpers ──────────────────────────────────────────────────────────────────
function renderHistory(history) {
    if (!Array.isArray(history) || !history.length) {
        return '<em class="text-slate-500">Sem edições registradas.</em>';
    }
    return '<ul class="space-y-1">' + history.slice(-10).reverse().map(h => {
        const at = h.at?.toDate ? h.at.toDate() : (h.at instanceof Date ? h.at : null);
        const dateStr = at ? at.toLocaleString('pt-BR') : '?';
        return `<li class="text-xs">
            <span class="text-slate-500">${escape(dateStr)}</span> ·
            <strong class="text-slate-200">${escape(h.user_name || h.user_uid || '?')}</strong>:
            ${escape((h.fields || []).join(', ') || 'edição')}
            ${h.note ? `<span class="text-slate-500"> ${escape(h.note)}</span>` : ''}
        </li>`;
    }).join('') + '</ul>';
}

// ── Helpers de path ─────────────────────────────────────────────────────────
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
