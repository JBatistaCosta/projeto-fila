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
            <div id="login-view">
                <div class="min-h-screen flex items-center justify-center bg-gradient-to-br from-slate-100 to-indigo-50 p-4">
                    <div class="bg-white p-8 rounded-2xl shadow-xl max-w-md w-full border border-slate-100">
                        <div class="text-center mb-8">
                            <div class="w-16 h-16 bg-indigo-600 rounded-2xl flex items-center justify-center mx-auto mb-4 shadow-lg shadow-indigo-600/30">
                                <span class="text-2xl text-white">🏥</span>
                            </div>
                            <h2 class="text-2xl font-black text-slate-800">Acesso ao Sistema</h2>
                            <p class="text-sm text-slate-400 mt-1">Gestão Hospitalar Integrada</p>
                        </div>
                        <form id="login-form" class="space-y-4">
                            <div>
                                <label class="text-xs font-bold text-slate-600 block mb-1.5">Email</label>
                                <input type="email" id="login-email" required class="w-full rounded-xl border-slate-200 p-3 text-sm focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-400 bg-slate-50">
                            </div>
                            <div>
                                <label class="text-xs font-bold text-slate-600 block mb-1.5">Senha</label>
                                <input type="password" id="login-password" required class="w-full rounded-xl border-slate-200 p-3 text-sm focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-400 bg-slate-50">
                            </div>
                            <button type="submit" class="w-full bg-indigo-600 text-white font-bold py-3 rounded-xl hover:bg-indigo-700 transition shadow-md shadow-indigo-600/20">Entrar</button>
                        </form>
                        <p id="login-error" class="text-red-500 text-sm mt-4 text-center"></p>
                        <div class="mt-6 border-t border-slate-100 pt-4 text-center text-sm text-slate-500">
                            <p>Ainda não possui acesso?</p>
                            <p class="mt-2">O acesso ao sistema é gerenciado pela sua Instituição.</p>
                            <p class="mt-1 font-semibold text-slate-600">Solicite o seu cadastro ao Administrador local.</p>
                            <p class="mt-4 pt-4 border-t border-slate-100 text-xs text-slate-400">Deseja cadastrar uma nova Instituição? <br> Entre em contato com o suporte técnico.</p>
                        </div>
                    </div>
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
                <div class="flex items-center gap-3 px-4 h-14 border-b border-white/10 flex-shrink-0">
                    <div class="w-8 h-8 bg-indigo-500 rounded-lg flex items-center justify-center text-sm font-black shadow-md flex-shrink-0">🏥</div>
                    <span class="nav-label text-sm font-bold tracking-tight truncate" id="sidebar-institution-name">Hospital</span>
                </div>

                <!-- Patient Badge -->
                <div class="px-3 py-2 flex-shrink-0">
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
                    <div class="nav-item-wrapper sidebar-nav-item nav-btn" data-view="reception">
                        <div class="nav-icon bg-blue-500/20">📋</div>
                        <span class="nav-label">Recepção</span>
                    </div>
                    <div class="nav-item-wrapper sidebar-nav-item nav-btn" data-view="cadastro">
                        <div class="nav-icon bg-fuchsia-500/20">👤</div>
                        <span class="nav-label">Cadastro</span>
                    </div>
                    <div class="nav-item-wrapper sidebar-nav-item nav-btn" data-view="triage">
                        <div class="nav-icon bg-orange-500/20">🩺</div>
                        <span class="nav-label">Triagem</span>
                    </div>
                    <div class="nav-item-wrapper sidebar-nav-item nav-btn" data-view="doctor">
                        <div class="nav-icon bg-red-500/20">❤️</div>
                        <span class="nav-label">Médico</span>
                    </div>
                    <div class="nav-item-wrapper sidebar-nav-item nav-btn" data-view="radiology">
                        <div class="nav-icon bg-indigo-500/20">🔬</div>
                        <span class="nav-label">Radiologia</span>
                    </div>
                    <div class="nav-item-wrapper sidebar-nav-item nav-btn" data-view="nursing">
                        <div class="nav-icon bg-emerald-500/20">💉</div>
                        <span class="nav-label">Enfermaria</span>
                    </div>
                    <div class="nav-item-wrapper sidebar-nav-item nav-btn" data-view="same">
                        <div class="nav-icon bg-amber-500/20">📂</div>
                        <span class="nav-label">SAME / Pront.</span>
                    </div>
                    <div class="nav-item-wrapper sidebar-nav-item nav-btn" data-view="pharmacy">
                        <div class="nav-icon bg-violet-500/20">💊</div>
                        <span class="nav-label">Farmácia</span>
                    </div>

                    <div class="my-2 border-t border-white/10"></div>

                    <div class="nav-item-wrapper sidebar-nav-item nav-btn" data-view="panel">
                        <div class="nav-icon bg-slate-500/20">📺</div>
                        <span class="nav-label">Painel</span>
                    </div>
                    <div class="nav-item-wrapper sidebar-nav-item nav-btn" data-view="announcements">
                        <div class="nav-icon bg-cyan-500/20">📢</div>
                        <span class="nav-label">Avisos</span>
                    </div>
                    <div class="nav-item-wrapper sidebar-nav-item nav-btn" data-view="monitoring">
                        <div class="nav-icon bg-purple-500/20">📊</div>
                        <span class="nav-label">Acompanhamento</span>
                    </div>
                    <button class="nav-item-wrapper sidebar-nav-item w-full nav-btn" data-view="inpatient">
                        <div class="nav-icon bg-cyan-500/20">🛏️</div>
                        <span class="nav-label">Internamento</span>
                    </button>
                    <button class="nav-item-wrapper sidebar-nav-item w-full nav-btn" data-view="hygiene">
                        <div class="nav-icon text-amber-500">✨</div>
                        <span class="nav-label">Higienização</span>
                    </button>
                    <div class="nav-item-wrapper sidebar-nav-item nav-btn" data-view="indicadores">
                        <div class="nav-icon bg-teal-500/20">📈</div>
                        <span class="nav-label">Indicadores</span>
                    </div>
                    <div class="nav-item-wrapper sidebar-nav-item nav-btn" data-view="billing">
                        <div class="nav-icon bg-green-500/20">💰</div>
                        <span class="nav-label">Faturamento</span>
                    </div>
                    <div class="nav-item-wrapper sidebar-nav-item nav-btn" data-view="reports">
                        <div class="nav-icon bg-indigo-500/20">🧾</div>
                        <span class="nav-label">Repasses Médico</span>
                    </div>

                    <div class="my-2 border-t border-white/10"></div>

                    <a href="#" id="nav-inst-dash-link" class="sidebar-nav-item no-underline hidden">
                        <div class="nav-icon bg-emerald-500/20 text-emerald-400">🏢</div>
                        <span class="nav-label text-emerald-400 font-bold">Gestão da Unidade</span>
                    </a>
                    <a href="users.html" id="nav-users-link" class="sidebar-nav-item no-underline hidden">
                        <div class="nav-icon bg-yellow-500/20 text-yellow-500">👥</div>
                        <span class="nav-label font-bold text-yellow-500">Usuários</span>
                    </a>
                    <div class="sidebar-nav-item nav-btn" data-action="open-popup">
                        <div class="nav-icon bg-blue-400/20">💊</div>
                        <span class="nav-label">Bulário</span>
                    </div>
                    <div class="nav-item-wrapper sidebar-nav-item nav-btn" data-view="config">
                        <div class="nav-icon bg-slate-400/20">⚙️</div>
                        <span class="nav-label">Configurações</span>
                    </div>
                </nav>

                <!-- Sidebar Footer: Collapse + Logout -->
                <div class="flex-shrink-0 border-t border-white/10 p-3 space-y-1">
                    <button id="sidebar-collapse-btn" class="sidebar-nav-item w-full" onclick="window.toggleSidebar()">
                        <div class="nav-icon bg-white/10">
                            <svg id="sidebar-collapse-icon" class="w-4 h-4 transition-transform" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 19l-7-7 7-7"/></svg>
                        </div>
                        <span class="nav-label">Recolher</span>
                    </button>
                    <button data-action="logout" class="sidebar-nav-item w-full hover:!bg-red-500/20 hover:!text-red-300">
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

            <!-- ═══ MOBILE BOTTOM NAV ═══ -->
            <div class="mobile-bottom-nav hidden" id="mobile-nav">
                <div class="mobile-nav-item nav-btn" data-view="reception"><span class="text-lg">📋</span><span>Recepção</span></div>
                <div class="mobile-nav-item nav-btn" data-view="triage"><span class="text-lg">🩺</span><span>Triagem</span></div>
                <div class="mobile-nav-item nav-btn" data-view="doctor"><span class="text-lg">❤️</span><span>Médico</span></div>
                <div class="mobile-nav-item nav-btn" data-view="nursing"><span class="text-lg">💉</span><span>Enfermaria</span></div>
                <div class="mobile-nav-item nav-btn" data-view="same"><span class="text-lg">📂</span><span>SAME</span></div>
                <div class="mobile-nav-item nav-btn" data-view="pharmacy"><span class="text-lg">💊</span><span>Farmácia</span></div>
                <div class="mobile-nav-item nav-btn" data-view="hygiene"><span class="text-lg">✨</span><span>Limpeza</span></div>
                <div class="mobile-nav-item nav-btn" data-view="panel"><span class="text-lg">📺</span><span>Painel</span></div>
                <div class="mobile-nav-item nav-btn" data-view="config"><span class="text-lg">⚙️</span><span>Mais</span></div>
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