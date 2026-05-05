export const AiReviewView = {
    render() {
        return `
            <!-- VIEW: REVISÃO IA DO CATÁLOGO -->
            <div id="view-ai-review" class="hidden">
                <div class="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden shadow-xl min-h-[400px]">
                    <!-- Header -->
                    <div class="p-6 border-b border-slate-800 bg-slate-950/30">
                        <div class="flex items-center justify-between flex-wrap gap-3">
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
                                        <span class="mx-2 text-slate-700">|</span>
                                        <kbd class="text-[10px] bg-slate-800 border border-slate-700 px-1 rounded">A</kbd> Aprovar
                                        <kbd class="text-[10px] bg-slate-800 border border-slate-700 px-1 rounded ml-1">R</kbd> Rejeitar
                                        <kbd class="text-[10px] bg-slate-800 border border-slate-700 px-1 rounded ml-1">↑↓</kbd> Navegar
                                    </p>
                                </div>
                            </div>
                            <div class="flex items-center gap-2 flex-wrap">
                                <button onclick="window.exportAiReviewCsv()"
                                    class="text-xs font-bold text-emerald-400 hover:text-white bg-emerald-500/10 hover:bg-emerald-600 px-3 py-2 rounded-lg border border-emerald-500/20 hover:border-emerald-500 transition-all flex items-center gap-2">
                                    <i data-lucide="download" class="w-4 h-4"></i> Exportar CSV
                                </button>
                                <button id="ai-review-bulk-approve" onclick="window.bulkApproveAiReview()"
                                    class="text-xs font-bold text-sky-400 hover:text-white bg-sky-500/10 hover:bg-sky-600 px-3 py-2 rounded-lg border border-sky-500/20 hover:border-sky-500 transition-all flex items-center gap-2">
                                    <i data-lucide="check-check" class="w-4 h-4"></i> Aprovar Visíveis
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

                    <!-- Barra de filtros -->
                    <div class="p-4 border-b border-slate-800 bg-slate-950/20 space-y-3">
                        <!-- Linha 1: threshold + resumo + modo -->
                        <div class="flex items-center gap-4 flex-wrap">
                            <div class="flex items-center gap-3 flex-shrink-0">
                                <label class="text-[10px] uppercase font-bold text-slate-500 whitespace-nowrap">Threshold</label>
                                <input type="range" id="ai-review-threshold" min="0" max="100" value="80" step="5"
                                    class="w-32 h-1.5 bg-slate-700 rounded-lg appearance-none cursor-pointer accent-violet-500"
                                    oninput="document.getElementById('ai-review-threshold-val').textContent=this.value+'%'; window.filterAiReview()">
                                <span id="ai-review-threshold-val" class="text-sm font-mono font-bold text-violet-400 w-10 text-center">80%</span>
                            </div>
                            <div id="ai-review-summary" class="flex items-center gap-4 text-[10px] font-bold">
                                <span class="text-slate-400">Total: <span id="ai-review-total" class="text-white font-mono">—</span></span>
                                <span class="text-emerald-400">Acima: <span id="ai-review-above" class="font-mono">—</span></span>
                                <span class="text-amber-400">Abaixo: <span id="ai-review-below" class="font-mono">—</span></span>
                            </div>
                            <div class="flex items-center gap-2 ml-auto flex-wrap">
                                <select id="ai-review-filter-mode" onchange="window.filterAiReview()"
                                    class="bg-slate-900 border border-slate-700 rounded-lg px-3 py-1.5 text-xs text-white focus:border-violet-500 outline-none">
                                    <option value="below">Abaixo do Threshold</option>
                                    <option value="all">Todos</option>
                                    <option value="unapproved">Não Aprovados</option>
                                    <option value="no_substances">Sem Substâncias</option>
                                    <option value="parse_error">Erro de Parse</option>
                                    <option value="no_route">Sem Via</option>
                                </select>
                                <select id="ai-review-filter-route" onchange="window.filterAiReview()"
                                    class="bg-slate-900 border border-slate-700 rounded-lg px-3 py-1.5 text-xs text-white focus:border-violet-500 outline-none">
                                    <option value="">Todas as vias</option>
                                    <option value="oral">Oral</option>
                                    <option value="injetável">Injetável</option>
                                    <option value="tópico">Tópico</option>
                                    <option value="inalatório">Inalatório</option>
                                    <option value="retal">Retal</option>
                                    <option value="oftálmico">Oftálmico</option>
                                    <option value="otológico">Otológico</option>
                                    <option value="nasal">Nasal</option>
                                    <option value="sublingual">Sublingual</option>
                                    <option value="transdérmico">Transdérmico</option>
                                    <option value="vaginal">Vaginal</option>
                                    <option value="bucal">Bucal</option>
                                </select>
                                <input type="text" id="ai-review-filter-form" placeholder="Filtrar forma..." oninput="window.filterAiReview()"
                                    class="bg-slate-900 border border-slate-700 rounded-lg px-3 py-1.5 text-xs text-white focus:border-violet-500 outline-none w-36">
                                <input type="text" id="ai-review-search" placeholder="Buscar nome/apresentação..." oninput="window.filterAiReview()"
                                    class="bg-slate-900 border border-slate-700 rounded-lg px-3 py-1.5 text-xs text-white focus:border-violet-500 outline-none w-52">
                            </div>
                        </div>
                        <!-- Linha 2: faixa de confiança -->
                        <div class="flex items-center gap-4 flex-wrap text-[10px] text-slate-400">
                            <span class="uppercase font-bold text-slate-500">Faixa confiança:</span>
                            <label class="flex items-center gap-1">
                                Min <input type="number" id="ai-conf-min" value="0" min="0" max="100" step="5"
                                    oninput="window.filterAiReview()"
                                    class="w-14 bg-slate-800 border border-slate-700 rounded px-2 py-1 text-white text-xs outline-none focus:border-violet-500">%
                            </label>
                            <label class="flex items-center gap-1">
                                Máx <input type="number" id="ai-conf-max" value="100" min="0" max="100" step="5"
                                    oninput="window.filterAiReview()"
                                    class="w-14 bg-slate-800 border border-slate-700 rounded px-2 py-1 text-white text-xs outline-none focus:border-violet-500">%
                            </label>
                            <span id="ai-review-filtered-count" class="ml-auto text-slate-500 font-mono">—</span>
                        </div>
                    </div>

                    <!-- Tabela -->
                    <div class="overflow-x-auto overflow-y-auto custom-scrollbar" style="max-height: 65vh;">
                        <table class="w-full text-left border-collapse min-w-[900px]">
                            <thead class="sticky top-0 z-20">
                                <tr class="border-b border-slate-800 text-[10px] uppercase tracking-wider text-slate-500 bg-slate-950">
                                    <th class="p-3 font-bold w-10 sticky left-0 bg-slate-950">#</th>
                                    <th class="p-3 font-bold min-w-[180px]">Medicamento</th>
                                    <th class="p-3 font-bold min-w-[200px]">Apresentação (Raw)</th>
                                    <th class="p-3 font-bold min-w-[160px]">Forma IA vs Regex</th>
                                    <th class="p-3 font-bold min-w-[140px]">Concentração IA</th>
                                    <th class="p-3 font-bold w-20">Emb.</th>
                                    <th class="p-3 font-bold w-20">Volume</th>
                                    <th class="p-3 font-bold w-20">Via</th>
                                    <th class="p-3 font-bold w-16 text-center">Conf.</th>
                                    <th class="p-3 font-bold w-20">Idade</th>
                                    <th class="p-3 font-bold w-24 text-center">Ações</th>
                                </tr>
                            </thead>
                            <tbody id="ai-review-table-body" class="divide-y divide-slate-800/50">
                                <tr>
                                    <td colspan="11" class="p-12 text-center text-slate-500">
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
