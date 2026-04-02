// src/ui/templates/regulation.js
// Módulo de Regulação — Kanban + Tabela + Histórico

export const regulation = (patients, userUid, state) => {
    return `
        <div class="animate-in fade-in duration-500" id="regulation-root">
            <div class="bg-white border border-slate-200 text-slate-800 rounded-2xl overflow-hidden shadow-xl">

                <!-- Header -->
                <div class="p-5 border-b flex justify-between items-center flex-wrap gap-3
                            bg-gradient-to-r from-purple-700 to-indigo-700 text-white">
                    <h3 class="text-xl font-bold flex items-center gap-2">
                        <span class="w-9 h-9 bg-white/20 rounded-xl flex items-center justify-center text-xl">🏥</span>
                        Regulação — Encaminhamentos
                    </h3>
                    <div class="flex items-center gap-3 flex-wrap">
                        <!-- View toggle -->
                        <div class="flex bg-white/10 rounded-xl p-1 gap-1">
                            <button id="reg-view-kanban" onclick="window._regSwitchView('kanban')"
                                class="px-3 py-1.5 text-xs font-bold rounded-lg bg-white text-purple-700 transition">
                                🗂️ Kanban
                            </button>
                            <button id="reg-view-table" onclick="window._regSwitchView('table')"
                                class="px-3 py-1.5 text-xs font-bold rounded-lg text-white/80 transition hover:bg-white/20">
                                📋 Tabela
                            </button>
                            <button id="reg-view-history" onclick="window._regSwitchView('history')"
                                class="px-3 py-1.5 text-xs font-bold rounded-lg text-white/80 transition hover:bg-white/20">
                                📁 Histórico
                            </button>
                        </div>
                        <button onclick="window._regRefresh()"
                            class="px-3 py-1.5 text-xs font-bold bg-white/20 hover:bg-white/30 rounded-lg transition flex items-center gap-1">
                            🔄 Atualizar
                        </button>
                    </div>
                </div>

                <!-- Sticky Patient Identification Card (populated by regulationModule.js) -->
                <div id="reg-patient-sticky" class="hidden sticky top-0 z-20 bg-white/95 backdrop-blur-sm border-b border-slate-200 shadow-sm">
                    <div class="px-5 py-3 flex items-center gap-4 flex-wrap">
                        <div class="flex items-center gap-2">
                            <span class="w-8 h-8 bg-purple-100 text-purple-700 rounded-lg flex items-center justify-center text-sm font-bold">👤</span>
                            <div>
                                <div id="reg-sticky-name" class="text-sm font-black text-slate-800 leading-tight"></div>
                                <div class="flex gap-3 text-[11px] text-slate-600 font-medium mt-0.5">
                                    <span id="reg-sticky-birthdate"></span>
                                    <span id="reg-sticky-age" class="font-bold text-purple-700"></span>
                                </div>
                            </div>
                        </div>
                        <div class="h-8 w-px bg-slate-200 hidden sm:block"></div>
                        <div class="flex gap-4 flex-wrap text-[11px] text-slate-700">
                            <div><span class="text-slate-400 font-bold uppercase text-[9px]">Mãe:</span> <span id="reg-sticky-mother" class="font-semibold"></span></div>
                            <div><span class="text-slate-400 font-bold uppercase text-[9px]">CPF:</span> <span id="reg-sticky-cpf" class="font-mono font-semibold"></span></div>
                            <div><span class="text-slate-400 font-bold uppercase text-[9px]">CNS:</span> <span id="reg-sticky-cns" class="font-mono font-semibold"></span></div>
                            <div><span class="text-slate-400 font-bold uppercase text-[9px]">HD (CID):</span> <span id="reg-sticky-cid" class="font-mono font-bold text-blue-700"></span></div>
                            <div><span class="text-slate-400 font-bold uppercase text-[9px]">Município/UF:</span> <span id="reg-sticky-city" class="font-semibold text-indigo-700"></span></div>
                        </div>
                        <button onclick="window._regCloseSticky()" class="ml-auto text-slate-400 hover:text-slate-600 text-lg leading-none">✕</button>
                    </div>
                </div>

                <!-- Loading -->
                <div id="reg-loading" class="p-16 text-center text-slate-500">
                    <div class="text-4xl mb-4 animate-pulse">⏳</div>
                    <p class="font-medium text-slate-600">Conectando ao módulo de regulação...</p>
                </div>

                <!-- Kanban View -->
                <div id="reg-kanban" class="hidden p-4 overflow-x-auto">
                    <div class="flex gap-4 min-w-max pb-4">

                        <!-- Pendente -->
                        <div class="w-72 flex flex-col">
                            <div class="flex items-center justify-between mb-3 px-1">
                                <div class="flex items-center gap-2">
                                    <div class="w-3 h-3 rounded-full bg-blue-500 shadow-sm shadow-blue-300"></div>
                                    <h4 class="font-bold text-slate-700 text-sm">Pendente</h4>
                                </div>
                                <span id="reg-count-pendente"
                                    class="text-xs font-bold bg-blue-100 text-blue-700 px-2 py-0.5 rounded-full">0</span>
                            </div>
                            <div id="reg-col-pendente"
                                class="reg-drop-zone flex-1 min-h-48 bg-blue-50 border-2 border-dashed border-blue-200 rounded-xl p-2 space-y-2 transition-colors"
                                ondragover="event.preventDefault(); this.classList.add('border-blue-400','bg-blue-100')"
                                ondragleave="this.classList.remove('border-blue-400','bg-blue-100')"
                                ondrop="window._regOnDrop(event,'pendente')">
                                <p class="reg-empty-msg text-center text-xs text-blue-500 py-8 font-medium">Nenhuma solicitação</p>
                            </div>
                        </div>

                        <!-- Em Processamento -->
                        <div class="w-72 flex flex-col">
                            <div class="flex items-center justify-between mb-3 px-1">
                                <div class="flex items-center gap-2">
                                    <div class="w-3 h-3 rounded-full bg-amber-500 shadow-sm shadow-amber-300"></div>
                                    <h4 class="font-bold text-slate-700 text-sm">Em Processamento</h4>
                                </div>
                                <span id="reg-count-em-processamento"
                                    class="text-xs font-bold bg-amber-100 text-amber-700 px-2 py-0.5 rounded-full">0</span>
                            </div>
                            <div id="reg-col-em-processamento"
                                class="reg-drop-zone flex-1 min-h-48 bg-amber-50 border-2 border-dashed border-amber-200 rounded-xl p-2 space-y-2 transition-colors"
                                ondragover="event.preventDefault(); this.classList.add('border-amber-400','bg-amber-100')"
                                ondragleave="this.classList.remove('border-amber-400','bg-amber-100')"
                                ondrop="window._regOnDrop(event,'em-processamento')">
                                <p class="reg-empty-msg text-center text-xs text-amber-600 py-8 font-medium">Nenhuma solicitação</p>
                            </div>
                        </div>

                        <!-- Aguardando Vaga -->
                        <div class="w-72 flex flex-col">
                            <div class="flex items-center justify-between mb-3 px-1">
                                <div class="flex items-center gap-2">
                                    <div class="w-3 h-3 rounded-full bg-purple-500 shadow-sm shadow-purple-300"></div>
                                    <h4 class="font-bold text-slate-700 text-sm">Aguardando Vaga</h4>
                                </div>
                                <span id="reg-count-aguardando-vaga"
                                    class="text-xs font-bold bg-purple-100 text-purple-700 px-2 py-0.5 rounded-full">0</span>
                            </div>
                            <div id="reg-col-aguardando-vaga"
                                class="reg-drop-zone flex-1 min-h-48 bg-purple-50 border-2 border-dashed border-purple-200 rounded-xl p-2 space-y-2 transition-colors"
                                ondragover="event.preventDefault(); this.classList.add('border-purple-400','bg-purple-100')"
                                ondragleave="this.classList.remove('border-purple-400','bg-purple-100')"
                                ondrop="window._regOnDrop(event,'aguardando-vaga')">
                                <p class="reg-empty-msg text-center text-xs text-purple-600 py-8 font-medium">Nenhuma solicitação</p>
                            </div>
                        </div>

                        <!-- Confirmado -->
                        <div class="w-72 flex flex-col">
                            <div class="flex items-center justify-between mb-3 px-1">
                                <div class="flex items-center gap-2">
                                    <div class="w-3 h-3 rounded-full bg-green-500 shadow-sm shadow-green-300"></div>
                                    <h4 class="font-bold text-slate-700 text-sm">Confirmado</h4>
                                </div>
                                <span id="reg-count-confirmado"
                                    class="text-xs font-bold bg-green-100 text-green-700 px-2 py-0.5 rounded-full">0</span>
                            </div>
                            <div id="reg-col-confirmado"
                                class="reg-drop-zone flex-1 min-h-48 bg-green-50 border-2 border-dashed border-green-200 rounded-xl p-2 space-y-2 transition-colors"
                                ondragover="event.preventDefault(); this.classList.add('border-green-400','bg-green-100')"
                                ondragleave="this.classList.remove('border-green-400','bg-green-100')"
                                ondrop="window._regOnDrop(event,'confirmado')">
                                <p class="reg-empty-msg text-center text-xs text-green-600 py-8 font-medium">Nenhuma solicitação</p>
                            </div>
                        </div>

                        <!-- Divisor de arquivo -->
                        <div class="flex items-center self-start mt-10 px-1">
                            <div class="h-32 w-px bg-slate-300 flex-shrink-0"></div>
                            <div class="ml-2 text-[10px] text-slate-500 font-bold uppercase tracking-wider" style="writing-mode:vertical-lr; transform:rotate(180deg)">
                                Encerrar
                            </div>
                        </div>

                        <!-- Concluído (zona de arquivo) -->
                        <div class="w-56 flex flex-col opacity-80 hover:opacity-100 transition-opacity">
                            <div class="flex items-center justify-between mb-3 px-1">
                                <div class="flex items-center gap-2">
                                    <div class="w-3 h-3 rounded-full bg-emerald-500 shadow-sm shadow-emerald-300"></div>
                                    <h4 class="font-bold text-slate-600 text-sm">✅ Concluído</h4>
                                </div>
                            </div>
                            <div id="reg-col-concluido"
                                class="reg-drop-zone flex-1 min-h-48 bg-emerald-50 border-2 border-dashed border-emerald-300 rounded-xl p-2 flex flex-col items-center justify-center gap-2 text-center transition-colors cursor-copy"
                                ondragover="event.preventDefault(); this.classList.add('border-emerald-400','bg-emerald-100')"
                                ondragleave="this.classList.remove('border-emerald-400','bg-emerald-100')"
                                ondrop="window._regOnDrop(event,'concluido')">
                                <div class="text-3xl">✅</div>
                                <p class="text-xs text-emerald-700 font-bold">Solte aqui para<br>concluir e arquivar</p>
                            </div>
                        </div>

                        <!-- Cancelado (zona de arquivo) -->
                        <div class="w-56 flex flex-col opacity-80 hover:opacity-100 transition-opacity">
                            <div class="flex items-center justify-between mb-3 px-1">
                                <div class="flex items-center gap-2">
                                    <div class="w-3 h-3 rounded-full bg-red-400 shadow-sm shadow-red-300"></div>
                                    <h4 class="font-bold text-slate-600 text-sm">❌ Cancelado</h4>
                                </div>
                            </div>
                            <div id="reg-col-cancelado"
                                class="reg-drop-zone flex-1 min-h-48 bg-red-50 border-2 border-dashed border-red-300 rounded-xl p-2 flex flex-col items-center justify-center gap-2 text-center transition-colors cursor-copy"
                                ondragover="event.preventDefault(); this.classList.add('border-red-400','bg-red-100')"
                                ondragleave="this.classList.remove('border-red-400','bg-red-100')"
                                ondrop="window._regOnDrop(event,'cancelado')">
                                <div class="text-3xl">❌</div>
                                <p class="text-xs text-red-600 font-bold">Solte aqui para<br>cancelar e arquivar</p>
                            </div>
                        </div>

                    </div>
                </div>

                <!-- Table View (ativos) -->
                <div id="reg-table" class="hidden p-4">
                    <div class="flex justify-between items-center mb-4 flex-wrap gap-3">
                        <div class="flex gap-2 flex-wrap">
                            <button onclick="window._regTableFilter('all')"
                                class="reg-filter-btn px-3 py-1 text-xs font-bold rounded-lg bg-purple-600 text-white transition"
                                data-filter="all">Todos</button>
                            <button onclick="window._regTableFilter('pendente')"
                                class="reg-filter-btn px-3 py-1 text-xs font-bold rounded-lg bg-slate-200 text-slate-700 transition hover:bg-slate-300"
                                data-filter="pendente">Pendente</button>
                            <button onclick="window._regTableFilter('em-processamento')"
                                class="reg-filter-btn px-3 py-1 text-xs font-bold rounded-lg bg-slate-200 text-slate-700 transition hover:bg-slate-300"
                                data-filter="em-processamento">Em Processamento</button>
                            <button onclick="window._regTableFilter('aguardando-vaga')"
                                class="reg-filter-btn px-3 py-1 text-xs font-bold rounded-lg bg-slate-200 text-slate-700 transition hover:bg-slate-300"
                                data-filter="aguardando-vaga">Aguardando Vaga</button>
                            <button onclick="window._regTableFilter('confirmado')"
                                class="reg-filter-btn px-3 py-1 text-xs font-bold rounded-lg bg-slate-200 text-slate-700 transition hover:bg-slate-300"
                                data-filter="confirmado">Confirmado</button>
                        </div>
                        <span id="reg-table-total" class="text-xs text-slate-500 font-medium"></span>
                    </div>
                    <div class="overflow-x-auto rounded-xl border border-slate-200">
                        <table class="w-full text-sm">
                            <thead>
                                <tr class="bg-slate-50 border-b">
                                    <th class="text-left p-3 text-xs font-bold text-slate-600 uppercase tracking-wider">Paciente</th>
                                    <th class="text-left p-3 text-xs font-bold text-slate-600 uppercase tracking-wider">Prioridade</th>
                                    <th class="text-left p-3 text-xs font-bold text-slate-600 uppercase tracking-wider">Tipo</th>
                                    <th class="text-left p-3 text-xs font-bold text-slate-600 uppercase tracking-wider">Especialidade</th>
                                    <th class="text-left p-3 text-xs font-bold text-slate-600 uppercase tracking-wider">Status</th>
                                    <th class="text-left p-3 text-xs font-bold text-slate-600 uppercase tracking-wider">Tempo</th>
                                    <th class="text-left p-3 text-xs font-bold text-slate-600 uppercase tracking-wider">Ações</th>
                                    <th class="text-left p-3 text-xs font-bold text-slate-600 uppercase tracking-wider">Arquivar</th>
                                </tr>
                            </thead>
                            <tbody id="reg-table-body">
                                <tr><td colspan="8" class="text-center text-slate-500 py-12">Carregando...</td></tr>
                            </tbody>
                        </table>
                    </div>
                    <div id="reg-table-pagination" class="flex justify-center items-center gap-2 mt-4 flex-wrap"></div>
                </div>

                <!-- History View -->
                <div id="reg-history" class="hidden p-4">
                    <!-- Filtros de pesquisa -->
                    <div class="bg-slate-50 border border-slate-200 rounded-xl p-4 mb-4">
                        <p class="text-xs font-bold text-slate-700 uppercase mb-3 flex items-center gap-1">
                            🔍 Pesquisar no Histórico
                        </p>
                        <div class="grid grid-cols-2 md:grid-cols-4 gap-3">
                            <div>
                                <label class="text-[10px] text-slate-600 font-bold uppercase block mb-1">Nome do Paciente</label>
                                <input type="text" id="reg-hist-name" placeholder="Buscar por nome..."
                                    class="w-full border border-slate-300 rounded-lg p-2 text-xs text-slate-800 focus:ring-2 focus:ring-purple-400 outline-none"
                                    oninput="window._regHistSearch()">
                            </div>
                            <div>
                                <label class="text-[10px] text-slate-600 font-bold uppercase block mb-1">Médico Solicitante</label>
                                <input type="text" id="reg-hist-doctor" placeholder="Nome do médico..."
                                    class="w-full border border-slate-300 rounded-lg p-2 text-xs text-slate-800 focus:ring-2 focus:ring-purple-400 outline-none"
                                    oninput="window._regHistSearch()">
                            </div>
                            <div>
                                <label class="text-[10px] text-slate-600 font-bold uppercase block mb-1">Encerrado a partir de</label>
                                <input type="date" id="reg-hist-date-from"
                                    class="w-full border border-slate-300 rounded-lg p-2 text-xs text-slate-800 focus:ring-2 focus:ring-purple-400 outline-none"
                                    onchange="window._regHistSearch()">
                            </div>
                            <div>
                                <label class="text-[10px] text-slate-600 font-bold uppercase block mb-1">Encerrado até</label>
                                <input type="date" id="reg-hist-date-to"
                                    class="w-full border border-slate-300 rounded-lg p-2 text-xs text-slate-800 focus:ring-2 focus:ring-purple-400 outline-none"
                                    onchange="window._regHistSearch()">
                            </div>
                        </div>
                    </div>

                    <div class="flex justify-between items-center mb-3">
                        <h4 class="text-sm font-bold text-slate-700 flex items-center gap-2">
                            📁 Histórico de Regulação
                        </h4>
                        <span id="reg-history-total" class="text-xs text-slate-500 font-medium"></span>
                    </div>

                    <div class="overflow-x-auto rounded-xl border border-slate-200">
                        <table class="w-full text-sm">
                            <thead>
                                <tr class="bg-slate-50 border-b">
                                    <th class="text-left p-3 text-xs font-bold text-slate-600 uppercase tracking-wider">Paciente</th>
                                    <th class="text-left p-3 text-xs font-bold text-slate-600 uppercase tracking-wider">Tipo</th>
                                    <th class="text-left p-3 text-xs font-bold text-slate-600 uppercase tracking-wider">Especialidade</th>
                                    <th class="text-left p-3 text-xs font-bold text-slate-600 uppercase tracking-wider">Prioridade</th>
                                    <th class="text-left p-3 text-xs font-bold text-slate-600 uppercase tracking-wider">Desfecho</th>
                                    <th class="text-left p-3 text-xs font-bold text-slate-600 uppercase tracking-wider">Encerramento</th>
                                    <th class="text-left p-3 text-xs font-bold text-slate-600 uppercase tracking-wider">Detalhes</th>
                                </tr>
                            </thead>
                            <tbody id="reg-history-body">
                                <tr><td colspan="7" class="text-center text-slate-500 py-12 italic text-sm">
                                    Clique em "📁 Histórico" para carregar os registros arquivados.
                                </td></tr>
                            </tbody>
                        </table>
                    </div>
                    <div id="reg-history-pagination" class="flex justify-center items-center gap-2 mt-4 flex-wrap"></div>
                </div>

            </div>
        </div>
    `;
};
