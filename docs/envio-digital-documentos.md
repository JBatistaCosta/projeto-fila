# Envio digital de receita, documentos e exames (link seguro + e-mail automático)

Módulo Prescrição do médico (sem unidade). Decisões do João: 2026-11-21, primeiro "compartilhar do aparelho" (PR #189, abandonado porque o médico tinha de anexar o PDF à mão); depois **link seguro com validade + e-mail automático**, WhatsApp com mensagem pronta contendo o link.

## O que o médico vê
1. Na receita, no atestado/declaração e no pedido de exames (laboratório e imagem), ao lado do botão de imprimir há o botão verde **📤 ENVIAR** (só no módulo do médico; `PrintUtils.inserirBotaoEnviar`). Ele segue o mesmo caminho da impressão (receita com QR, tipos de receita, histórico), mas abre a janela de envio **em vez da impressão**. No histórico a receita fica como "Enviada ao paciente" (`acao: 'enviada'`). Modo teste não envia. Quem imprimir também vê o botão **📤 Enviar ao paciente (PDF)** na janela de impressão.
2. Na janela **Enviar ao paciente**: telefone, e-mail (do cadastro, editáveis), validade (3, 7, 14 ou 30 dias; padrão 7) e confirmação "conferi que este contato é do paciente".
3. **🔒 Criar link seguro**: o PDF vai ao servidor e volta um link. Se "enviar por e-mail agora" estiver marcado e houver e-mail válido, o **servidor envia o e-mail** com o link e a **senha**.
4. Depois: **WhatsApp** (abre `wa.me` com a mensagem pronta e o link, sem anexo; o médico só aperta enviar), **Copiar link**, **Revogar link**. A **senha** (4 caracteres, gerada pelo sistema) vai **junto do link**, no e-mail e na mensagem do WhatsApp, e aparece na tela do médico.
5. Na ficha do paciente, "Envios ao paciente" lista os envios e permite **Revogar link** enquanto vale.

## O que o paciente vê
`https://sistema.regexmed.com.br/d/{token}` (`public/d.html`): pede a senha; com a senha certa mostra e baixa o PDF. Mensagens claras para link expirado, cancelado, bloqueado ou inexistente. Sem login.

## Segurança e LGPD (orientação técnica, não parecer jurídico)
- Dado de saúde é sensível. O servidor passa a guardar o PDF **só até o link vencer ou ser revogado** (a limpeza roda **a cada link criado** e na primeira visita a um link vencido, sem Cloud Scheduler: a conta de deploy do GitHub não tem permissão `cloudscheduler.jobs.update`; o registro do link some 30 dias depois do vencimento. Consequência: se ninguém criar links nem abrir o vencido, o PDF vencido fica no Storage, inacessível, até a próxima limpeza).
- Token aleatório de 10 caracteres (~59 bits; link curto, ex.: `/d/k3F9xQ2mPa`; links antigos de 43 caracteres continuam valendo; chute inviável pelo limite por IP e pela senha); no banco só o **hash** do token (`envio_links/{sha256}`): quem lê o banco não monta o link. A **senha** (4 caracteres sem 0/O/1/I/L, ~920 mil combinações, sem diferenciar maiúsculas) é gerada pelo servidor e fica só como hash com sal (scrypt). **5 erros bloqueiam o link**; limite por IP (20/min) e por médico (10 links/min).
- PDF em `envios/{uid}/{id}.pdf` no Storage **sem regra de leitura** (só o servidor lê). `envio_links` e `envio_limites` não têm regra de cliente (somente Admin SDK).
- O e-mail leva o link e a senha, sem PDF, medicamento nem diagnóstico; só o primeiro nome do paciente e o tipo do documento. A mensagem do WhatsApp também.
- **Limite assumido (pedido do João):** como a senha viaja junto do link, ela protege de quem acha o link isolado (link repassado sem a mensagem, robô de prévia), mas **não** de quem tem a mensagem inteira ou a caixa de e-mail/WhatsApp do paciente. Por isso o link expira, bloqueia após 5 erros e pode ser revogado.
- Histórico `user_profiles/{uid}/envios_documentos` (regra: só o médico): quando, paciente, tipo, canal, **contato mascarado**, `linkId`, validade. Nunca o conteúdo. Registra que o envio foi **aberto**; o sistema não sabe se foi entregue, lido ou aberto (só o servidor conta `acessos` no link). Excluir o paciente apaga os registros de envio dele (os links vencem sozinhos).
- Campo **e-mail** do paciente (opcional, validado): ficha e painel "+ Cadastrar paciente". Não vai para a receita.
- Resend (já usado pelo sistema, segredo `RESEND_API_KEY`, remetente do envio de documentos `noreply@mail.regexmed.com.br` (o domínio `send.mail` não é autorizado para essa chave)) é o provedor do e-mail: ele processa o e-mail do paciente, um operador de dados a incluir na política de privacidade.

## Validade
- O PDF é a **mesma folha da impressão** (inclui QR de verificação se impressa com QR). Sem assinatura digital ICP-Brasil, é **cópia** para o paciente consultar. Receita de **controle especial** (Portaria 344/98): aviso em vermelho; a farmácia exige a via original assinada ou assinatura digital.

## Como funciona por dentro
- Servidor (`functions/index.js`, região `southamerica-east1`): `criarLinkDocumento` (callable; valida, grava PDF e link, envia e-mail), `revogarLinkDocumento` (callable; só o dono), `abrirDocumento` (HTTP público; `GET ?token=` situação, `POST {token, senha}` PDF), `limparLinksVencidos` (função interna, chamada por `criarLinkDocumento`). Lógica pura e testes: `functions/envioLinks.js` / `envioLinks.test.js` (`node --test functions/envioLinks.test.js`).
- Hosting (`firebase.json`): `/d/**` → `d.html`; `/api/abrirDocumento` → função.
- Navegador: `utils/envioDigital.js` (+ teste), `services/envioLinkService.js`, `ui/EnviarDocumentoDialog.js` (gera o PDF com jsPDF 2.5.1 + html2canvas 1.4.1 por CDN em `prescricao.html`; cada `.sheet` A4 vira uma página JPEG; **o texto do PDF é imagem**, não selecionável), `ui/PrintUtils.js` (`openPrintWindow(html, ctx)` mostra o botão só se `PrintUtils.envioHandler` existir, definido apenas por `prescricaoApp.js`). Chamadores com `ctx`: `PrescriptionModal.printPrescription`, `CertificateModal`, `ExamModal.printRequest`, `LabExamModal` (só módulo do médico; modo teste não envia). A unidade não muda.
- Teste de navegador: `tests/browser/envioDigital.e2e.mjs` (serviço do servidor trocado por um falso; precisa de internet para as bibliotecas de PDF).

## Para publicar
`firebase deploy --only hosting,firestore:rules,functions` (regra nova `envios_documentos`; funções novas). Confirmar que o domínio do remetente do Resend está verificado (já usado nos convites). Depois testar: criar link, abrir em janela anônima com a senha certa e errada, revogar, e conferir o e-mail recebido.

## Fora desta etapa
WhatsApp automático (API oficial da Meta: cobra por mensagem, exige conta verificada e modelos aprovados); assinatura digital do PDF enviado; aviso de leitura ao médico.


## Aba "Envios" (gerenciamento dos links)
Aba **Envios** no módulo do médico (`htmlAbaEnvios` em `public/src/prescricaoApp.js`): lista os últimos 200 envios de todos os pacientes (`listarEnviosRecentes`, coleção `user_profiles/{uid}/envios_documentos`) com data, paciente, tipo, canal, contato mascarado e **situação**: Ativo, Expirado, Cancelado ou Bloqueado (5 erros de senha). Filtros por situação, busca por nome do paciente (Enter), "Atualizar" e **Revogar link** (só para ativo/bloqueado; apaga o PDF).
- A situação e as aberturas ("aberto N×, último acesso…" ou "ainda não aberto") vêm da função `statusLinksDocumento` (callable; só responde sobre links do próprio médico; devolve situação, nº de aberturas, tentativas erradas e último acesso, nunca token, senha ou conteúdo). O navegador não lê `envio_links` (sem regra de cliente).
- Regras puras e testes: `situacaoEnvio`, `filtrarEnvios`, `rotuloSituacaoEnvio` em `public/src/utils/envioDigital.js` (`envioDigital.test.mjs`); navegador: `tests/browser/prescricaoMedico.e2e.mjs` (passo "aba Envios").
- Limites: o sistema só sabe se o link foi aberto, não se a mensagem foi entregue ou lida; 200 envios por vez; status consultado para até 100 links.
- Requer publicar **functions** (nova função) e **hosting**.

## Reenvio de link
Botão **🔁 Reenviar** (aba Envios e ficha do paciente), só para links **ativos ou bloqueados** (o PDF ainda está no servidor). Abre a mesma janela de envio em modo reenvio (`abrirEnvioDigital({ reenvioDe })`): o médico confere o contato (e-mail/WhatsApp), escolhe a validade e, por padrão, **cancela o link anterior**. O servidor (`reenviarLinkDocumento`) copia o PDF guardado para um **link novo, com token e senha novos**, e envia o e-mail; nada de gerar o PDF de novo. O token antigo não é guardado (só o hash), por isso não dá para reenviar o mesmo endereço: é sempre um link novo. Link vencido ou cancelado já não tem PDF: reenviar pelo histórico do documento (Reimprimir › Enviar). Mesmo limite de 10 links por minuto por médico. Testes: `tests/browser/envioDigital.e2e.mjs` (reenvio) e `prescricaoMedico.e2e.mjs`. Requer publicar **functions** e **hosting**.

## Falha no envio de e-mail (novembro/2026)
Quando o Resend recusa o e-mail, o servidor devolve `email.motivo` (texto do erro do provedor, até 200 caracteres, sem dados do paciente nem a chave) e a janela de envio mostra "(Motivo: …)". O link e a senha continuam válidos para copiar ou mandar pelo WhatsApp. O servidor também registra `envio_email_falhou` nos logs das Functions.

## Lista estruturada na página do link (novembro/2026)
Além do PDF, a página do paciente (`public/d.html`) mostra uma **lista em texto** do que foi pedido: medicamentos (nome, posologia, quantidade), exames de laboratório ou de imagem (com lado, incidências, contraste), e notas (indicação clínica, CID-10, observações, urgência). Atestado e declaração não têm lista (só o PDF).
- O navegador do médico monta o resumo (`utils/resumoDocumento.js`: `resumoDeExames`, `resumoDeReceita`) e o envia junto do PDF em `criarLinkDocumento` (campo `resumo`). O servidor valida de novo (`validarResumo`: só texto, até 120 itens, tamanhos limitados) e guarda em `envio_links/{id}.resumo`.
- **É conteúdo clínico guardado no servidor** (antes só o PDF). Regras: só sai com a senha certa (POST com `resumo: true` devolve `{ pdf (base64), resumo }`, contando um único acesso); é apagado junto com o PDF quando o link vence, é cancelado ou é reenviado com cancelamento; o **reenvio** copia o resumo para o link novo. O e-mail e a mensagem de WhatsApp continuam sem dado clínico. O histórico `envios_documentos` continua sem conteúdo.
- O PDF segue sendo o documento; a lista é uma cópia para leitura fácil no celular. A página usa `textContent` (nunca HTML) para mostrar o resumo.
- Testes: `node --test public/src/utils/resumoDocumento.test.mjs functions/envioLinks.test.js`; navegador: `tests/browser/paginaLink.e2e.mjs`. Requer publicar **hosting e functions**. Links criados antes não têm lista (só PDF).
