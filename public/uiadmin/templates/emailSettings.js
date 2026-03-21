// uiadmin/templates/emailSettings.js

export const EmailSettingsView = {
    render() {
        return `
        <div id="view-settings" class="hidden animate-fade-in p-6">

            <!-- Header Section -->
            <div class="mb-8 flex justify-between items-end">
                <div>
                    <div class="flex items-center gap-3 mb-1">
                        <div class="p-2.5 rounded-xl bg-indigo-500/20 border border-indigo-500/30 shadow-[0_0_15px_rgba(99,102,241,0.2)]">
                            <i data-lucide="rocket" class="w-6 h-6 text-indigo-400"></i>
                        </div>
                        <div>
                            <p class="text-[10px] uppercase tracking-widest text-indigo-500 font-bold flex items-center gap-2">
                                <span class="relative flex h-2 w-2">
                                  <span class="animate-ping absolute inline-flex h-full w-full rounded-full bg-indigo-400 opacity-75"></span>
                                  <span class="relative inline-flex rounded-full h-2 w-2 bg-indigo-500"></span>
                                </span>
                                Antigravity Mode
                            </p>
                            <h3 class="text-2xl font-bold text-white tracking-tight">Gestão Resend</h3>
                        </div>
                    </div>
                    <p class="text-slate-400 text-sm mt-2 ml-14 max-w-xl">
                        Monitoramento em tempo real, edição avançada de templates e controle absoluto sobre os disparos de e-mail transacionais gerados pelas Cloud Functions.
                    </p>
                </div>
                
                <button type="button" onclick="window.testResend()" class="bg-indigo-600 hover:bg-indigo-500 text-white px-5 py-2.5 rounded-lg font-bold flex items-center gap-2 transition-all shadow-lg shadow-indigo-600/20 hover:shadow-indigo-500/40 border border-indigo-500/50 hover:-translate-y-0.5">
                    <i data-lucide="send" class="w-4 h-4"></i> Disparar Teste
                </button>
            </div>

            <!-- Dashboard Grid -->
            <div class="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-8">
                
                <!-- Cota Card -->
                <div class="bg-gradient-to-br from-slate-900 to-slate-950 border border-slate-800 rounded-2xl p-6 relative overflow-hidden group hover:border-indigo-500/50 transition-colors">
                    <div class="absolute top-0 right-0 p-4 opacity-10 group-hover:opacity-20 transition-opacity">
                        <i data-lucide="pie-chart" class="w-24 h-24 text-indigo-400"></i>
                    </div>
                    <p class="text-slate-400 text-xs font-bold tracking-wider uppercase mb-1">Cota Mensal</p>
                    <div class="flex items-end gap-2 mb-4">
                        <h4 class="text-4xl font-mono font-bold text-white">4.2<span class="text-indigo-500">%</span></h4>
                        <span class="text-slate-500 text-sm mb-1 line-through">126 / 3000 envios</span>
                    </div>
                    
                    <!-- Progress Bar -->
                    <div class="w-full bg-slate-800 rounded-full h-2 mb-2 overflow-hidden border border-slate-700">
                        <div class="bg-gradient-to-r from-indigo-600 to-fuchsia-500 h-2 rounded-full shadow-[0_0_10px_rgba(99,102,241,0.5)]" style="width: 4.2%"></div>
                    </div>
                    <p class="text-[10px] text-slate-500 text-right">Renova em 14 dias</p>
                </div>

                <!-- Status Card -->
                <div class="bg-gradient-to-br from-slate-900 to-slate-950 border border-slate-800 rounded-2xl p-6 relative overflow-hidden group hover:border-emerald-500/50 transition-colors">
                    <div class="absolute top-0 right-0 p-4 opacity-10 group-hover:opacity-20 transition-opacity">
                        <i data-lucide="check-circle-2" class="w-24 h-24 text-emerald-400"></i>
                    </div>
                    <p class="text-slate-400 text-xs font-bold tracking-wider uppercase mb-1">Taxa de Entrega</p>
                    <div class="flex items-end gap-2 mb-4">
                        <h4 class="text-4xl font-mono font-bold text-white">99.8<span class="text-emerald-500">%</span></h4>
                        <span class="text-emerald-400/80 text-sm flex items-center mb-1"><i data-lucide="trending-up" class="w-4 h-4 mr-1"></i> Ótimo</span>
                    </div>
                    <div class="flex justify-between text-xs text-slate-400 mt-5 border-t border-slate-800 pt-3">
                        <span class="flex items-center gap-1"><span class="w-2 h-2 rounded-full bg-emerald-500"></span> 125 Entregues</span>
                        <span class="flex items-center gap-1"><span class="w-2 h-2 rounded-full bg-amber-500"></span> 1 Rejeitado</span>
                    </div>
                </div>

                <!-- Engagement Card -->
                <div class="bg-gradient-to-br from-slate-900 to-slate-950 border border-slate-800 rounded-2xl p-6 relative overflow-hidden group hover:border-fuchsia-500/50 transition-colors">
                    <div class="absolute top-0 right-0 p-4 opacity-10 group-hover:opacity-20 transition-opacity">
                        <i data-lucide="mouse-pointer-click" class="w-24 h-24 text-fuchsia-400"></i>
                    </div>
                    <p class="text-slate-400 text-xs font-bold tracking-wider uppercase mb-1">Engajamento</p>
                    <div class="flex items-end gap-2 mb-4">
                        <h4 class="text-4xl font-mono font-bold text-white">68.4<span class="text-fuchsia-500">%</span></h4>
                        <span class="text-slate-500 text-sm mb-1">Open Rate</span>
                    </div>
                    <div class="flex gap-4 text-xs text-slate-400 mt-5 border-t border-slate-800 pt-3">
                        <div><strong class="text-white">86</strong> Abertos</div>
                        <div><strong class="text-white">42</strong> Clicados</div>
                    </div>
                </div>
            </div>

            <!-- Content Area: Editor and Logs -->
            <div class="grid grid-cols-1 lg:grid-cols-2 gap-6">
                
                <!-- Template Editor Mockup -->
                <div class="bg-slate-900 border border-slate-800 rounded-2xl flex flex-col overflow-hidden">
                    <div class="p-4 border-b border-slate-800 flex justify-between items-center bg-slate-900/50">
                        <h4 class="font-bold text-white flex items-center gap-2">
                            <i data-lucide="file-code-2" class="w-4 h-4 text-indigo-400"></i>
                            Editor de Templates
                        </h4>
                        <select class="bg-slate-950 border border-slate-700 text-slate-300 text-xs rounded px-2 py-1 outline-none focus:border-indigo-500">
                            <option>Convite / Boas-vindas</option>
                            <option>Redefinição de Senha</option>
                        </select>
                    </div>
                    <div class="flex-1 bg-slate-950 p-4 font-mono text-xs text-slate-300 overflow-y-auto" style="min-height: 250px;">
                        <span class="text-pink-400">&lt;div</span> <span class="text-green-300">class=</span><span class="text-yellow-300">"container"</span><span class="text-pink-400">&gt;</span><br>
                        &nbsp;&nbsp;<span class="text-pink-400">&lt;h1&gt;</span>Olá, {{ userName }}!<span class="text-pink-400">&lt;/h1&gt;</span><br>
                        &nbsp;&nbsp;<span class="text-pink-400">&lt;p&gt;</span>Bem-vindo ao sistema de gestão...<span class="text-pink-400">&lt;/p&gt;</span><br>
                        &nbsp;&nbsp;<span class="text-pink-400">&lt;a</span> <span class="text-green-300">href=</span><span class="text-yellow-300">"{{ actionUrl }}"</span><span class="text-pink-400">&gt;</span>Definir Senha<span class="text-pink-400">&lt;/a&gt;</span><br>
                        <span class="text-pink-400">&lt;/div&gt;</span>
                    </div>
                    <div class="p-3 border-t border-slate-800 bg-slate-900/50 flex justify-end">
                         <button class="bg-slate-800 hover:bg-slate-700 text-white px-4 py-1.5 rounded text-xs font-bold transition-colors">Salvar Template</button>
                    </div>
                </div>

                <!-- Event Logs Mockup -->
                <div class="bg-slate-900 border border-slate-800 rounded-2xl flex flex-col overflow-hidden">
                    <div class="p-4 border-b border-slate-800 flex justify-between items-center bg-slate-900/50">
                        <h4 class="font-bold text-white flex items-center gap-2">
                            <i data-lucide="list-tree" class="w-4 h-4 text-emerald-400"></i>
                            Log Analítico (Resend Webhooks)
                        </h4>
                        <button class="text-slate-400 hover:text-white"><i data-lucide="refresh-cw" class="w-4 h-4"></i></button>
                    </div>
                    <div class="flex-1 overflow-auto custom-scrollbar">
                        <table class="w-full text-left text-sm text-slate-400">
                            <thead class="bg-slate-950/30 text-xs uppercase text-slate-500 font-bold border-b border-slate-800 sticky top-0">
                                <tr>
                                    <th class="px-4 py-3">Destinatário</th>
                                    <th class="px-4 py-3">Tópico</th>
                                    <th class="px-4 py-3 text-right">Status</th>
                                </tr>
                            </thead>
                            <tbody class="divide-y divide-slate-800/50">
                                <tr class="hover:bg-slate-800/20">
                                    <td class="px-4 py-3"><div class="text-white text-xs">medico.teste@gmail.com</div><div class="text-[10px]">Há 5 minutos</div></td>
                                    <td class="px-4 py-3 text-xs">Convite / Boas-vindas</td>
                                    <td class="px-4 py-3 text-right"><span class="bg-emerald-500/10 text-emerald-400 px-2 py-0.5 rounded text-[10px] font-bold border border-emerald-500/20">Entregue</span></td>
                                </tr>
                                <tr class="hover:bg-slate-800/20">
                                    <td class="px-4 py-3"><div class="text-white text-xs">admin@hospital.com</div><div class="text-[10px]">Há 2 horas</div></td>
                                    <td class="px-4 py-3 text-xs">Reset de Senha</td>
                                    <td class="px-4 py-3 text-right"><span class="bg-indigo-500/10 text-indigo-400 px-2 py-0.5 rounded text-[10px] font-bold border border-indigo-500/20">Aberto</span></td>
                                </tr>
                                <tr class="hover:bg-slate-800/20">
                                    <td class="px-4 py-3"><div class="text-white text-xs">falso.email@dominio.err...</div><div class="text-[10px]">Há 1 dia</div></td>
                                    <td class="px-4 py-3 text-xs">Alerta de Sistema</td>
                                    <td class="px-4 py-3 text-right"><span class="bg-rose-500/10 text-rose-400 px-2 py-0.5 rounded text-[10px] font-bold border border-rose-500/20">Rejeitado (Bounce)</span></td>
                                </tr>
                            </tbody>
                        </table>
                    </div>
                </div>

            </div>
        </div>
        `;
    }
};
