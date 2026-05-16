// public/src/ui/TestNotesPage.js
// Anotações de teste e logs de erros para uso interno do Super Admin.
// Coleção Firestore: test_notes
// Campos: title, content, created_at, updated_at, created_by, updated_by

import {
    collection, addDoc, updateDoc, deleteDoc, doc,
    getDocs, query, orderBy, limit, startAfter, serverTimestamp,
} from "https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js";
import { db, auth } from '../config/firebase.js';

const PAGE_SIZE   = 10;
const NOTES_COL   = () => collection(db, 'test_notes');

function fmtDate(ts) {
    if (!ts) return '—';
    const d = ts.toDate ? ts.toDate() : new Date(ts);
    return d.toLocaleString('pt-BR', {
        day: '2-digit', month: '2-digit', year: 'numeric',
        hour: '2-digit', minute: '2-digit',
    });
}

export class TestNotesPage {
    constructor(container) {
        this.container   = container;
        this.notes       = [];
        this.cursors     = [null]; // pilha de cursors para paginação bidirecional
        this.hasMore     = false;
        this.loading     = false;
        this.editingId   = null;  // id do doc em edição inline
        this.formOpen    = false; // form de nova anotação visível
    }

    render() {
        this.container.innerHTML = `
            <div class="space-y-6">
                <!-- Cabeçalho -->
                <div class="flex items-center justify-between">
                    <div>
                        <h2 class="text-2xl font-bold text-white flex items-center gap-2">
                            <i data-lucide="notebook-pen" class="w-6 h-6 text-amber-400"></i>
                            Anotações de Teste
                        </h2>
                        <p class="text-slate-400 text-sm mt-0.5">
                            Registre observações, logs de erros e resultados de testes do sistema.
                        </p>
                    </div>
                    <button id="tn-new-btn"
                        class="flex items-center gap-2 px-4 py-2 bg-amber-600 hover:bg-amber-500 text-white text-sm font-bold rounded-lg transition-colors shadow-lg shadow-amber-900/20">
                        <i data-lucide="plus" class="w-4 h-4"></i>
                        <span>Nova Anotação</span>
                    </button>
                </div>

                <!-- Formulário de nova anotação -->
                <div id="tn-new-form" class="hidden bg-slate-900 border border-amber-500/40 rounded-2xl overflow-hidden shadow-xl">
                    <div class="p-4 border-b border-slate-800 flex items-center justify-between bg-amber-500/5">
                        <span class="text-sm font-bold text-amber-400 flex items-center gap-2">
                            <i data-lucide="file-plus" class="w-4 h-4"></i>
                            Nova Anotação
                        </span>
                        <button id="tn-new-cancel"
                            class="text-slate-400 hover:text-white transition-colors">
                            <i data-lucide="x" class="w-4 h-4"></i>
                        </button>
                    </div>
                    <div class="p-4 space-y-3">
                        <input id="tn-new-title" type="text" placeholder="Título (ex: Teste de login — erro 401)"
                            class="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-amber-500 transition-colors" />
                        <textarea id="tn-new-content" rows="5" placeholder="Descreva a observação, erro ou resultado do teste..."
                            class="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-amber-500 transition-colors resize-y font-mono"></textarea>
                        <div class="flex justify-end gap-2">
                            <button id="tn-new-cancel2"
                                class="px-4 py-2 text-sm text-slate-400 hover:text-white transition-colors rounded-lg hover:bg-slate-800">
                                Cancelar
                            </button>
                            <button id="tn-new-save"
                                class="px-4 py-2 text-sm font-bold bg-amber-600 hover:bg-amber-500 text-white rounded-lg transition-colors flex items-center gap-2">
                                <i data-lucide="save" class="w-4 h-4"></i>
                                Salvar
                            </button>
                        </div>
                    </div>
                </div>

                <!-- Lista de anotações -->
                <div id="tn-list" class="space-y-3">
                    <div class="text-center py-12 text-slate-500">
                        <i data-lucide="loader-2" class="w-8 h-8 animate-spin text-amber-500 mx-auto mb-3"></i>
                        Carregando anotações…
                    </div>
                </div>

                <!-- Paginação -->
                <div id="tn-pagination" class="hidden flex items-center justify-between pt-2">
                    <button id="tn-prev"
                        class="flex items-center gap-2 px-4 py-2 text-sm text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg transition-colors border border-slate-700 hover:border-slate-600 disabled:opacity-40 disabled:pointer-events-none">
                        <i data-lucide="chevron-left" class="w-4 h-4"></i>
                        Anterior
                    </button>
                    <span id="tn-page-info" class="text-xs text-slate-500"></span>
                    <button id="tn-next"
                        class="flex items-center gap-2 px-4 py-2 text-sm text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg transition-colors border border-slate-700 hover:border-slate-600 disabled:opacity-40 disabled:pointer-events-none">
                        Próxima
                        <i data-lucide="chevron-right" class="w-4 h-4"></i>
                    </button>
                </div>
            </div>
        `;

        this._bindEvents();
        this._loadPage();
        if (window.lucide) window.lucide.createIcons();
    }

    _bindEvents() {
        // Abrir/fechar form de nova anotação
        this.container.querySelector('#tn-new-btn').addEventListener('click', () => {
            this._toggleNewForm(true);
        });
        ['#tn-new-cancel', '#tn-new-cancel2'].forEach(sel => {
            this.container.querySelector(sel)?.addEventListener('click', () => {
                this._toggleNewForm(false);
            });
        });

        // Salvar nova anotação
        this.container.querySelector('#tn-new-save').addEventListener('click', () => {
            this._saveNew();
        });

        // Paginação
        this.container.querySelector('#tn-prev').addEventListener('click', () => {
            if (this.cursors.length <= 1) return;
            this.cursors.pop();
            this._loadPage();
        });
        this.container.querySelector('#tn-next').addEventListener('click', () => {
            if (!this.hasMore || !this.notes.length) return;
            this.cursors.push(this.notes[this.notes.length - 1]._snap);
            this._loadPage();
        });
    }

    _toggleNewForm(open) {
        this.formOpen = open;
        const form = this.container.querySelector('#tn-new-form');
        form.classList.toggle('hidden', !open);
        if (open) {
            this.container.querySelector('#tn-new-title').focus();
        } else {
            this.container.querySelector('#tn-new-title').value = '';
            this.container.querySelector('#tn-new-content').value = '';
        }
    }

    async _saveNew() {
        const title   = this.container.querySelector('#tn-new-title').value.trim();
        const content = this.container.querySelector('#tn-new-content').value.trim();
        if (!title && !content) return;

        const btn = this.container.querySelector('#tn-new-save');
        btn.disabled = true;
        btn.innerHTML = '<i data-lucide="loader-2" class="w-4 h-4 animate-spin"></i> Salvando…';
        if (window.lucide) window.lucide.createIcons();

        try {
            await addDoc(NOTES_COL(), {
                title:      title || '(sem título)',
                content:    content || '',
                created_at: serverTimestamp(),
                updated_at: serverTimestamp(),
                created_by: auth.currentUser?.email || '?',
                updated_by: auth.currentUser?.email || '?',
            });
            this._toggleNewForm(false);
            this.cursors = [null];
            await this._loadPage();
        } catch (err) {
            console.error('[TestNotesPage] erro ao salvar:', err);
            alert('Erro ao salvar anotação: ' + err.message);
        } finally {
            btn.disabled = false;
            btn.innerHTML = '<i data-lucide="save" class="w-4 h-4"></i> Salvar';
            if (window.lucide) window.lucide.createIcons();
        }
    }

    async _loadPage() {
        if (this.loading) return;
        this.loading = true;

        const listEl = this.container.querySelector('#tn-list');
        listEl.innerHTML = `
            <div class="text-center py-10 text-slate-500">
                <i data-lucide="loader-2" class="w-6 h-6 animate-spin text-amber-500 mx-auto mb-2"></i>
                Carregando…
            </div>`;
        if (window.lucide) window.lucide.createIcons();

        try {
            const cursor      = this.cursors[this.cursors.length - 1];
            const constraints = [orderBy('created_at', 'desc'), limit(PAGE_SIZE + 1)];
            if (cursor) constraints.push(startAfter(cursor));

            const snap = await getDocs(query(NOTES_COL(), ...constraints));
            this.hasMore = snap.size > PAGE_SIZE;
            const docs   = snap.docs.slice(0, PAGE_SIZE);

            this.notes = docs.map(d => ({ id: d.id, _snap: d, ...d.data() }));
            this._renderList();
        } catch (err) {
            console.error('[TestNotesPage] erro ao carregar:', err);
            listEl.innerHTML = `<div class="text-center py-10 text-rose-400">Erro ao carregar anotações: ${err.message}</div>`;
        } finally {
            this.loading = false;
        }
    }

    _renderList() {
        const listEl   = this.container.querySelector('#tn-list');
        const pageInfo = this.container.querySelector('#tn-page-info');
        const paginEl  = this.container.querySelector('#tn-pagination');
        const prevBtn  = this.container.querySelector('#tn-prev');
        const nextBtn  = this.container.querySelector('#tn-next');

        if (!this.notes.length) {
            listEl.innerHTML = `
                <div class="text-center py-16 text-slate-500 flex flex-col items-center gap-3">
                    <i data-lucide="notebook" class="w-10 h-10 text-slate-700"></i>
                    <p>Nenhuma anotação encontrada.</p>
                    <p class="text-xs">Clique em "Nova Anotação" para começar.</p>
                </div>`;
            paginEl.classList.add('hidden');
            if (window.lucide) window.lucide.createIcons();
            return;
        }

        listEl.innerHTML = this.notes.map(note => this._noteCard(note)).join('');

        // Paginação
        const page = this.cursors.length;
        pageInfo.textContent = `Página ${page}`;
        prevBtn.disabled = this.cursors.length <= 1;
        nextBtn.disabled = !this.hasMore;
        paginEl.classList.remove('hidden');

        // Bind botões de cada card
        listEl.querySelectorAll('[data-edit]').forEach(btn => {
            btn.addEventListener('click', () => this._startEdit(btn.dataset.edit));
        });
        listEl.querySelectorAll('[data-delete]').forEach(btn => {
            btn.addEventListener('click', () => this._deleteNote(btn.dataset.delete));
        });
        listEl.querySelectorAll('[data-save-edit]').forEach(btn => {
            btn.addEventListener('click', () => this._saveEdit(btn.dataset.saveEdit));
        });
        listEl.querySelectorAll('[data-cancel-edit]').forEach(btn => {
            btn.addEventListener('click', () => this._cancelEdit());
        });

        if (window.lucide) window.lucide.createIcons();
    }

    _noteCard(note) {
        const isEditing = this.editingId === note.id;
        const editedLine = note.updated_at && note.updated_at !== note.created_at
            ? `<span class="flex items-center gap-1">
                <i data-lucide="pencil" class="w-3 h-3"></i>
                Editado ${fmtDate(note.updated_at)} por ${note.updated_by || '?'}
               </span>`
            : '';

        if (isEditing) {
            return `
                <div class="bg-slate-900 border border-amber-500/60 rounded-xl overflow-hidden shadow-lg" data-note-id="${note.id}">
                    <div class="p-4 border-b border-slate-800 bg-amber-500/5 flex items-center gap-2">
                        <i data-lucide="pencil" class="w-4 h-4 text-amber-400"></i>
                        <span class="text-sm font-bold text-amber-400">Editando anotação</span>
                    </div>
                    <div class="p-4 space-y-3">
                        <input id="tn-edit-title-${note.id}" type="text" value="${this._esc(note.title)}"
                            class="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-amber-500 transition-colors" />
                        <textarea id="tn-edit-content-${note.id}" rows="6"
                            class="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-amber-500 transition-colors resize-y font-mono">${this._esc(note.content)}</textarea>
                        <div class="flex justify-end gap-2">
                            <button data-cancel-edit="${note.id}"
                                class="px-4 py-2 text-sm text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 transition-colors">
                                Cancelar
                            </button>
                            <button data-save-edit="${note.id}"
                                class="px-4 py-2 text-sm font-bold bg-amber-600 hover:bg-amber-500 text-white rounded-lg transition-colors flex items-center gap-2">
                                <i data-lucide="save" class="w-4 h-4"></i>
                                Salvar alterações
                            </button>
                        </div>
                    </div>
                </div>`;
        }

        return `
            <div class="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden hover:border-slate-700 transition-colors" data-note-id="${note.id}">
                <div class="p-4">
                    <div class="flex items-start justify-between gap-3">
                        <div class="min-w-0 flex-1">
                            <h3 class="font-bold text-white text-sm truncate">${this._esc(note.title)}</h3>
                            <p class="text-slate-400 text-sm mt-1 line-clamp-4 whitespace-pre-wrap font-mono leading-relaxed">${this._esc(note.content)}</p>
                        </div>
                        <div class="flex gap-1 shrink-0">
                            <button data-edit="${note.id}" title="Editar"
                                class="p-1.5 text-slate-500 hover:text-amber-400 hover:bg-slate-800 rounded-lg transition-colors">
                                <i data-lucide="pencil" class="w-4 h-4"></i>
                            </button>
                            <button data-delete="${note.id}" title="Excluir"
                                class="p-1.5 text-slate-500 hover:text-rose-400 hover:bg-slate-800 rounded-lg transition-colors">
                                <i data-lucide="trash-2" class="w-4 h-4"></i>
                            </button>
                        </div>
                    </div>
                    <div class="mt-3 pt-3 border-t border-slate-800 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-slate-600">
                        <span class="flex items-center gap-1">
                            <i data-lucide="clock" class="w-3 h-3"></i>
                            Criado ${fmtDate(note.created_at)} por ${note.created_by || '?'}
                        </span>
                        ${editedLine}
                    </div>
                </div>
            </div>`;
    }

    _startEdit(id) {
        this.editingId = id;
        this._renderList();
        const input = this.container.querySelector(`#tn-edit-title-${id}`);
        input?.focus();
        input?.select();
    }

    _cancelEdit() {
        this.editingId = null;
        this._renderList();
    }

    async _saveEdit(id) {
        const title   = this.container.querySelector(`#tn-edit-title-${id}`)?.value.trim();
        const content = this.container.querySelector(`#tn-edit-content-${id}`)?.value.trim();
        if (title == null) return;

        const saveBtn = this.container.querySelector(`[data-save-edit="${id}"]`);
        if (saveBtn) {
            saveBtn.disabled = true;
            saveBtn.innerHTML = '<i data-lucide="loader-2" class="w-4 h-4 animate-spin"></i> Salvando…';
            if (window.lucide) window.lucide.createIcons();
        }

        try {
            await updateDoc(doc(db, 'test_notes', id), {
                title:      title || '(sem título)',
                content:    content || '',
                updated_at: serverTimestamp(),
                updated_by: auth.currentUser?.email || '?',
            });
            // Atualiza localmente para evitar reload completo
            const note = this.notes.find(n => n.id === id);
            if (note) {
                note.title      = title || '(sem título)';
                note.content    = content || '';
                note.updated_by = auth.currentUser?.email || '?';
                note.updated_at = { toDate: () => new Date() };
            }
            this.editingId = null;
            this._renderList();
        } catch (err) {
            console.error('[TestNotesPage] erro ao editar:', err);
            alert('Erro ao salvar: ' + err.message);
            if (saveBtn) {
                saveBtn.disabled = false;
                saveBtn.innerHTML = '<i data-lucide="save" class="w-4 h-4"></i> Salvar alterações';
                if (window.lucide) window.lucide.createIcons();
            }
        }
    }

    async _deleteNote(id) {
        const note = this.notes.find(n => n.id === id);
        const preview = note?.title ? `"${note.title}"` : 'esta anotação';
        if (!confirm(`Excluir ${preview}?\n\nEsta ação não pode ser desfeita.`)) return;

        try {
            await deleteDoc(doc(db, 'test_notes', id));
            this.notes = this.notes.filter(n => n.id !== id);
            if (!this.notes.length && this.cursors.length > 1) {
                this.cursors.pop();
                await this._loadPage();
            } else {
                this._renderList();
            }
        } catch (err) {
            console.error('[TestNotesPage] erro ao excluir:', err);
            alert('Erro ao excluir: ' + err.message);
        }
    }

    _esc(str) {
        if (!str) return '';
        return String(str)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;');
    }
}
