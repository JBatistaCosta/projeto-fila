# Resultados laboratoriais do paciente: plano (dezembro/2026)

Estado: **entrega 1 (etapas 1 e 2) implementada em 2026-12-11**, aguardando teste do João com banco real; ver a seção "Entrega 1: o que foi feito". Decisões do João em 2026-12-11. Todo conteúdo clínico (painéis, referências internas) nasce "a conferir"; só o João marca "revisado".

## O que é
Nova aba **Resultados** no módulo do médico (`prescricao.html`) e também um bloco na ficha do paciente (aba Pacientes), com os mesmos componentes. O médico registra os resultados de cada **coleta** (data) e acompanha a evolução.

## Decisões do João
1. Primeira entrega: lançamento manual, painéis, tabela comparativa e gráfico. Segunda: impressão/cópia e ligação com o pedido de exames.
2. Menu: aba Resultados **e** acesso pela ficha do paciente.
3. Painéis: básicos (hemograma, glicemia/HbA1c, lipídeos, função renal e eletrólitos, função hepática, tireoide, urina tipo 1, vitaminas) **mais painéis por especialidade** (reumatologia, pediatria etc.; lista a combinar com ele).
4. Referências: vale a do laboratório (digitada junto do resultado). Quando faltar, usa-se uma **referência interna** (tabela própria, "a conferir", marcada na tela como "referência interna"). Nenhum valor é inventado por nós: cada linha da tabela interna precisa de fonte e de revisão do João.
5. Privacidade: dados só na conta do médico, sem serviço externo, sem IA. Exportar e apagar disponíveis.
6. Unidades: guarda-se a unidade digitada; sem conversão automática entre unidades.
7. Acréscimo: aceitar **texto corrido de prontuário** ("Hb 13,2; Ht 40; Leuco 7.800; TSH 2,1 em 05/12/2026").

## Entrada de dados
- **Por exame ou painel**: busca no catálogo (`examesCatalogo.js`/`buscaExames.js`, com siglas). Painel abre os campos em sequência (Tab/Enter). Campo numérico com `data-num="dec"`; data com `ui/CampoData.js`; paciente com `ui/PacienteLookup.js`.
- **Colar texto** (`utils/resultadosTexto.js`, novo): reconhece "nome/sigla valor unidade [ref]" em linhas, em `;` ou separado por vírgula, vários formatos de data (dd/mm/aaaa, "em 5/12"), decimal com vírgula, milhar com ponto, sinais `<` e `>` ("<0,1"), "negativo/positivo/reagente". O que não reconhecer vira aviso. **Nunca grava em silêncio**: tudo passa por uma prévia editável (mesma regra de `importReceita.js`). Texto de laudo em PDF/imagem não entra (sem OCR, sem IA).
- Resultado qualitativo (positivo/negativo, texto) permitido além do numérico.

## Dados (`user_profiles/{uid}/pacientes/{pid}/coletas/{coletaId}`)
```
{ data: 'YYYY-MM-DD', origem: 'manual'|'texto', laboratorio?: string,
  itens: [{ exameId (código TUSS ou id do painel), nome, valor: number|null,
            texto?: string, unidade, refMin?, refMax?, refTexto?,
            refFonte: 'laboratorio'|'interna'|'' }],
  criadoEm, atualizadoEm }
```
Nunca lista dentro de lista. Regras: só o dono lê/grava (como `documentos_emitidos`); apagar o paciente apaga as coletas. Publicar hosting + regras.

## Evolução
- Tabela: uma linha por exame, uma coluna por data (mais recente à direita), paginada. Fora da referência em destaque **com texto** (não só cor), sempre informativo ("abaixo/acima da referência"), nunca conduta.
- Gráfico SVG de linha por exame (reaproveita `utils/graficoCurvas.js`), faixa de referência sombreada quando houver; unidades diferentes no mesmo exame não são misturadas (avisa).
- Alerta só quando houver referência (do laboratório ou interna).

## Referências internas
`public/src/data/referenciasLab.js` (novo): por exame, sexo e faixa de idade, com `fonte`, `trecho`, `status: 'a_conferir'`. Começa **vazio**; o João (ou a thread, com fonte aberta que ele aprovar) preenche. Referência do laboratório sempre vence a interna.

## Segunda entrega
Impressão e "Copiar texto" da tabela (nome do paciente obrigatório, como as outras), exportar CSV, botão "pedir de novo" no pedido de exames, ligação com calculadoras (usar último valor, só com ação do médico).

## Etapas
1. Dados + motor (`utils/resultadosLab.js`, painéis em `data/paineisLab.js`) com testes.
2. Aba Resultados: lançar, painéis, tabela e gráfico; regras Firestore; e2e.
3. Texto corrido (`resultadosTexto.js` + prévia) com fixtures reais anonimizadas do João.
4. Entrega 2.

## Painéis de especialidade (João, 2026-12-11)
Reumatologia, pediatria, cardiologia, endocrinologia, pneumologia, gastroenterologia e obstetrícia (além dos básicos). Conteúdo de cada painel = só a lista de exames (sem referência e sem conduta); lista proposta pela thread e revisada pelo João antes de entrar.

## O que os 8 exemplos de texto do João mostram (calibração do leitor)
- Tudo em **maiúsculas**; cabeçalho com data e às vezes hora: `LAB (11/12/2026 - 08:15):`, `EXAMES (04/12/2026)`, `LAB D3 (11/12)` (sem ano: usar o ano do texto/atual, com aviso).
- Separadores variados: `|`, `;`, vírgula, linha com `-` ou `*`. Vários blocos no mesmo texto: coleta de data diferente = coleta diferente (D1 e D3 viram duas coletas).
- Siglas curtas e mistas: HB, HT, LEUC, PLAQ, UR, CR, TGO, TGP, BT/BD/BI, FA, GGT, CAI, NA+, K+, HCO3-, BE, RAC, TFG. Precisam de tabela de sinônimos (`buscaExames.js` já tem parte); sigla desconhecida vira aviso, nunca chute.
- Unidade **muitas vezes ausente** (`HB 8,4`, `UR 88`): usar a unidade usual do exame só como sugestão marcada "unidade assumida", conferida na prévia.
- Valores: vírgula decimal, ponto de milhar (`18.450/MM³`), `%`, `<`/`>`, e qualitativos (`REAGENTE`, `NÃO REAGENTE`, `NEGATIVO`, `O POSITIVO`, `IGG REAGENTE / IGM NÃO REAGENTE` = dois exames).
- Itens **dentro de itens**: `LEUCÓCITOS 9.670 (BAST 0% / SEG 79% [7.639] / LINF 12,3% [1.189])` (diferencial em % e valor absoluto entre colchetes), `BT 5,8 (BD 4,6 / BI 1,2)`, `GASO (VM - FIO2 45%): PH ... | P/F 204`. O leitor lê o principal e os subitens; o contexto `VM - FIO2 45%` vai como observação da coleta.
- **Série na mesma linha**: `TROPONINA (0H) 48 -> (3H) 612` = dois resultados da mesma coleta com tempo em horas (campo `tempo`), não duas datas. Também `TTPA 28 SEG (REL 0,98)` (tempo e relação).
- **Comentários interpretativos** (`SUGESTIVO DE SEPSE...`, `ANEMIA NORMOCÍTICA`, `HEMOCONCENTRAÇÃO > 10%`) **não viram resultado** e não viram alerta nosso: aparecem na prévia como "texto ignorado", com opção de guardar como observação da coleta.
- Resíduos de HTML como `-&gt;` precisam ser normalizados; títulos de bloco (`GASOMETRIA ARTERIAL (AA)`, `EAS`) agrupam exames, mas não são exames.
- Cálculos que o texto já traz (TFG CKD-EPI, relação P/F, LDL calculado) entram como resultado digitado, sem recalcular.
- Os 8 textos viram **fixtures de teste** (sem dados de paciente, como vieram).

## Pendências com o João
- Revisar a lista de exames de cada painel de especialidade.
- Quem preenche e revisa a tabela de referência interna, e a fonte.

## Entrega 1: o que foi feito (2026-12-11)
- **Aba Resultados** no módulo do médico (`prescricao.html`, `prescricaoApp.js`: `ligarResultados`, `escolherPacienteResultados`). Paciente escolhido com `ui/PacienteLookup.js`; botão "Resultados de exames" também na ficha do paciente (aba Pacientes). Fecha por inatividade (10 min) e ao trocar de aba: nada do paciente fica na tela.
- **Dados**: `user_profiles/{uid}/pacientes/{pid}/coletas/{id}` (`services/medicoSoloService.js`: `listarColetas`, `salvarColeta`, `excluirColeta`; excluir o paciente apaga as coletas). Regra em `firestore.rules` (só o dono; `data` e `itens` obrigatórios, até 150 itens). **Publicar hosting + regras.** A regra não tem teste no emulador (sem Java aqui): conferir à mão ao publicar.
- **Catálogo próprio de exames** `data/examesResultado.js` (nome, siglas, unidades usuais; sem valores de referência; "a conferir") e **painéis** `data/paineisLab.js`: básicos (hemograma, glicemia/HbA1c, lipídeos, renal e eletrólitos, hepático, tireoide, urina, vitaminas e ferro, gasometria) e de especialidade (reumato, pediatria, cardio ×2, endócrino ×2, pneumo, gastro ×3, obstetrícia ×2). Exame fora do catálogo entra como "exame livre".
- **Motor** `utils/resultadosLab.js` (leitura de número com vírgula/milhar/`<`/`>`, validação, busca por sigla, referência, classificação, tabela, texto para prontuário) e **formulário** `utils/resultadosForm.js`. Referência do laboratório vence a interna; **`data/referenciasLab.js` está vazio** (nada inventado); teste garante que continua vazio até o João revisar.
- **Tela** `ui/ResultadosView.js`: tabela comparativa (6 datas por página, a página 1 tem as mais recentes; 20 exames por página), alerta informativo "↑/↓" com texto e dica, gráfico SVG por exame (`utils/graficoResultados.js`, faixa de referência sombreada, mínimo 2 coletas), lista de coletas (10 por página; copiar texto, editar, excluir com SweetAlert2).
- **Entrada**: painéis, busca por nome/sigla (Enter acrescenta o 1º), exame repetido em outro horário (⧉, campo "tempo (h)", ex.: troponina 0 h e 3 h), referência do laboratório opcional por exame, unidade livre com sugestões.
- **Testes**: `node --test public/src/utils/resultadosLab.test.mjs public/src/utils/resultadosForm.test.mjs public/src/utils/graficoResultados.test.mjs public/src/ui/ResultadosView.test.mjs`; navegador `tests/browser/resultados.e2e.mjs` (`PW_CHROMIUM=... node tests/browser/resultados.e2e.mjs`).

### Ainda não feito (próximas etapas)
- Entrega 2: impressão da tabela, exportar CSV, "pedir de novo" no pedido de exames, ligação com calculadoras.
- Referências internas (tabela revisada pelo João), listas dos painéis de especialidade revisadas, coluna da tabela com "Próxima ›" que na verdade vai para coletas mais antigas (rótulo a melhorar).

## Barra de digitação e texto corrido (feito em 2026-12-11)
- **Leitor** `utils/resultadosTexto.js` (`lerTextoResultados`): função pura; devolve `{ coletas, avisos, ignorados }`. Lê cabeçalhos com data (`(11/12/2026 - 08:15)`, `D3 (11/12)` com ano assumido e aviso, `em 05/12/2026` por exame), blocos com `|`, `;`, vírgula, linhas com `-`/`*` e **digitação sem separador** (`hb 13,2 tsh 2,1 pcr 29,5 mg/dl`, corta antes de cada exame que vem depois de um resultado, sem confundir unidade parecida com sigla como `seg`). Subexames entre parênteses (`LEUC 9.670 (SEG 79% [7.639])` gera % e absoluto), série no tempo (`(0H) 48 -> (3H) 612`), dupla IgG/IgM, qualitativos, `<`/`>`, densidade urinária (`1.025` não é milhar), contexto de urina (EAS) e unidade canônica (`mg/dl` → `mg/dL`, `p/c` → `/campo`).
- **Regras de segurança**: sigla fora do catálogo vira "exame livre" com aviso; **comentário interpretativo nunca vira resultado** (vai para "texto que não virou resultado"); unidade ausente usa a mais comum do exame marcada "⚠ unidade sugerida"; várias datas viram várias coletas.
- **Barra no formulário** "Nova coleta" (`#res-barra`, Enter): `aplicarTextoNoForm` em `utils/resultadosForm.js` põe os exames nos cartões (mesmo exame é atualizado, não duplicado). Texto com mais de uma data não entra na barra (usar "Importar texto").
- **Importar texto** (botão na tela do paciente, `htmlImportar` em `ui/ResultadosView.js`, `ligarImportacaoTexto` em `prescricaoApp.js`): cola o texto, "Ler texto", prévia por coleta com data e valores editáveis, caixa para tirar itens, aviso de data já existente; só "Importar" grava (origem `texto`).
- **Testes**: `resultadosTexto.test.mjs` usa os 8 exemplos do João (e mais casos); navegador `resultados.e2e.mjs` (barra e importação).
- **Limites**: cabeçalho no meio da linha (`... LAB (06/12/2026): ...`) é lido como cabeçalho (o que vier antes do `:` não vira resultado); sem OCR/PDF; sinônimos só os do catálogo (`data/examesResultado.js`) mais uma pequena tabela de apelidos em `resultadosTexto.js`.

## Grupos no texto e EAS completo (2026-12-11)
- **Grupos**: um trecho pode ser delimitado por **chaves** (`EAS { densidade 1.025, ph 5,5, glicose negativo }`, qualquer rótulo) ou por **parênteses** quando o rótulo é um nome de grupo conhecido (`Leucograma ( ... )`, `Eritrograma ( ... )`, `Coagulograma ( ... )`, `Hemograma`, `Gasometria`, `Perfil lipídico`, `Função renal/hepática`, `Eletrólitos`, `EAS`, `Sumário de urina`). Também vale `EAS: ...` no meio da linha. Implementado em `separarGrupos` (`utils/resultadosTexto.js`): vira linhas "ROTULO: conteúdo" e o resto da linha segue normal. Parêntese depois de um cabeçalho (`GASOMETRIA ARTERIAL (AA):`) **não** é grupo; parêntese depois de um valor continua sendo subexame/comentário.
- **Contexto de urina**: dentro de EAS/urina/sumário, os nomes são lidos como da urina (glicose, cetonas, sangue, leucócitos, hemácias, bactérias, `dens`, `leuc`, `hem`, `prot`...). Fora do contexto, `glicose` continua sendo a glicemia.
- **EAS completo no catálogo** (`data/examesResultado.js`, painel "Urina tipo 1 (EAS)"): aspecto, cor, densidade, pH, proteínas, glicose, corpos cetônicos, bilirrubina, urobilinogênio, sangue, nitrito, leucócitos, hemácias, células epiteliais, cilindros, cristais, bactérias e muco (texto, exceto densidade, pH, leucócitos e hemácias que aceitam número). `bacteriúria` entra como "Urina: bactérias". O item "Urina tipo 1 (EAS)" (texto livre) continua para um resumo como "sem alterações". Lista "a conferir".

## Identificação da coleta
Campo opcional `identificacao` (até 60 caracteres) em cada coleta: nº do pedido, protocolo ou amostra do laboratório. Fica no formulário (`#res-ident`), na lista de coletas ("ID …") e no "Copiar texto" ("ID da coleta: …"). Não muda a regra do Firestore. O leitor de texto corrido não preenche esse campo (digitar à mão).

## Prévia da barra de digitação
Depois do Enter, abaixo da barra aparece a prévia: lista do que foi lido (novo/atualizado, exame fora do catálogo, unidade sugerida) e a lista COMPLETA do que **não foi identificado** (esses trechos não viram cartão). Palavra desconhecida depois do número não vira mais unidade em exame do catálogo (ex.: "ht 43 3,1" → o "3,1" aparece como não identificado).

## Respostas possíveis por exame
Exames qualitativos/texto têm uma lista de respostas em `data/respostasResultado.js` (`respostasDoExame`): botões de um clique sob o campo, mais sugestões ao digitar; o médico pode digitar outra resposta. Ex.: tipagem (A/B/AB/O + / −), urina (cruzes, aspecto, cor, quantidades), sorologias (Reagente/Não reagente/Indeterminado). Só vocabulário, "a conferir"; exame sem lista própria usa Reagente/Não reagente/Positivo/Negativo/Indeterminado.

## Enter avança para o próximo resultado
No formulário da coleta, Enter no campo de resultado leva ao resultado do exame logo abaixo (o último vai para a busca de exame). Tab continua pelos campos da mesma linha.

## Titulação, padrão e complemento (FAN e parecidos)
Exames com `TITULACAO_POR_EXAME` (`data/respostasResultado.js`: FAN, ANCA, VDRL, Coombs indireto) ganham botões de **titulação** (1/40…) e, no FAN/ANCA, de **padrão** (nuclear homogêneo, pontilhado fino…); `comporResposta` monta o texto ("Reagente 1/160, padrão nuclear pontilhado fino"; clicar de novo tira). Campo livre **complemento** (até 200 caracteres, por exame, com sugestões): vai no "Copiar texto" entre parênteses e como dica (+) na tabela. Listas só de vocabulário, "a conferir" (padrões do consenso brasileiro de FAN: conferir com o João).

## Ligação com o TUSS (catálogo oficial de laboratório)
O catálogo de Resultados tem 136 exames escolhidos à mão; o TUSS de laboratório do app tem **1.558 itens** (`data/examesLabTuss.js`: `LAB_FREQUENTES` + `LAB_CATALOGO`). `data/examesResultadoTuss.js` liga **128** dos 136 a código(s) TUSS (`TUSS_POR_EXAME`: `proprio` = código do exame; `pacote` = o resultado sai de um pedido maior, como hemograma completo, EAS e gasometria); ficam sem item equivalente: folato sérico, TFG (calculada), colesterol não-HDL (calculado), PaO2/FiO2 (calculada), proteinúria de 24 h, RAC, IgG4 e IgE total. Os códigos foram escolhidos por nome no próprio catálogo (teste confere que cada código existe). A busca "Acrescentar exame" mostra, além do catálogo de Resultados, itens do TUSS inteiro (`buscarTussLab`, por palavras sem acento ou pelo código): o escolhido entra como **exame livre com o código TUSS** (`tuss` no item, 8 dígitos) e mostra "TUSS 4030…" sob o nome; o que já tem exame próprio não se repete. Cobertura por exame, com a coluna TUSS: docs/resultados-referencias-cobertura.md. Falta: unidade, painel e referência para os mais pedidos dentro dos 1.558 (só exame livre por enquanto) e "pedir de novo" no pedido de exames.

## Idade completa e nascimento na aba
- A aba mostra o campo **Data de nascimento** (componente `CampoData`, sem futuro). Alterar grava no cadastro do paciente; vazio remove. Mostra a idade hoje em anos, meses e dias.
- A idade na data de cada coleta aparece no cabeçalho da coluna da tabela, na lista de coletas e no formulário (`idadeCompleta` / `textoIdadeCompleta` em `utils/resultadosLab.js`; mês termina no último dia quando o dia não existe).
- A tabela de referências aceita também faixa em dias (`idadeMinDias`/`idadeMaxDias`), pronta para recém-nascido e lactente; linha em dias só vale quando o nascimento é conhecido. Nenhuma linha pediátrica foi cadastrada (falta fonte aberta).

## Ditado por voz (sem IA generativa, sem serviço externo)
- Botão **🎤 Ditar** acima da prévia da barra de digitação do formulário de coleta (`ui/DitadoVoz.js`). O reconhecimento roda **dentro do navegador** com o Vosk (Apache-2.0, `vosk-browser` 0.0.8 em `public/vendor/vosk/vosk.js` e modelo `vosk-model-small-pt-0.3`, Apache-2.0, 32 MB, de alphacephei.com, mesmo empacotamento do demo oficial do vosk-browser). O áudio não sai do computador e não é gravado; só o texto reconhecido entra na barra.
- `utils/ditado.js` (`normalizarDitado`) transforma a fala em texto da barra: "hemoglobina dez vírgula oito" vira "hemoglobina 10,8"; "nove mil seiscentos e setenta" vira 9670; "miligramas por decilitro" vira mg/dl; "por cento" vira %. Comandos: "aplicar" (= Enter, cria os cartões) e "limpar". Tudo passa pela prévia editável; nada é salvo sem confirmação.
- O microfone fecha em qualquer redesenho da tela (trocar de aba, aplicar, inatividade). O modelo só é baixado quando o médico toca em Ditar (cache do navegador por 30 dias).
- **Não verificado**: a precisão com fala real (o ambiente de desenvolvimento não tem áudio). O teste de navegador confere que o motor e o modelo carregam e rodam. Modelo "small" erra mais com siglas e termos técnicos do que serviços em nuvem: por isso o texto sempre é conferido na prévia.

### Ditado: vocabulário de exames + português livre (2ª versão)
- Dois reconhecedores ouvem o mesmo áudio ao mesmo tempo: um **restrito ao vocabulário** (nomes dos exames do catálogo, números, unidades, respostas, comandos e nomes de letras; `gramaticaDitado` em `utils/ditado.js`) e outro em **português livre**. `mesclarFala` alinha as duas transcrições; onde elas diferem, vale a restrita, a não ser que a livre traga palavras fora do vocabulário com confiança maior (ou a restrita não tenha ouvido nada): aí entra o texto livre. Assim termos técnicos conhecidos saem certos e o que não está na lista ainda é capturado em pt-BR.
- Siglas faladas letra a letra ("pê cê erre") viram sigla quando o reconhecedor entende os nomes das letras; "tê quatro" vira t4.
- Teste com voz **sintética** (Piper pt-BR, só como ferramenta de teste, nada dele fica no repositório): "creatinina um vírgula vinte e cinco miligramas por decilitro" → `creatinina 1,25 mg/dl`; "leucócitos nove mil seiscentos e setenta" → `leucocitos 9670`; "glicose cento e dez potássio quatro vírgula dois" → `glicose 110 potassio 4,2`. Falhas conhecidas: siglas por letra (o modelo pequeno ouve mal "agá", "ésse", "pê") e "treze" (ouvido como "três e"). Fala humana real ainda não foi medida.

### Ditado: treino com fala sintética, siglas e apelidos padrão (3ª versão)
- Terceiro reconhecedor só com letras/dígitos (`inserirSiglas`), números com "i"/"em" no lugar do "e", `ajustarSigla`, apelidos padrão (`data/apelidosPadraoVoz.js`) e a ferramenta de treino em `scripts/ditado-treino/`. Tudo em docs/ditado-treino.md.

### Apelidos do ditado (como eu falo → o que entra na barra)
- Seção "Apelidos do ditado" no formulário de coleta, abaixo do botão 🎤 (`htmlApelidos` em `ui/ResultadosView.js`, `utils/apelidosVoz.js`). Cada apelido é "falo" → "entra na barra" (ex.: "tireoide" → "tsh t4 livre"; o jeito errado que o microfone sempre ouve, como "a gata", pode virar "hb").
- Ficam só no navegador (localStorage `res_apelidos_voz`, até 200, sem dado de paciente). `normalizarDitado(fala, apelidos)` aplica o apelido antes de números, siglas e unidades; a frase mais longa vale primeiro, palavra inteira. As palavras faladas entram também na gramática do reconhecedor restrito (`gramaticaDitado(apelidos)`), para o modelo procurá-las.
- Limite: o modelo só reconhece palavras que existem no vocabulário dele; palavra inventada nunca será ouvida, mas o jeito como ela é ouvida pode ser cadastrado.

## Importar PDF de laudo
- Botão **📄 Importar PDF** na aba Resultados e na tela "Importar texto". O PDF é lido no navegador (pdf.js vendorizado em `/assets/pdfjs`, o mesmo das bulas; `utils/pdfTexto.js`), sem enviar o arquivo, sem IA e sem OCR. PDF escaneado (imagem) dá aviso claro; limite de 15 MB e 30.000 caracteres.
- `utils/resultadosPdf.js` arruma o texto antes do leitor de texto corrido: junta as células da mesma linha pela posição (`linhasDaPagina`), acha "Data da coleta: dd/mm/aaaa" (vira `(dd/mm/aaaa):`), tira cabeçalho/rodapé (paciente, CRM, página…) e **corta as colunas de referência do laboratório** (faixas "12,0 a 16,0", "< 190", "até 5,0", "Valores de referência: …", "Método: …") para não virarem resultado. Depois vale tudo do "Importar texto": prévia editável, comentário não vira resultado, sigla desconhecida = exame livre.
- Limites: só layouts em que exame e resultado estão na mesma linha; a referência do laboratório é ignorada (não vai para o campo "referência do laboratório"; próximo passo possível); laudos com exame e resultado em linhas separadas, ou com várias colunas de datas, podem exigir ajuste na prévia. Teste com laudo fictício (`tests/browser/fixtures/laudo-exemplo.pdf`); laudos reais de laboratórios diferentes ainda não foram vistos.

### Importar PDF: leitor v2 (quatro layouts reais de laudo)
- Testado com 13 laudos reais que o João enviou (só localmente; nada deles está no repositório, os testes usam laudos **fictícios** com a mesma forma). Layouts: (1) blocos "TÍTULO / Data Coleta / RESULTADO: valor unidade / VALOR DE REFERÊNCIA" (título antes ou depois da data), (2) laudo com resultado e referência em linhas separadas e texto com caracteres trocados, (3) tabela por colunas "Exame   resultado unidade   referência" com nome quebrado em várias linhas e "DATA COLETA:" com a data na linha de baixo, (4) tabela com rótulo pontilhado "HEMOGLOBINA....: 13,2 g/dL" e blocos "Resultado: …" com tabela de referência por idade.
- `linhasDaPagina` guarda espaço largo entre células (3 espaços = coluna). `prepararTextoLaudo` devolve `{ texto, data, paciente, modo }`: modo `blocos` (`lerBlocos`) quando há marcas de estrutura (Resultado:, rótulo pontilhado, colunas), senão o modo simples antigo.
- Ignorados de propósito: referência por idade/sexo, "Resultados anteriores" (histórico; nunca importado), notas, rodapé, endereços, CRF/CRM, carimbo de assinatura, linhas com datas ou números longos (protocolo).
- Título "(TGO/AST)" vira a sigla; "V.C.M" vira VCM; "Típicos" some; nome quebrado que termina em sigla (… TSH) usa a sigla; μUI vira microUI.
- **Conferência do nome:** se o nome que consta no PDF (`nomeDoPaciente`) não bate com o paciente escolhido (`mesmoPaciente`), a prévia mostra um aviso. O nome do PDF não é guardado.
- Limites: PDF escaneado (sem OCR); alguns exames de nome desconhecido entram como exame livre ou ficam em "não reconhecidos"; leucograma com "típicos/atípicos" repete "Linfócitos" (conferir na prévia).

### Nomes e sinônimos dos exames (leitor de texto e PDF)
- Por que "não reconhecia": o leitor só achava nome ou sigla **idêntica** à do catálogo (ex.: "Proteína C reativa (PCR)" só respondia a "pcr"). Agora também vale: o nome sem o parêntese, o que está dentro do parêntese e as variações de `data/examesSinonimos.js` (≈ 600 nomes: "transaminase oxalacética", "AST", "gama glutamil transferase", "hormônio tireoestimulante", "glicose em jejum", "creatinofosfoquinase"…). Nome ambíguo não entra (ex.: "neutrófilos" continua = segmentados).
- Palavras de enfeite são ignoradas ("dosagem de", "sérico", "quantitativo", "no sangue").
- Erro de uma letra em nome longo (≥ 7 letras, ex.: "Hemoblobina") é aceito **com aviso** "Nome parecido: li como …" e só quando há um único candidato.
- Leucograma "interno": novos exames Blastos, Promielócitos, Mielócitos, Metamielócitos, Linfócitos atípicos, Células atípicas, Plasmócitos e Neutrófilos totais (só nome/unidade `%|/mm³`, TUSS do hemograma, sem referência). "Linfócitos típicos" = Linfócitos.
- Para ensinar um nome novo: acrescentar em `SINONIMOS` (id do catálogo → lista de nomes sem acento, minúsculos) e rodar `resultadosSinonimos.test.mjs`. Nome que continua desconhecido entra como exame livre com aviso.

### Referência do laboratório lida do PDF/texto
- O importador de PDF agora leva a **referência do laboratório** junto de cada resultado, mas só quando é **um intervalo ou limite claro** ("13,5 a 18,0", "De 135 a 145", "Inferior a 6,0", "> 30") e na mesma unidade do resultado (faixa em /mm³ para um resultado em % não vale). Tabelas por idade ou sexo ("Homem.: …", "Adultos: …", várias linhas) ficam de fora: nunca se escolhe uma linha por palpite.
- Formato interno entre `prepararTextoLaudo` e `lerTextoResultados`: `Exame valor unidade ‹ref= 13,5 a 18,0›` (também funciona no texto digitado). O leitor preenche `refMin`/`refMax`/`refTexto`; "< x" vira só máximo e "> x" só mínimo. Na prévia aparece "ref. do lab.: …"; ao importar, `refFonte` = `laboratorio` (vence a referência interna).
- Testes: `resultadosPdf.test.mjs` (`refDeTexto`, 4 layouts) e e2e.

### Imprimir histórico (tabela exame × data)
- Botão **🖨 Imprimir histórico** em "Evolução". Painel com: intervalo de datas (De/Até com `CampoData`, atalhos 30 dias, 90 dias, último ano, todo o período), exames (busca por nome/grupo, atalhos por grupo, lista paginada com marcar/limpar) e interruptor "Mostrar a referência do laboratório".
- A página (`utils/impressaoResultados.js`, A4 paisagem) tem nome, nascimento, filtro aplicado, uma coluna por coleta (mais antiga → mais recente, com idade na data e ID/laboratório da coleta), exames agrupados por grupo, ↑/↓ informativos, referência mais recente do laboratório e nota "não são conduta". Mais de 9 coletas viram vários blocos de colunas com quebra de página; o cabeçalho se repete. Exame sem resultado no período sai da tabela. Nada é gravado; a janela de impressão só recebe o HTML.
- Testes: `impressaoResultados.test.mjs`; navegador `tests/browser/resultados.e2e.mjs` (passo "imprimir histórico").

### Referência por sexo no PDF
- Quando o laudo traz a referência em linhas por sexo ("Homem: …" / "Mulher: …", também "Masculino/Feminino"), `prepararTextoLaudo(texto, { sexo })` usa a linha do sexo **do paciente escolhido na aba** (cadastro: Masculino/Feminino). Sexo vazio ou "Indeterminado" = sem referência (nunca se escolhe por palpite). Tabelas por idade continuam de fora.

### Imprimir histórico: referência interna do sistema (opcional)
- Interruptor "Mostrar também a referência interna do sistema (a conferir)" no painel de impressão (desligado por padrão). Ligado, os resultados sem referência do laboratório mostram a referência interna (por sexo e idade, de `data/referenciasLab.js`, só linhas já cadastradas), marcada "(interna)" e a nota "a conferir"; os ↑/↓ passam a considerar essa referência também. A referência do laboratório sempre vence. Não muda a tela da aba nem grava nada.

## Pedidos de exames x resultados

Liga os pedidos de laboratório feitos pelo sistema (`user_profiles/{uid}/exames_emitidos`) aos resultados lançados (`coletas`). Nada novo é gravado: a ligação é feita ao ler, por **TUSS** (`data/examesResultadoTuss.js`) ou pelo nome inteiro do exame (`reconhecerExame`); resultado só conta se a data da coleta for igual ou posterior ao dia do pedido. Lógica em `utils/pedidosResultados.js` (testes `pedidosResultados.test.mjs`).
1. Aba Resultados: cartão "Exames solicitados pelo sistema" (3 por página), com ✓ resultado, ⏳ pendente, • sem ligação; botão "Lançar resultados pendentes" abre o formulário já com os exames que faltam.
2. Pedido novo (LabExamModal): ao lado de cada exame escolhido aparece "↺ último: valor em data (há N dias)". Só informa.
3. Importar laudo: a prévia diz "Parece responder ao pedido de dd/mm/aaaa" (pedido com mais exames em comum, emitido até a data da coleta).
Exames de imagem ficam de fora. Exame que não casa por TUSS nem por nome fica "sem ligação" (nunca inventa).

## Conjuntos evidentes (EAS e outros grupos)
Quando 2 ou mais exames seguidos são do mesmo grupo do catálogo (ex.: Urina = EAS, Hemograma), o formulário e a tabela de evolução mostram um cabeçalho azul do conjunto ("▸ Urina (EAS)") e uma barra lateral nos parâmetros. Na tabela o prefixo "Urina:" some debaixo do cabeçalho. Exame sozinho de um grupo (ex.: só TSH) aparece como antes. Só apresentação: nada muda nos dados (`indicesEmConjunto` em `ui/ResultadosView.js`; `grupo` vem de `montarTabela`).

## Importar PDF: conferência do paciente, laboratório e novos nomes
- **Paciente:** o nome do PDF agora é achado também no layout "Nome / Data de Nascimento" (maiúsculas ou misto; antes não era achado e o aviso nunca aparecia). A prévia SEMPRE mostra um quadro: verde (confere), vermelho (diferente; ao importar pede confirmação) ou âmbar (não achei o nome no PDF). O nome do PDF não é guardado.
- **Laboratório** (`laboratorioDoLaudo` em `utils/resultadosPdf.js`): lido do texto quando escrito ("Laboratório X", "Clínica X"...); como o nome costuma ser só a logo (imagem), na falta dele é sugerido pelo site ou e-mail do laudo (marcado "sugestão: confira"); sem nada, a prévia avisa para digitar. Campo "Laboratório" editável na prévia; vai em todas as coletas importadas.
- **Leitor:** "Inferior a 200" / "Superior a 10" / "menor que" / "maior que" viram o sinal < ou >; novo exame ASO/ASLO (antiestreptolisina O, TUSS 40306445); TFG por etnia ("RFG Afro Americanos", "RFG Caucasianos") são dois exames separados, para não se sobrescreverem.

## Importar IMAGEM (foto ou captura de tela, várias páginas)
Botão "📷 Importar imagem(ns)" na tela de importação (vale também "+ Mais páginas": as páginas se acumulam, cada uma com a confiança do OCR e um ✕ para tirar). Leitura por OCR (Tesseract, português) **no navegador**: sem IA generativa e sem enviar a imagem; os arquivos ficam em `public/vendor/tesseract/` (tesseract.js 7 + core LSTM 7.0 + dados `por` "best_int", Apache-2.0, ~15 MB; o cache do dado de idioma é de 30 dias em `firebase.json`). O leitor é carregado só quando se usa o botão e é liberado ao sair da tela.
- `utils/ocrImagem.js`: prepara a imagem (cinza, contraste esticado, ampliação até 2,2x, lado maior ~3400 px; `createImageBitmap` respeita a rotação do celular), roda o OCR em modo "bloco uniforme" e monta linhas com colunas (vão grande entre palavras = 3 espaços, como no PDF); corrige letras que parecem dígitos só dentro de números (`1O,5` → 10,5; `uUul/mML` → µUI/mL) e rótulos pontilhados lidos como lixo (`V.C.Micccc` → VCM, HCM, CHCM, RDW).
- O texto das páginas segue o MESMO caminho do PDF (`prepararTextoLaudo`): conferência do paciente, laboratório, referência do laboratório, data da coleta, prévia editável. O aviso diz que o OCR erra mais que o PDF; página com confiança < 70% é apontada. O PDF escaneado (sem texto) agora orienta a usar "Importar imagem".
- Troca de página (`‹pág›`): o rótulo de um exame nunca continua na página seguinte; o nome do paciente no fim da linha ("Paciente: NOME") agora é achado.
- Testado com os 13 laudos reais do João rasterizados só no ambiente de teste (nada copiado): o texto sai quase igual ao do PDF em fonte nítida; fotos de celular tortas ou com sombra são o ponto fraco. Teste com fotos reais de celular ainda pendente. Testes: `utils/ocrImagem.test.mjs`, e2e `tests/browser/resultados.e2e.mjs` (2 páginas fictícias em `tests/browser/fixtures/laudo-exemplo-pag*.png`).
