export const RolesView = {
    render() {
        return `
            <!-- VIEW: CARGOS GLOBAIS -->
            <div id="view-roles" class="hidden">
                <div class="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden shadow-xl min-h-[400px]">
                    <div class="p-6 border-b border-slate-800 flex justify-between items-center bg-slate-950/30">
                        <h3 class="text-lg font-bold text-white flex items-center gap-2">
                            <i data-lucide="briefcase" class="w-5 h-5 text-slate-400"></i>
                            Cargos Padrões do Sistema
                        </h3>
                        <div class="flex items-center gap-3">
                            <button onclick="window.openGlobalRoleModal()"
                                class="bg-indigo-600 hover:bg-indigo-500 text-white px-4 py-2 rounded-lg text-sm font-bold flex items-center gap-2 transition-colors">
                                <i data-lucide="plus" class="w-4 h-4"></i> Novo Cargo Global
                            </button>
                            <button onclick="window.loadGlobalRoles()"
                                class="p-2 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg transition-colors border border-transparent hover:border-slate-700"
                                title="Recarregar">
                                <i data-lucide="refresh-cw" class="w-4 h-4"></i>
                            </button>
                        </div>
                    </div>

                    <div class="overflow-x-auto" id="global-roles-container">
                        <div class="p-12 text-center text-slate-500 flex flex-col items-center">
                            <i data-lucide="loader-2" class="w-8 h-8 animate-spin text-indigo-500 mb-4"></i>
                            Carregando cargos...
                        </div>
                    </div>
                </div>
            </div>
        `;
    }
};
