// src/ui/DcbUpdatePage.js
// Página de atualização do DCB (Denominação Comum Brasileira) no Super Admin.
// Suporta upload Excel (.xlsx) e JSON, preview, confirmação e chamada à CF updateDcbData.

import { updateDcbData } from '../services/medicationProfileService.js';
import { HelpPanel } from './HelpPanel.js';

function esc(s) { return String(s ?? '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;'); }

// ─── Normalização de cabeçalhos para detecção de colunas ─────────────────────
function _normHeader(h) { return String(h ?? '').toLowerCase().replace(/[^a-z0-9]/g, ''); }

const CODE_HINTS  = ['codigodcb','codigos','codigo','cod','dcb','code'];
const NAME_HINTS  = ['denominacaocomum','denominacao','substancia','nome','name','substance'];

function _detectColumns(headers) {
    const norm = headers.map(_normHeader);
    const codeIdx = norm.findIndex(h => CODE_HINTS.some(hint => h.includes(hint)));
    const nameIdx = norm.findIndex(h => NAME_HINTS.some(hint => h.includes(hint)));
    return { codeIdx, nameIdx };
}

// ─── Parse Excel via SheetJS (window.XLSX) ────────────────────────────────────
function _parseExcel(file) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = (e) => {
            try {
                if (!window.XLSX) { reject(new Error('SheetJS não carregado. Recarregue a página.')); return; }
                const wb  = window.XLSX.read(e.target.result, { type: 'array' });
                const ws  = wb.Sheets[wb.SheetNames[0]];
                const raw = window.XLSX.utils.sheet_to_json(ws, { header: 1, defval: '' });
                if (!raw.length) { reject(new Error('Planilha vazia.')); return; }
                const headers = raw[0].map(String);
                const rows    = raw.slice(1).filter(r => r.some(c => c !== ''));
                resolve({ headers, rows });
            } catch (err) {
                reject(new Error('Falha ao ler Excel: ' + err.message));
            }
        };
        reader.onerror = () => reject(new Error('Erro ao ler arquivo.'));
        reader.readAsArrayBuffer(file);
    });
}

// ─── Parse JSON ──────────────────────────────────────────────────────────────
function _parseJson(file) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = (e) => {
            try {
                const data = JSON.parse(e.target.result);
                if (!Array.isArray(data)) { reject(new Error('O JSON deve ser um array.')); return; }
                // Aceita { code, name } ou { codigo, denominacao }
                const entries = data.map(item => ({
                    code: String(item.code ?? item.codigo ?? item.dcb_code ?? '').trim(),
                    name: String(item.name ?? item.nome ?? item.denominacao ?? '').trim(),
                })).filter(e => e.code && e.name);
                if (!entries.length) { reject(new Error('Nenhuma entrada válida encontrada no JSON.')); return; }
                resolve(entries);
            } catch (err) {
                reject(new Error('JSON inválido: ' + err.message));
            }
        };
        reader.onerror = () => reject(new Error('Erro ao ler arquivo.'));
        reader.readAsText(file, 'utf-8');
    });
}

// ─────────────────────────────────────────────────────────────────────────────
export class DcbUpdatePage {
    constructor(container) {
        this.container  = container;
        this._file      = null;
        this._fileType  = null; // 'excel' | 'json'
        this._headers   = [];
        this._rows      = [];
        this._codeIdx   = -1;
        this._nameIdx   = -1;
        this._entries   = []; // [{code, name}] prontos para enviar
        this._force     = false;
        this._state     = 'idle'; // 'idle' | 'preview' | 'sending' | 'done' | 'error'
        this._result    = null;
        this._error     = null;
    }

    render() {
        this.container.innerHTML = this._html();
        this._bindEvents();
        if (window.lucide) window.lucide.createIcons();
    }

    _html() {
        return `
        <div class="max-w-3xl mx-auto">
            <!-- Header -->
            <div class="flex items-center justify-between mb-6">
                <div>
                    <h2 class="text-2xl font-bold text-white flex items-center gap-2">
                        <span>📋</span> Atualizar DCB
                    </h2>
                    <p class="text-sm text-slate-400 mt-1">
                        Importe a lista DCB da ANVISA (Excel ou JSON) para atualizar a coleção
                        canônica de substâncias.
                    </p>
                </div>
                <button id="dcb-help-btn"
                        title="Ajuda sobre o DCB"
                        class="w-9 h-9 flex items-center justify-center rounded-full border border-slate-600
                               text-slate-400 hover:text-white hover:border-indigo-500 hover:bg-indigo-950
                               transition-colors text-base font-bold shrink-0">?</button>
            </div>

            <!-- Upload Card -->
            <div class="bg-slate-800/60 border border-slate-700 rounded-xl p-5 mb-4">
                <h3 class="font-semibold text-slate-200 mb-4 flex items-center gap-2">
                    <i data-lucide="upload" class="w-4 h-4 text-indigo-400"></i>
                    1. Selecionar arquivo
                </h3>

                <!-- Drop zone -->
                <label id="dcb-dropzone"
                       class="flex flex-col items-center justify-center gap-3 border-2 border-dashed
                              border-slate-600 rounded-lg p-8 cursor-pointer hover:border-indigo-500
                              hover:bg-indigo-950/20 transition-colors group">
                    <i data-lucide="file-spreadsheet" class="w-8 h-8 text-slate-500 group-hover:text-indigo-400 transition-colors"></i>
                    <div class="text-center">
                        <p class="text-slate-300 text-sm font-medium">Clique ou arraste um arquivo aqui</p>
                        <p class="text-slate-500 text-xs mt-1">Aceita <strong>.xlsx</strong> (Excel) ou <strong>.json</strong></p>
                    </div>
                    <input id="dcb-file-input" type="file" accept=".xlsx,.xls,.json" class="hidden">
                </label>

                <!-- Arquivo selecionado -->
                <div id="dcb-file-info" class="hidden mt-3 flex items-center gap-3 p-3 rounded-lg bg-slate-900 border border-slate-700">
                    <i data-lucide="file-check" class="w-5 h-5 text-emerald-400 shrink-0"></i>
                    <div class="flex-1 min-w-0">
                        <p id="dcb-file-name" class="text-sm text-white font-medium truncate"></p>
                        <p id="dcb-file-meta" class="text-xs text-slate-400 mt-0.5"></p>
                    </div>
                    <button id="dcb-file-clear" class="text-slate-500 hover:text-rose-400 transition-colors shrink-0">
                        <i data-lucide="x" class="w-4 h-4"></i>
                    </button>
                </div>

                <!-- Erro de parse -->
                <p id="dcb-parse-error" class="hidden mt-2 text-xs text-rose-400"></p>
            </div>

            <!-- Mapeamento de colunas (Excel) -->
            <div id="dcb-col-map" class="hidden bg-slate-800/60 border border-slate-700 rounded-xl p-5 mb-4">
                <h3 class="font-semibold text-slate-200 mb-3 flex items-center gap-2">
                    <i data-lucide="columns" class="w-4 h-4 text-indigo-400"></i>
                    2. Mapeamento de colunas
                    <button id="dcb-col-help-btn" title="Ajuda sobre o formato Excel"
                            class="w-5 h-5 flex items-center justify-center rounded-full border border-slate-600
                                   text-slate-500 hover:text-white hover:border-indigo-500 hover:bg-indigo-950
                                   transition-colors text-[10px] font-bold leading-none ml-1">?</button>
                </h3>
                <div class="grid grid-cols-2 gap-4">
                    <div>
                        <label class="block text-xs text-slate-400 mb-1.5 font-medium">Coluna do Código DCB</label>
                        <select id="dcb-col-code" class="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-white text-sm"></select>
                    </div>
                    <div>
                        <label class="block text-xs text-slate-400 mb-1.5 font-medium">Coluna do Nome</label>
                        <select id="dcb-col-name" class="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-white text-sm"></select>
                    </div>
                </div>
                <p id="dcb-col-warning" class="hidden mt-2 text-xs text-amber-400 flex items-center gap-1">
                    <i data-lucide="alert-triangle" class="w-3 h-3 shrink-0"></i>
                    <span></span>
                </p>
                <button id="dcb-btn-apply-cols"
                        class="mt-4 px-4 py-2 rounded-lg bg-indigo-700 hover:bg-indigo-600 text-white text-sm font-medium transition-colors">
                    Aplicar mapeamento
                </button>
            </div>

            <!-- Preview -->
            <div id="dcb-preview-section" class="hidden bg-slate-800/60 border border-slate-700 rounded-xl p-5 mb-4">
                <h3 class="font-semibold text-slate-200 mb-3 flex items-center gap-2">
                    <i data-lucide="table" class="w-4 h-4 text-indigo-400"></i>
                    <span id="dcb-preview-heading">3. Preview</span>
                </h3>

                <!-- Stats -->
                <div id="dcb-preview-stats" class="flex gap-4 mb-4 text-sm"></div>

                <!-- Amostra (primeiras 10 linhas) -->
                <div class="overflow-x-auto rounded-lg border border-slate-700 mb-4">
                    <table class="w-full text-xs text-slate-300">
                        <thead class="bg-slate-800 text-slate-400 uppercase">
                            <tr>
                                <th class="px-3 py-2 text-left w-24">Código</th>
                                <th class="px-3 py-2 text-left">Nome</th>
                            </tr>
                        </thead>
                        <tbody id="dcb-preview-body" class="divide-y divide-slate-700/50"></tbody>
                    </table>
                </div>
                <p id="dcb-preview-more" class="text-xs text-slate-500 italic mb-4"></p>

                <!-- Opções -->
                <div class="flex items-center gap-3 mb-4">
                    <label class="flex items-center gap-2 cursor-pointer select-none">
                        <div class="relative">
                            <input id="dcb-force-chk" type="checkbox" class="sr-only peer">
                            <div class="w-9 h-5 rounded-full bg-slate-700 peer-checked:bg-indigo-600 transition-colors"></div>
                            <div class="absolute top-0.5 left-0.5 w-4 h-4 rounded-full bg-white transition-transform peer-checked:translate-x-4"></div>
                        </div>
                        <span class="text-sm text-slate-300">Forçar sobrescrita (inclusive <code class="text-xs">source: manual</code>)</span>
                    </label>
                </div>

                <!-- Botão confirmar -->
                <button id="dcb-btn-confirm"
                        class="px-5 py-2.5 rounded-lg bg-emerald-700 hover:bg-emerald-600 text-white text-sm font-semibold
                               flex items-center gap-2 transition-colors shadow-lg shadow-emerald-900/30">
                    <i data-lucide="upload-cloud" class="w-4 h-4"></i>
                    Confirmar importação
                </button>
            </div>

            <!-- Progresso / Resultado -->
            <div id="dcb-result-section" class="hidden bg-slate-800/60 border border-slate-700 rounded-xl p-5">
                <div id="dcb-progress" class="hidden flex flex-col items-center gap-3 py-4">
                    <div class="w-6 h-6 border-2 border-indigo-500 border-t-transparent rounded-full animate-spin"></div>
                    <p id="dcb-progress-msg" class="text-sm text-slate-400">Enviando dados…</p>
                </div>
                <div id="dcb-success" class="hidden">
                    <div class="flex items-center gap-2 mb-3">
                        <i data-lucide="check-circle-2" class="w-5 h-5 text-emerald-400 shrink-0"></i>
                        <h3 class="font-semibold text-emerald-300">Importação concluída</h3>
                    </div>
                    <dl id="dcb-result-stats" class="grid grid-cols-2 gap-3 text-sm"></dl>
                    <button id="dcb-btn-reset" class="mt-4 px-4 py-2 rounded-lg bg-slate-700 hover:bg-slate-600 text-white text-sm">
                        Nova importação
                    </button>
                </div>
                <div id="dcb-fail" class="hidden">
                    <div class="flex items-center gap-2 mb-2">
                        <i data-lucide="x-circle" class="w-5 h-5 text-rose-400 shrink-0"></i>
                        <h3 class="font-semibold text-rose-300">Erro na importação</h3>
                    </div>
                    <p id="dcb-fail-msg" class="text-sm text-rose-300/80 whitespace-pre-wrap"></p>
                    <button id="dcb-btn-retry" class="mt-4 px-4 py-2 rounded-lg bg-slate-700 hover:bg-slate-600 text-white text-sm">
                        Tentar novamente
                    </button>
                </div>
            </div>
        </div>
        `;
    }

    _bindEvents() {
        // Help buttons
        document.getElementById('dcb-help-btn')?.addEventListener('click', () => HelpPanel.open('dcb'));
        document.getElementById('dcb-col-help-btn')?.addEventListener('click', () => HelpPanel.open('dcb_excel'));

        // File input
        const fileInput = document.getElementById('dcb-file-input');
        const dropzone  = document.getElementById('dcb-dropzone');

        fileInput.addEventListener('change', () => {
            if (fileInput.files[0]) this._loadFile(fileInput.files[0]);
        });

        // Drag & drop
        dropzone.addEventListener('dragover',  e => { e.preventDefault(); dropzone.classList.add('border-indigo-400'); });
        dropzone.addEventListener('dragleave', () => dropzone.classList.remove('border-indigo-400'));
        dropzone.addEventListener('drop', e => {
            e.preventDefault();
            dropzone.classList.remove('border-indigo-400');
            const f = e.dataTransfer.files[0];
            if (f) this._loadFile(f);
        });

        document.getElementById('dcb-file-clear').addEventListener('click', () => this._clearFile());
        document.getElementById('dcb-btn-apply-cols')?.addEventListener('click', () => this._applyColMapping());
        document.getElementById('dcb-btn-confirm')?.addEventListener('click', () => this._confirm());
        document.getElementById('dcb-btn-reset')?.addEventListener('click', () => this.render());
        document.getElementById('dcb-btn-retry')?.addEventListener('click', () => this.render());
        document.getElementById('dcb-force-chk')?.addEventListener('change', e => {
            this._force = e.target.checked;
        });
    }

    // ── Carregar arquivo ─────────────────────────────────────────────────────
    async _loadFile(file) {
        this._file = file;
        const ext  = file.name.split('.').pop().toLowerCase();
        this._fileType = (ext === 'json') ? 'json' : 'excel';

        document.getElementById('dcb-file-name').textContent  = file.name;
        document.getElementById('dcb-file-meta').textContent  = `${(file.size / 1024).toFixed(1)} KB · ${this._fileType.toUpperCase()}`;
        document.getElementById('dcb-file-info').classList.remove('hidden');
        document.getElementById('dcb-parse-error').classList.add('hidden');
        document.getElementById('dcb-col-map').classList.add('hidden');
        document.getElementById('dcb-preview-section').classList.add('hidden');
        document.getElementById('dcb-result-section').classList.add('hidden');

        if (window.lucide) window.lucide.createIcons();

        try {
            if (this._fileType === 'json') {
                this._entries = await _parseJson(file);
                this._showPreview();
            } else {
                const { headers, rows } = await _parseExcel(file);
                this._headers = headers;
                this._rows    = rows;
                this._showColMapping();
            }
        } catch (err) {
            const errEl = document.getElementById('dcb-parse-error');
            errEl.textContent = err.message;
            errEl.classList.remove('hidden');
        }
    }

    _clearFile() {
        this._file = null;
        this._fileType = null;
        this._headers = [];
        this._rows = [];
        this._entries = [];
        document.getElementById('dcb-file-input').value = '';
        document.getElementById('dcb-file-info').classList.add('hidden');
        document.getElementById('dcb-col-map').classList.add('hidden');
        document.getElementById('dcb-preview-section').classList.add('hidden');
        document.getElementById('dcb-result-section').classList.add('hidden');
        document.getElementById('dcb-parse-error').classList.add('hidden');
    }

    // ── Mapeamento de colunas ─────────────────────────────────────────────────
    _showColMapping() {
        const { codeIdx, nameIdx } = _detectColumns(this._headers);
        this._codeIdx = codeIdx;
        this._nameIdx = nameIdx;

        const section = document.getElementById('dcb-col-map');
        const codeSelect = document.getElementById('dcb-col-code');
        const nameSelect = document.getElementById('dcb-col-name');

        const optionsHtml = this._headers.map((h, i) =>
            `<option value="${i}" ${i === codeIdx ? 'selected' : ''}>${esc(h)}</option>`
        ).join('');
        const optionsHtml2 = this._headers.map((h, i) =>
            `<option value="${i}" ${i === nameIdx ? 'selected' : ''}>${esc(h)}</option>`
        ).join('');

        codeSelect.innerHTML = optionsHtml;
        nameSelect.innerHTML = optionsHtml2;

        const warning = document.getElementById('dcb-col-warning');
        if (codeIdx === -1 || nameIdx === -1) {
            warning.querySelector('span').textContent =
                'Não foi possível detectar as colunas automaticamente. Por favor, selecione manualmente.';
            warning.classList.remove('hidden');
        } else {
            warning.classList.add('hidden');
        }

        section.classList.remove('hidden');
        if (window.lucide) window.lucide.createIcons();
    }

    _applyColMapping() {
        const codeIdx = parseInt(document.getElementById('dcb-col-code').value, 10);
        const nameIdx = parseInt(document.getElementById('dcb-col-name').value, 10);
        this._codeIdx = codeIdx;
        this._nameIdx = nameIdx;

        this._entries = this._rows.map(row => ({
            code: String(row[codeIdx] ?? '').trim(),
            name: String(row[nameIdx] ?? '').trim(),
        })).filter(e => e.code && e.name);

        this._showPreview();
    }

    // ── Preview ───────────────────────────────────────────────────────────────
    _showPreview() {
        const section = document.getElementById('dcb-preview-section');
        const body    = document.getElementById('dcb-preview-body');
        const stats   = document.getElementById('dcb-preview-stats');
        const moreEl  = document.getElementById('dcb-preview-more');

        const sample = this._entries.slice(0, 10);
        body.innerHTML = sample.map(e => `
            <tr class="hover:bg-slate-700/30">
                <td class="px-3 py-2 font-mono text-indigo-300">${esc(e.code)}</td>
                <td class="px-3 py-2">${esc(e.name)}</td>
            </tr>
        `).join('');

        const total = this._entries.length;
        stats.innerHTML = `
            <div class="flex items-center gap-2 px-3 py-2 rounded-lg bg-slate-900 border border-slate-700">
                <i data-lucide="list" class="w-4 h-4 text-indigo-400 shrink-0"></i>
                <span class="text-white font-semibold">${total}</span>
                <span class="text-slate-400">entradas lidas</span>
            </div>
            <div class="flex items-center gap-2 px-3 py-2 rounded-lg bg-slate-900 border border-slate-700">
                <i data-lucide="file" class="w-4 h-4 text-slate-400 shrink-0"></i>
                <span class="text-slate-300">${esc(this._file?.name ?? 'JSON')}</span>
            </div>
        `;

        moreEl.textContent = total > 10 ? `… e mais ${total - 10} entradas` : '';
        section.classList.remove('hidden');
        if (window.lucide) window.lucide.createIcons();
    }

    // ── Confirmação e envio ───────────────────────────────────────────────────
    async _confirm() {
        if (!this._entries.length) return;

        const resultSection = document.getElementById('dcb-result-section');
        const progress      = document.getElementById('dcb-progress');
        const success       = document.getElementById('dcb-success');
        const fail          = document.getElementById('dcb-fail');

        resultSection.classList.remove('hidden');
        progress.classList.remove('hidden');
        success.classList.add('hidden');
        fail.classList.add('hidden');

        document.getElementById('dcb-progress-msg').textContent =
            `Enviando ${this._entries.length} entradas para o Firestore…`;

        document.getElementById('dcb-btn-confirm').disabled = true;
        if (window.lucide) window.lucide.createIcons();

        // Scroll até o result
        resultSection.scrollIntoView({ behavior: 'smooth', block: 'nearest' });

        try {
            const res = await updateDcbData({
                entries: this._entries,
                force:   this._force,
            });

            progress.classList.add('hidden');
            success.classList.remove('hidden');

            const stats = document.getElementById('dcb-result-stats');
            stats.innerHTML = [
                { label: 'Processadas', value: res.processed ?? this._entries.length, color: 'text-white' },
                { label: 'Criadas',     value: res.created   ?? '–', color: 'text-emerald-300' },
                { label: 'Atualizadas', value: res.updated   ?? '–', color: 'text-blue-300' },
                { label: 'Ignoradas',   value: res.skipped   ?? '–', color: 'text-slate-400' },
            ].map(s => `
                <div class="px-3 py-2.5 rounded-lg bg-slate-900 border border-slate-700">
                    <p class="text-xs text-slate-500 uppercase tracking-wider mb-0.5">${s.label}</p>
                    <p class="text-xl font-bold ${s.color}">${s.value}</p>
                </div>
            `).join('');

            if (window.lucide) window.lucide.createIcons();

        } catch (err) {
            progress.classList.add('hidden');
            fail.classList.remove('hidden');
            document.getElementById('dcb-fail-msg').textContent = err.message || String(err);
            document.getElementById('dcb-btn-confirm').disabled = false;
            if (window.lucide) window.lucide.createIcons();
        }
    }
}
