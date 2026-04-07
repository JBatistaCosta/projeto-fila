// src/ui/admin/PanelsAdminModal.js
// CRUD de painéis de chamados (institutions/{instId}/panels).
// Cada painel é uma configuração reutilizável: filas anunciadas, layout,
// áudio, limite de histórico. TVs físicas (tv_pairings) referenciam panelId.

import {
    collection, getDocs, addDoc, updateDoc, deleteDoc, doc,
    serverTimestamp,
} from 'https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js';
import { AVAILABLE_LAYOUTS, renderPreview } from '../../panel/panelView.js';

export class PanelsAdminModal {
    constructor({ db, instId, toast }) {
        this.db = db;
        this.instId = instId;
        this.toast = toast || ((m) => console.log('[PanelsAdmin]', m));
        this.container = null;
        this._panels = [];
        this._queues = [];
        this._editingId = null;
    }

    async open() {
        if (this.container) this.close();
        this._renderShell();
        await Promise.all([this._loadPanels(), this._loadQueues()]);
        this._renderList();
    }

    close() {
        this.container?.remove();
        this.container = null;
    }

    // ── Firestore ───────────────────────────────────────────────────────────
    async _loadPanels() {
        try {
            const snap = await getDocs(collection(this.db, `institutions/${this.instId}/panels`));
            this._panels = snap.docs.map(d => ({ id: d.id, ...d.data() }));
        } catch (e) {
            console.warn('[PanelsAdmin] _loadPanels:', e);
            this._panels = [];
        }
    }

    async _loadQueues() {
        try {
            const snap = await getDocs(collection(this.db, `institutions/${this.instId}/queues`));
            this._queues = snap.docs.map(d => ({ id: d.id, ...d.data() }));
        } catch (e) {
            console.warn('[PanelsAdmin] _loadQueues:', e);
            this._queues = [];
        }
    }

    async _save(payload) {
        const data = { ...payload, updatedAt: serverTimestamp() };
        if (this._editingId) {
            await updateDoc(doc(this.db, `institutions/${this.instId}/panels`, this._editingId), data);
            this.toast('Painel atualizado.');
        } else {
            data.createdAt = serverTimestamp();
            await addDoc(collection(this.db, `institutions/${this.instId}/panels`), data);
            this.toast('Painel criado.');
        }
        this._editingId = null;
        await this._loadPanels();
        this._renderList();
    }

    async _delete(id) {
        if (!confirm('Excluir este painel? TVs vinculadas perderão a referência.')) return;
        await deleteDoc(doc(this.db, `institutions/${this.instId}/panels`, id));
        this.toast('Painel excluído.');
        await this._loadPanels();
        this._renderList();
    }

    // ── UI ──────────────────────────────────────────────────────────────────
    _renderShell() {
        this.container = document.createElement('div');
        this.container.className = 'fixed inset-0 flex items-center justify-center bg-black/60 p-4';
        this.container.style.zIndex = '1050';
        this.container.innerHTML = `
        <div class="bg-slate-900 text-white rounded-2xl shadow-2xl w-full max-w-5xl h-[90vh] flex flex-col overflow-hidden border border-slate-800">
            <div class="flex items-center justify-between px-6 py-4 border-b border-slate-800 bg-gradient-to-r from-purple-700 to-purple-800 flex-shrink-0">
                <div class="flex items-center gap-3">
                    <span class="text-2xl">📺</span>
                    <div>
                        <h2 class="text-lg font-bold">Gestão de Painéis</h2>
                        <p class="text-purple-200 text-xs">Configurações reutilizáveis para telas de chamados</p>
                    </div>
                </div>
                <button data-act="close" class="text-white/70 hover:text-white p-1 rounded-lg hover:bg-white/10">✕</button>
            </div>
            <div class="flex-1 overflow-y-auto p-6 space-y-6" id="panels-body"></div>
            <div class="px-6 py-3 border-t border-slate-800 bg-slate-950 flex justify-end flex-shrink-0">
                <button data-act="new" class="bg-emerald-600 hover:bg-emerald-500 text-white font-bold px-5 py-2 rounded-lg text-sm">+ Novo Painel</button>
            </div>
        </div>`;
        document.body.appendChild(this.container);
        this.container.addEventListener('click', (e) => {
            const act = e.target.closest('[data-act]')?.dataset.act;
            if (!act) return;
            if (act === 'close') this.close();
            if (act === 'new') this._showForm(null);
            if (act === 'edit') this._showForm(e.target.closest('[data-id]').dataset.id);
            if (act === 'delete') this._delete(e.target.closest('[data-id]').dataset.id);
            if (act === 'cancel-form') this._renderList();
            if (act === 'preview') this._showPreview(e.target.closest('[data-id]').dataset.id);
        });
    }

    _renderList() {
        const body = this.container.querySelector('#panels-body');
        if (!body) return;
        if (this._panels.length === 0) {
            body.innerHTML = '<p class="text-center text-slate-500 py-12">Nenhum painel cadastrado. Clique em "+ Novo Painel".</p>';
            return;
        }
        body.innerHTML = `
            <table class="w-full text-left text-sm">
                <thead class="text-xs uppercase tracking-wider text-slate-500 border-b border-slate-800">
                    <tr><th class="py-2">Nome</th><th>Layout</th><th>Filas</th><th>Áudio</th><th>Histórico</th><th></th></tr>
                </thead>
                <tbody class="divide-y divide-slate-800">
                ${this._panels.map(p => {
                    const layoutName = AVAILABLE_LAYOUTS.find(l => l.id === p.layout)?.name || p.layout || '—';
                    const queueNames = (p.queueIds || [])
                        .map(qid => this._queues.find(q => q.id === qid)?.name || qid.slice(0,6))
                        .join(', ') || '<span class="text-slate-600 italic">todas</span>';
                    return `<tr class="hover:bg-slate-800/50">
                        <td class="py-3 font-bold">${p.name || '—'}</td>
                        <td class="text-slate-300 text-xs">${layoutName}</td>
                        <td class="text-slate-400 text-xs">${queueNames}</td>
                        <td>${p.audioEnabled ? '<span class="text-emerald-400 text-xs">●</span>' : '<span class="text-slate-600 text-xs">○</span>'}</td>
                        <td class="text-slate-300 text-xs">${p.historyLimit || 8}</td>
                        <td class="text-right">
                            <button data-act="preview" data-id="${p.id}" class="text-purple-400 hover:text-purple-300 text-xs px-2">Preview</button>
                            <button data-act="edit" data-id="${p.id}" class="text-indigo-400 hover:text-indigo-300 text-xs px-2">Editar</button>
                            <button data-act="delete" data-id="${p.id}" class="text-red-400 hover:text-red-300 text-xs px-2">Excluir</button>
                        </td>
                    </tr>`;
                }).join('')}
                </tbody>
            </table>`;
    }

    _showForm(id) {
        this._editingId = id;
        const p = id ? this._panels.find(x => x.id === id) : null;
        const body = this.container.querySelector('#panels-body');
        body.innerHTML = `
            <form id="panel-form" class="space-y-5 bg-slate-950 p-5 rounded-xl border border-slate-800">
                <h3 class="text-base font-bold text-white mb-2">${id ? 'Editar' : 'Novo'} Painel</h3>
                <div>
                    <label class="block text-xs uppercase font-bold text-slate-500 mb-1">Identificação</label>
                    <input type="text" name="name" value="${p?.name || ''}" required
                        class="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-white">
                </div>
                <div>
                    <label class="block text-xs uppercase font-bold text-slate-500 mb-2">Filas anunciadas</label>
                    <div class="max-h-40 overflow-y-auto bg-slate-900 border border-slate-700 rounded-lg p-2 space-y-1">
                        ${this._queues.length === 0
                            ? '<p class="text-xs text-slate-500 px-2 py-3">Nenhuma fila cadastrada — crie uma na aba "Filas".</p>'
                            : this._queues.map(q => `
                                <label class="flex items-center gap-2 px-2 py-1 hover:bg-slate-800 rounded cursor-pointer">
                                    <input type="checkbox" name="queueIds" value="${q.id}"
                                        ${(p?.queueIds || []).includes(q.id) ? 'checked' : ''}
                                        class="accent-emerald-500">
                                    <span class="text-sm text-slate-200">${q.name || q.id}</span>
                                </label>`).join('')}
                    </div>
                    <p class="text-[10px] text-slate-600 mt-1">Sem nada marcado: o painel mostra todas as chamadas da unidade.</p>
                </div>
                <div class="grid grid-cols-2 gap-4">
                    <div>
                        <label class="block text-xs uppercase font-bold text-slate-500 mb-1">Layout</label>
                        <select name="layout" id="panel-layout-select" class="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-white">
                            ${AVAILABLE_LAYOUTS.map(l => `
                                <option value="${l.id}" ${(p?.layout || 'model1') === l.id ? 'selected' : ''}>${l.name}</option>
                            `).join('')}
                        </select>
                    </div>
                    <div>
                        <label class="block text-xs uppercase font-bold text-slate-500 mb-1">Histórico (cards)</label>
                        <input type="number" name="historyLimit" min="1" max="15" value="${p?.historyLimit || 8}"
                            class="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-white">
                    </div>
                </div>
                <div class="grid grid-cols-3 gap-4">
                    <label class="flex items-center gap-2 cursor-pointer text-sm text-slate-300">
                        <input type="checkbox" name="audioEnabled" ${p?.audioEnabled ? 'checked' : ''} class="accent-emerald-500">
                        Áudio (sino + voz)
                    </label>
                    <label class="flex items-center gap-2 cursor-pointer text-sm text-slate-300">
                        <input type="checkbox" name="showTicker" ${p?.showTicker !== false ? 'checked' : ''} class="accent-emerald-500">
                        Ticker inferior
                    </label>
                    <label class="flex items-center gap-2 cursor-pointer text-sm text-slate-300">
                        <input type="checkbox" name="showClock" ${p?.showClock !== false ? 'checked' : ''} class="accent-emerald-500">
                        Relógio
                    </label>
                </div>

                <div>
                    <label class="block text-xs uppercase font-bold text-slate-500 mb-2">Mini-preview</label>
                    <div id="panel-layout-preview" class="border border-slate-700 rounded-lg overflow-hidden bg-slate-950"
                         style="height:240px;"></div>
                </div>

                <div class="flex gap-3 justify-end pt-3 border-t border-slate-800">
                    <button type="button" data-act="cancel-form" class="px-4 py-2 text-slate-400 hover:text-white text-sm">Cancelar</button>
                    <button type="submit" class="bg-emerald-600 hover:bg-emerald-500 text-white font-bold px-5 py-2 rounded-lg text-sm">Salvar</button>
                </div>
            </form>`;

        const select = body.querySelector('#panel-layout-select');
        const previewHost = body.querySelector('#panel-layout-preview');
        const _renderMini = async () => {
            const layoutId = select.value;
            const mockState = {
                currentCall: { name: 'João da Silva', status: 'chamado-medico', calledByRoom: 'Consultório 03', queueTicket: 'A042' },
                history: [
                    { name: 'Maria Souza',  destination: 'Consultório 03', time: '14:21', ticket: 'A041' },
                    { name: 'Carlos Lima',  destination: 'Sala de Triagem', time: '14:18', ticket: 'A040' },
                    { name: 'Ana Pereira',  destination: 'Radiologia',     time: '14:14', ticket: 'A039' },
                ],
                announcement: null,
                waitingCount: 7,
                clock: '14:23',
            };
            previewHost.innerHTML = await renderPreview(layoutId, mockState, {
                instName: 'Demo', locationName: 'Recepção', preview: true, historyLimit: 5,
            });
        };
        select.addEventListener('change', _renderMini);
        _renderMini();

        body.querySelector('#panel-form').addEventListener('submit', async (e) => {
            e.preventDefault();
            const fd = new FormData(e.target);
            const payload = {
                name: (fd.get('name') || '').trim(),
                queueIds: fd.getAll('queueIds'),
                layout: fd.get('layout') || 'model1',
                historyLimit: parseInt(fd.get('historyLimit'), 10) || 8,
                audioEnabled: fd.get('audioEnabled') === 'on',
                showTicker:   fd.get('showTicker')   === 'on',
                showClock:    fd.get('showClock')    === 'on',
                active: true,
            };
            if (!payload.name) { this.toast('Informe o nome do painel.', 'error'); return; }
            try {
                await this._save(payload);
            } catch (err) {
                console.error('[PanelsAdmin] save:', err);
                this.toast('Erro ao salvar painel.', 'error');
            }
        });
    }

    async _showPreview(id) {
        const overlay = document.createElement('div');
        overlay.className = 'fixed inset-0 bg-black/90 flex items-center justify-center p-6';
        overlay.style.zIndex = '1060';
        overlay.innerHTML = `
            <div class="bg-slate-950 rounded-2xl shadow-2xl w-full max-w-6xl h-[85vh] flex flex-col overflow-hidden border border-slate-800">
                <div class="flex items-center justify-between px-5 py-3 border-b border-slate-800 flex-shrink-0">
                    <div class="text-white font-bold text-sm">Pré-visualização ao vivo</div>
                    <button class="text-white/70 hover:text-white" id="prev-close">✕</button>
                </div>
                <div id="preview-host" class="flex-1 overflow-hidden"></div>
            </div>`;
        document.body.appendChild(overlay);
        overlay.querySelector('#prev-close').onclick = () => overlay.remove();
        overlay.addEventListener('click', (e) => { if (e.target === overlay) overlay.remove(); });

        try {
            const [{ SpaSession }, { PanelCore }, { mountPanelView }] = await Promise.all([
                import('../../panel/panelSession.js'),
                import('../../panel/panelCore.js'),
                import('../../panel/panelView.js'),
            ]);
            const session = new SpaSession({ db: this.db, instId: this.instId, panelId: id });
            const { instId, panelConfig, meta } = await session.getConfig();
            const view = await mountPanelView(overlay.querySelector('#preview-host'), { panelConfig, meta });
            const core = new PanelCore({
                db: this.db, instId, panelConfig,
                onUpdate: (s) => view.update(s),
            });
            await core.start();
            overlay.addEventListener('remove', () => { core.stop(); view.destroy(); });
            // cleanup quando o overlay sai
            const _origRemove = overlay.remove.bind(overlay);
            overlay.remove = () => { try { core.stop(); view.destroy(); } catch(_){} _origRemove(); };
            overlay.querySelector('#prev-close').onclick = () => overlay.remove();
        } catch (e) {
            console.error('[PanelsAdmin] preview:', e);
        }
    }
}
