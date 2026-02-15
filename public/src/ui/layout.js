// src/ui/layout.js

export const Layout = {
    render() {
        return `
        <div id="toast-container" class="fixed top-5 right-5 z-[100] w-full max-w-xs space-y-2"></div>

        <div id="qr-scan-container" class="hidden">
            <div class="bg-white p-8 rounded-lg shadow-md max-w-md mx-auto mt-10">
                <h2 class="text-2xl font-bold text-center text-gray-800 mb-6">Identificação</h2>
                <p class="text-center mb-4">Insira o seu nome completo.</p>
                <form id="qr-form">
                    <input type="text" id="qr-patient-name" required class="w-full rounded-md border-gray-300 shadow-sm p-3 mb-4 text-lg" placeholder="Seu Nome">
                    <button type="submit" class="w-full bg-blue-600 hover:bg-blue-700 text-white font-bold py-3 px-4 rounded-lg">Enviar</button>
                </form>
            </div>
        </div>

        <div id="auth-container">
            <div id="login-view">
                <div class="bg-white p-8 rounded-lg shadow-md max-w-md mx-auto mt-10">
                    <h2 class="text-2xl font-bold text-center text-gray-800 mb-6">Login</h2>
                    <form id="login-form">
                        <div class="mb-4"><label class="text-sm font-medium">Email</label><input type="email" id="login-email" required class="w-full rounded-md border p-2"></div>
                        <div class="mb-6"><label class="text-sm font-medium">Senha</label><input type="password" id="login-password" required class="w-full rounded-md border p-2"></div>
                        <button type="submit" class="w-full bg-blue-600 text-white font-bold py-3 rounded-lg hover:bg-blue-700">Entrar</button>
                    </form>
                    <p id="login-error" class="text-red-500 text-sm mt-4 text-center"></p>
                    <p class="text-center mt-4 text-sm">Não tem conta? <a href="#" onclick="document.getElementById('login-view').classList.add('hidden');document.getElementById('register-view').classList.remove('hidden')" class="text-blue-600">Registre-se</a></p>
                </div>
            </div>
            <div id="register-view" class="hidden">
                <div class="bg-white p-8 rounded-lg shadow-md max-w-md mx-auto mt-10">
                    <h2 class="text-2xl font-bold text-center mb-6">Novo Registro</h2>
                    <form id="register-form">
                        <div class="mb-4"><label class="text-sm font-medium">Estabelecimento</label><input type="text" id="register-name" required class="w-full rounded-md border p-2"></div>
                        <div class="mb-4"><label class="text-sm font-medium">Email</label><input type="email" id="register-email" required class="w-full rounded-md border p-2"></div>
                        <div class="mb-6"><label class="text-sm font-medium">Senha</label><input type="password" id="register-password" required class="w-full rounded-md border p-2"></div>
                        <button type="submit" class="w-full bg-green-600 text-white font-bold py-3 rounded-lg hover:bg-green-700">Registrar</button>
                    </form>
                    <p id="register-error" class="text-red-500 text-sm mt-4 text-center"></p>
                    <p class="text-center mt-4 text-sm">Já tem conta? <a href="#" onclick="document.getElementById('register-view').classList.add('hidden');document.getElementById('login-view').classList.remove('hidden')" class="text-blue-600">Faça Login</a></p>
                </div>
            </div>
        </div>

        <div id="main-app-container" class="hidden">
            <header id="app-header" class="bg-white shadow-md rounded-lg p-4 mb-6">
                <div class="flex flex-col sm:flex-row justify-between items-center">
                    <div class="flex items-center">
                        <img id="header-logo" class="h-28 mr-4 hidden" alt="Logo">
                        <div>
                            <h1 id="header-institution-name" class="text-2xl sm:text-3xl font-bold text-blue-600">Pronto Socorro</h1>
                            <p class="text-sm text-gray-600">Estabelecimento: <span id="establishment-name-display" class="font-semibold"></span></p>
                        </div>
                    </div>
                    <nav class="mt-4 sm:mt-0 flex flex-wrap gap-2 justify-center">
                        <button data-view="reception" class="nav-btn bg-blue-500 hover:bg-blue-600 text-white font-bold py-2 px-4 rounded-lg">Recepção</button>
                        <button data-view="cadastro" class="nav-btn bg-fuchsia-500 hover:bg-fuchsia-600 text-white font-bold py-2 px-4 rounded-lg">Cadastro</button>
                        <button data-view="triage" class="nav-btn bg-green-500 hover:bg-green-600 text-white font-bold py-2 px-4 rounded-lg">Triagem</button>
                        <button data-view="doctor" class="nav-btn bg-red-500 hover:bg-red-600 text-white font-bold py-2 px-4 rounded-lg">Médico</button>
                        <button data-view="radiology" class="nav-btn bg-indigo-500 hover:bg-indigo-600 text-white font-bold py-2 px-4 rounded-lg">Radiologia</button>
                        <button data-view="panel" class="nav-btn bg-gray-700 hover:bg-gray-800 text-white font-bold py-2 px-4 rounded-lg">Painel</button>
                        <button data-view="announcements" class="nav-btn bg-cyan-500 hover:bg-cyan-600 text-white font-bold py-2 px-4 rounded-lg">Avisos</button>
                        <button data-view="monitoring" class="nav-btn bg-purple-500 hover:bg-purple-600 text-white font-bold py-2 px-4 rounded-lg">Acompanhamento</button>
                        <button data-view="indicadores" class="nav-btn bg-teal-500 hover:bg-teal-600 text-white font-bold py-2 px-4 rounded-lg">Indicadores</button>
                        <a href="users.html" class="nav-btn bg-yellow-500 hover:bg-yellow-600 text-white font-bold py-2 px-4 rounded-lg pt-2 text-center">Usuários</a>
                        <button data-action="open-popup" class="nav-btn bg-blue-400 hover:bg-blue-500 text-white font-bold p-2 rounded-lg" title="Bulário">💊</button>
                        <button data-view="config" class="nav-btn bg-gray-500 hover:bg-gray-600 text-white font-bold p-2 rounded-lg" title="Configurações"><i class="fas fa-cog"></i></button>
                    </nav>
                    <button data-action="logout" class="mt-4 sm:mt-0 text-sm bg-red-100 hover:bg-red-200 text-red-700 font-semibold py-2 px-3 rounded-lg">Sair</button>
                </div>
            </header>
            
            <main id="reception-view" class="view"></main>
            <main id="cadastro-view" class="view"></main>
            <main id="triage-view" class="view"></main>
            <main id="doctor-view" class="view"></main>
            <main id="radiology-view" class="view"></main>
            <main id="panel-view" class="view"></main>
            <main id="announcements-view" class="view"></main>
            <main id="monitoring-view" class="view"></main>
            <main id="indicadores-view" class="view"></main>
            <main id="config-view" class="view"></main>
        </div>

        <div id="modal" class="fixed inset-0 bg-gray-600 bg-opacity-50 overflow-y-auto h-full w-full hidden z-50">
            <div class="relative top-10 mx-auto p-5 border w-full max-w-2xl shadow-lg rounded-md bg-white">
                <div id="modal-content" class="mt-3 text-center"></div>
            </div>
        </div>

        <footer id="footer-toggle" class="fixed bottom-4 right-4 z-50">
            <button data-action="toggle-header" class="bg-gray-800 text-white p-3 rounded-full shadow-lg hover:bg-gray-700">
                <svg id="toggle-header-icon" class="h-6 w-6" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="2" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" d="M6 18L18 6M6 6l12 12" /></svg>
            </button>
        </footer>
        `;
    }
};