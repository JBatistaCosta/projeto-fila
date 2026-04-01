// src/ui/templates/regulation.js
// Módulo de Regulação — Kanban + Tabela + Histórico

export const regulation = (patients, userUid, state) => {
    return `
        <div class="animate-in fade-in duration-500" id="regulation-root">
            <div class="bg-white border text-gray-800 rounded-2xl overflow-hidden shadow-xl">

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

                <!-- Loading -->
                <div id="reg-loading" class="p-16 text-center text-gray-400">
                    <div class="text-4xl mb-4 animate-pulse">⏳</div>
                    <p class="font-medium">Conectando ao módulo de regulação...</p>
                </div>

                <!-- Kanban View -->
                <div id="reg-kanban" class="hidden p-4 overflow-x-auto">
                    <div class="flex gap-4 min-w-max pb-4">

                        <!-- Pendente -->
                        <div class="w-72 flex flex-col">
                            <div class="flex items-center justify-between mb-3 px-1">
                                <div class="flex items-center gap-2">
                                    <div class="w-3 h-3 rounded-full bg-blue-500 shadow-sm shadow-blue-300"></div>
                                    <h4 class="font-bold text-gray-700 text-sm">Pendente</h4>
                                </div>
                                <span id="reg-count-pendente"
                                    class="text-xs font-bold bg-blue-100 text-blue-700 px-2 py-0.5 rounded-full">0</span>
                            </div>
                            <div id="reg-col-pendente"
                                class="reg-drop-zone flex-1 min-h-48 bg-blue-50/50 border-2 border-dashed border-blue-200 rounded-xl p-2 space-y-2 transition-colors"
                                ondragover="event.preventDefault(); this.classList.add('border-blue-400','bg-blue-100/70')"
                                ondragleave="this.classList.remove('border-blue-400','bg-blue-100/70')"
                                ondrop="window._regOnDrop(event,'pendente')">
                                <p class="reg-empty-msg text-center text-xs text-blue-300 py-8">Nenhuma solicitação</p>
                            </div>
                        </div>

                        <!-- Em Processamento -->
                        <div class="w-72 flex flex-col">
                            <div class="flex items-center justify-between mb-3 px-1">
                                <div class="flex items-center gap-2">
                                    <div class="w-3 h-3 rounded-full bg-amber-500 shadow-sm shadow-amber-300"></div>
                                    <h4 class="font-bold text-gray-700 text-sm">Em Processamento</h4>
                                </div>
                                <span id="reg-count-em-processamento"
                                    class="text-xs font-bold bg-amber-100 text-amber-700 px-2 py-0.5 rounded-full">0</span>
                            </div>
                            <div id="reg-col-em-processamento"
                                class="reg-drop-zone flex-1 min-h-48 bg-amber-50/50 border-2 border-dashed border-amber-200 rounded-xl p-2 space-y-2 transition-colors"
                                ondragover="event.preventDefault(); this.classList.add('border-amber-400','bg-amber-100/70')"
                                ondragleave="this.classList.remove('border-amber-400','bg-amber-100/70')"
                                ondrop="window._regOnDrop(event,'em-processamento')">
                                <p class="reg-empty-msg text-center text-xs text-amber-300 py-8">Nenhuma solicitação</p>
                            </div>
                        </div>

                        <!-- Aguardando Vaga -->
                        <div class="w-72 flex flex-col">
                            <div class="flex items-center justify-between mb-3 px-1">
                                <div class="flex items-center gap-2">
                                    <div class="w-3 h-3 rounded-full bg-purple-500 shadow-sm shadow-purple-300"></div>
                                    <h4 class="font-bold text-gray-700 text-sm">Aguardando Vaga</h4>
                                </div>
                                <span id="reg-count-aguardando-vaga"
                                    class="text-xs font-bold bg-purple-100 text-purple-700 px-2 py-0.5 rounded-full">0</span>
                            </div>
                            <div id="reg-col-aguardando-vaga"
                                class="reg-drop-zone flex-1 min-h-48 bg-purple-50/50 border-2 border-dashed border-purple-200 rounded-xl p-2 space-y-2 transition-colors"
                                ondragover="event.preventDefault(); this.classList.add('border-purple-400','bg-purple-100/70')"
                                ondragleave="this.classList.remove('border-purple-400','bg-purple-100/70')"
                                ondrop="window._regOnDrop(event,'aguardando-vaga')">
                                <p class="reg-empty-msg text-center text-xs text-purple-300 py-8">Nenhuma solicitação</p>
                            </div>
                        </div>

                        <!-- Confirmado -->
                        <div class="w-72 flex flex-col">
                            <div class="flex items-center justify-between mb-3 px-1">
                                <div class="flex items-center gap-2">
                                    <div class="w-3 h-3 rounded-full bg-green-500 shadow-sm shadow-green-300"></div>
                                    <h4 class="font-bold text-gray-700 text-sm">Confirmado</h4>
                                </div>
                                <span id="reg-count-confirmado"
                                    class="text-xs font-bold bg-green-100 text-green-700 px-2 py-0.5 rounded-full">0</span>
                            </div>
                            <div id="reg-col-confirmado"
                                class="reg-drop-zone flex-1 min-h-48 bg-green-50/50 border-2 border-dashed border-green-200 rounded-xl p-2 space-y-2 transition-colors"
                                ondragover="event.preventDefault(); this.classList.add('border-green-400','bg-green-100/70')"
                                ondragleave="this.classList.remove('border-green-400','bg-green-100/70')"
                                ondrop="window._regOnDrop(event,'confirmado')">
                                <p class="reg-empty-msg text-center text-xs text-green-300 py-8">Nenhuma solicitação</p>
                            </div>
                        </div>

                        <!-- Divisor de arquivo -->
                        <div class="flex items-center self-start mt-10 px-1">
                            <div class="h-32 w-px bg-gray-300 flex-shrink-0"></div>
                            <div class="ml-2 text-[10px] text-gray-400 font-bold uppercase tracking-wider" style="writing-mode:vertical-lr; transform:rotate(180deg)">
                                Encerrar
                            </div>
                        </div>

                        <!-- Concluído (zona de arquivo) -->
                        <div class="w-56 flex flex-col opacity-80 hover:opacity-100 transition-opacity">
                            <div class="flex items-center justify-between mb-3 px-1">
                                <div class="flex items-center gap-2">
                                    <div class="w-3 h-3 rounded-full bg-emerald-500 shadow-sm shadow-emerald-300"></div>
                                    <h4 class="font-bold text-gray-600 text-sm">✅ Concluído</h4>
                                </div>
                            </div>
                            <div id="reg-col-concluido"
                                class="reg-drop-zone flex-1 min-h-48 bg-emerald-50/70 border-2 border-dashed border-emerald-300 rounded-xl p-2 flex flex-col items-center justify-center gap-2 text-center transition-colors cursor-copy"
                                ondragover="event.preventDefault(); this.classList.add('border-emerald-400','bg-emerald-100/70')"
                                ondragleave="this.classList.remove('border-emerald-400','bg-emerald-100/70')"
                                ondrop="window._regOnDrop(event,'concluido')">
                                <div class="text-3xl">✅</div>
                                <p class="text-xs text-emerald-600 font-bold">Solte aqui para<br>concluir e arquivar</p>
                            </div>
                        </div>

                        <!-- Cancelado (zona de arquivo) -->
                        <div class="w-56 flex flex-col opacity-80 hover:opacity-100 transition-opacity">
                            <div class="flex items-center justify-between mb-3 px-1">
                                <div class="flex items-center gap-2">
                                    <div class="w-3 h-3 rounded-full bg-red-400 shadow-sm shadow-red-300"></div>
                                    <h4 class="font-bold text-gray-600 text-sm">❌ Cancelado</h4>
                                </div>
                            </div>
                            <div id="reg-col-cancelado"
                                class="reg-drop-zone flex-1 min-h-48 bg-red-50/70 border-2 border-dashed border-red-300 rounded-xl p-2 flex flex-col items-center justify-center gap-2 text-center transition-colors cursor-copy"
                                ondragover="event.preventDefault(); this.classList.add('border-red-400','bg-red-100/70')"
                                ondragleave="this.classList.remove('border-red-400','bg-red-100/70')"
                                ondrop="window._regOnDrop(event,'cancelado')">
                                <div class="text-3xl">❌</div>
                                <p class="text-xs text-red-500 font-bold">Solte aqui para<br>cancelar e arquivar</p>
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
                                class="reg-filter-btn px-3 py-1 text-xs font-bold rounded-lg bg-gray-200 text-gray-700 transition hover:bg-gray-300"
                                data-filter="pendente">Pendente</button>
                            <button onclick="window._regTableFilter('em-processamento')"
                                class="reg-filter-btn px-3 py-1 text-xs font-bold rounded-lg bg-gray-200 text-gray-700 transition hover:bg-gray-300"
                                data-filter="em-processamento">Em Processamento</button>
                            <button onclick="window._regTableFilter('aguardando-vaga')"
                                class="reg-filter-btn px-3 py-1 text-xs font-bold rounded-lg bg-gray-200 text-gray-700 transition hover:bg-gray-300"
                                data-filter="aguardando-vaga">Aguardando Vaga</button>
                            <button onclick="window._regTableFilter('confirmado')"
                                class="reg-filter-btn px-3 py-1 text-xs font-bold rounded-lg bg-gray-200 text-gray-700 transition hover:bg-gray-300"
                                data-filter="confirmado">Confirmado</button>
                        </div>
                        <span id="reg-table-total" class="text-xs text-gray-400 font-medium"></span>
                    </div>
                    <div class="overflow-x-auto rounded-xl border border-gray-200">
                        <table class="w-full text-sm">
                            <thead>
                                <tr class="bg-gray-50 border-b">
                                    <th class="text-left p-3 text-xs font-bold text-gray-500 uppercase tracking-wider">Paciente</th>
                                    <th class="text-left p-3 text-xs font-bold text-gray-500 uppercase tracking-wider">Prioridade</th>
                                    <th class="text-left p-3 text-xs font-bold text-gray-500 uppercase tracking-wider">Tipo</th>
                                    <th class="text-left p-3 text-xs font-bold text-gray-500 uppercase tracking-wider">Especialidade</th>
                                    <th class="text-left p-3 text-xs font-bold text-gray-500 uppercase tracking-wider">Status</th>
                                    <th class="text-left p-3 text-xs font-bold text-gray-500 uppercase tracking-wider">Tempo</th>
                                    <th class="text-left p-3 text-xs font-bold text-gray-500 uppercase tracking-wider">Ações</th>
                                    <th class="text-left p-3 text-xs font-bold text-gray-500 uppercase tracking-wider">Arquivar</th>
                                </tr>
                            </thead>
                            <tbody id="reg-table-body">
                                <tr><td colspan="8" class="text-center text-gray-400 py-12">Carregando...</td></tr>
                            </tbody>
                        </table>
                    </div>
                    <div id="reg-table-pagination" class="flex justify-center items-center gap-2 mt-4 flex-wrap"></div>
                </div>

                <!-- History View -->
                <div id="reg-history" class="hidden p-4">
                    <!-- Filtros de pesquisa -->
                    <div class="bg-gray-50 border border-gray-200 rounded-xl p-4 mb-4">
                        <p class="text-xs font-bold text-gray-600 uppercase mb-3 flex items-center gap-1">
                            🔍 Pesquisar no Histórico
                        </p>
                        <div class="grid grid-cols-2 md:grid-cols-4 gap-3">
                            <div>
                                <label class="text-[10px] text-gray-500 font-bold uppercase block mb-1">Nome do Paciente</label>
                                <input type="text" id="reg-hist-name" placeholder="Buscar por nome..."
                                    class="w-full border border-gray-300 rounded-lg p-2 text-xs focus:ring-2 focus:ring-purple-400 outline-none"
                                    oninput="window._regHistSearch()">
                            </div>
                            <div>
                                <label class="text-[10px] text-gray-500 font-bold uppercase block mb-1">Médico Solicitante</label>
                                <input type="text" id="reg-hist-doctor" placeholder="Nome do médico..."
                                    class="w-full border border-gray-300 rounded-lg p-2 text-xs focus:ring-2 focus:ring-purple-400 outline-none"
                                    oninput="window._regHistSearch()">
                            </div>
                            <div>
                                <label class="text-[10px] text-gray-500 font-bold uppercase block mb-1">Encerrado a partir de</label>
                                <input type="date" id="reg-hist-date-from"
                                    class="w-full border border-gray-300 rounded-lg p-2 text-xs focus:ring-2 focus:ring-purple-400 outline-none"
                                    onchange="window._regHistSearch()">
                            </div>
                            <div>
                                <label class="text-[10px] text-gray-500 font-bold uppercase block mb-1">Encerrado até</label>
                                <input type="date" id="reg-hist-date-to"
                                    class="w-full border border-gray-300 rounded-lg p-2 text-xs focus:ring-2 focus:ring-purple-400 outline-none"
                                    onchange="window._regHistSearch()">
                            </div>
                        </div>
                    </div>

                    <div class="flex justify-between items-center mb-3">
                        <h4 class="text-sm font-bold text-gray-700 flex items-center gap-2">
                            📁 Histórico de Regulação
                        </h4>
                        <span id="reg-history-total" class="text-xs text-gray-400 font-medium"></span>
                    </div>

                    <div class="overflow-x-auto rounded-xl border border-gray-200">
                        <table class="w-full text-sm">
                            <thead>
                                <tr class="bg-gray-50 border-b">
                                    <th class="text-left p-3 text-xs font-bold text-gray-500 uppercase tracking-wider">Paciente</th>
                                    <th class="text-left p-3 text-xs font-bold text-gray-500 uppercase tracking-wider">Tipo</th>
                                    <th class="text-left p-3 text-xs font-bold text-gray-500 uppercase tracking-wider">Especialidade</th>
                                    <th class="text-left p-3 text-xs font-bold text-gray-500 uppercase tracking-wider">Prioridade</th>
                                    <th class="text-left p-3 text-xs font-bold text-gray-500 uppercase tracking-wider">Desfecho</th>
                                    <th class="text-left p-3 text-xs font-bold text-gray-500 uppercase tracking-wider">Encerramento</th>
                                    <th class="text-left p-3 text-xs font-bold text-gray-500 uppercase tracking-wider">Detalhes</th>
                                </tr>
                            </thead>
                            <tbody id="reg-history-body">
                                <tr><td colspan="7" class="text-center text-gray-400 py-12 italic text-sm">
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
