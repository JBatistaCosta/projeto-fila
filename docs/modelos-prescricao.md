# Modelos de prescrição estruturados por medicação (piloto, dezembro/2026)

**Objetivo (pedido do João):** ter, para cada medicação, modelos de prescrição prontos no formato da caixa de blocos (dose, via, a cada, durante, momento, condição, observação), para o médico escolher em vez de montar do zero.

## O que já existe neste piloto
- **249 modelos** (lote 4 em `data/modelosLinhasAdulto4.js`) em `public/src/data/modelosPrescricao.js` (lotes 1 e 2 à mão; lote 3 em linhas compactas em `data/modelosLinhasAdulto.js`, lidas por `utils/modelosLinhas.js`). Todos `status: 'a_conferir'`; só o João marca "revisado".
- Cada modelo guarda a `posology` no mesmo formato da caixa de blocos (ver `docs/modulo-receitas-medicas.md`, seção 6). O texto da receita **não é digitado**: é gerado por `composePosology`. Exemplo: "Tomar 1 cápsula por via oral, de 8/8 horas, por 7 dias." (amoxicilina 500 mg).
- `public/src/utils/modelosPrescricao.js`: `modelosDoAtivo(slug, publico)`, `montarItem(modelo, nome)` (devolve o item da receita já com `usage`, `total` sugerido e `posology` em sincronia) e `conferirModelo`.
- Pediatria usa a fórmula do Σ (`ml_conc`: mg/kg por dose ÷ concentração, em mL, arredondando para baixo, com teto em mg); só calcula com o peso do paciente preenchido.
- Teste: `node --test public/src/utils/modelosPrescricao.test.mjs` (todo modelo é válido, ids únicos, texto gerado, e a dose adulta por dia não passa da tabela de dose máxima).

## Limites honestos
- As posologias são as **usuais de bula/RENAME**, escritas sem copiar o trecho da bula (`trecho: null`; `fonte` genérica). Antes de "revisado", conferir cada uma com a bula da Anvisa ou o Formulário Terapêutico Nacional e preencher `fonte` e `trecho`.
- A dose em "1 comprimido" só vale para a **apresentação indicada** (`apresentacao`); outra concentração exige outro modelo.
- Não há ajuste para rim, fígado, idoso ou gestação: o campo `alerta` só lembra. É apoio, não conduta.

## Próximos passos (aguardam o "sim" do João sobre o estilo)
1. Ligar na tela: ao escolher o medicamento na receita, botão "Modelos" com os modelos do ativo (usa `montarItem`); depois, mesma lista no módulo do médico.
2. Escala: gerar os modelos dos ativos mais prescritos do `active_catalog` (lotes de ~50, por classe), sempre "a conferir".
3. Decidir escopo: receita comum x hospitalar, adulto x pediatria x idoso, uma ou várias indicações por ativo.

## Ordem de escala (decisão de 01/12/2026: receita comum, adulto + pediatria)
- Prioridade pelo número de perfis do ativo no catálogo (`ativos/simulacao-ativos.csv`).
- **Ficam de fora, até o João decidir:** psicotrópicos e controlados (zolpidem, clonazepam, alprazolam, diazepam, tramadol, metilfenidato, lisdexanfetamina), antipsicóticos e antidepressivos, antiepilépticos, anticoagulantes (rivaroxabana, apixabana, enoxaparina), oncológicos, biológicos e hormônios (levotiroxina), porque a dose é individual e depende do diagnóstico.
- Pediatria só entra com dose por peso bem definida e concentração de frasco explícita.

**Atualização (lote 3, 01/12/2026, a pedido do João: incluir todos):** psicotrópicos, controlados, antipsicóticos, antiepilépticos, anticoagulantes e semelhantes entraram com a dose inicial usual e o alerta de receita. Continuam sem modelo, por não terem posologia fixa (dose por peso ou superfície corporal, protocolo ou medicamento hospitalar): oncológicos (paclitaxel, docetaxel, oxaliplatina, irinotecano, gencitabina, temozolomida, lenalidomida, imatinibe...), biológicos (adalimumabe), terapia gênica, insulinas, anestésicos e soluções (propofol, lidocaína, água para injetáveis, glicose). Esses vão num lote próprio com "dose por peso/m²" quando o João decidir.
Formato em linhas: ver o cabeçalho de `utils/modelosLinhas.js`.

## Aba "Modelos de prescrição" no Super Admin (01/12/2026)
Super Admin › Segurança › **Modelos de prescrição** (`ui/RevisaoModelosPage.js`, lógica em `utils/revisaoModelos.js`, serviço `services/revisaoModelosService.js`). Cada modelo tem `lote` (1 e 2 à mão; 3 em diante em linhas compactas). A tela filtra por lote, estado (a conferir, desatualizado, revisado), público (adulto/pediatria) e busca; mostra a receita gerada e o alerta de cada modelo; paginada de 10 em 10. Para revisar em lote: **selecionar esta página** ou **todos do filtro**, preencher nome do revisor, data e observação e **Marcar selecionados como revisados** (ou **Voltar a "a conferir"**).
- Documento `modelos_prescricao_revisao/{idModelo}` = `{ revisado, revisor, data, obs, impressao, lote, uid, quando_ms }`. A `impressao` é a impressão digital do conteúdo do modelo: se dose, via, título, alerta etc. mudarem, o estado vira **desatualizado** e precisa ser revisado de novo. Regra no `firestore.rules` (bloco 10e1e): leitura logado, escrita só Super Admin. **Publicar hosting + regras.**
- Por enquanto a revisão **não muda nada para o médico** (os modelos ainda não estão ligados à receita).
- Novo lote: acrescentar linhas em `data/modelosLinhas*.js` com o `lote` seguinte (em `data/modelosPrescricao.js`) e rodar os testes.
- Testes: `node --test public/src/utils/modelosPrescricao.test.mjs public/src/utils/revisaoModelos.test.mjs`; navegador: `node tests/browser/revisaoModelos.e2e.mjs`.

## Travas de segurança da dose e exportação para FHIR (01/12/2026)
- **Quantidade escrita com segurança** (`qtyTexto` em `utils/posology.js`, regra do NHS Dose Syntax): zero à esquerda obrigatório (".5" → "0,5"), zero à direita proibido ("5,0" → "5"; "0,50" → "0,5"), vírgula decimal. Vale para todo texto gerado por `composePosology` (receita, modelos). Fórmulas (`${...}`) não mudam.
- **Ainda não feito, aguarda decisão do João:** escrever "unidades" no lugar de "UI" e "microgramas" no lugar de "mcg" no texto impresso (o NHS faz isso; muda o que já se imprime hoje).
- **Exportação para HL7 FHIR R4** (`utils/fhirDosage.js`, teste `fhirDosage.test.mjs`): `posologiaParaFhir(posology, texto, sequence)` gera um `dosageInstruction` (via em SNOMED CT, `timing.repeat` com frequência/período/`boundsDuration`/`when`, `doseAndRate.doseQuantity` em UCUM, `asNeededCodeableConcept`, `additionalInstruction`); `itemParaMedicationRequest(item)` monta um `MedicationRequest` rascunho. Dose por fórmula (peso) não vira `doseQuantity` (sem valor fixo). Códigos SNOMED/UCUM **a conferir**. Só gera dados; nada é enviado. Ainda sem fases (`sequence` > 1), diluente e velocidade de infusão (hospitalar).

## Barra de comando (digitação rápida da posologia, 01/12/2026)
**Barra extra** na receita comum (decisão do João: não substitui os blocos; no futuro pode ser unificada). Fica acima de "Posologia em blocos" (`#cmd-host` em `PrescriptionView`, `ui/BarraComando.js`, ligada em `PrescriptionModal`). O médico digita, por exemplo, `1cp vo 8/8h 7d`, `5ml vo 6/6h ?febre` ou `½cp vo 12/12h apos uc #tomar_com_agua`; a barra mostra **chips por tipo** (dose, via, a cada, durante, momento, condição, observação), a **frase pronta ao vivo** e o que não entendeu (chip vermelho). **Aplicar** ou Enter preenche a caixa de blocos e gera o texto (pede confirmação se o texto já era diferente, como o "Refazer texto"). Nada é aplicado enquanto houver palavra não entendida ou falta de dose, via ou frequência.
- Leitor: `utils/comandoPosologia.js` (`parseComando`). Aceita ordem livre, apelidos (vo/po, ev/iv, cp/comp, gts, q8h, `8/8h`, `2x`, `3x/dia`, `1x/sem`, `sos`, `du`, `7d`/`2s`/`1m`/"por 7 dias", `uc`, `apos`/`pc`, `antes`/`ac`, `jejum`, `hs`, `manha`, `noite`, `?febre`, "se dor", `#nota`). Reaproveita `parseFrequencyInput` e `parseDurationInput`. Só o trecho da **posologia**; o medicamento continua sendo escolhido na busca.
- Testes: `node --test public/src/utils/comandoPosologia.test.mjs`; navegador: `node tests/browser/barraComando.e2e.mjs` (e `posologyBlocks.e2e.mjs` continua passando). Precisa publicar só o **hosting**.

## Fases em sequência: desmame, ataque e manutenção (01/12/2026, 1ª parte do pedido de pausas/retornos/dias específicos)
Na **barra de comando**, separe as fases com `>` (ou "depois", "em seguida"): `4cp vo 24h 5d > 2cp 5d > 1cp 5d`. As fases seguintes **herdam via, frequência e momento** da anterior quando não os repetem. A barra mostra os chips de cada fase e a frase completa: "Tomar 4 comprimidos por via oral, de 24/24 horas, por 5 dias. Em seguida, tomar 2 comprimidos ... Em seguida, tomar 1 comprimido ...". Toda fase que não é a última **precisa de duração** (senão a próxima não tem quando começar).
- Ao aplicar, a caixa de blocos mostra a **1ª fase**; o texto (editável) e o **Total** (soma das fases, quando todas são contáveis na mesma unidade) vêm de todas as fases. O item guarda `fases` (uma posologia por fase) **só enquanto o texto não for editado à mão**; o texto impresso continua sendo o campo de posologia.
- Código: `utils/fasesPosologia.js` (`parseFases`, `fraseFases`, `totalFases`), `parseComando(texto, base)` (herança), `fasesParaFhir` em `utils/fhirDosage.js` (um `dosageInstruction` por fase, `sequence` 1, 2, 3). Testes: `node --test public/src/utils/fasesPosologia.test.mjs`; navegador `tests/browser/barraComando.e2e.mjs`.
- **Pausa** (pedido do João): uma fase de **dose zero** é pausa: `0cp 6d` ou `pausa 6d` (também `pausar`, `suspender`). Texto: "Em seguida, não tomar por 6 dias (pausa)."; a fase seguinte herda via e frequência da fase **anterior à pausa** (ex.: `1cp vo 24h 5d > 0cp 6d > 1cp 5d`). A pausa precisa de duração, não pode ser a primeira nem a última fase e não entra no Total. No FHIR sai como `dosageInstruction` com dose 0.
- **Limites desta 1ª parte:** ao reabrir um item para editar, as fases não voltam à barra (o texto sim); não há ainda ciclos (N dias com, M sem) nem dias do mês. Ficam para as próximas partes.

## Início do medicamento: em uma data, daqui a N dias ou depois de outro item (01/12/2026)
Pedido do João: iniciar vitaminas (ácido fólico, B12, ferro) em momentos diferentes; desmame de um psicotrópico, período "limpo" e só então o medicamento B. Na **barra de comando**, `@` define o início do item, e o sistema **calcula a data e escreve a frase** no fim do texto da posologia:
- `@15/12` ou `@15/12/2026`: "Iniciar em 15/12/2026." (sem ano = próxima ocorrência; data passada com ano dá erro).
- `@+30d` (também `s` e `m`): "Iniciar em 31/12/2026 (30 dias após a receita)." A data base é o dia em que o item é montado.
- `@apos:prednisona+7d`: "Iniciar em 18/12/2026 (7 dias após o fim de Prednisona 20 mg)." O item é achado **pelo nome** (parte do nome, sem acento); o fim = início do item A (ou hoje) + duração dele (soma das fases, inclusive pausas). Erros avisados: item não achado, mais de um item com o nome, item sem duração (contínuo).
- **Pausa no início** também vale (`0cp 30d > 1cp vo 24h 30d`): é espera.
- O item guarda `inicio` ({ tipo, ..., data }) e `inicio_data` (AAAA-MM-DD), só enquanto a frase do início continua no texto; o texto impresso é o campo de posologia. A data é apoio: o médico confere antes de imprimir. Se a receita for reimpressa depois, a data escrita não muda.
- Código: `utils/inicioItem.js` (`parseInicio`, `calcularInicio`, `duracaoDiasItem`), integração em `fasesPosologia.js`, `ui/BarraComando.js` e `PrescriptionModal`. Testes: `node --test public/src/utils/inicioItem.test.mjs`; navegador `tests/browser/barraComando.e2e.mjs`.
- **Limites:** cálculo em dias corridos (mês = 30 dias); mudar a duração do item A depois **não** recalcula a data do item B já adicionado (apagar e refazer o B); ainda sem "ciclos" nem "dias do mês".

## Ciclos e dias do mês (01/12/2026)
Dois modificadores na barra de comando, em `utils/cicloDiasMes.js` (ligados em `fasesPosologia.js`):
- **`ciclo:21/7x6`**: 21 dias tomando, 7 de pausa, repetido 6 vezes. A duração é a dos dias "com" (não digite outra). Texto: "…por 21 dias. Em seguida, pausar por 7 dias e repetir o ciclo, num total de 6 ciclos." Total = total de um ciclo × 6. Dias do tratamento = (21+7)×6 − 7 (a última pausa não conta; usado em `@apos:`).
- **`dias:1,15`** + duração (ex.: `6m`): "…nos dias 1 e 15 de cada mês, por 6 meses." Total = dose × dias × meses (mês = 30 dias).
- Não combinam entre si, nem com várias fases, nem com duração digitada no ciclo; a barra mostra o erro e não deixa aplicar.
- O item guarda `ciclo` / `dias_mes` só enquanto o texto da posologia continua igual ao gerado. Limite: ao reabrir o item para editar, a barra não restaura o ciclo. Tudo "a conferir" pelo médico.
- Testes: `node --test public/src/utils/cicloDiasMes.test.mjs`.

## Doses em horários diferentes no mesmo dia (04/12/2026, pedido: insulina)
Na barra de comando, `utils/dosesPorHorario.js` (ligado em `fasesPosologia.js`): `6ui sc manhã + 14ui noite uc` (separe as doses com `+` ou vírgula antes da próxima dose) ou `8ui sc almoço e jantar 30d` (mesma dose em vários horários). Horários: café, manhã, almoço, tarde, jantar, noite, hs. Texto: "Aplicar 6 UI pela manhã e 14 UI à noite, por via subcutânea, todos os dias, por 30 dias."
- Diferente das fases (uma depois da outra): aqui as doses são todo dia. Não combina com ciclo, dias do mês nem fases; não digite frequência; duração obrigatória.
- Cada dose precisa do horário; o item guarda `horarios` (lista) só enquanto o texto continua igual; os blocos mostram a 1ª dose. Total não é calculado (UI/mg/mL: o médico preenche). Não exporta para FHIR ainda (só a 1ª dose). Tudo "a conferir".
- Testes: `node --test public/src/utils/dosesPorHorario.test.mjs`.

## Texto livre entre chaves (04/12/2026)
Palavras compostas na barra de comando: `{texto}` = observação; `?{dor ou febre}` ou `se {dor ou febre}` = condição (vira "se dor ou febre"); `momento{após o almoço}` = momento da dose. O conteúdo fica como digitado (maiúsculas, vírgulas, `>`, `+`) e é protegido da leitura por `protegerChaves` (`comandoPosologia.js`). Chave sem fechar aparece como "não entendi". Em doses por horário, observação entra no fim do texto; condição dá erro.

## Horário de relógio e antes/depois de refeição (04/12/2026)
`utils/horariosTexto.js`: `às 8h`, `às 8h30`, `08:00` (relógio exige "às" ou ":"; `8h` sozinho continua "de 8 em 8 horas") e `antes café`, `apos almoço`, `antes 30min jantar`. Vale em dose única (vira o momento: "…, às 8h, …", "…, após o almoço, …") e nas doses por horário (`6ui sc antes café + 14ui sc antes jantar uc`; `8ui sc 08:00, 20:00 uc`). Na mesma dose em vários horários, repita antes/após ("antes almoço e antes jantar"). Sem cálculo: é só texto; o médico confere.

## Lista de partes no editor estruturado (04/12/2026)
Quando a barra de comando aplica algo composto (fases, ciclo, dias do mês, doses por horário), aparece abaixo dela a **lista de partes** (`ui/PartesPosologia.js`, lógica em `utils/partesPosologia.js`). Cada linha tem "Editar nos blocos": a parte vai para os blocos; mexendo neles e clicando "Salvar parte", o texto e o total do item inteiro são refeitos (fases: `fraseFases`; ciclo e dias do mês: base editada; horários: `fraseHorarios`, via e duração valem para todas as doses; observações e a frase do início são mantidas). "Cancelar" volta os blocos para a 1ª parte.
- A lista só aparece enquanto o texto da posologia continua igual ao gerado; se você editar o texto à mão, o item passa a valer pelo texto e a lista some.
- Ao reabrir um item para editar, a lista volta (o item guarda `fases`, `ciclo`, `dias_mes`, `horarios` {doses, rota, duracao, notas}, `inicio`, `inicio_data`, `inicio_texto`). Itens salvos antes de 04/12 podem não ter o texto do início: nesse caso o início deixa de acompanhar o texto.
- "Refazer texto" com item composto avisa que as outras partes serão perdidas e, se confirmado, limpa a lista.
- O total só é trocado se o campo Total estiver vazio; senão aparece um aviso com o valor sugerido.
- Testes: `node --test public/src/utils/partesPosologia.test.mjs`; navegador `tests/browser/partesPosologia.e2e.mjs`. A ligação na janela da receita (`PrescriptionModal.js`) não tem teste de navegador: **testar na tela real**. FHIR exporta todas as partes (ver abaixo).

## FHIR com todas as partes (04/12/2026)
`itemParaMedicationRequest(item)` (`utils/fhirDosage.js`) agora entende o item composto: **fases** = um `dosageInstruction` por fase com `sequence` 1, 2, 3 (a pausa vira instrução só com texto e duração, sem dose); **doses por horário** = uma instrução por dose, sem `sequence`, cada uma com `timing.repeat.when` (MORN, NIGHT, HS) ou o horário no texto; **ciclo** e **dias do mês** = uma instrução com a regra em `additionalInstruction` (o FHIR R4 não tem campo próprio; em dias do mês a frequência diária é removida); **início** (`inicio_data`) = `timing.event` da 1ª instrução. Tudo a conferir; o texto impresso (`text`) é a referência. A função ainda não é chamada por nenhum botão: é só o conversor.

## Estruturar texto: interpretador da posologia por extenso (04/12/2026)
Botão **Estruturar texto** (ao lado de "Refazer texto"): lê o texto do campo de posologia ("Tomar 1 comprimido por via oral de 8 em 8 horas por 7 dias, após as refeições, se dor ou febre") e leva a linha equivalente para a barra de digitação rápida. Nada é aplicado sozinho: o médico confere os chips e a frase e clica em Aplicar (que ainda pergunta antes de substituir o texto).
- `utils/interpretaPosologia.js` (`interpretarPosologia`): só regras de texto, sem IA. Entende verbos (tomar, aplicar, usar…), "por via oral/subcutânea…", olho/ouvido/narina/pele, "de 8 em 8 horas", "a cada 12 horas", "2 vezes ao dia", "1 vez por semana", "por 7 dias", "uso contínuo", "dose única", "após/antes das refeições", "em jejum", "pela manhã", "ao deitar", "se dor ou febre" (vira texto livre), "meio comprimido", fases ("depois", "em seguida") e doses por horário ("10 UI pela manhã e 6 UI à noite").
- O que não é entendido continua na linha e a barra mostra "Não entendi"; falta de frequência ou via também é avisada (não se adivinha, ex.: "pela manhã" sozinho não vira "1 vez ao dia").
- Ainda não ligado à importação PEC/Memed nem aos modelos antigos (próximo passo: pré-visualização em lote).
- Cobertura por tipo de prescrição: docs/formas-de-prescrever.md (catálogo de 121 formas, com fontes ISMP/NHS).
- Testes: `node --test public/src/utils/interpretaPosologia.test.mjs`. A ligação do botão em `PrescriptionModal.js` precisa ser testada na tela real.

## Dose por peso/m², colheres, infusão e padrões (04/12/2026)
Decisões do João: (1) **manhã, noite e ao deitar** sozinhos valem 1 vez ao dia; (2) unidades **colher de chá** (5 mL) e **colher de sopa** (15 mL): o texto mostra o mL entre parênteses (`1 colher de sopa (15 mL)`), conversão a conferir; (3) dose por peso ligada à fórmula Σ; (4) tópico sem dose vira só "Aplicar por via tópica…"; (5) parâmetros e limites seguem como texto livre `{...}`.
- Na barra: `15mg/kg 6/6h`, `0,5ml/kg`, `2gotas/kg`, `75mg/m2` (novo modelo `mgm2_dose`, usa a superfície corporal `sc`) e `50mg/kg/dia 8/8h` (divide pelas doses do dia; sem frequência dá erro). A tela mostra "(calculado com o peso/superfície do paciente)"; a conta é feita ao adicionar o item, com o peso do paciente.
- Infusão: unidades `mL/h`, `mg/h`, `mcg/kg/min` (`ehUnidadeInfusao`), sem frequência; a frase termina com "Em infusão contínua."
- Interpretador (Estruturar texto) entende colher, mg/kg(/dia), mg/m², "dividido em N doses", mL/h, mcg/kg/min; "diluído em N mL de …" e "infundir em N minutos" viram texto livre `{...}`.
- Doses em horários diferentes (`+`) com várias fases (`>`) agora dão erro (antes a parte `+` poderia sumir em silêncio).
- Testes: `dosePorPeso.test.mjs`.
- Mais medidas caseiras (pedido do João, 04/12/2026; mL **a conferir**): colher de sobremesa (10 mL, `csobr`), xícara de chá (240 mL, `xcha`), xícara de café (50 mL, `xcafe`), copo (200 mL, `copo`). O texto mostra o mL entre parênteses.
- Botão (?) da barra abre o manual dos códigos num painel à direita (`ui/ManualBarraComando.js`); ao criar código novo, atualizar o manual.

## Colírio, solução otológica, pomada: local e quantidade (05/12/2026)
Pedido do João: "1 gota em cada olho", "4 gotas na orelha esquerda", "5 gotas em orelha afetada", "fina camada em região afetada", "1 cm de pomada no saco conjuntival do olho direito".
- Novas unidades: **cm de pomada** (`1cm`) e **fina camada** (`camada`; "1 fina camada" lê-se "fina camada", sem número). Com elas o verbo é sempre "Aplicar" (mesmo na via oftálmica, que usa "Instilar" para gotas).
- **Local de aplicação** vira observação: na barra, tokens por extenso `cadaolho`, `ambosolhos`, `olhodir`, `olhoesq`, `olhoafetado`, `cadaouvido`, `ambosouvidos`, `ouvidodir`, `ouvidoesq`, `ouvidoafetado`, `orelhaafetada`, `regiaoafetada`, `saco`. Siglas OD/OE/AD/AE **não** são aceitas (ISMP: confundem); ficam marcadas como não entendidas. Outro local: `{texto livre}`.
- "Estruturar texto" entende "em cada olho", "em ambos os olhos", "olho/ouvido/orelha direito/esquerdo/afetado", "saco conjuntival (do olho X)", "região/área/local afetada", "fina camada (de pomada/creme)" e "N cm de pomada". Antes, "em cada olho" e "camada fina" sumiam em silêncio; agora aparecem na frase.
- O texto de ouvido/olho direito/esquerdo agora sai como "No ouvido esquerdo." (antes "Ouvido esquerdo.").
- Testes: `dosePorPeso.test.mjs`. Manual (?) atualizado.

## Exportar resultado
Na página Modelos de prescrição, o botão "⬇ Exportar resultado (N)" baixa um arquivo Markdown com todos os modelos do filtro atual (todas as páginas), agrupados por medicação: título, lote, público, apresentação, indicação, receita gerada, alerta, fonte, situação (a conferir, desatualizado ou revisado) e, se houver, revisor e data. Serve para o revisor compartilhar a lista (`exportarModelosMarkdown` em `utils/revisaoModelos.js`).

## "1 vez ao dia" e "dose única" (dezembro/2026)
Na exportação de 249 modelos, 133 diziam "de 24/24 horas" para uma vez ao dia e os de "Dose única" diziam "de 24/24 horas, por 1 dia". Agora (`frequenciaNatural` em `data/modelosPrescricao.js`): intervalo de 24 h vira "1 vez ao dia" e modelo com título "Dose única" vira "em dose única", sem duração. Nenhum modelo estava revisado, então nenhuma revisão ficou desatualizada.

## Pediatria em gotas (dez/2026)
Só as soluções que são GOTAS (paracetamol 200 mg/mL, ibuprofeno 50 mg/mL, dipirona 500 mg/mL) passam a dar a dose em **gotas inteiras, arredondadas para baixo**, pelo novo modelo de fórmula `gotas_conc` (`utils/doseFormulas.js`: `min(X*peso, MAX)/mg_por_gota`). O mg por gota vem sempre da bula, nunca se presume gotas/mL (varia de 10 a 39 por produto): paracetamol 13,3 mg/gota (Tylenol Gotas); dipirona 25 mg/gota, 1 mL = 20 gotas (Novalgina Gotas); ibuprofeno 5 mg/gota **deduzido** dos limites do Alivium Gotas 50 mg/mL ("40 gotas = 200 mg"; a bula não escreve a equivalência) — conferir. O limite por dose do ibuprofeno passou de 400 para 200 mg (40 gotas), o da bula para menores de 12 anos. Suspensões (amoxicilina, azitromicina, cefalexina) continuam em mL. Cada modelo guarda `fonte` e `trecho` da bula; tudo "a conferir".
