//src/drive-search.js
/**
 * Função para abrir pesquisa no Google Drive (Imagens do Paciente + HOJE)
 */
function abrirPesquisaDrive(nomePaciente) {
    // 1. Verificação de segurança
    if (!nomePaciente) {
        console.warn("Nome do paciente vazio.");
        return;
    }

    // 2. Limpeza do nome
    const nomeLimpo = String(nomePaciente).trim();

    // --- NOVA LÓGICA DE DATA ---
    // Para pegar o dia de hoje, dizemos ao Drive: "Quero arquivos depois de ontem"
    const data = new Date();
    data.setDate(data.getDate() - 1); // Subtrai 1 dia (Ontem)

    const ano = data.getFullYear();
    // O padStart(2, '0') garante que mês 5 vire "05"
    const mes = String(data.getMonth() + 1).padStart(2, '0'); 
    const dia = String(data.getDate()).padStart(2, '0');
    
    // Formato que o Drive aceita: after:AAAA-MM-DD
    const filtroData = ` after:${ano}-${mes}-${dia}`;
    // ---------------------------

    // 3. Montagem da Query Completa
    // A query será algo como: "type:image João Silva after:2023-10-25"
    const queryCompleta = `type:image ${nomeLimpo}${filtroData}`;

    // 4. Montar a URL Final
    // Usamos encodeURIComponent na query inteira para garantir que espaços e dois pontos passem corretamente
    const urlFinal = "https://drive.google.com/drive/search?q=" + encodeURIComponent(queryCompleta);

    // 5. Configurar e abrir o Popup
    const configuracaoJanela = "width=1000,height=800,resizable=yes,scrollbars=yes,status=yes";
    
    window.open(urlFinal, "JanelaDrive", configuracaoJanela);
}