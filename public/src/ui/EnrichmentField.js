// src/ui/EnrichmentField.js
// Componente reutilizável para um único campo enriquecido:
// - Renderiza editor adequado ao tipo (string/number/boolean/enum/array)
// - Botão ✨ inline que invoca IA e mostra popover com sugestão
// - Checkbox opcional para modo seleção em lote
//
// Uso:
//   const field = new EnrichmentField({
//       path: 'clinical.pregnancy_risk',
//       schema: { type: 'enum', enumValues: ['A','B','C','D','X'], description: '...' },
//       value: currentValue,
//       target: { kind: 'group', id: groupId },
//       onChange: (newValue) => { ... },
//       onBatchToggle: (checked) => { ... },
//       batchMode: false,
//       pendingSuggestion: { value, suggested_at, provider, model, cost_brl }, // opcional
//   });
//   container.appendChild(field.render());

import { enrichField, saveAiSuggestions } from '../services/medicationProfileService.js';

/**
 * Schema (vem de FIELD_SCHEMA do backend; subset replicado aqui para UX local).
 * Apenas usado como hint visual; o backend é a fonte de verdade.
 */
export const UI_FIELD_LABELS = {
    'clinical.administration_route': { label: 'Vias de administração', type: 'array<string>' },
    'clinical.pregnancy_risk':       { label: 'Risco na gravidez',     type: 'enum', options: ['A','B','C','D','X'] },
    'clinical.lactation_risk':       { label: 'Risco na lactação',     type: 'enum', options: ['compatible','caution','avoid'] },
    'clinical.interactions':         { label: 'Interações',            type: 'array<object>' },
    'clinical.contraindications':    { label: 'Contraindicações',      type: 'array<string>' },
    'clinical.food_interactions':    { label: 'Interações alimentares', type: 'array<string>' },
    'clinical.onset_minutes':        { label: 'Início de ação (min)',  type: 'number' },
    'clinical.duration_hours':       { label: 'Duração de ação (h)',   type: 'number' },
    'clinical.high_alert_reason':    { label: 'Motivo high-alert',     type: 'string' },
    'clinical.boxed_warnings':       { label: 'Black-box warnings',    type: 'array<string>' },
    'clinical.monitoring':           { label: 'Monitoramento',         type: 'object' },
    'clinical.nephrotoxic':          { label: 'Nefrotóxico',           type: 'boolean' },
    'clinical.hepatotoxic':          { label: 'Hepatotóxico',          type: 'boolean' },
    'clinical.ototoxic':             { label: 'Ototóxico',             type: 'boolean' },
    'clinical.photosensitive':       { label: 'Fotossensibilidade',    type: 'boolean' },
    'clinical.notes':                { label: 'Observações',           type: 'string' },
    'clinical.adverse_reactions':    { label: 'Reações adversas (por frequência)', type: 'array<object>' },
    'clinical.overdose':             { label: 'Superdose e antídoto',  type: 'object' },
    'clinical.mechanism_of_action':  { label: 'Mecanismo de ação',     type: 'string' },
    'clinical.pharmacokinetics':     { label: 'Farmacocinética',       type: 'object' },
    'clinical.special_populations':  { label: 'Idosos, crianças e outras populações', type: 'object' },
    'clinical.iv_administration':    { label: 'Preparo e administração IV', type: 'object' },
    'clinical.lab_interference':     { label: 'Interferência em exames', type: 'array<string>' },
    'clinical.lifestyle_restrictions': { label: 'Álcool, direção e outras restrições', type: 'object' },
    'clinical.source_excerpts':      { label: 'Trechos da bula que sustentam os dados', type: 'array<object>' },
    'clinical.bula_info':            { label: 'Bula usada (data/versão)', type: 'object' },
    'treatment_protocols':           { label: 'Protocolos de tratamento', type: 'array<object>' },
};

export class EnrichmentField {
    constructor(opts) {
        this.path        = opts.path;
        this.schema      = opts.schema || UI_FIELD_LABELS[opts.path] || { label: opts.path, type: 'string' };
        this.value       = opts.value;
        this.target      = opts.target;        // { kind: 'group'|'profile', id }
        this.onChange    = opts.onChange       || (() => {});
        this.onBatchToggle = opts.onBatchToggle || (() => {});
        this.batchMode   = !!opts.batchMode;
        this.disabled    = !!opts.disabled;
        this.pendingSuggestion = opts.pendingSuggestion || null;
        this.references  = (opts.references || []).filter(r => (r.fields_covered || []).includes(opts.path));
        this.element     = null;
    }

    render() {
        const wrap = document.createElement('div');
        wrap.className = 'mb-4 group';
        wrap.dataset.fieldPath = this.path;

        const labelRow = document.createElement('div');
        labelRow.className = 'flex items-center gap-2 mb-1';

        if (this.batchMode) {
            const cb = document.createElement('input');
            cb.type = 'checkbox';
            cb.className = 'enrichment-batch-checkbox accent-emerald-500';
            cb.dataset.path = this.path;
            cb.addEventListener('change', () => this.onBatchToggle(cb.checked));
            labelRow.appendChild(cb);
        }

        const label = document.createElement('label');
        label.className = 'text-xs font-medium text-slate-300 flex-1';
        label.textContent = this.schema.label || this.path;
        labelRow.appendChild(label);

        if (!this.disabled) {
            const aiBtn = document.createElement('button');
            aiBtn.type = 'button';
            aiBtn.className = 'text-amber-400 hover:text-amber-300 text-sm transition-colors';
            aiBtn.title = 'Preencher com IA';
            aiBtn.innerHTML = '✨';
            aiBtn.addEventListener('click', () => this._handleAi(aiBtn));
            labelRow.appendChild(aiBtn);
        }

        if (this.references.length > 0) {
            const refBtn = document.createElement('button');
            refBtn.type = 'button';
            refBtn.className = 'text-[10px] text-emerald-500 hover:text-emerald-300 font-medium leading-none transition-colors';
            refBtn.title = `${this.references.length} referência(s) cobre este campo`;
            refBtn.textContent = `📚 ${this.references.length}`;
            refBtn.addEventListener('click', (e) => { e.stopPropagation(); this._showRefTooltip(refBtn); });
            labelRow.appendChild(refBtn);
        }

        wrap.appendChild(labelRow);

        const editor = this._buildEditor();
        wrap.appendChild(editor);

        if (this.pendingSuggestion) {
            wrap.appendChild(this._buildPendingBanner());
        }

        this.element = wrap;
        return wrap;
    }

    _buildPendingBanner() {
        const banner = document.createElement('div');
        banner.className = 'mt-2 p-2 rounded-lg bg-amber-900/20 border border-amber-700/50';
        const ps = this.pendingSuggestion;
        const cost = ps.cost_brl != null ? `R$ ${Number(ps.cost_brl).toFixed(5)}` : '';
        const at = ps.suggested_at?.toDate ? ps.suggested_at.toDate().toLocaleString('pt-BR') : '';
        banner.innerHTML = `
            <div class="flex items-center justify-between mb-1">
                <span class="text-[10px] font-bold text-amber-300 uppercase tracking-wider">
                    ✨ Sugestão IA pendente · ${escape(ps.provider || '?')} · ${escape(cost)}
                </span>
                <span class="text-[10px] text-amber-400/70">${escape(at)}</span>
            </div>
            <pre class="bg-slate-950/50 rounded p-1.5 text-xs text-amber-100 max-h-24 overflow-auto whitespace-pre-wrap">${escape(formatSuggestion(ps.value))}</pre>
            <div class="flex gap-2 justify-end mt-2">
                <button class="ef-pending-reject px-2 py-1 text-xs rounded bg-slate-800 hover:bg-slate-700 text-slate-300">Rejeitar</button>
                <button class="ef-pending-accept px-2 py-1 text-xs rounded bg-emerald-600 hover:bg-emerald-500 text-white font-medium">Aceitar</button>
            </div>
        `;
        banner.querySelector('.ef-pending-reject').addEventListener('click', () => this._handlePendingReject(banner));
        banner.querySelector('.ef-pending-accept').addEventListener('click', () => this._handlePendingAccept(banner));
        return banner;
    }

    async _handlePendingAccept(banner) {
        const value = this.pendingSuggestion?.value;
        try {
            // Persiste e limpa pending no backend
            await saveAiSuggestions(this.target.kind, this.target.id, { [this.path]: value }, { source: 'batch_review' });
            this.setValue(value);
            this.onChange(value);
            this.pendingSuggestion = null;
            banner.remove();
        } catch (err) {
            alert(`Erro ao aceitar: ${err.message}`);
        }
    }

    async _handlePendingReject(banner) {
        try {
            await saveAiSuggestions(this.target.kind, this.target.id, {}, { reject_paths: [this.path], source: 'batch_review_reject' });
            this.pendingSuggestion = null;
            banner.remove();
        } catch (err) {
            alert(`Erro ao rejeitar: ${err.message}`);
        }
    }

    _buildEditor() {
        const t = this.schema.type;
        if (t === 'boolean') {
            return this._editorBoolean();
        }
        if (t === 'enum') {
            return this._editorEnum(this.schema.options || []);
        }
        if (t === 'number') {
            return this._editorNumber();
        }
        if (t === 'array<string>') {
            return this._editorArrayString();
        }
        if (t === 'array<object>' || t === 'object') {
            return this._editorJson();
        }
        return this._editorString();
    }

    _editorString() {
        const ta = document.createElement('textarea');
        ta.className = 'w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-white text-sm placeholder:text-slate-500 resize-y';
        ta.rows = 2;
        ta.value = this.value || '';
        ta.disabled = this.disabled;
        ta.addEventListener('change', () => { this.value = ta.value; this.onChange(this.value); });
        this._setEl = (v) => { ta.value = v ?? ''; this.value = ta.value; };
        return ta;
    }

    _editorNumber() {
        const inp = document.createElement('input');
        inp.type = 'number';
        inp.className = 'w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-white text-sm';
        inp.value = this.value ?? '';
        inp.disabled = this.disabled;
        inp.addEventListener('change', () => {
            this.value = inp.value === '' ? null : Number(inp.value);
            this.onChange(this.value);
        });
        this._setEl = (v) => { inp.value = v ?? ''; this.value = v; };
        return inp;
    }

    _editorBoolean() {
        const wrap = document.createElement('div');
        wrap.className = 'flex items-center gap-3';
        const cb = document.createElement('input');
        cb.type = 'checkbox';
        cb.className = 'accent-emerald-500';
        cb.checked = this.value === true;
        cb.disabled = this.disabled;
        cb.addEventListener('change', () => { this.value = cb.checked; this.onChange(this.value); });
        wrap.appendChild(cb);
        const span = document.createElement('span');
        span.className = 'text-sm text-slate-400';
        span.textContent = 'Sim / Não';
        wrap.appendChild(span);
        this._setEl = (v) => { cb.checked = v === true; this.value = cb.checked; };
        return wrap;
    }

    _editorEnum(options) {
        const sel = document.createElement('select');
        sel.className = 'w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-white text-sm';
        sel.disabled = this.disabled;
        const opts = ['', ...options];
        opts.forEach(o => {
            const opt = document.createElement('option');
            opt.value = o;
            opt.textContent = o === '' ? '— não definido —' : o;
            sel.appendChild(opt);
        });
        sel.value = this.value || '';
        sel.addEventListener('change', () => {
            this.value = sel.value || null;
            this.onChange(this.value);
        });
        this._setEl = (v) => { sel.value = v || ''; this.value = sel.value || null; };
        return sel;
    }

    _editorArrayString() {
        // Edição simples: cada linha = um item
        const ta = document.createElement('textarea');
        ta.className = 'w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-white text-sm placeholder:text-slate-500 resize-y font-mono text-xs';
        ta.rows = 3;
        ta.placeholder = 'Um item por linha';
        ta.value = Array.isArray(this.value) ? this.value.join('\n') : '';
        ta.disabled = this.disabled;
        ta.addEventListener('change', () => {
            this.value = ta.value.split('\n').map(s => s.trim()).filter(Boolean);
            this.onChange(this.value);
        });
        this._setEl = (v) => {
            ta.value = Array.isArray(v) ? v.join('\n') : '';
            this.value = Array.isArray(v) ? v : [];
        };
        return ta;
    }

    _editorJson() {
        const ta = document.createElement('textarea');
        ta.className = 'w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-white text-sm font-mono text-xs resize-y';
        ta.rows = 6;
        ta.placeholder = 'JSON';
        ta.value = this.value ? JSON.stringify(this.value, null, 2) : '';
        ta.disabled = this.disabled;
        ta.addEventListener('change', () => {
            try {
                this.value = ta.value.trim() ? JSON.parse(ta.value) : null;
                ta.classList.remove('border-rose-600');
                this.onChange(this.value);
            } catch (err) {
                ta.classList.add('border-rose-600');
            }
        });
        this._setEl = (v) => {
            ta.value = v ? JSON.stringify(v, null, 2) : '';
            this.value = v;
        };
        return ta;
    }

    setValue(v) {
        if (this._setEl) this._setEl(v);
    }

    // ── Fluxo IA ────────────────────────────────────────────────────────────
    async _handleAi(btn) {
        const original = btn.innerHTML;
        btn.innerHTML = '⏳';
        btn.disabled = true;
        try {
            const result = await enrichField(this.target.kind, this.target.id, [this.path], { provider: 'auto' });
            const suggestion = result.suggestions?.[this.path];
            this._showSuggestionPopover(btn, suggestion, result);
        } catch (err) {
            alert(`Erro ao chamar IA: ${err.message}`);
        } finally {
            btn.innerHTML = original;
            btn.disabled = false;
        }
    }

    _showRefTooltip(anchor) {
        document.querySelectorAll('.ef-ref-tooltip').forEach(p => p.remove());
        const tip = document.createElement('div');
        tip.className = 'ef-ref-tooltip fixed z-[60] bg-slate-900 border border-emerald-800 rounded-lg shadow-xl p-3 w-80 text-xs';
        const rect = anchor.getBoundingClientRect();
        tip.style.top  = `${rect.bottom + 6}px`;
        tip.style.left = `${Math.max(8, rect.right - 320)}px`;
        tip.innerHTML = `
            <div class="flex items-center justify-between mb-2">
                <span class="font-bold text-emerald-400">📚 Referências cobrindo este campo</span>
                <button class="ef-ref-close text-slate-500 hover:text-slate-300 text-base leading-none">×</button>
            </div>
            <ul class="space-y-1.5">
                ${this.references.map(r => `
                    <li class="text-slate-300 border-l-2 border-emerald-800 pl-2">
                        <div>${escape(r.citation || '?')}${r.year ? ` <span class="text-slate-500">(${r.year})</span>` : ''}</div>
                        ${r.url ? `<a href="${escape(r.url)}" target="_blank" class="text-emerald-400 underline">link</a>` : ''}
                        ${r.source ? `<span class="text-slate-500 ml-1">[${escape(r.source)}]</span>` : ''}
                    </li>
                `).join('')}
            </ul>
        `;
        document.body.appendChild(tip);
        tip.querySelector('.ef-ref-close').addEventListener('click', () => tip.remove());
        const closeOutside = (e) => { if (!tip.contains(e.target) && e.target !== anchor) { tip.remove(); document.removeEventListener('click', closeOutside); } };
        setTimeout(() => document.addEventListener('click', closeOutside), 0);
    }

    _showSuggestionPopover(anchor, suggestion, result) {
        // Fecha popovers existentes
        document.querySelectorAll('.ef-popover').forEach(p => p.remove());

        const pop = document.createElement('div');
        pop.className = 'ef-popover fixed z-[60] bg-slate-900 border border-slate-700 rounded-lg shadow-2xl p-4 w-96';
        const rect = anchor.getBoundingClientRect();
        pop.style.top  = `${rect.bottom + 6}px`;
        pop.style.left = `${Math.max(8, rect.right - 384)}px`;

        pop.innerHTML = `
            <div class="flex items-center justify-between mb-2">
                <span class="text-xs font-medium text-amber-400">✨ Sugestão IA (${escape(result.provider_used)})</span>
                <button class="ef-pop-close text-slate-500 hover:text-slate-300 text-lg leading-none">×</button>
            </div>
            <pre class="bg-slate-950 border border-slate-800 rounded p-2 text-xs text-slate-200 max-h-48 overflow-auto whitespace-pre-wrap">${escape(formatSuggestion(suggestion))}</pre>
            <div class="mt-2 text-[10px] text-slate-500">Custo estimado: R$ ${result.cost_brl?.toFixed(5)} · ${result.tokens_in}+${result.tokens_out} tokens</div>
            <div class="mt-3 flex gap-2 justify-end">
                <button class="ef-pop-reject px-3 py-1.5 text-xs rounded bg-slate-800 hover:bg-slate-700 text-slate-300">Rejeitar</button>
                <button class="ef-pop-accept px-3 py-1.5 text-xs rounded bg-emerald-600 hover:bg-emerald-500 text-white font-medium">Aceitar</button>
            </div>
        `;

        document.body.appendChild(pop);
        pop.querySelector('.ef-pop-close').addEventListener('click', () => pop.remove());
        pop.querySelector('.ef-pop-reject').addEventListener('click', () => pop.remove());
        pop.querySelector('.ef-pop-accept').addEventListener('click', () => {
            this.setValue(suggestion);
            this.onChange(suggestion);
            pop.remove();
        });
    }
}

function formatSuggestion(s) {
    if (s == null) return '(null)';
    if (typeof s === 'string') return s;
    return JSON.stringify(s, null, 2);
}

function escape(s) {
    return String(s ?? '').replace(/[&<>"']/g, m => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    })[m]);
}
