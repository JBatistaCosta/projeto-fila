// src/ui/admin/QueuesAdminModal.js
// CRUD de filas de chamados (institutions/{instId}/queues).
// Cada fila é uma definição lógica usada pelos painéis (PanelCore) para
// filtrar quais chamadas devem ser anunciadas naquele painel.

import {
    collection, getDocs, addDoc, updateDoc, deleteDoc, doc, query, where,
    orderBy, serverTimestamp,
} from 'https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js';

// ── Badge helpers ─────────────────────────────────────────────────────────────
function _badge(loc) {
    const parts = [];
    if (loc.is_attendance) parts.push('<span class="text-[9px] text-emerald-400 bg-emerald-900/30 px-1 rounded">🩺</span>');
    if (loc.is_bed)        parts.push('<span class="text-[9px] text-pink-400 bg-pink-900/30 px-1 rounded">🛏️</span>');
    if (loc.has_stock)     parts.push('<span class="text-[9px] text-orange-400 bg-orange-900/30 px-1 rounded">💊</span>');
    return parts.join(' ');
}

export class QueuesAdminModal {
    /**
     * @param {object} args
     * @param {import('firebase/firestore').Firestore} args.db
     * @param {string} args.instId
     * @param {(msg:string, type?:string)=>void} [args.toast]
     */
    constructor({ db, instId, toast }) {
        this.db = db;
        this.instId = instId;
        this.toast = toast || ((m) => console.log('[QueuesAdmin]', m));
        this.container = null;
        this._queues = [];
        this._locations = [];
        this._editingId = null;
    }

    async open() {
        if (this.container) this.close();
        this._renderShell();
        await Promise.all([this._loadQueues(), this._loadLocations()]);
        this._renderList();
    }

    close() {
        this.container?.remove();
        this.container = null;
    }

    // ── Firestore ───────────────────────────────────────────────────────────
    async _loadQueues() {
        try {
            const snap = await getDocs(collection(this.db, `institutions/${this.instId}/queues`));
            this._queues = snap.docs.map(d => ({ id: d.id, ...d.data() }));
        } catch (e) {
            console.warn('[QueuesAdmin] _loadQueues:', e);
            this._queues = [];
        }
    }

    async _loadLocations() {
        try {
            const snap = await getDocs(query(
                collection(this.db, 'hospital_locations'),
                where('institution_id', '==', this.instId),
                orderBy('position')
            ));
            this._locations = snap.docs.map(d => ({ id: d.id, ...d.data() }));
        } catch (e) {
            console.warn('[QueuesAdmin] _loadLocations:', e);
            this._locations = [];
        }
    }

    async _save(payload) {
        const data = { ...payload, updatedAt: serverTimestamp() };
        if (this._editingId) {
            await updateDoc(doc(this.db, `institutions/${this.instId}/queues`, this._editingId), data);
            this.toast('Fila atualizada.');
        } else {
            data.createdAt = serverTimestamp();
            await addDoc(collection(this.db, `institutions/${this.instId}/queues`), data);
            this.toast('Fila criada.');
        }
        this._editingId = null;
        await this._loadQueues();
        this._renderList();
    }

    async _delete(id) {
        if (!confirm('Excluir esta fila? Painéis vinculados deixarão de mostrar suas chamadas.')) return;
        await deleteDoc(doc(this.db, `institutions/${this.instId}/queues`, id));
        this.toast('Fila excluída.');
        await this._loadQueues();
        this._renderList();
    }

    // ── Location tree ───────────────────────────────────────────────────────

    /**
     * Builds a recursive tree of location nodes as HTML.
     * @param {string|null} parentId
     * @param {'checkbox'|'radio'} mode
     * @param {string} inputName
     * @param {string[]} selectedIds
     */
    _renderLocationTree(parentId, mode, inputName, selectedIds = []) {
        const children = this._locations
            .filter(l => (l.parent_id ?? null) === (parentId ?? null))
            .sort((a, b) => (a.position - b.position) || (a.name || '').localeCompare(b.name || ''));

        if (!children.length) return '';

        return children.map(loc => {
            const hasChildren = this._locations.some(l => l.parent_id === loc.id);
            const isSelected = selectedIds.includes(loc.id);
            const subtreeSelected = hasChildren && this._locations.some(
                l => l.parent_id === loc.id && selectedIds.includes(l.id)
            );
            const childHtml = hasChildren
                ? this._renderLocationTree(loc.id, mode, inputName, selectedIds)
                : '';

            const inputHtml = `<input type="${mode}" name="${inputName}" value="${loc.id}"
                ${isSelected ? 'checked' : ''}
                class="${mode === 'checkbox' ? 'accent-emerald-500' : 'accent-indigo-500'} flex-shrink-0">`;

            const nodeRow = `
            <div class="tree-node" data-node-id="${loc.id}"
                data-attendance="${loc.is_attendance ? '1' : '0'}"
                data-bed="${loc.is_bed ? '1' : '0'}"
                data-stock="${loc.has_stock ? '1' : '0'}"
                data-type="${loc.type_code || ''}">
                <label class="flex items-center gap-2 px-2 py-1 hover:bg-slate-800 rounded cursor-pointer">
                    ${inputHtml}
                    <span class="text-sm text-slate-200 flex-1">${loc.name || loc.id}</span>
                    ${_badge(loc)}
                    ${loc.type_code ? `<span class="text-[9px] text-slate-600 uppercase">${loc.type_code}</span>` : ''}
                </label>
                ${hasChildren ? `
                <details class="ml-5 border-l border-slate-700 pl-2" ${(isSelected || subtreeSelected) ? 'open' : ''}>
                    <summary class="text-[10px] text-slate-600 cursor-pointer select-none list-none hover:text-slate-400 py-0.5">
                        ▶ subitens
                    </summary>
                    ${childHtml}
                </details>` : ''}
            </div>`;

            return nodeRow;
        }).join('');
    }

    /** Filter pill + type select bar */
    _filterBarHtml(filterId, defaultFilter = 'is_attendance') {
        const types = [...new Set(this._locations.map(l => l.type_code).filter(Boolean))].sort();
        return `
        <div class="flex flex-wrap gap-1.5 mb-2 items-center" data-filter-bar="${filterId}">
            <button type="button" data-filter-attr="is_attendance"
                class="filter-pill px-2 py-0.5 rounded text-[11px] font-bold border transition-colors
                       ${defaultFilter === 'is_attendance' ? 'bg-emerald-700 border-emerald-600 text-white' : 'bg-slate-800 border-slate-700 text-slate-400 hover:text-white'}">
                🩺 Atendimento
            </button>
            <button type="button" data-filter-attr="is_bed"
                class="filter-pill px-2 py-0.5 rounded text-[11px] font-bold border transition-colors
                       ${defaultFilter === 'is_bed' ? 'bg-pink-700 border-pink-600 text-white' : 'bg-slate-800 border-slate-700 text-slate-400 hover:text-white'}">
                🛏️ Leito
            </button>
            <button type="button" data-filter-attr="has_stock"
                class="filter-pill px-2 py-0.5 rounded text-[11px] font-bold border transition-colors
                       ${defaultFilter === 'has_stock' ? 'bg-orange-700 border-orange-600 text-white' : 'bg-slate-800 border-slate-700 text-slate-400 hover:text-white'}">
                💊 Farmácia
            </button>
            <button type="button" data-filter-attr="all"
                class="filter-pill px-2 py-0.5 rounded text-[11px] font-bold border transition-colors
                       ${defaultFilter === 'all' ? 'bg-slate-600 border-slate-500 text-white' : 'bg-slate-800 border-slate-700 text-slate-400 hover:text-white'}">
                Todos
            </button>
            <select data-filter-type class="ml-auto bg-slate-800 border border-slate-700 rounded text-[11px] text-slate-300 px-2 py-0.5 focus:outline-none">
                <option value="">Todos os tipos</option>
                ${types.map(t => `<option value="${t}">${t}</option>`).join('')}
            </select>
        </div>`;
    }

    /** Wire filter bar inside a container element */
    _wireFilterBar(containerEl) {
        const bar = containerEl.querySelector('[data-filter-bar]');
        if (!bar) return;

        const applyFilter = (attrKey, typeCode) => {
            containerEl.querySelectorAll('.tree-node').forEach(node => {
                const matchAttr = attrKey === 'all' || node.dataset[attrKey === 'is_attendance' ? 'attendance' : attrKey === 'is_bed' ? 'bed' : 'stock'] === '1';
                const matchType = !typeCode || node.dataset.type === typeCode;
                node.style.display = (matchAttr && matchType) ? '' : 'none';
            });
            // Auto-open details that have visible children; collapse those without
            containerEl.querySelectorAll('details').forEach(det => {
                const hasVisible = [...det.querySelectorAll('.tree-node')].some(n => n.style.display !== 'none');
                if (hasVisible) det.setAttribute('open', '');
                else det.removeAttribute('open');
            });
        };

        let currentAttr = bar.querySelector('.filter-pill.bg-emerald-700, .filter-pill.bg-pink-700, .filter-pill.bg-orange-700, .filter-pill.bg-slate-600')?.dataset.filterAttr || 'all';
        let currentType = '';

        // Initial apply
        applyFilter(currentAttr, currentType);

        bar.addEventListener('click', e => {
            const pill = e.target.closest('[data-filter-attr]');
            if (!pill) return;
            // Update pill styles
            bar.querySelectorAll('[data-filter-attr]').forEach(p => {
                p.className = 'filter-pill px-2 py-0.5 rounded text-[11px] font-bold border transition-colors bg-slate-800 border-slate-700 text-slate-400 hover:text-white';
            });
            const activeClass = {
                is_attendance: 'bg-emerald-700 border-emerald-600 text-white',
                is_bed:        'bg-pink-700 border-pink-600 text-white',
                has_stock:     'bg-orange-700 border-orange-600 text-white',
                all:           'bg-slate-600 border-slate-500 text-white',
            }[pill.dataset.filterAttr] || 'bg-slate-600 border-slate-500 text-white';
            pill.className = `filter-pill px-2 py-0.5 rounded text-[11px] font-bold border transition-colors ${activeClass}`;
            currentAttr = pill.dataset.filterAttr;
            applyFilter(currentAttr, currentType);
        });

        bar.querySelector('[data-filter-type]')?.addEventListener('change', e => {
            currentType = e.target.value;
            applyFilter(currentAttr, currentType);
        });
    }

    // ── UI ──────────────────────────────────────────────────────────────────
    _renderShell() {
        this.container = document.createElement('div');
        this.container.className = 'fixed inset-0 flex items-center justify-center bg-black/60 p-4';
        this.container.style.zIndex = '1050';
        this.container.innerHTML = `
        <div class="bg-slate-900 text-white rounded-2xl shadow-2xl w-full max-w-4xl h-[88vh] flex flex-col overflow-hidden border border-slate-800">
            <div class="flex items-center justify-between px-6 py-4 border-b border-slate-800 bg-gradient-to-r from-indigo-700 to-indigo-800 flex-shrink-0">
                <div class="flex items-center gap-3">
                    <span class="text-2xl">🗂️</span>
                    <div>
                        <h2 class="text-lg font-bold">Gestão de Filas</h2>
                        <p class="text-indigo-200 text-xs">Defina quais salas alimentam cada fila de chamadas</p>
                    </div>
                </div>
                <button data-act="close" class="text-white/70 hover:text-white p-1 rounded-lg hover:bg-white/10">✕</button>
            </div>
            <div class="flex-1 overflow-y-auto p-6 space-y-6" id="queues-body"></div>
            <div class="px-6 py-3 border-t border-slate-800 bg-slate-950 flex justify-end flex-shrink-0">
                <button data-act="new" class="bg-emerald-600 hover:bg-emerald-500 text-white font-bold px-5 py-2 rounded-lg text-sm">+ Nova Fila</button>
            </div>
        </div>`;
        document.body.appendChild(this.container);
        this.container.addEventListener('click', (e) => {
            const act = e.target.closest('[data-act]')?.dataset.act;
            if (act === 'close') this.close();
            if (act === 'new') this._showForm(null);
            if (act === 'edit') this._showForm(e.target.closest('[data-id]').dataset.id);
            if (act === 'delete') this._delete(e.target.closest('[data-id]').dataset.id);
            if (act === 'cancel-form') this._renderList();
        });
    }

    _renderList() {
        const body = this.container.querySelector('#queues-body');
        if (!body) return;
        if (this._queues.length === 0) {
            body.innerHTML = '<p class="text-center text-slate-500 py-12">Nenhuma fila cadastrada. Clique em "+ Nova Fila".</p>';
            return;
        }
        body.innerHTML = `
            <table class="w-full text-left text-sm">
                <thead class="text-xs uppercase tracking-wider text-slate-500 border-b border-slate-800">
                    <tr><th class="py-2">Nome</th><th>Espera</th><th>Salas chamadoras</th><th>Status</th><th></th></tr>
                </thead>
                <tbody class="divide-y divide-slate-800">
                ${this._queues.map(q => {
                    const wait = this._locations.find(l => l.id === q.waitingLocationId)?.name || '—';
                    const callers = (q.callerLocationIds || [])
                        .map(id => this._locations.find(l => l.id === id)?.name || id.slice(0,6))
                        .join(', ') || '<span class="text-slate-600 italic">—</span>';
                    return `<tr class="hover:bg-slate-800/50">
                        <td class="py-3 font-bold">${q.name || '—'}</td>
                        <td class="text-slate-300">${wait}</td>
                        <td class="text-slate-400 text-xs">${callers}</td>
                        <td>${q.active === false ? '<span class="text-slate-500 text-xs">inativa</span>' : '<span class="text-emerald-400 text-xs">● ativa</span>'}</td>
                        <td class="text-right">
                            <button data-act="edit" data-id="${q.id}" class="text-indigo-400 hover:text-indigo-300 text-xs px-2">Editar</button>
                            <button data-act="delete" data-id="${q.id}" class="text-red-400 hover:text-red-300 text-xs px-2">Excluir</button>
                        </td>
                    </tr>`;
                }).join('')}
                </tbody>
            </table>`;
    }

    _showForm(id) {
        this._editingId = id;
        const q = id ? this._queues.find(x => x.id === id) : null;
        const body = this.container.querySelector('#queues-body');
        const callerIds = q?.callerLocationIds || [];
        const waitId = q?.waitingLocationId ? [q.waitingLocationId] : [];

        body.innerHTML = `
            <form id="queue-form" class="space-y-5 bg-slate-950 p-5 rounded-xl border border-slate-800">
                <h3 class="text-base font-bold text-white mb-2">${id ? 'Editar' : 'Nova'} Fila</h3>

                <!-- Nome -->
                <div>
                    <label class="block text-xs uppercase font-bold text-slate-500 mb-1">Identificação</label>
                    <input type="text" name="name" value="${q?.name || ''}" required
                        class="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-white">
                </div>

                <!-- Espaço de Espera (radio tree) -->
                <div>
                    <label class="block text-xs uppercase font-bold text-slate-500 mb-1">Espaço de Espera</label>
                    <p class="text-[10px] text-slate-600 mb-1">Onde os pacientes aguardam para ser chamados.</p>
                    ${this._filterBarHtml('waiting-filter', 'all')}
                    <div id="waiting-tree" class="max-h-48 overflow-y-auto bg-slate-900 border border-slate-700 rounded-lg p-2">
                        <label class="flex items-center gap-2 px-2 py-1 hover:bg-slate-800 rounded cursor-pointer mb-1">
                            <input type="radio" name="waitingLocationId" value="" ${!q?.waitingLocationId ? 'checked' : ''} class="accent-indigo-500">
                            <span class="text-sm text-slate-400 italic">— nenhum —</span>
                        </label>
                        ${this._renderLocationTree(null, 'radio', 'waitingLocationId', waitId)}
                    </div>
                </div>

                <!-- Salas chamadoras (checkbox tree) -->
                <div>
                    <label class="block text-xs uppercase font-bold text-slate-500 mb-1">Salas que chamam dessa fila</label>
                    <p class="text-[10px] text-slate-600 mb-1">Apenas chamadas originadas nessas salas serão anunciadas. Deixe tudo desmarcado para fila aberta (qualquer sala).</p>
                    ${this._filterBarHtml('caller-filter', 'is_attendance')}
                    <div id="caller-tree" class="max-h-64 overflow-y-auto bg-slate-900 border border-slate-700 rounded-lg p-2">
                        ${this._renderLocationTree(null, 'checkbox', 'callerLocationIds', callerIds)
                          || '<p class="text-xs text-slate-500 px-2 py-3">Nenhuma sala cadastrada — vá em Estrutura Física.</p>'}
                    </div>
                </div>

                <!-- Ativa -->
                <div>
                    <label class="flex items-center gap-2 cursor-pointer">
                        <input type="checkbox" name="active" ${q?.active !== false ? 'checked' : ''} class="accent-emerald-500">
                        <span class="text-sm text-slate-300">Fila ativa</span>
                    </label>
                </div>

                <div class="flex gap-3 justify-end pt-3 border-t border-slate-800">
                    <button type="button" data-act="cancel-form" class="px-4 py-2 text-slate-400 hover:text-white text-sm">Cancelar</button>
                    <button type="submit" class="bg-emerald-600 hover:bg-emerald-500 text-white font-bold px-5 py-2 rounded-lg text-sm">Salvar</button>
                </div>
            </form>`;

        // Wire filter bars
        const waitingTreeEl = body.querySelector('#waiting-tree');
        const callerTreeEl  = body.querySelector('#caller-tree');
        const waitingBar    = body.querySelector('[data-filter-bar="waiting-filter"]');
        const callerBar     = body.querySelector('[data-filter-bar="caller-filter"]');

        // Wrap trees in a div that includes the filter bar so _wireFilterBar scopes correctly
        if (waitingBar && waitingTreeEl) {
            const wrapper = document.createElement('div');
            waitingBar.parentNode.insertBefore(wrapper, waitingBar);
            wrapper.appendChild(waitingBar);
            wrapper.appendChild(waitingTreeEl);
            this._wireFilterBar(wrapper);
        }
        if (callerBar && callerTreeEl) {
            const wrapper = document.createElement('div');
            callerBar.parentNode.insertBefore(wrapper, callerBar);
            wrapper.appendChild(callerBar);
            wrapper.appendChild(callerTreeEl);
            this._wireFilterBar(wrapper);
        }

        body.querySelector('#queue-form').addEventListener('submit', async (e) => {
            e.preventDefault();
            const fd = new FormData(e.target);
            const payload = {
                name: (fd.get('name') || '').trim(),
                waitingLocationId: fd.get('waitingLocationId') || null,
                callerLocationIds: fd.getAll('callerLocationIds'),
                active: fd.get('active') === 'on',
            };
            if (!payload.name) { this.toast('Informe o nome da fila.', 'error'); return; }
            try {
                await this._save(payload);
            } catch (err) {
                console.error('[QueuesAdmin] save:', err);
                this.toast('Erro ao salvar fila.', 'error');
            }
        });
    }
}
