//ui/FormulaHelp.js

export function showFormulaHelp() {
    // Evita abrir duplicado se o usuário clicar freneticamente
    if (document.getElementById('formula-help-overlay')) return;

    const helpContent = `
        <div class="space-y-6 font-sans text-gray-700">
            <div class="bg-blue-50 border-l-4 border-blue-500 p-3 text-sm">
                <p>Use <code>\${ ... }</code> para inserir cálculos automáticos. O sistema calculará os valores ao adicionar o item à lista.</p>
            </div>

            <div>
                <h4 class="font-bold text-gray-800 border-b pb-1 mb-2 flex items-center gap-2"><span>👤</span> Variáveis do Paciente</h4>
                <table class="w-full text-sm text-left border-collapse">
                    <thead class="bg-gray-100 text-gray-600"><tr><th class="p-2 border-b">Variável</th><th class="p-2 border-b">Descrição</th></tr></thead>
                    <tbody>
                        <tr class="border-b"><td class="p-2 font-mono text-blue-600 font-bold">peso <span class="text-gray-400 font-normal">ou</span> weight</td><td class="p-2">Peso em kg</td></tr>
                        <tr class="border-b"><td class="p-2 font-mono text-blue-600 font-bold">anos <span class="text-gray-400 font-normal">ou</span> years</td><td class="p-2">Idade em anos</td></tr>
                        <tr class="border-b"><td class="p-2 font-mono text-blue-600 font-bold">meses <span class="text-gray-400 font-normal">ou</span> months</td><td class="p-2">Idade total em meses</td></tr>
                        <tr class="border-b"><td class="p-2 font-mono text-blue-600 font-bold">altura <span class="text-gray-400 font-normal">ou</span> height</td><td class="p-2">Altura em cm</td></tr>
                        <tr class="border-b"><td class="p-2 font-mono text-blue-600 font-bold">sc <span class="text-gray-400 font-normal">ou</span> bsa</td><td class="p-2">Superfície corporal em m² (Mosteller ou DuBois, conforme o cabeçalho)</td></tr>
                        <tr class="border-b"><td class="p-2 font-mono text-blue-600 font-bold">doses_dia</td><td class="p-2">Doses por dia, vindas da frequência da posologia estruturada (de 8/8 horas = 3; 2 vezes ao dia = 2). Só existe com "de X em X horas" ou "X vezes ao dia"</td></tr>
                    </tbody>
                </table>
            </div>

            <div>
                <h4 class="font-bold text-gray-800 border-b pb-1 mb-2 flex items-center gap-2"><span>🧮</span> Funções</h4>
                <table class="w-full text-sm text-left border-collapse">
                    <thead class="bg-gray-100 text-gray-600"><tr><th class="p-2 border-b">Função</th><th class="p-2 border-b">O que faz</th></tr></thead>
                    <tbody>
                        <tr class="border-b"><td class="p-2 font-mono text-purple-600">teto(x)</td><td class="p-2">Arredonda p/ CIMA</td></tr>
                        <tr class="border-b"><td class="p-2 font-mono text-purple-600">piso(x)</td><td class="p-2">Arredonda p/ BAIXO</td></tr>
                        <tr class="border-b"><td class="p-2 font-mono text-purple-600">arredondar(x)</td><td class="p-2">Arredonda p/ o inteiro mais próximo. <code>arredondar(x, 1)</code> mantém 1 casa decimal</td></tr>
                        <tr class="border-b"><td class="p-2 font-mono text-purple-600">raiz(x)</td><td class="p-2">Raiz quadrada</td></tr>
                        <tr class="border-b"><td class="p-2 font-mono text-purple-600">ln(x)</td><td class="p-2">Logaritmo natural (base e)</td></tr>
                        <tr class="border-b"><td class="p-2 font-mono text-purple-600">log(x)</td><td class="p-2">Logaritmo na base 10</td></tr>
                        <tr class="border-b"><td class="p-2 font-mono text-purple-600">min(a,b)</td><td class="p-2">Usa o MENOR valor</td></tr>
                        <tr class="border-b"><td class="p-2 font-mono text-purple-600">max(a,b)</td><td class="p-2">Usa o MAIOR valor</td></tr>
                        <tr class="border-b"><td class="p-2 font-mono text-red-600">div(a,b)</td><td class="p-2">Divisão segura (evita erro zero)</td></tr>
                        <tr class="border-b"><td class="p-2 font-mono text-red-600">se(cond,a,b)</td><td class="p-2">Condicional: se a condição for verdadeira usa <b>a</b>, senão <b>b</b>. Ex.: <code>se(anos&lt;12, 5, 10)</code></td></tr>
                    </tbody>
                </table>
            </div>

            <div class="bg-amber-50 border-l-4 border-amber-500 p-3 text-sm space-y-2">
                <h4 class="font-bold text-amber-800">⚠️ Vírgula e ponto nos números</h4>
                <p>Fora de funções, e dentro de <code>teto</code>, <code>piso</code>, <code>raiz</code>, <code>ln</code> e <code>log</code>, a vírgula é decimal: <code>\${ peso * 2,5 }</code> e <code>\${ teto(peso*2,5) }</code> funcionam.</p>
                <p>Dentro de <code>min</code>, <code>max</code>, <code>div</code>, <code>se</code> e <code>arredondar</code>, a vírgula <b>separa os argumentos</b>. Nelas, use <b>ponto</b> nos decimais:</p>
                <div class="bg-gray-800 text-green-400 p-2 rounded text-xs font-mono">\${ min(peso*2.5, 30) } ✔<br><span class="text-red-400">\${ min(peso*2,5, 30) } ✘ (lido como 3 argumentos)</span></div>
            </div>

            <div>
                <h4 class="font-bold text-gray-800 border-b pb-1 mb-2 flex items-center gap-2"><span>💊</span> Exemplos</h4>
                <div class="mb-3">
                    <p class="text-xs font-bold text-gray-500 mb-1">DIPIRONA (1 gota/kg)</p>
                    <div class="bg-gray-800 text-green-400 p-2 rounded text-xs font-mono">Tomar \${ teto(peso) } gotas...</div>
                </div>
                <div class="mb-3">
                    <p class="text-xs font-bold text-gray-500 mb-1">DOSE POR PESO COM LIMITE MÁXIMO (15 mg/kg, máx. 500 mg)</p>
                    <div class="bg-gray-800 text-green-400 p-2 rounded text-xs font-mono">Tomar \${ min(peso*15, 500) } mg...</div>
                </div>
                <div class="mb-3">
                    <p class="text-xs font-bold text-gray-500 mb-1">DOSE DIÁRIA DIVIDIDA NAS DOSES DO DIA (50 mg/kg/dia, máx. 1000 mg por dose)</p>
                    <div class="bg-gray-800 text-green-400 p-2 rounded text-xs font-mono">Tomar \${ min(50*peso/doses_dia, 1000) } mg...</div>
                </div>
                <div class="mb-3">
                    <p class="text-xs font-bold text-gray-500 mb-1">DOSE POR FAIXA DE IDADE</p>
                    <div class="bg-gray-800 text-green-400 p-2 rounded text-xs font-mono">Tomar \${ se(anos&lt;12, 5, 10) } mL...</div>
                </div>
                <div class="mb-3">
                    <p class="text-xs font-bold text-gray-500 mb-1">DOSE COM 1 CASA DECIMAL</p>
                    <div class="bg-gray-800 text-green-400 p-2 rounded text-xs font-mono">Tomar \${ arredondar(peso*0.3, 1) } mL...</div>
                </div>
            </div>
        </div>
    `;

    // Cria o overlay
    const overlay = document.createElement('div');
    overlay.id = 'formula-help-overlay'; // ID importante para controle
    overlay.className = "fixed inset-0 bg-black bg-opacity-70 z-[60] flex justify-center items-center backdrop-blur-sm p-4 animate-fade-in";
    
    overlay.innerHTML = `
        <div class="bg-white w-full max-w-lg max-h-[90vh] rounded-xl shadow-2xl flex flex-col relative">
            <div class="flex-none flex justify-between items-center p-4 border-b bg-gray-50 rounded-t-xl">
                <h3 class="text-lg font-bold text-gray-800">📘 Guia de Fórmulas</h3>
                <button class="btn-close-help text-gray-400 hover:text-red-500 text-2xl font-bold">&times;</button>
            </div>
            <div class="flex-grow overflow-y-auto p-6 custom-scrollbar">
                ${helpContent}
            </div>
            <div class="flex-none p-4 border-t bg-gray-50 rounded-b-xl text-center">
                <button class="btn-close-help bg-blue-600 hover:bg-blue-700 text-white px-6 py-2 rounded-lg font-bold shadow">Entendi</button>
            </div>
        </div>
    `;

    document.body.appendChild(overlay);

    // Função de fechar
    const close = () => overlay.remove();

    // Eventos
    overlay.querySelectorAll('.btn-close-help').forEach(btn => btn.onclick = close);
    overlay.onclick = (e) => { if (e.target === overlay) close(); };
}