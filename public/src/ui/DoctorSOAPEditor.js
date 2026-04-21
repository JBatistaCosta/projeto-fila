// src/ui/DoctorSOAPEditor.js
// Encapsula um editor Quill 2.0.3 para uso nos campos S/O do módulo médico.
// Reutiliza o padrão de CertificateModal.js (menu @{var}, draft, getBounds).
// Adiciona: /slash snippets, toolbar médica expandida, persistência de seleção.

export class DoctorSOAPEditor {
    /**
     * @param {string} containerId  ID do div que receberá o Quill
     * @param {Object} options
     * @param {string} options.section       'subjective' | 'objective'
     * @param {string} options.placeholder
     * @param {string[]} options.variables   Ex: ['@{nome}', '@{peso}', ...]
     * @param {Object[]} options.snippets    Ex: [{ trigger, name, content }]
     */
    constructor(containerId, options = {}) {
        this.containerId = containerId;
        this.section     = options.section     || 'subjective';
        this.placeholder = options.placeholder || 'Digite aqui...';
        this.variables   = options.variables   || [];
        this.snippets    = options.snippets    || [];

        this.quill      = null;
        this._varMenu   = null;
        this._slashMenu = null;
    }

    // ─────────────────────────────────────────────────────────
    // Inicialização
    // ─────────────────────────────────────────────────────────

    init() {
        const el = document.getElementById(this.containerId);
        if (!el) {
            console.warn(`[DoctorSOAPEditor] Container #${this.containerId} não encontrado`);
            return;
        }
        if (typeof Quill === 'undefined') {
            console.warn('[DoctorSOAPEditor] Quill não disponível');
            return;
        }

        // Limpa instância anterior se o container já tem conteúdo Quill
        const existing = el.querySelector('.ql-editor');
        if (existing) {
            el.innerHTML = '';
        }

        this.quill = new Quill(el, {
            theme: 'snow',
            placeholder: this.placeholder,
            modules: {
                toolbar: [
                    ['bold', 'italic', 'underline', 'strike'],
                    [{ header: [1, 2, 3, false] }],
                    [{ list: 'ordered' }, { list: 'bullet' }],
                    [{ align: [] }],
                    ['clean']
                ]
            }
        });

        // Garante que o wrapper tenha position: relative para menus absolutos
        el.style.position = 'relative';

        if (this.variables.length)  this._setupVariablesMenu();
        this._setupSlashCommands(); // always register — snippets may arrive later via _updateSnippets()
    }

    // ─────────────────────────────────────────────────────────
    // API de conteúdo
    // ─────────────────────────────────────────────────────────

    getHTML() {
        if (!this.quill) return '';
        return this.quill.root.innerHTML;
    }

    setHTML(html) {
        if (!this.quill || !html) return;
        // Usa a API oficial do Quill (dangerouslyPasteHTML) para garantir que
        // o Delta interno seja atualizado. Definir root.innerHTML diretamente
        // deixa o Delta desatualizado: getText()/getLength() retornariam valores
        // do estado anterior até o MutationObserver processar — o que pode
        // não acontecer antes do snapshot de finalização.
        try {
            this.quill.clipboard.dangerouslyPasteHTML(0, html);
        } catch (_) {
            // Fallback seguro: se a API falhar, usa DOM direto
            this.quill.root.innerHTML = html;
        }
        // Move cursor para o fim
        const len = this.quill.getLength();
        this.quill.setSelection(len, 0, 'silent');
    }

    getText() {
        if (!this.quill) return '';
        return this.quill.getText().trim();
    }

    isEmpty() {
        const t = this.getText();
        return !t || t === '\n' || t.trim() === '';
    }

    // ─────────────────────────────────────────────────────────
    // Seleção / Cursor — persistência entre re-renders
    // ─────────────────────────────────────────────────────────

    /** @returns {{ index: number, length: number }} */
    getSelection() {
        if (!this.quill) return { index: 0, length: 0 };
        const sel = this.quill.getSelection();
        return sel ? { index: sel.index, length: sel.length } : { index: 0, length: 0 };
    }

    /**
     * Restaura a posição do cursor.
     * Usa setTimeout para garantir que o DOM já foi atualizado.
     */
    setSelection(index, length = 0) {
        if (!this.quill) return;
        setTimeout(() => {
            try {
                const docLen = this.quill.getLength();
                const safeIdx = Math.min(index, docLen - 1);
                this.quill.setSelection(safeIdx, length, 'silent');
            } catch (_) {}
        }, 50);
    }

    // ─────────────────────────────────────────────────────────
    // Inserir conteúdo (para templates / importação de sinais)
    // ─────────────────────────────────────────────────────────

    /**
     * Insere HTML no final do editor.
     * Se o editor estiver vazio, substitui; caso contrário adiciona após um <br>.
     */
    appendHTML(html) {
        if (!this.quill || !html) return;
        if (this.isEmpty()) {
            this.quill.clipboard.dangerouslyPasteHTML(0, html);
        } else {
            const len = this.quill.getLength();
            this.quill.insertText(len - 1, '\n', 'silent');
            this.quill.clipboard.dangerouslyPasteHTML(this.quill.getLength() - 1, html);
        }
        this.quill.setSelection(this.quill.getLength(), 0);
    }

    /** Substitui todo o conteúdo por HTML. */
    replaceHTML(html) {
        if (!this.quill) return;
        this.quill.clipboard.dangerouslyPasteHTML(0, html);
        this.quill.setSelection(this.quill.getLength(), 0);
    }

    // ─────────────────────────────────────────────────────────
    // Destroy
    // ─────────────────────────────────────────────────────────

    destroy() {
        try { this._varMenu?.remove();   } catch (_) {}
        try { this._slashMenu?.remove(); } catch (_) {}
        this.quill      = null;
        this._varMenu   = null;
        this._slashMenu = null;
    }

    /**
     * Atualiza a lista de snippets ao vivo (chamado por TemplatesAdminModal após salvar).
     * @param {Array<{trigger, name, content}>} snippets
     */
    _updateSnippets(snippets = []) {
        this.snippets = snippets;
    }

    // ─────────────────────────────────────────────────────────
    // Menu @{variáveis} — padrão CertificateModal:462-527
    // ─────────────────────────────────────────────────────────

    _setupVariablesMenu() {
        if (!this.quill) return;
        const vars = this.variables;

        const menu = this._createDropdown('var-menu-' + this.section);
        this._varMenu = menu;

        this.quill.on('text-change', (_delta, _old, source) => {
            if (source !== 'user') return;
            const sel = this.quill.getSelection();
            if (!sel) { this._hideMenu(menu); return; }

            const fullText = this.quill.getText();
            const before   = fullText.substring(0, sel.index);
            const match    = before.match(/@([a-zA-Z0-9_çãáéíóúâêîôû ]*)$/);

            if (match) {
                const search   = match[0].replace('@', '').toLowerCase();
                const filtered = vars.filter(v =>
                    v.replace(/[@{}]/g, '').toLowerCase().includes(search)
                ).slice(0, 10);

                if (filtered.length > 0) {
                    this._positionMenu(menu, sel.index);
                    menu.innerHTML = filtered.map(v => `
                        <div class="p-2.5 hover:bg-blue-50 cursor-pointer border-b last:border-0 flex items-center gap-2" data-val="${v}">
                            <span class="bg-blue-100 text-blue-700 text-[10px] font-bold px-1.5 py-0.5 rounded shrink-0">@</span>
                            <span class="font-medium text-gray-700 text-sm">${v}</span>
                        </div>`).join('');
                    menu.querySelectorAll('[data-val]').forEach(item => {
                        item.onmousedown = (ev) => {
                            ev.preventDefault();
                            const val = item.dataset.val;
                            const start = sel.index - match[0].length;
                            this.quill.deleteText(start, match[0].length);
                            this.quill.insertText(start, val);
                            this.quill.setSelection(start + val.length, 0);
                            this._hideMenu(menu);
                        };
                    });
                } else {
                    this._hideMenu(menu);
                }
            } else {
                this._hideMenu(menu);
            }
        });

        this.quill.root.addEventListener('blur', () => {
            setTimeout(() => this._hideMenu(menu), 200);
        });
    }

    // ─────────────────────────────────────────────────────────
    // Slash Commands (/trigger)
    // ─────────────────────────────────────────────────────────

    _setupSlashCommands() {
        if (!this.quill) return;
        // Always register the listener even if this.snippets is empty at init time.
        // _updateSnippets() populates this.snippets after snippets load from Firestore,
        // so we read this.snippets dynamically inside the handler instead of capturing it.

        const menu = this._createDropdown('slash-menu-' + this.section);
        this._slashMenu = menu;

        this.quill.on('text-change', (_delta, _old, source) => {
            if (source !== 'user') return;
            // Read this.snippets dynamically — it may have been updated via _updateSnippets()
            if (!this.snippets.length) { this._hideMenu(menu); return; }

            const sel = this.quill.getSelection();
            if (!sel) { this._hideMenu(menu); return; }

            const fullText = this.quill.getText();
            const before   = fullText.substring(0, sel.index);
            const match    = before.match(/\/([a-zA-Z0-9]*)$/);

            if (match) {
                const search   = match[1].toLowerCase();
                const filtered = this.snippets.filter(s =>
                    s.trigger.toLowerCase().startsWith(search) ||
                    s.name.toLowerCase().includes(search)
                ).slice(0, 8);

                if (filtered.length > 0) {
                    this._positionMenu(menu, sel.index);
                    menu.innerHTML = filtered.map(s => {
                        const preview = (s.content || '').replace(/<[^>]+>/g, '').substring(0, 60);
                        return `
                        <div class="p-2.5 hover:bg-green-50 cursor-pointer border-b last:border-0"
                             data-trigger="${s.trigger}"
                             data-content="${encodeURIComponent(s.content || s.name)}">
                            <div class="flex items-center gap-2 mb-0.5">
                                <span class="bg-green-100 text-green-700 text-[10px] font-bold px-1.5 py-0.5 rounded font-mono">/${s.trigger}</span>
                                <span class="font-medium text-gray-700 text-xs">${s.name}</span>
                            </div>
                            <div class="text-[10px] text-gray-400 truncate">${preview}…</div>
                        </div>`;
                    }).join('');
                    menu.querySelectorAll('[data-trigger]').forEach(item => {
                        item.onmousedown = (ev) => {
                            ev.preventDefault();
                            const content = decodeURIComponent(item.dataset.content);
                            const start   = sel.index - match[0].length;
                            this.quill.deleteText(start, match[0].length);
                            this.quill.clipboard.dangerouslyPasteHTML(start, content);
                            const newLen = this.quill.getLength();
                            this.quill.setSelection(newLen - 1, 0);
                            this._hideMenu(menu);
                        };
                    });
                } else {
                    this._hideMenu(menu);
                }
            } else {
                this._hideMenu(menu);
            }
        });

        this.quill.root.addEventListener('blur', () => {
            setTimeout(() => this._hideMenu(menu), 200);
        });
    }

    // ─────────────────────────────────────────────────────────
    // Helpers internos
    // ─────────────────────────────────────────────────────────

    _createDropdown(id) {
        // Remove anterior se existir (re-init)
        document.getElementById(id)?.remove();

        const menu = document.createElement('div');
        menu.id        = id;
        menu.className = 'hidden absolute z-[300] bg-white border border-gray-200 rounded-lg shadow-2xl flex-col max-h-64 overflow-y-auto text-sm min-w-[260px]';
        menu.style.cssText = 'position:absolute;';
        document.getElementById(this.containerId)?.appendChild(menu);
        return menu;
    }

    _positionMenu(menu, cursorIndex) {
        try {
            const bounds = this.quill.getBounds(cursorIndex);
            menu.style.left = `${bounds.left}px`;
            menu.style.top  = `${bounds.top + bounds.height + 4}px`;
        } catch (_) {}
        menu.classList.remove('hidden');
        menu.classList.add('flex');
    }

    _hideMenu(menu) {
        if (!menu) return;
        menu.classList.add('hidden');
        menu.classList.remove('flex');
    }
}
