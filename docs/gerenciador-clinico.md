# Gerenciador clínico (Super Admin)

Pedido do João (26/11/2026): as recomendações dos protocolos fazem parte da calculadora, e o administrador precisa ligar/desligar recomendações e alguns avisos para personalizar e gerenciar.

## Onde fica
Super Admin › Segurança › **Gerenciador clínico** (`public/src/ui/GerenciadorClinicoPage.js`). Nada muda no módulo do médico até o clique em **Salvar**.

## O que se configura
- **Recomendações das calculadoras:** chave geral + uma chave por calculadora que tem recomendação nos dados. Mostra o texto de cada faixa para o administrador conferir antes de ligar. **Padrão: desligadas** (decisão anterior do João era só resultado e interpretação; ligar é decisão dele).
- **Avisos das calculadoras:** avisos de população/valores (ex.: idade fora da faixa, triglicerídeos altos para Friedewald), lista "Cuidados" e "Notas". **Padrão: ligados.**
- **Não configurável:** o aviso fixo "Apoio à decisão clínica. Não substitui o julgamento do médico. Conteúdo a conferir." sempre aparece.

## Como funciona
- Documento `clinical_settings/calculadoras` (leitura: usuário logado; gravação: só Super Admin; regra em `firestore.rules`, bloco 10e1c). Sem documento ou com erro de leitura vale o padrão.
- Lógica pura em `public/src/utils/configClinica.js` (`normalizarConfig`, `recomendacaoAtiva`, `avisoAtivo`); leitura/gravação em `services/configClinicaService.js`. O módulo do médico lê a configuração ao abrir a aba Calculadoras.
- A recomendação aparece no resultado ("Recomendação (a conferir)", com a fonte) e entra no **texto copiado para o prontuário** só quando ligada.
- Recomendação = campo `recomendacao` na faixa (`faixas[]`) + `recomendacoesFonte` na calculadora (o validador exige a fonte). Hoje: CURB-65, Alvarado, Wells TEP, Wells TVP, CHA2DS2-VASc, Centor/McIsaac, qSOFA, PREVENT (metas da Diretriz Brasileira de Dislipidemias 2025), diagnóstico de diabetes, FINDRISC, rastreamento de DM2 e metas e HbA1c na gestação, metas de controle glicêmico e níveis de hipoglicemia (Diretriz da SBD 2026). **Todas "a conferir"**; o texto foi escrito a partir das fontes citadas e precisa da revisão clínica do João. Outras calculadoras ganham recomendação acrescentando o campo.
- Outros avisos do sistema (alergia ao prescrever, dose máxima, regras clínicas) ainda não passam por este gerenciador; podem ser ligados aqui depois (novo item em `AVISOS_...` + uso do `avisoAtivo`).

## Publicação
Precisa publicar **hosting + regras do Firestore** (`firestore:rules`), senão o Super Admin não consegue gravar.

## Testes
`node --test public/src/utils/configClinica.test.mjs`; navegador `tests/browser/prescricaoMedico.e2e.mjs` (resultado com e sem recomendação, tela do gerenciador com Salvar).

## Calculadoras na página pública (links)
Pedido do João (30/11/2026): controlar quais calculadoras aparecem na página pública e ter a lista dos links. Em Super Admin › Segurança › Gerenciador clínico, a seção **"Calculadoras na página pública"** lista as 60 calculadoras (paginada de 10 em 10, com busca e filtro Todas/Só visíveis/Só ocultas), cada uma com:
- **interruptor** "visível ao público" (ligado = aparece na lista de `calculadoras.html` e abre pelo link curto; desligado = só no módulo do médico; quem abrir o link de uma oculta vê "Esta calculadora não está disponível ao público no momento");
- o **link curto** (`https://SITE/c/código`) e o botão **Copiar link**;
- botões **Mostrar todas**, **Ocultar todas** e **Copiar a lista de links (visíveis)** (texto "Nome: link", uma por linha, para organizar fora do sistema).
Vale só depois de **Salvar**. Padrão: todas visíveis.

Dados: documento `clinical_settings/publico` = `{ ocultas: [códigos], atualizado_em_ms, atualizado_por }` (só os códigos ocultos; escrita só do Super Admin). Esse é o **único documento legível sem login** (regra `allow read: if id == 'publico'` em `firestore.rules`); a página pública o lê por **REST** (`services/calculadorasPublicasRest.js`), sem carregar o SDK do Firebase, com tempo limite de 2,5 s. Se faltar documento, a leitura falhar ou demorar, **todas aparecem** (padrão). Códigos que não existem mais são ignorados. Publicar **hosting + regras** (`targets` = `hosting,firestore`). Testes: `configClinica.test.mjs` (documento e REST), `tests/browser/calculadorasPublicas.e2e.mjs` (oculta some, aviso no link, paginação) e `tests/browser/prescricaoMedico.e2e.mjs` (seção do Gerenciador).

