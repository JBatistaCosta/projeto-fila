export const ArchivedInstitutionsView = {
    render() {
        return `
            <!-- VIEW: ARQUIVO MORTO DE INSTITUIÇÕES -->
            <div id="view-archived-institutions" class="hidden">
                <div class="bg-orange-500/5 border border-orange-500/20 rounded-xl p-4 mb-6 flex items-start gap-3">
                    <i data-lucide="alert-triangle" class="w-5 h-5 text-orange-400 shrink-0 mt-0.5"></i>
                    <div>
                        <p class="text-orange-300 text-sm font-semibold">Arquivo Morto — Soft Delete</p>
                        <p class="text-orange-300/60 text-xs mt-1">Unidades arquivadas não aparecem no painel principal e seus usuários não conseguem acessar o sistema. Você pode restaurá-las ou excluí-las permanentemente.</p>
                    </div>
                </div>

                <div class="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden shadow-xl">
                    <div class="p-5 border-b border-slate-800 flex items-center justify-between">
                        <div class="flex items-center gap-3">
                            <i data-lucide="archive" class="w-5 h-5 text-orange-400"></i>
                            <h2 class="font-bold text-white">Unidades Arquivadas</h2>
                            <span id="archived-count" class="text-xs bg-orange-500/10 text-orange-400 border border-orange-500/20 px-2 py-0.5 rounded-full font-mono">–</span>
                        </div>
                        <button onclick="window.loadArchivedInstitutions()" class="text-slate-500 hover:text-slate-300 text-xs flex items-center gap-1 transition-colors">
                            <i data-lucide="refresh-cw" class="w-3.5 h-3.5"></i> Atualizar
                        </button>
                    </div>

                    <div id="archived-institutions-body">
                        <div class="p-10 text-center text-slate-600 flex flex-col items-center gap-3">
                            <i data-lucide="loader-2" class="w-8 h-8 animate-spin text-slate-700"></i>
                            <span class="text-sm">Carregando...</span>
                        </div>
                    </div>
                </div>
            </div>
        `;
    }
};
