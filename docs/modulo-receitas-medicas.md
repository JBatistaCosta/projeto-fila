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
| 2 | `catalog` (catálogo local) | `medications` (injetado em `PrescriptionModal`, não em `searchMedications`) |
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
`parseTotalString` faz o caminho inverso (usado ao editar item e ao carregar protocolos).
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
  isObs: false
}
```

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
- Tarja e tipo de receita são inferidos de `control_type` (`getTarjaInfo`, `getTipoReceita`).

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
