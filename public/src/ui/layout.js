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
                    <input type="text" id="qr-patient-name" required class="w-full rounded-xl border-slate-200 shadow-sm p-3 mb-4 text-lg focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-400" placeholder="Seu Nome">
                    <button type="submit" class="w-full bg-indigo-600 hover:bg-indigo-700 text-white font-bold py-3 px-4 rounded-xl transition shadow-md shadow-indigo-600/20">Enviar</button>
                </form>
            </div>
        </div>

        <div id="auth-container">
            <!-- 2-column portal login -->
            <div class="min-h-screen grid grid-cols-1 lg:grid-cols-2 bg-slate-950">

                <!-- ══ LEFT: Visual Column (desktop only) ══ -->
                <div class="portal-left-panel hidden lg:flex flex-col items-center justify-center p-12 relative overflow-hidden">
                    <div class="absolute -top-24 -left-24 w-80 h-80 rounded-full bg-indigo-500/10 blur-3xl pointer-events-none"></div>
                    <div class="absolute -bottom-24 -right-24 w-80 h-80 rounded-full bg-indigo-400/8 blur-3xl pointer-events-none"></div>
                    <div class="relative z-10 text-center max-w-xs mx-auto">
                        <div class="w-24 h-24 bg-gradient-to-br from-indigo-500 to-indigo-700 rounded-3xl flex items-center justify-center mx-auto mb-6 shadow-2xl shadow-indigo-900/60">
                            <span class="text-5xl">🏥</span>
                        </div>
                        <h1 class="text-4xl font-black text-white mb-2 tracking-tight">IronHealth</h1>
                        <p class="text-indigo-200/60 text-base font-medium mb-10">Gestão Hospitalar Integrada</p>
                        <div class="text-left space-y-3.5">
                            <div class="flex items-center gap-3"><div class="w-7 h-7 rounded-lg bg-emerald-500/15 flex items-center justify-center flex-shrink-0"><span class="text-emerald-400 text-xs font-bold">✓</span></div><span class="text-slate-300 text-sm">Fila de atendimento em tempo real</span></div>
                            <div class="flex items-center gap-3"><div class="w-7 h-7 rounded-lg bg-emerald-500/15 flex items-center justify-center flex-shrink-0"><span class="text-emerald-400 text-xs font-bold">✓</span></div><span class="text-slate-300 text-sm">Prontuário e prescrição digital</span></div>
                            <div class="flex items-center gap-3"><div class="w-7 h-7 rounded-lg bg-emerald-500/15 flex items-center justify-center flex-shrink-0"><span class="text-emerald-400 text-xs font-bold">✓</span></div><span class="text-slate-300 text-sm">Indicadores e relatórios gerenciais</span></div>
                            <div class="flex items-center gap-3"><div class="w-7 h-7 rounded-lg bg-emerald-500/15 flex items-center justify-center flex-shrink-0"><span class="text-emerald-400 text-xs font-bold">✓</span></div><span class="text-slate-300 text-sm">Internamento e controle de leitos</span></div>
                        </div>
                    </div>
                    <div class="absolute bottom-6 left-0 right-0 text-center">
                        <p class="text-slate-700 text-xs">© 2025 IronHealth · Todos os direitos reservados</p>
                    </div>
                </div>

                <!-- ══ RIGHT: Action Column ══ -->
                <div class="flex flex-col items-center justify-center p-6 sm:p-10 min-h-screen">

                    <!-- Mobile logo -->
                    <div class="lg:hidden mb-8 text-center">
                        <div class="w-14 h-14 bg-indigo-600 rounded-2xl flex items-center justify-center mx-auto mb-3 shadow-lg shadow-indigo-600/30">
                            <span class="text-2xl">🏥</span>
                        </div>
                        <h1 class="text-xl font-black text-white">IronHealth</h1>
                    </div>

                    <!-- ── PORTAL CARDS GRID ── -->
                    <div id="portal-cards-grid" class="w-full max-w-md">
                        <div class="text-center mb-6">
                            <h2 class="text-xl font-black text-white">Bem-vindo</h2>
                            <p class="text-slate-500 text-sm mt-1">Selecione sua área de acesso</p>
                        </div>
                        <div class="grid grid-cols-2 gap-3">

                            <!-- Admin -->
                            <button onclick="selectPortalCard('admin')" class="portal-card portal-card-admin bg-slate-900 border border-slate-800 hover:border-indigo-500/70 rounded-2xl p-5 flex flex-col items-start gap-3 text-left group transition-all">
                                <div class="w-11 h-11 rounded-xl bg-indigo-500/10 flex items-center justify-center text-indigo-400 group-hover:bg-indigo-500/20 transition-colors">
                                    <svg class="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke-width="1.5" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" d="M3.75 21h16.5M4.5 3h15M5.25 3v18m13.5-18v18M9 6.75h1.5m-1.5 3h1.5m-1.5 3h1.5m3-6H15m-1.5 3H15m-1.5 3H15M9 21v-3.375c0-.621.504-1.125 1.125-1.125h3.75c.621 0 1.125.504 1.125 1.125V21"/></svg>
                                </div>
                                <div><div class="text-sm font-bold text-white leading-tight">Administração</div><div class="text-[11px] text-slate-500 mt-0.5">Gestão da Unidade</div></div>
                            </button>

                            <!-- Hospital -->
                            <button onclick="selectPortalCard('hospital')" class="portal-card portal-card-hospital bg-slate-900 border border-slate-800 hover:border-rose-500/70 rounded-2xl p-5 flex flex-col items-start gap-3 text-left group transition-all">
                                <div class="w-11 h-11 rounded-xl bg-rose-500/10 flex items-center justify-center text-rose-400 group-hover:bg-rose-500/20 transition-colors">
                                    <svg class="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke-width="1.5" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" d="M21 8.25c0-2.485-2.099-4.5-4.688-4.5-1.935 0-3.597 1.126-4.312 2.733-.715-1.607-2.377-2.733-4.313-2.733C5.1 3.75 3 5.765 3 8.25c0 7.22 9 12 9 12s9-4.78 9-12Z"/></svg>
                                </div>
                                <div><div class="text-sm font-bold text-white leading-tight">Hospital / Clínica</div><div class="text-[11px] text-slate-500 mt-0.5">Atendimento clínico</div></div>
                            </button>

                            <!-- Panel -->
                            <button onclick="selectPortalCard('panel')" class="portal-card portal-card-panel bg-slate-900 border border-slate-800 hover:border-slate-400/70 rounded-2xl p-5 flex flex-col items-start gap-3 text-left group transition-all">
                                <div class="w-11 h-11 rounded-xl bg-slate-400/10 flex items-center justify-center text-slate-300 group-hover:bg-slate-400/20 transition-colors">
                                    <svg class="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke-width="1.5" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" d="M9 17.25v1.007a3 3 0 0 1-.879 2.122L7.5 21h9l-.621-.621A3 3 0 0 1 15 18.257V17.25m6-12V15a2.25 2.25 0 0 1-2.25 2.25H5.25A2.25 2.25 0 0 1 3 15V5.25m18 0A2.25 2.25 0 0 0 18.75 3H5.25A2.25 2.25 0 0 0 3 5.25m18 0H3"/></svg>
                                </div>
                                <div><div class="text-sm font-bold text-white leading-tight">Painel de Avisos</div><div class="text-[11px] text-slate-500 mt-0.5">Display TV / Sala</div></div>
                            </button>

                            <!-- Billing -->
                            <button onclick="selectPortalCard('billing')" class="portal-card portal-card-billing bg-slate-900 border border-slate-800 hover:border-emerald-500/70 rounded-2xl p-5 flex flex-col items-start gap-3 text-left group transition-all">
                                <div class="w-11 h-11 rounded-xl bg-emerald-500/10 flex items-center justify-center text-emerald-400 group-hover:bg-emerald-500/20 transition-colors">
                                    <svg class="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke-width="1.5" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" d="M9 14.25l6-6m4.5-3.493V21.75l-3.75-1.5-3.75 1.5-3.75-1.5-3.75 1.5V4.757c0-1.108.806-2.057 1.907-2.185a48.507 48.507 0 0 1 11.186 0c1.1.128 1.907 1.077 1.907 2.185Z"/></svg>
                                </div>
                                <div><div class="text-sm font-bold text-white leading-tight">Faturamento</div><div class="text-[11px] text-slate-500 mt-0.5">Auditoria &amp; TISS</div></div>
                            </button>

                        </div>
                    </div>

                    <!-- ── LOGIN PANEL (shown after card click) ── -->
                    <div id="login-panel" class="hidden w-full max-w-md">
                        <div class="flex items-center gap-3 mb-7">
                            <button onclick="showPortalCards()" class="text-slate-500 hover:text-white transition-colors flex items-center gap-1.5 text-sm">
                                <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke-width="2" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" d="M10.5 19.5 3 12m0 0 7.5-7.5M3 12h18"/></svg>
                                Trocar acesso
                            </button>
                            <span id="selected-portal-badge" class="text-xs font-bold px-3 py-1 rounded-full"></span>
                        </div>
                        <form id="login-form" class="space-y-4">
                            <div>
                                <label class="text-xs font-bold text-slate-400 block mb-1.5">Email</label>
                                <input type="email" id="login-email" required autocomplete="email" class="w-full bg-slate-900 border border-slate-700 rounded-xl px-4 py-3 text-sm text-white placeholder-slate-600 focus:border-indigo-500 focus:outline-none transition-colors">
                            </div>
                            <div>
                                <label class="text-xs font-bold text-slate-400 block mb-1.5">Senha</label>
                                <input type="password" id="login-password" required autocomplete="current-password" class="w-full bg-slate-900 border border-slate-700 rounded-xl px-4 py-3 text-sm text-white placeholder-slate-600 focus:border-indigo-500 focus:outline-none transition-colors">
                            </div>
                            <button type="submit" id="login-submit-btn" class="w-full bg-indigo-600 text-white font-bold py-3 rounded-xl hover:bg-indigo-500 active:bg-indigo-700 transition-colors flex items-center justify-center gap-2 shadow-lg shadow-indigo-900/30">
                                <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke-width="2" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" d="M15.75 9V5.25A2.25 2.25 0 0 0 13.5 3h-6a2.25 2.25 0 0 0-2.25 2.25v13.5A2.25 2.25 0 0 0 7.5 21h6a2.25 2.25 0 0 0 2.25-2.25V15m3 0 3-3m0 0-3-3m3 3H9"/></svg>
                                Entrar
                            </button>
                        </form>
                        <p id="login-error" class="text-red-400 text-sm mt-4 text-center hidden"></p>
                        <p class="text-center text-xs text-slate-700 mt-6">O acesso é gerenciado pela sua Instituição.<br>Solicite ao Administrador local.</p>
                    </div>

                    <!-- ── INVITE ACCEPTANCE PANEL (shown when URL has ?invite=TOKEN) ── -->
                    <div id="invite-panel" class="hidden w-full max-w-md">
                        <div class="text-center mb-6">
                            <div class="w-14 h-14 bg-emerald-600 rounded-2xl flex items-center justify-center mx-auto mb-4 shadow-lg shadow-emerald-600/30">
                                <svg class="w-7 h-7 text-white" fill="none" viewBox="0 0 24 24" stroke-width="1.5" stroke="currentColor">
                                    <path stroke-linecap="round" stroke-linejoin="round" d="M21.75 6.75v10.5a2.25 2.25 0 0 1-2.25 2.25h-15a2.25 2.25 0 0 1-2.25-2.25V6.75m19.5 0A2.25 2.25 0 0 0 19.5 4.5h-15a2.25 2.25 0 0 0-2.25 2.25m19.5 0v.243a2.25 2.25 0 0 1-1.07 1.916l-7.5 4.615a2.25 2.25 0 0 1-2.36 0L3.32 8.91a2.25 2.25 0 0 1-1.07-1.916V6.75"/>
                                </svg>
                            </div>
                            <h2 class="text-xl font-black text-white">Aceitar Convite</h2>
                            <p id="invite-institution-label" class="text-slate-400 text-sm mt-1">Validando convite...</p>
                        </div>

                        <!-- Loading state -->
                        <div id="invite-loading" class="text-center py-8">
                            <i data-lucide="loader-2" class="w-8 h-8 animate-spin text-emerald-400 mx-auto"></i>
                        </div>

                        <!-- Form state (shown after acceptInvite succeeds + signInWithCustomToken) -->
                        <div id="invite-form-section" class="hidden space-y-4">
                            <p class="text-slate-300 text-sm text-center">Defina sua senha de acesso ao sistema:</p>
                            <div>
                                <label class="text-xs text-slate-400 mb-1.5 block font-medium">Nova senha</label>
                                <input id="invite-password" type="password" placeholder="Mínimo 8 caracteres"
                                    class="w-full bg-slate-800 border border-slate-700 rounded-xl px-4 py-3 text-white text-sm focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500 transition"/>
                            </div>
                            <div>
                                <label class="text-xs text-slate-400 mb-1.5 block font-medium">Confirmar senha</label>
                                <input id="invite-password-confirm" type="password" placeholder="Repita a senha"
                                    class="w-full bg-slate-800 border border-slate-700 rounded-xl px-4 py-3 text-white text-sm focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500 transition"/>
                            </div>
                            <button onclick="window.submitInvitePassword()"
                                class="w-full bg-emerald-600 hover:bg-emerald-500 text-white font-bold py-3 rounded-xl transition shadow-lg shadow-emerald-600/20">
                                Definir Senha e Entrar
                            </button>
                            <button onclick="window.ctxCancelAndLogout()"
                                class="w-full text-slate-500 hover:text-red-400 text-sm py-2 transition-colors">
                                Cancelar e sair
                            </button>
                        </div>

                        <!-- Error state -->
                        <div id="invite-error-section" class="hidden text-center py-6 space-y-4">
                            <div class="w-14 h-14 bg-red-500/10 rounded-full flex items-center justify-center mx-auto">
                                <i data-lucide="x-circle" class="w-7 h-7 text-red-400"></i>
                            </div>
                            <p class="text-red-400 text-sm font-medium" id="invite-error-msg">Link inválido ou expirado.</p>
                            <button onclick="window.showPortalCards()" class="text-indigo-400 text-sm hover:underline">
                                ← Voltar ao login
                            </button>
                        </div>
                    </div><!-- /#invite-panel -->

                </div><!-- /right column -->
            </div><!-- /grid -->
        </div><!-- /#auth-container -->

        <!-- ══ CONTEXT MODAL (3 Steps) ══ -->
        <div id="context-modal" class="hidden fixed inset-0 z-[200] bg-slate-950/95 backdrop-blur-sm flex items-center justify-center p-4">
            <div class="bg-slate-900 border border-slate-700/60 rounded-2xl w-full max-w-lg shadow-2xl overflow-hidden flex flex-col">

                <!-- Modal Header + Stepper -->
                <div class="p-5 border-b border-slate-800 bg-slate-950/40 flex-shrink-0">
                    <div class="flex items-center justify-between mb-4">
                        <div>
                            <h3 class="text-base font-bold text-white">Confirmar Acesso</h3>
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
                            <span id="ctx-label-1" class="text-[10px] font-bold text-indigo-400 uppercase tracking-wide">Lotação</span>
                        </div>
                        <div class="flex-1 h-px bg-slate-800 mx-1" id="ctx-line-1"></div>
                        <div class="flex items-center gap-1.5 flex-shrink-0">
                            <div id="ctx-dot-2" class="ctx-step-dot"></div>
                            <span id="ctx-label-2" class="text-[10px] font-bold text-slate-600 uppercase tracking-wide">Cargo</span>
                        </div>
                        <div class="flex-1 h-px bg-slate-800 mx-1" id="ctx-line-2"></div>
                        <div class="flex items-center gap-1.5 flex-shrink-0" id="ctx-step3-indicator">
                            <div id="ctx-dot-3" class="ctx-step-dot"></div>
                            <span id="ctx-label-3" class="text-[10px] font-bold text-slate-600 uppercase tracking-wide">Ambiente</span>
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

                </div>

                <!-- Modal Footer -->
                <div class="p-5 border-t border-slate-800 bg-slate-950/20 flex gap-3 flex-shrink-0">
                    <button id="ctx-back-btn" onclick="ctxGoBack()" class="hidden border border-slate-700 text-slate-300 hover:text-white hover:border-slate-500 font-bold py-2.5 px-5 rounded-xl transition-colors text-sm">
                        ← Voltar
                    </button>
                    <button id="ctx-next-btn" onclick="ctxGoNext()" class="flex-1 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 disabled:cursor-not-allowed text-white font-bold py-2.5 rounded-xl transition-colors text-sm" disabled>
                        Próximo →
                    </button>
                </div>
            </div>
        </div>

        <div id="main-app-container" class="hidden">

            <!-- ═══ SIDEBAR ═══ -->
            <aside id="app-sidebar" class="app-sidebar glass-sidebar fixed top-0 left-0 h-full z-40 flex flex-col text-white">
                <!-- Sidebar Header -->
                <div class="sidebar-header flex items-center gap-3 px-4 h-14 border-b border-white/10 flex-shrink-0">
                    <div class="w-8 h-8 bg-indigo-500 rounded-lg flex items-center justify-center text-sm font-black shadow-md flex-shrink-0">🏥</div>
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
                        <div class="nav-icon bg-indigo-500/20">🔬</div>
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
                        <div class="nav-icon bg-indigo-500/20">🧾</div>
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
                        <div id="header-clock" class="text-sm font-mono font-bold text-slate-600 bg-slate-100 px-3 py-1.5 rounded-lg"></div>
                        <div class="flex items-center gap-2 bg-slate-50 rounded-xl px-3 py-1.5 border border-slate-100">
                            <div class="w-7 h-7 bg-indigo-100 text-indigo-600 rounded-full flex items-center justify-center text-xs font-black">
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