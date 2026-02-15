// app.js

// Importa apenas o observador da CDN
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-auth.js";
// Importa a instância de auth e o app configurados
import { auth } from "./firebase-config.js"; 
import { PrescriptionModal } from './public/src/ui/PrescriptionModal.js';

let prescModal = null; 

console.log("App.js carregado. Inicializando observador de Auth...");

// O observador usa o 'auth' que veio do firebase-config.js
onAuthStateChanged(auth, (user) => {
    if (user) {
        console.log("Médico detectado:", user.uid);
        prescModal = new PrescriptionModal(user.uid);
        prescModal.init();
    } else {
        console.log("Aguardando login do médico...");
    }
});

// Função Global para o Botão HTML
window.abrirPrescricao = function(elementoBotao) {
    if (!prescModal) return;

    // Adicione a leitura do dataset.weight
    const nome = elementoBotao?.dataset?.nome;
    const nasc = elementoBotao?.dataset?.nasc;
    const peso = elementoBotao?.dataset?.peso; // NOVO

    if (!nome) return;

    prescModal.open({
        name: nome,
        birthdate: nasc,
        weight: peso // Passa o peso para o modal
    });

    console.log("Abrindo prescrição para:", elementoBotao.dataset.nome);
};

/**
 * Função Global para geração e preenchimento de documentos (Fichas, Receitas, etc)
 * @param {string} templatePath - Caminho para o arquivo HTML (ex: 'docs/FICHA-ATEND.html')
 * @param {Object} patient - Objeto com dados do paciente
 * @param {Object} config - Objeto state.config com dados da instituição
 */
async function generateDocument(templatePath, patient, config) {
    try {
        const response = await fetch(templatePath);
        if (!response.ok) throw new Error(`Erro ao carregar template: ${templatePath}`);
        
        const template = await response.text();
        const printWindow = window.open('', '_blank', 'height=800,width=800');
        printWindow.document.write(template);

        // --- PREENCHIMENTO AUTOMÁTICO DA INSTITUIÇÃO ---
        const setEl = (id, val, prop = 'textContent') => {
            const el = printWindow.document.getElementById(id);
            if (el) el[prop] = val || '';
        };

        setEl('ficha-logo1', config.logo1_url, 'src');
        setEl('ficha-logo2', config.logo2_url, 'src');
        setEl('ficha-nome-instituicao', config.nomeInstituicao);
        setEl('ficha-nome-mantenedora', config.nomeMantenedora);
        setEl('ficha-nome-mant-secundaria', config.nomeSecundaria);

        const fullAddress = [config.endereco, config.cidade, config.uf].filter(Boolean).join(' - ');
        const fullContact = [config.contato1, config.contato2].filter(Boolean).join(' / ');
        setEl('ficha-endereco-instituicao', `${fullAddress} Fone: ${fullContact}`);

        // --- PREENCHIMENTO AUTOMÁTICO DO PACIENTE ---
        const now = new Date();
        setEl('ficha-data', now.toISOString().split('T')[0], 'value');
        setEl('ficha-horario', now.toTimeString().split(' ')[0].substring(0, 5), 'value');
        setEl('ficha-prontuario', patient.prontuario, 'value');
        setEl('ficha-nome-paciente', patient.nomeCompleto || patient.name, 'value');
        
        setEl('ficha-data-nascimento', patient.dataNascimento || patient.birthdate, 'value');
        setEl('ficha-cpf', patient.cpf, 'value');
        setEl('ficha-cns', patient.cns, 'value');
        setEl('ficha-nome-mae', patient.nomeMae, 'value');
        setEl('ficha-telefone', patient.tel1 || patient.tel2, 'value');
        setEl('ficha-bairro', patient.bairro, 'value');
        setEl('ficha-municipio', patient.cidade, 'value');
        
        // Lógica de Gênero
        const sexo = patient.sexo?.toUpperCase();
        if (sexo === 'F' && printWindow.document.getElementById('ficha-sexo-f')) 
            printWindow.document.getElementById('ficha-sexo-f').checked = true;
        if (sexo === 'M' && printWindow.document.getElementById('ficha-sexo-m')) 
            printWindow.document.getElementById('ficha-sexo-m').checked = true;

        // --- FINALIZAÇÃO E IMPRESSÃO ---
        printWindow.document.close();
        printWindow.onload = () => {
            setTimeout(() => {
                printWindow.print();
                printWindow.close();
            }, 250);
        };

        return printWindow; // Retorna para caso precise preencher campos específicos extras
    } catch (error) {
        console.error("Erro na geração do documento:", error);
        throw error;
    }
}

export const DocumentService = {
    /**
     * Preenche um documento HTML baseado em um template e dados fornecidos.
     */
    async fillAndPrint(templatePath, patient, config, extraData = {}) {
        try {
            const response = await fetch(templatePath);
            if (!response.ok) throw new Error("Falha ao carregar template.");
            const template = await response.text();

            const printWindow = window.open('', '_blank', 'height=850,width=850');
            printWindow.document.write(template);

            // Helper para preenchimento seguro
            const fill = (id, value, type = 'textContent') => {
                const el = printWindow.document.getElementById(id);
                if (el) el[type] = value || '';
            };

            // --- Dados da Instituição (Config) ---
            fill('ficha-logo1', config.logo1_url, 'src');
            fill('ficha-logo2', config.logo2_url, 'src');
            fill('ficha-nome-instituicao', config.nomeInstituicao);
            fill('ficha-nome-mantenedora', config.nomeMantenedora);
            
            const address = [config.endereco, config.cidade, config.uf].filter(Boolean).join(' - ');
            fill('ficha-endereco-instituicao', `${address} | Fone: ${config.contato1 || ''}`);

            // --- Dados do Paciente ---
            fill('ficha-nome-paciente', patient.nomeCompleto || patient.name, 'value');
            fill('ficha-prontuario', patient.prontuario, 'value');
            fill('ficha-cpf', patient.cpf, 'value');
            fill('ficha-cns', patient.cns, 'value');
            fill('ficha-data-nascimento', patient.dataNascimento || patient.birthdate, 'value');
            
            // Lógica de Gênero
            const sexo = (patient.sexo || '').toUpperCase();
            if (sexo === 'F') fill('ficha-sexo-f', true, 'checked');
            if (sexo === 'M') fill('ficha-sexo-m', true, 'checked');

            // --- Dados de Atendimento ---
            const now = new Date();
            fill('ficha-data', now.toISOString().split('T')[0], 'value');
            fill('ficha-horario', now.toTimeString().substring(0, 5), 'value');

            printWindow.document.close();
            
            printWindow.onload = () => {
                setTimeout(() => {
                    printWindow.print();
                    printWindow.close();
                }, 300);
            };
        } catch (error) {
            console.error("Erro no DocumentService:", error);
            throw error;
        }
    }
};