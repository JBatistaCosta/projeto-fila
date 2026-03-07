export const DashboardView = {
    render() {
        return `
            <!-- VIEW: DASHBOARD (HOSPITAIS) -->
            <div id="view-dashboard" class="block">

                <!-- CARDS DE MÉTRICAS -->
                <div class="grid grid-cols-3 gap-6 mb-8">
                    <div
                        class="bg-slate-900/50 border border-slate-800 p-6 rounded-2xl flex items-center gap-4 shadow-sm">
                        <div class="bg-indigo-500/10 p-3 rounded-xl border border-indigo-500/20 text-indigo-400">
                            <i data-lucide="building" class="w-6 h-6"></i>
                        </div>
                        <div>
                            <div class="text-2xl font-bold text-white" id="total-institutions-count">--</div>
                            <div class="text-xs text-slate-500 font-bold uppercase tracking-wider">Hospitais Ativos
                            </div>
                        </div>
                    </div>
                </div>

                <div class="grid grid-cols-1 lg:grid-cols-3 gap-8 pb-12">
                    <!-- FORMULÁRIO DE CRIAÇÃO -->
                    <div class="col-span-1">
                        <div class="bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-xl sticky top-8">
                            <h3
                                class="text-lg font-bold text-white mb-4 flex items-center gap-2 border-b border-slate-800 pb-4">
                                <i data-lucide="plus-circle" class="w-5 h-5 text-indigo-400"></i>
                                Novo Cliente
                            </h3>

                            <form id="create-institution-form" class="space-y-4 pt-2">
                                <div>
                                    <label class="block text-[10px] uppercase font-bold text-slate-500 mb-1">Nome da
                                        Instituição (Fantasia)</label>
                                    <input type="text" id="inst-name" required placeholder="Ex: Hospital Santa Maria"
                                        class="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2.5 text-sm text-white focus:border-indigo-500 outline-none transition-colors">
                                </div>

                                <hr class="border-slate-800 my-4">

                                <h4 class="text-xs font-bold text-slate-400 uppercase tracking-wider mb-2">Administrador
                                    Raiz</h4>
                                <p class="text-[10px] text-slate-500 mb-3 leading-relaxed">Conta corporativa primária.
                                    Terá
                                    poder de \`SYS_ADMIN\` sobre a nova instância.</p>

                                <div>
                                    <label class="block text-[10px] uppercase font-bold text-slate-500 mb-1">E-mail
                                        Corporativo</label>
                                    <input type="email" id="admin-email" required placeholder="diretor@hospital.com"
                                        class="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2.5 text-sm text-white focus:border-indigo-500 outline-none transition-colors">
                                </div>
                                <div>
                                    <label class="block text-[10px] uppercase font-bold text-slate-500 mb-1">Senha
                                        Provisória</label>
                                    <input type="password" id="admin-password" required minlength="6"
                                        placeholder="******"
                                        class="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2.5 text-sm text-white focus:border-indigo-500 outline-none transition-colors">
                                </div>

                                <button type="submit"
                                    class="w-full mt-6 bg-indigo-600 hover:bg-indigo-500 text-white px-4 py-2.5 rounded-lg font-bold flex items-center justify-center gap-2 transition-colors">
                                    <i data-lucide="save" class="w-4 h-4"></i> Provisionar Espaço
                                </button>
                            </form>
                        </div>
                    </div>

                    <!-- TABELA DE RESULTADOS -->
                    <div class="col-span-1 lg:col-span-2">
                        <div
                            class="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden shadow-xl min-h-[400px]">
                            <div
                                class="p-6 border-b border-slate-800 flex justify-between items-center bg-slate-950/30">
                                <h3 class="text-lg font-bold text-white flex items-center gap-2">
                                    <i data-lucide="server" class="w-5 h-5 text-slate-400"></i>
                                    Instâncias Provisionadas
                                </h3>
                                <button onclick="window.loadInstitutions()"
                                    class="p-2 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg transition-colors border border-transparent hover:border-slate-700"
                                    title="Recarregar Servidor">
                                    <i data-lucide="refresh-cw" class="w-4 h-4"></i>
                                </button>
                            </div>

                            <div class="overflow-x-auto" id="institutions-table-container">
                                <div class="p-12 text-center text-slate-500 flex flex-col items-center">
                                    <i data-lucide="loader-2" class="w-8 h-8 animate-spin text-indigo-500 mb-4"></i>
                                    Carregando dados da rede...
                                </div>
                            </div>
                        </div>
                    </div>
                </div>

            </div>
        `;
    }
};
