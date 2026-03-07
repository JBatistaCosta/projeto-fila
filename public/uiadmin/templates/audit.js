export const AuditView = {
    render() {
        return `
            <!-- VIEW: AUDITORIA -->
            <div id="view-auditoria" class="hidden">
                <div class="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden shadow-xl min-h-[400px]">
                    <div class="p-6 border-b border-slate-800 flex justify-between items-center bg-slate-950/30">
                        <h3 class="text-lg font-bold text-white flex items-center gap-2">
                            <i data-lucide="history" class="w-5 h-5 text-slate-400"></i>
                            Histórico Global
                        </h3>
                        <button onclick="window.loadGlobalAudit()"
                            class="p-2 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg transition-colors border border-transparent hover:border-slate-700"
                            title="Recarregar">
                            <i data-lucide="refresh-cw" class="w-4 h-4"></i>
                        </button>
                    </div>

                    <div class="overflow-x-auto" id="audit-table-container">
                        <div class="p-12 text-center text-slate-500 flex flex-col items-center">
                            <i data-lucide="loader-2" class="w-8 h-8 animate-spin text-indigo-500 mb-4"></i>
                            Carregando logs...
                        </div>
                    </div>
                </div>
            </div>
        `;
    }
};
