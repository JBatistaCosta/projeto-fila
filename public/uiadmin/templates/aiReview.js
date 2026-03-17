export const AiReviewView = {
    render() {
        return `
            <!-- VIEW: REVISÃO IA DO CATÁLOGO -->
            <div id="view-ai-review" class="hidden">
                <div class="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden shadow-xl min-h-[400px]">
                    <!-- Header -->
                    <div class="p-6 border-b border-slate-800 bg-slate-950/30">
                        <div class="flex items-center justify-between">
                            <div class="flex items-center gap-3">
                                <button onclick="window.switchTab('official-files')"
                                    class="p-2 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg transition-colors border border-transparent hover:border-slate-700"
                                    title="Voltar para Tabelas Oficiais">
                                    <i data-lucide="arrow-left" class="w-4 h-4"></i>
                                </button>
                                <div>
                                    <h3 class="text-lg font-bold text-white flex items-center gap-2">
                                        <i data-lucide="sparkles" class="w-5 h-5 text-violet-400"></i>
                                        Revisão IA — Catálogo CMED
                                    </h3>
                                    <p class="text-xs text-slate-400 mt-1">
                                        Versão: <span id="ai-review-version-label" class="font-mono text-violet-400">—</span>
                                    </p>
                                </div>
                            </div>
                            <div class="flex items-center gap-3">
                                <button id="ai-review-bulk-approve" onclick="window.bulkApproveAiReview()"
                                    class="text-xs font-bold text-emerald-400 hover:text-white bg-emerald-500/10 hover:bg-emerald-600 px-3 py-2 rounded-lg border border-emerald-500/20 hover:border-emerald-500 transition-all flex items-center gap-2">
                                    <i data-lucide="check-check" class="w-4 h-4"></i> Aprovar Todos Visíveis
                                </button>
                                <button id="ai-review-regex-filtered" onclick="window.reprocessFilteredRegex()"
                                    class="text-xs font-bold text-cyan-400 hover:text-white bg-cyan-500/10 hover:bg-cyan-600 px-3 py-2 rounded-lg border border-cyan-500/20 hover:border-cyan-500 transition-all flex items-center gap-2">
                                    <i data-lucide="regex" class="w-4 h-4"></i> Regex nos Filtrados
                                </button>
                                <button id="ai-review-rescan" onclick="window.rescanFromReview()"
                                    class="text-xs font-bold text-violet-400 hover:text-white bg-violet-500/10 hover:bg-violet-600 px-3 py-2 rounded-lg border border-violet-500/20 hover:border-violet-500 transition-all flex items-center gap-2">
                                    <i data-lucide="refresh-cw" class="w-4 h-4"></i> Re-scan IA
                                </button>
                            </div>
                        </div>
                    </div>

                    <!-- Slider + Summary Bar -->
                    <div class="p-4 border-b border-slate-800 bg-slate-950/20">
                        <div class="flex items-center gap-6">
                            <!-- Slider de confiança -->
                            <div class="flex items-center gap-3 flex-shrink-0">
                                <label class="text-[10px] uppercase font-bold text-slate-500 whitespace-nowrap">Threshold</label>
                                <input type="range" id="ai-review-threshold" min="0" max="100" value="80" step="5"
                                    class="w-32 h-1.5 bg-slate-700 rounded-lg appearance-none cursor-pointer accent-violet-500"
                                    oninput="document.getElementById('ai-review-threshold-val').textContent=this.value+'%'; window.filterAiReview()">
                                <span id="ai-review-threshold-val" class="text-sm font-mono font-bold text-violet-400 w-10 text-center">80%</span>
                            </div>
                            <!-- Barra de resumo -->
                            <div id="ai-review-summary" class="flex items-center gap-4 text-[10px] font-bold">
                                <span class="text-slate-400">Total: <span id="ai-review-total" class="text-white font-mono">—</span></span>
                                <span class="text-emerald-400">Acima: <span id="ai-review-above" class="font-mono">—</span></span>
                                <span class="text-amber-400">Abaixo: <span id="ai-review-below" class="font-mono">—</span></span>
                            </div>
                            <!-- Filtro: todos ou abaixo -->
                            <div class="flex items-center gap-2 ml-auto">
                                <select id="ai-review-filter-mode"
                                    onchange="window.filterAiReview()"
                                    class="bg-slate-900 border border-slate-700 rounded-lg px-3 py-1.5 text-xs text-white focus:border-violet-500 outline-none">
                                    <option value="below">Abaixo do Threshold</option>
                                    <option value="all">Todos</option>
                                    <option value="unapproved">Não Aprovados</option>
                                </select>
                            </div>
                        </div>
                    </div>

                    <!-- Tabela -->
                    <div class="overflow-x-auto">
                        <table class="w-full text-left border-collapse">
                            <thead>
                                <tr class="border-b border-slate-800 text-[10px] uppercase tracking-wider text-slate-500 bg-slate-950/40">
                                    <th class="p-3 font-bold w-12">#</th>
                                    <th class="p-3 font-bold">Medicamento</th>
                                    <th class="p-3 font-bold">Apresentação (Raw)</th>
                                    <th class="p-3 font-bold">Forma (IA)</th>
                                    <th class="p-3 font-bold">Concentração (IA)</th>
                                    <th class="p-3 font-bold w-20">Fator Emb.</th>
                                    <th class="p-3 font-bold w-16 text-center">Conf. %</th>
                                    <th class="p-3 font-bold w-24 text-center">Ações</th>
                                </tr>
                            </thead>
                            <tbody id="ai-review-table-body" class="divide-y divide-slate-800/50">
                                <tr>
                                    <td colspan="8" class="p-12 text-center text-slate-500">
                                        <i data-lucide="sparkles" class="w-8 h-8 text-violet-500/30 mx-auto mb-3"></i>
                                        <p class="text-sm">Selecione uma versão para revisar.</p>
                                    </td>
                                </tr>
                            </tbody>
                        </table>
                    </div>

                    <!-- Paginação -->
                    <div class="flex items-center justify-between p-4 border-t border-slate-800 bg-slate-950/30">
                        <span id="ai-review-page-info" class="text-[10px] text-slate-500">—</span>
                        <div class="flex items-center gap-2">
                            <button id="ai-review-prev" onclick="window.aiReviewPrevPage()"
                                class="text-xs text-slate-400 hover:text-white bg-slate-800 hover:bg-slate-700 px-3 py-1.5 rounded border border-slate-700 transition-colors disabled:opacity-30"
                                disabled>
                                <i data-lucide="chevron-left" class="w-3 h-3 inline"></i> Anterior
                            </button>
                            <button id="ai-review-next" onclick="window.aiReviewNextPage()"
                                class="text-xs text-slate-400 hover:text-white bg-slate-800 hover:bg-slate-700 px-3 py-1.5 rounded border border-slate-700 transition-colors disabled:opacity-30"
                                disabled>
                                Próxima <i data-lucide="chevron-right" class="w-3 h-3 inline"></i>
                            </button>
                        </div>
                    </div>
                </div>
            </div>
        `;
    }
};
