export const Layout = {
    render() {
        return `
    <div id="auth-root"></div>

    <!-- SIDEBAR -->
    <aside id="main-sidebar"
        class="hidden w-64 bg-slate-900 border-r border-slate-800 flex-col z-10 transition-all duration-300">
        <div class="p-6 flex items-center gap-3 border-b border-slate-800">
            <img src="/assets/symbol.png" class="h-8 w-auto mr-2" alt="RegexMed Símbolo">
            <div>
                <h1 class="font-bold tracking-tight text-white">RegexMed</h1>
                <span
                    class="text-[10px] uppercase text-blue-400 font-bold tracking-widest bg-blue-500/10 px-1.5 py-0.5 rounded border border-blue-500/20">
                    SUPER ADMIN
                </span>
            </div>
        </div>

        <nav class="flex-1 p-4 space-y-1 overflow-y-auto custom-scrollbar">
            <a href="#" onclick="switchTab('dashboard')" id="nav-dashboard"
                class="flex items-center gap-3 px-4 py-3 rounded-lg text-sm font-medium transition-all duration-200 group bg-blue-600 text-white shadow-lg shadow-blue-900/30 border border-blue-500">
                <i data-lucide="building-2" class="w-5 h-5 text-current group-hover:text-white"></i>
                Hospitais (Clientes)
            </a>
            <a href="#" onclick="switchTab('roles')" id="nav-roles"
                class="flex items-center gap-3 px-4 py-3 rounded-lg text-sm font-medium transition-all duration-200 group text-slate-400 hover:bg-slate-900 hover:text-white border border-transparent mt-2">
                <i data-lucide="briefcase" class="w-5 h-5 text-slate-500 group-hover:text-amber-400"></i>
                Cargos Globais
            </a>
            <a href="#" onclick="switchTab('auditoria')" id="nav-auditoria"
                class="flex items-center gap-3 px-4 py-3 rounded-lg text-sm font-medium transition-all duration-200 group text-slate-400 hover:bg-slate-900 hover:text-white border border-transparent mt-2">
                <i data-lucide="history" class="w-5 h-5 text-slate-500 group-hover:text-amber-400"></i>
                Auditoria Global
            </a>
            <a href="#" onclick="switchTab('official-files')" id="nav-official-files"
                class="flex items-center gap-3 px-4 py-3 rounded-lg text-sm font-medium transition-all duration-200 group text-slate-400 hover:bg-slate-900 hover:text-white border border-transparent mt-2">
                <i data-lucide="file-json" class="w-5 h-5 text-slate-500 group-hover:text-amber-400"></i>
                Arquivos Oficiais (SUS)
            </a>
            <a href="#" onclick="switchTab('catalog-explorer')" id="nav-catalog-explorer"
                class="flex items-center gap-3 px-4 py-3 rounded-lg text-sm font-medium transition-all duration-200 group text-slate-400 hover:bg-slate-900 hover:text-white border border-transparent mt-2">
                <i data-lucide="search" class="w-5 h-5 text-slate-500 group-hover:text-amber-400"></i>
                Catálogo Global (CMED)
            </a>
            <a href="#" onclick="switchTab('catalog-cid10')" id="nav-catalog-cid10"
                class="flex items-center gap-3 px-4 py-3 rounded-lg text-sm font-medium transition-all duration-200 group text-slate-400 hover:bg-slate-900 hover:text-white border border-transparent mt-2">
                <i data-lucide="file-heart" class="w-5 h-5 text-slate-500 group-hover:text-emerald-400"></i>
                Catálogo CID-10
            </a>
            <a href="super_admin.html" id="nav-catalog-enriched"
                class="flex items-center gap-3 px-4 py-3 rounded-lg text-sm font-medium transition-all duration-200 group text-slate-400 hover:bg-slate-900 hover:text-white border border-transparent mt-2">
                <i data-lucide="pill" class="w-5 h-5 text-slate-500 group-hover:text-rose-400"></i>
                Catálogo Enriquecido (IA)
            </a>
            <a href="#" onclick="switchTab('ai-review')" id="nav-ai-review"
                class="flex items-center gap-3 px-4 py-3 rounded-lg text-sm font-medium transition-all duration-200 group text-slate-400 hover:bg-slate-900 hover:text-white border border-transparent mt-2">
                <i data-lucide="sparkles" class="w-5 h-5 text-slate-500 group-hover:text-violet-400"></i>
                Revisão IA
            </a>
            <a href="#" onclick="switchTab('audit-log')" id="nav-audit-log"
                class="flex items-center gap-3 px-4 py-3 rounded-lg text-sm font-medium transition-all duration-200 group text-slate-400 hover:bg-slate-900 hover:text-white border border-transparent mt-2">
                <i data-lucide="scroll-text" class="w-5 h-5 text-slate-500 group-hover:text-amber-400"></i>
                Auditoria
            </a>
            <div class="border-t border-slate-800 my-2"></div>
            <a href="#" onclick="switchTab('archived-institutions')" id="nav-archived-institutions"
                class="flex items-center gap-3 px-4 py-3 rounded-lg text-sm font-medium transition-all duration-200 group text-slate-500 hover:bg-slate-900 hover:text-orange-300 border border-transparent mt-1">
                <i data-lucide="archive" class="w-5 h-5 text-slate-600 group-hover:text-orange-400"></i>
                Arquivo Morto
            </a>
            <a href="index.html"
                class="flex items-center gap-3 px-4 py-3 rounded-lg text-sm font-medium transition-all duration-200 group text-slate-400 hover:bg-slate-900 hover:text-white border border-transparent mt-1">
                <i data-lucide="arrow-left" class="w-5 h-5 text-slate-500 group-hover:text-amber-400"></i>
                Sair do Admin
            </a>
        </nav>

        <div class="p-4 border-t border-slate-800 bg-slate-900/30">
            <div class="flex items-center gap-3 mb-4">
                <div id="user-avatar"
                    class="w-8 h-8 rounded-full bg-gradient-to-br from-blue-500 to-purple-600 flex items-center justify-center text-xs font-bold border border-white/10 uppercase">
                    --
                </div>
                <div class="overflow-hidden">
                    <div class="text-[10px] uppercase text-slate-500 font-bold tracking-wider">Conta Ativa</div>
                    <div id="user-email-display" class="text-xs font-bold truncate w-32 text-slate-300">...</div>
                </div>
            </div>
            <button id="btn-system-settings"
                onclick="openSystemSettings()"
                class="hidden flex items-center justify-center gap-2 text-slate-400 hover:text-white hover:bg-[#294d93]/20 text-xs w-full py-2 rounded-lg transition-colors border border-transparent hover:border-[#294d93]/30 font-bold uppercase tracking-wide mb-2">
                <i data-lucide="settings-2" class="w-3.5 h-3.5"></i> Configurações do Sistema
            </button>
            <button id="logout-btn"
                class="flex items-center justify-center gap-2 text-red-400 hover:text-red-300 hover:bg-red-500/10 text-xs w-full py-2 rounded-lg transition-colors border border-transparent hover:border-red-500/20 font-bold uppercase tracking-wide">
                <i data-lucide="log-out" class="w-3.5 h-3.5"></i> Encerrar Sessão
            </button>
        </div>
    </aside>

    <!-- ÁREA PRINCIPAL -->
    <main id="main-content" class="hidden flex-1 overflow-auto bg-slate-900 custom-scrollbar relative">
        <!-- Fundo decorativo idêntico ao React -->
        <div
            class="absolute top-0 left-0 w-full h-96 bg-gradient-to-b from-slate-800/20 to-transparent pointer-events-none">
        </div>

        <div class="relative z-10 p-8 max-w-7xl mx-auto w-full">

            <div class="flex justify-between items-center mb-8">
                <div>
                    <h2 class="text-3xl font-bold tracking-tight flex items-center gap-3 text-white" id="page-title">
                        Gestão de Hospitais
                    </h2>
                    <p class="text-slate-400 mt-1" id="page-subtitle">Crie e gerencie os espaços de trabalho dos seus
                        clientes globais.</p>
                </div>
            </div>

            <!-- VIEW CONTAINER -->
            <div id="app-views"></div>

        </div>
    </main>

    <div id="modals-root"></div>
        `;
    }
};
