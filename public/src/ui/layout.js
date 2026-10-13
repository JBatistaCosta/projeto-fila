// src/ui/layout.js
// Main application layout — Sidebar Navigation + Header + Mobile Bottom Nav

export const Layout = {
    render() {
        return `
        <div id="toast-container" class="fixed top-5 right-5 z-[100] w-full max-w-xs space-y-2"></div>

        <div id="qr-scan-container" class="hidden">
            <div class="bg-white p-8 rounded-2xl shadow-xl max-w-md mx-auto mt-10 border border-slate-200">
                <h2 class="text-2xl font-bold text-center text-slate-800 mb-6">Identificação</h2>
                <p class="text-center mb-4 text-slate-500">Insira o seu nome completo.</p>
                <form id="qr-form">
                    <input type="text" id="qr-patient-name" required class="w-full rounded-xl border-slate-200 shadow-sm p-3 mb-4 text-lg focus:ring-2 focus:ring-blue-500/20 focus:border-blue-400" placeholder="Seu Nome">
                    <button type="submit" class="w-full bg-blue-600 hover:bg-blue-700 text-white font-bold py-3 px-4 rounded-xl transition shadow-md shadow-blue-600/20">Enviar</button>
                </form>
            </div>
        </div>

        <div id="auth-container">
            <!-- 2-column portal login -->
            <div class="min-h-screen grid grid-cols-1 lg:grid-cols-2 bg-slate-50">

                <!-- ══ LEFT: Visual Column (desktop only) ══ -->
                <div class="portal-left-panel hidden lg:flex flex-col items-center justify-center p-12 relative overflow-hidden bg-[radial-gradient(ellipse_at_center,_var(--tw-gradient-stops))] from-white via-white to-slate-100 border-r border-slate-200 shadow-[10px_0_30px_rgba(0,0,0,0.03)] z-20">
                    <div class="relative z-10 text-center w-full mx-auto flex-1 flex flex-col justify-center">
                        <img src="/assets/logo.png" alt="RegexMed Logotipo" class="h-auto max-w-[280px] w-full mx-auto drop-shadow-sm transition-transform duration-700 hover:scale-105">
                    </div>
                    <div class="absolute bottom-6 left-0 right-0 text-center">
                        <p class="text-slate-400 text-xs font-medium">© 2025 RegexMed · Todos os direitos reservados</p>
                    </div>
                </div>

                <!-- ══ RIGHT: Action Column ══ -->
                <div class="flex flex-col items-center justify-center p-6 sm:p-10 min-h-screen">

                    <!-- Mobile logo -->
                    <div class="lg:hidden mb-8 text-center">
                        <img src="/assets/logo.png" alt="RegexMed Logotipo" class="h-16 w-auto mb-4 mx-auto">
                    </div>

                    <!-- ── PORTAL CARDS GRID (visible by default) ── -->
                    <div id="portal-cards-grid" class="w-full max-w-md">
                        <div class="text-center mb-8">
                            <h2 class="text-xl font-black text-slate-800">Bem-vindo</h2>
                            <p class="text-slate-500 text-sm mt-1">Selecione sua área de acesso</p>
                        </div>
                        <div id="portal-cards-dynamic" class="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <!-- Preenchido dinamicamente por _renderPortalCards() -->
                        </div>
                    </div>

                    <!-- ── LOGIN PANEL (shown after card click) ── -->
                    <div id="login-panel" class="hidden w-full max-w-md">
                        <div class="flex items-center gap-3 mb-6 px-2">
                            <button onclick="showPortalCards()" class="text-slate-500 hover:text-slate-800 transition-colors flex items-center gap-1.5 text-sm font-medium">
                                <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke-width="2" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" d="M10.5 19.5 3 12m0 0 7.5-7.5M3 12h18"/></svg>
                                Trocar acesso
                            </button>
                            <span id="selected-portal-badge" class="text-xs font-bold px-3 py-1 rounded-full"></span>
                        </div>
                        <form id="login-form" class="space-y-5 bg-white rounded-3xl shadow-2xl shadow-slate-200/50 border border-slate-100 p-8 sm:p-10">
                            <div>
                                <label class="text-xs font-bold text-slate-500 uppercase tracking-wide block mb-2">Email</label>
                                <input type="email" id="login-email" required autocomplete="email" class="w-full bg-slate-50 border border-slate-200 text-slate-800 placeholder-slate-400 focus:ring-2 focus:ring-blue-600 focus:border-transparent rounded-xl px-4 py-3 text-sm outline-none transition-all">
                            </div>
                            <div>
                                <label class="text-xs font-bold text-slate-500 uppercase tracking-wide block mb-2">Senha</label>
                                <input type="password" id="login-password" required autocomplete="current-password" class="w-full bg-slate-50 border border-slate-200 text-slate-800 placeholder-slate-400 focus:ring-2 focus:ring-blue-600 focus:border-transparent rounded-xl px-4 py-3 text-sm outline-none transition-all">
                            </div>
                            <div class="text-right -mt-1">
                                <button type="button" id="forgot-password-btn" class="text-xs text-blue-500 hover:text-blue-700 font-medium transition-colors">Esqueceu a senha?</button>
                            </div>
                            <button type="submit" id="login-submit-btn" class="w-full bg-blue-600 hover:bg-blue-700 shadow-lg shadow-blue-600/30 rounded-xl text-white font-semibold py-3 transition-colors flex items-center justify-center gap-2 mt-2">
                                <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke-width="2" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" d="M15.75 9V5.25A2.25 2.25 0 0 0 13.5 3h-6a2.25 2.25 0 0 0-2.25 2.25v13.5A2.25 2.25 0 0 0 7.5 21h6a2.25 2.25 0 0 0 2.25-2.25V15m3 0 3-3m0 0-3-3m3 3H9"/></svg>
                                Entrar
                            </button>
                        </form>

                        <!-- ── FORGOT PASSWORD PANEL ── -->
                        <div id="forgot-panel" class="hidden space-y-4 bg-white rounded-3xl shadow-2xl shadow-slate-200/50 border border-slate-100 p-8 sm:p-10">
                            <div class="flex items-center gap-3 mb-2">
                                <button type="button" id="forgot-back-btn" class="text-slate-500 hover:text-slate-800 transition-colors flex items-center gap-1.5 text-sm font-medium">
                                    <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke-width="2" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" d="M10.5 19.5 3 12m0 0 7.5-7.5M3 12h18"/></svg>
                                    Voltar
                                </button>
                            </div>
                            <h3 class="text-lg font-black text-slate-800">Recuperar senha</h3>
                            <p class="text-sm text-slate-500">Informe seu email cadastrado. Enviaremos um link para redefinir a senha.</p>
                            <div>
                                <label class="text-xs font-bold text-slate-500 uppercase tracking-wide block mb-2">Email</label>
                                <input type="email" id="forgot-email" autocomplete="email" class="w-full bg-slate-50 border border-slate-200 text-slate-800 placeholder-slate-400 focus:ring-2 focus:ring-blue-600 focus:border-transparent rounded-xl px-4 py-3 text-sm outline-none transition-all">
                            </div>
                            <button type="button" id="forgot-submit-btn" class="w-full bg-blue-600 hover:bg-blue-700 shadow-lg shadow-blue-600/30 rounded-xl text-white font-semibold py-3 transition-colors flex items-center justify-center gap-2">
                                Enviar link de recuperação
                            </button>
                            <p id="forgot-feedback" class="text-sm text-center hidden"></p>
                        </div>

                        <p id="login-error" class="text-red-500 text-sm mt-4 text-center hidden"></p>
                        <p class="text-center text-xs text-slate-500 mt-6 font-medium">O acesso é gerenciado pela sua Instituição.<br>Solicite ao Administrador local.</p>
                    </div>

                    <!-- ── INVITE ACCEPTANCE PANEL (shown when URL has ?invite=TOKEN) ── -->
                    <div id="invite-panel" class="hidden w-full max-w-md bg-white rounded-3xl shadow-2xl shadow-slate-200/50 border border-slate-100 p-8 sm:p-10">
                        <div class="text-center mb-6">
                            <div class="w-14 h-14 bg-emerald-600 rounded-2xl flex items-center justify-center mx-auto mb-4 shadow-lg shadow-emerald-600/30">
                                <svg class="w-7 h-7 text-white" fill="none" viewBox="0 0 24 24" stroke-width="1.5" stroke="currentColor">
                                    <path stroke-linecap="round" stroke-linejoin="round" d="M21.75 6.75v10.5a2.25 2.25 0 0 1-2.25 2.25h-15a2.25 2.25 0 0 1-2.25-2.25V6.75m19.5 0A2.25 2.25 0 0 0 19.5 4.5h-15a2.25 2.25 0 0 0-2.25 2.25m19.5 0v.243a2.25 2.25 0 0 1-1.07 1.916l-7.5 4.615a2.25 2.25 0 0 1-2.36 0L3.32 8.91a2.25 2.25 0 0 1-1.07-1.916V6.75"/>
                                </svg>
                            </div>
                            <h2 class="text-xl font-black text-slate-800">Aceitar Convite</h2>
                            <p id="invite-institution-label" class="text-slate-500 text-sm mt-1">Validando convite...</p>
                        </div>

                        <!-- Loading state -->
                        <div id="invite-loading" class="text-center py-8">
                            <i data-lucide="loader-2" class="w-8 h-8 animate-spin text-emerald-600 mx-auto"></i>
                        </div>

                        <!-- Form state (shown after acceptInvite succeeds + signInWithCustomToken) -->
                        <div id="invite-form-section" class="hidden space-y-4">
                            <p class="text-slate-600 text-sm text-center font-medium">Defina sua senha de acesso ao sistema:</p>
                            <div>
                                <label class="text-xs font-bold text-slate-500 uppercase tracking-wide block mb-1.5">Nova senha</label>
                                <input id="invite-password" type="password" placeholder="Mínimo 8 caracteres"
                                    class="w-full bg-slate-50 border border-slate-200 text-slate-800 placeholder-slate-400 focus:ring-2 focus:ring-emerald-600 focus:border-transparent rounded-xl px-4 py-3 text-sm outline-none transition-all"/>
                            </div>
                            <div>
                                <label class="text-xs font-bold text-slate-500 uppercase tracking-wide block mb-1.5">Confirmar senha</label>
                                <input id="invite-password-confirm" type="password" placeholder="Repita a senha"
                                    class="w-full bg-slate-50 border border-slate-200 text-slate-800 placeholder-slate-400 focus:ring-2 focus:ring-emerald-600 focus:border-transparent rounded-xl px-4 py-3 text-sm outline-none transition-all"/>
                            </div>
                            <button onclick="window.submitInvitePassword()"
                                class="w-full bg-emerald-600 hover:bg-emerald-700 shadow-lg shadow-emerald-600/30 text-white font-bold py-3 rounded-xl transition-colors mt-2">
                                Definir Senha e Entrar
                            </button>
                            <button onclick="window.ctxCancelAndLogout()"
                                class="w-full text-slate-500 hover:text-slate-800 text-sm py-2 font-medium transition-colors">
                                Cancelar e sair
                            </button>
                        </div>

                        <!-- Error state -->
                        <div id="invite-error-section" class="hidden text-center py-6 space-y-4">
                            <div class="w-14 h-14 bg-red-50 rounded-full flex items-center justify-center mx-auto">
                                <i data-lucide="x-circle" class="w-7 h-7 text-red-500"></i>
                            </div>
                            <p class="text-red-500 text-sm font-medium" id="invite-error-msg">Link inválido ou expirado.</p>
                            <button onclick="window.showPortalCards()" class="text-blue-600 text-sm hover:underline font-medium">
                                ← Voltar ao login
                            </button>
                        </div>
                    </div><!-- /#invite-panel -->

                </div><!-- /right column -->
            </div><!-- /grid -->
        </div><!-- /#auth-container -->

        <!-- ══ CONTEXT MODAL (3 Steps) ══ -->
        <div id="context-modal" class="hidden fixed inset-0 z-[200] bg-slate-900/40 backdrop-blur-md flex items-center justify-center p-4">
            <div class="bg-white border border-slate-200 rounded-2xl w-full max-w-lg shadow-2xl overflow-hidden flex flex-col">

                <!-- Modal Header + Stepper -->
                <div class="p-5 border-b border-slate-200 bg-slate-50 flex-shrink-0">
                    <div class="flex items-center justify-between mb-4">
                        <div>
                            <h3 class="text-base font-bold text-slate-800">Confirmar Acesso</h3>
                            <p class="text-[11px] text-slate-500 mt-0.5">Confirme sua lotação e ambiente de trabalho</p>
                        </div>
                        <div class="flex items-center gap-2 flex-shrink-0">
                            <span id="ctx-portal-badge" class="text-xs font-bold px-3 py-1 rounded-full"></span>
                            <button onclick="window.ctxCancelAndLogout()" title="Cancelar e sair"
                                class="text-slate-600 hover:text-red-400 hover:bg-red-500/10 rounded-lg p-1.5 transition-colors"
                                aria-label="Sair">
                                <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke-width="2" stroke="currentColor">
                                    <path stroke-linecap="round" stroke-linejoin="round" d="M15.75 9V5.25A2.25 2.25 0 0 0 13.5 3h-6a2.25 2.25 0 0 0-2.25 2.25v13.5A2.25 2.25 0 0 0 7.5 21h6a2.25 2.25 0 0 0 2.25-2.25V15M12 9l-3 3m0 0 3 3m-3-3h12.75"/>
                                </svg>
                            </button>
                        </div>
                    </div>
                    <!-- Stepper -->
                    <div class="flex items-center gap-1">
                        <div class="flex items-center gap-1.5 flex-shrink-0">
                            <div id="ctx-dot-1" class="ctx-step-dot active"></div>
                            <span id="ctx-label-1" class="text-[10px] font-bold text-blue-600 uppercase tracking-wide">Lotação</span>
                        </div>
                        <div class="flex-1 h-px bg-slate-300 mx-1" id="ctx-line-1"></div>
                        <div class="flex items-center gap-1.5 flex-shrink-0">
                            <div id="ctx-dot-2" class="ctx-step-dot"></div>
                            <span id="ctx-label-2" class="text-[10px] font-bold text-slate-400 uppercase tracking-wide">Cargo</span>
                        </div>
                        <div class="flex-1 h-px bg-slate-300 mx-1" id="ctx-line-2"></div>
                        <div class="flex items-center gap-1.5 flex-shrink-0" id="ctx-step3-indicator">
                            <div id="ctx-dot-3" class="ctx-step-dot"></div>
                            <span id="ctx-label-3" class="text-[10px] font-bold text-slate-400 uppercase tracking-wide">Ambiente</span>
                        </div>
                        <div class="flex-1 h-px bg-slate-300 mx-1" id="ctx-line-3"></div>
                        <div class="flex items-center gap-1.5 flex-shrink-0" id="ctx-step4-indicator">
                            <div id="ctx-dot-4" class="ctx-step-dot"></div>
                            <span id="ctx-label-4" class="text-[10px] font-bold text-slate-400 uppercase tracking-wide">Função</span>
                        </div>
                    </div>
                </div>

                <!-- Modal Body -->
                <div class="p-5 overflow-y-auto custom-scrollbar" style="max-height:50vh;">

                    <!-- STEP 1: Institution -->
                    <div id="ctx-step1">
                        <p class="text-[10px] text-slate-500 uppercase font-bold tracking-wider mb-3">Selecione a Lotação</p>
                        <div id="ctx-institutions-list" class="space-y-2"></div>
                    </div>

                    <!-- STEP 2: Role -->
                    <div id="ctx-step2" class="hidden">
                        <p class="text-[10px] text-slate-500 uppercase font-bold tracking-wider mb-3">Selecione o Cargo</p>
                        <div id="ctx-roles-list" class="space-y-2"></div>
                    </div>

                    <!-- STEP 3: Room/Sector -->
                    <div id="ctx-step3" class="hidden">
                        <p class="text-[10px] text-slate-500 uppercase font-bold tracking-wider mb-3">Selecione o Ambiente</p>
                        <div id="ctx-rooms-list" class="space-y-2"></div>
                    </div>

                    <!-- STEP 4: Função -->
                    <div id="ctx-step4" class="hidden">
                        <p class="text-[10px] text-slate-500 uppercase font-bold tracking-wider mb-3">Selecione a Função</p>
                        <div id="ctx-functions-list" class="space-y-2"></div>
                    </div>

                </div>

                <!-- Modal Footer -->
                <div class="p-5 border-t border-slate-200 bg-slate-50 flex gap-3 flex-shrink-0">
                    <button id="ctx-back-btn" onclick="ctxGoBack()" class="hidden border border-slate-300 text-slate-600 hover:text-slate-800 hover:border-slate-400 font-bold py-2.5 px-5 rounded-xl transition-colors text-sm">
                        ← Voltar
                    </button>
                    <button id="ctx-next-btn" onclick="ctxGoNext()" class="flex-1 bg-blue-600 hover:bg-blue-700 disabled:opacity-40 disabled:cursor-not-allowed text-white font-bold py-2.5 rounded-xl transition-colors text-sm" disabled>
                        Próximo →
                    </button>
                </div>
            </div>

            <!-- Portal Cards Grid (Dynamic Portal Selection) -->
            <div id="portal-cards-grid" class="hidden min-h-screen flex items-center justify-center bg-gradient-to-br from-slate-100 to-indigo-50 p-4">
                <div class="w-full max-w-md">
                    <div class="text-center mb-8">
                        <h2 class="text-2xl font-black text-slate-800">Bem-vindo</h2>
                        <p class="text-slate-500 text-sm mt-1">Selecione sua área de acesso</p>
                    </div>
                    <div id="portal-cards-dynamic" class="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <!-- Preenchido dinamicamente por _renderPortalCards() -->
                    </div>
                </div>
            </div>
        </div>

        <div id="main-app-container" class="hidden">

            <!-- ═══ SIDEBAR ═══ -->
            <aside id="app-sidebar" class="app-sidebar glass-sidebar fixed top-0 left-0 h-full z-40 flex flex-col text-white">
                <!-- Sidebar Header -->
                <div class="sidebar-header flex items-center gap-3 px-4 h-14 border-b border-white/10 flex-shrink-0">
                    <img src="/assets/symbol.png" class="h-8 w-auto mr-2" alt="RegexMed Símbolo">
                    <span class="nav-label text-sm font-bold tracking-tight truncate" id="sidebar-institution-name">Hospital</span>
                </div>

                <!-- Patient Badge -->
                <div class="sidebar-badge-wrapper px-3 py-2 flex-shrink-0">
                    <div class="bg-white/10 rounded-xl px-3 py-2 flex items-center gap-2" id="sidebar-patient-badge">
                        <span class="text-lg">👥</span>
                        <div class="nav-label">
                            <div class="text-[10px] text-white/50 font-bold uppercase">Aguardando</div>
                            <div class="text-sm font-black" id="sidebar-waiting-count">0</div>
                        </div>
                    </div>
                </div>

                <!-- Nav Items -->
                                <nav class="flex-1 overflow-y-auto px-3 py-2 space-y-1 custom-scrollbar" id="sidebar-nav">
                    <div class="nav-item-wrapper sidebar-nav-item nav-btn" data-view="reception" data-tooltip="Recepção">
                        <div class="nav-icon bg-blue-500/20">📋</div>
                        <span class="nav-label">Recepção</span>
                    </div>
                    <div class="nav-item-wrapper sidebar-nav-item nav-btn" data-view="cadastro" data-tooltip="Cadastro">
                        <div class="nav-icon bg-fuchsia-500/20">👤</div>
                        <span class="nav-label">Cadastro</span>
                    </div>
                    <div class="nav-item-wrapper sidebar-nav-item nav-btn" data-view="triage" data-tooltip="Triagem">
                        <div class="nav-icon bg-orange-500/20">🩺</div>
                        <span class="nav-label">Triagem</span>
                    </div>
                    <div class="nav-item-wrapper sidebar-nav-item nav-btn" data-view="doctor" data-tooltip="Médico">
                        <div class="nav-icon bg-red-500/20">❤️</div>
                        <span class="nav-label">Médico</span>
                    </div>
                    <div class="nav-item-wrapper sidebar-nav-item nav-btn" data-view="radiology" data-tooltip="Radiologia">
                        <div class="nav-icon bg-blue-500/20">🔬</div>
                        <span class="nav-label">Radiologia</span>
                    </div>
                    <div class="nav-item-wrapper sidebar-nav-item nav-btn" data-view="nursing" data-tooltip="Enfermaria">
                        <div class="nav-icon bg-emerald-500/20">💉</div>
                        <span class="nav-label">Enfermaria</span>
                    </div>
                    <div class="nav-item-wrapper sidebar-nav-item nav-btn" data-view="same" data-tooltip="SAME">
                        <div class="nav-icon bg-amber-500/20">📂</div>
                        <span class="nav-label">SAME / Pront.</span>
                    </div>
                    <div class="nav-item-wrapper sidebar-nav-item nav-btn" data-view="pharmacy" data-tooltip="Farmácia">
                        <div class="nav-icon bg-violet-500/20">💊</div>
                        <span class="nav-label">Farmácia</span>
                    </div>
                    <div class="nav-item-wrapper sidebar-nav-item nav-btn" data-view="regulation" data-tooltip="Regulação">
                        <div class="nav-icon bg-purple-500/20">🏥</div>
                        <span class="nav-label">Regulação</span>
                    </div>

                    <div class="sidebar-divider my-2 border-t border-white/10"></div>

                    <div class="nav-item-wrapper sidebar-nav-item nav-btn" data-view="panel" data-tooltip="Painel">
                        <div class="nav-icon bg-slate-500/20">📺</div>
                        <span class="nav-label">Painel</span>
                    </div>
                    <div class="nav-item-wrapper sidebar-nav-item nav-btn" data-view="announcements" data-tooltip="Avisos">
                        <div class="nav-icon bg-cyan-500/20">📢</div>
                        <span class="nav-label">Avisos</span>
                    </div>
                    <div class="nav-item-wrapper sidebar-nav-item nav-btn" data-view="monitoring" data-tooltip="Acompanhamento">
                        <div class="nav-icon bg-purple-500/20">📊</div>
                        <span class="nav-label">Acompanhamento</span>
                    </div>
                    <button class="nav-item-wrapper sidebar-nav-item w-full nav-btn" data-view="inpatient" data-tooltip="Internamento">
                        <div class="nav-icon bg-cyan-500/20">🛏️</div>
                        <span class="nav-label">Internamento</span>
                    </button>
                    <button class="nav-item-wrapper sidebar-nav-item w-full nav-btn" data-view="hygiene" data-tooltip="Higienização">
                        <div class="nav-icon text-amber-500">✨</div>
                        <span class="nav-label">Higienização</span>
                    </button>
                    <div class="nav-item-wrapper sidebar-nav-item nav-btn" data-view="indicadores" data-tooltip="Indicadores">
                        <div class="nav-icon bg-teal-500/20">📈</div>
                        <span class="nav-label">Indicadores</span>
                    </div>
                    <div class="nav-item-wrapper sidebar-nav-item nav-btn" data-view="billing" data-tooltip="Faturamento">
                        <div class="nav-icon bg-green-500/20">💰</div>
                        <span class="nav-label">Faturamento</span>
                    </div>
                    <div class="nav-item-wrapper sidebar-nav-item nav-btn" data-view="reports" data-tooltip="Repasses">
                        <div class="nav-icon bg-blue-500/20">🧾</div>
                        <span class="nav-label">Repasses Médico</span>
                    </div>

                    <div class="sidebar-divider my-2 border-t border-white/10"></div>

                    <a href="#" id="nav-inst-dash-link" class="sidebar-nav-item no-underline hidden" data-tooltip="Gestão">
                        <div class="nav-icon bg-emerald-500/20 text-emerald-400">🏢</div>
                        <span class="nav-label text-emerald-400 font-bold">Gestão da Unidade</span>
                    </a>
                    <a href="users.html" id="nav-users-link" class="sidebar-nav-item no-underline hidden" data-tooltip="Usuários">
                        <div class="nav-icon bg-yellow-500/20 text-yellow-500">👥</div>
                        <span class="nav-label font-bold text-yellow-500">Usuários</span>
                    </a>
                    <div class="sidebar-nav-item nav-btn" data-action="open-popup" data-tooltip="Bulário">
                        <div class="nav-icon bg-blue-400/20">💊</div>
                        <span class="nav-label">Bulário</span>
                    </div>
                    <div class="nav-item-wrapper sidebar-nav-item nav-btn" data-view="config" data-tooltip="Configurações">
                        <div class="nav-icon bg-slate-400/20">⚙️</div>
                        <span class="nav-label">Configurações</span>
                    </div>
                </nav>

                <!-- Sidebar Footer: Collapse + Logout -->
                <div class="sidebar-footer flex-shrink-0 border-t border-white/10 p-3 space-y-1">
                    <button id="sidebar-collapse-btn" class="sidebar-nav-item w-full" data-tooltip="Recolher" onclick="window.toggleSidebar()">
                        <div class="nav-icon bg-white/10">
                            <svg id="sidebar-collapse-icon" class="w-4 h-4 transition-transform" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 19l-7-7 7-7"/></svg>
                        </div>
                        <span class="nav-label">Recolher</span>
                    </button>
                    <button data-action="logout" class="sidebar-nav-item w-full hover:!bg-red-500/20 hover:!text-red-300" data-tooltip="Sair">
                        <div class="nav-icon bg-red-500/10">🚪</div>
                        <span class="nav-label">Sair</span>
                    </button>
                </div>
            </aside>

            <!-- ═══ HEADER ═══ -->
            <header id="app-header" class="fixed top-0 right-0 z-30 bg-white/90 backdrop-blur-md border-b border-slate-100 shadow-sm transition-all" style="left: var(--sidebar-width); height: var(--header-height);">
                <div class="flex items-center justify-between h-full px-6">
                    <div class="flex items-center gap-3">
                        <img id="header-logo" class="h-9 hidden" alt="Logo">
                        <div>
                            <h1 id="header-institution-name" class="text-sm font-black text-slate-800 leading-tight">Sistema Hospitalar</h1>
                            <p class="text-[10px] text-slate-400 font-semibold uppercase tracking-wider">
                                <span id="establishment-name-display"></span>
                            </p>
                        </div>
                    </div>
                    <div class="flex items-center gap-4">
                        <div id="cert-badge-host"></div>
                        <div id="header-clock" class="text-sm font-mono font-bold text-slate-600 bg-slate-100 px-3 py-1.5 rounded-lg"></div>
                        <div class="flex items-center gap-2 bg-slate-50 rounded-xl px-3 py-1.5 border border-slate-100">
                            <div class="w-7 h-7 bg-blue-100 text-blue-600 rounded-full flex items-center justify-center text-xs font-black">
                                <span id="header-user-initial">U</span>
                            </div>
                            <span id="header-user-name" class="text-xs font-bold text-slate-700 hidden sm:inline max-w-[140px] truncate">Usuário</span>
                        </div>
                    </div>
                </div>
            </header>

            <!-- ═══ MAIN CONTENT AREA ═══ -->
            <div id="main-content-wrapper" class="transition-all pt-[var(--header-height)]" style="margin-left: var(--sidebar-width);">
                <div class="p-4 lg:p-6">
                    <main id="reception-view" class="view"></main>
                    <main id="cadastro-view" class="view"></main>
                    <main id="triage-view" class="view"></main>
                    <main id="doctor-view" class="view"></main>
                    <main id="radiology-view" class="view"></main>
                    <main id="nursing-view" class="view"></main>
                    <main id="same-view" class="view"></main>
                    <main id="pharmacy-view" class="view"></main>
                    <main id="inpatient-view" class="view"></main>
                    <main id="hygiene-view" class="view"></main>
                    <main id="panel-view" class="view"></main>
                    <main id="announcements-view" class="view"></main>
                    <main id="monitoring-view" class="view"></main>
                    <main id="indicadores-view" class="view"></main>
                    <main id="billing-view" class="view"></main>
                    <main id="reports-view" class="view"></main>
                    <main id="config-view" class="view"></main>
                    <main id="regulation-view" class="view"></main>
                </div>
            </div>

            <!-- ═══ MOBILE BOTTOM NAV (5 itens essenciais) ═══ -->
            <div class="mobile-bottom-nav hidden" id="mobile-nav">
                <div class="mobile-nav-item nav-btn" data-view="reception"><span class="text-lg">📋</span><span>Recepção</span></div>
                <div class="mobile-nav-item nav-btn" data-view="triage"><span class="text-lg">🩺</span><span>Triagem</span></div>
                <div class="mobile-nav-item nav-btn" data-view="doctor"><span class="text-lg">❤️</span><span>Médico</span></div>
                <div class="mobile-nav-item nav-btn" data-view="panel"><span class="text-lg">📺</span><span>Painel</span></div>
                <div class="mobile-nav-item" id="mobile-more-btn"><span class="text-lg">☰</span><span>Mais</span></div>
            </div>

            <!-- ═══ MOBILE BOTTOM SHEET (todas as views) ═══ -->
            <div class="mobile-sheet-overlay" id="mobile-sheet-overlay"></div>
            <div class="mobile-bottom-sheet" id="mobile-bottom-sheet">
                <div class="sheet-handle"></div>
                <div class="sheet-header">
                    <span class="text-sm font-bold text-white/90">Navegação</span>
                    <button id="mobile-sheet-close" class="text-white/50 hover:text-white text-xl leading-none">&times;</button>
                </div>
                <div class="sheet-grid" id="sheet-nav-grid">
                    <div class="sheet-category">Atendimento</div>
                    <div class="sheet-nav-item nav-btn" data-view="reception"><span>📋</span><span>Recepção</span></div>
                    <div class="sheet-nav-item nav-btn" data-view="cadastro"><span>👤</span><span>Cadastro</span></div>
                    <div class="sheet-nav-item nav-btn" data-view="triage"><span>🩺</span><span>Triagem</span></div>
                    <div class="sheet-nav-item nav-btn" data-view="doctor"><span>❤️</span><span>Médico</span></div>
                    <div class="sheet-nav-item nav-btn" data-view="nursing"><span>💉</span><span>Enfermaria</span></div>
                    <div class="sheet-nav-item nav-btn" data-view="radiology"><span>🔬</span><span>Radiologia</span></div>

                    <div class="sheet-category">Serviços</div>
                    <div class="sheet-nav-item nav-btn" data-view="same"><span>📂</span><span>SAME</span></div>
                    <div class="sheet-nav-item nav-btn" data-view="pharmacy"><span>💊</span><span>Farmácia</span></div>
                    <div class="sheet-nav-item nav-btn" data-view="inpatient"><span>🛏️</span><span>Internamento</span></div>
                    <div class="sheet-nav-item nav-btn" data-view="hygiene"><span>✨</span><span>Limpeza</span></div>

                    <div class="sheet-category">Gestão</div>
                    <div class="sheet-nav-item nav-btn" data-view="panel"><span>📺</span><span>Painel</span></div>
                    <div class="sheet-nav-item nav-btn" data-view="announcements"><span>📢</span><span>Avisos</span></div>
                    <div class="sheet-nav-item nav-btn" data-view="monitoring"><span>📊</span><span>Monitor</span></div>
                    <div class="sheet-nav-item nav-btn" data-view="indicadores"><span>📈</span><span>Indicadores</span></div>
                    <div class="sheet-nav-item nav-btn" data-view="billing"><span>💰</span><span>Faturamento</span></div>
                    <div class="sheet-nav-item nav-btn" data-view="reports"><span>🧾</span><span>Repasses</span></div>
                    <div class="sheet-nav-item nav-btn" data-view="config"><span>⚙️</span><span>Config</span></div>
                </div>
            </div>
        </div>

        <div id="modal" class="fixed inset-0 bg-slate-900/40 backdrop-blur-sm overflow-y-auto h-full w-full hidden z-50">
            <div class="relative top-10 mx-auto p-5 border border-slate-200 w-full max-w-2xl shadow-2xl rounded-2xl bg-white">
                <div id="modal-content" class="mt-3 text-center"></div>
            </div>
        </div>
        `;
    }
};