// src/ui/templates/billing.js
// Módulo de Faturamento — Ambulatorial (PA), Internamento (Futuro), Relatórios

export function billing(patients, userId, state) {
    const config = state?.config || {};
    const institutionName = config.nomeInstituicao || 'Instituição';
    const billingData = state?.billingData || { records: [], stats: { total: 0, bpai: 0, pending: 0, value: 0 } };
    const records = billingData.records || [];
    const stats = billingData.stats || {};
    const isLoading = billingData.isLoading || false;

    // Month name helper
    const MonthNames = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];

    return `
    <div class="max-w-7xl mx-auto">
        <!-- Header -->
        <div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6">
            <div>
                <h2 class="text-2xl font-black text-slate-800 flex items-center gap-2">
                    <span class="text-2xl">💰</span> Faturamento SUS
                </h2>
                <p class="text-sm text-slate-500 mt-1">Gestão de produção ambulatorial e relatórios de competência — <strong>${institutionName}</strong></p>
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
                    <span class="hidden sm:inline">📊 </span>Relatórios
                </button>
            </div>

            <!-- Tab Content: Ambulatorial -->
            <div id="billing-content-ambulatorial" class="billing-content p-6">
                <!-- KPI Cards -->
                <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
                    <div class="bg-gradient-to-br from-indigo-50 to-indigo-100/50 rounded-xl p-4 border border-indigo-200/50">
                        <div class="flex items-center gap-3 mb-1">
                            <div class="w-10 h-10 bg-indigo-500 rounded-lg flex items-center justify-center text-white text-lg shadow-md shadow-indigo-500/20">📋</div>
                            <div>
                                <p class="text-[10px] font-bold text-indigo-400 uppercase tracking-wider">Atendimentos</p>
                                <p class="text-2xl font-black text-indigo-700">${stats.total || 0}</p>
                            </div>
                        </div>
                    </div>
                    <div class="bg-gradient-to-br from-emerald-50 to-emerald-100/50 rounded-xl p-4 border border-emerald-200/50">
                        <div class="flex items-center gap-3 mb-1">
                            <div class="w-10 h-10 bg-emerald-500 rounded-lg flex items-center justify-center text-white text-lg shadow-md shadow-emerald-500/20">📄</div>
                            <div>
                                <p class="text-[10px] font-bold text-emerald-400 uppercase tracking-wider">BPA-i Completos</p>
                                <p class="text-2xl font-black text-emerald-700">${stats.bpai || 0}</p>
                            </div>
                        </div>
                    </div>
                    <div class="bg-gradient-to-br from-red-50 to-red-100/50 rounded-xl p-4 border border-red-200/50">
                        <div class="flex items-center gap-3 mb-1">
                            <div class="w-10 h-10 bg-red-500 rounded-lg flex items-center justify-center text-white text-lg shadow-md shadow-red-500/20">⚠️</div>
                            <div>
                                <p class="text-[10px] font-bold text-red-400 uppercase tracking-wider">Pendentes</p>
                                <p class="text-2xl font-black text-red-700">${stats.pending || 0}</p>
                            </div>
                        </div>
                    </div>
                    <div class="bg-gradient-to-br from-amber-50 to-amber-100/50 rounded-xl p-4 border border-amber-200/50">
                        <div class="flex items-center gap-3 mb-1">
                            <div class="w-10 h-10 bg-amber-500 rounded-lg flex items-center justify-center text-white text-lg shadow-md shadow-amber-500/20">💰</div>
                            <div>
                                <p class="text-[10px] font-bold text-amber-400 uppercase tracking-wider">Valor Estimado</p>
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
                            <label class="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">Profissional (CBO)</label>
                            <select id="billing-filter-professional" class="w-full rounded-lg border-slate-200 p-2 text-sm focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-400">
                                <option value="">Todos os profissionais</option>
                            </select>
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

                <!-- Tabela de Atendimentos -->
                <div class="bg-white rounded-xl border border-slate-100 overflow-hidden">
                    <div class="p-4 border-b border-slate-100 flex items-center justify-between">
                        <h3 class="text-sm font-bold text-slate-700 uppercase tracking-wider flex items-center gap-2">
                            📋 Prontuários Ambulatoriais
                            ${records.length > 0 ? `<span class="text-xs font-normal text-slate-400">(${records.length} registro${records.length > 1 ? 's' : ''})</span>` : ''}
                        </h3>
                        <div class="flex gap-2">
                            <button onclick="window.exportBillingCSV()" class="text-xs font-bold text-slate-500 hover:text-slate-600 bg-slate-50 hover:bg-slate-100 px-3 py-1.5 rounded-lg transition flex items-center gap-1.5" ${records.length === 0 ? 'disabled' : ''}>
                                📥 CSV
                            </button>
                            <button onclick="window.exportBillingBPA()" class="text-xs font-bold text-indigo-600 hover:text-indigo-700 bg-indigo-50 hover:bg-indigo-100 px-3 py-1.5 rounded-lg transition flex items-center gap-1.5" ${records.length === 0 ? 'disabled' : ''}>
                                📑 Exportar BPA
                            </button>
                        </div>
                    </div>
                    <div class="overflow-x-auto">
                        <table class="w-full text-left">
                            <thead>
                                <tr class="bg-slate-50 text-[10px] uppercase tracking-wider text-slate-500 font-bold">
                                    <th class="p-3 w-8"></th>
                                    <th class="p-3">Data</th>
                                    <th class="p-3">Paciente</th>
                                    <th class="p-3">Profissional</th>
                                    <th class="p-3">CID-10</th>
                                    <th class="p-3">Procedimento</th>
                                    <th class="p-3 text-center">Status</th>
                                </tr>
                            </thead>
                            <tbody id="billing-ambulatorial-table" class="divide-y divide-slate-50 text-sm">
                                ${isLoading ? `
                                <tr>
                                    <td colspan="7" class="p-8 text-center text-slate-400">
                                        <div class="flex flex-col items-center gap-2">
                                            <div class="w-8 h-8 border-4 border-indigo-200 border-t-indigo-600 rounded-full animate-spin"></div>
                                            <span>Consultando prontuários...</span>
                                        </div>
                                    </td>
                                </tr>` : records.length === 0 ? `
                                <tr>
                                    <td colspan="7" class="p-8 text-center text-slate-400">
                                        <div class="flex flex-col items-center gap-2">
                                            <span class="text-3xl">📭</span>
                                            <span>Nenhum atendimento nesta competência.</span>
                                            <span class="text-xs text-slate-300">Clique em "Consultar" para buscar prontuários finalizados.</span>
                                        </div>
                                    </td>
                                </tr>` : records.map((r, idx) => {
        const hasCid = !!(r.cid || r.cid10 || r.diagnostico_cid);
        const hasProc = !!(r.procedimento_sigtap || r.procedure_code);
        const isPending = !hasCid || !hasProc;
        const cidDisplay = r.cid || r.cid10 || r.diagnostico_cid || '';
        const procDisplay = r.procedimento_sigtap || r.procedure_code || '';
        const finishDate = r.finishTimestamp
            ? (r.finishTimestamp.seconds
                ? new Date(r.finishTimestamp.seconds * 1000)
                : new Date(r.finishTimestamp))
            : null;
        const dateStr = finishDate ? finishDate.toLocaleDateString('pt-BR') : '—';
        const timeStr = finishDate ? finishDate.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : '';
        const doctorName = r.doctorName || r.attendedBy || '—';

        return `
                                <tr class="hover:bg-slate-50/80 transition-colors ${isPending ? 'bg-red-50/30' : ''}">
                                    <td class="p-3 text-center">
                                        ${isPending
                ? '<span class="inline-flex w-6 h-6 items-center justify-center bg-red-100 text-red-600 rounded-full text-xs font-bold" title="Pendência de codificação">⚠️</span>'
                : '<span class="inline-flex w-6 h-6 items-center justify-center bg-emerald-100 text-emerald-600 rounded-full text-xs font-bold" title="Codificado">✓</span>'}
                                    </td>
                                    <td class="p-3">
                                        <div class="font-medium text-slate-700">${dateStr}</div>
                                        <div class="text-[10px] text-slate-400">${timeStr}</div>
                                    </td>
                                    <td class="p-3">
                                        <div class="font-semibold text-slate-800">${r.name || '—'}</div>
                                        <div class="text-[10px] text-slate-400">${r.cpf || r.visitId || ''}</div>
                                    </td>
                                    <td class="p-3 text-slate-600">${doctorName}</td>
                                    <td class="p-3">
                                        ${hasCid
                ? `<span class="text-xs font-mono bg-blue-50 text-blue-700 px-2 py-0.5 rounded border border-blue-200">${cidDisplay}</span>`
                : `<span class="text-xs font-medium text-red-400 italic">Não informado</span>`}
                                    </td>
                                    <td class="p-3">
                                        ${hasProc
                ? `<span class="text-xs font-mono bg-emerald-50 text-emerald-700 px-2 py-0.5 rounded border border-emerald-200">${procDisplay}</span>`
                : `<span class="text-xs font-medium text-red-400 italic">Não informado</span>`}
                                    </td>
                                    <td class="p-3 text-center">
                                        ${isPending
                ? `<span class="inline-flex items-center gap-1 text-xs font-bold text-red-600 bg-red-50 px-2 py-1 rounded-lg border border-red-200">⚠️ Pendente</span>`
                : `<span class="inline-flex items-center gap-1 text-xs font-bold text-emerald-600 bg-emerald-50 px-2 py-1 rounded-lg border border-emerald-200">✅ OK</span>`}
                                    </td>
                                </tr>`;
    }).join('')}
                            </tbody>
                        </table>
                    </div>
                </div>
            </div>

            <!-- Tab Content: Internamento -->
            <div id="billing-content-internamento" class="billing-content p-6 hidden">
                <!-- Filtros de Internamento -->
                <div class="bg-slate-50 rounded-xl p-4 border border-slate-100 mb-6">
                    <div class="flex flex-col sm:flex-row gap-3 items-end">
                        <div class="flex-1">
                            <label class="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">Competência</label>
                            <div class="flex gap-2">
                                <select id="billing-int-filter-month" class="flex-1 rounded-lg border-slate-200 p-2 text-sm focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-400">
                                    ${[...Array(12)].map((_, i) => `<option value="${i + 1}" ${i + 1 === new Date().getMonth() + 1 ? 'selected' : ''}>${String(i + 1).padStart(2, '0')} - ${MonthNames[i]}</option>`).join('')}
                                </select>
                                <input type="number" id="billing-int-filter-year" value="${new Date().getFullYear()}" min="2020" max="2050" class="w-24 rounded-lg border-slate-200 p-2 text-sm">
                            </div>
                        </div>
                        <button onclick="window.loadBillingInternamentos()" class="bg-indigo-600 hover:bg-indigo-700 text-white px-5 py-2 rounded-lg text-sm font-bold transition shadow-sm flex items-center gap-2 whitespace-nowrap">
                            🔍 Consultar Internamentos
                        </button>
                    </div>
                </div>

                <!-- Tabela Internamentos -->
                <div class="bg-white rounded-xl border border-slate-100 overflow-hidden">
                    <div class="p-4 border-b border-slate-100">
                        <h3 class="text-sm font-bold text-slate-700 uppercase tracking-wider flex items-center gap-2">
                            🛏️ Internamentos (AIH)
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
                                    <th class="p-3">Permanência</th>
                                    <th class="p-3">Procedimentos</th>
                                    <th class="p-3">CID-10</th>
                                    <th class="p-3 text-center">Status AIH</th>
                                </tr>
                            </thead>
                            <tbody id="billing-internamento-table" class="divide-y divide-slate-50 text-sm">
                                <tr>
                                    <td colspan="8" class="p-12 text-center">
                                        <div class="flex flex-col items-center justify-center gap-3">
                                            <div class="w-16 h-16 bg-slate-100 rounded-2xl flex items-center justify-center text-2xl shadow-inner">🛏️</div>
                                            <h4 class="text-sm font-bold text-slate-600">Módulo de Internamento</h4>
                                            <p class="text-xs text-slate-400 max-w-sm">
                                                A coleção <code class="bg-slate-100 px-1 rounded">internamentos_historico</code> será consumida aqui.
                                                Cada registro exibirá tempo de permanência e procedimentos realizados (AIH).
                                            </p>
                                            <div class="bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 text-[10px] text-amber-700 font-bold uppercase tracking-wider flex items-center gap-1.5">
                                                <span>⏳</span> Interface preparada — Aguardando dados
                                            </div>
                                        </div>
                                    </td>
                                </tr>
                            </tbody>
                        </table>
                    </div>
                </div>
            </div>

            <!-- Tab Content: Relatórios -->
            <div id="billing-content-relatorios" class="billing-content p-6 hidden">
                <div class="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <div class="bg-white rounded-xl p-5 border border-slate-200 hover:border-indigo-300 transition-colors group cursor-pointer" onclick="window.generateBillingReport('professional')">
                        <div class="flex items-center gap-4 mb-3">
                            <div class="w-12 h-12 bg-indigo-100 rounded-xl flex items-center justify-center text-xl group-hover:bg-indigo-500 group-hover:text-white transition-colors">👤</div>
                            <div>
                                <h4 class="font-bold text-slate-800">Produção por Profissional</h4>
                                <p class="text-xs text-slate-400">Consolidado de procedimentos por CBO e profissional</p>
                            </div>
                        </div>
                        <div class="text-xs text-indigo-500 font-bold flex items-center gap-1 group-hover:text-indigo-600">Gerar Relatório →</div>
                    </div>
                    <div class="bg-white rounded-xl p-5 border border-slate-200 hover:border-emerald-300 transition-colors group cursor-pointer" onclick="window.generateBillingReport('procedure')">
                        <div class="flex items-center gap-4 mb-3">
                            <div class="w-12 h-12 bg-emerald-100 rounded-xl flex items-center justify-center text-xl group-hover:bg-emerald-500 group-hover:text-white transition-colors">📊</div>
                            <div>
                                <h4 class="font-bold text-slate-800">Produção por Procedimento</h4>
                                <p class="text-xs text-slate-400">Totais agrupados por código SIGTAP</p>
                            </div>
                        </div>
                        <div class="text-xs text-emerald-500 font-bold flex items-center gap-1 group-hover:text-emerald-600">Gerar Relatório →</div>
                    </div>
                    <div class="bg-white rounded-xl p-5 border border-slate-200 hover:border-purple-300 transition-colors group cursor-pointer" onclick="window.generateBillingReport('bpa')">
                        <div class="flex items-center gap-4 mb-3">
                            <div class="w-12 h-12 bg-purple-100 rounded-xl flex items-center justify-center text-xl group-hover:bg-purple-500 group-hover:text-white transition-colors">📑</div>
                            <div>
                                <h4 class="font-bold text-slate-800">BPA Consolidado</h4>
                                <p class="text-xs text-slate-400">Boletim de Produção Ambulatorial para exportação</p>
                            </div>
                        </div>
                        <div class="text-xs text-purple-500 font-bold flex items-center gap-1 group-hover:text-purple-600">Gerar Relatório →</div>
                    </div>
                    <div class="bg-white rounded-xl p-5 border border-slate-200 hover:border-amber-300 transition-colors group cursor-pointer" onclick="window.generateBillingReport('competencia')">
                        <div class="flex items-center gap-4 mb-3">
                            <div class="w-12 h-12 bg-amber-100 rounded-xl flex items-center justify-center text-xl group-hover:bg-amber-500 group-hover:text-white transition-colors">📅</div>
                            <div>
                                <h4 class="font-bold text-slate-800">Espelho de Competência</h4>
                                <p class="text-xs text-slate-400">Resumo mensal com totais por tipo e valor</p>
                            </div>
                        </div>
                        <div class="text-xs text-amber-500 font-bold flex items-center gap-1 group-hover:text-amber-600">Gerar Relatório →</div>
                    </div>
                </div>
            </div>
        </div>
    </div>
    `;
}
