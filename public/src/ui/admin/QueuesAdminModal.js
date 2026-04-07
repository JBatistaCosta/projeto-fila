// src/ui/admin/QueuesAdminModal.js
// CRUD de filas de chamados (institutions/{instId}/queues).

import {
    collection, getDocs, addDoc, updateDoc, deleteDoc, doc, query, where,
    orderBy, serverTimestamp,
} from 'https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js';

// ── Characteristic badges ─────────────────────────────────────────────────────
function _badge(loc) {
    const parts = [];
    if (loc.is_attendance) parts.push('<span class="text-[9px] text-emerald-400 bg-emerald-900/30 px-1 rounded">🩺</span>');
    if (loc.is_bed)        parts.push('<span class="text-[9px] text-pink-400 bg-pink-900/30 px-1 rounded">🛏️</span>');
    if (loc.has_stock)     parts.push('<span class="text-[9px] text-orange-400 bg-orange-900/30 px-1 rounded">💊</span>');
    return parts.join('');
}

export class QueuesAdminModal {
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
        } catch (e) { console.warn('[QueuesAdmin] _loadQueues:', e); this._queues = []; }
    }

    async _loadLocations() {
        try {
            const snap = await getDocs(query(
                collection(this.db, 'hospital_locations'),
                where('institution_id', '==', this.instId),
                orderBy('position')
            ));
            this._locations = snap.docs.map(d => ({ id: d.id, ...d.data() }));
        } catch (e) { console.warn('[QueuesAdmin] _loadLocations:', e); this._locations = []; }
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

    // ── Location tree ─────────────────────────────────────────────────────────

    /**
     * Recursive tree renderer.
     * @param {string|null} parentId
     * @param {'checkbox'|'radio'} mode
     * @param {string} inputName
     * @param {string[]} selectedIds
     * @returns {string} HTML
     */
    _renderLocationTree(parentId, mode, inputName, selectedIds = []) {
        const children = this._locations
            .filter(l => (l.parent_id ?? null) === (parentId ?? null))
            .sort((a, b) => (a.position - b.position) || (a.name || '').localeCompare(b.name || ''));

        return children.map(loc => {
            const hasChildren = this._locations.some(l => l.parent_id === loc.id);
            const isSelected  = selectedIds.includes(loc.id);
            const childHtml   = hasChildren
                ? this._renderLocationTree(loc.id, mode, inputName, selectedIds)
                : '';

            const input = `<input type="${mode}" name="${inputName}" value="${loc.id}"
                ${isSelected ? 'checked' : ''}
                class="${mode === 'checkbox' ? 'accent-emerald-500' : 'accent-indigo-500'} flex-shrink-0">`;

            const toggleBtn = hasChildren
                ? `<button type="button"
                       class="tree-toggle flex-shrink-0 w-5 h-5 flex items-center justify-center text-slate-500 hover:text-slate-300 text-xs rounded hover:bg-slate-700 transition-colors"
                       data-target="tc-${loc.id}">▶</button>`
                : `<span class="flex-shrink-0 w-5"></span>`;

            // Children open by default if any selected descendant
            const hasSelectedDesc = hasChildren && this._locations.some(
                l => l.parent_id === loc.id && selectedIds.includes(l.id)
            );
            const childrenOpen = isSelected || hasSelectedDesc;

            return `
            <div class="tree-node">
                <label class="tree-label flex items-center gap-1.5 px-1 py-1 hover:bg-slate-800/80 rounded cursor-pointer"
                       data-node-id="${loc.id}"
                       data-attendance="${loc.is_attendance ? '1' : '0'}"
                       data-bed="${loc.is_bed ? '1' : '0'}"
                       data-stock="${loc.has_stock ? '1' : '0'}"
                       data-type="${loc.type_code || ''}">
                    ${toggleBtn}
                    ${input}
                    <span class="text-sm text-slate-200 flex-1 leading-tight">${loc.name || loc.id}</span>
                    ${_badge(loc)}
                </label>
                ${hasChildren ? `
                <div class="tree-children ml-5 pl-2 border-l border-slate-700/60 ${childrenOpen ? '' : 'hidden'}"
                     id="tc-${loc.id}">
                    ${childHtml}
                </div>` : ''}
            </div>`;
        }).join('');
    }

    /** Filter bar HTML. treeId is the ID of the tree container div. */
    _filterBarHtml(barId, treeId, defaultFilter = 'is_attendance') {
        const types = [...new Set(this._locations.map(l => l.type_code).filter(Boolean))].sort();
        const pill = (attr, label, color) => {
            const active = defaultFilter === attr;
            const activeClass = active ? `${color} text-white` : 'bg-slate-800 border-slate-700 text-slate-400 hover:text-white';
            return `<button type="button" data-filter-attr="${attr}"
                class="filter-pill px-2 py-0.5 rounded text-[11px] font-semibold border transition-colors ${activeClass}">
                ${label}
            </button>`;
        };
        return `
        <div class="flex flex-wrap gap-1.5 mb-1.5 items-center"
             data-filter-bar="${barId}" data-tree="${treeId}">
            ${pill('is_attendance', '🩺 Atendimento', 'bg-emerald-700 border-emerald-600')}
            ${pill('is_bed',        '🛏️ Leito',       'bg-pink-700 border-pink-600')}
            ${pill('has_stock',     '💊 Farmácia',    'bg-orange-700 border-orange-600')}
            ${pill('all',           'Todos',          'bg-slate-600 border-slate-500')}
            <select data-filter-type
                class="ml-auto bg-slate-800 border border-slate-700 rounded text-[11px] text-slate-300 px-2 py-0.5 focus:outline-none focus:border-indigo-500">
                <option value="">Todos os tipos</option>
                ${types.map(t => `<option value="${t}">${t}</option>`).join('')}
            </select>
        </div>`;
    }

    /** Wire a filter bar. barEl must have data-tree pointing to the tree container's ID. */
    _wireFilterBar(barEl) {
        if (!barEl) return;
        const treeId = barEl.dataset.tree;
        const treeEl = document.getElementById(treeId);
        if (!treeEl) return;

        const applyFilter = (attrKey, typeCode) => {
            // Pass 1: mark each tree-label visible/hidden
            treeEl.querySelectorAll('.tree-label').forEach(lbl => {
                const attrMap = { is_attendance: 'attendance', is_bed: 'bed', has_stock: 'stock' };
                const passAttr = attrKey === 'all' || lbl.dataset[attrMap[attrKey]] === '1';
                const passType = !typeCode || lbl.dataset.type === typeCode;
                lbl.dataset.visible = (passAttr && passType) ? '1' : '0';
            });

            // Pass 2: bottom-up — show node if self visible OR has visible descendants
            const nodes = [...treeEl.querySelectorAll('.tree-node')].reverse();
            nodes.forEach(node => {
                const lbl      = node.querySelector(':scope > .tree-label');
                const childEl  = node.querySelector(':scope > .tree-children');
                const selfVis  = lbl?.dataset.visible === '1';
                const descVis  = childEl && childEl.querySelector('.tree-label[data-visible="1"]');
                const show     = selfVis || descVis;
                if (lbl) lbl.style.display = show ? '' : 'none';
                if (childEl) {
                    if (descVis) {
                        childEl.classList.remove('hidden');
                        const tog = lbl?.querySelector('.tree-toggle');
                        if (tog) tog.textContent = '▼';
                    }
                }
            });
        };

        // Determine initial active filter from pill classes
        let currentAttr = defaultFilter(barEl);
        let currentType = '';
        applyFilter(currentAttr, currentType);

        barEl.addEventListener('click', e => {
            const pill = e.target.closest('[data-filter-attr]');
            if (!pill) return;
            // Update active pill styling
            barEl.querySelectorAll('[data-filter-attr]').forEach(p => {
                p.className = 'filter-pill px-2 py-0.5 rounded text-[11px] font-semibold border transition-colors bg-slate-800 border-slate-700 text-slate-400 hover:text-white';
            });
            const colorMap = {
                is_attendance: 'bg-emerald-700 border-emerald-600 text-white',
                is_bed:        'bg-pink-700 border-pink-600 text-white',
                has_stock:     'bg-orange-700 border-orange-600 text-white',
                all:           'bg-slate-600 border-slate-500 text-white',
            };
            pill.className = `filter-pill px-2 py-0.5 rounded text-[11px] font-semibold border transition-colors ${colorMap[pill.dataset.filterAttr] || colorMap.all}`;
            currentAttr = pill.dataset.filterAttr;
            applyFilter(currentAttr, currentType);
        });

        barEl.querySelector('[data-filter-type]')?.addEventListener('change', e => {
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
        const q        = id ? this._queues.find(x => x.id === id) : null;
        const body     = this.container.querySelector('#queues-body');
        const callerIds = q?.callerLocationIds || [];
        const waitId    = q?.waitingLocationId ? [q.waitingLocationId] : [];

        const noLocs = '<p class="text-xs text-slate-500 px-2 py-3">Nenhuma sala cadastrada — vá em Estrutura Física.</p>';

        body.innerHTML = `
            <form id="queue-form" class="space-y-5 bg-slate-950 p-5 rounded-xl border border-slate-800">
                <h3 class="text-base font-bold text-white mb-2">${id ? 'Editar' : 'Nova'} Fila</h3>

                <!-- Nome -->
                <div>
                    <label class="block text-xs uppercase font-bold text-slate-500 mb-1">Identificação</label>
                    <input type="text" name="name" value="${q?.name || ''}" required
                        class="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-white focus:border-indigo-500 outline-none">
                </div>

                <!-- Espaço de Espera -->
                <div>
                    <label class="block text-xs uppercase font-bold text-slate-500 mb-0.5">Espaço de Espera</label>
                    <p class="text-[10px] text-slate-600 mb-1.5">Onde os pacientes aguardam para ser chamados.</p>
                    ${this._filterBarHtml('waiting-filter', 'waiting-tree', 'all')}
                    <div id="waiting-tree" class="max-h-48 overflow-y-auto bg-slate-900 border border-slate-700 rounded-lg p-2">
                        <label class="tree-label flex items-center gap-1.5 px-1 py-1 hover:bg-slate-800/80 rounded cursor-pointer"
                               data-attendance="0" data-bed="0" data-stock="0" data-type="">
                            <span class="flex-shrink-0 w-5"></span>
                            <input type="radio" name="waitingLocationId" value="" ${!q?.waitingLocationId ? 'checked' : ''} class="accent-indigo-500 flex-shrink-0">
                            <span class="text-sm text-slate-400 italic flex-1">— nenhum —</span>
                        </label>
                        ${this._renderLocationTree(null, 'radio', 'waitingLocationId', waitId) || noLocs}
                    </div>
                </div>

                <!-- Salas chamadoras -->
                <div>
                    <label class="block text-xs uppercase font-bold text-slate-500 mb-0.5">Salas que chamam dessa fila</label>
                    <p class="text-[10px] text-slate-600 mb-1.5">Deixe tudo desmarcado para fila aberta (qualquer sala chama).</p>
                    ${this._filterBarHtml('caller-filter', 'caller-tree', 'is_attendance')}
                    <div id="caller-tree" class="max-h-64 overflow-y-auto bg-slate-900 border border-slate-700 rounded-lg p-2">
                        ${this._renderLocationTree(null, 'checkbox', 'callerLocationIds', callerIds) || noLocs}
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

        // Wire filter bars (no DOM wrapper creation needed — tree IDs are referenced directly)
        this._wireFilterBar(body.querySelector('[data-filter-bar="waiting-filter"]'));
        this._wireFilterBar(body.querySelector('[data-filter-bar="caller-filter"]'));

        // Tree toggle expand/collapse
        body.addEventListener('click', e => {
            const toggle = e.target.closest('.tree-toggle');
            if (!toggle) return;
            e.preventDefault();
            e.stopPropagation();
            const childrenEl = document.getElementById(toggle.dataset.target);
            if (!childrenEl) return;
            const isOpen = !childrenEl.classList.contains('hidden');
            childrenEl.classList.toggle('hidden', isOpen);
            toggle.textContent = isOpen ? '▶' : '▼';
        }, { capture: false });

        body.querySelector('#queue-form').addEventListener('submit', async (e) => {
            e.preventDefault();
            const fd = new FormData(e.target);
            const payload = {
                name:              (fd.get('name') || '').trim(),
                waitingLocationId: fd.get('waitingLocationId') || null,
                callerLocationIds: fd.getAll('callerLocationIds'),
                active:            fd.get('active') === 'on',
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

// Helper: read the active filter attr from a bar element's active pill
function defaultFilter(barEl) {
    const active = barEl.querySelector('.filter-pill.bg-emerald-700, .filter-pill.bg-pink-700, .filter-pill.bg-orange-700, .filter-pill.bg-slate-600');
    return active?.dataset.filterAttr || 'all';
}
