/**
 * SaveTemplateDialog.js
 * Dialog inline para salvar conteúdo de um campo (ou atendimento completo) como modelo.
 * Totalmente auto-contido: cria e remove seu próprio DOM. Sem dependências externas.
 */
export class SaveTemplateDialog {
    /**
     * @param {Object}   opts
     * @param {string|null} opts.section    'subjective'|'objective'|'assessment'|'urgency'|null (atendimento completo)
     * @param {Function} opts.onConfirm     callback(name: string, scope: string)
     */
    constructor({ section = null, onConfirm }) {
        this._section   = section;
        this._onConfirm = onConfirm;
        this._el        = null;
    }

    open() {
        if (this._el) return;

        const LABELS = {
            subjective:  'Subjetivo (Anamnese)',
            objective:   'Objetivo (Exame Físico)',
            assessment:  'Avaliação / Conduta',
            urgency:     'Prescrição de Urgência',
        };
        const sectionLabel = this._section ? (LABELS[this._section] ?? this._section) : 'Atendimento Completo';

        const PLACEHOLDER = {
            subjective: 'Ex: Anamnese de Dor Precordial',
            objective:  'Ex: Exame Físico Normal Adulto',
            assessment: 'Ex: Conduta para HAS Controlada',
            urgency:    'Ex: Kit Analgesia Venosa',
            null:       'Ex: Consulta de Clínica Geral',
        };
        const placeholder = PLACEHOLDER[this._section] ?? 'Nome do modelo';

        this._el = document.createElement('div');
        this._el.id = 'save-template-dialog-overlay';
        this._el.className = 'fixed inset-0 flex items-center justify-center bg-black/60 p-4';
        this._el.style.zIndex = '1050';

        this._el.innerHTML = `
            <div class="bg-slate-900 border border-slate-700 rounded-2xl shadow-2xl w-full max-w-sm p-6 text-white">

                <div class="flex items-center gap-2 mb-1">
                    <svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5 text-indigo-400 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2"
                            d="M8 7H5a2 2 0 00-2 2v9a2 2 0 002 2h14a2 2 0 002-2V9a2 2 0 00-2-2h-3M8 7V5a2 2 0 012-2h4a2 2 0 012 2v2M8 7h8"/>
                    </svg>
                    <h3 class="text-base font-bold">Salvar como Modelo</h3>
                </div>
                <p class="text-slate-400 text-xs mb-5 ml-7">
                    Seção: <span class="text-slate-200 font-semibold">${sectionLabel}</span>
                </p>

                <label class="block text-xs font-semibold text-slate-300 mb-1">Nome do modelo</label>
                <input
                    id="_std-name-input"
                    type="text"
                    maxlength="80"
                    placeholder="${placeholder}"
                    class="w-full bg-slate-800 border border-slate-600 rounded-lg px-3 py-2 text-sm text-white
                           placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500 mb-4 transition"/>

                <label class="block text-xs font-semibold text-slate-300 mb-2">Visibilidade</label>
                <div class="flex gap-2 mb-5">
                    <label class="flex-1 cursor-pointer">
                        <input type="radio" name="_std-scope" value="personal" class="sr-only peer" checked>
                        <div class="text-center text-xs font-bold py-2 rounded-lg border border-slate-600
                                    peer-checked:bg-indigo-600 peer-checked:border-indigo-500 peer-checked:text-white
                                    text-slate-300 hover:bg-slate-700 transition select-none">
                            🟢 Pessoal
                        </div>
                    </label>
                    <label class="flex-1 cursor-pointer">
                        <input type="radio" name="_std-scope" value="clinic" class="sr-only peer">
                        <div class="text-center text-xs font-bold py-2 rounded-lg border border-slate-600
                                    peer-checked:bg-blue-600 peer-checked:border-blue-500 peer-checked:text-white
                                    text-slate-300 hover:bg-slate-700 transition select-none">
                            🔵 Clínica
                        </div>
                    </label>
                </div>

                <div class="flex gap-3 justify-end">
                    <button id="_std-cancel"
                        class="px-4 py-2 text-sm font-semibold rounded-lg border border-slate-600
                               text-slate-300 hover:bg-slate-700 transition">
                        Cancelar
                    </button>
                    <button id="_std-confirm"
                        class="px-5 py-2 text-sm font-bold rounded-lg bg-indigo-600 hover:bg-indigo-500
                               text-white shadow-md transition flex items-center gap-1.5">
                        <svg xmlns="http://www.w3.org/2000/svg" class="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7"/>
                        </svg>
                        Salvar
                    </button>
                </div>
            </div>
        `;

        document.body.appendChild(this._el);

        // Focus automático
        const nameInput = this._el.querySelector('#_std-name-input');
        setTimeout(() => nameInput?.focus(), 30);

        // Eventos
        this._el.querySelector('#_std-confirm').addEventListener('click', () => this._submit());
        this._el.querySelector('#_std-cancel').addEventListener('click',  () => this.close());
        this._el.addEventListener('click', (e) => { if (e.target === this._el) this.close(); });
        nameInput.addEventListener('keydown', (e) => {
            if (e.key === 'Enter')  { e.preventDefault(); this._submit(); }
            if (e.key === 'Escape') { this.close(); }
        });
    }

    _submit() {
        const nameInput = this._el?.querySelector('#_std-name-input');
        const name = nameInput?.value?.trim();
        if (!name) {
            nameInput?.focus();
            nameInput?.classList.add('ring-2', 'ring-red-500', 'border-red-500');
            setTimeout(() => nameInput?.classList.remove('ring-2', 'ring-red-500', 'border-red-500'), 1500);
            return;
        }
        const scope = this._el.querySelector('input[name="_std-scope"]:checked')?.value || 'personal';
        this.close();
        this._onConfirm(name, scope);
    }

    close() {
        this._el?.remove();
        this._el = null;
    }
}
