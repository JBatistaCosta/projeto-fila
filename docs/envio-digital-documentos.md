# Envio digital de receita, documentos e exames (etapa 1)

Módulo Prescrição do médico (sem unidade). Decisão do João em 2026-11-21: **compartilhar do aparelho**, sem custo e sem guardar o documento no servidor.

## O que o médico vê
1. Imprime normalmente (receita, atestado/declaração, pedido de exames de laboratório ou de imagem). Na janela de impressão aparece o botão **📤 Enviar ao paciente (PDF)** (não sai no papel; se o diálogo de impressão abrir primeiro, é só cancelá-lo).
2. Abre a janela **Enviar ao paciente**: telefone e e-mail do cadastro do paciente (editáveis), mensagem padrão (editável, **sem dados clínicos**) e avisos.
3. O PDF é gerado no navegador. Os botões só liberam depois de marcar **"Conferi que este contato é do paciente (ou do responsável)"**:
   - **📲 Compartilhar PDF**: abre o compartilhar do aparelho (Web Share com arquivo; celular e alguns navegadores). Fica desligado onde o navegador não compartilha arquivos.
   - **WhatsApp**: baixa o PDF e abre `wa.me/55…?text=…`. O WhatsApp **não aceita anexo por link**: o médico anexa o PDF baixado (clipe).
   - **E-mail**: baixa o PDF e abre o `mailto:` com assunto e texto. Também precisa anexar o arquivo.
   - **⬇ Só baixar PDF**.
4. Opção "Guardar este telefone/e-mail no cadastro do paciente".

## Histórico e LGPD (orientação técnica, não parecer jurídico)
- Cada envio grava em `user_profiles/{uid}/envios_documentos`: paciente, tipo (receita/atestado/exame), canal, **contato mascarado** (`(**) *****-4321`, `ma***@dominio`) e `enviado_em_ms`. **Nunca grava o conteúdo do documento nem o contato inteiro.** Aparece na ficha do paciente em "Envios ao paciente". Registra que o médico **abriu o envio**; o sistema não sabe se foi entregue ou lido.
- Regras do Firestore (`firestore.rules`): só o próprio médico lê e escreve. Excluir o paciente apaga também os envios dele.
- O PDF passa pelo aparelho do médico e pelo WhatsApp/e-mail escolhido. Dado de saúde é sensível: por isso a confirmação do contato é obrigatória e a mensagem não cita medicamento nem diagnóstico.
- **Novo campo `email` do paciente** (opcional, validado): ficha, painel lateral "+ Cadastrar paciente". Não vai para a receita.

## Validade (não prometemos mais do que já existe)
- O PDF é a **mesma folha da impressão** (inclui QR de verificação se o médico imprimiu com QR). Sem assinatura digital ICP-Brasil, é **cópia** para o paciente consultar.
- Receita de **controle especial** (Portaria 344/98): aviso em vermelho, a farmácia exige a via original assinada ou assinatura digital ICP-Brasil.

## Como funciona por dentro
- `utils/envioDigital.js` (+ `envioDigital.test.mjs`): e-mail e telefone (`telefoneWhatsApp` → `55DDDNÚMERO`), mensagem, links `wa.me`/`mailto`, máscara de contato, `registroEnvio`, nome do arquivo, avisos.
- `ui/EnviarDocumentoDialog.js`: janela e `htmlParaPdf` (jsPDF 2.5.1 + html2canvas 1.4.1 por CDN em `prescricao.html`; cada `.sheet` A4 vira uma página, imagem JPEG). **Limite:** o texto do PDF é imagem (não dá para selecionar/copiar).
- `ui/PrintUtils.js`: `openPrintWindow(html, ctx)` só mostra o botão se `PrintUtils.envioHandler` estiver definido (só `prescricaoApp.js` define) **e** o chamador passar `ctx`. A unidade (hospital/clínica) não muda.
- Chamadores com `ctx`: `PrescriptionModal.printPrescription`, `CertificateModal`, `ExamModal.printRequest`, `LabExamModal` (só em `soloMode`; modo teste não envia).
- Teste de navegador: `tests/browser/envioDigital.e2e.mjs` (precisa de internet para as bibliotecas de PDF).

## Etapa 2 (só se o João quiser)
Link seguro com validade guardado pelo servidor (Functions + Storage) ou API oficial de WhatsApp/e-mail. Exige decisão de custo, política de retenção e consentimento do paciente.
