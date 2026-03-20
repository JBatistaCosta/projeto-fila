// uiadmin/templates/emailSettings.js
// View de Configurações de E-mail — Motor de Disparo de Convites

export const EmailSettingsView = {
    render() {
        return `
        <div id="view-settings" class="hidden animate-fade-in">

            <!-- Header Section -->
            <div class="mb-8">
                <div class="flex items-center gap-3 mb-1">
                    <div class="p-2.5 rounded-xl bg-[#294d93]/20 border border-[#294d93]/30">
                        <i data-lucide="mail" class="w-5 h-5 text-[#5b80c8]"></i>
                    </div>
                    <div>
                        <p class="text-xs uppercase tracking-widest text-slate-500 font-bold">Comunicação</p>
                        <h3 class="text-lg font-bold text-white">Motor de Envio de Convites</h3>
                    </div>
                </div>
                <p class="text-slate-400 text-sm mt-2 ml-14">
                    Selecione como os e-mails de convite são disparados aos utilizadores.
                    A configuração é aplicada globalmente para todas as instituições.
                </p>
            </div>

            <!-- Provider Cards -->
            <div class="grid grid-cols-1 md:grid-cols-2 gap-5 max-w-3xl mb-8">

                <!-- Resend Card -->
                <div id="card-provider-RESEND"
                    class="provider-card relative bg-slate-900 border-2 rounded-2xl p-6 cursor-pointer transition-all duration-300 border-slate-700 hover:border-[#294d93]/60"
                    onclick="setEmailProvider('RESEND')">

                    <div class="flex items-start justify-between mb-4">
                        <div class="flex items-center gap-3">
                            <div class="p-2.5 rounded-xl bg-[#294d93]/15 border border-[#294d93]/25">
                                <i data-lucide="sparkles" class="w-5 h-5 text-[#5b80c8]"></i>
                            </div>
                            <div>
                                <p class="font-bold text-white text-sm">Resend</p>
                                <p class="text-xs text-slate-400">E-mail Profissional (HTML)</p>
                            </div>
                        </div>
                        <!-- Toggle -->
                        <div id="toggle-RESEND" class="switch-regexmed flex-shrink-0">
                            <div class="switch-thumb"></div>
                        </div>
                    </div>

                    <ul class="space-y-2">
                        <li class="flex items-center gap-2 text-xs text-slate-400">
                            <i data-lucide="check" class="w-3.5 h-3.5 text-emerald-400 flex-shrink-0"></i>
                            Template HTML com branding RegexMed
                        </li>
                        <li class="flex items-center gap-2 text-xs text-slate-400">
                            <i data-lucide="check" class="w-3.5 h-3.5 text-emerald-400 flex-shrink-0"></i>
                            Rastreamento de abertura e clique
                        </li>
                        <li class="flex items-center gap-2 text-xs text-slate-400">
                            <i data-lucide="check" class="w-3.5 h-3.5 text-emerald-400 flex-shrink-0"></i>
                            Fallback automático para Firebase em caso de cota
                        </li>
                    </ul>

                    <!-- Active Badge -->
                    <div id="badge-RESEND" class="provider-badge hidden absolute top-4 right-4 bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 text-[10px] font-bold uppercase tracking-wider px-2 py-1 rounded-full">
                        ✓ Ativo
                    </div>
                </div>

                <!-- Firebase Card -->
                <div id="card-provider-FIREBASE"
                    class="provider-card relative bg-slate-900 border-2 rounded-2xl p-6 cursor-pointer transition-all duration-300 border-slate-700 hover:border-orange-500/40"
                    onclick="setEmailProvider('FIREBASE')">

                    <div class="flex items-start justify-between mb-4">
                        <div class="flex items-center gap-3">
                            <div class="p-2.5 rounded-xl bg-orange-500/10 border border-orange-500/20">
                                <i data-lucide="flame" class="w-5 h-5 text-orange-400"></i>
                            </div>
                            <div>
                                <p class="font-bold text-white text-sm">Firebase Auth</p>
                                <p class="text-xs text-slate-400">Nativo / Fallback de Segurança</p>
                            </div>
                        </div>
                        <!-- Toggle -->
                        <div id="toggle-FIREBASE" class="switch-regexmed flex-shrink-0">
                            <div class="switch-thumb"></div>
                        </div>
                    </div>

                    <ul class="space-y-2">
                        <li class="flex items-center gap-2 text-xs text-slate-400">
                            <i data-lucide="check" class="w-3.5 h-3.5 text-orange-400 flex-shrink-0"></i>
                            Custo zero — incluso no Firebase
                        </li>
                        <li class="flex items-center gap-2 text-xs text-slate-400">
                            <i data-lucide="check" class="w-3.5 h-3.5 text-orange-400 flex-shrink-0"></i>
                            Link de redefinição via <code class="text-[10px] bg-slate-800 px-1 rounded">generatePasswordResetLink</code>
                        </li>
                        <li class="flex items-center gap-2 text-xs text-slate-400">
                            <i data-lucide="check" class="w-3.5 h-3.5 text-orange-400 flex-shrink-0"></i>
                            Confiável como fallback automático do Resend
                        </li>
                    </ul>

                    <!-- Active Badge -->
                    <div id="badge-FIREBASE" class="provider-badge hidden absolute top-4 right-4 bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 text-[10px] font-bold uppercase tracking-wider px-2 py-1 rounded-full">
                        ✓ Ativo
                    </div>
                </div>
            </div>

            <!-- Status bar -->
            <div class="max-w-3xl bg-slate-900/60 border border-slate-800 rounded-xl px-5 py-3.5 flex items-center gap-3">
                <i data-lucide="info" class="w-4 h-4 text-[#5b80c8] flex-shrink-0"></i>
                <p id="email-settings-status" class="text-xs text-slate-400">
                    A carregar configuração actual...
                </p>
            </div>

        </div>
        `;
    }
};
