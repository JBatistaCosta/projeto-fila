// src/ui/templates/billing.js
// Módulo de Faturamento — Ambulatorial (PA), Internamento (Futuro), Relatórios

export function billing(patients, userId, state) {
    const config = state?.config || {};
    const institutionName = config.nomeInstituicao || 'Instituição';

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
                <div class="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
                    <!-- Card: Procedimentos -->
                    <div class="bg-gradient-to-br from-indigo-50 to-indigo-100/50 rounded-xl p-4 border border-indigo-200/50">
                        <div class="flex items-center gap-3 mb-2">
                            <div class="w-10 h-10 bg-indigo-500 rounded-lg flex items-center justify-center text-white text-lg shadow-md shadow-indigo-500/20">📋</div>
                            <div>
                                <p class="text-[10px] font-bold text-indigo-400 uppercase tracking-wider">Procedimentos</p>
                                <p class="text-2xl font-black text-indigo-700" id="billing-proc-count">0</p>
                            </div>
                        </div>
                        <p class="text-xs text-indigo-500">Registrados nesta competência</p>
                    </div>
                    <!-- Card: BPA Individualizado -->
                    <div class="bg-gradient-to-br from-emerald-50 to-emerald-100/50 rounded-xl p-4 border border-emerald-200/50">
                        <div class="flex items-center gap-3 mb-2">
                            <div class="w-10 h-10 bg-emerald-500 rounded-lg flex items-center justify-center text-white text-lg shadow-md shadow-emerald-500/20">📄</div>
                            <div>
                                <p class="text-[10px] font-bold text-emerald-400 uppercase tracking-wider">BPA-i</p>
                                <p class="text-2xl font-black text-emerald-700" id="billing-bpai-count">0</p>
                            </div>
                        </div>
                        <p class="text-xs text-emerald-500">Fichas individualizadas</p>
                    </div>
                    <!-- Card: Valor Estimado -->
                    <div class="bg-gradient-to-br from-amber-50 to-amber-100/50 rounded-xl p-4 border border-amber-200/50">
                        <div class="flex items-center gap-3 mb-2">
                            <div class="w-10 h-10 bg-amber-500 rounded-lg flex items-center justify-center text-white text-lg shadow-md shadow-amber-500/20">💰</div>
                            <div>
                                <p class="text-[10px] font-bold text-amber-400 uppercase tracking-wider">Valor Estimado</p>
                                <p class="text-2xl font-black text-amber-700" id="billing-value-estimate">R$ 0,00</p>
                            </div>
                        </div>
                        <p class="text-xs text-amber-500">Produção ambulatorial</p>
                    </div>
                </div>

                <!-- Filtros -->
                <div class="bg-slate-50 rounded-xl p-4 border border-slate-100 mb-6">
                    <div class="flex flex-col sm:flex-row gap-3 items-end">
                        <div class="flex-1">
                            <label class="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">Profissional</label>
                            <select id="billing-filter-professional" class="w-full rounded-lg border-slate-200 p-2 text-sm focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-400">
                                <option value="">Todos os profissionais</option>
                            </select>
                        </div>
                        <div class="flex-1">
                            <label class="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">Período</label>
                            <div class="flex gap-2">
                                <select id="billing-filter-month" class="flex-1 rounded-lg border-slate-200 p-2 text-sm focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-400">
                                    ${[...Array(12)].map((_, i) => `<option value="${i + 1}" ${i + 1 === new Date().getMonth() + 1 ? 'selected' : ''}>${String(i + 1).padStart(2, '0')} - ${['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'][i]}</option>`).join('')}
                                </select>
                                <input type="number" id="billing-filter-year" value="${new Date().getFullYear()}" min="2020" max="2050" class="w-24 rounded-lg border-slate-200 p-2 text-sm focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-400">
                            </div>
                        </div>
                        <button onclick="window.filterBillingData()" class="bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-2 rounded-lg text-sm font-bold transition shadow-sm">
                            Filtrar
                        </button>
                    </div>
                </div>

                <!-- Tabela de Atendimentos -->
                <div class="bg-white rounded-xl border border-slate-100 overflow-hidden">
                    <div class="p-4 border-b border-slate-100 flex items-center justify-between">
                        <h3 class="text-sm font-bold text-slate-700 uppercase tracking-wider flex items-center gap-2">
                            📋 Atendimentos Ambulatoriais
                        </h3>
                        <button onclick="window.exportBillingBPA()" class="text-xs font-bold text-indigo-600 hover:text-indigo-700 bg-indigo-50 hover:bg-indigo-100 px-3 py-1.5 rounded-lg transition flex items-center gap-1.5">
                            📥 Exportar BPA
                        </button>
                    </div>
                    <div class="overflow-x-auto">
                        <table class="w-full text-left">
                            <thead>
                                <tr class="bg-slate-50 text-[10px] uppercase tracking-wider text-slate-500 font-bold">
                                    <th class="p-3">Data</th>
                                    <th class="p-3">Paciente</th>
                                    <th class="p-3">Procedimento</th>
                                    <th class="p-3">CBO</th>
                                    <th class="p-3">Profissional</th>
                                    <th class="p-3 text-center">CID</th>
                                    <th class="p-3 text-right">Valor (R$)</th>
                                </tr>
                            </thead>
                            <tbody id="billing-ambulatorial-table" class="divide-y divide-slate-50 text-sm">
                                <tr>
                                    <td colspan="7" class="p-8 text-center text-slate-400">
                                        <div class="flex flex-col items-center gap-2">
                                            <span class="text-3xl">📭</span>
                                            <span>Nenhum atendimento faturável nesta competência.</span>
                                            <span class="text-xs text-slate-300">Os atendimentos finalizados aparecerão aqui automaticamente.</span>
                                        </div>
                                    </td>
                                </tr>
                            </tbody>
                        </table>
                    </div>
                </div>
            </div>

            <!-- Tab Content: Internamento -->
            <div id="billing-content-internamento" class="billing-content p-6 hidden">
                <div class="flex flex-col items-center justify-center py-16 text-center">
                    <div class="w-20 h-20 bg-slate-100 rounded-2xl flex items-center justify-center text-3xl mb-4 shadow-inner">🛏️</div>
                    <h3 class="text-lg font-bold text-slate-700 mb-2">Módulo de Internamento</h3>
                    <p class="text-sm text-slate-400 max-w-md">
                        O faturamento de internações (AIH) será integrado em uma versão futura. 
                        Este módulo incluirá gestão de leitos, laudos de internação e geração de AIH completa.
                    </p>
                    <div class="mt-6 bg-amber-50 border border-amber-200 rounded-xl px-4 py-3 text-xs text-amber-700 font-medium flex items-center gap-2">
                        <span>⚠️</span> Em desenvolvimento — Previsão: Q3 2026
                    </div>
                </div>
            </div>

            <!-- Tab Content: Relatórios -->
            <div id="billing-content-relatorios" class="billing-content p-6 hidden">
                <div class="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <!-- Relatório: Produção por Profissional -->
                    <div class="bg-white rounded-xl p-5 border border-slate-200 hover:border-indigo-300 transition-colors group cursor-pointer" onclick="window.generateBillingReport('professional')">
                        <div class="flex items-center gap-4 mb-3">
                            <div class="w-12 h-12 bg-indigo-100 rounded-xl flex items-center justify-center text-xl group-hover:bg-indigo-500 group-hover:text-white transition-colors">👤</div>
                            <div>
                                <h4 class="font-bold text-slate-800">Produção por Profissional</h4>
                                <p class="text-xs text-slate-400">Consolidado de procedimentos por CBO e profissional</p>
                            </div>
                        </div>
                        <div class="text-xs text-indigo-500 font-bold flex items-center gap-1 group-hover:text-indigo-600">
                            Gerar Relatório →
                        </div>
                    </div>

                    <!-- Relatório: Produção por Procedimento -->
                    <div class="bg-white rounded-xl p-5 border border-slate-200 hover:border-emerald-300 transition-colors group cursor-pointer" onclick="window.generateBillingReport('procedure')">
                        <div class="flex items-center gap-4 mb-3">
                            <div class="w-12 h-12 bg-emerald-100 rounded-xl flex items-center justify-center text-xl group-hover:bg-emerald-500 group-hover:text-white transition-colors">📊</div>
                            <div>
                                <h4 class="font-bold text-slate-800">Produção por Procedimento</h4>
                                <p class="text-xs text-slate-400">Totais agrupados por código SIGTAP</p>
                            </div>
                        </div>
                        <div class="text-xs text-emerald-500 font-bold flex items-center gap-1 group-hover:text-emerald-600">
                            Gerar Relatório →
                        </div>
                    </div>

                    <!-- Relatório: BPA Consolidado -->
                    <div class="bg-white rounded-xl p-5 border border-slate-200 hover:border-purple-300 transition-colors group cursor-pointer" onclick="window.generateBillingReport('bpa')">
                        <div class="flex items-center gap-4 mb-3">
                            <div class="w-12 h-12 bg-purple-100 rounded-xl flex items-center justify-center text-xl group-hover:bg-purple-500 group-hover:text-white transition-colors">📑</div>
                            <div>
                                <h4 class="font-bold text-slate-800">BPA Consolidado</h4>
                                <p class="text-xs text-slate-400">Boletim de Produção Ambulatorial para exportação</p>
                            </div>
                        </div>
                        <div class="text-xs text-purple-500 font-bold flex items-center gap-1 group-hover:text-purple-600">
                            Gerar Relatório →
                        </div>
                    </div>

                    <!-- Relatório: Espelho de Competência -->
                    <div class="bg-white rounded-xl p-5 border border-slate-200 hover:border-amber-300 transition-colors group cursor-pointer" onclick="window.generateBillingReport('competencia')">
                        <div class="flex items-center gap-4 mb-3">
                            <div class="w-12 h-12 bg-amber-100 rounded-xl flex items-center justify-center text-xl group-hover:bg-amber-500 group-hover:text-white transition-colors">📅</div>
                            <div>
                                <h4 class="font-bold text-slate-800">Espelho de Competência</h4>
                                <p class="text-xs text-slate-400">Resumo mensal com totais por tipo e valor</p>
                            </div>
                        </div>
                        <div class="text-xs text-amber-500 font-bold flex items-center gap-1 group-hover:text-amber-600">
                            Gerar Relatório →
                        </div>
                    </div>
                </div>
            </div>
        </div>
    </div>
    `;
}
