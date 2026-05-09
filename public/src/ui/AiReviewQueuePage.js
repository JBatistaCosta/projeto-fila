// src/ui/AiReviewQueuePage.js
// Fila system-wide de medication_profiles + substance_groups com sugestões
// IA pendentes (pending_ai_review_count > 0). Clique abre o modal correto
// onde o admin aceita/rejeita campo a campo.

import { listPendingReview } from '../services/medicationProfileService.js';
import { MedicationProfileModal } from './MedicationProfileModal.js';
import { SubstanceGroupModal } from './SubstanceGroupModal.js';

export class AiReviewQueuePage {
    constructor(container) {
        this.container = container;
    }

    async render() {
        this.container.innerHTML = `
            <div class="mb-6 flex items-center justify-between">
                <div>
                    <h2 class="text-2xl font-bold text-white">Fila de revisão IA</h2>
                    <p class="text-sm text-slate-400 mt-1">
                        Documentos com sugestões pendentes. Clique para abrir e aceitar/rejeitar campo a campo.
                    </p>
                </div>
                <button id="arq-refresh" class="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-white text-sm">
                    Atualizar
                </button>
            </div>
            <div id="arq-content"><div class="text-slate-500 py-12 text-center">Carregando…</div></div>
        `;
        this.container.querySelector('#arq-refresh').addEventListener('click', () => this._loadAndRender());
        await this._loadAndRender();
    }

    async _loadAndRender() {
        const content = this.container.querySelector('#arq-content');
        content.innerHTML = '<div class="text-slate-500 py-12 text-center">Carregando…</div>';
        try {
            const { profiles, groups } = await listPendingReview({ pageSize: 100 });
            content.innerHTML = '';
            content.appendChild(this._section('Grupos de princípio ativo', groups, 'group'));
            content.appendChild(this._section('Medicamentos (produto)',     profiles, 'profile'));
            if (!profiles.length && !groups.length) {
                content.innerHTML = `
                    <div class="bg-slate-800/40 border border-slate-700 rounded-lg p-12 text-center">
                        <div class="text-emerald-400 text-3xl mb-2">✓</div>
                        <p class="text-slate-300">Sem sugestões pendentes — fila limpa.</p>
                    </div>
                `;
            }
        } catch (err) {
            content.innerHTML = `<div class="text-rose-400 py-12 text-center">Erro: ${escape(err.message)}.<br>
                <span class="text-xs text-slate-500">Pode ser índice ainda construindo. Tente em alguns segundos.</span>
            </div>`;
        }
    }

    _section(title, items, kind) {
        const wrap = document.createElement('div');
        wrap.className = 'mb-6';
        if (!items.length) return wrap;

        wrap.innerHTML = `
            <h3 class="text-sm font-semibold text-emerald-400 uppercase tracking-wider mb-3">
                ${title} <span class="text-slate-500 font-normal">(${items.length})</span>
            </h3>
        `;
        const list = document.createElement('div');
        list.className = 'bg-slate-800/40 border border-slate-700 rounded-lg divide-y divide-slate-700/60';
        for (const item of items) {
            const row = document.createElement('div');
            row.className = 'flex items-center justify-between px-4 py-3 hover:bg-slate-800/60 cursor-pointer';
            const data = item.data;
            const name = kind === 'group'
                ? (data.display_name || item.id)
                : (data.cmed?.trade_name || data.cmed?.name || item.id);
            const subtitle = kind === 'group'
                ? `${data.substance || '?'} · ${data.member_count || 0} medicamentos`
                : `${data.cmed?.concentration || ''} · ${data.cmed?.form || ''}`;
            const count = data.pending_ai_review_count || 0;
            const updatedAt = data.updated_at?.toDate ? data.updated_at.toDate().toLocaleString('pt-BR') : '';
            row.innerHTML = `
                <div class="flex-1 min-w-0">
                    <div class="text-white font-medium truncate">${escape(name)}</div>
                    <div class="text-xs text-slate-400 truncate">${escape(subtitle)}</div>
                </div>
                <div class="flex items-center gap-3 ml-4 shrink-0">
                    <span class="text-xs text-slate-500">${escape(updatedAt)}</span>
                    <span class="text-xs px-2 py-0.5 rounded-full bg-amber-700/40 text-amber-200 font-bold">
                        ${count} pendente${count === 1 ? '' : 's'}
                    </span>
                    <span class="text-emerald-400">→</span>
                </div>
            `;
            row.addEventListener('click', () => {
                if (kind === 'group') {
                    new SubstanceGroupModal(item.id).open();
                } else {
                    new MedicationProfileModal(item.id).open();
                }
            });
            list.appendChild(row);
        }
        wrap.appendChild(list);
        return wrap;
    }
}

function escape(s) {
    return String(s ?? '').replace(/[&<>"']/g, m => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    })[m]);
}
