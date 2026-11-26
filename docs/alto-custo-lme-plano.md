# Medicamentos de alto custo (CEAF): LME, termos e documentos — PLANO (2026-11-26)

Status: **só planejamento, nada codado.** Tudo "a conferir" por João (conteúdo clínico é decisão dele).

## 1. O que já existe no sistema e serve de base
- Módulo do médico: `public/prescricao.html` + `prescricaoApp.js` (ver `docs/prescricao-medico.md`). Já tem receita, atestado, exames e **laudo APAC**.
- **Modelo a copiar: APAC** (PRs #207, #211-213): imagem do formulário oficial de fundo (`public/img/apac-fls1.png`) + dados posicionados por cima (`ui/ApacView.js`), janela de conferência (`ui/ApacDialog.js`), lógica sem tela e testada (`utils/apac.js`, `apac.test.mjs`). Nada é gravado.
- Dados já disponíveis para preencher: paciente (nome, CNS, CPF, sexo, nascimento, mãe, telefone, endereço em campos `enderecoDet`, peso com data, alergias), médico (nome, CPF, conselho, CNS digitado), local (nome, CNES), CID-10 (`CidSearch`, `official_cid10_catalog`).
- Catálogo de medicações: perfis com `regexmed.ativos` (ativo/associação) e `active_catalog` (fichas por ativo). É o gancho natural para "esta medicação exige LME".
- Tipo de receita por Portaria 344 (`controlledSubstances.js`) é o exemplo de como marcar medicação por regra externa.

## 2. Fontes oficiais encontradas
- Página do CEAF (Ministério da Saúde): https://www.gov.br/saude/pt-br/composicao/sectics/daf/ceaf — 105 condições clínicas, 181 fármacos, 338 apresentações; grupos 1A (94 medicamentos), 1B (36), 2 (54). Fluxo em 4 etapas: prescrição, solicitação, avaliação/autorização, dispensação.
- **Formulário LME oficial** (PDF): https://www.gov.br/saude/pt-br/composicao/sectics/daf/publicacoes/lme.pdf
- Condições clínicas do CEAF (PDF, atualizado em 17/06/2026): https://www.gov.br/saude/pt-br/composicao/sectics/daf/ceaf/condicoes-clinicas — traz só os nomes das 105 condições (sem CID-10 nem medicamentos).
- Elenco de medicamentos por grupo/CID: relatório externo (MicroStrategy) ligado na página do CEAF; **não é baixável de forma simples** (não verificado; não contornar).
- Legislação: https://www.gov.br/saude/pt-br/composicao/sectics/daf/ceaf/legislacao — Portaria de Consolidação GM/MS nº 2/2017 (Anexo XXVIII), nº 6/2017, Portaria GM/MS nº 13/2020 (novo LME), nº 1.022/2023 (processos eletrônicos de solicitação/renovação), nº 6.326/2024 (guarda de documentos).
- PCDTs (diretrizes por doença, cada uma lista documentos exigidos e, em geral, o **Termo de Esclarecimento e Responsabilidade – TER**): https://www.gov.br/saude/pt-br/assuntos/pcdt e Conitec https://www.gov.br/conitec
- Cópias do LME em secretarias estaduais (ex.: SP, MG, SC, RS, BA, ES) — **cada estado pode ter modelo próprio/atualizado; conferir o do estado do médico.**
- Documentos exigidos pelo paciente (resumo de fontes secundárias, conferir no PCDT): LME, documentos do PCDT da doença (relatório, exames, TER), comprovante de residência, documento de identidade/CNS.

Não achado: TER por PCDT em lista única; CID-10 por medicamento em arquivo aberto; situação vigente/revogada de cada portaria.

## 3. Desenho proposto
1. **Marcador no catálogo**: campo por ativo (`altoCusto`: grupo 1A/1B/2/3, CIDs aceitos, PCDT/link, lista de documentos exigidos, "a conferir"). Alimentado por tabela revisada por João (CSV importado no Super Admin, como foi com exames), não por IA.
2. **Aviso na receita**: ao prescrever ativo marcado, faixa "Esta medicação é do CEAF: gerar LME e documentos" com botão.
3. **Janela "Documentos de alto custo"** (igual à do APAC): checklist do que o PCDT exige para aquele ativo + CID; cada item abre o gerador.
4. **LME**: formulário oficial como imagem de fundo + campos posicionados (copia técnica do APAC). Pré-preenche paciente, médico, CNES, CID, medicamento, dose/quantidade por mês (1º a 6º), peso/altura, tratamento prévio; campos do paciente/autorização ficam em branco.
5. **TER e relatório médico**: texto do PCDT (TER) impresso com dados do paciente; relatório médico em modelo editável (como atestado), com modelos pessoais.
6. **Exames exigidos**: ligar ao pedido de exames existente (pacote de exames do PCDT).
7. Envio digital (link seguro) e histórico já existentes podem ser reaproveitados depois.
8. Segurança: nada vai a servidor externo; nada clínico sem "a conferir" visível.

## 4. Decisões que dependem do João
Ver a mensagem da thread (perguntas 1-6).

## 5. Etapas sugeridas (cada uma = um PR, só mescla com "sim")
A) Tabela de medicamentos/CID/PCDT (dados) + marcador no catálogo. B) LME (formulário) com janela de conferência. C) TER + relatório. D) Pacote de exames por PCDT. E) Aviso na receita e checklist.

## 6. Atualização (2026-11-26): modelo LME de 6 meses enviado pelo João
- Arquivo: "LME - Atualizado - 6 meses.pdf" (1 página, **PDF com campos editáveis**, 86 campos de formulário, Sistema Único de Saúde / CEAF, suporte ceaf.daf@saude.gov.br; é o modelo do Espírito Santo "Farmácia Cidadã", mesma estrutura do modelo do Ministério).
- Campos numerados: 1 CNES*, 2 estabelecimento, 3 paciente*, 4 mãe*, 5 peso*, 6 altura*, 7 medicamentos (até 6 linhas) com 8 quantidade solicitada por mês (1º ao 6º mês)*, 9 CID-10*, 10 diagnóstico, 11 anamnese*, 12 tratamento prévio (não/sim, relatar)*, 13 atestado de capacidade (incapaz? nome do responsável)*, 14 médico*, 15 CNS do médico*, 16 data*, 17 assinatura e carimbo*, 18 preenchido por (paciente/mãe/responsável/médico/outro + CPF), 19 raça/cor/etnia*, 20 telefones, 21 documento (CPF ou CNS), 22 e-mail, 23 assinatura do responsável*.
- Decisão técnica provável: seguir o caminho do APAC (imagem de fundo + dados por cima), pois assim a impressão não depende de leitor de PDF; preencher o PDF direto (pdf-lib) é alternativa. A decidir com João.
- A consulta por medicamento da SES-SP (relação estadual) estava com erro 503 quando tentei ler (2026-11-26); tentar de novo ou João cola o conteúdo. Conferir termos de uso antes de qualquer cópia automática.

## 7. Etapa 1 pronta (2026-11-26): selo "LME" por princípio ativo
Decisões do João: selo ÚNICO ("LME"); modelo nacional do LME, versão de 6 meses; TERs ficam para depois.
- Lista: `public/src/data/altoCustoLme.js` (≈230 itens copiados à mão pelo João da relação estadual da SES-SP, 2026-11-25; **a conferir**; é lista estadual). Insulinas (NT CAF nº 01/2025, informada pelo João): selo para glargina, degludeca, lispro e asparte com nota de idade e SIGTAP (`ALTO_CUSTO_NOTAS`); glulisina sem selo (não distribuída). O complemento para fenilcetonúria fica em `ALTO_CUSTO_GRUPOS` sem selo automático; "selegilina" (descontinuada) sem selo.
- Casamento: `public/src/utils/altoCusto.js` (`altoCustoLme(med)`): ignora acento/caixa e sal ("enoxaparina sódica"), associação em qualquer ordem, ativo sozinho não casa com associação (tiotrópio ≠ tiotrópio + olodaterol). Usa `regexmed.ativos` quando existe, senão o nome genérico. Testes: `altoCusto.test.mjs`.
- Tela: selo verde "LME" na linha do resultado da busca de medicação (`PrescriptionModal.js`), com dica de que é lista da SES-SP a conferir. Só informa, nunca bloqueia.
- Próximas: janela "Documentos de alto custo" + LME 6 meses (etapa B).

## 8. Etapa B pronta (2026-11-26): LME nacional de 6 meses
- Botão **📄 LME** na receita do médico (ao lado de Atestado; `PrescriptionView.js`, `PrescriptionModal.onOpenLme`, `abrirLme` em `prescricaoApp.js`). Abre a janela de conferência `ui/LmeDialog.js`, pré-preenchida com: paciente (nome na regra de impressão do médico, mãe, peso, altura, telefone, e-mail, CPF/CNS do cadastro), estabelecimento (CNES e nome do local ativo), médico, e **só os itens da receita com selo LME** (`altoCustoLmeDoItem`, usa `catalog.ativos_ids`; item digitado à mão casa pelo nome do princípio ativo). Sem item LME, a janela abre com as linhas em branco para digitar.
- O médico completa: quantidade por mês (botão "repetir o 1º mês"), CID-10, diagnóstico, anamnese, tratamento prévio (sim/não + relato), atestado de capacidade (sim/não + responsável), raça/cor, quem preencheu, documento do paciente. Se faltar campo obrigatório (asterisco do formulário: 1, 3 a 9, 11 a 16, 19), pergunta "Imprimir assim mesmo?" (SweetAlert2). Assinaturas (17 e 23) ficam em branco. Nada é gravado; o CNS do médico digitado fica só neste aparelho (mesma chave do APAC, `apacMedicoCns`).
- Impressão idêntica ao formulário: imagem oficial de fundo `public/img/lme-6m.png` (gerada do PDF "LME - Atualizado - 6 meses" que o João enviou, sem os botões) e dados posicionados por cima em `ui/LmeView.js`. As posições vêm **dos campos do próprio PDF** (pontos, A4 595,32 x 841,92) e ficam nas constantes `CAIXAS`, `LINHAS_MED`, `QTDE_X`, `MARCAS`; para ajustar um campo, mexa só nelas. Opção "Imprimir com o formulário de fundo" (desmarcar para LME já impresso).
- Lógica sem tela: `utils/lme.js` (`montarLme`, `faltandoObrigatorios`, `linhasDeMedicamentos`). Testes: `node --test public/src/utils/lme.test.mjs public/src/ui/LmeView.test.mjs public/src/utils/altoCusto.test.mjs`; navegador: passo "LME a partir da receita" em `tests/browser/prescricaoMedico.e2e.mjs`.
- A conferir (decisões do João): modelo é o de 6 meses; o modelo estadual pode diferir; não há aviso de grupo (1A/1B) nem checagem de CID x PCDT; TER, relatório médico e exames do PCDT ficam para a etapa seguinte.

## 9. Fichas de documentos do CEAF (SES-SP) (2026-11-26)
O João baixou à mão as fichas da Coordenadoria de Assistência Farmacêutica da SES-SP (um PDF por **medicamento + condição clínica**). Cada ficha traz: grupo de financiamento (1A/1B/2), apresentação, quantidade máxima mensal (dispensação e SIGTAP), PCDT (portaria), idade mínima, observações, **CIDs contemplados**, **documentos da 1ª solicitação e da renovação** (LME, receita, documentos pessoais, exames com prazo) e se o Termo de Esclarecimento e Responsabilidade (TER) é exigido.
- Gerador: `python3 scripts/gerar-fichas-ceaf.py <pasta_dos_pdfs>` (usa `pdftotext -layout` do poppler; regras de texto, sem IA; avisa quando uma ficha foge do formato) → `public/src/data/ceafFichas.js` (**gerado; não editar à mão**). Para acrescentar fichas: colocar os PDFs novos **junto com os antigos** na pasta e rodar de novo. 17 fichas importadas (adalimumabe x8, abatacepte x2, acitretina x2, acetazolamida, alentuzumabe, ácido ursodesoxicólico, ácido zoledrônico x2). Tudo "a conferir".
- Busca: `utils/ceafFichas.js` (`fichasDoMedicamento`, `fichaPorCid`, `gruposDoMedicamento`). O nome do medicamento é o princípio ativo (a marca sozinha não casa).
- Tela: na janela do LME, bloco **"Documentos exigidos"**: ficha escolhida pelo CID digitado (ou pelo seletor), resumo (grupo, dose máxima, idade mínima, PCDT, TER), CIDs clicáveis (preenchem o CID e o diagnóstico), checklist de 1ª solicitação ou renovação e botão **🖨 Imprimir lista** para o paciente (`ui/CeafFichaView.js`). A dica do selo LME na busca mostra o grupo.
- Limites: só as fichas importadas; ficha sem "Grupo de financiamento" (abatacepte JIA) fica sem grupo; o TER é só informado (o texto do termo por PCDT ainda não é gerado).
- Testes: `node --test public/src/utils/ceafFichas.test.mjs public/src/ui/CeafFichaView.test.mjs`; o teste confere que todo medicamento de ficha tem o selo LME.
