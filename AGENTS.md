# Instruções para assistentes de IA

## Integração Certillion (assinatura digital ICP-Brasil)
Ao trabalhar na integração com a API Certillion (`functions/signing/certillion.js` e relacionados), seguir:
- Regras (R1–R16): docs/certillion/certillion-skill.md
- Guia conceitual: docs/certillion/certillion-api-reference.md
- Problemas e diagnóstico: docs/certillion/certillion-troubleshooting.md
- Schema (fonte canônica de endpoints, campos e erros): docs/certillion/certillion-openapi.yaml
- Exemplos de código (Node.js): docs/certillion/certillion-examples-nodejs.md
A skill define as regras; o schema é a fonte de verdade para campos e tipos. Manter `CERTILLION_ENV='test'` até haver chave de produção.

## Assinatura digital das receitas (visão geral do projeto)
Ver docs/receita-assinatura-digital.md. O servidor nunca guarda certificado nem senha de médico; `assinatura.verificada=true` só é gravado depois do verificador (`functions/signing/verify.js`) aprovar.

## Receita médica: tipo de receita, busca e impressão
Visão geral e decisões de outubro/2026: docs/receita-melhorias-2026-10.md (detalhes técnicos em docs/modulo-receitas-medicas.md).
- Tipo de receita vem da **lista da Portaria 344/98 pelo princípio ativo** (`public/src/utils/controlledSubstances.js`, dados de `public/src/data/portaria344.js`, gerados da RDC da Anvisa); a CMED só traz a tarja. Listas mudam por RDC: regenerar com `scripts/gerar-listas-portaria344.py` e rodar os testes. Nunca trocar o código de lista que o catálogo já informa.
- Dicionários da CMED existem em **duas cópias idênticas** (`public/src/utils/cmedDictionaries.js` e `functions/cmedDictionaries.js`, mais os analisadores `presentationParser.js` e `functions/cmedParser.js`): alterar as duas e subir `DICT_VERSION`; `presentationParser.test.mjs` confere a paridade.
- Receita em texto para prontuário: botão "Copiar texto" (`public/src/utils/receitaTexto.js`).
- Impressão: teto de itens por folha (9 comum, 3 especial) + paginação pela altura real (`printPagination.js`); nome da medicação em `NOME_RECEITA` (`medDisplay.js`).
- Testes: `node --test public/src/utils/*.test.mjs public/src/ui/*.test.mjs`; navegador: `tests/browser/printPagination.e2e.mjs`.
- Capitalização de nomes: substância com `formatMedicalName`, **marca com `formatBrandName`** (conservador; não forçar Title Case em marca) em `public/src/utils/medicalName.js`; o backend tem a cópia em `functions/cmedTransform.js` (`formatMedicalName`, `formatTradeName`). Alterar os dois lados; `medicalName.test.mjs` confere a paridade.

## Prescrição do médico (sem unidade)
Ver docs/prescricao-medico.md. Página `public/prescricao.html` + `prescricaoApp.js`; locais e cadastro do médico em `locaisMedico.js`/`medicoSoloService.js`. E-mail e telefone próprio do médico nunca vão para a receita. Aba Pacientes (cadastro, busca, histórico de receitas): `pacientesMedico.js`; teste de navegador `tests/browser/prescricaoMedico.e2e.mjs`. Campos de paciente e de data são componentes únicos (`ui/PacienteLookup.js`, `ui/PainelPaciente.js`, `ui/CampoData.js`; ver docs/prescricao-medico.md): usar sempre esses, nunca `<input type="date">` puro. Confirmações/avisos só com SweetAlert2 (`ui/dialogos.js`, `perguntar`), nunca `confirm()`/`alert()`; **toda lista é paginada** (`paginacao.js`, `navPaginas`). Nome do paciente é obrigatório para copiar/imprimir; histórico paginado (`paginacao.js`); uso contínuo por paciente (`usoContinuo`, nome igual = o médico escolhe).

## Bulas do BulasMed (banco de bulas, pareamento, lotes)
Ver docs/bulasmed-bulas.md. Referência secundária (nunca substitui a bula da Anvisa). Índice e variantes por apresentação são **gerados** (`scripts/gerar-bulasmed-modulo.py`); não editar à mão. Testes: `node --test public/src/utils/*.test.mjs public/src/ui/*.test.mjs`. Bulas da Anvisa: só **PDF baixado à mão**, importado pela tela Super Admin › Catálogo › Bulas da Anvisa (`BulaAnvisaImportPage.js`, pdf.js no navegador, sem IA; teste `tests/browser/bulaAnvisaImport.e2e.mjs`) ou em lote por `bulas-anvisa/` + workflow `importar-bulas-anvisa.yml`; leitor comum em `public/src/utils/anvisaPdf.js` (`node --test public/src/utils/anvisaPdf.test.mjs`). O Bulário não pode ser embutido nem acessado por robô.

## Prescrição hospitalar (caixas, ativo prescrito, dose máxima)
Visão geral em docs/ativos-e-eletrolitos.md (seções "Prescrição hospitalar"). Lógica em `public/src/utils/hospOrder.js` (testes `hospOrder.test.mjs`) e tela `public/src/ui/HospOrderForm.js`; o item guarda `order` e os campos antigos (`name`, `dose`, `diluent`, `speed`…). O item prescrito é o **ativo/associação** (`genericizeResults` em `genericSearch.js`); a marca só ajuda a buscar. Dose máxima: tabela `public/src/data/doseMaxima.js` (cada linha com fonte e trecho da bula, `status: 'a_conferir'`), documentada em docs/dose-maxima-hospitalar.md; só avisa, nunca bloqueia. Extração de dose máxima de bulas em PDF: `scripts/doseMaximaPdf.mjs`; dados farmacológicos (farmacocinética, mecanismo): `scripts/farmacologiaPdf.mjs` (regras de texto, sem IA; só listam candidatos); links das bulas e reimportação: `docs/bulas-profissionais-links.json` + `scripts/baixarBulasProfissionais.mjs` (para se o site bloquear). Nunca contornar bloqueio de site (Anvisa, Merck, EMS etc.): baixar o PDF à mão ou usar fonte que permita. Modo chips (`public/src/ui/HospOrderChips.js`, chave Caixas/Chips; mesma `order`; horários e rediluição em `hospOrder.js`; teste `tests/browser/hospOrderChips.e2e.mjs`). Regras clínicas (incompatibilidade, recém-nascido, idoso): `public/src/data/regrasClinicas.js` + `checkClinicalRules` (só avisam).

## Importar receita de outros sistemas (PEC, Memed...)
Ver docs/importar-receita.md. Botão IMPORTAR na receita; interpretador por formato em `public/src/utils/importReceita.js` (`FORMATOS`), vínculo com o catálogo em `importCatalogo.js`, janela `public/src/ui/ImportReceitaDialog.js`. Nunca importar em silêncio: formato desconhecido vira aviso, total só é calculado quando seguro, tudo passa pela pré-visualização editável. Trabalha só com texto colado (sem acessar sites). Testes: `node --test public/src/utils/*.test.mjs`; navegador: `tests/browser/importReceita.e2e.mjs`.

## Envio digital de receita, atestado e exames (link seguro por e-mail/WhatsApp)
Ver docs/envio-digital-documentos.md. Botão "Enviar ao paciente" na janela de impressão do módulo do médico (`PrintUtils.envioHandler` + `ui/EnviarDocumentoDialog.js`, `utils/envioDigital.js`): o PDF vai ao servidor (`criarLinkDocumento` em `functions/index.js`, lógica em `functions/envioLinks.js`) e vira link com validade + senha de 4 caracteres gerada pelo servidor e enviada junto do link (página `public/d.html`); e-mail enviado pelo servidor (Resend), WhatsApp com mensagem pronta com o link (sem anexo). Contato sempre conferido pelo médico; e-mail/mensagem sem dado clínico (a senha vai junto do link, por decisão do João); histórico `envios_documentos` só com quando/para quem/canal (contato mascarado); link expira, pode ser revogado, PDF apagado ao vencer; não prometer validade jurídica (PDF sem assinatura digital é cópia). Aba **Envios** (lista de todos os links, situação, aberturas, revogar): `statusLinksDocumento` + `htmlAbaEnvios`, ver a seção no mesmo doc. Testes: `node --test public/src/utils/envioDigital.test.mjs functions/envioLinks.test.js`; navegador `tests/browser/envioDigital.e2e.mjs`.
