export const OfficialFilesView = {
    render() {
        return `
            <!-- VIEW: ARQUIVOS OFICIAIS (SUS) -->
            <div id="view-official-files" class="hidden">
                <div class="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden shadow-xl min-h-[400px]">
                    <div class="p-6 border-b border-slate-800 flex justify-between items-center bg-slate-950/30">
                        <div>
                            <h3 class="text-lg font-bold text-white flex items-center gap-2">
                                <i data-lucide="file-json" class="w-5 h-5 text-indigo-400"></i>
                                Tabelas e Arquivos Oficiais
                            </h3>
                            <p class="text-xs text-slate-400 mt-1">Gerencie os arquivos JSON brutos utilizados para
                                tabelas globais (CBO, SIGTAP, etc).</p>
                        </div>
                        <button onclick="window.loadOfficialFiles()"
                            class="p-2 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg transition-colors border border-transparent hover:border-slate-700"
                            title="Recarregar">
                            <i data-lucide="refresh-cw" class="w-4 h-4"></i>
                        </button>
                    </div>

                    <div class="p-6">
                        <!-- UPLOAD CARDS GRID -->
                        <div class="grid grid-cols-1 md:grid-cols-2 gap-6 mb-8">

                            <!-- SIGTAP CARD -->
                            <div
                                class="bg-slate-950/50 border border-slate-800 rounded-xl p-6 shadow-inner relative overflow-hidden group">
                                <div
                                    class="absolute top-0 right-0 w-32 h-32 bg-indigo-500/5 rounded-bl-full -z-10 transition-transform group-hover:scale-110">
                                </div>
                                <div class="flex items-center gap-3 mb-4">
                                    <div
                                        class="bg-indigo-500/10 p-2.5 rounded-lg border border-indigo-500/20 text-indigo-400">
                                        <i data-lucide="file-text" class="w-5 h-5"></i>
                                    </div>
                                    <div>
                                        <h4 class="text-white font-bold text-sm">SIGTAP</h4>
                                        <p class="text-[10px] text-slate-400">Procedimentos SUS</p>
                                    </div>
                                </div>
                                <form id="form-upload-sigtap" class="flex flex-col gap-4">
                                    <input type="file" id="input-file-sigtap" required accept=".zip,.json,.csv"
                                        class="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-1.5 text-sm text-white focus:border-indigo-500 outline-none transition-colors file:mr-4 file:py-1 file:px-3 file:rounded file:border-0 file:text-xs file:font-semibold file:bg-indigo-600 file:text-white hover:file:bg-indigo-500 cursor-pointer">

                                    <div class="flex gap-4">
                                        <div class="flex-1">
                                            <label class="block text-[10px] uppercase font-bold text-slate-500 mb-1">Mês
                                                Ref.</label>
                                            <select id="input-month-sigtap"
                                                class="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white focus:border-indigo-500 outline-none transition-colors">
                                                <option value="01">01 - Jan</option>
                                                <option value="02">02 - Fev</option>
                                                <option value="03">03 - Mar</option>
                                                <option value="04">04 - Abr</option>
                                                <option value="05">05 - Mai</option>
                                                <option value="06">06 - Jun</option>
                                                <option value="07">07 - Jul</option>
                                                <option value="08">08 - Ago</option>
                                                <option value="09">09 - Set</option>
                                                <option value="10">10 - Out</option>
                                                <option value="11">11 - Nov</option>
                                                <option value="12">12 - Dez</option>
                                            </select>
                                        </div>
                                        <div class="flex-1">
                                            <label class="block text-[10px] uppercase font-bold text-slate-500 mb-1">Ano
                                                Ref.</label>
                                            <input type="number" id="input-year-sigtap" min="2020" max="2050"
                                                value="2026"
                                                class="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white focus:border-indigo-500 outline-none transition-colors">
                                        </div>
                                    </div>
                                    <button type="submit" id="btn-upload-sigtap"
                                        class="bg-slate-800 hover:bg-indigo-600 text-white px-4 py-2 rounded-lg text-sm font-bold w-full transition-colors flex justify-center items-center gap-2">
                                        <i data-lucide="upload" class="w-4 h-4"></i> Enviar SIGTAP
                                    </button>
                                </form>
                            </div>

                            <!-- TUSS CARD -->
                            <div
                                class="bg-slate-950/50 border border-slate-800 rounded-xl p-6 shadow-inner relative overflow-hidden group">
                                <div
                                    class="absolute top-0 right-0 w-32 h-32 bg-amber-500/5 rounded-bl-full -z-10 transition-transform group-hover:scale-110">
                                </div>
                                <div class="flex items-center gap-3 mb-4">
                                    <div
                                        class="bg-amber-500/10 p-2.5 rounded-lg border border-amber-500/20 text-amber-400">
                                        <i data-lucide="clipboard-list" class="w-5 h-5"></i>
                                    </div>
                                    <div>
                                        <h4 class="text-white font-bold text-sm">TUSS</h4>
                                        <p class="text-[10px] text-slate-400">Saúde Suplementar</p>
                                    </div>
                                </div>
                                <form id="form-upload-tuss" class="flex flex-col gap-4 mt-4">
                                    <input type="file" id="input-file-tuss" required accept=".json,.csv"
                                        class="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-1.5 text-sm text-white focus:border-amber-500 outline-none transition-colors file:mr-4 file:py-1 file:px-3 file:rounded file:border-0 file:text-xs file:font-semibold file:bg-amber-600 file:text-white hover:file:bg-amber-500 cursor-pointer">
                                    <button type="submit" id="btn-upload-tuss"
                                        class="bg-slate-800 hover:bg-amber-600 text-white px-4 py-2 rounded-lg text-sm font-bold w-full transition-colors flex justify-center items-center gap-2">
                                        <i data-lucide="upload" class="w-4 h-4"></i> Enviar TUSS
                                    </button>
                                </form>
                            </div>

                            <!-- CID-10 CARD -->
                            <div
                                class="bg-slate-950/50 border border-slate-800 rounded-xl p-6 shadow-inner relative overflow-hidden group">
                                <div
                                    class="absolute top-0 right-0 w-32 h-32 bg-emerald-500/5 rounded-bl-full -z-10 transition-transform group-hover:scale-110">
                                </div>
                                <div class="flex items-center gap-3 mb-4">
                                    <div
                                        class="bg-emerald-500/10 p-2.5 rounded-lg border border-emerald-500/20 text-emerald-400">
                                        <i data-lucide="activity" class="w-5 h-5"></i>
                                    </div>
                                    <div>
                                        <h4 class="text-white font-bold text-sm">CID-10</h4>
                                        <p class="text-[10px] text-slate-400">Classificação de Doenças</p>
                                    </div>
                                </div>
                                <form id="form-upload-cid10" class="flex flex-col gap-4 mt-4">
                                    <input type="file" id="input-file-cid10" required accept=".json,.csv"
                                        class="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-1.5 text-sm text-white focus:border-emerald-500 outline-none transition-colors file:mr-4 file:py-1 file:px-3 file:rounded file:border-0 file:text-xs file:font-semibold file:bg-emerald-600 file:text-white hover:file:bg-emerald-500 cursor-pointer">
                                    <button type="submit" id="btn-upload-cid10"
                                        class="bg-slate-800 hover:bg-emerald-600 text-white px-4 py-2 rounded-lg text-sm font-bold w-full transition-colors flex justify-center items-center gap-2">
                                        <i data-lucide="upload" class="w-4 h-4"></i> Enviar CID-10
                                    </button>
                                </form>
                            </div>

                            <!-- CBO CARD -->
                            <div
                                class="bg-slate-950/50 border border-slate-800 rounded-xl p-6 shadow-inner relative overflow-hidden group">
                                <div
                                    class="absolute top-0 right-0 w-32 h-32 bg-blue-500/5 rounded-bl-full -z-10 transition-transform group-hover:scale-110">
                                </div>
                                <div class="flex items-center gap-3 mb-4">
                                    <div
                                        class="bg-blue-500/10 p-2.5 rounded-lg border border-blue-500/20 text-blue-400">
                                        <i data-lucide="users" class="w-5 h-5"></i>
                                    </div>
                                    <div>
                                        <h4 class="text-white font-bold text-sm">CBO</h4>
                                        <p class="text-[10px] text-slate-400">Ocupações Brasileiras</p>
                                    </div>
                                </div>
                                <form id="form-upload-cbo" class="flex flex-col gap-4 mt-4">
                                    <input type="file" id="input-file-cbo" required accept=".json,.csv"
                                        class="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-1.5 text-sm text-white focus:border-blue-500 outline-none transition-colors file:mr-4 file:py-1 file:px-3 file:rounded file:border-0 file:text-xs file:font-semibold file:bg-blue-600 file:text-white hover:file:bg-blue-500 cursor-pointer">
                                    <button type="submit" id="btn-upload-cbo"
                                        class="bg-slate-800 hover:bg-blue-600 text-white px-4 py-2 rounded-lg text-sm font-bold w-full transition-colors flex justify-center items-center gap-2">
                                        <i data-lucide="upload" class="w-4 h-4"></i> Enviar CBO
                                    </button>
                                </form>
                            </div>
                            <!-- CMED / CATALOG CARD -->
                            <div
                                class="bg-slate-950/50 border border-slate-800 rounded-xl p-6 shadow-inner relative overflow-hidden group">
                                <div
                                    class="absolute top-0 right-0 w-32 h-32 bg-fuchsia-500/5 rounded-bl-full -z-10 transition-transform group-hover:scale-110">
                                </div>

                                <!-- Header -->
                                <div class="flex items-center justify-between mb-4">
                                    <div class="flex items-center gap-3">
                                        <div class="bg-fuchsia-500/10 p-2.5 rounded-lg border border-fuchsia-500/20 text-fuchsia-400">
                                            <i data-lucide="pill" class="w-5 h-5"></i>
                                        </div>
                                        <div>
                                            <h4 class="text-white font-bold text-sm">CMED / Catálogo</h4>
                                            <p class="text-[10px] text-slate-400">Medicamentos Nacionais ANVISA</p>
                                        </div>
                                    </div>
                                    <!-- Badge de total de medicamentos -->
                                    <span id="cmed-total-badge"
                                        class="hidden text-[10px] font-bold px-2 py-1 rounded-full bg-fuchsia-500/10 text-fuchsia-400 border border-fuchsia-500/20 whitespace-nowrap">
                                    </span>
                                </div>

                                <!-- Painel de status do último ETL run -->
                                <div id="cmed-last-run-panel" class="hidden mb-4 rounded-lg border overflow-hidden">
                                    <!-- preenchido dinamicamente por loadCmedStatus() -->
                                </div>

                                <!-- Formulário de upload -->
                                <form id="form-upload-cmed" class="flex flex-col gap-4">
                                    <label id="cmed-drop-label" class="w-full h-full flex flex-col items-center p-5 border-2 border-dashed border-slate-700 hover:border-fuchsia-500 rounded-lg cursor-pointer transition-all bg-slate-900/50 hover:bg-slate-800/50">
                                        <i data-lucide="upload-cloud" class="w-7 h-7 text-fuchsia-400 mb-2"></i>
                                        <span id="cmed-file-label" class="text-sm font-medium text-slate-300">Carregar Extrato CMED</span>
                                        <span id="cmed-file-hint" class="text-xs text-slate-500 mt-1 text-center">Formato Excel (.xlsx) ou CSV delimitado (.csv)</span>
                                        <span id="cmed-file-info" class="hidden mt-2 text-xs font-bold text-emerald-400 bg-emerald-500/10 px-3 py-1 rounded-full"></span>
                                        <input type="file" id="input-file-cmed" accept=".csv, .xlsx, .xls" class="hidden">
                                    </label>
                                    <div class="flex gap-3">
                                        <button type="submit" id="btn-upload-cmed"
                                            class="flex-1 bg-slate-800 hover:bg-fuchsia-600 text-white px-4 py-2 rounded-lg text-sm font-bold transition-colors flex justify-center items-center gap-2 border border-slate-700 hover:border-fuchsia-500">
                                            <i data-lucide="upload" class="w-4 h-4"></i> Importar Catálogo (Batch)
                                        </button>
                                        <button type="button" onclick="window.switchTab('ai-review')"
                                            class="bg-violet-500/10 hover:bg-violet-600 text-violet-400 hover:text-white px-4 py-2 rounded-lg text-sm font-bold border border-violet-500/20 hover:border-violet-500 transition-all flex items-center gap-2 justify-center">
                                            <i data-lucide="sparkles" class="w-4 h-4"></i> Revisão IA
                                        </button>
                                    </div>
                                </form>
                            </div>
                        </div>

                        <!-- LIST DIRECTORY -->
                        <h4
                            class="text-sm font-bold text-white mb-4 uppercase tracking-wider border-b border-slate-800 pb-2">
                            Arquivos Mapeados no Sistema</h4>
                        <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4" id="official-files-container">
                            <div
                                class="col-span-1 md:col-span-2 lg:col-span-3 p-12 text-center text-slate-500 flex flex-col items-center">
                                <i data-lucide="loader-2" class="w-8 h-8 animate-spin text-indigo-500 mb-4"></i>
                                Lendo configuração de tabelas do Firestore...
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        `;
    }
};
