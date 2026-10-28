// src/ui/HospitalPrescriptionView.js
// View module for hospital prescriptions — Contextual Interface Edition v2
// Features: Sequential numbers, reorder arrows, edit/delete, drag & drop, contextual hover

import { PrintUtils } from './PrintUtils.js';

export const HospitalPrescriptionView = {

    // ── Category Definitions ──────────────────────────────────────────
    CATEGORIES: [
        { id: 'diet', label: 'Dieta', icon: '🍽️', color: 'amber', simple: true },
        { id: 'hydration', label: 'Hidratação', icon: '💧', color: 'sky', simple: false },
        { id: 'fixed_meds', label: 'Medicação de Uso Fixo', icon: '💊', color: 'emerald', simple: false },
        { id: 'sos_acm', label: 'Medicação SOS / ACM', icon: '⚡', color: 'rose', simple: false },
        { id: 'profilaxia', label: 'Profilaxia', icon: '🛡️', color: 'indigo', simple: false },
        { id: 'care', label: 'Cuidados de Enfermagem', icon: '🩺', color: 'slate', simple: true },
    ],

    VIAS: ['EV', 'IM', 'VO', 'SC', 'SL', 'Inalatória', 'Tópica', 'Retal', 'Nasal', 'Ocular', 'Sonda'],

    FREQS: [
        { value: 'continua', label: 'Contínua (BIC/BI)' },
        { value: 'dose-unica', label: 'Dose Única' },
        { value: 'sos', label: 'SOS (Se necessário)' },
        { value: '4/4h', label: 'De 4 em 4 horas' },
        { value: '6/6h', label: 'De 6 em 6 horas' },
        { value: '8/8h', label: 'De 8 em 8 horas' },
        { value: '12/12h', label: 'De 12 em 12 horas' },
        { value: '24/24h', label: 'De 24 em 24 horas' },
        { value: 'custom', label: 'Outro (especificar)' }
    ],

    // Color config centralized
    COLOR_MAP: {
        amber: { bg: 'bg-amber-50', border: 'border-amber-200', badge: 'bg-amber-100 text-amber-700', hoverTrigger: 'hover:bg-amber-100 hover:border-amber-300 hover:text-amber-700' },
        sky: { bg: 'bg-sky-50', border: 'border-sky-200', badge: 'bg-sky-100 text-sky-700', hoverTrigger: 'hover:bg-sky-100 hover:border-sky-300 hover:text-sky-700' },
        emerald: { bg: 'bg-emerald-50', border: 'border-emerald-200', badge: 'bg-emerald-100 text-emerald-700', hoverTrigger: 'hover:bg-emerald-100 hover:border-emerald-300 hover:text-emerald-700' },
        rose: { bg: 'bg-rose-50', border: 'border-rose-200', badge: 'bg-rose-100 text-rose-700', hoverTrigger: 'hover:bg-rose-100 hover:border-rose-300 hover:text-rose-700' },
        indigo: { bg: 'bg-blue-50', border: 'border-blue-200', badge: 'bg-blue-100 text-blue-700', hoverTrigger: 'hover:bg-blue-100 hover:border-blue-300 hover:text-blue-700' },
        slate: { bg: 'bg-slate-50', border: 'border-slate-200', badge: 'bg-slate-200 text-slate-600', hoverTrigger: 'hover:bg-slate-100 hover:border-slate-300 hover:text-slate-600' },
    },

    // ── Main Modal HTML ───────────────────────────────────────────────
    getModalHTML(patient, ageDisplay) {
        const categoriesHTML = this.CATEGORIES.map(cat => this.renderCategoryGroup(cat)).join('');

        return `
        <div id="hosp-presc-modal-overlay" class="fixed inset-0 bg-slate-900/40 flex justify-center items-center z-50 backdrop-blur-sm p-4" style="font-family:'Inter',system-ui,sans-serif">
            <div class="bg-white w-full max-w-4xl h-[95vh] rounded-2xl shadow-2xl flex flex-col border border-slate-200 overflow-hidden">

                <!-- ─── HEADER ─── -->
                <div class="flex-none flex justify-between items-center px-6 py-4 border-b border-slate-100 bg-white">
                    <div class="flex items-center gap-3">
                        <div class="w-9 h-9 rounded-lg bg-emerald-600 text-white flex items-center justify-center text-lg shadow-sm">📋</div>
                        <div>
                            <h2 class="text-base font-bold text-slate-800 leading-tight">Prescrição Hospitalar</h2>
                            <p class="text-[10px] text-slate-400 font-semibold uppercase tracking-widest">Interface Contextual</p>
                        </div>
                    </div>
                    <button id="btn-close-hosp-presc" class="w-8 h-8 flex items-center justify-center rounded-lg text-slate-400 hover:bg-red-50 hover:text-red-500 transition text-xl leading-none">&times;</button>
                </div>

                <!-- ─── PATIENT BAR ─── -->
                <div class="flex-none bg-slate-50 border-b border-slate-100 px-6 py-3">
                    <div class="flex items-center justify-between flex-wrap gap-3">
                        <div class="flex items-center gap-4 text-sm">
                            <span class="font-bold text-slate-700">${patient.name || '---'}</span>
                            <span class="text-slate-400">${ageDisplay || '-'}</span>
                            <span class="text-slate-300">|</span>
                            <span class="text-slate-500 text-xs">Leito: <input type="text" id="hosp-presc-bed" value="${patient.bed || ''}" class="w-20 font-bold text-slate-700 bg-transparent border-b border-dashed border-slate-300 focus:border-emerald-500 outline-none px-1 text-sm" placeholder="---"></span>
                        </div>
                        <div class="flex items-center gap-3 text-xs">
                            <span class="text-slate-400 font-semibold">Peso:</span>
                            <input type="number" id="hosp-presc-weight" value="${patient.weight || ''}" step="0.1" class="w-16 text-right font-bold text-slate-700 bg-transparent border-b border-dashed border-slate-300 focus:border-emerald-500 outline-none text-sm" placeholder="--">
                            <span class="text-slate-400">kg</span>
                            <span class="text-slate-400 font-semibold">Altura:</span>
                            <input type="number" id="hosp-presc-height" value="${patient.height || ''}" step="1" class="w-14 text-right font-bold text-slate-700 bg-transparent border-b border-dashed border-slate-300 focus:border-emerald-500 outline-none text-sm" placeholder="--">
                            <span class="text-slate-400">cm</span>
                            <button type="button" id="btn-hosp-recalc" title="Refaz as doses por kg e por m² dos itens com o peso e a altura atuais" class="px-2.5 py-1 rounded-lg border border-emerald-300 text-emerald-700 bg-white hover:bg-emerald-50 font-bold text-[11px]">↻ Recalcular doses</button>
                            <button type="button" id="btn-hosp-clear" title="Tira todos os itens da prescrição que ainda não foi finalizada (mantém os dados do paciente)" class="px-2.5 py-1 rounded-lg border border-red-300 text-red-600 bg-white hover:bg-red-50 font-bold text-[11px]">🗑 Limpar prescrição</button>
                            <span class="text-slate-200">|</span>
                            <span id="hosp-presc-total-count" class="bg-emerald-100 text-emerald-700 px-3 py-1 rounded-full font-black text-[11px]">0 itens</span>
                        </div>
                    </div>
                </div>

                <!-- ─── BODY: Category Cards ─── -->
                <div class="flex-grow overflow-y-auto p-6 space-y-3" id="hosp-presc-body" style="scrollbar-width:thin;scrollbar-color:#e2e8f0 transparent">
                    ${categoriesHTML}

                    <!-- General Instructions -->
                    <div class="mt-6 pt-4 border-t border-slate-100">
                        <label class="text-[10px] font-bold text-slate-400 uppercase tracking-widest block mb-2">Orientações Gerais à Enfermagem</label>
                        <textarea id="hosp-presc-instructions" rows="2" class="w-full text-sm border border-slate-200 rounded-lg px-4 py-3 focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-400 outline-none resize-none bg-white placeholder:text-slate-300" placeholder="Monitorar sinais vitais, avisar se PA > 160mmHg..."></textarea>
                    </div>
                </div>

                <!-- ─── FOOTER ─── -->
                <div class="flex-none bg-white px-6 py-4 border-t border-slate-100 flex justify-between items-center">
                    <button id="btn-cancel-hosp-presc" class="px-5 py-2.5 text-slate-500 hover:text-slate-700 hover:bg-slate-100 rounded-lg font-semibold text-xs uppercase tracking-wider transition">Descartar</button>
                    <div class="flex gap-3">
                        <button id="btn-save-hosp-presc" class="px-6 py-2.5 bg-slate-800 text-white font-bold rounded-lg hover:bg-slate-900 transition text-xs uppercase tracking-wider shadow-sm active:scale-[0.97]">
                            Salvar
                        </button>
                        <button id="btn-save-print-hosp-presc" class="px-6 py-2.5 bg-emerald-600 text-white font-bold rounded-lg hover:bg-emerald-700 transition text-xs uppercase tracking-wider shadow-md shadow-emerald-600/20 flex items-center gap-2 active:scale-[0.97]">
                            <span>🖨️</span> Salvar & Imprimir
                        </button>
                    </div>
                </div>
            </div>
        </div>`;
    },

    // ── Render a single Category Group (accordion card) ───────────────
    renderCategoryGroup(cat) {
        const c = this.COLOR_MAP[cat.color] || this.COLOR_MAP.slate;

        return `
        <details class="group rounded-xl border ${c.border} overflow-hidden" data-category="${cat.id}" open>
            <summary class="list-none cursor-pointer flex items-center justify-between px-5 py-3.5 ${c.bg} hover:brightness-[0.97] transition-all select-none">
                <div class="flex items-center gap-3">
                    <span class="text-lg">${cat.icon}</span>
                    <span class="text-sm font-bold text-slate-700">${cat.label}</span>
                    <span id="count-${cat.id}" class="text-[10px] font-black px-2.5 py-0.5 rounded-full ${c.badge}">0</span>
                </div>
                <svg class="w-4 h-4 text-slate-400 transition-transform group-open:rotate-180" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 9l-7 7-7-7"/></svg>
            </summary>

            <div class="bg-white border-t ${c.border}">
                <!-- Item List -->
                <div id="list-${cat.id}">
                    <!-- Items rendered here by refreshList -->
                </div>

                <!-- Insert Trigger / Form Area -->
                <div id="form-area-${cat.id}" class="p-3">
                    <button type="button" onclick="window.__hospShowForm('${cat.id}')"
                        id="trigger-${cat.id}"
                        class="w-full py-2.5 border-2 border-dashed border-slate-200 rounded-lg text-xs font-bold text-slate-400 ${c.hoverTrigger} transition-all flex items-center justify-center gap-2">
                        <span class="text-base leading-none">+</span> ADICIONAR ITEM
                    </button>
                    <div id="insert-form-${cat.id}" class="hidden">
                        <!-- Inline form injected here -->
                    </div>
                </div>
            </div>
        </details>`;
    },

    // ── Inline Insert Form HTML (category-specific fields) ────────────
    getInsertFormHTML(categoryId, editItem = null) {
        const cat = this.CATEGORIES.find(c => c.id === categoryId);
        if (!cat) return '';
        const isSimple = cat.simple;
        const isEdit = !!editItem;
        const c = this.COLOR_MAP[cat.color] || this.COLOR_MAP.slate;

        const viasOptions = this.VIAS.map(v => `<option value="${v}" ${editItem?.via === v ? 'selected' : ''}>${v}</option>`).join('');
        const freqsOptions = this.FREQS.map(f => `<option value="${f.value}" ${editItem?.frequency === f.value || editItem?.frequency === (({ 'continua': 'Contínua', 'dose-unica': 'Dose Única', 'sos': 'SOS' })[f.value] || f.value) ? 'selected' : ''}>${f.label}</option>`).join('');

        const confirmFn = isEdit
            ? `window.__hospConfirmEdit('${categoryId}')`
            : `window.__hospConfirmAdd('${categoryId}')`;
        const cancelFn = `window.__hospHideForm('${categoryId}')`;

        return `
        <div class="mt-3 bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3 animate-slide-down">
            <div class="flex items-center justify-between mb-1">
                <span class="text-[10px] font-black text-slate-400 uppercase tracking-widest">${cat.icon} ${isEdit ? 'Editar' : 'Novo'} — ${cat.label}</span>
                <button type="button" onclick="${cancelFn}" class="text-slate-400 hover:text-red-500 text-lg leading-none transition">&times;</button>
            </div>

            <div class="relative">
                <label class="text-[10px] font-bold text-slate-500 uppercase block mb-1">Descrição *</label>
                <div class="relative">
                    <input type="text" id="field-name-${categoryId}" value="${editItem?.name || ''}" autocomplete="off" class="w-full text-sm border border-slate-200 rounded-lg px-3 py-2.5 bg-white focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-400 outline-none placeholder:text-slate-300 transition-shadow" placeholder="${isSimple ? 'Ex: Dieta branda, Medir PA 6/6h...' : 'Nome comercial, substância, EAN ou Reg. ANVISA…'}">
                    <div id="search-results-${categoryId}" class="absolute z-50 w-full mt-1 bg-white border border-slate-200 rounded-lg shadow-xl max-h-64 overflow-y-auto hidden"></div>
                </div>
                ${!isSimple && isEdit && editItem?.is_special_request ? `<p class="text-[10px] text-amber-600 font-bold mt-1 flex items-center gap-1"><i data-lucide="alert-triangle" class="w-3 h-3"></i> Insumo Não-Padronizado (Especial)</p>` : ''}
                <input type="hidden" id="field-special-${categoryId}" value="${editItem?.is_special_request ? 'true' : 'false'}">
            </div>

            ${!isSimple ? `
            <div class="grid grid-cols-2 gap-3">
                <div>
                    <label class="text-[10px] font-bold text-slate-500 uppercase block mb-1">Dose / Volume *</label>
                    <input type="text" id="field-dose-${categoryId}" value="${editItem?.dose || ''}" class="w-full text-sm border border-slate-200 rounded-lg px-3 py-2.5 bg-white focus:ring-2 focus:ring-emerald-500/20 outline-none placeholder:text-slate-300" placeholder="1g, 500ml...">
                </div>
                <div>
                    <label class="text-[10px] font-bold text-slate-500 uppercase block mb-1">Via</label>
                    <select id="field-via-${categoryId}" class="w-full text-sm border border-slate-200 rounded-lg px-3 py-2.5 bg-white focus:ring-2 focus:ring-emerald-500/20 outline-none">
                        <option value="">—</option>
                        ${viasOptions}
                    </select>
                </div>
            </div>
            <div>
                <label class="text-[10px] font-bold text-slate-500 uppercase block mb-1">Frequência</label>
                <select id="field-freq-${categoryId}" class="w-full text-sm border border-slate-200 rounded-lg px-3 py-2.5 bg-white focus:ring-2 focus:ring-emerald-500/20 outline-none">
                    <option value="">—</option>
                    ${freqsOptions}
                </select>
            </div>
            <div class="grid grid-cols-2 gap-3">
                <div>
                    <label class="text-[10px] font-bold text-slate-500 uppercase block mb-1">Diluente</label>
                    <input type="text" id="field-diluent-${categoryId}" value="${editItem?.diluent || ''}" class="w-full text-sm border border-slate-200 rounded-lg px-3 py-2.5 bg-white outline-none placeholder:text-slate-300" placeholder="Opcional">
                </div>
                <div>
                    <label class="text-[10px] font-bold text-slate-500 uppercase block mb-1">Velocidade</label>
                    <input type="text" id="field-speed-${categoryId}" value="${editItem?.speed || ''}" class="w-full text-sm border border-slate-200 rounded-lg px-3 py-2.5 bg-white outline-none placeholder:text-slate-300" placeholder="GTS/min...">
                </div>
            </div>
            ` : ''}

            <div>
                <label class="text-[10px] font-bold text-slate-500 uppercase block mb-1">Observação</label>
                <input type="text" id="field-obs-${categoryId}" value="${editItem?.observation || ''}" class="w-full text-sm border border-slate-200 rounded-lg px-3 py-2.5 bg-white outline-none placeholder:text-slate-300" placeholder="Instruções adicionais...">
            </div>

            <div class="flex gap-2 pt-1">
                <button type="button" onclick="${cancelFn}" class="flex-1 py-2.5 border border-slate-200 rounded-lg text-xs font-bold text-slate-500 hover:bg-slate-100 transition">
                    Cancelar
                </button>
                <button type="button" onclick="${confirmFn}" class="flex-1 py-2.5 bg-emerald-500 text-white rounded-lg text-xs font-bold hover:bg-emerald-600 transition shadow-sm shadow-emerald-500/20 flex items-center justify-center gap-1.5">
                    <span class="text-sm leading-none">✓</span> ${isEdit ? 'Atualizar' : 'Confirmar'}
                </button>
            </div>
        </div>

        <style>
            @keyframes slide-down { from { opacity:0; transform:translateY(-8px); } to { opacity:1; transform:translateY(0); } }
            .animate-slide-down { animation: slide-down 0.2s ease-out; }
        </style>`;
    },

    // ── Render a single item row with sequential number ───────────────
    renderItemRow(item, globalIndex, sequentialNumber) {
        const viaBadge = item.via
            ? `<span class="text-[10px] font-bold bg-emerald-100 text-emerald-700 px-2 py-0.5 rounded">${item.via}</span>`
            : '';
        const doseBadge = item.dose
            ? `<span class="text-[10px] font-bold bg-white border border-slate-200 text-slate-600 px-2 py-0.5 rounded">${item.dose}</span>`
            : '';
        const freqBadge = item.frequency
            ? `<span class="text-[10px] text-slate-500">⏰ ${item.frequency}</span>`
            : '';

        return `
        <div class="flex items-center gap-3 px-5 py-3 bg-white hover:bg-slate-50 transition-colors group border-b border-slate-50 cursor-grab"
             draggable="true"
             data-global-index="${globalIndex}"
             data-category="${item.category}"
             ondragstart="window.__hospDragStart(event, ${globalIndex})"
             ondragover="window.__hospDragOver(event)"
             ondrop="window.__hospDrop(event, ${globalIndex})">

            <!-- Seq Number -->
            <span class="w-6 h-6 rounded-full bg-slate-100 text-slate-500 text-[10px] font-black flex items-center justify-center shrink-0 group-hover:bg-slate-200 transition">${sequentialNumber}</span>

            <!-- Drag Handle -->
            <span class="text-slate-300 group-hover:text-slate-400 cursor-grab shrink-0 text-xs select-none" title="Arrastar">⠿</span>

            <!-- Content -->
            <div class="flex-1 min-w-0">
                <div class="flex items-center gap-2 flex-wrap">
                    <span class="text-sm font-semibold text-slate-700">${item.name}</span>
                    ${doseBadge} ${viaBadge} ${freqBadge}
                </div>
                ${item.observation ? `<div class="text-[10px] text-slate-400 italic mt-0.5">📝 ${item.observation}</div>` : ''}
                ${item.diluent ? `<div class="text-[10px] text-slate-400 mt-0.5">Diluente: ${item.diluent}${item.speed ? ' · Vel: ' + item.speed : ''}</div>` : ''}
            </div>

            <!-- Reorder Arrows -->
            <div class="flex flex-col gap-0.5 shrink-0 opacity-0 group-hover:opacity-100 transition">
                <button onclick="window.__hospMoveItem(${globalIndex}, -1)" class="w-5 h-5 flex items-center justify-center rounded text-slate-400 hover:text-sky-600 hover:bg-sky-50 text-[10px] transition" title="Mover acima">▲</button>
                <button onclick="window.__hospMoveItem(${globalIndex}, 1)" class="w-5 h-5 flex items-center justify-center rounded text-slate-400 hover:text-sky-600 hover:bg-sky-50 text-[10px] transition" title="Mover abaixo">▼</button>
            </div>

            <!-- Action Buttons -->
            <div class="flex gap-1 shrink-0 opacity-0 group-hover:opacity-100 transition">
                <button onclick="window.__hospEditItem(${globalIndex})" class="px-2 py-1 rounded text-[10px] font-bold text-amber-600 hover:bg-amber-50 border border-transparent hover:border-amber-200 transition" title="Editar">✏️</button>
                <button onclick="window.__hospRemoveItem(${globalIndex})" class="px-2 py-1 rounded text-[10px] font-bold text-red-500 hover:bg-red-50 border border-transparent hover:border-red-200 transition" title="Excluir">🗑️</button>
            </div>
        </div>`;
    },

    // ── Compact list for the doctor tab ────────────────────────────────
    getListHTML(prescriptions) {
        if (!prescriptions || prescriptions.length === 0) {
            return `<div class="p-6 text-center border-2 border-dashed border-slate-300 rounded-lg text-slate-400 bg-slate-50">
                <div class="text-3xl mb-2 opacity-50">💉</div>
                <p class="text-sm">Nenhuma prescrição hospitalar.</p>
            </div>`;
        }

        return prescriptions.map((presc, pi) => {
            const items = presc.items || [];
            const summary = items.slice(0, 3).map(it => `${it.name}${it.dose ? ' ' + it.dose : ''}`).join(', ');
            const extra = items.length > 3 ? ` +${items.length - 3}` : '';
            const date = presc.createdAt ? new Date(presc.createdAt).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '';

            const pharmacyStatusBadge = {
                pendente_validacao: `<span class="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-700 border border-amber-300" title="Aguardando validação farmacêutica">⏳ Farmácia</span>`,
                validada:           `<span class="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 border border-emerald-200" title="Validada pelo farmacêutico">✓ Validada</span>`,
                dispensada:         `<span class="text-[10px] font-bold px-2 py-0.5 rounded-full bg-blue-100 text-blue-700 border border-blue-200">📦 Dispensada</span>`,
                suspensa:           `<span class="text-[10px] font-bold px-2 py-0.5 rounded-full bg-red-100 text-red-700 border border-red-200">⛔ Suspensa</span>`,
            }[presc.pharmacy_status] || '';

            return `
                <div class="bg-white border border-slate-200 rounded-lg shadow-sm overflow-hidden mb-2 group hover:shadow-md transition">
                    <div class="p-4 flex items-start justify-between gap-3">
                        <div class="flex-1 min-w-0">
                            <div class="flex items-center gap-2 flex-wrap mb-1">
                                <span class="text-xs bg-emerald-600 text-white px-3 py-1 rounded-full font-bold">#${pi + 1}</span>
                                <span class="text-xs text-slate-500">${items.length} item${items.length !== 1 ? 'ns' : ''}</span>
                                ${date ? `<span class="text-xs text-slate-400">${date}</span>` : ''}
                                ${pharmacyStatusBadge}
                            </div>
                            <div class="text-sm text-slate-700 truncate">💊 ${summary}${extra}</div>
                            ${presc.instructions ? `<div class="text-xs text-slate-500 mt-1 truncate">📋 ${presc.instructions}</div>` : ''}
                        </div>
                        <div class="flex items-center gap-1 shrink-0">
                            <button data-action="print-hosp-presc" data-presc-index="${pi}" title="Imprimir" class="py-2 px-3 bg-blue-50 text-blue-600 rounded-lg hover:bg-blue-100 text-xs font-semibold transition border border-blue-200">🖨️</button>
                            <button data-action="edit-hosp-presc" data-presc-index="${pi}" title="Editar" class="py-2 px-3 bg-amber-50 text-amber-700 rounded-lg hover:bg-amber-100 text-xs font-semibold transition border border-amber-200">✏️</button>
                            <button data-action="delete-hosp-presc" data-presc-index="${pi}" title="Excluir" class="py-2 px-3 bg-red-50 text-red-500 rounded-lg hover:bg-red-100 text-xs font-semibold transition border border-red-200">🗑️</button>
                        </div>
                    </div>
                </div>`;
        }).join('');
    },

    // ── Print HTML (A4 portrait) ──────────────────────────────────────────────────
    getPrintHTML(prescription, config, authUser) {
        const now = new Date();
        const TZ = 'America/Sao_Paulo';
        const dateString = now.toLocaleDateString('pt-BR', { timeZone: TZ, day: '2-digit', month: 'long', year: 'numeric' });
        const timeString = now.toLocaleTimeString('pt-BR', { timeZone: TZ, hour: '2-digit', minute: '2-digit' });

        const { doctorName, councilDisplay, doctorCRM, localSettings } = PrintUtils.resolveDoctorInfo(authUser);
        const inst = config || {};
        const patient = prescription.patient || {};
        const items = prescription.items || [];

        const itemsHtml = items.map((it, i) => `
            <tr class="${i % 2 === 0 ? '' : 'stripe'}">
                <td class="td-num">${i + 1}</td>
                <td class="td-med"><strong>${it.name}</strong>${it.diluent ? `<div style="font-size:7.5pt;color:#6b7280">${it.diluent}${it.speed ? ' · ' + it.speed : ''}</div>` : ''}</td>
                <td class="td-dose">${it.dose || ''}</td>
                <td class="td-via"><span class="via-badge">${it.via || ''}</span></td>
                <td class="td-freq">${it.frequency || ''}</td>
                <td class="td-obs">${it.observation || ''}</td>
            </tr>`).join('');

        return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
    <meta charset="UTF-8">
    <title>Prescrição Hospitalar - ${patient.name || ''}</title>
    <style>
        ${PrintUtils.getSharedPrintStyles()}
        .doc-title { font-size:12pt; font-weight:700; text-transform:uppercase; border-left:5px solid #059669; padding-left:10px; margin:8px 0; color:#059669; }
        .info-box { border:1px solid #d1d5db; border-radius:5px; padding:7px 10px; margin-bottom:8px; font-size:9pt; background:#f9fafb; }
        .info-box div { margin-bottom:3px; } .label { font-weight:700; color:#1f2937; }
        table { width:100%; border-collapse:collapse; margin-bottom:10px; font-size:8.5pt; }
        th { background:#059669; color:#fff; padding:6px 5px; text-align:left; font-weight:700; text-transform:uppercase; letter-spacing:.3px; border:1px solid #047857; }
        td { padding:5px 4px; border-bottom:1px solid #e5e7eb; vertical-align:top; }
        .stripe { background:#f0fdf4; } .td-num { width:22px; text-align:center; font-weight:600; color:#6b7280; }
        .td-med { width:28%; } .td-dose { width:12%; } .td-via { width:10%; text-align:center; } .td-freq { width:14%; }
        .td-obs { font-size:8pt; color:#6b7280; font-style:italic; }
        .via-badge { background:#d1fae5; color:#065f46; padding:2px 5px; border-radius:3px; font-weight:600; font-size:7.5pt; }
        .instructions-box { background:#fef3c7; border:1px solid #fcd34d; border-radius:5px; padding:8px; margin-bottom:10px; font-size:9pt; }
        .instructions-label { font-weight:700; color:#92400e; font-size:8pt; text-transform:uppercase; margin-bottom:3px; }
    </style>
</head>
<body>
    <div class="sheet">
        ${PrintUtils.getSharedHeader(inst)}
        <div class="doc-title">PRESCRIÇÃO HOSPITALAR</div>
        ${PrintUtils.getDoctorBlock(localSettings, inst, authUser)}
        <div class="info-box">
            <div style="margin-bottom:3px;"><span class="label">Paciente:</span> ${patient.name || '___'}</div>
            <div style="margin-bottom:3px;">
                <span class="label">Nascimento:</span> ${PrintUtils.formatBirthdate(patient.birthdate)} ${patient.age ? `(${patient.age})` : ''}
                ${patient.gender ? ` &nbsp;|&nbsp; <span class="label">Sexo:</span> ${patient.gender}` : ''}
                ${patient.cpf ? ` &nbsp;|&nbsp; <span class="label">CPF:</span> ${patient.cpf}` : ''}
                ${patient.cns ? ` &nbsp;|&nbsp; <span class="label">CNS:</span> ${patient.cns}` : ''}
            </div>
            ${patient.address ? `<div style="margin-bottom:3px;"><span class="label">Endereço:</span> ${patient.address}</div>` : ''}
            <div><span class="label">Peso:</span> ${prescription.weight || '-'} kg | <span class="label">Leito:</span> ${prescription.bed || '-'} | <span class="label">Data:</span> ${dateString}</div>
        </div>
        <table><thead><tr><th>#</th><th>Medicamento</th><th>Dose</th><th>Via</th><th>Frequência</th><th>Observação</th></tr></thead><tbody>${itemsHtml}</tbody></table>
        ${prescription.instructions ? `<div class="instructions-box"><div class="instructions-label">⚠️ Instruções ao Enfermeiro</div><div>${prescription.instructions}</div></div>` : ''}
        ${PrintUtils.getSignatureArea(`Dr(a). ${doctorName} — ${councilDisplay} ${doctorCRM}`, inst.cidade, inst.uf, dateString)}
        ${PrintUtils.getSystemFooter(doctorName, dateString, timeString)}
    </div>
</body>
</html>`;
    }
};