# Módulo de Receitas Médicas (Atendimento Ambulatorial)

Documentação do fluxo pelo qual o médico insere **medicações e posologias** na receita.
Serve de base para melhorias e alterações. Levantamento feito por leitura de código (sem execução).

## 1. Arquivos envolvidos

| Arquivo | Papel |
|---|---|
| `public/src/ui/PrescriptionModal.js` | Controlador do modal: busca, adição de itens, protocolos, rascunho, impressão |
| `public/src/ui/PrescriptionView.js` | HTML do modal (`getModalHTML`), lista (`getListHTML`) e impressão (`getPrintHTML`) |
| `public/src/services/medicationSearchService.js` | Busca multi-fonte e favoritos pessoais |
| `public/src/services/prescriptionService.js` | CRUD do catálogo `medications`, uso e modelos legados |
| `public/src/services/FormulaEngine.js` | Resolve fórmulas `${...}` |
| `public/src/services/formulaNormalizer.js` | Normaliza vírgula decimal (testes: `node --test public/src/services/formulaNormalizer.test.mjs`) |
| `public/src/ui/MedicationManager.js` | Gerência do catálogo local de medicamentos |
| `public/src/modules/prescriptionModule.js` | Selos (badges) de item e de fonte |
| `public/src/ui/HospitalPrescriptionModal.js` | Fluxo hospitalar (separado, fora deste documento) |

## 2. Campos da tela (IDs)

| ID | Conteúdo |
|---|---|
| `input-med-name` | Nome do medicamento (busca) |
| `input-med-special` | Hidden: `true` se não padronizado (pedido especial) |
| `input-med-qty` / `input-med-unit` | Quantidade total e unidade |
| `input-med-usage` | Posologia (textarea livre, monoespaçado) |
| `btn-add-med` / `btn-add-obs` | Adicionar medicamento / observação |
| `presc-weight`, `presc-dob`, ... | Dados do paciente (peso e nascimento alimentam as fórmulas) |
| `preview-usage` / `preview-total` | Prévia do resultado das fórmulas |

## 3. Escolha do medicamento

- A busca dispara após **3 letras** (ou **6 dígitos** para EAN/ANVISA), com *debounce* de 600 ms.
- Fontes (ligáveis por botões; preferência salva em `localStorage` → `presc_search_sources`):

| Ordem | Fonte (`source`) | Origem no Firestore |
|---|---|---|
| 1 | `personal` (favoritos) | `user_profiles/{uid}/medication_favorites` |
| 2 | ~~Posologia só em texto livre~~ **Corrigido (entrada opcional)**: caixa de blocos coloridos (dose, via, a cada, durante, condição, momento, observação) com arrastar e soltar, atalhos em cada bloco e Σ para dose por fórmula; o texto e o total são gerados sozinhos; `utils/posology.js` gera o texto, valida e sugere o total; o item guarda `posology` | `PrescriptionModal`, `PrescriptionView` | O texto livre continua sendo o que se imprime. `posology.in_sync` indica se o texto ainda corresponde à estrutura (falso se editado à mão ou vindo de protocolo). Modelos/protocolos antigos e itens sem a estrutura seguem como antes (`posology: null`). Ainda sem verificação clínica (problema 1) |
| 3 | `regular` / `institutional` | `institutions/{id}/standardized_medications` |
| 4 | `global` | catálogo versionado (`getActiveCatalogRef`), via `search_terms`, EAN ou ANVISA |

- Limites por fonte: pessoal 10, institucional 10, global 15.
- Classificação regular x institucional (`medicationSearchService.js`): considera
  "personalizado" se o doc tem `brandName` ou `usageCount`, ou não tem `trade_name`.
- Ao selecionar: o campo vira `Nome + Concentração + Forma`; aparece um cartão com classe
  terapêutica, tarja e tipo de receita; a unidade é inferida (`inferPrescUnit`); se for favorito
  com `custom_posology` e a posologia estiver vazia, ela é preenchida; item não padronizado é
  marcado como pedido especial.
- Sem resultado: botão "Usar texto digitado (Livre)". Há também um modo texto livre que desliga a busca.
- Favoritar (☆) abre `window.prompt` pedindo posologia pessoal opcional.

## 4. Posologia

- Texto livre em `input-med-usage`.
- **Protocolos do medicamento** (`selectedMedication.protocols`): dropdown ao selecionar ou clicar no
  campo. Cada protocolo tem `text`, `label`, `qty`/`unit`/`total`, `count`. Escolher preenche posologia
  e total e incrementa o contador no Firestore (`incrementProtocolUsage`). Sem protocolos, usa
  `usage` e `volume` do cadastro.
- **Marcador (•)**: insere `• ` para listas.
- **Fórmulas** `${...}`, ex.: `${teto(peso)}`. Há prévia ao vivo e auto-fechamento de `(`.
  Detalhes do motor na seção 4.1.

### 4.1 Motor de fórmulas (`public/src/services/FormulaEngine.js`)

- Baseado em **math.js 14** (CDN jsdelivr, `math.evaluate`). Instância única: `formulaEngine`.
- `parseText(texto, contexto)`: substitui cada `${expr}` do texto pelo resultado de `evaluate(expr, contexto)`.
- `evaluate(formula, contexto)`:
  1. troca vírgula decimal por ponto via `normalizeDecimalCommas` (`formulaNormalizer.js`), preservando a vírgula de argumentos (ver problema 9);
  2. avalia com `{ ...funçõesBase, ...contexto }`;
  3. número → formatado em pt-BR (máx. 2 casas, sem zeros à direita, **sem separador de milhar**);
     `NaN`/infinito → `"Erro"`; exceção → `"[Erro]"`; resultado não numérico (texto, booleano) volta como está.
- Outras funções do motor: `previewWithFictitious(formula, peso=70)` (testa com paciente fictício: 30 anos / 360 meses)
  e `formatWithMemory(formula, contexto)` (retorna resultado + memória de cálculo, ex.: `72 * 10 = 720`).

**Funções (`baseScope`)**

| Função | Equivale a | Observação |
|---|---|---|
| `teto(x)` | `ceil` | arredonda para cima |
| `piso(x)` | `floor` | arredonda para baixo |
| `arredondar(x[, casas])` | `round` | |
| `min(...)`, `max(...)` | `min`, `max` | |
| `raiz(x)` | `sqrt` |  |
| `ln(x)` | log natural |  |
| `log(x)` | log base 10 | (cuidado: `log` aqui é base 10) |
| `div(a, b)` | `a / b` | retorna 0 se `b === 0` |
| `se(cond, a, b)` | `cond ? a : b` | os dois ramos são calculados (não é preguiçoso) |

Como o escopo é o `math.evaluate` completo, **todas as demais funções e operadores do math.js** também funcionam
(`abs`, `pow`, `^`, comparações, etc.), mesmo sem estarem documentados.

**Variáveis do paciente (contexto)**

| Origem | Variáveis fornecidas |
|---|---|
| `prepareContext` (adicionar item, aplicar protocolo) | `peso`, `weight`, `anos`, `years`, `meses`, `months` |
| Prévia no modal (`enableFormulaPreview`) | igual a `prepareContext` (via `resolveFormulas`) |
| Teste do Diretor (`templates_manager.js`) | igual a `prepareContext`, via `buildPatientContext`; peso e idade fictícios editáveis |

**Guia de ajuda** (`public/src/ui/FormulaHelp.js`): lista todas as variáveis (com sinônimos) e funções acima, a regra de
vírgula/ponto e exemplos (gotas por kg, dose com teto, faixa de idade, casas decimais).

**Quem usa o motor**

| Arquivo | Uso |
|---|---|
| `PrescriptionModal.js` | prévia, adicionar item, aplicar protocolo |
| `templates_manager.js` (`_previewFormula`) | teste de fórmula do Diretor: peso e idade fictícios (padrão 70 kg / 30 anos), resultado e memória de cálculo, com texto escapado |
| `DoctorTemplateEngine.js` (l.97, l.137) | avalia expressões dentro dos modelos de documentos do médico |

## 5. Quantidade total

`composeTotalString(qty, unit)` junta os dois campos e pluraliza (ex.: "2 comprimidos").
`parseTotalString` faz o caminho inverso (usado ao editar item e ao carregar protocolos). Estas funções e `inferPrescUnit`
ficam em `public/src/utils/prescUnits.js` (testes: `node --test public/src/utils/prescUnits.test.mjs`).
Unidades em `PRESC_UNITS`: embalagem, comprimido, cápsula, ampola, frasco-ampola, frasco, bisnaga,
sachê, seringa, adesivo, supositório, mL, g. O campo de quantidade também aceita fórmula.

## 6. Adicionar à receita (`handleAddMedication`)

1. Exige nome e posologia (senão `Toast.error`).
2. Avisa (sem bloquear) se o nome já está na receita.
3. Sem `selectedMedication` e com nome igual ao do catálogo local → `incrementMedicationUsage`.
4. Resolve fórmulas com `prepareContext(peso, nascimento)`; erro na fórmula da posologia aborta.
5. Grava o item:

```js
{
  name,
  usage,          // posologia já calculada
  originalUsage,  // texto com a fórmula
  total,          // ex.: "2 comprimidos"
  originalTotal,
  is_special_request, // pedido especial (não padronizado)
  posology,           // posologia estruturada ou null (ver abaixo)
  isObs: false
}
```

**Posologia estruturada** (opcional, `utils/posology.js`):

```js
posology: {
  dose:      { qty: '1', unit: 'comprimido' },        // qtd pode ser fórmula; guardada já calculada
  route:     'oral',                                  // oral, sublingual, intramuscular, intravenosa, subcutanea, topica...
  frequency: { kind: 'interval', value: '8' },        // interval | daily | days | weekly | weekdays | prn | once
  duration:  { value: '7', unit: 'dias' },            // dias | semanas | meses | continuo
  in_sync:   true                                     // o texto `usage` ainda é o gerado a partir desta estrutura
}
```

**Caixa de blocos** — `PrescriptionView` (frame `#pb-host`) + `ui/PosologyBlocks.js` (comportamento, sem Firebase) + `ui/MatrixPicker.js`
(matriz da unidade do Total). Substitui o antigo painel de botões (`PosologyPanel.js`).

- **Paleta** (`+ Dose`, `+ Via`, `+ A cada`, `+ Durante`, `+ Condição`, `+ Momento`, `+ Observação`): clicar adiciona o bloco ao fim da caixa e abre o menu dele; arrastar solta na posição desejada. Blocos únicos (todos menos Observação) não duplicam: clicar de novo abre o já existente.
- **Cada bloco tem uma cor clara própria** (tokens `--pb-*` no CSS injetado por `PosologyBlocks.js`, sem depender do Tailwind compilado): Dose azul, Via verde-água, A cada âmbar, Durante violeta, Condição rosa, Momento laranja, Observação cinza.
- **Reordenar**: arrastar dentro da caixa, setas ← → (bloco focado), ◀ ▶ no menu (toque); Delete/🗑 remove. **A dose fica sempre no início**; a frase segue a ordem dos blocos (ver acima). Bloco vazio fica tracejado; bloco inválido, com borda vermelha.
- **Menu de cada bloco** (clicar no bloco; clicar de novo, Esc ou clicar fora fecha) reaproveita os atalhos de antes:

| Bloco | Atalhos | Caixa "outro" |
|---|---|---|
| Dose | ½, 1, 2; matriz de unidades (7 por linha) | quantidade livre (aceita fórmula, ex.: `${teto(peso)}`) |
| Via | matriz com 17 vias (inclui sonda nasogástrica/nasoentérica, inalatória oral/nasal, retal) | **Outra**: texto livre (até 80 caracteres) que entra na frase **exatamente como digitado** (ex.: "por gastrostomia"); o valor de `route` passa a ser o próprio texto |
| A cada | 4h, 6h, 8h, 12h, 24h; "Se necessário"; "Dose única"; **Vezes: 1× a 5× + caixa para outro número + período (ao dia / por semana / ao mês)**; A cada 2/3 dias + caixa "a cada [N] dias"; Seg a Dom (seleção múltipla) | `5` ou `5h` ou `8/8` = de 5 em 5 horas; `3x` = 3 vezes ao dia; `3d` = a cada 3 dias; `2x/sem`; `semanal`; `2x/mes`; `mensal`; `seg qua sex` (limites: 1 a 72 h; 1 a 24 vezes ao dia; 2 a 60 dias; 1 a 7 vezes por semana; 1 a 31 vezes ao mês) |
| Durante | 3, 5, 7, 10, 14, 30, 60 dias; "Uso contínuo" | `21` ou `21d` = dias; `2s` = semanas; `1m` = meses |
| Condição | dor, febre, náusea, cólica, coceira, falta de ar | texto livre (até 80 caracteres) |
| Momento | em jejum, antes/após as refeições, manhã, noite, ao deitar | texto livre (até 80 caracteres) |
| Observação | — | texto livre (até 200 caracteres); pode haver várias |

- **Σ na dose**: passar o mouse (ou focar) no bloco Dose mostra círculos `½ 1 2 Σ`. O Σ abre o editor de fórmula: escolher um dos modelos (tabela abaixo) ou "Fórmula livre", preencher os números e ver a fórmula gerada e a memória de cálculo com o peso/idade do paciente; **Aplicar fórmula** grava `dose.qty` com `${...}` e `dose.formula_meta`. O bloco passa a mostrar `Σ 500 | mg`. Sem peso ou sem frequência que permita `doses_dia`, o editor avisa. "Remover fórmula" volta à dose numérica; digitar a dose à mão também desfaz o vínculo com o Σ.
- **Fórmula livre em chips** (`utils/formulaTokens.js`): no Σ → "Fórmula livre" a conta é montada clicando, não digitando. A fórmula aparece como uma fila de chips coloridos com um cursor: **variáveis** (`peso`, `anos`, `meses`, `doses_dia`, azul), **funções** (`min(`, `max(`, `teto(`, `piso(`, `arredondar(`, `raiz(`, `div(`, `se(`, `ln(`, `log(`, roxo), **operadores** (+ − × ÷ ( ) , < > ≤ ≥ =) e **números** (caixa "Número": digitar e Enter; vírgula decimal vira ponto). Clicar numa ficha move o cursor para depois dela; ⌫ apaga a ficha antes do cursor; "Limpar" esvazia. A tela avisa quando falta fechar parêntese e mostra a fórmula gerada e o resultado com o peso do paciente. Ao trocar um modelo pronto por "Fórmula livre", a conta do modelo vira chips para ajustar; fórmulas antigas com partes que não viram chips abrem como texto, com a opção de montar de novo. Testes: `utils/formulaTokens.test.mjs`.
- **O texto e o Total são gerados sozinhos** a cada alteração ("Tomar 1 comprimido por via oral, de 8/8 horas, por 7 dias." e, quando a conta é exata, 21 comprimidos), enquanto o campo ainda for o que a caixa escreveu (ou estiver vazio). Se o médico edita o texto, ou digita o Total, a caixa para de sobrescrevê-los. "Refazer texto" gera de novo e pede confirmação antes de substituir texto diferente.
- Ao editar um item cujo texto ainda correspondia à estrutura (`in_sync`), a caixa volta a acompanhá-lo. Em modo de visualização a caixa fica somente leitura (`setReadOnly`).
- **N vezes por período** (`frequency.kind` = `daily`, `weekly` ou `monthly`, `value` = N): botões 1× a 5×, uma caixa para outro número (limites: 24 ao dia, 7 por semana, 31 ao mês; fora do limite a caixa fica vermelha e a frequência sai) e o período "ao dia / por semana / ao mês"; trocar o período mantém o N (limite 7 por semana). O período só aparece marcado depois de escolhido ou quando já há uma frequência desse tipo. Texto: "3 vezes ao dia", "2 vezes por semana", "1 vez ao mês". O Total sugerido por mês usa mês = 30 dias (N × dias ÷ 30, arredondado para cima). `monthly` não define `doses_dia` para as fórmulas. **"A cada [N] dias"**: caixa ao lado de "A cada 2 dias" / "A cada 3 dias" (2 a 60; 1 equivale a 1 vez ao dia).
- Dias da semana: o texto sai como "às segundas, quartas e sextas", "aos sábados e domingos", "de segunda a sexta" ou "todos os dias"; `frequency` guarda `{ kind: 'weekdays', value: '1,3,5' }` (1 = segunda ... 7 = domingo). O Total sugerido usa a média semanal (dias escolhidos × dias do período ÷ 7, arredondado para cima), então é aproximado quando o período não é múltiplo de 7 dias.
- Matriz de unidade do **Total** (`MatrixPicker.js`): abre ao clicar no botão, fecha ao escolher, ao clicar em outro lugar ou com Esc; o campo oculto `#input-med-unit` guarda o valor e o rótulo do botão acompanha qualquer atribuição direta a `.value` (sugestão de unidade do catálogo, editar item, limpar).
- Valores inválidos (dose ≤ 0, intervalo fracionado, duração negativa, textos longos demais) deixam o bloco com borda vermelha e impedem adicionar o item.
- Testes: `utils/posology.test.mjs` e `utils/doseFormulas.test.mjs` (lógica) e `tests/browser/posologyBlocks.e2e.mjs` (navegador: paleta, arrastar e soltar, teclado, menus, Σ, texto/total automáticos; instruções no cabeçalho).

**Modelo de dados da caixa de blocos** (`utils/posology.js` e `utils/doseFormulas.js`):

- **Campos novos** (opcionais; itens antigos continuam iguais e geram o mesmo texto):

  ```js
  posology: {
    ...,
    condition: 'dor',              // CONDITIONS: dor, febre, nausea, colica, prurido, falta_ar — ou texto livre
    timing: 'jejum',               // TIMINGS: jejum, antes_refeicoes, apos_refeicoes, manha, noite, ao_deitar — ou texto livre
    notes: ['+ 10ml AD', 'ao deitar'],  // observações livres (até 200 caracteres cada)
    note_modes: ['inline', 'sentence'], // por observação: 'inline' = na posição do bloco; 'sentence' = frase separada no fim (padrão se ausente)
    order: ['dose', 'condition', 'frequency', 'route', 'duration', 'note:0'],  // só gravado se diferente do padrão
    dose: { qty: '${min(10*peso, 500)}', unit: 'mg',
            formula_meta: { template: 'mgkg_dose', params: { x: '10', max: '500' } } }  // quando a dose veio do Σ
  }
  ```

- **Frase pela ordem dos blocos** (`composePosology` + `normalizeOrder`): ordem padrão
  `dose, route, frequency, timing, duration, condition`, observações no fim; a dose fica sempre no início; a via
  logo depois da dose fica colada ("Tomar 1 comprimido por via oral"); com uma condição, "se necessário" é omitido
  ("Tomar 1 comprimido, se febre."); observações em modo `sentence` viram frases próprias depois da frase principal (comportamento dos itens antigos); em modo `inline` (padrão ao criar o bloco) entram **na posição do bloco**: texto que começa com `+`, `-`, `/` ou `(` cola na parte anterior (`12,8 mL + 10ml AD`), os demais entram depois de vírgula (`..., ao deitar, por 7 dias`). Arrastar o bloco muda onde a observação aparece. No menu da observação, "Entra: Na posição do bloco / Frase separada no fim" (bloco em frase separada mostra o rótulo "Obs. fim").
  Ex.: "Tomar 1 comprimido por via oral, de 8/8 horas, em jejum, por 7 dias, se dor. Não ingerir com leite."
- **Modelos do Σ** (`utils/doseFormulas.js`) — ajudam a montar a conta, **não recomendam dose**:

  | Modelo | Fórmula gerada |
  |---|---|
  | `mlkg_dose` **mL/kg por dose** (máx. opcional em mL; primeiro da lista e padrão do Σ) | `${piso(arredondar(min(X*peso, MAX)*10, 6))/10}` ou `${piso(arredondar(X*peso*10, 6))/10}` (resultado em mL, 1 casa decimal, **sempre para baixo**) |
  | `mgkg_dose` mg/kg por dose (máx. opcional) | `${min(X*peso, MAX)}` ou `${X*peso}` |
  | `mgkg_dia` mg/kg/dia dividido nas doses do dia | `${min(X*peso/doses_dia, MAX)}` |
  | `gotas_kg` gotas/kg | `${piso(arredondar(X*peso, 6))}` (inteiro, **sempre para baixo**) |
  | `ml_conc` dose em mL pela concentração (mg/mL) | `${piso(arredondar(min(X*peso, MAX)/CONC*10, 6))/10}` (mL, 1 casa decimal, **para baixo**) |
  | `livre` | a fórmula digitada |

  **Arredondamento (decisão de 23/10/2026):** os modelos que arredondam (mL e gotas) arredondam **para baixo**, para nunca passar da dose calculada; o `arredondar(…, 6)` interno só elimina o erro de ponto flutuante (sem ele, 5,7 mL poderia virar 5,6). Os modelos em mg não arredondam. Fórmulas já gravadas em receitas/modelos antigos mantêm o texto antigo (`teto`, `arredondar`) e não são reescritas. No Σ (total de embalagens) o arredondamento continua **para cima**, porque é quantidade a dispensar.

  `explainTemplate` dá a memória de cálculo ("10 mg/kg × 68 kg = 680 mg → limite 500 mg") e avisa dado faltante.
  Os números entram com ponto na fórmula (dentro de `min` a vírgula separa argumentos).
- **Variável `doses_dia`** (`dosesPerDay`): doses por dia vindas da frequência — "de 8/8 horas" = 3, "2 vezes ao dia" = 2;
  nas demais frequências não existe e a fórmula que a usa é recusada com mensagem. O modal passa `doses_dia` ao
  `resolveFormulas` (posologia, total, dose, prévia e protocolos). Está no Guia de Fórmulas.
- Testes: `utils/posology.test.mjs` e `utils/doseFormulas.test.mjs` (este confere que a fórmula gerada dá o mesmo
  valor que a memória de cálculo).

Observação (`handleAddObservation`): item `{ name, usage, isObs: true }`, só texto.

## 7. Lista, modelos e persistência

- Lista: reordenar (arrastar ou setas), remover e editar (remove o item e devolve aos campos,
  usando `originalUsage`/`originalTotal`). Funções expostas em `window`: `removeMedItem`,
  `moveMedItem`, `editMedItem`.
- **Protocolos/modelos** (barra lateral), ordenados por `usageCount`:

| Escopo | Caminho |
|---|---|
| Sistema | `system_templates` |
| Clínica | `institutions/{establishmentId}/establishment_templates` |
| Pessoal | `institutions/{userId}/user_templates` |
| Legado | `prescription_templates` (por `userId`) |

  Ao aplicar, as fórmulas são recalculadas com peso e idade do paciente atual.
- **Rascunho**: `localStorage` chave `draft_presc_{pacienteId|novo}`, salvo a cada `refreshList`
  (itens, peso, endereço), restaurado em `open()`.
- **Salvar**: `onSave({ id, items, summary, date, time, patient })`; id `rx_<timestamp>_<aleatório>`.
- **Imprimir**: escolha entre Receita Simples e Controle Especial → `PrescriptionView.getPrintHTML`.
- Tarja e tipo de receita são inferidos de `control_type` (`getTarjaInfo`, `getTipoReceita`, em `utils/controlType.js`).
  Regra atual do tipo: sem tarja → Simples; tarja vermelha comum → **Simples** (sem retenção; antes era "com retenção");
  retenção só se o texto da tarja diz "retenção" ou nas listas C3, C4 e C5; tarja preta, C1 e C2 → Controle Especial;
  amarela/antimicrobiano → Antimicrobiano; **tarja vermelha + antimicrobiano sistêmico** (classe terapêutica com código ATC J01/EphMRA J1x,
  ou descrição "antibacteriano/antibiótico/antimicrobiano" sem ser tópico/local) → Antimicrobiano (retenção, `isSystemicAntimicrobial`).
  Antifúngicos, antivirais e antiparasitários **não** são detectados (conferir a lista da RDC 20/2011); o formato real de
  `therapeutic_class` da CMED não foi conferido com dados. Pendentes de revisão regulatória: tarja preta cobre também listas A e B
  (Notificação de Receita), C2 e C3 pedem notificação especial, "Tarja Azul" cai em Simples.

## 8. Problemas e riscos identificados

| # | Ponto | Local | Impacto |
|---|---|---|---|
| 1 | Sem validação clínica: dose máxima, interação, alergia, duplicidade de princípio ativo. Só avisa nome repetido. | `handleAddMedication` | Segurança do paciente |
| 2 | Posologia é texto livre, sem dose/via/frequência/duração estruturadas | `input-med-usage` | Impede alertas e limita exportação FHIR |
| 3 | Prévia de fórmula calcula idade só pela diferença de anos; `prepareContext` calcula certo | `enableFormulaPreview` | Prévia pode divergir do valor gravado |
| 4 | `RegexUI` e `state` usados sem import (dependem de globais) | `loadTemplates`, `handleSaveTemplate`, `openTemplateManager` | Erro se a global não existir |
| 5 | Modelos pessoais em `institutions/${userId}/user_templates` (mistura uid e instituição) | `loadTemplates`, `handleSaveTemplate` | Confirmar se é intencional |
| 6 | Auto-fechamento de `(` age em qualquer texto, ex.: "(se dor)" | `enableAutoClose` | Incômodo na digitação |
| 7 | Contadores de uso por caminhos diferentes (`incrementMedicationUsage` só sem `selectedMedication`; protocolos via `incrementProtocolUsage`) | `handleAddMedication`, `showProtocolDropdown` | Ranking inconsistente |
| 8 | Favorito pede posologia via `window.prompt` | `.btn-add-fav` | UX pobre |
| 9 | ~~Vírgula decimal quebrava argumentos de funções~~ (`min(2,3)` virava `min(2.3)`). **Corrigido** em `formulaNormalizer.js` | `FormulaEngine.evaluate` | Regra atual: fora de funções, ou dentro de `teto/piso/raiz/ln/log`, `2,5` é decimal; dentro de `min/max/div/se/arredondar`, `2,5` separa argumentos (decimais ali devem usar ponto: `min(peso*2.5,30)`) |
| 10 | ~~Resultado `"Erro"` não era detectado~~ **Corrigido**: `parseTextDetailed` informa as fórmulas com erro (`"Erro"` e `"[Erro]"`) | `FormulaEngine`, `resolveFormulas` | Item com fórmula inválida não é adicionado |
| 11 | ~~Total não era validado~~ **Corrigido**: posologia e total passam por `resolveFormulas` | `handleAddMedication` | Mensagem indica se o erro é na posologia ou no total |
| 12 | ~~Peso ausente virava 0~~ **Corrigido**: `missingInputs` exige peso > 0 se a fórmula usa `peso`/`weight`, e data de nascimento se usa `anos`/`meses`/`years`/`months` | `resolveFormulas` | Também vale ao aplicar protocolo (aborta o protocolo inteiro se algum item falhar) |
| 13 | ~~Prévia com variáveis diferentes~~ **Corrigido**: a prévia usa `resolveFormulas` (mesmo contexto do cálculo final) e mostra o problema em vermelho | `enableFormulaPreview` | — |
| 14 | `evaluate` usa o math.js completo sobre texto digitado; modelos com escopo "Clínica" são compartilhados | `FormulaEngine` | Recomenda-se restringir funções perigosas do math.js (`import`, `evaluate`, `parse`, `simplify`, `derivative`), como indica a documentação do math.js para entrada de usuário |
| 15 | ~~Ajuda incompleta~~ **Corrigido**: `FormulaHelp.js` lista todas as funções (`arredondar`, `raiz`, `ln`, `log`), os sinônimos `weight`/`years`/`months`, a regra da vírgula e mais exemplos | `FormulaHelp.js` | — |
| 16 | Sem separador de milhar e máx. 2 casas; doses pequenas (ex.: 0,005) viram `0,01` ou `0` | `formatador` | Perda de precisão em doses pequenas |
| 17 | ~~Item da receita não guardava dados do catálogo~~ **Corrigido**: o item agora tem `catalog` (`id`, `source`, `registro_anvisa`, `control_type`, `therapeutic_class`, `is_high_alert`), ou `null` se o nome foi digitado à mão | `handleAddMedication`, `_pickedMed` | Ao imprimir como Simples, um aviso (não bloqueia) lista itens de controle especial (tarja preta, C1/C2). Itens antigos não têm `catalog`. O registro só existe para itens do catálogo global (e favoritos novos) |
| 18 | ~~Nomenclatura diferente entre catálogos (`tarja` local x `control_type` global)~~ **Corrigido**: `resolveControlType` (`utils/controlType.js`) converte `tarja` local (`livre`, `vermelha`, `preta`, `amarela`, `azul`) em `control_type`; usado nos resultados da busca, no cartão do item e ao favoritar | `PrescriptionModal`, `medicationSearchService` | Os demais campos ainda diferem (`brandName`/`trade_name`, `atcCode`/`atc_code`) |
| 19 | ~~Todo item do catálogo global virava "Pedido Especial"~~ **Corrigido**: `isStandardizedForInstitution` (`utils/standardization.js`) decide pela lista da instituição (`standardized_medications`), não pelo `is_standardized` do catálogo global (que o ETL grava sempre `false`) | `PrescriptionModal` (`data-special`) | Especial = fora da lista; se a instituição não mantém lista, nada é marcado como especial; favoritos seguem a lista (antes eram sempre especiais); catálogo local segue o campo do cadastro. A busca atual evita duplicar: item que consta na lista aparece como Padronizado |
| 20 | ~~Unidade do Total caía em "embalagem" por testar só `packaging_expanded[0]` por substring~~ **Corrigido**: `inferPrescUnit` (`utils/prescUnits.js`) lê todos os recipientes da embalagem e usa o mais interno (BL → comprimido/cápsula, AMP → ampola, FR → frasco...); só caixa/invólucro → "embalagem"; sem embalagem → forma farmacêutica | `PrescriptionModal` (`data-packaging` agora traz a lista inteira, separada por `\|`) | Comparação exata de siglas (antes `fa`, `bl`, `ct` casavam por substring). Continua uma sugestão: o médico pode trocar a unidade |
| 21 | ~~Busca global com várias palavras perdia resultados~~ **Corrigido** (`utils/catalogTextSearch.js` + `searchGlobalCatalog`): (1) o filtro do cliente apagava letras maiúsculas ao normalizar (nomes como `DIPIRONA` viravam texto vazio e nunca casavam); (2) agora consulta pela palavra mais rara (só letras, mais longa), lê até 100 documentos, filtra as demais palavras em nome, marca, apresentação, concentração, forma, fabricante, substâncias e `search_terms`, e tenta até 3 palavras se nada casar | `searchGlobalCatalog` | Ainda depende de a palavra consultada estar em `search_terms` (o ETL guarda no máx. 40 termos por medicamento). Termos de 1 palavra não mudam |
| 22 | ~~Falta de escape de HTML~~ **Corrigido** com `escapeHtml` (`utils/escapeHtml.js`): resultados da busca (`data-*` e texto), cartão do item, listas de modelos/protocolos, lista da receita, impressão (itens, paciente, médico, unidade, logos) e campos do formulário | `PrescriptionModal`, `PrescriptionView` | Fórmulas, `templates_manager` e outros módulos não foram revisados |
| 23 | ~~Qualquer usuário logado alterava o catálogo local `medications`~~ **Corrigido nas regras (`firestore.rules`, seção 2), ainda não implantado**: criar exige `createdBy` = próprio uid; contadores (`usageCount`/`protocols`) continuam abertos a qualquer logado; edição completa e exclusão só do dono ou SuperAdmin; documentos antigos (sem `createdBy`) seguem editáveis por qualquer logado e, ao serem editados, passam a ter dono | `firestore.rules`, `prescriptionService`, `MedicationManager` | Testado no emulador (`tests/firestore/medications.rules.test.mjs`, 7 testes; 5 falham nas regras antigas). Risco restante: `protocols` ainda pode ser reescrito por qualquer logado (a regra só vê as chaves alteradas). Para ativar: implantar `hosting` e `firestore` juntos (cliente antigo não envia `createdBy` e não consegue criar) |

## 9. Ideias de melhoria

- Posologia estruturada (dose, unidade, via, frequência, duração) com texto gerado automaticamente.
- Verificação de interação, alergia, dose máxima e duplicidade no momento de adicionar.
- Unificar o cálculo de idade (usar `prepareContext` também na prévia).
- Importar explicitamente `RegexUI` e `state`.
- Padronizar contadores de uso e o caminho dos modelos pessoais.
- Substituir `window.prompt` por um campo no próprio modal.
- **Prioridade alta (segurança de dose):** concluída (problemas 9 a 13 corrigidos).
- ~~Compartilhar a função de contexto com `templates_manager.js`~~ (feito: `FormulaEngine.buildPatientContext`).
- `DoctorTemplateEngine.resolveUrgencyItem` só detecta `"[Erro]"` e não `"Erro"` (mesmo problema do item 10 da tabela).
- Considerar uma lista fechada de funções permitidas.
- Criar testes unitários para `FormulaEngine` (vírgula, NaN, `se`, `div`, arredondamentos, peso 0).

## 10. Pendências de análise

- ~~Ler `FormulaEngine.js` e `FormulaHelp.js`~~ (feito; ver seção 4.1).
- Ler `DoctorTemplateEngine.js` e `templates_manager.js` (outros consumidores do motor).
- Ler `PrescriptionView.js` completo (layout e impressão) e `MedicationManager.js` (formato do cadastro e `protocols`).
- Verificar regras do Firestore para as coleções acima (`firestore.rules`).

## 11. Dados importados do catálogo de medicamentos

Levantamento de **quais propriedades** do banco de medicamentos entram no módulo e na impressão.

### 11.1 Fontes

| Fonte | Caminho | Quem grava | Como o módulo lê |
|---|---|---|---|
| Catálogo global (CMED/ANVISA) | `system_config/active_catalog_version` → `catalog_versions/{versionId}/medications` (fallback `global_medication_catalog`) | Somente SuperAdmin, via ETL `functions/cmedTransform.js` | `catalogResolver.getActiveCatalogRef()` (cache de 5 min) + `searchGlobalCatalog` |
| Catálogo local | `medications` | `MedicationManager` (criar: qualquer logado, com `createdBy`; editar/excluir: dono ou SuperAdmin; contadores: qualquer logado) | `getMedicationCatalog()` carrega tudo ao abrir o modal |
| Padronizados / Personalizadas da instituição | `institutions/{id}/standardized_medications` | **Nenhum código de escrita encontrado no repositório** (só leitura) | `loadInstitutionalStandardizedIds` (cache em memória) |
| Favoritos do médico | `user_profiles/{uid}/medication_favorites` | O próprio médico (`addToFavorites`) | `loadUserFavorites` |

Resultado de busca: `{ source: 'personal'|'catalog'|'regular'|'institutional'|'global', id, data }`.

### 11.2 Campos do catálogo global usados pelo módulo

| Campo | Uso | Onde |
|---|---|---|
| `search_terms` (array) | Busca textual: `array-contains` na 1ª palavra (≥3 letras, sem acento) | `searchGlobalCatalog` |
| `ean_list` (array) | Busca por EAN (12 a 14 dígitos) | `searchGlobalCatalog` |
| `registro_anvisa` | Busca por registro (6 a 11 dígitos, por prefixo) | `searchGlobalCatalog` |
| `name` (princípio ativo), `trade_name` (marca), `presentation` | Filtro de várias palavras no cliente; exibição | busca e lista de resultados |
| `concentration`, `form` | Compõem o nome do item (`Nome + Concentração + Forma`); exibição | seleção do resultado |
| `unit_volume` | Exibido entre parênteses na lista | lista de resultados |
| `packaging_expanded` (lista inteira) e `form` | Inferir a unidade do campo Total (recipiente mais interno) | `inferPrescUnit` |
| `control_type` | Selos de tarja e de tipo de receita (`getTarjaInfo`, `getTipoReceita`) | cartão do item selecionado |
| `therapeutic_class` | Selo da classe (código removido por `getTherapeuticClassShort`) | cartão do item selecionado |
| `is_high_alert` | Selo "Alto risco" | lista e cartão |
| `is_standardized` | Só usado no catálogo local e como marca explícita nos docs da instituição; "Pedido Especial" vem da lista da instituição (`isStandardizedForInstitution`) | seleção do resultado |
| id do documento | Chave do favorito | `addToFavorites` |

Copiados ao favoritar (`addToFavorites`): `display_name` (`trade_name` ou `name`), `name`, `trade_name`, `concentration`, `form`,
`packaging_expanded`, `control_type`, `therapeutic_class`, `is_high_alert`, mais `custom_posology`, `custom_notes`, `added_at`.

Busca nos padronizados/personalizados da instituição (texto): `name`, `trade_name`, `brandName`, `presentation`, `concentration`,
`form`, `atcCode`, `tussCode`, `therapeutic_class`, `contraindications`, `interactions`, `search_terms`.
Um doc é tratado como "personalizado" (`regular`) se tem `brandName` ou `usageCount`, ou não tem `trade_name`.

### 11.3 Campos do catálogo local (`medications`, via MedicationManager)

`name`, `brandName`, `manufacturer`, `presentation`, `volume`, `concentration`, `form`, `route`, `tarja`, `is_high_alert`,
`requires_renal_adjust`, `lista_344`, `pregnancy_category`, `max_daily_dose`, `pediatric_dose`, `contraindications[]`, `interactions[]`,
`tussCode`, `atcCode`, `cmedCode`, `therapeutic_class`, `is_standardized`, `is_rename`, `is_remume`, `protocols[]`
(`text`, `label`, `qty`/`unit`/`total`, `count`), `ingredients[]`, `clinical` (`stdDose`, `maxDose`, `pregnancy`, `type`, `indications`),
mais `usageCount` e `createdAt` (gravados pelo serviço). No modal: `name`, `brandName`, `concentration`, `ingredients[].name`
(busca), `protocols`, `usage`, `volume`, `supply.unit` (preenchimento de posologia/total) e `usageCount` (ordenação).

### 11.4 Campos do catálogo global disponíveis e **não** usados

Gravados pelo ETL, mas sem leitura no módulo de receitas: `codigo_ggrem`, `cnpj_fabricante`, `default_manufacturer`,
`concentration_list`, `package_factor`, `packaging_acronyms`, `parsed`, `substances_detailed`, `is_compound`, `regex_confidence`,
`ai_required`, `ai_extraction`, `regime_preco`, `tax_list_type`, `hospital_only`, `product_type`, `base_cost`, `pmc_price`,
`govt_max_price`, `cap`, `confaz_87`, `icms_0`, `analise_recursal`, `comercializacao`, `atc_code`, `therapeutic_class_name`,
`form_normalized`, `unit_volume_value`/`unit_volume_unit`, `base_cost_per_unit`, `is_high_alert_heuristic`, `high_alert_matched_rules`,
`dcb_code`, `dcb_name`, `name_lower`, `trade_name_lower`, `manufacturer_lower`, `search_name_index`, `updated_at`.

Candidatos úteis para a receita/impressão: `registro_anvisa`, `dcb_name`/`dcb_code` (nome genérico padronizado), `substances_detailed`
(avisar duplicidade de princípio ativo), `hospital_only` (alertar uso hospitalar em receita ambulatorial), `atc_code`.

### 11.5 O que chega à impressão

O catálogo **não** alimenta a impressão diretamente. O item gravado na receita é (`catalog` = `{ id, source, registro_anvisa, control_type, therapeutic_class, is_high_alert }` ou `null`):

```js
{ name, usage, total, originalUsage, originalTotal, is_special_request, posology, catalog, isObs }
```

`PrescriptionView.getPrintHTML` usa apenas `item.name` (nome composto), `item.usage`, `item.total` (ou `---`) e `item.isObs`,
mais dados do paciente (`name`, `birthdate`, `age`, `gender`, `cpf`, `cns`, `address`), do médico (`doctorSettings` no
`localStorage`, senão `authUser`: nome, CRM, UF, sala, `councilCustomAcronym`) e da unidade (`config`: logos, mantenedora,
secundária, nome, CNES, endereço, cidade, UF, contatos). Máximo de medicamentos por folha: 9 (comum) ou 3 (controle especial), em 2 vias, e a folha também quebra pela altura real (ver "Paginação da impressão pela altura real").
O tipo de receita vem do diálogo `askPrescriptionType`, não da tarja do medicamento. Todos os textos interpolados passam por `escapeHtml`.
No cartão do item selecionado, o selo de tipo de receita mostra o nome do tipo (ex.: "Receita com Retenção") em vez do código bruto da tarja.

O item agora guarda `catalog` (problema 17), mas `PrescriptionView` ainda **não imprime** tarja nem registro; só o aviso
de tipo de receita usa esses dados. Imprimir tarja/registro é a próxima melhoria possível.

### 11.6 Nome da medicação em três níveis, sugestões e alertas

Ao escolher um medicamento na busca, o item da receita guarda uma **cópia** dos dados de exibição (`item.display`, feita na hora da prescrição:
receitas antigas não mudam se o catálogo for atualizado) e mostra o nome em três níveis (`utils/medDisplay.js`: `buildMedDisplay`, `medDisplayLines`):

```
Tobradex   Pomada Oftálmica, Bisnaga 3,5 g                        ← marca; apresentação em itálico, menor
Tobramicina 3 mg/g + Dexametasona 1 mg/g                          ← formulação: substâncias com a concentração de cada uma (menor)
Aplicar 1 aplicação por via tópica, de 12/12 horas, por 7 dias.   ← posologia
```

- **Onde aparece:** cartão do medicamento selecionado, lista de itens da tela e impressão (`PrescriptionView`). Itens sem `display` (digitados à mão ou antigos) mostram só `item.name`.
- **Fontes** (`display`): catálogo global (`trade_name`, `name`, `concentration`, `presentation`, `form`, `unit_volume`, `substances_detailed`), catálogo local (`brandName`, `ingredients[]` com `conc` + `unit`) e favoritos (só nome, marca, concentração e forma).
  **A concentração só aparece na linha principal quando não há linha de formulação com a concentração de todas as substâncias** (visual mais limpo).
  Sem nome comercial (genérico), o título é a substância com a concentração (genérico composto: cada substância com a sua) e não há linha de substâncias.
- **Concentração em pt-BR** (`formatConcentration`): vírgula decimal, sem zeros à direita, espaço entre número e unidade (`3.0mg/g + 1.0mg/g` → `3 mg/g + 1 mg/g`; `0.125mg/mL` → `0,125 mg/mL`);
  `1.000`, `10.000` e `1.000.000` ficam como milhar. O nome salvo do item (`item.name`) também usa a concentração formatada.
- **Apresentação legível** (`utils/presentationText.js`, `humanizePresentation`): o catálogo (tabela CMED) guarda abreviações ("0,5 Mg/ml Xpe CT FR Vd Amb X 60 mL + Ser Dos"). Na tela e na impressão
  o texto sai legível: "Xarope, frasco de vidro âmbar de 60 mL, com seringa dosadora"; comprimido: "Comprimido revestido, cartela com 20". Usa o parser de `presentationParser.js`; se ele não reconhece a forma,
  o texto original é mantido (nada é inventado). O texto bruto continua guardado em `display.presentation` (o cálculo do Total usa ele) e vale também para receitas antigas.
- **Total automático ao adicionar** (`PrescriptionModal.handleAddMedication` + `utils/totalCalc.js`): se o Total está vazio e há posologia em blocos com dose numérica, o Total é calculado
  (ex.: 5 mL × 10 doses = 50 mL ÷ 60 mL por frasco → 1 frasco) e um aviso mostra a conta. Se não der (uso contínuo, sem dose/duração), um aviso diz o motivo e o item entra sem Total. Total digitado nunca é sobrescrito.
- **Via e unidade sugeridas** (`utils/medSuggest.js`, `suggestAdministration`, a partir da forma + apresentação): pomada/creme/gel → tópica + aplicação; pomada oftálmica → oftálmica + aplicação; colírio → oftálmica + gota;
  solução otológica → otológica + gota; spray nasal → nasal + jato; aerossol → inalatória + jato; adesivo → transdérmica + adesivo; supositório → retal; óvulo/creme vaginal → vaginal; comprimido/cápsula → oral;
  xarope/suspensão (inclusive pó para suspensão) → oral + mL; gotas orais → oral + gota; injetável/ampola → **várias vias possíveis** (IV, IM, SC) + ampola. A caixa de blocos **marca com ★** a opção sugerida
  (menu de Via e de Unidade, e a paleta; para injetáveis, todas as vias possíveis com "Escolha a sua indicação"), mostra "★ Sugerido para <forma>" com botão **Usar**; **nada entra no texto sozinho** até o médico confirmar. A sugestão some ao limpar ou trocar o medicamento
  (`setSuggestions` em `PosologyBlocks.js`).
- **Selos do item na lista da tela:** tipo de receita (`getReceitaBadge`: o **código da lista da Portaria 344/98** quando o catálogo o informa — A1 a A3, B1, B2, C1 a C5, D1, D2 — senão o nome do tipo, como "Receituário Simples"; o texto completo fica no `title`),
  **Alto risco** e **Uso hospitalar** (`catalog.hospital_only`). No cartão do medicamento o selo mostra o código e o nome (ex.: `C3 · Receita com Retenção`).
  Pendente: as listas A e B (notificação de receita) ainda **não** são associadas a um tipo de receita em `getTipoReceita` (hoje caem em "Receituário Simples"); o selo mostra só o código e a lista até isso ser definido.
- **Alertas ao escolher/adicionar** (não bloqueiam): uso hospitalar (aviso ao escolher o medicamento) e **princípio ativo repetido** (`findSharedIngredients`: mesma substância, mesmo com nome comercial diferente, já na receita).
- **Não muda:** tarja e registro ANVISA continuam fora da impressão (decisão registrada: não imprimir por enquanto).
- Testes: `utils/medDisplay.test.mjs`, `utils/medSuggest.test.mjs`, `utils/totalCalc.test.mjs`, `utils/controlType.test.mjs` (selo da lista), `ui/PrescriptionView.med.test.mjs` (lista e impressão) e `tests/browser/posologyBlocks.e2e.mjs` (passo 20, sugestões).

- **Σ do campo Total** (`ui/TotalSigma.js` + `utils/totalCalc.js`, botão Σ ao lado da unidade): **um clique calcula** o total pela posologia e pela embalagem e **mostra a conta**:
  - unidade contável (comprimido, cápsula, ampola...): dose × doses no período, arredondado para cima (`1 comprimido × 21 doses = 21 comprimidos`);
  - dose em mL ou g com o tamanho da embalagem no catálogo (`display.volume` = `unit_volume`, ou o texto da apresentação, ex.: "Bisnaga 3,5 g"): converte em frascos/bisnagas, arredondando para cima
    (`5 mL × 21 doses = 105 mL ÷ 150 mL por frasco = 0,7 → 1 frasco`); a unidade da embalagem vem de `inferPrescUnit`;
  - mL/g sem tamanho da embalagem: sugere o volume total e avisa; gotas, aplicações, mg etc.: não calcula sozinho e explica o motivo; uso contínuo não tem total fixo.
  - **Ajustar fórmula** abre o editor em chips (`ui/FormulaChips.js`, reaproveitável) com as variáveis `dose`, `doses_total`, `dias`, `doses_dia`, `volume_embalagem` e `peso` (as indisponíveis ficam riscadas) e o resultado ao vivo;
    **Aplicar** grava o número no Total (a fórmula não fica no campo); **Desfazer** restaura o total de antes do Σ. O Σ não muda o Total sozinho depois: clique de novo se mudar a posologia.
  - `countDoses(p)` (`utils/posology.js`) é a conta de doses no período, compartilhada com `suggestTotal`.

### 11.7 Não analisado

Fluxo hospitalar (`HospitalPrescriptionModal` usa `searchMedications` com o contexto `prescricao`), `MedicationManager` além do
formulário de salvamento, `medication_profiles` e `functions/medicationProfiles.js`.

### 11.7 Prescrição por casos (idade, peso, altura, SC, alergia)

Painel opcional "Casos" (`ui/CasesPanel.js`, lógica em `utils/caseLogic.js`, SC em `utils/bodySurface.js`), logo abaixo do campo de posologia.

- **Cabeçalho da receita:** campos *Altura (cm)* e *Alergias* (vindos da triagem, editáveis) e *Superfície corporal* (Mosteller ou DuBois). Variáveis de fórmula novas: `altura`/`height` e `sc`/`bsa`.
- **Estrutura:** `Caso n [condição] → prescrição`, `Caso contrário → prescrição`. Cada conjunto fala de **um aspecto**; a prescrição de um caso pode ser outro conjunto (subconjunto, 🌿). A **exceção** é um conjunto de alergia testado antes (botão "Exceção antes de tudo").
- **Condições:** `<`, `≤`, `>`, `≥`, `=`, `entre`, com **NÃO** e **E / OU / XOU** entre condições do mesmo aspecto. Alergia: "alérgico a [substância]".
- **Cada caso usa os mesmos campos** de posologia, blocos e total: "✏️ editar" carrega a prescrição do caso nos campos; trocar de caso guarda a anterior.
- **Teste de cobertura** (barra e mensagens, ao vivo): lacunas (vermelho), sobreposições (âmbar), casos que nunca valem; domínios: idade 0–120 anos, peso 0,3–300 kg, altura 30–250 cm, SC 0,1–3,5 m². Alergia: tabela-verdade (até 8 substâncias).
- **Ao adicionar o item:** valem a prescrição do caso aplicável ao paciente; **bloqueia** com aviso se faltar dado (peso, nascimento, altura, alergias) ou se nenhum caso se aplicar; em sobreposição usa o primeiro e avisa. O item guarda `cases` (árvore) e `case_result` (caso, motivo e dados usados). Só a prescrição aplicável é impressa; a lista da tela mostra "Caso 2: peso 18 kg…".
- O sistema aplica o que o médico definiu e avisa falhas; **não sugere doses**.
- Testes: `utils/caseLogic.test.mjs`, `utils/bodySurface.test.mjs`, `tests/browser/casesPanel.e2e.mjs`.
- **Texto das lacunas:** extremos que coincidem com o limite do domínio saem abertos: "Falta cobrir peso a partir de 10 kg", "acima de 20 kg", "abaixo de 12 anos"; só os intervalos internos usam "entre X e Y".
- **Casos nos protocolos (modelos de receita):** o modelo guarda a árvore (`cases`) de cada item, sem o `case_result` (que é do paciente). Ao **aplicar** o modelo, o sistema reavalia a árvore com o paciente atual e usa só o caso aceito (`utils/caseItem.js`, `applyCasesToItem`); se faltar dado ou nenhum caso valer, o modelo inteiro **não é aplicado** e a mensagem explica o motivo.
- **Casos nas posologias do catálogo:** em Cadastro de medicamentos, cada posologia tem o botão "🔀 Casos" (editor com texto e total de cada caso e teste de cobertura). O protocolo guarda `cases` (e, em `text`/`total`, a primeira prescrição, para quem não conhece casos). Na receita, escolher esse protocolo carrega o painel Casos; o caso aplicável é escolhido ao adicionar o item.
- **Impressão:** só `usage` e `total` do caso aceito vão para a receita. `cases` (os outros casos) e `case_result` (motivo) nunca são impressos; a faixa "🔀 Caso 2: peso 18 kg…" aparece só na tela (teste em `ui/PrescriptionView.cases.test.mjs`).

### 11.8 Tipo de receita pelas listas da Portaria 344/98

`getTipoReceita`/`getReceitaBadge` (`utils/controlType.js`) usam o código da lista quando o catálogo o informa:

| Lista | Tipo de receita | Observação |
|---|---|---|
| A1, A2, A3 | Notificação de Receita A (amarela) | farmácia retém a notificação |
| B1, B2 | Notificação de Receita B (azul) | farmácia retém a notificação |
| C2 (retinoides sistêmicos), C3 (imunossupressores) | Notificação de Receita Especial (branca) | só médico; retida |
| C1, C4, C5 | Receita de Controle Especial (branca, 2 vias) | 1ª via retida na farmácia |
| D1, D2 e demais | como antes (Receituário Simples) | não alterado |

O selo da tela mostra o código (A2, B1, C3...) e o `title` diz o tipo e a retenção. Base: Portaria SVS/MS 344/98 (art. 35: notificação para A1, A2, A3, B1, B2, C2 e C3). **As listas são atualizadas por RDC da Anvisa e a notificação pode ser digital (SNCR): conferir a versão vigente antes de depender deste mapa.** O aviso ao imprimir receita "Simples" usa `exigeReceitaEspecial` (listas A, B, C e tarja preta).

### 11.9 Dados obrigatórios: CPF e CID-10

`utils/receitaRules.js` (`checkReceitaRequirements`), usado em `PrescriptionModal` (aviso vermelho sob o cabeçalho, ao salvar e ao imprimir):

- **CPF do paciente** obrigatório (e válido, com dígitos verificadores) quando a receita tem medicamento controlado: listas A, B, C da Portaria 344/98 ou tarja preta. Não vale para antimicrobianos nem análogos de GLP-1 (RDC Anvisa 1.000/2025).
- **Anabolizantes (lista C5):** além do CPF do paciente, exigem o **CPF do profissional prescritor** (cadastrado em "Dados do profissional", guardado neste computador) e o **CID-10 do próprio medicamento**.
- **CID-10 por medicamento (pesquisa):** campo de **pesquisa no catálogo oficial** (`official_cid10_catalog`, mesma busca do formulário do prontuário: por código, a001 → A00.1, ou por palavras), logo abaixo do nome/total do item (`ui/CidSearch.js`, `services/cid10SearchService.js`, `utils/cid10.js`). Escolher na lista vira um "chip" (código + nome, ✕ para trocar); os diagnósticos do atendimento (`window._cid10State`) aparecem como atalhos de um clique ("Do atendimento: ..."), sem preencher sozinho. Um código completo e válido digitado também vale (sem nome); texto solto sem escolha é recusado. Opcional para qualquer medicamento e **obrigatório** para anabolizantes (C5, bloqueia ao adicionar). Gravado em `item.cid` e `item.cid_name`; **não** vai para os modelos (é do paciente).
- **Impressão:** o CID-10 sai **abaixo da medicação como uma linha de observação** ("CID-10: E29.1 – Hipofunção testicular", sem número, alinhada à posologia), dentro do próprio item (não muda a paginação). A lista da tela mostra o selo com código e nome. Receitas antigas com CID no cabeçalho (`data.cid`) ainda imprimem no bloco do paciente.
- A impressão leva o CPF do prescritor no emitente.
- As duas vias da Receita de Controle Especial permanecem.
- Pendente: paciente estrangeiro (passaporte no lugar do CPF).

### 11.10 Uma prescrição, vários documentos (Fase 1 do QR/validação)

Ao imprimir, a receita não sai mais "tudo junto com o tipo escolhido": abre a tela **Documentos desta prescrição** (`ui/PrintDocumentsDialog.js`) e o sistema gera **um documento por tipo de receituário** num só trabalho de impressão (`PrescriptionView.getPrintDocumentsHTML`; cada documento tem folha com 2 vias, título, itens e numeração próprios). Lógica em `utils/receitaGroups.js`.

- **Grupos (ordem de risco):** Notificação A (A1–A3), Notificação B (B1–B2), Notificação Especial (C2, C3), Controle Especial (C1, C4, C5, tarja preta), Antimicrobiano, Retenção, Simples. Item sem catálogo (digitado à mão) é simples.
- **Títulos:** as notificações saem como "PRESCRIÇÃO PARA NOTIFICAÇÃO DE RECEITA A/B/ESPECIAL" com a linha "Transcrever no talonário oficial": não se passam pelo documento oficial.
- **Observações** acompanham o medicamento anterior (e mudam de documento junto).
- **Modo manual** ("Agrupamento manual"): cada medicamento ganha um seletor com os destinos permitidos. Regra de segurança (suposição a validar com a vigilância sanitária): notificações e controle especial só levam os próprios itens; itens simples podem ir para antimicrobiano, retenção ou controle especial; **controlado nunca vai para o documento simples**. Desligar o modo manual volta ao automático.
- **Escolher a receita de cada medicamento (mais de uma receita do mesmo tipo):** em cada tipo com 2 ou mais medicamentos há o botão **Separar**: aparecem, em cada medicamento, os números **1 | 2 | … | +** com a receita atual em **negrito**; clicar no número move na hora e **+** cria uma nova receita só com aquele medicamento (com a sua observação). **Separar todos** coloca um por receita; **Juntar tudo** volta a uma só. Os números nunca têm buracos (esvaziar a receita 2 faz a 3 virar 2). Cada receita sai como um documento próprio (2 vias, numeração dos itens recomeçando em 1).
- **Arrastar e soltar:** a alça ⠿ de cada medicamento arrasta para **outra receita do mesmo tipo** (as receitas aceitas ficam realçadas, as de outro tipo esmaecem e recusam). Arrastar **para fora das receitas** (ou para a área tracejada "Solte aqui para criar uma nova receita") cria uma receita nova com o medicamento, com animação (respeita "reduzir movimento"). Mudar de **tipo** continua no "Agrupamento manual". Em telas de toque o arrastar nativo não funciona: use os números.
- Cada documento tem a caixa "Imprimir" (dá para imprimir só um). Cancelar ou Esc não imprimem.
- `printPrescription('comum'|'especial')` continua imprimindo tudo num documento só, sem a tela (uso programático). `getPrintHTML` mantém a assinatura antiga.
- Ainda **não** há QR, registro no servidor nem validação (Fases 2 e 3, ver `docs/receita-qrcode-validacao.md`); o agrupamento escolhido não é gravado na receita salva.

## 12. Modelos de receita por tipo (planejamento)

Decisão registrada com o responsável pelo projeto: **"Com retenção" será um terceiro modelo de impressão**. Conforme a classe
terapêutica do medicamento, o modelo exigirá informações específicas, de acordo com as normas da ANVISA (RDC) no Brasil.
Depois serão implementados modelos de receita para cada tipo. Esta seção é só planejamento; **nada disto está implementado**.

### 12.1 Situação atual no código

| Ponto | Hoje |
|---|---|
| `askPrescriptionType` (`PrescriptionModal.js`) | oferece 2 opções: `comum` e `especial` |
| `PrescriptionView.getPrintHTML(data, config, authUser, type)` | só distingue `ESPECIAL` (máx. 3 medicamentos/folha, rodapé de comprador e fornecedor) de qualquer outro valor (máx. 9 medicamentos/folha) |
| `getTipoReceita(controlType, therapeuticClass)` (`utils/controlType.js`) | já devolve 4 rótulos: Simples, Controle Especial, **Com Retenção** (C3 a C5 ou texto "retenção") e **Antimicrobiano** (tarja vermelha + antibacteriano sistêmico) |
| Item da receita | guarda `catalog` (`control_type`, `therapeutic_class`, `registro_anvisa`...) quando escolhido na busca: base para decidir o modelo |
| Escolha do tipo | manual; só há aviso (não bloqueia) para controle especial em receita Simples |

### 12.2 Direção sugerida (a validar)

1. **Tipo de impressão** passa a ser um enum, por exemplo `comum | retencao | especial` (e outros depois), em vez do par atual.
2. **Sugestão automática** no diálogo de tipo: a partir dos itens (`item.catalog.control_type` e `therapeutic_class`), pré-selecionar o
   tipo mais restritivo (ordem: especial > retenção > comum), mantendo a escolha manual.
3. **Modelo por tipo**: cada tipo com seu layout e seus campos obrigatórios; o `getPrintHTML` delega a um gerador por tipo.
4. **Campos obrigatórios por classe**: definidos numa tabela (tipo/classe → campos), para validar antes de imprimir e apontar o que falta.
5. **Dados que a receita ainda não guarda de forma estruturada**: duração do tratamento, quantidade por item (hoje o total é texto livre
   `qty + unidade`) e dose/via/frequência (posologia é texto livre, ver problema 2). Alguns modelos de retenção provavelmente exigirão isso.

### 12.3 Informações que o responsável precisa definir (ou confirmar com o RT/farmacêutico)

Os pontos abaixo são o que se lembra da RDC 20/2011 (antimicrobianos) e **precisam ser conferidos na norma vigente** antes de implementar:

- número de vias e destino de cada via (retenção pela farmácia, devolução ao paciente com carimbo);
- validade da receita (a lembrança é de 10 dias a partir da emissão para antimicrobianos);
- dados do paciente exigidos (nome completo, idade, endereço?), do prescritor (nome, conselho, endereço profissional, telefone) e da data;
- como identificar o medicamento (nome genérico/DCB, concentração, forma, posologia, quantidade, duração do tratamento);
- quais classes entram: só antibacterianos sistêmicos ou também antifúngicos, antivirais e antiparasitários (hoje só antibacterianos são detectados);
- demais tipos (Notificação de Receita A, B, B2, Especial de retinoides e de talidomida; Controle Especial de 2 vias) e suas exigências.

### 12.4 Próximos passos possíveis

- Receber do responsável a tabela "tipo/classe → campos obrigatórios e layout".
- Criar o enum de tipo de impressão e a sugestão automática pelo conteúdo da receita.
- Implementar o modelo "Com retenção" primeiro (antimicrobianos), depois os demais, um por vez.

## 13. Alterações futuras

Itens discutidos e **ainda não implementados**. Nenhum código foi alterado por causa desta seção.

### 13.1 Verificação clínica de dose máxima (problema 1)

Discussão em aberto com o responsável pelo projeto; falta decidir antes de implementar.

**Dados que existem hoje**

| Onde | Campo | Formato |
|---|---|---|
| Catálogo local (`medications`, `MedicationManager`) | `max_daily_dose`, `pediatric_dose`, `clinical.maxDose`, `clinical.stdDose` (mg/kg) | texto livre ("4 g/dia", "30-50 mg/kg/dia") |
| Perfis clínicos (`substance_groups` e `medication_profiles`, enriquecidos por IA) | `treatment_protocols[].dosing.max_daily_dose`, com `regimen_structured` (`dose_value`, `dose_unit`, `frequency_hours`, `formula_per_kg`), faixa etária e ajuste renal/hepático | `max_daily_dose` em texto; o restante estruturado |
| Catálogo global (CMED) | nenhum | — |

O módulo de receitas **não lê** os perfis clínicos hoje.

**Obstáculos**

- O limite está em texto livre; a comparação exige número e unidade.
- A dose da receita é "N comprimidos por intervalo"; converter para mg/dia exige a concentração do produto, também em texto
  ("500 mg", "400+80 mg", "125 mg/5 mL"). Associações têm limite por substância.
- "Se necessário" e "uso contínuo" não permitem calcular doses por dia.
- O limite varia por população (criança em mg/kg, idoso, função renal ou hepática) e às vezes por indicação. Peso e idade do paciente já existem no sistema.
- O conteúdo dos perfis vem de IA; limite errado ou inventado pode induzir ao erro. Existe uma fila de revisão (`AiReviewQueuePage`).

**Riscos a pesar**

- Falsa segurança: ausência de alerta não significa dose segura; a tela deve distinguir "dentro do limite" de "sem dado de dose máxima".
- Fadiga de alertas.
- Responsabilidade: é apoio à decisão clínica; confirmar com o responsável técnico/regulatório se há exigência de enquadramento, fonte e versionamento.

**Caminho sugerido (a validar)**

1. Dado: campo estruturado por princípio ativo no nível do `substance_groups`, por exemplo `max_daily_dose: { value, unit }` por população
   (dose máxima é propriedade da substância, não da marca).
2. Fonte: cadastro por equipe clínica com referência (bula, formulário terapêutico); sugestão por IA só com revisão obrigatória, reaproveitando a fila existente.
3. Comportamento: aviso com justificativa registrada no item, sem bloqueio.
4. Piloto: adultos, limite em mg/dia, poucos medicamentos (ex.: alto risco, ou os mais prescritos), com silêncio claro onde não há dado.
5. Depois: pediátrico por kg, ajuste renal e soma da mesma substância entre itens da receita.

**Decisões pendentes do responsável**

1. Onde o dado deve morar: `substance_groups` (sugerido) ou catálogo local?
2. Quem cadastra e revisa; sugestão por IA é aceitável com revisão?
3. Aviso com justificativa, só aviso, ou bloqueio?
4. O piloto cobre só adultos? Quais medicamentos primeiro?
5. Sem dado de dose máxima: aviso discreto ou silêncio?
6. Somar doses de itens diferentes com a mesma substância na mesma receita?

**Pré-requisito já pronto:** posologia estruturada (problema 2) fornece dose, unidade, via, frequência e duração; `posology.in_sync`
indica quando o texto impresso ainda corresponde à estrutura.

### 13.2 Modelos de receita por tipo

Ver seção 12 (terceiro modelo "com retenção" e demais tipos; depende da tabela tipo/classe → campos obrigatórios).

### 13.3 Outras pendências registradas neste documento

| Tema | Onde está descrito |
|---|---|
| Imprimir tarja e registro ANVISA no papel | seção 11.5 e problema 17 |
| Revisão regulatória de `getTipoReceita` (listas A/B, C2/C3, tarja azul, antifúngicos/antivirais/antiparasitários) | seção 7 |
| Conferir o formato real de `therapeutic_class` da CMED com dados | seção 7 |
| Quem grava `institutions/{id}/standardized_medications` (não há escrita no repositório) | seção 11.1 e problema 19 |
| `protocols` do catálogo local ainda reescrevível por qualquer logado; implantar regras de `medications` junto com o hosting | problema 23 |
| Atributos `data-*`, módulos fora do modal e fluxo hospitalar sem revisão de escape de HTML | problema 22 |
| `DoctorTemplateEngine.resolveUrgencyItem` só detecta `"[Erro]"` | seção 10 |
| Fluxo hospitalar, `medication_profiles` e demais partes do `MedicationManager` não analisados | seção 11.6 |
| Teste em navegador do modal, da posologia estruturada e da impressão | descrições dos PRs da série (teste em navegador não feito) |

### 11.11 QR de verificação e identificação sem CPF (Fase 2)

Ao imprimir, o modal registra os documentos no servidor e a folha sai com QR + código curto + hash (detalhes em `docs/receita-qrcode-validacao.md`, seção 11). Sem conexão, imprime sem QR (faixa "sem verificação eletrônica").
Sem CPF do paciente em medicamento controlado, a receita aceita **passaporte** (estrangeiro) ou **justificativa da ausência do documento**; o campo aparece sob o cabeçalho quando o CPF é exigido e não foi informado.

**CPF do prescritor na impressão:** sai só no documento que o exige (anabolizante, lista C5); nos demais documentos da prescrição não é impresso.

### 11.12 Página de verificação do QR (Fase 3)

O QR da receita abre `/v/{código}`: a página pública mostra se a receita é válida, expirada, cancelada ou substituída, com tipo, emissão, validade, médico, unidade, iniciais do paciente, medicamentos com quantidades e hash (detalhes em `docs/receita-qrcode-validacao.md`, seção 12). Não mostra CPF, endereço, CID nem posologia.

### 11.13 Aviso de assinatura digital e QR opcional

A receita impressa e a página de verificação informam se há **assinatura digital** do médico. Hoje nenhuma receita é assinada digitalmente: o aviso diz "NÃO — válida somente com assinatura manuscrita do médico". A tela "Documentos desta prescrição" tem a caixa "Imprimir com QR de verificação" (padrão ligada); desligada, sai só o papel para assinar à mão. Detalhes em `docs/receita-qrcode-validacao.md`, seção 13.

### 11.14 Cancelar, substituir e expirar o QR (Fase 4)

Na lista de receitas com QR aparece o selo **QR** e o botão **🚫 Cancelar QR** (motivo obrigatório; só o médico que emitiu). Excluir uma receita cancela o QR antes; se não for possível, o sistema pergunta se deve excluir mesmo assim. Editar e reimprimir com conteúdo diferente substitui o documento anterior do mesmo tipo (a página mostra "SUBSTITUÍDA"). A validade vence sozinha (EXPIRADA). Detalhes em `docs/receita-qrcode-validacao.md`, seção 14.

## Tipo de receita pelo princípio ativo e busca tolerante a erro

**Problema.** A tabela CMED só traz a *tarja* (`control_type` = "Tarja Vermelha"/"Tarja Preta"); não traz a lista da Portaria 344/98. Por isso a sibutramina (B2) e a trazodona (C1) chegavam como "Tarja Vermelha" = Receituário Simples. Os testes e a verificação das fontes mostraram que o problema era de **dados** (a lista não existe na CMED), não da lógica de `getTipoReceita`, que já trata B1, C1 etc. quando o código vem no `control_type`.

**Correção.** `utils/controlledSubstances.js` completa a lista pelo princípio ativo (`name`, `substances_detailed`, `ingredients`), usando `data/portaria344.js`, gerado do Anexo I da Portaria 344/98 conforme a **RDC 999/2025 (24/11/2025)** (`scripts/gerar-listas-portaria344.py`). `resolveControlType` (`utils/controlType.js`) devolve, por exemplo, `"Tarja Vermelha · B2"`: a tarja da CMED é mantida e o código da lista é acrescentado. **O código que o catálogo já informa nunca é trocado.** Resultado: `getTipoReceita`, `getReceitaBadge`, `naturalGroup` (documentos por tipo), CPF do paciente (`exigeCpfPaciente`) e o aviso da impressão passam a enxergar a lista sem outra mudança.

- Casa por *palavra inteira* do princípio ativo, sem acento/maiúsculas; sais e hidratos não atrapalham ("Cloridrato de Sibutramina Monoidratado" → Sibutramina). Associação de listas diferentes: vale a mais restritiva.
- **A2** (tramadol, codeína, nalbufina...): preparações até 100 mg por unidade (nalbufina até 10 mg) são Receita de Controle Especial pelo Adendo; o sistema usa **C1**. Doses maiores exigiriam Notificação A (conferir à mão).
- **Sem fallback** (vale o que o catálogo disser): formas tópicas/oftálmicas/otológicas (Adendos da C1, C2 e C5: venda sem retenção) e as exceções nominais loperamida, benzidamina e tetracaína.
- Itens **já gravados** em receitas antigas não são reclassificados (o grupo vem do `catalog.control_type` gravado), para não alterar documentos já emitidos/assinados. Favoritos antigos e padronizados são corrigidos na exibição, pois o princípio ativo está no documento.
- Lista completa antes/depois: `docs/receita-tipo-por-substancia.md` (gerada por `scripts/relatorio-tipo-receita.mjs`). Imagem: `docs/antes-depois-tipo-receita.png`.
- **As listas mudam por RDC da Anvisa.** Ao sair nova atualização do Anexo I: baixar o texto, rodar `scripts/gerar-listas-portaria344.py` e `scripts/gerar-vocabulario-medicamentos.mjs`, rodar os testes e atualizar a norma/data acima.

**Busca tolerante** (`utils/medFuzzy.js`, usada por `medicationSearchService.js` e pelo catálogo local do `PrescriptionModal`): sem acento, palavras em qualquer ordem, prefixo, erro de digitação (distância de edição com troca de letras vizinhas), grafia que soa igual (ph/f, c/s, z/s, y/i), nome comercial antes de princípio ativo. Favoritos, padronizados e catálogo local são ranqueados localmente. No **catálogo global** o Firestore só acha palavra *exata* em `search_terms`; quando a busca exata traz menos de 5 resultados, `searchGlobalCatalogFuzzy` consulta (a) palavras parecidas de um vocabulário de princípios ativos (`data/medVocabulary.js`, DCB + Portaria 344 + corpus; `array-contains-any`) e (b) prefixos de `trade_name_lower`/`name_lower` (marca digitada com erro), e ranqueia no cliente. **Limite conhecido:** marca com erro nas primeiras letras e fora do vocabulário só é achada se a grafia errada soar igual (ver `prefixKeys`); uma solução completa exigiria o ETL gravar um vocabulário de marcas no Firestore.

## Paginação da impressão pela altura real

`PrescriptionView.getPrintDocumentsHTML` divide os itens de cada documento em folhas (`utils/printPagination.js`):

- **Teto de medicamentos por folha**, sempre respeitado: **9 no receituário comum** (era 6) e **3 nos especiais** (os que têm o rodapé do comprador). Observações não contam e acompanham o medicamento anterior (nunca ficam sozinhas em outra folha).
- **Altura real**: além do teto, a folha quebra quando o conteúdo não cabe (posologia longa, linha de CID, várias linhas por item). A medição é feita pelo navegador, renderizando cada via num iframe escondido com o mesmo CSS (`createHeightMeasurer`, com 3 mm de folga), então assinatura, QR, rodapé e bloco do comprador ficam sempre dentro da folha. Antes, só se contavam itens e a folha podia estourar (3 controlados com posologia longa perdiam assinatura, QR e rodapé).
- **Modo compacto** (`.sheet.compact`: espaçamentos e QR menores, mesmo conteúdo): usado só quando reduz o número de folhas, porque o teto de 9 não cabe em altura com o layout normal (cabem ~5 itens curtos). Com itens de 3 linhas (marca, princípio ativo, posologia) cabem ~7 no modo compacto.
- Um medicamento maior que uma folha inteira fica sozinho na sua folha.
- Sem DOM (testes em Node) só vale o teto. Testes: `node --test public/src/utils/printPagination.test.mjs` e, no navegador, `tests/browser/printPagination.e2e.mjs`.
- **Efeito prático:** o teto é um limite máximo; na maioria dos casos a altura é que decide. Imagem: `docs/impressao-paginacao-9-itens.png`.

**Alinhamento do item na impressão:** o número do item, a 1ª linha do nome da medicação (marca + apresentação), o pontilhado e o total ficam na mesma linha (`.med-line { align-items: baseline }`); o princípio ativo vem abaixo, dentro do nome. Antes, número e total desciam para a linha do princípio ativo. Na lista da tela o número também fica na altura do nome. Imagem: `docs/impressao-alinhamento-item.png`; teste: `tests/browser/printPagination.e2e.mjs`.

**Nome da medicação (receita impressa e tela): concentração junto do nome, forma e sem quantidade por embalagem:** a linha do nome mostra a marca **com a concentração**, em negrito, e a **forma** em itálico ("**Donaren 50 mg** *Comprimido revestido*"). Em **líquidos e semissólidos** a forma leva o volume/peso do conteúdo ("**Amoxil 250 mg/5 mL** *Pó, 150 mL*", "Xarope, 60 mL", "Creme cutânea, 10 g"). Sem recipiente nem quantidade por embalagem ("cartela com 60", "frasco de vidro âmbar", "com seringa dosadora"). A linha de baixo traz só a substância ("Cloridrato de Trazodona"), sem repetir a concentração. **Associações** (várias substâncias) mantêm a marca no título e a dose de cada substância na linha de baixo ("Dipirona 300 mg + Orfenadrina 35 mg"). Sem nome comercial: "Dipirona Sódica 500 mg". Implementação: `NOME_RECEITA` (`utils/medDisplay.js`: `{ packaging: false, concentrationInTitle: true }`), usado por `printNameHtml` (impressão), `itemNameHtml` (lista da tela) e `pickedCardModel` (cartão de seleção), então tela e papel ficam iguais. A apresentação completa continua guardada em `display` (e a embalagem, usada no cálculo do Total, não muda). Reimpressões de receitas antigas seguem a regra nova, pois o texto é montado na hora. Sem forma reconhecida (0,1% do corpus depois do dicionário v4, ver seção abaixo), a abreviação crua da CMED não é impressa; texto já legível do catálogo local continua como veio. Imagens: `docs/impressao-sem-embalagem.png`, `docs/tela-mesmo-layout-da-receita.png`.

## Reconhecimento das formas farmacêuticas (apresentação da CMED)

O texto da apresentação da CMED ("20 Mg/ml Shamp CT FR Plas Opc X 100 mL") é lido por `parsePresentation` (dicionários `cmedDictionaries.js`; **duas cópias idênticas**: `public/src/utils/` e `functions/`, com o analisador espelhado em `presentationParser.js` e `functions/cmedParser.js`). Dicionário **v4**: acrescenta as abreviações que faltavam (xampu, esmalte, implante, colutório, supositório, anel vaginal, sabonete, pastilha, filme oral, goma, geleia, emplastro, DIU, sistema transdérmico, tintura, elixir, loção, líquido, curativo, esponja...), "Pó para suspensão (oral/injetável)" (antes saía só "Pó") e a normalização do ponto de abreviação ("Sol. Inj." = "Sol Inj").

Efeito no corpus (24.664 apresentações, pesadas pela frequência): sem forma reconhecida **de 0,7% para 0,1%** (179 → 28). Atenção à métrica: contando formas *distintas* o problema parecia maior (~17%), mas as raras são justamente as formas incomuns.

Na **receita e na tela** (`NOME_RECEITA`): forma curta; a via só aparece quando acrescenta (não é oral, não é a natural da forma: "Creme" já é cutâneo; "Supositório" já é retal) e **concorda em gênero** ("Gel tópico", "Pomada oftálmica", "Spray inalatório"; antes saía "Creme cutânea"). Abreviação crua da CMED sem forma reconhecida ("Cx FR Vd Amb X 5 mL") não é impressa; só "Injetável" quando dá para afirmar; texto já legível (catálogo local) continua como veio.

**Manutenção:** ao mexer nos dicionários, alterar as duas cópias e subir `DICT_VERSION`; o teste `presentationParser.test.mjs` compara dicionários e resultados dos dois analisadores em todo o corpus. O backend só passa a gravar o `parsed` novo no próximo *reparse* (`cmedReparse`) depois de um deploy das Functions; o frontend já usa o novo analisador no deploy do hosting.

## Identificadores guardados no item (receita e modelo)
Item escolhido no catálogo guarda em `item.catalog` (invisível ao médico; modelos copiam o item inteiro):
- `id`: código do medicamento (`medication_profiles/{med_id}`); `source`, `registro_anvisa` etc. como antes.
- `ativos_ids`: um `a_<slug>` por ativo (de `regexmed.ativos`, sem veículo); `associacao_id`: `x_<slug>__<slug>` quando há 2+ ativos. São os ids de `active_catalog` (`functions/catalogoAtivos.js`; paridade conferida em `genericSearch.test.mjs`).
- `ativo_catalogo_id`: ficha do catálogo de ativos quando o item foi escolhido "por princípio ativo (genérico)".
- `primary_substance_id` e `substance_ids`: ids da coleção `substances` (`cmed.*`, preenchidos pelo backfill).
Itens de texto livre e receitas/modelos antigos não têm esses campos (continuam válidos); não há migração automática.
