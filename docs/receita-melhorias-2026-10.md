# Receita médica: melhorias de outubro/2026 (tipo de receita, busca, impressão)

Resumo, decisões, fontes e manutenção do conjunto de mudanças feito em 13–15/10/2026 na tela **Nova Prescrição** e na **receita impressa**. Os detalhes técnicos de cada ponto também estão em `docs/modulo-receitas-medicas.md` (seções "Tipo de receita pelo princípio ativo e busca tolerante a erro", "Paginação da impressão pela altura real", "Nome da medicação" e "Reconhecimento das formas farmacêuticas").

## 1. O que mudou (PRs mergeados na `main`)

| PR | Tema | Resumo |
|---|---|---|
| #65 | Tipo de receita + busca | Lista da Portaria 344/98 pelo princípio ativo; busca tolerante a erro de digitação |
| #69 | Impressão | Paginação pela altura real, teto de itens por folha, modo compacto; número/nome/total na mesma linha |
| #70 | Impressão | Linha pontilhada na base (linha de base) do texto da medicação |
| #71 | Nome da medicação | "Donaren 50 mg" (concentração junto do nome), só a forma, sem quantidade por embalagem; tela igual à receita |
| #72 | Formas farmacêuticas | Dicionário v4 da CMED: reconhecimento de xampu, esmalte, implante etc. |

## 2. Tipo de receita pelo princípio ativo (Portaria 344/98)

- **Problema:** a tabela CMED só traz a tarja ("Tarja Vermelha"), nunca a lista da Portaria 344. Sibutramina (B2) e trazodona (C1) saíam como "Receituário Simples". O problema era de **dados**, não da lógica de `getTipoReceita`.
- **Fontes conferidas:** Anexo I da Portaria SVS/MS 344/98 conforme **RDC 936/2024** e **RDC 999/2025 (24/11/2025)**, texto da Anvisa. **Sibutramina → Lista B2** (Notificação de Receita B). **Trazodona → Lista C1** (Receita de Controle Especial). A lista C1 tem 212 substâncias (antidepressivos, antipsicóticos, antiepilépticos, pregabalina etc.) e todas passaram a ser reconhecidas.
- **Como funciona:** `utils/controlledSubstances.js` + `data/portaria344.js` (gerado de `scripts/gerar-listas-portaria344.py`) completam o código da lista pelo princípio ativo (palavra inteira, sem acento; vale a lista mais restritiva em associações). `resolveControlType` devolve, por exemplo, `"Tarja Vermelha · B2"`; **o código que o catálogo já informa nunca é trocado**. `getTipoReceita`, selos, agrupamento de documentos e CPF obrigatório passam a enxergar a lista.
- **Exceções do Adendo (sem fallback):** formas tópicas/oftálmicas/otológicas, loperamida, benzidamina, tetracaína. **A2** (tramadol, codeína, nalbufina): até 100 mg por unidade (nalbufina 10 mg) é Receita de Controle Especial, tratado como **C1**; dose maior exigiria Notificação A (conferir à mão).
- **Receitas já gravadas não são reclassificadas** (vale o `catalog.control_type` gravado), para não alterar documentos já emitidos ou assinados.
- **Lista completa antes/depois:** `docs/receita-tipo-por-substancia.md` (474 substâncias, 471 mudam de tipo), gerada por `scripts/relatorio-tipo-receita.mjs`. Imagem: `docs/antes-depois-tipo-receita.png`.
- **As listas mudam por RDC da Anvisa.** Para atualizar: baixar o texto do Anexo I, `pdftotext -layout RDC.pdf rdc.txt`, rodar `python3 scripts/gerar-listas-portaria344.py rdc.txt "RDC NNN/AAAA" AAAA-MM-DD`, `node scripts/gerar-vocabulario-medicamentos.mjs`, `node scripts/relatorio-tipo-receita.mjs` e os testes.

## 3. Busca tolerante a erro

- `utils/medFuzzy.js` (sem dependências): sem acento, prefixo, palavras em qualquer ordem, erro de digitação (distância de edição com troca de letras vizinhas), grafia que soa igual em português (ph/f, c/s, z/s...), nome comercial antes do princípio ativo.
- Favoritos, padronizados e catálogo local são ranqueados no cliente. No **catálogo global** o Firestore só acha palavra exata em `search_terms`; quando a busca exata traz menos de 5 resultados, `searchGlobalCatalogFuzzy` consulta palavras parecidas de um vocabulário (`data/medVocabulary.js`) com `array-contains-any` e prefixos de `trade_name_lower`/`name_lower`, e ranqueia no cliente.
- **Não foi testada contra o Firestore real** (sem acesso); a lógica de ranqueamento tem testes. **Limite:** marca digitada errada nas primeiras letras e fora do vocabulário só é achada se soar igual. Uma solução completa exigiria o ETL gravar um vocabulário de marcas no Firestore.

## 4. Impressão: paginação, alinhamento e nome da medicação

- **Paginação** (`utils/printPagination.js` + `PrescriptionView`): teto de medicamentos por folha, **9 no receituário comum** e **3 nos especiais**, sempre respeitado; além do teto, a folha quebra pela **altura real**, medida no navegador num iframe escondido com o mesmo CSS (folga de 3 mm). Assinatura, QR, rodapé e bloco do comprador ficam sempre dentro da folha (antes, 3 controlados com posologia longa os perdiam). **Modo compacto** (`.sheet.compact`) só quando reduz o número de folhas. Observações acompanham o medicamento anterior.
- **Alinhamento:** `.med-line { align-items: baseline }`: número, nome, pontilhado e total na mesma linha; o pontilhado fica na linha de base do texto (sem deslocamento).
- **Nome da medicação** (receita e tela, `NOME_RECEITA` em `utils/medDisplay.js`): `Donaren 50 mg` + forma em itálico; a linha de baixo traz só a substância. **Associações** mantêm a dose de cada substância na linha de baixo. Em **líquidos e semissólidos** a forma leva o volume/peso do conteúdo ("Xarope, 60 mL"). Sem recipiente nem quantidade por embalagem. O cálculo do Total não muda.
- **Formas farmacêuticas:** dicionário **v4** nos dois lados (`public/src/utils/` e `functions/`, idênticos). Sem forma reconhecida: **0,7% → 0,1%** do corpus (pesado pela frequência; contando formas distintas parecia ~17%, mas as raras são as incomuns). "Pó para suspensão oral" (147 apresentações) deixou de sair só "Pó". A via só aparece quando acrescenta e concorda em gênero ("Gel tópico", "Pomada oftálmica"). Abreviação crua da CMED sem forma reconhecida não é impressa.
- Imagens: `docs/impressao-paginacao-9-itens.png`, `docs/impressao-alinhamento-item.png`, `docs/impressao-pontilhado-base.png`, `docs/impressao-sem-embalagem.png`, `docs/tela-mesmo-layout-da-receita.png`.

## 5. Testes

- Unitários: `node --test public/src/utils/*.test.mjs public/src/ui/*.test.mjs` (**282** passando na `main`). Incluem sibutramina/trazodona e os casos negativos, agrupamento de documentos, CPF obrigatório, busca com erro de digitação, paginação e a **paridade dos analisadores front × backend** sobre o corpus inteiro (`presentationParser.test.mjs`).
- Navegador: `tests/browser/printPagination.e2e.mjs` (paginação por altura, tetos 9/3, alinhamento, pontilhado). Como rodar: ver cabeçalho do arquivo (precisa de `playwright-core` e Chromium, `PW_CHROMIUM=...`).

## 6. Publicação (deploy)

- Workflow manual **Deploy to Firebase (manual)** (`.github/workflows/deploy-firebase.yml`, `workflow_dispatch`) com `targets=hosting`. Não há deploy automático.
- Deploys de hosting feitos neste trabalho: #65 (run 37), #69 (run 39), #70 (run 41) e o desta rodada (#71 + #72 + esta documentação).
- Depois de um deploy, recarregar com **Ctrl+Shift+R** para não ver a versão em cache.
- **Functions não foram publicadas.** O backend (`functions/cmedParser.js`, `cmedDictionaries.js`) já está em v4 no código, mas só passa a gravar o `parsed` novo quando as Functions forem publicadas e o reprocessamento (`cmedReparse`) rodar. O frontend já usa o analisador novo desde o deploy do hosting.

## 7. Pendências e decisões em aberto

- **PR #68** (rascunho): só imagens da análise de layout e a proposta de desenho da lista de resultados (`docs/analise-layout/`).
- **Proposta de desenho** (aguardando decisão): na lista de resultados da busca, linha `Fabricante · Categoria` e selo Referência/Genérico/Similar; fabricante no cartão de seleção. O selo de tipo depende de o dado chegar até a tela (a confirmar).
- **Melhorias da análise de layout ainda não feitas:** princípio ativo em destaque, validade e faixa do tipo de documento na impressão; selo de tipo de receita completo ("B2 · Notificação B") e resumo dos documentos gerados na tela; repetir o aviso de CPF obrigatório junto da lista de itens; botões do rodapé mais claros.
- **A conferir nas normas antes de implementar:** quantidade por extenso nas notificações; termo de responsabilidade do prescritor para sibutramina (RDC 52/2011, citado em artigo acadêmico, **não confirmado em texto oficial**); validade por tipo de receita; endereço do paciente obrigatório em controlados.
- **Limites conhecidos do analisador de apresentações:** 28 apresentações do corpus seguem sem forma (já sem forma na própria CMED); duas tinturas antigas apareciam como "Comprimido" antes do v4 (corrigido pelo dicionário).
- **Impressão em impressora/PDF real:** testada apenas no motor do navegador; conferir na primeira receita real.

## 8. Capitalização dos nomes (preposições e siglas)

- **Sintoma:** a receita impressa e a lista da tela mostravam "Cloridrato **De** Trazodona" e "Donaren **Xr**", "**Bd**". Causa: esses textos vinham do nome gravado no catálogo **sem passar pelo formatador**, que só a busca usava; e a lista de siglas não tinha XR, MR etc. No corpus, 389 dos 4.497 nomes distintos tinham "De/Do/Da/Com/Para" com inicial maiúscula.
- **Substância (DCB)** — `formatMedicalName` (`public/src/utils/medicalName.js`, módulo puro; `catalogModule.js` reexporta): preposições e conectivos em minúsculas exceto na 1ª palavra ("Cloridrato de Trazodona"); siglas em maiúsculas (XR, XL, SR, MR, ER, CR, LA, LP, AP, CD, HCT, ODT, HFA, AAS, DC, BD...); "A"/"O" no **fim** do nome são letras ("Vitamina A"); formas em minúsculas mesmo com acento ("injetável", "mastigável": antes nunca casavam porque o código removia as letras acentuadas).
- **Nome comercial (marca)** — `formatBrandName`, **conservador**: marca é grafia própria e pode ter minúscula/mistura intencional. Texto cru da CMED em CAIXA ALTA vira Title Case ("DONAREN XR" → "Donaren XR"); texto que já tem minúsculas é **respeitado** ("iFood", "dexaMETASONA"): só se corrigem preposições e siglas conhecidas ("Donaren Xr" → "Donaren XR", "Bd" → "BD"). Siglas ambíguas em marcas (LA, AP, CD, CR: "La Roche") não são forçadas. **Limite:** a CMED grava tudo em caixa alta, então a grafia exata de uma marca com minúscula não é recuperável pelo texto; se precisar, a solução é uma lista curada de grafias de marca (pedir ao responsável).
- **Onde se aplica:** `medDisplayLines` (receita impressa, lista de itens e cartão de seleção: marca com `formatBrandName`, substância/genérico com `formatMedicalName`; concentrações e texto digitado à mão **não** são alterados) e os resultados da busca. No backend, `formatMedicalName` e `formatTradeName` em `functions/cmedTransform.js` (usados também por `runReformatNames.js`) seguem as mesmas regras; **testes comparam front × backend nos 4.497 nomes do corpus**.
- **Dados já gravados:** a correção vale na exibição, sem reprocessar o catálogo. Para corrigir o dado em si, depois de publicar as Functions, rodar `runReformatNames`.
- **Manutenção:** novas siglas entram em `MEDICAL_UPPERCASE` (e em `MARCA_UPPERCASE` se valerem para marca) **nos dois lados** (`medicalName.js` e `cmedTransform.js`); `medicalName.test.mjs` confere a paridade.
- **Defeito de layout corrigido junto:** formas longas ("Comprimido revestido liberação prolongada", 680 apresentações) empurravam o total para fora da caixa na impressão. `.med-name` agora encolhe e quebra linha (máx. 64% da largura) e o pontilhado mantém largura mínima; teste de navegador cobre. Imagem: `docs/impressao-capitalizacao-nomes.png`.

## Copiar receita em texto para o prontuário (19/10/2026)
Botão **COPIAR TEXTO** no rodapé da tela de prescrição (`PrescriptionModal.copyPrescriptionText`). Copia para a área de transferência, uma medicação por bloco:

```
1. Dipirona 500 mg ............................... 20 comprimidos
   Tomar 1 comprimido a cada 6 horas se dor.
```
- Nome e concentração iguais aos da receita impressa (`NOME_RECEITA`); quantidade = campo Total (`item.total`); posologia = `item.usage`, com ponto final.
- Observações saem sem número (`Título: texto.`) e não quebram a numeração.
- Lógica em `public/src/utils/receitaTexto.js` (testes `receitaTexto.test.mjs`). Não grava nada e não conta como emissão da receita.
