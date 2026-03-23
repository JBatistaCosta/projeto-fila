// src/ui/templates/billing.js
// Módulo de Faturamento — Ambulatorial (PA), Internamento (Futuro), Relatórios

export function billing(patients, userId, state) {
    const config = state?.config || {};
    const institutionName = config.nomeInstituicao || 'Instituição';
    const billingData = state?.billingData || { records: [], stats: { total: 0, bpai: 0, pending: 0, value: 0 } };
    const records = billingData.records || [];
    const stats = billingData.stats || {};
    const isLoading = billingData.isLoading || false;
    const selectedIdx = billingData.selectedIndex ?? -1;
    const selectedRecord = selectedIdx >= 0 ? records[selectedIdx] : null;

    const MonthNames = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];

    // Build professional card for selected record
    const detailPanel = selectedRecord ? buildDetailPanel(selectedRecord, selectedIdx) : '';

    return `
    <div class="max-w-7xl mx-auto">
        <!-- LGPD Privacy Badge (if active) -->
        ${state?.strictAnonymization ? `
        <div class="bg-blue-50 border-l-4 border-blue-500 p-4 mb-6 rounded-r-lg">
            <p class="text-sm font-bold text-blue-700 flex items-center gap-2">
                <span class="text-lg">🛡️</span>
                Modo de Privacidade Ativo (LGPD) — Dados sensíveis estão mascarados
            </p>
        </div>
        ` : ''}

        <!-- Header -->
        <div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6">
            <div>
                <h2 class="text-2xl font-black text-slate-800 flex items-center gap-2">
                    <span class="text-2xl">💰</span> Faturamento SUS
                </h2>
                <p class="text-sm text-slate-500 mt-1">Gestão de produção ambulatorial e relatórios — <strong>${institutionName}</strong></p>
            </div>
            <div class="flex items-center gap-2">
                <div class="bg-emerald-50 text-emerald-700 text-xs font-bold px-3 py-1.5 rounded-lg border border-emerald-200 flex items-center gap-1.5">
                    <span class="w-2 h-2 bg-emerald-500 rounded-full animate-pulse"></span>
                    Competência: ${String(new Date().getMonth() + 1).padStart(2, '0')}/${new Date().getFullYear()}
                </div>
                ${stats.pending > 0 ? `
                <div class="bg-red-50 text-red-700 text-xs font-bold px-3 py-1.5 rounded-lg border border-red-200 flex items-center gap-1.5">
                    <span>⚠️</span> ${stats.pending} pendência${stats.pending > 1 ? 's' : ''}
                </div>` : ''}
            </div>
        </div>

        <!-- Tab Navigation -->
        <div class="bg-white rounded-xl shadow-sm border border-slate-100 overflow-hidden">
            <div class="flex border-b border-slate-100">
                <button onclick="window.switchBillingTab('dashboard')" id="billing-tab-dashboard"
                    class="billing-tab flex-1 px-4 py-3 text-sm font-bold text-center transition-all border-b-2 border-transparent text-slate-400 hover:text-slate-600 hover:bg-slate-50">
                    <span class="hidden sm:inline">📊 </span>Dashboard
                </button>
                <button onclick="window.switchBillingTab('ambulatorial')" id="billing-tab-ambulatorial"
                    class="billing-tab flex-1 px-4 py-3 text-sm font-bold text-center transition-all border-b-2 border-indigo-500 text-indigo-600 bg-indigo-50/50">
                    <span class="hidden sm:inline">🏥 </span>Ambulatorial (PA)
                </button>
                <button onclick="window.switchBillingTab('internamento')" id="billing-tab-internamento"
                    class="billing-tab flex-1 px-4 py-3 text-sm font-bold text-center transition-all border-b-2 border-transparent text-slate-400 hover:text-slate-600 hover:bg-slate-50">
                    <span class="hidden sm:inline">🛏️ </span>Internamento
                </button>
                <button onclick="window.switchBillingTab('relatorios')" id="billing-tab-relatorios"
                    class="billing-tab flex-1 px-4 py-3 text-sm font-bold text-center transition-all border-b-2 border-transparent text-slate-400 hover:text-slate-600 hover:bg-slate-50">
                    <span class="hidden sm:inline">📑 </span>Relatórios
                </button>
            </div>

            <!-- Tab Content: Dashboard -->
            <div id="billing-content-dashboard" class="billing-content p-6 hidden">
                <div id="billing-dashboard-container"></div>
            </div>

            <!-- Tab Content: Ambulatorial -->
            <div id="billing-content-ambulatorial" class="billing-content p-6">
                <!-- KPI Cards -->
                <div class="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
                    <div class="bg-gradient-to-br from-indigo-50 to-indigo-100/50 rounded-xl p-4 border border-indigo-200/50">
                        <div class="flex items-center gap-3">
                            <div class="w-10 h-10 bg-indigo-500 rounded-lg flex items-center justify-center text-white text-lg shadow-md shadow-indigo-500/20">📋</div>
                            <div>
                                <p class="text-[10px] font-bold text-indigo-400 uppercase tracking-wider">Atendimentos</p>
                                <p class="text-2xl font-black text-indigo-700">${stats.total || 0}</p>
                            </div>
                        </div>
                    </div>
                    <div class="bg-gradient-to-br from-emerald-50 to-emerald-100/50 rounded-xl p-4 border border-emerald-200/50">
                        <div class="flex items-center gap-3">
                            <div class="w-10 h-10 bg-emerald-500 rounded-lg flex items-center justify-center text-white text-lg shadow-md shadow-emerald-500/20">📄</div>
                            <div>
                                <p class="text-[10px] font-bold text-emerald-400 uppercase tracking-wider">BPA-i Completos</p>
                                <p class="text-2xl font-black text-emerald-700">${stats.bpai || 0}</p>
                            </div>
                        </div>
                    </div>
                    <div class="bg-gradient-to-br from-red-50 to-red-100/50 rounded-xl p-4 border border-red-200/50">
                        <div class="flex items-center gap-3">
                            <div class="w-10 h-10 bg-red-500 rounded-lg flex items-center justify-center text-white text-lg shadow-md shadow-red-500/20">⚠️</div>
                            <div>
                                <p class="text-[10px] font-bold text-red-400 uppercase tracking-wider">Pendentes</p>
                                <p class="text-2xl font-black text-red-700">${stats.pending || 0}</p>
                            </div>
                        </div>
                    </div>
                    <div class="bg-gradient-to-br from-amber-50 to-amber-100/50 rounded-xl p-4 border border-amber-200/50">
                        <div class="flex items-center gap-3">
                            <div class="w-10 h-10 bg-amber-500 rounded-lg flex items-center justify-center text-white text-lg shadow-md shadow-amber-500/20">💰</div>
                            <div>
                                <p class="text-[10px] font-bold text-amber-400 uppercase tracking-wider">Valor</p>
                                <p class="text-2xl font-black text-amber-700">R$ ${(stats.value || 0).toFixed(2).replace('.', ',')}</p>
                            </div>
                        </div>
                    </div>
                </div>

                <!-- Filtros -->
                <div class="bg-slate-50 rounded-xl p-4 border border-slate-100 mb-6">
                    <div class="flex flex-col sm:flex-row gap-3 items-end">
                        <div class="flex-1">
                            <label class="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">Competência</label>
                            <div class="flex gap-2">
                                <select id="billing-filter-month" class="flex-1 rounded-lg border-slate-200 p-2 text-sm focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-400">
                                    ${[...Array(12)].map((_, i) => `<option value="${i + 1}" ${i + 1 === new Date().getMonth() + 1 ? 'selected' : ''}>${String(i + 1).padStart(2, '0')} - ${MonthNames[i]}</option>`).join('')}
                                </select>
                                <input type="number" id="billing-filter-year" value="${new Date().getFullYear()}" min="2020" max="2050" class="w-24 rounded-lg border-slate-200 p-2 text-sm focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-400">
                            </div>
                        </div>
                        <div class="flex-1">
                            <label class="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">Status</label>
                            <select id="billing-filter-status" class="w-full rounded-lg border-slate-200 p-2 text-sm focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-400">
                                <option value="">Todos</option>
                                <option value="complete">✅ Codificado</option>
                                <option value="pending">⚠️ Pendente</option>
                            </select>
                        </div>
                        <button onclick="window.loadBillingData()" class="bg-indigo-600 hover:bg-indigo-700 text-white px-5 py-2 rounded-lg text-sm font-bold transition shadow-sm flex items-center gap-2 whitespace-nowrap">
                            🔍 Consultar
                        </button>
                    </div>
                </div>

                <!-- Main content grid: Table + Detail Panel -->
                <div class="flex gap-6">
                    <!-- Left: Table -->
                    <div class="flex-1 min-w-0">
                        <div class="bg-white rounded-xl border border-slate-100 overflow-hidden">
                            <div class="p-4 border-b border-slate-100 flex items-center justify-between">
                                <h3 class="text-sm font-bold text-slate-700 uppercase tracking-wider flex items-center gap-2">
                                    📋 Prontuários
                                    ${records.length > 0 ? `<span class="text-xs font-normal text-slate-400">(${records.length})</span>` : ''}
                                </h3>
                                <div class="flex gap-2">
                                    <button onclick="window.exportBillingCSV()" class="text-xs font-bold text-slate-500 hover:text-slate-600 bg-slate-50 hover:bg-slate-100 px-3 py-1.5 rounded-lg transition" ${records.length === 0 ? 'disabled' : ''}>📥 CSV</button>
                                    <button onclick="window.exportBillingBPA()" class="text-xs font-bold text-indigo-600 hover:text-indigo-700 bg-indigo-50 hover:bg-indigo-100 px-3 py-1.5 rounded-lg transition" ${records.length === 0 ? 'disabled' : ''}>📑 BPA</button>
                                </div>
                            </div>
                            <div class="overflow-x-auto">
                                <table class="w-full text-left">
                                    <thead>
                                        <tr class="bg-slate-50 text-[10px] uppercase tracking-wider text-slate-500 font-bold">
                                            <th class="p-3 w-8"></th>
                                            <th class="p-3">Data</th>
                                            <th class="p-3">Paciente</th>
                                            <th class="p-3">CID</th>
                                            <th class="p-3">Procedimento</th>
                                            <th class="p-3 text-center w-10">🔗</th>
                                        </tr>
                                    </thead>
                                    <tbody id="billing-ambulatorial-table" class="divide-y divide-slate-50 text-sm">
                                        ${isLoading ? `
                                        <tr><td colspan="6" class="p-8 text-center text-slate-400">
                                            <div class="flex flex-col items-center gap-2">
                                                <div class="w-8 h-8 border-4 border-indigo-200 border-t-indigo-600 rounded-full animate-spin"></div>
                                                <span>Consultando prontuários...</span>
                                            </div>
                                        </td></tr>` : records.length === 0 ? `
                                        <tr><td colspan="6" class="p-8 text-center text-slate-400">
                                            <div class="flex flex-col items-center gap-2">
                                                <span class="text-3xl">📭</span>
                                                <span>Nenhum atendimento nesta competência.</span>
                                                <span class="text-xs text-slate-300">Clique em "Consultar" para buscar prontuários finalizados.</span>
                                            </div>
                                        </td></tr>` : records.map((r, idx) => {
        const hasCid = !!(r.cid || r.cid10 || r.diagnostico_cid);
        const hasProc = !!(r.procedimento_sigtap || r.procedure_code);
        const isPending = !hasCid || !hasProc;
        const cidDisplay = r.cid || r.cid10 || r.diagnostico_cid || '';
        const procDisplay = r.procedimento_sigtap || r.procedure_code || '';
        const finishDate = r.finishTimestamp
            ? (r.finishTimestamp.seconds ? new Date(r.finishTimestamp.seconds * 1000) : new Date(r.finishTimestamp))
            : null;
        const dateStr = finishDate ? finishDate.toLocaleDateString('pt-BR') : '—';
        const isSelected = idx === selectedIdx;

        return `
                                        <tr class="cursor-pointer transition-colors ${isSelected ? 'bg-indigo-50 ring-1 ring-indigo-200' : isPending ? 'bg-red-50/30 hover:bg-slate-50/80' : 'hover:bg-slate-50/80'}"
                                            onclick="window.openBillingDetail(${idx})">
                                            <td class="p-3 text-center">
                                                ${isPending
                ? '<span class="inline-flex w-5 h-5 items-center justify-center bg-red-100 text-red-600 rounded-full text-[10px]" title="Pendente">⚠️</span>'
                : '<span class="inline-flex w-5 h-5 items-center justify-center bg-emerald-100 text-emerald-600 rounded-full text-[10px]" title="OK">✓</span>'}
                                            </td>
                                            <td class="p-3 text-xs text-slate-600">${dateStr}</td>
                                            <td class="p-3">
                                                <div class="font-semibold text-slate-800 text-xs">${state?.strictAnonymization ? window.maskSensitiveData(r.name, 'name') : (r.name || '—')}</div>
                                                <div class="text-[9px] text-slate-400">${state?.strictAnonymization ? window.maskSensitiveData(r.cpf, 'cpf') : (r.cpf || r.visitId || '')}</div>
                                            </td>
                                            <td class="p-3">
                                                ${hasCid
                ? `<span class="text-[10px] font-mono bg-blue-50 text-blue-700 px-1.5 py-0.5 rounded border border-blue-200">${cidDisplay}</span>`
                : `<span class="text-[10px] text-red-400">—</span>`}
                                            </td>
                                            <td class="p-3">
                                                ${hasProc
                ? `<span class="text-[10px] font-mono bg-emerald-50 text-emerald-700 px-1.5 py-0.5 rounded border border-emerald-200">${procDisplay}</span>`
                : `<span class="text-[10px] text-red-400">—</span>`}
                                            </td>
                                            <td class="p-3 text-center">
                                                <button class="text-indigo-500 hover:text-indigo-700 transition" title="Vincular cobrança">
                                                    <svg class="w-4 h-4 inline" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13.828 10.172a4 4 0 00-5.656 0l-4 4a4 4 0 105.656 5.656l1.102-1.101m-.758-4.899a4 4 0 005.656 0l4-4a4 4 0 00-5.656-5.656l-1.1 1.1"/></svg>
                                                </button>
                                            </td>
                                        </tr>`;
    }).join('')}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    </div>

                    <!-- Right: Detail / Linkage Panel -->
                    ${detailPanel}
                </div>
            </div>

            <!-- Tab Content: Internamento -->
            <div id="billing-content-internamento" class="billing-content p-6 hidden">
                ${(() => {
            const intData = state?.billingIntData || { records: [], stats: {}, isLoading: false };
            const intRecords = intData.records || [];
            const intStats = intData.stats || {};
            const intLoading = intData.isLoading || false;
            const intSelectedIdx = intData.selectedIndex ?? -1;

            return `
                <!-- KPI Cards -->
                <div class="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
                    <div class="bg-gradient-to-br from-violet-50 to-violet-100/50 rounded-xl p-4 border border-violet-200/50">
                        <div class="flex items-center gap-3">
                            <div class="w-10 h-10 bg-violet-500 rounded-lg flex items-center justify-center text-white text-lg shadow-md shadow-violet-500/20">🛏️</div>
                            <div>
                                <p class="text-[10px] font-bold text-violet-400 uppercase tracking-wider">Internamentos</p>
                                <p class="text-2xl font-black text-violet-700">${intStats.total || 0}</p>
                            </div>
                        </div>
                    </div>
                    <div class="bg-gradient-to-br from-emerald-50 to-emerald-100/50 rounded-xl p-4 border border-emerald-200/50">
                        <div class="flex items-center gap-3">
                            <div class="w-10 h-10 bg-emerald-500 rounded-lg flex items-center justify-center text-white text-lg shadow-md shadow-emerald-500/20">✅</div>
                            <div>
                                <p class="text-[10px] font-bold text-emerald-400 uppercase tracking-wider">Faturados</p>
                                <p class="text-2xl font-black text-emerald-700">${intStats.billed || 0}</p>
                            </div>
                        </div>
                    </div>
                    <div class="bg-gradient-to-br from-red-50 to-red-100/50 rounded-xl p-4 border border-red-200/50">
                        <div class="flex items-center gap-3">
                            <div class="w-10 h-10 bg-red-500 rounded-lg flex items-center justify-center text-white text-lg shadow-md shadow-red-500/20">⚠️</div>
                            <div>
                                <p class="text-[10px] font-bold text-red-400 uppercase tracking-wider">Pendentes</p>
                                <p class="text-2xl font-black text-red-700">${intStats.pending || 0}</p>
                            </div>
                        </div>
                    </div>
                    <div class="bg-gradient-to-br from-amber-50 to-amber-100/50 rounded-xl p-4 border border-amber-200/50">
                        <div class="flex items-center gap-3">
                            <div class="w-10 h-10 bg-amber-500 rounded-lg flex items-center justify-center text-white text-lg shadow-md shadow-amber-500/20">📅</div>
                            <div>
                                <p class="text-[10px] font-bold text-amber-400 uppercase tracking-wider">Total Diárias</p>
                                <p class="text-2xl font-black text-amber-700">${intStats.totalDays || 0}</p>
                            </div>
                        </div>
                    </div>
                </div>

                <!-- Filtros -->
                <div class="bg-slate-50 rounded-xl p-4 border border-slate-100 mb-6">
                    <div class="flex flex-col sm:flex-row gap-3 items-end">
                        <div class="flex-1">
                            <label class="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">Competência</label>
                            <div class="flex gap-2">
                                <select id="billing-int-filter-month" class="flex-1 rounded-lg border-slate-200 p-2 text-sm">
                                    ${[...Array(12)].map((_, i) => `<option value="${i + 1}" ${i + 1 === new Date().getMonth() + 1 ? 'selected' : ''}>${String(i + 1).padStart(2, '0')} - ${MonthNames[i]}</option>`).join('')}
                                </select>
                                <input type="number" id="billing-int-filter-year" value="${new Date().getFullYear()}" min="2020" max="2050" class="w-24 rounded-lg border-slate-200 p-2 text-sm">
                            </div>
                        </div>
                        <button onclick="window.loadBillingInternamentos()" class="bg-violet-600 hover:bg-violet-700 text-white px-5 py-2 rounded-lg text-sm font-bold transition shadow-sm whitespace-nowrap">
                            🔍 Consultar
                        </button>
                    </div>
                </div>

                <!-- Table -->
                <div class="bg-white rounded-xl border border-slate-100 overflow-hidden">
                    <div class="p-4 border-b border-slate-100 flex items-center justify-between">
                        <h3 class="text-sm font-bold text-slate-700 uppercase tracking-wider flex items-center gap-2">
                            🛏️ Contas de Internamento (AIH)
                            ${intRecords.length > 0 ? `<span class="text-xs font-normal text-slate-400">(${intRecords.length})</span>` : ''}
                        </h3>
                    </div>
                    <div class="overflow-x-auto">
                        <table class="w-full text-left">
                            <thead>
                                <tr class="bg-slate-50 text-[10px] uppercase tracking-wider text-slate-500 font-bold">
                                    <th class="p-3 w-8"></th>
                                    <th class="p-3">Admissão</th>
                                    <th class="p-3">Alta</th>
                                    <th class="p-3">Paciente</th>
                                    <th class="p-3 text-center">Diárias</th>
                                    <th class="p-3">Proc. Principal</th>
                                    <th class="p-3">CID-10</th>
                                    <th class="p-3 text-center">AIH</th>
                                    <th class="p-3 text-center w-10">🔗</th>
                                </tr>
                            </thead>
                            <tbody class="divide-y divide-slate-50 text-sm">
                                ${intLoading ? `
                                <tr><td colspan="9" class="p-8 text-center text-slate-400">
                                    <div class="flex flex-col items-center gap-2">
                                        <div class="w-8 h-8 border-4 border-violet-200 border-t-violet-600 rounded-full animate-spin"></div>
                                        <span>Consultando internamentos...</span>
                                    </div>
                                </td></tr>` : intRecords.length === 0 ? `
                                <tr><td colspan="9" class="p-8 text-center text-slate-400">
                                    <div class="flex flex-col items-center gap-2">
                                        <span class="text-3xl">🛏️</span>
                                        <span>Nenhum internamento nesta competência.</span>
                                        <span class="text-xs text-slate-300">Clique em "Consultar" para buscar registros de internamentos_historico.</span>
                                    </div>
                                </td></tr>` : intRecords.map((ir, idx) => {
                const parseTs = (ts) => ts ? (ts.seconds ? new Date(ts.seconds * 1000) : new Date(ts)) : null;
                const admDate = parseTs(ir.admissionDate || ir.createdAt);
                const disDate = parseTs(ir.dischargeDate || ir.finishTimestamp);
                const days = (admDate && disDate) ? Math.max(1, Math.ceil((disDate - admDate) / 86400000)) : '—';
                const hasAIH = !!ir.aih_number;
                const hasCid = !!(ir.diagnostico_cid || ir.cid || ir.cid10);
                const hasProc = !!(ir.procedimento_principal || ir.procedimento_sigtap);
                const isPending = !hasAIH || !hasCid || !hasProc;
                const isSelected = idx === intSelectedIdx;
                const isBilled = ir.billing_status === 'faturado';

                return `
                                <tr class="cursor-pointer transition-colors ${isSelected ? 'bg-violet-50 ring-1 ring-violet-200' : isPending ? 'bg-red-50/30 hover:bg-slate-50/80' : 'hover:bg-slate-50/80'}"
                                    onclick="window.openBillingMirrorInt(${idx})">
                                    <td class="p-3 text-center">
                                        ${isBilled ? '<span class="inline-flex w-5 h-5 items-center justify-center bg-emerald-100 text-emerald-600 rounded-full text-[10px]">✅</span>'
                        : isPending ? '<span class="inline-flex w-5 h-5 items-center justify-center bg-red-100 text-red-600 rounded-full text-[10px]">⚠️</span>'
                            : '<span class="inline-flex w-5 h-5 items-center justify-center bg-emerald-100 text-emerald-600 rounded-full text-[10px]">✓</span>'}
                                    </td>
                                    <td class="p-3 text-xs text-slate-600">${admDate ? admDate.toLocaleDateString('pt-BR') : '—'}</td>
                                    <td class="p-3 text-xs text-slate-600">${disDate ? disDate.toLocaleDateString('pt-BR') : '—'}</td>
                                    <td class="p-3">
                                        <div class="font-semibold text-slate-800 text-xs">${state?.strictAnonymization ? window.maskSensitiveData(ir.name || ir.patientName, 'name') : (ir.name || ir.patientName || '—')}</div>
                                        <div class="text-[9px] text-slate-400">${state?.strictAnonymization ? window.maskSensitiveData(ir.cpf, 'cpf') : (ir.cpf || '')}</div>
                                    </td>
                                    <td class="p-3 text-center">
                                        <span class="inline-flex items-center gap-1 text-xs font-bold ${typeof days === 'number' ? 'text-violet-700 bg-violet-50 border border-violet-200' : 'text-slate-400'} px-2 py-0.5 rounded">
                                            ${days}${typeof days === 'number' ? 'd' : ''}
                                        </span>
                                    </td>
                                    <td class="p-3">
                                        ${hasProc ? `<span class="text-[10px] font-mono bg-emerald-50 text-emerald-700 px-1.5 py-0.5 rounded border border-emerald-200">${ir.procedimento_principal || ir.procedimento_sigtap}</span>` : '<span class="text-[10px] text-red-400">—</span>'}
                                    </td>
                                    <td class="p-3">
                                        ${hasCid ? `<span class="text-[10px] font-mono bg-blue-50 text-blue-700 px-1.5 py-0.5 rounded border border-blue-200">${ir.diagnostico_cid || ir.cid || ir.cid10}</span>` : '<span class="text-[10px] text-red-400">—</span>'}
                                    </td>
                                    <td class="p-3 text-center">
                                        ${hasAIH ? `<span class="text-[10px] font-mono bg-violet-50 text-violet-700 px-1.5 py-0.5 rounded border border-violet-200 font-bold">${ir.aih_number}</span>` : '<span class="text-[10px] text-slate-400 italic">Não atribuída</span>'}
                                    </td>
                                    <td class="p-3 text-center">
                                        <button class="text-violet-500 hover:text-violet-700 transition" title="Espelho da conta">
                                            <svg class="w-4 h-4 inline" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13.828 10.172a4 4 0 00-5.656 0l-4 4a4 4 0 105.656 5.656l1.102-1.101m-.758-4.899a4 4 0 005.656 0l4-4a4 4 0 00-5.656-5.656l-1.1 1.1"/></svg>
                                        </button>
                                    </td>
                                </tr>`;
            }).join('')}
                            </tbody>
                        </table>
                    </div>
                </div>`;
        })()}
            </div>

            <!-- Tab Content: Relatórios -->
            <div id="billing-content-relatorios" class="billing-content p-6 hidden">
                <!-- Exportação Section -->
                <h4 class="text-xs font-bold text-slate-400 uppercase tracking-widest mb-4">📤 Exportação de Dados</h4>
                <div class="grid grid-cols-1 md:grid-cols-3 gap-4 mb-8">
                    <div class="bg-white rounded-xl p-5 border border-slate-200 hover:border-emerald-300 transition-colors group cursor-pointer" onclick="window.exportTISS()">
                        <div class="flex items-center gap-3 mb-3">
                            <div class="w-10 h-10 bg-emerald-100 rounded-lg flex items-center justify-center text-lg group-hover:bg-emerald-500 group-hover:text-white transition-colors">📋</div>
                            <div>
                                <h4 class="font-bold text-slate-800 text-sm">TISS XML</h4>
                                <p class="text-[10px] text-slate-400">Padrão ANS 3.05</p>
                            </div>
                        </div>
                        <p class="text-xs text-slate-500 mb-2">Exporta o espelho da conta para XML compatível com operadoras de saúde.</p>
                        <div class="text-xs text-emerald-500 font-bold group-hover:text-emerald-600">Gerar XML →</div>
                    </div>
                    <div class="bg-white rounded-xl p-5 border border-slate-200 hover:border-indigo-300 transition-colors group cursor-pointer" onclick="window.exportBPAFile()">
                        <div class="flex items-center gap-3 mb-3">
                            <div class="w-10 h-10 bg-indigo-100 rounded-lg flex items-center justify-center text-lg group-hover:bg-indigo-500 group-hover:text-white transition-colors">📑</div>
                            <div>
                                <h4 class="font-bold text-slate-800 text-sm">BPA Magnético</h4>
                                <p class="text-[10px] text-slate-400">SIA/SUS Posicional</p>
                            </div>
                        </div>
                        <p class="text-xs text-slate-500 mb-2">Exporta BPA-i individualizado no formato texto posicional do SIA/SUS.</p>
                        <div class="text-xs text-indigo-500 font-bold group-hover:text-indigo-600">Gerar BPA →</div>
                    </div>
                    <div class="bg-white rounded-xl p-5 border border-slate-200 hover:border-amber-300 transition-colors group cursor-pointer" onclick="window.exportBillingCSV()">
                        <div class="flex items-center gap-3 mb-3">
                            <div class="w-10 h-10 bg-amber-100 rounded-lg flex items-center justify-center text-lg group-hover:bg-amber-500 group-hover:text-white transition-colors">📥</div>
                            <div>
                                <h4 class="font-bold text-slate-800 text-sm">CSV Geral</h4>
                                <p class="text-[10px] text-slate-400">Planilha</p>
                            </div>
                        </div>
                        <p class="text-xs text-slate-500 mb-2">Exporta toda a produção ambulatorial em formato CSV para análise.</p>
                        <div class="text-xs text-amber-500 font-bold group-hover:text-amber-600">Exportar CSV →</div>
                    </div>
                </div>

                <!-- Relatórios Section -->
                <h4 class="text-xs font-bold text-slate-400 uppercase tracking-widest mb-4">📊 Relatórios Gerenciais</h4>
                <div class="grid grid-cols-1 md:grid-cols-2 gap-4 mb-8">
                    ${['professional', 'procedure', 'bpa', 'competencia'].map((type, i) => {
            const conf = {
                professional: { icon: '👤', color: 'indigo', title: 'Produção por Profissional', desc: 'Consolidado por CBO e profissional' },
                procedure: { icon: '📊', color: 'emerald', title: 'Produção por Procedimento', desc: 'Totais por código SIGTAP' },
                bpa: { icon: '📑', color: 'purple', title: 'BPA Consolidado', desc: 'Boletim para exportação SIA/SUS' },
                competencia: { icon: '📅', color: 'amber', title: 'Espelho de Competência', desc: 'Resumo mensal com valores' }
            }[type];
            return `
                    <div class="bg-white rounded-xl p-5 border border-slate-200 hover:border-${conf.color}-300 transition-colors group cursor-pointer" onclick="window.generateBillingReport('${type}')">
                        <div class="flex items-center gap-4 mb-3">
                            <div class="w-12 h-12 bg-${conf.color}-100 rounded-xl flex items-center justify-center text-xl group-hover:bg-${conf.color}-500 group-hover:text-white transition-colors">${conf.icon}</div>
                            <div>
                                <h4 class="font-bold text-slate-800">${conf.title}</h4>
                                <p class="text-xs text-slate-400">${conf.desc}</p>
                            </div>
                        </div>
                        <div class="text-xs text-${conf.color}-500 font-bold group-hover:text-${conf.color}-600">Gerar Relatório →</div>
                    </div>`;
        }).join('')}
                </div>

                <!-- Encerrar Competência Section -->
                <div class="bg-gradient-to-r from-red-50 to-red-100/50 rounded-xl border border-red-200 p-6">
                    <div class="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                        <div>
                            <h4 class="text-sm font-bold text-red-800 flex items-center gap-2">🔒 Encerrar Competência</h4>
                            <p class="text-xs text-red-600 mt-1">Marca o período como <strong>FECHADO</strong>, impedindo edições e novas vinculações em prontuários deste mês.</p>
                        </div>
                        <div class="flex items-center gap-3">
                            <div class="flex gap-2">
                                <select id="billing-close-month" class="rounded-lg border-red-200 p-2 text-sm">
                                    ${[...Array(12)].map((_, i) => `<option value="${i + 1}" ${i + 1 === new Date().getMonth() + 1 ? 'selected' : ''}>${String(i + 1).padStart(2, '0')} - ${MonthNames[i]}</option>`).join('')}
                                </select>
                                <input type="number" id="billing-close-year" value="${new Date().getFullYear()}" min="2020" max="2050" class="w-20 rounded-lg border-red-200 p-2 text-sm">
                            </div>
                            <button onclick="window.closeCompetencia()"
                                class="bg-red-600 hover:bg-red-700 text-white font-bold py-2.5 px-5 rounded-xl text-sm transition shadow-md shadow-red-600/20 flex items-center gap-2 whitespace-nowrap">
                                🔒 Encerrar
                            </button>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    </div>
    `;
}

// ─── DETAIL PANEL BUILDER ────────────────────────────────────────
function buildDetailPanel(r, idx) {
    const hasCid = !!(r.cid || r.cid10 || r.diagnostico_cid);
    const hasProc = !!(r.procedimento_sigtap || r.procedure_code);
    const cidDisplay = r.cid || r.cid10 || r.diagnostico_cid || '';
    const procDisplay = r.procedimento_sigtap || r.procedure_code || '';
    const doctorName = r.doctorName || r.attendedBy || '—';

    // Council acronym with precedence: councilCustomAcronym > councilAcronym > 'CRM'
    const councilAcronym = r.councilCustomAcronym || r.councilAcronym || 'CRM';
    const councilNumber = r.councilNumber || r.doctorCRM || '';
    const councilDisplay = councilNumber ? `${councilAcronym} ${councilNumber}` : councilAcronym;

    // Detect radiology origin
    const fromRadiology = !!(r.imagingRequests?.length || r.radiologyReport || r.status?.includes?.('rx'));
    const radiologyExams = r.imagingRequests || [];

    // Suggest codes from radiology exams
    let radiologySuggestions = '';
    if (fromRadiology && radiologyExams.length > 0) {
        const exams = radiologyExams.flatMap(req =>
            (req.exams || []).map(ex => `${ex.modality || ''} ${ex.bodyPart || ''} ${ex.side || ''}`.trim())
        ).filter(Boolean);
        if (exams.length > 0) {
            radiologySuggestions = `
            <div class="bg-blue-50 rounded-lg p-3 border border-blue-200">
                <p class="text-[10px] font-bold text-blue-500 uppercase tracking-wider mb-2 flex items-center gap-1">🔬 Sugestão Radiologia</p>
                ${exams.map(ex => `
                <div class="flex items-center justify-between gap-2 mb-1">
                    <span class="text-xs text-blue-700">${ex}</span>
                    <button onclick="window.suggestRadiologyCode('${ex.replace(/'/g, "\\'")}')" class="text-[10px] font-bold text-blue-600 bg-blue-100 hover:bg-blue-200 px-2 py-0.5 rounded transition">Buscar SIGTAP</button>
                </div>`).join('')}
            </div>`;
        }
    }

    const finishDate = r.finishTimestamp
        ? (r.finishTimestamp.seconds ? new Date(r.finishTimestamp.seconds * 1000) : new Date(r.finishTimestamp))
        : null;
    const fullDateStr = finishDate ? finishDate.toLocaleDateString('pt-BR', { day: '2-digit', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—';

    return `
    <div class="w-80 flex-shrink-0" id="billing-detail-panel">
        <div class="bg-white rounded-xl border border-slate-200 shadow-lg sticky top-20">
            <!-- Panel Header -->
            <div class="p-4 border-b border-slate-100 flex items-center justify-between">
                <h4 class="text-sm font-bold text-slate-700 flex items-center gap-2">🔗 Vincular Cobrança</h4>
                <button onclick="window.closeBillingDetail()" class="text-slate-400 hover:text-slate-600 transition">
                    <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"/></svg>
                </button>
            </div>

            <div class="p-4 space-y-4 max-h-[70vh] overflow-y-auto custom-scrollbar">
                <!-- Patient Info -->
                <div class="bg-slate-50 rounded-lg p-3">
                    <p class="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">Paciente</p>
                    <p class="text-sm font-bold text-slate-800">${window.state?.strictAnonymization ? window.maskSensitiveData(r.name, 'name') : (r.name || '—')}</p>
                    <p class="text-[10px] text-slate-400">${window.state?.strictAnonymization ? window.maskSensitiveData(r.cpf, 'cpf') : (r.cpf || '')} ${r.visitId ? `• ${r.visitId}` : ''}</p>
                    <p class="text-[10px] text-slate-400 mt-1">${fullDateStr}</p>
                </div>

                <!-- Professional Card -->
                <div class="bg-gradient-to-br from-indigo-50 to-indigo-100/50 rounded-lg p-3 border border-indigo-200/50">
                    <p class="text-[10px] font-bold text-indigo-400 uppercase tracking-wider mb-2">Profissional Responsável</p>
                    <div class="flex items-center gap-3">
                        <div class="w-10 h-10 bg-indigo-500 rounded-lg flex items-center justify-center text-white text-sm font-bold shadow-md">
                            ${(doctorName[0] || 'D').toUpperCase()}
                        </div>
                        <div>
                            <p class="text-sm font-bold text-indigo-800">${doctorName}</p>
                            <p class="text-xs text-indigo-600 font-medium">${councilDisplay}</p>
                            ${r.doctorCbo ? `<p class="text-[10px] text-indigo-400">CBO: ${r.doctorCbo}</p>` : ''}
                        </div>
                    </div>
                </div>

                ${fromRadiology ? `
                <div class="flex items-center gap-1.5 text-[10px] font-bold text-blue-600 bg-blue-50 px-2 py-1 rounded-lg border border-blue-200">
                    🔬 Atendimento com origem na Radiologia
                </div>` : ''}

                ${radiologySuggestions}

                <!-- CID-10 -->
                <div>
                    <label class="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">CID-10</label>
                    <div class="flex gap-2">
                        <input type="text" id="billing-detail-cid" value="${cidDisplay}" placeholder="Buscar CID-10..."
                            class="flex-1 rounded-lg border-slate-200 p-2 text-sm focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-400"
                            oninput="window.searchBillingCid(this.value)">
                        ${hasCid ? '<span class="flex items-center text-emerald-500 text-sm">✓</span>' : ''}
                    </div>
                    <div id="billing-cid-results" class="mt-1 max-h-32 overflow-y-auto"></div>
                </div>

                <!-- Procedimento SIGTAP / TUSS -->
                <div>
                    <label class="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">Procedimento SIGTAP/TUSS</label>
                    <div class="flex gap-2">
                        <input type="text" id="billing-detail-proc" value="${procDisplay}" placeholder="Buscar procedimento..."
                            class="flex-1 rounded-lg border-slate-200 p-2 text-sm focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-400"
                            oninput="window.searchBillingProc(this.value)">
                        ${hasProc ? '<span class="flex items-center text-emerald-500 text-sm">✓</span>' : ''}
                    </div>
                    <div id="billing-proc-results" class="mt-1 max-h-32 overflow-y-auto"></div>
                </div>

                <!-- Save Button -->
                <button onclick="window.saveBillingLinkage(${idx})"
                    class="w-full bg-indigo-600 hover:bg-indigo-700 text-white font-bold py-2.5 rounded-lg text-sm transition shadow-md shadow-indigo-600/20 flex items-center justify-center gap-2">
                    💾 Salvar Vinculação
                </button>

                <!-- Mirror Button -->
                <button onclick="window.openBillingMirror(${idx})"
                    class="w-full bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold py-2.5 rounded-lg text-sm transition flex items-center justify-center gap-2">
                    📄 Espelho de Faturamento
                </button>
            </div>
        </div>
    </div>`;
}
