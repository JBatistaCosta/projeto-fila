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
