export const AuthUI = {
    render() {
        return `
    <!-- OVERLAY DE LOGIN (Oculto após logar) -->
    <div id="auth-container" class="fixed inset-0 z-50 flex items-center justify-center bg-slate-950">
        <div class="bg-slate-900 border border-slate-800 p-8 rounded-2xl shadow-2xl shadow-indigo-900/20 max-w-sm w-full mx-4">
            <div class="flex items-center gap-3 justify-center mb-8">
                <div class="bg-indigo-600 p-2 rounded-lg shadow-lg">
                    <i data-lucide="shield" class="w-6 h-6 text-white"></i>
                </div>
                <h1 class="text-2xl font-bold tracking-tight text-white">IronHealth</h1>
            </div>

            <h2 class="text-lg font-medium text-slate-400 text-center mb-6">Acesso Administrativo</h2>
            <form id="login-form" class="space-y-4">
                <div>
                    <label class="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1">E-mail</label>
                    <input type="email" id="login-email" required
                        class="w-full bg-slate-950 border border-slate-700 rounded-lg px-4 py-2 text-white focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 outline-none transition-all">
                </div>
                <div>
                    <label class="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1">Senha</label>
                    <input type="password" id="login-password" required
                        class="w-full bg-slate-950 border border-slate-700 rounded-lg px-4 py-2 text-white focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 outline-none transition-all">
                </div>
                <button type="submit"
                    class="w-full bg-indigo-600 hover:bg-indigo-500 text-white font-bold py-2.5 rounded-lg transition-colors flex items-center justify-center gap-2 mt-2">
                    <i data-lucide="log-in" class="w-4 h-4"></i> Entrar no Painel
                </button>
            </form>
            <p id="login-error" class="text-red-400 text-sm mt-4 text-center font-medium"></p>
        </div>
    </div>
        `;
    }
};
