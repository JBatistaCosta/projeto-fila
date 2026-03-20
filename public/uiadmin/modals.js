export const Modals = {
    render() {
        return `    <!-- MODAL DE EDIÇíO DE INSTITUIÇíO -->
    <div id="edit-inst-modal"
        class="fixed inset-0 z-[100] hidden items-center justify-center bg-slate-950/80 backdrop-blur-sm">
        <div class="bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-2xl w-full max-w-lg mx-4">
            <h3 class="text-xl font-bold text-white mb-4 border-b border-slate-800 pb-4 flex items-center gap-2">
                <i data-lucide="edit" class="w-5 h-5 text-indigo-400"></i> Editar Instituição
            </h3>
            <form id="edit-inst-form" class="space-y-4">
                <input type="hidden" id="edit-inst-id">

                <div>
                    <label class="block text-[10px] uppercase font-bold text-slate-500 mb-1">Nome(Fantasia)</label>
                    <input type="text" id="edit-inst-name" required
                        class="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white focus:border-indigo-500 outline-none">
                </div>

                <div class="grid grid-cols-2 gap-4">
                    <div>
                        <label class="block text-[10px] uppercase font-bold text-slate-500 mb-1">Status</label>
                        <select id="edit-inst-status"
                            class="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white focus:border-indigo-500 outline-none">
                            <option value="ACTIVE">Ativo</option>
                            <option value="INACTIVE">Inativo</option>
                        </select>
                    </div>
                    <div>
                        <label class="block text-[10px] uppercase font-bold text-slate-500 mb-1">Plano</label>
                        <select id="edit-inst-plan"
                            class="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white focus:border-indigo-500 outline-none">
                            <option value="FREE">Free</option>
                            <option value="BASIC">Basic</option>
                            <option value="PREMIUM">Premium</option>
                            <option value="ENTERPRISE">Enterprise</option>
                        </select>
                    </div>
                </div>

                <div class="grid grid-cols-2 gap-4">
                    <div>
                        <label class="block text-[10px] uppercase font-bold text-slate-500 mb-1">CNES</label>
                        <input type="text" id="edit-inst-cnes"
                            class="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white focus:border-indigo-500 outline-none">
                    </div>
                    <div>
                        <label class="block text-[10px] uppercase font-bold text-slate-500 mb-1">Mantenedora</label>
                        <input type="text" id="edit-inst-mantenedora"
                            class="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white focus:border-indigo-500 outline-none">
                    </div>
                </div>

                <div class="grid grid-cols-2 gap-4 border-t border-slate-800 pt-3 mt-3">
                    <div class="col-span-2 md:col-span-1">
                        <label class="block text-[10px] uppercase font-bold text-emerald-500 mb-1">Nome Resp.
                            (Admin)</label>
                        <input type="text" id="edit-inst-admin-name" placeholder="Ex: João Silva" required
                            class="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white focus:border-emerald-500 outline-none">
                    </div>
                    <div class="col-span-2 md:col-span-1">
                        <label class="block text-[10px] uppercase font-bold text-emerald-500 mb-1">Email Resp.
                            (Admin)</label>
                        <input type="email" id="edit-inst-admin-email" placeholder="Ex: diretor@hospital.com" required
                            class="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white focus:border-emerald-500 outline-none">
                    </div>
                </div>

                <div class="flex justify-end gap-3 pt-4 font-bold border-t border-slate-800">
                    <button type="button" onclick="closeEditInstModal()"
                        class="px-4 py-2 rounded-lg bg-slate-800 text-white hover:bg-slate-700 transition-colors">Cancelar</button>
                    <button type="submit" id="edit-inst-save-btn"
                        class="px-4 py-2 rounded-lg bg-indigo-600 text-white hover:bg-indigo-500 transition-colors flex items-center gap-2">
                        <i data-lucide="save" class="w-4 h-4"></i> Salvar
                    </button>
                </div>
            </form>
        </div>
    </div>

    <!-- MODAL DE CRIAÇíO/EDIÇíO DE CARGOS GLOBAIS -->
    <div id="global-role-modal"
        class="fixed inset-0 z-[100] hidden items-center justify-center bg-slate-950/80 backdrop-blur-sm p-4 overflow-y-auto">
        <div
            class="bg-slate-900 border border-slate-800 rounded-2xl shadow-2xl w-full max-w-4xl mx-auto flex flex-col max-h-[90vh]">

            <!-- HEADER EDITíVEL -->
            <div class="p-6 border-b border-slate-800 bg-slate-950/30 flex-shrink-0">
                <div class="flex justify-between items-start mb-4">
                    <h3 class="text-xl font-bold text-white flex items-center gap-2" id="global-role-modal-title">
                        <i data-lucide="briefcase" class="w-5 h-5 text-indigo-400"></i> <span
                            id="global-role-title-text">Novo Cargo Global</span>
                    </h3>
                    <div class="flex items-center gap-2">
                        <span id="global-role-system-badge"
                            class="hidden text-xs bg-amber-500/10 text-amber-400 border border-amber-500/20 px-2 py-0.5 rounded uppercase font-bold flex items-center gap-1">
                            <i data-lucide="lock" class="w-3 h-3"></i> Sistema
                        </span>
                        <button type="button" onclick="closeGlobalRoleModal()"
                            class="text-slate-400 hover:text-white p-1 rounded-md hover:bg-slate-800 transition-colors">
                            <i data-lucide="x" class="w-5 h-5"></i>
                        </button>
                    </div>
                </div>

                <!-- FORMULíRIO DE DETALHES -->
                <form id="global-role-form">
                    <input type="hidden" id="global-role-id">
                    <input type="hidden" id="global-role-is-system" value="false">

                    <div class="grid grid-cols-6 gap-4 bg-slate-900/50 p-4 rounded-xl border border-slate-800/50">
                        <!-- LINHA 1: NOMES -->
                        <div class="col-span-6 md:col-span-3">
                            <label class="block text-[10px] uppercase font-bold text-slate-500 mb-1">Nome
                                (Masculino)</label>
                            <input type="text" id="global-role-name" required placeholder="Ex: Médico Ortopedista"
                                class="w-full bg-slate-950 border border-slate-700 rounded px-3 py-2 text-sm text-white focus:border-indigo-500 outline-none transition-all disabled:opacity-50 disabled:cursor-not-allowed">
                        </div>
                        <div class="col-span-6 md:col-span-3">
                            <label class="block text-[10px] uppercase font-bold text-pink-500/70 mb-1">Nome
                                (Feminino)</label>
                            <input type="text" id="global-role-name-female" placeholder="Ex: Médica Ortopedista"
                                class="w-full bg-slate-950 border border-slate-700 rounded px-3 py-2 text-sm text-white focus:border-pink-500 outline-none">
                        </div>

                        <!-- LINHA 2: CBO E SIGLAS -->
                        <div class="col-span-6 md:col-span-2">
                            <label class="flex items-center gap-1 text-[10px] uppercase font-bold text-indigo-400 mb-1">
                                <i data-lucide="hash" class="w-3 h-3"></i> CBO 2002
                            </label>
                            <input type="text" id="global-role-cbo" placeholder="Ex: 2251-12"
                                class="w-full bg-slate-950 border border-slate-700 rounded px-3 py-2 text-sm text-white focus:border-indigo-500 outline-none font-mono">
                        </div>
                        <div class="col-span-6 md:col-span-2">
                            <label class="flex items-center gap-1 text-[10px] uppercase font-bold text-slate-500 mb-1">
                                <i data-lucide="tag" class="w-3 h-3"></i> Sigla (Masc)
                            </label>
                            <input type="text" id="global-role-acronym" placeholder="Ex: MED"
                                class="w-full bg-slate-950 border border-slate-700 rounded px-3 py-2 text-sm text-white focus:border-indigo-500 outline-none uppercase">
                        </div>
                        <div class="col-span-6 md:col-span-2">
                            <label
                                class="flex items-center gap-1 text-[10px] uppercase font-bold text-pink-500/70 mb-1">
                                <i data-lucide="tag" class="w-3 h-3"></i> Sigla (Fem)
                            </label>
                            <input type="text" id="global-role-acronym-female" placeholder="Ex: MED"
                                class="w-full bg-slate-950 border border-slate-700 rounded px-3 py-2 text-sm text-white focus:border-pink-500 outline-none uppercase">
                        </div>

                        <!-- LINHA 3: DESCRIÇíO -->
                        <div class="col-span-6 flex items-end gap-4">
                            <div class="flex-1">
                                <label class="block text-[10px] uppercase font-bold text-slate-500 mb-1">Descrição /
                                    Resumo Organizacional</label>
                                <input type="text" id="global-role-description"
                                    placeholder="Descreva brevemente a função..."
                                    class="w-full bg-slate-950 border border-slate-700 rounded px-3 py-2 text-sm text-white focus:border-indigo-500 outline-none">
                            </div>
                            <div class="w-48">
                                <label class="block text-[10px] uppercase font-bold text-emerald-500 mb-1">Percentual de
                                    Repasse (%)</label>
                                <input type="number" id="global-role-transfer" placeholder="Ex: 60" min="0" max="100"
                                    step="0.01"
                                    class="w-full bg-slate-950 border border-emerald-500/50 rounded px-3 py-2 text-sm text-emerald-400 focus:border-emerald-400 outline-none">
                            </div>
                            <button type="button" id="global-role-save-btn" onclick="saveGlobalRole(event)"
                                class="bg-indigo-600 hover:bg-indigo-500 text-white px-6 py-2 rounded-lg font-bold flex items-center gap-2 transition-colors h-[38px] flex-shrink-0">
                                <i data-lucide="save" class="w-4 h-4"></i> <span id="global-role-save-text">Salvar
                                    Novo Cargo</span>
                            </button>
                        </div>
                    </div>
                </form>
            </div>

            <!-- TABS DE NAVEGAÇíO -->
            <div class="flex border-b border-slate-800 bg-slate-950/50 flex-shrink-0">
                <button type="button" onclick="switchGlobalRoleTab('PERMISSIONS')" id="tab-btn-permissions"
                    class="flex-1 py-4 text-sm font-bold border-b-2 transition-colors flex items-center justify-center gap-2 border-indigo-500 text-indigo-400 bg-indigo-500/5">
                    <i data-lucide="shield" class="w-4 h-4"></i> Acessos & Permissões
                </button>
                <button type="button" onclick="switchGlobalRoleTab('REQUIREMENTS')" id="tab-btn-requirements"
                    class="flex-1 py-4 text-sm font-bold border-b-2 transition-colors flex items-center justify-center gap-2 border-transparent text-slate-500 hover:text-slate-300">
                    <i data-lucide="file-check" class="w-4 h-4"></i> Requisitos de Posse
                </button>
            </div>

            <!-- CONTEíšDO DAS ABAS -->
            <div class="p-6 flex-1 overflow-y-auto custom-scrollbar relative">

                <!-- ABA: PERMISSí•ES -->
                <div id="tab-permissions" class="block animate-in fade-in slide-in-from-bottom-2">
                    <div
                        class="flex items-center gap-2 mb-4 text-slate-400 text-sm bg-slate-950 p-3 rounded-lg border border-slate-800">
                        <i data-lucide="alert-circle" class="w-4 h-4"></i> Defina quais módulos do sistema este cargo
                        pode acessar por padrão.
                    </div>

                    <div id="global-role-permissions-container"
                        class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                        <!-- Módulos renderizados -->
                        <label
                            class="flex items-center justify-between p-3 rounded-xl border border-slate-800 bg-slate-900 hover:border-emerald-500/30 cursor-pointer transition-colors group">
                            <div>
                                <div
                                    class="text-xs font-bold text-white group-hover:text-emerald-400 transition-colors">
                                    Recepção</div>
                                <div class="text-[10px] text-slate-500">Acesso principal í  fila</div>
                            </div>
                            <input type="checkbox" id="perm-module_reception_view" value="module_reception_view"
                                class="global-role-perm-checkbox rounded border-slate-700 text-emerald-500 focus:ring-emerald-500 bg-slate-950">
                        </label>

                        <label
                            class="flex items-center justify-between p-3 rounded-xl border border-slate-800 bg-slate-900 hover:border-emerald-500/30 cursor-pointer transition-colors group">
                            <div>
                                <div
                                    class="text-xs font-bold text-white group-hover:text-emerald-400 transition-colors">
                                    Triagem</div>
                                <div class="text-[10px] text-slate-500">Sinais vitais e risco</div>
                            </div>
                            <input type="checkbox" id="perm-module_triage" value="module_triage"
                                class="global-role-perm-checkbox rounded border-slate-700 text-emerald-500 focus:ring-emerald-500 bg-slate-950">
                        </label>

                        <label
                            class="flex items-center justify-between p-3 rounded-xl border border-slate-800 bg-slate-900 hover:border-emerald-500/30 cursor-pointer transition-colors group">
                            <div>
                                <div
                                    class="text-xs font-bold text-white group-hover:text-emerald-400 transition-colors">
                                    Prontuário Médico</div>
                                <div class="text-[10px] text-slate-500">Prescrições e atestados</div>
                            </div>
                            <input type="checkbox" id="perm-module_medical_record" value="module_medical_record"
                                class="global-role-perm-checkbox rounded border-slate-700 text-emerald-500 focus:ring-emerald-500 bg-slate-950">
                        </label>

                        <label
                            class="flex items-center justify-between p-3 rounded-xl border border-slate-800 bg-slate-900 hover:border-emerald-500/30 cursor-pointer transition-colors group">
                            <div>
                                <div
                                    class="text-xs font-bold text-white group-hover:text-emerald-400 transition-colors">
                                    Farmácia</div>
                                <div class="text-[10px] text-slate-500">Baixa em medicamentos</div>
                            </div>
                            <input type="checkbox" id="perm-module_pharmacy" value="module_pharmacy"
                                class="global-role-perm-checkbox rounded border-slate-700 text-emerald-500 focus:ring-emerald-500 bg-slate-950">
                        </label>

                        <label
                            class="flex items-center justify-between p-3 rounded-xl border border-slate-800 bg-slate-900 hover:border-emerald-500/30 cursor-pointer transition-colors group">
                            <div>
                                <div
                                    class="text-xs font-bold text-white group-hover:text-emerald-400 transition-colors">
                                    Gestão Local</div>
                                <div class="text-[10px] text-slate-500">Administração da clínica</div>
                            </div>
                            <input type="checkbox" id="perm-module_admin" value="module_admin"
                                class="global-role-perm-checkbox rounded border-slate-700 text-emerald-500 focus:ring-emerald-500 bg-slate-950">
                        </label>

                        <label
                            class="flex items-center justify-between p-3 rounded-xl border border-slate-800 bg-slate-900 hover:border-emerald-500/30 cursor-pointer transition-colors group">
                            <div>
                                <div
                                    class="text-xs font-bold text-white group-hover:text-emerald-400 transition-colors">
                                    Radiologia</div>
                                <div class="text-[10px] text-slate-500">Exames de imagem</div>
                            </div>
                            <input type="checkbox" id="perm-module_radiology" value="module_radiology"
                                class="global-role-perm-checkbox rounded border-slate-700 text-emerald-500 focus:ring-emerald-500 bg-slate-950">
                        </label>

                        <label
                            class="flex items-center justify-between p-3 rounded-xl border border-slate-800 bg-slate-900 hover:border-emerald-500/30 cursor-pointer transition-colors group">
                            <div>
                                <div
                                    class="text-xs font-bold text-white group-hover:text-emerald-400 transition-colors">
                                    Enfermaria</div>
                                <div class="text-[10px] text-slate-500">Medicação e observação</div>
                            </div>
                            <input type="checkbox" id="perm-module_nursing" value="module_nursing"
                                class="global-role-perm-checkbox rounded border-slate-700 text-emerald-500 focus:ring-emerald-500 bg-slate-950">
                        </label>

                        <label
                            class="flex items-center justify-between p-3 rounded-xl border border-slate-800 bg-slate-900 hover:border-emerald-500/30 cursor-pointer transition-colors group">
                            <div>
                                <div
                                    class="text-xs font-bold text-white group-hover:text-emerald-400 transition-colors">
                                    Internamento</div>
                                <div class="text-[10px] text-slate-500">Leitos e internações</div>
                            </div>
                            <input type="checkbox" id="perm-module_inpatient" value="module_inpatient"
                                class="global-role-perm-checkbox rounded border-slate-700 text-emerald-500 focus:ring-emerald-500 bg-slate-950">
                        </label>

                        <label
                            class="flex items-center justify-between p-3 rounded-xl border border-slate-800 bg-slate-900 hover:border-emerald-500/30 cursor-pointer transition-colors group">
                            <div>
                                <div
                                    class="text-xs font-bold text-white group-hover:text-emerald-400 transition-colors">
                                    SAME</div>
                                <div class="text-[10px] text-slate-500">Arquivo médico eletrônico</div>
                            </div>
                            <input type="checkbox" id="perm-module_same" value="module_same"
                                class="global-role-perm-checkbox rounded border-slate-700 text-emerald-500 focus:ring-emerald-500 bg-slate-950">
                        </label>

                        <label
                            class="flex items-center justify-between p-3 rounded-xl border border-slate-800 bg-slate-900 hover:border-emerald-500/30 cursor-pointer transition-colors group">
                            <div>
                                <div
                                    class="text-xs font-bold text-white group-hover:text-emerald-400 transition-colors">
                                    Faturamento</div>
                                <div class="text-[10px] text-slate-500">TISS e faturamento SUS</div>
                            </div>
                            <input type="checkbox" id="perm-module_billing" value="module_billing"
                                class="global-role-perm-checkbox rounded border-slate-700 text-emerald-500 focus:ring-emerald-500 bg-slate-950">
                        </label>

                        <label
                            class="flex items-center justify-between p-3 rounded-xl border border-slate-800 bg-slate-900 hover:border-emerald-500/30 cursor-pointer transition-colors group">
                            <div>
                                <div
                                    class="text-xs font-bold text-white group-hover:text-emerald-400 transition-colors">
                                    Indicadores</div>
                                <div class="text-[10px] text-slate-500">Relatórios e dashboards</div>
                            </div>
                            <input type="checkbox" id="perm-module_indicadores" value="module_indicadores"
                                class="global-role-perm-checkbox rounded border-slate-700 text-emerald-500 focus:ring-emerald-500 bg-slate-950">
                        </label>
                    </div>
                </div>

                <!-- ABA: REQUISITOS -->
                <div id="tab-requirements" class="hidden animate-in fade-in slide-in-from-bottom-2">
                    <div class="flex justify-between items-center mb-4">
                        <div class="text-sm text-slate-400">Dados obrigatórios para cadastrar um funcionário neste
                            cargo.</div>
                        <button type="button" onclick="addGlobalRoleField()"
                            class="text-xs bg-emerald-600 hover:bg-emerald-500 text-white px-3 py-2 rounded-lg font-bold flex items-center gap-2 transition-colors">
                            <i data-lucide="plus" class="w-3.5 h-3.5"></i> Add Campo
                        </button>
                    </div>

                    <!-- Seção fixa: Identificação Profissional -->
                    <div id="professional-fields-section" class="mb-5 bg-amber-500/5 border border-amber-500/20 rounded-xl p-4">
                        <h4 class="text-xs font-bold uppercase text-amber-400 mb-3 flex items-center gap-2">
                            <i data-lucide="badge-check" class="w-3.5 h-3.5"></i> Campos de Identificação Profissional
                        </h4>
                        <p class="text-[10px] text-slate-500 mb-3">Estes campos estão disponíveis em todos os cargos. Marque "Campo Obrigatório" para exigir seu preenchimento no cadastro.</p>
                        <div class="space-y-2">
                            <label class="flex items-center justify-between p-3 rounded-lg border border-slate-800 bg-slate-900 hover:border-amber-500/30 cursor-pointer transition-colors">
                                <div>
                                    <div class="text-xs font-bold text-white">Número do Conselho</div>
                                    <div class="text-[10px] text-slate-500 font-mono">councilNumber · text</div>
                                </div>
                                <div class="flex items-center gap-2">
                                    <span class="text-[10px] text-slate-500">Campo Obrigatório</span>
                                    <input type="checkbox" id="prof-required-councilNumber" class="rounded border-slate-600 text-amber-500 focus:ring-amber-500 bg-slate-800">
                                </div>
                            </label>
                            <label class="flex items-center justify-between p-3 rounded-lg border border-slate-800 bg-slate-900 hover:border-amber-500/30 cursor-pointer transition-colors">
                                <div>
                                    <div class="text-xs font-bold text-white">UF do Conselho</div>
                                    <div class="text-[10px] text-slate-500 font-mono">councilUF · select UF</div>
                                </div>
                                <div class="flex items-center gap-2">
                                    <span class="text-[10px] text-slate-500">Campo Obrigatório</span>
                                    <input type="checkbox" id="prof-required-councilUF" class="rounded border-slate-600 text-amber-500 focus:ring-amber-500 bg-slate-800">
                                </div>
                            </label>
                            <label class="flex items-center justify-between p-3 rounded-lg border border-slate-800 bg-slate-900 hover:border-amber-500/30 cursor-pointer transition-colors">
                                <div>
                                    <div class="text-xs font-bold text-white">Sigla do Conselho</div>
                                    <div class="text-[10px] text-slate-500 font-mono">councilAcronym · text</div>
                                </div>
                                <div class="flex items-center gap-2">
                                    <span class="text-[10px] text-slate-500">Campo Obrigatório</span>
                                    <input type="checkbox" id="prof-required-councilAcronym" class="rounded border-slate-600 text-amber-500 focus:ring-amber-500 bg-slate-800">
                                </div>
                            </label>
                            <label class="flex items-center justify-between p-3 rounded-lg border border-slate-800 bg-slate-900 hover:border-amber-500/30 cursor-pointer transition-colors">
                                <div>
                                    <div class="text-xs font-bold text-white">Sigla Customizada</div>
                                    <div class="text-[10px] text-slate-500 font-mono">councilCustomAcronym · text</div>
                                </div>
                                <div class="flex items-center gap-2">
                                    <span class="text-[10px] text-slate-500">Campo Obrigatório</span>
                                    <input type="checkbox" id="prof-required-councilCustomAcronym" class="rounded border-slate-600 text-amber-500 focus:ring-amber-500 bg-slate-800">
                                </div>
                            </label>
                        </div>
                    </div>

                    <div id="global-role-custom-fields" class="space-y-2">
                        <!-- Rendered by JS -->
                        <div id="global-role-custom-empty"
                            class="border-2 border-dashed border-slate-800 rounded-xl p-8 text-center text-slate-600">
                            Nenhum requisito especial associado. (Somente dados básicos de usuário serão exigidos)
                        </div>
                    </div>
                </div>

            </div>
        </div>
    </div>


    <!-- MODAL DE CONFIRMAÇÃO DE ATIVAÇÃO DE VERSÃO -->
    <div id="modal-confirm-activate"
        class="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/80 backdrop-blur-sm"
        style="display:none;"
        onclick="if(event.target===this){window.cancelActivateVersion()}">
        <div class="bg-slate-900 border border-fuchsia-500/30 rounded-2xl p-6 shadow-2xl w-full max-w-md mx-4">
            <div class="flex items-center gap-3 mb-4">
                <div class="bg-fuchsia-500/10 p-3 rounded-lg border border-fuchsia-500/20">
                    <i data-lucide="alert-triangle" class="w-6 h-6 text-fuchsia-400"></i>
                </div>
                <div>
                    <h3 class="text-lg font-bold text-white">Ativar Versão do Catálogo</h3>
                    <p class="text-xs text-slate-400">Esta ação afeta todos os utilizadores</p>
                </div>
            </div>
            <div class="bg-slate-950 border border-slate-800 rounded-lg p-4 mb-5">
                <p class="text-sm text-slate-300">
                    Tem certeza que deseja ativar a versão <strong id="activate-version-label" class="text-fuchsia-400 font-mono">—</strong>?
                </p>
                <p class="text-xs text-slate-500 mt-2">
                    Isto tornará esta versão o catálogo de medicamentos ativo para <strong class="text-white">todos os módulos</strong> do sistema
                    (Farmácia, Prescrição, Explorador). A versão anterior será marcada como inativa mas permanecerá disponível para rollback.
                </p>
            </div>
            <div class="flex justify-end gap-3">
                <button type="button" onclick="window.cancelActivateVersion()"
                    class="px-4 py-2 rounded-lg bg-slate-800 text-white hover:bg-slate-700 transition-colors text-sm font-bold">
                    Cancelar
                </button>
                <button type="button" onclick="window.doActivateVersion()"
                    class="px-4 py-2 rounded-lg bg-fuchsia-600 text-white hover:bg-fuchsia-500 transition-colors text-sm font-bold flex items-center gap-2">
                    <i data-lucide="power" class="w-4 h-4"></i> Confirmar Ativação
                </button>
            </div>
        </div>
    </div>

    <!-- MODAL DE GESTíO DE ADMINS LOCAIS -->

    <!-- MODAL DE GESTÃO DE ADMINS LOCAIS -->

    <div id="admin-manager-modal"
        class="fixed inset-0 z-[100] hidden items-center justify-center bg-slate-950/80 backdrop-blur-sm p-4">
        <div
            class="bg-slate-900 border border-slate-800 rounded-2xl shadow-2xl w-full max-w-2xl mx-auto flex flex-col max-h-[80vh]">
            <div class="p-6 border-b border-slate-800 bg-slate-950/30 flex justify-between items-center flex-shrink-0">
                <div>
                    <h3 class="text-lg font-bold text-white flex items-center gap-2">
                        <i data-lucide="shield" class="w-5 h-5 text-amber-400"></i>
                        Gestão de Administradores
                    </h3>
                    <p class="text-xs text-slate-400 mt-1" id="admin-manager-inst-name">Instituição</p>
                </div>
                <button type="button" onclick="closeAdminManagerModal()"
                    class="text-slate-400 hover:text-white p-1.5 rounded-lg hover:bg-slate-800 transition-colors">
                    <i data-lucide="x" class="w-5 h-5"></i>
                </button>
            </div>

            <div class="p-6 flex-1 overflow-y-auto custom-scrollbar">
                <div
                    class="mb-4 flex items-center gap-2 text-sm text-slate-400 bg-slate-950 p-3 rounded-lg border border-slate-800">
                    <i data-lucide="info" class="w-4 h-4 text-indigo-400 flex-shrink-0"></i>
                    Ative ou desative o papel <strong class="text-amber-400 mx-1">ADM</strong> para cada usuário desta
                    instituição.
                </div>

                <table class="w-full text-left border-collapse">
                    <thead>
                        <tr class="border-b border-slate-800 text-xs uppercase tracking-wider text-slate-500">
                            <th class="p-3 font-bold">Usuário</th>
                            <th class="p-3 font-bold">Cargos Atuais</th>
                            <th class="p-3 font-bold text-center">Status</th>
                            <th class="p-3 font-bold text-center">Admin Local</th>
                        </tr>
                    </thead>
                    <tbody id="admin-manager-users-body" class="divide-y divide-slate-800/50">
                        <tr>
                            <td colspan="4" class="p-8 text-center text-slate-500">
                                <i data-lucide="loader-2" class="w-6 h-6 animate-spin text-indigo-500 mx-auto mb-2"></i>
                                Carregando usuários...
                            </td>
                        </tr>
                    </tbody>
                </table>
            </div>
        </div>
    </div>

    <!-- ╔══════════════════════════════════════════════════════╗ -->
    <!-- ║     MODAL: CONFIGURAÇÕES GLOBAIS — SUPER ADMIN          ║ -->
    <!-- ╚══════════════════════════════════════════════════════╝ -->
    <div id="modal-system-settings"
        class="fixed inset-0 z-[200] hidden items-center justify-center bg-slate-950/90 backdrop-blur-md p-4 overflow-y-auto">
        <div class="bg-slate-900 border border-slate-700/50 rounded-2xl shadow-2xl w-full max-w-5xl mx-auto my-auto flex flex-col" style="max-height:92vh">

            <!-- Header -->
            <div class="flex items-center justify-between px-7 py-5 border-b border-slate-800 bg-slate-950/50 rounded-t-2xl flex-shrink-0">
                <div class="flex items-center gap-3">
                    <div class="p-2.5 rounded-xl" style="background:rgba(41,77,147,0.2);border:1px solid rgba(41,77,147,0.4)">
                        <i data-lucide="settings-2" class="w-5 h-5" style="color:#7baade"></i>
                    </div>
                    <div>
                        <h3 class="text-base font-bold text-white">Gestão Global do Sistema</h3>
                        <p class="text-xs text-slate-500">Acesso restrito — Super Admin apenas</p>
                    </div>
                </div>
                <button type="button" onclick="closeSystemSettings()"
                    class="text-slate-400 hover:text-white p-1.5 rounded-lg hover:bg-slate-800 transition-colors">
                    <i data-lucide="x" class="w-5 h-5"></i>
                </button>
            </div>

            <!-- Body: sidebar-tabs + panel -->
            <div class="flex flex-1 overflow-hidden">

                <!-- Left Tab Nav -->
                <div class="w-52 flex-shrink-0 border-r border-slate-800 bg-slate-950/40 p-4 space-y-1 overflow-y-auto">
                    <button onclick="sysSwitchTab('communication')" id="sys-tab-btn-communication"
                        class="sys-tab-btn w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-all text-slate-300 hover:bg-slate-800">
                        <i data-lucide="mail" class="w-4 h-4 flex-shrink-0"></i> Comunicação
                    </button>
                    <button onclick="sysSwitchTab('visual_identity')" id="sys-tab-btn-visual_identity"
                        class="sys-tab-btn w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-all text-slate-300 hover:bg-slate-800">
                        <i data-lucide="palette" class="w-4 h-4 flex-shrink-0"></i> Identidade Visual
                    </button>
                    <button onclick="sysSwitchTab('advanced_ui')" id="sys-tab-btn-advanced_ui"
                        class="sys-tab-btn w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-all text-slate-300 hover:bg-slate-800">
                        <i data-lucide="sliders" class="w-4 h-4 flex-shrink-0"></i> UI &amp; Aparência
                    </button>
                    <button onclick="sysSwitchTab('security_ops')" id="sys-tab-btn-security_ops"
                        class="sys-tab-btn w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-all text-slate-300 hover:bg-slate-800">
                        <i data-lucide="shield-alert" class="w-4 h-4 flex-shrink-0"></i> Segurança &amp; Ops
                    </button>
                </div>

                <!-- Tab Panels -->
                <div class="flex-1 overflow-y-auto custom-scrollbar p-7">

                    <!-- ── A: COMUNICAÇÃO ── -->
                    <div id="sys-tab-communication" class="sys-tab-panel hidden space-y-5">
                        <h4 class="text-sm font-bold text-white mb-1">Motor de E-mail</h4>
                        <div class="bg-slate-950/50 border border-slate-800 rounded-xl p-5">
                            <div class="flex items-center justify-between gap-4">
                                <div>
                                    <p class="text-sm font-semibold text-white">Provedor de Convites</p>
                                    <p id="sys-email-provider-label" class="text-xs text-slate-400 mt-0.5">A carregar...</p>
                                </div>
                                <div class="flex items-center gap-3 flex-shrink-0">
                                    <span id="sys-lbl-firebase" class="text-xs font-bold" style="color:#fb923c">Firebase</span>
                                    <button type="button" id="sys-toggle-email" onclick="sysToggleEmailProvider()"
                                        class="relative inline-flex h-6 w-11 items-center rounded-full transition-colors focus:outline-none"
                                        style="background-color:#dcdfe1" aria-label="Toggle email provider">
                                        <span id="sys-toggle-email-thumb"
                                            class="inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform duration-200"
                                            style="transform:translateX(2px)"></span>
                                    </button>
                                    <span id="sys-lbl-resend" class="text-xs font-bold text-slate-500">Resend</span>
                                </div>
                            </div>
                            <p id="sys-email-notice" class="mt-3 text-xs text-amber-400 hidden">
                                <i data-lucide="alert-triangle" class="w-3 h-3 inline mr-1"></i>
                                Configure RESEND_API_KEY nas Cloud Functions para usar o envio HTML.
                            </p>
                        </div>

                        <!-- Remetente -->
                        <div class="bg-slate-950/50 border border-slate-800 rounded-xl p-5 grid grid-cols-2 gap-4">
                            <div>
                                <label class="block text-xs font-bold uppercase text-slate-500 mb-1.5">Nome do Remetente</label>
                                <input type="text" id="sys-sender-name" placeholder="RegexMed"
                                    class="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white focus:border-indigo-500 outline-none">
                            </div>
                            <div>
                                <label class="block text-xs font-bold uppercase text-slate-500 mb-1.5">E-mail de Suporte (Reply-to)</label>
                                <input type="email" id="sys-support-email" placeholder="contato@dominio.com"
                                    class="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white focus:border-indigo-500 outline-none">
                            </div>
                        </div>

                        <!-- Cota mensal -->
                        <div class="bg-slate-950/50 border border-slate-800 rounded-xl p-5">
                            <div class="flex items-center justify-between gap-4 mb-3">
                                <div>
                                    <p class="text-sm font-semibold text-white">Cota Mensal de E-mails</p>
                                    <p class="text-xs text-slate-400">Alerta visual quando o uso ultrapassar o limiar configurado.</p>
                                </div>
                                <div class="flex items-center gap-2">
                                    <input type="number" id="sys-email-quota" min="100" max="100000" step="100" value="3000"
                                        class="w-24 text-center bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-sm text-white font-mono focus:border-indigo-500 outline-none">
                                    <span class="text-xs text-slate-500">e-mails</span>
                                </div>
                            </div>
                            <div class="flex items-center gap-3 mb-3">
                                <label class="text-xs text-slate-400 flex-1">Limiar de Alerta</label>
                                <input type="number" id="sys-email-alert-pct" min="50" max="99" value="90"
                                    class="w-16 text-center bg-slate-900 border border-slate-700 rounded-lg px-2 py-1 text-sm text-white font-mono focus:border-indigo-500 outline-none">
                                <span class="text-xs text-slate-500">%</span>
                            </div>
                            <div class="space-y-1">
                                <div class="flex justify-between text-xs text-slate-500">
                                    <span>Uso do mês (<span id="sys-quota-used">0</span> enviados)</span>
                                    <span id="sys-quota-pct">0%</span>
                                </div>
                                <div class="h-2 bg-slate-800 rounded-full overflow-hidden">
                                    <div id="sys-quota-bar" class="h-2 rounded-full transition-all duration-500" style="width:0%;background:#294d93"></div>
                                </div>
                                <p id="sys-quota-warning" class="text-xs text-amber-400 hidden">⚠️ Atenção: limiar de cota atingido.</p>
                            </div>
                        </div>
                        <div class="flex justify-end">
                            <button onclick="sysSaveTab('communication')" class="px-5 py-2 rounded-lg text-sm font-bold text-white transition-colors" style="background:#294d93">Guardar Comunicação</button>
                        </div>
                    </div>

                    <!-- ── B: IDENTIDADE VISUAL ── -->
                    <div id="sys-tab-visual_identity" class="sys-tab-panel hidden space-y-5">
                        <h4 class="text-sm font-bold text-white mb-1">Identidade Visual</h4>

                        <!-- Nome do sistema -->
                        <div class="bg-slate-950/50 border border-slate-800 rounded-xl p-5">
                            <label class="block text-xs font-bold uppercase text-slate-500 mb-2">Nome do Sistema</label>
                            <input type="text" id="sys-system-name" placeholder="RegexMed"
                                class="w-full bg-slate-900 border border-slate-700 rounded-lg px-4 py-2.5 text-sm text-white focus:border-indigo-500 outline-none">
                        </div>

                        <!-- Paleta -->
                        <div class="bg-slate-950/50 border border-slate-800 rounded-xl p-5">
                            <p class="text-xs font-bold uppercase text-slate-500 mb-3">Paleta de Cores</p>
                            <div class="grid grid-cols-3 gap-4">
                                <label class="flex flex-col items-center gap-2">
                                    <input type="color" id="sys-color-primary" value="#294d93"
                                        oninput="sysPreviewColor('--color-primary', this.value)"
                                        class="w-12 h-10 rounded-lg border-2 border-slate-700 cursor-pointer bg-transparent">
                                    <span class="text-[10px] text-slate-400">Primário</span>
                                </label>
                                <label class="flex flex-col items-center gap-2">
                                    <input type="color" id="sys-color-secondary" value="#6366f1"
                                        oninput="sysPreviewColor('--color-secondary', this.value)"
                                        class="w-12 h-10 rounded-lg border-2 border-slate-700 cursor-pointer bg-transparent">
                                    <span class="text-[10px] text-slate-400">Secundário</span>
                                </label>
                                <label class="flex flex-col items-center gap-2">
                                    <input type="color" id="sys-color-sidebar" value="#0f172a"
                                        oninput="sysPreviewColor('--color-bg-sidebar', this.value)"
                                        class="w-12 h-10 rounded-lg border-2 border-slate-700 cursor-pointer bg-transparent">
                                    <span class="text-[10px] text-slate-400">Sidebar BG</span>
                                </label>
                            </div>
                        </div>

                        <!-- Tipografia -->
                        <div class="bg-slate-950/50 border border-slate-800 rounded-xl p-5">
                            <label class="block text-xs font-bold uppercase text-slate-500 mb-2">Tipografia</label>
                            <select id="sys-font-family" onchange="sysPreviewFont(this.value)"
                                class="w-full bg-slate-900 border border-slate-700 rounded-lg px-4 py-2.5 text-sm text-white focus:border-indigo-500 outline-none">
                                <option value="Inter">Inter (Padrão)</option>
                                <option value="Roboto">Roboto</option>
                                <option value="Open Sans">Open Sans</option>
                                <option value="Poppins">Poppins</option>
                                <option value="Nunito">Nunito</option>
                                <option value="Lato">Lato</option>
                            </select>
                        </div>

                        <!-- Upload de Ativos -->
                        <div class="bg-slate-950/50 border border-slate-800 rounded-xl p-5">
                            <p class="text-xs font-bold uppercase text-slate-500 mb-3">Upload de Ativos (Logo / Favicon)</p>
                            <div class="grid grid-cols-1 md:grid-cols-3 gap-4">
                                <div>
                                <p class="text-xs text-slate-400 mb-2">Favicon / Ícone</p>
                                <label for="sys-upload-favicon" class="flex flex-col items-center justify-center h-24 rounded-xl border-2 border-dashed border-slate-700 hover:border-indigo-500/60 cursor-pointer transition-colors">
                                <img id="sys-preview-favicon" class="hidden max-h-10 mb-1 rounded" alt="Favicon preview">
                                <i data-lucide="image-plus" class="w-6 h-6 text-slate-500"></i>
                                <span class="text-[10px] text-slate-500 mt-1">PNG/SVG</span>
                                </label>
                                <input type="file" id="sys-upload-favicon" accept=".png,.svg,.ico" class="hidden" onchange="sysHandleUpload(this, 'symbol')">
                                </div>
                                <div>
                                <p class="text-xs text-slate-400 mb-2">Logo Horizontal</p>
                                <label for="sys-upload-logo-h" class="flex flex-col items-center justify-center h-24 rounded-xl border-2 border-dashed border-slate-700 hover:border-indigo-500/60 cursor-pointer transition-colors">
                                <img id="sys-preview-logo-h" class="hidden max-h-10 mb-1 rounded" alt="Logo H preview">
                                <i data-lucide="image-plus" class="w-6 h-6 text-slate-500"></i>
                                <span class="text-[10px] text-slate-500 mt-1">PNG/SVG</span>
                                </label>
                                <input type="file" id="sys-upload-logo-h" accept=".png,.svg" class="hidden" onchange="sysHandleUpload(this, 'logo_horizontal')">
                                </div>
                                <div>
                                <p class="text-xs text-slate-400 mb-2">Logo Vertical</p>
                                <label for="sys-upload-logo-v" class="flex flex-col items-center justify-center h-24 rounded-xl border-2 border-dashed border-slate-700 hover:border-indigo-500/60 cursor-pointer transition-colors">
                                <img id="sys-preview-logo-v" class="hidden max-h-10 mb-1 rounded" alt="Logo V preview">
                                <i data-lucide="image-plus" class="w-6 h-6 text-slate-500"></i>
                                <span class="text-[10px] text-slate-500 mt-1">PNG/SVG</span>
                                </label>
                                <input type="file" id="sys-upload-logo-v" accept=".png,.svg" class="hidden" onchange="sysHandleUpload(this, 'logo_vertical')">
                                </div>
                            </div>
                        </div>
                        <div class="flex justify-end">
                            <button onclick="sysSaveTab('visual_identity')" class="px-5 py-2 rounded-lg text-sm font-bold text-white transition-colors" style="background:#294d93">Guardar Identidade</button>
                        </div>
                    </div>

                    <!-- ── C: UI & APARÊNCIA ── -->
                    <div id="sys-tab-advanced_ui" class="sys-tab-panel hidden space-y-5">
                        <h4 class="text-sm font-bold text-white mb-1">UI &amp; Aparência</h4>

                        <!-- Border Radius -->
                        <div class="bg-slate-950/50 border border-slate-800 rounded-xl p-5">
                            <div class="flex items-center justify-between mb-3">
                                <label class="text-sm font-semibold text-white">Arredondamento Global</label>
                                <span id="sys-radius-value" class="text-xs font-mono text-indigo-400 bg-slate-800 px-2 py-0.5 rounded">8px</span>
                            </div>
                            <input type="range" id="sys-border-radius" min="0" max="20" value="8"
                                class="w-full accent-indigo-500"
                                oninput="sysPreviewRadius(this.value)">
                            <div class="flex justify-between text-[10px] text-slate-600 mt-1">
                                <span>0px (Quadrado)</span><span>20px (Arredondado)</span>
                            </div>
                        </div>

                        <!-- Modo de Exibição -->
                        <div class="bg-slate-950/50 border border-slate-800 rounded-xl p-5">
                            <p class="text-sm font-semibold text-white mb-3">Modo de Exibição</p>
                            <div class="flex gap-3">
                                <label class="flex-1 flex items-center gap-2 p-3 rounded-lg border border-slate-700 cursor-pointer hover:border-indigo-500/50 transition-colors">
                                    <input type="radio" name="sys-color-scheme" value="dark" class="text-indigo-500"> <span class="text-sm text-slate-300">Forçar Dark</span>
                                </label>
                                <label class="flex-1 flex items-center gap-2 p-3 rounded-lg border border-slate-700 cursor-pointer hover:border-indigo-500/50 transition-colors">
                                    <input type="radio" name="sys-color-scheme" value="light" class="text-indigo-500"> <span class="text-sm text-slate-300">Forçar Light</span>
                                </label>
                                <label class="flex-1 flex items-center gap-2 p-3 rounded-lg border border-slate-700 cursor-pointer hover:border-indigo-500/50 transition-colors">
                                    <input type="radio" name="sys-color-scheme" value="auto" checked class="text-indigo-500"> <span class="text-sm text-slate-300">Seguir Sistema</span>
                                </label>
                            </div>
                        </div>

                        <!-- CSS Customizado -->
                        <div class="bg-slate-950/50 border border-slate-800 rounded-xl p-5">
                            <div class="flex items-center justify-between mb-2">
                                <p class="text-sm font-semibold text-white">CSS Customizado</p>
                                <span class="text-[10px] text-slate-500 bg-slate-800 px-2 py-0.5 rounded font-mono">injectado no &lt;head&gt;</span>
                            </div>
                            <textarea id="sys-custom-css" rows="8" spellcheck="false"
                                placeholder="/* Escreva o seu CSS aqui... */\n.btn-primary { background: var(--color-primary); }"
                                class="w-full font-mono text-xs bg-slate-950 border border-slate-800 rounded-lg p-3 text-emerald-400 resize-y focus:border-indigo-500 outline-none leading-relaxed"></textarea>
                        </div>
                        <!-- Dense Mode -->
                        <div class="bg-slate-950/50 border border-slate-800 rounded-xl p-5 flex items-center justify-between gap-4">
                            <div>
                                <p class="text-sm font-semibold text-white">Modo Denso</p>
                                <p class="text-xs text-slate-400 mt-0.5">Reduz padding e espaçamentos para mais dados na tela — ideal para médicos.</p>
                            </div>
                            <button type="button" id="sys-toggle-dense" onclick="sysToggleSetting('dense_mode', 'sys-toggle-dense')"
                                class="switch-regexmed flex-shrink-0"><div class="switch-thumb"></div></button>
                        </div>

                        <div class="flex justify-end">
                            <button onclick="sysSaveTab('advanced_ui')" class="px-5 py-2 rounded-lg text-sm font-bold text-white transition-colors" style="background:#294d93">Guardar UI</button>
                        </div>
                    </div>

                    <!-- ── D: SEGURANÇA & OPS ── -->
                    <div id="sys-tab-security_ops" class="sys-tab-panel hidden space-y-4">
                        <h4 class="text-sm font-bold text-white mb-1">Segurança &amp; Operações</h4>

                        <!-- Manutenção -->
                        <div id="sys-maintenance-card" class="bg-slate-950/50 border border-slate-800 rounded-xl p-5 flex items-center justify-between gap-4 transition-all">
                            <div>
                                <div class="flex items-center gap-2">
                                    <p class="text-sm font-semibold text-white">Modo Manutenção Global</p>
                                    <span id="sys-maintenance-badge" class="hidden text-[10px] font-bold uppercase tracking-wide bg-amber-500/15 text-amber-400 border border-amber-500/30 px-2 py-0.5 rounded-full">● Ativo</span>
                                </div>
                                <p class="text-xs text-slate-400 mt-0.5">Bloqueia todos os utilizadores, exceto Super Admins.</p>
                            </div>
                            <button type="button" id="sys-toggle-maintenance" onclick="sysToggleMaintenance()"
                                class="switch-regexmed flex-shrink-0"><div class="switch-thumb"></div></button>
                        </div>

                        <!-- Session Timeout -->
                        <div class="bg-slate-950/50 border border-slate-800 rounded-xl p-5 flex items-center justify-between gap-4">
                            <div>
                                <p class="text-sm font-semibold text-white">Timeout de Sessão</p>
                                <p class="text-xs text-slate-400 mt-0.5">Minutos de inatividade antes do logout forçado.</p>
                            </div>
                            <div class="flex items-center gap-2 flex-shrink-0">
                                <input type="number" id="sys-input-session-timeout" min="5" max="480" step="5" value="30"
                                    class="w-20 text-center bg-slate-900 border border-slate-700 rounded-lg px-3 py-1.5 text-sm text-white font-mono focus:border-indigo-500 outline-none">
                                <span class="text-xs text-slate-500">min</span>
                            </div>
                        </div>

                        <!-- MFA -->
                        <div class="bg-slate-950/50 border border-slate-800 rounded-xl p-5 flex items-center justify-between gap-4">
                            <div>
                                <p class="text-sm font-semibold text-white">MFA Obrigatório</p>
                                <p class="text-xs text-slate-400 mt-0.5">Exige segundo fator para médicos e administradores.</p>
                            </div>
                            <button type="button" id="sys-toggle-mfa" onclick="sysToggleSetting('require_mfa', 'sys-toggle-mfa')"
                                class="switch-regexmed flex-shrink-0"><div class="switch-thumb"></div></button>
                        </div>

                        <!-- Force PW Change -->
                        <div class="bg-slate-950/50 border border-slate-800 rounded-xl p-5 flex items-center justify-between gap-4">
                            <div>
                                <p class="text-sm font-semibold text-white">Troca de Senha Obrigatória</p>
                                <p class="text-xs text-slate-400 mt-0.5">Força redefinir senha no 1º acesso após convite.</p>
                            </div>
                            <button type="button" id="sys-toggle-force-pw" onclick="sysToggleSetting('force_password_change', 'sys-toggle-force-pw')"
                                class="switch-regexmed flex-shrink-0"><div class="switch-thumb"></div></button>
                        </div>

                        <div class="flex justify-end">
                            <button onclick="sysSaveTab('security_ops')" class="px-5 py-2 rounded-lg text-sm font-bold text-white transition-colors" style="background:#294d93">Guardar Segurança</button>
                        </div>
                    </div>

                </div>
            </div>

            <!-- Footer -->
            <div class="px-7 py-3.5 border-t border-slate-800 bg-slate-950/30 rounded-b-2xl flex items-center justify-between flex-shrink-0">
                <p class="text-[11px] text-slate-600">Persiste em <code class="text-slate-500 text-[10px] bg-slate-900 px-1 rounded">system_configs/general_settings</code></p>
                <button type="button" onclick="closeSystemSettings()"
                    class="px-5 py-2 rounded-lg text-sm font-semibold text-slate-300 hover:text-white bg-slate-800 hover:bg-slate-700 transition-colors">Fechar</button>
            </div>
        </div>
    </div>
`;
    }
};

    <div id="modal-system-settings"
        class="fixed inset-0 z-[200] hidden items-center justify-center bg-slate-950/85 backdrop-blur-sm p-4 overflow-y-auto">

        <div class="bg-slate-900 border border-slate-700/60 rounded-2xl shadow-2xl w-full max-w-3xl mx-auto my-auto flex flex-col">

            <!-- Header -->
            <div class="flex items-center justify-between px-7 py-5 border-b border-slate-800 bg-slate-950/40 rounded-t-2xl flex-shrink-0">
                <div class="flex items-center gap-3">
                    <div class="p-2 rounded-xl" style="background:rgba(41,77,147,0.2);border:1px solid rgba(41,77,147,0.35)">
                        <i data-lucide="settings-2" class="w-5 h-5" style="color:#7baade"></i>
                    </div>
                    <div>
                        <h3 class="text-base font-bold text-white tracking-tight">Configurações Gerais do Sistema</h3>
                        <p class="text-xs text-slate-500 mt-0.5">Apenas Super Admins podem alterar estas definições.</p>
                    </div>
                </div>
                <button type="button" onclick="closeSystemSettings()"
                    class="text-slate-400 hover:text-white p-1.5 rounded-lg hover:bg-slate-800 transition-colors">
                    <i data-lucide="x" class="w-5 h-5"></i>
                </button>
            </div>

            <!-- Body -->
            <div class="p-7 space-y-8 overflow-y-auto custom-scrollbar" style="max-height:72vh">

                <!-- ── CATEGORIA: COMUNICAÇÃO ── -->
                <div>
                    <div class="flex items-center gap-2 mb-4">
                        <i data-lucide="mail" class="w-4 h-4" style="color:#7baade"></i>
                        <h4 class="text-xs font-bold uppercase tracking-widest text-slate-400">Comunicação</h4>
                    </div>
                    <div class="bg-slate-950/50 border border-slate-800 rounded-xl p-5">
                        <div class="flex items-center justify-between gap-4">
                            <div class="min-w-0">
                                <p class="text-sm font-semibold text-white">Motor de E-mail</p>
                                <p id="sys-email-provider-label" class="text-xs text-slate-400 mt-0.5">A carregar...</p>
                            </div>
                            <div class="flex items-center gap-3 flex-shrink-0">
                                <span id="sys-lbl-firebase" class="text-xs font-bold transition-colors" style="color:#fb923c">Firebase</span>
                                <button type="button" id="sys-toggle-email"
                                    onclick="sysToggleEmailProvider()"
                                    class="relative inline-flex h-6 w-11 items-center rounded-full transition-colors focus:outline-none"
                                    style="background-color:#dcdfe1"
                                    aria-label="Alternar motor de e-mail">
                                    <span id="sys-toggle-email-thumb"
                                        class="inline-block h-4 w-4 transform rounded-full bg-white shadow-md transition-transform duration-200"
                                        style="transform:translateX(2px)"></span>
                                </button>
                                <span id="sys-lbl-resend" class="text-xs font-bold transition-colors text-slate-500">Resend</span>
                            </div>
                        </div>
                        <p id="sys-email-notice" class="mt-3 text-xs text-slate-500 hidden">
                            <i data-lucide="info" class="w-3 h-3 inline-block mr-1"></i>
                            RESEND_API_KEY deve estar configurado nas Cloud Functions para o envio HTML funcionar.
                        </p>
                    </div>
                </div>

                <!-- ── CATEGORIA: SEGURANÇA ── -->
                <div>
                    <div class="flex items-center gap-2 mb-4">
                        <i data-lucide="shield-alert" class="w-4 h-4 text-amber-400"></i>
                        <h4 class="text-xs font-bold uppercase tracking-widest text-slate-400">Segurança</h4>
                    </div>
                    <div class="space-y-3">
                        <div class="bg-slate-950/50 border border-slate-800 rounded-xl p-5 flex items-center justify-between gap-4">
                            <div class="min-w-0">
                                <p class="text-sm font-semibold text-white">MFA Obrigatório</p>
                                <p class="text-xs text-slate-400 mt-0.5">Exige segundo fator para todos os médicos e administradores.</p>
                            </div>
                            <button type="button" id="sys-toggle-mfa"
                                onclick="sysToggleSetting('require_mfa', 'sys-toggle-mfa')"
                                class="switch-regexmed flex-shrink-0"><div class="switch-thumb"></div></button>
                        </div>
                        <div class="bg-slate-950/50 border border-slate-800 rounded-xl p-5 flex items-center justify-between gap-4">
                            <div class="min-w-0">
                                <p class="text-sm font-semibold text-white">Troca de Senha Obrigatória no 1º Acesso</p>
                                <p class="text-xs text-slate-400 mt-0.5">Força o utilizador a definir nova senha após convite.</p>
                            </div>
                            <button type="button" id="sys-toggle-force-pw"
                                onclick="sysToggleSetting('force_password_change', 'sys-toggle-force-pw')"
                                class="switch-regexmed flex-shrink-0"><div class="switch-thumb"></div></button>
                        </div>
                        <div class="bg-slate-950/50 border border-slate-800 rounded-xl p-5 flex items-center justify-between gap-4">
                            <div class="min-w-0">
                                <p class="text-sm font-semibold text-white">Expiração de Sessão</p>
                                <p class="text-xs text-slate-400 mt-0.5">Minutos de inatividade antes do logout automático.</p>
                            </div>
                            <div class="flex items-center gap-2 flex-shrink-0">
                                <input type="number" id="sys-input-session-timeout"
                                    min="5" max="480" step="5" value="30"
                                    class="w-20 text-center bg-slate-900 border border-slate-700 rounded-lg px-3 py-1.5 text-sm text-white font-mono focus:border-indigo-500 outline-none"
                                    onchange="sysSaveSessionTimeout(this.value)">
                                <span class="text-xs text-slate-500">min</span>
                            </div>
                        </div>
                    </div>
                </div>

                <!-- ── CATEGORIA: OPERACIONAL ── -->
                <div>
                    <div class="flex items-center gap-2 mb-4">
                        <i data-lucide="wrench" class="w-4 h-4 text-orange-400"></i>
                        <h4 class="text-xs font-bold uppercase tracking-widest text-slate-400">Operacional</h4>
                    </div>
                    <div id="sys-maintenance-card" class="bg-slate-950/50 border border-slate-800 rounded-xl p-5 flex items-center justify-between gap-4 transition-all">
                        <div class="min-w-0">
                            <div class="flex items-center gap-2">
                                <p class="text-sm font-semibold text-white">Modo Manutenção Global</p>
                                <span id="sys-maintenance-badge" class="hidden text-[10px] font-bold uppercase tracking-wide bg-amber-500/15 text-amber-400 border border-amber-500/30 px-2 py-0.5 rounded-full">● Ativo</span>
                            </div>
                            <p class="text-xs text-slate-400 mt-0.5">Bloqueia todos os utilizadores (exceto Super Admins) para atualizações críticas.</p>
                        </div>
                        <button type="button" id="sys-toggle-maintenance"
                            onclick="sysToggleMaintenance()"
                            class="switch-regexmed flex-shrink-0"><div class="switch-thumb"></div></button>
                    </div>
                </div>

            </div>

            <!-- Footer -->
            <div class="px-7 py-4 border-t border-slate-800 bg-slate-950/30 rounded-b-2xl flex items-center justify-between flex-shrink-0">
                <p class="text-xs text-slate-600">Persiste em <code class="text-slate-500 text-[10px] bg-slate-900 px-1 rounded">system_configs/general_settings</code></p>
                <button type="button" onclick="closeSystemSettings()"
                    class="px-5 py-2 rounded-lg text-sm font-semibold text-slate-300 hover:text-white bg-slate-800 hover:bg-slate-700 transition-colors">
                    Fechar
                </button>
            </div>
        </div>
    </div>
`;
    }
};
