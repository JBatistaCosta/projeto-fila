// functions/generateAIH.js
// Geração server-side do PDF do Laudo AIH usando Puppeteer + EJS.
// A imagem WebP do formulário em branco é usada como background-image,
// e os dados são sobrepostos com position:absolute em milímetros.

'use strict';

const puppeteer = require('puppeteer');
const ejs       = require('ejs');
const path      = require('path');
const fs        = require('fs');

const TEMPLATE_PATH = path.join(__dirname, 'templates', 'laudo-aih.ejs');

// Carregado uma única vez na inicialização do módulo (cold start).
// O arquivo fica no disco local da função — sem requisição HTTP.
const BG_DATA_URL = 'data:image/webp;base64,' +
    fs.readFileSync(path.join(__dirname, 'assets', 'aih-background.webp')).toString('base64');

/**
 * Gera o PDF do Laudo AIH a partir dos dados fornecidos.
 *
 * @param {object} dados
 * @param {string}  dados.instNomeSolicitante   - Campo 1: Nome do estab. solicitante
 * @param {string}  dados.instCnesSolicitante   - Campo 2: CNES solicitante (7 dígitos)
 * @param {string}  dados.instNomeExecutante    - Campo 3: Nome do estab. executante
 * @param {string}  dados.instCnesExecutante    - Campo 4: CNES executante
 * @param {string}  dados.pacNome               - Campo 5: Nome completo do paciente
 * @param {string}  dados.pacProntuario         - Campo 6: Nº prontuário
 * @param {string}  dados.pacCNS                - Campo 7: Cartão Nacional de Saúde
 * @param {string}  dados.pacDN                 - Campo 8: Data de nascimento (DD/MM/AAAA)
 * @param {string}  dados.pacSexo               - Campo 9: "M" | "F" | "masculino" | "feminino"
 * @param {string} [dados.pacRacaCor]           - Campo 10: Raça/Cor
 * @param {string} [dados.pacEtnia]             - Campo 10.1: Etnia
 * @param {string} [dados.pacNomeMae]           - Campo 11: Nome da mãe
 * @param {string} [dados.pacTelDDD]            - Campo 12: DDD contato
 * @param {string} [dados.pacTelNum]            - Campo 12: Nº telefone
 * @param {string} [dados.pacNomeResponsavel]   - Campo 13: Nome do responsável
 * @param {string} [dados.pacRespDDD]           - Campo 14: DDD resp.
 * @param {string} [dados.pacRespTel]           - Campo 14: Tel. resp.
 * @param {string} [dados.pacEndereco]          - Campo 15: Endereço (rua, nº, bairro)
 * @param {string} [dados.pacMunicipio]         - Campo 16: Município
 * @param {string} [dados.pacCodIBGE]           - Campo 17: Cód. IBGE município
 * @param {string} [dados.pacUF]                - Campo 18: UF
 * @param {string} [dados.pacCEP]               - Campo 19: CEP
 * @param {string} [dados.sinaisSintomas]       - Campo 20: Principais sinais e sintomas
 * @param {string} [dados.condicoesInternacao]  - Campo 21: Condições que justificam internação
 * @param {string} [dados.resultadosExames]     - Campo 22: Resultados exames diagnósticos
 * @param {string} [dados.diagnosticoInicial]   - Campo 23: Diagnóstico inicial
 * @param {string} [dados.cidPrincipal]         - Campo 24: CID-10 principal
 * @param {string} [dados.cidSecundario]        - Campo 25: CID-10 secundário
 * @param {string} [dados.cidCausas]            - Campo 26: CID-10 causas associadas
 * @param {string} [dados.procDescricao]        - Campo 27: Descrição do procedimento
 * @param {string} [dados.procCodigo]           - Campo 28: Código do procedimento
 * @param {string} [dados.clinica]              - Campo 29: Clínica
 * @param {string} [dados.carater]              - Campo 30: Caráter da internação
 * @param {string} [dados.docTipo]              - Campo 31: Tipo doc. profissional (CNS|CPF)
 * @param {string} [dados.docNumero]            - Campo 32: Nº doc. profissional
 * @param {string} [dados.medNome]              - Campo 33: Nome do profissional
 * @param {string} [dados.dataSolicitacao]      - Campo 34: Data da solicitação
 * @returns {Promise<Buffer>} Buffer PDF
 */
async function gerarPDF(dados) {
    // 1. Renderiza o template EJS → HTML (passa a data URL do background já em memória)
    const html = await ejs.renderFile(TEMPLATE_PATH, { dados, bgDataUrl: BG_DATA_URL }, { async: true });

    // 2. Abre Puppeteer (Chromium headless)
    const browser = await puppeteer.launch({
        headless: 'new',
        args: [
            '--no-sandbox',
            '--disable-setuid-sandbox',
            '--disable-dev-shm-usage'  // necessário em ambientes com /dev/shm limitado
        ]
    });

    try {
        const page = await browser.newPage();

        // Tudo inline (base64) — sem recursos externos, não precisa aguardar rede
        await page.setContent(html, { waitUntil: 'domcontentloaded' });

        const pdfBuffer = await page.pdf({
            format: 'A4',
            printBackground: true,   // essencial para renderizar background-image
            margin: { top: 0, right: 0, bottom: 0, left: 0 }
        });

        return pdfBuffer;
    } finally {
        await browser.close();
    }
}

module.exports = { gerarPDF };
