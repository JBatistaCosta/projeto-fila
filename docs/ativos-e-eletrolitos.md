# Ativos por componente, sais e eletrólitos (mEq)

Decisões de 17/10/2026. Código: `functions/ativos.js` (testes em `functions/ativos.test.js`). Simulação somente leitura: `scripts/simular-ativos.mjs` (workflow `simular-ativos.yml`). Nada disso altera o nome da medicação.

## O que é
Para cada nome do sistema (`regexmed.name`) o módulo deriva uma lista de **ativos**, um por componente da composição. Cada item guarda `nome` (ativo base, ex.: Metformina), `sal` (ex.: Cloridrato), `forma_salina` (texto original), `hidratacao`, `tipo` (`ativo`, `eletrolito` ou `biologico`), `regra` e `confianca`. O Sync grava `regexmed.ativos` (e `ativos_confianca`, `ativos_origem: 'regra'`) **só quando a confiança é alta ou média** (`ATIVOS_CONFIANCA_GRAVADA` em `medicationProfiles.js`; a média foi liberada em 17/10/2026 depois da revisão); `revisar` e `sem_ativo` esperam revisão. Perfis com `ativos_origem: 'manual'` nunca são sobrescritos, e se o nome mudar e a regra perder a certeza, o que a própria regra gravou é removido.

Por que guardar o sal: a fração de base do fármaco depende do sal (ex.: cloridrato de metformina tem menos base por grama que a base livre), então o cálculo de dose por base precisa do sal. Para eletrólitos o sal é o próprio composto.

## Eletrólitos: g → mEq
`mEq/g = valência × 1000 ÷ massa molar`. A massa molar **inclui a água de cristalização**, por isso:
1. Se o nome do catálogo diz a hidratação ("Heptaidratado", "Anidro"), vale o nome.
2. Se não diz, vale a **forma comercial padrão** da tabela `ELETROLITOS` (campo `hidratado_padrao`).
3. Sem padrão conhecido, a massa fica em branco e o item vai para revisão (nunca chutar).

| Composto | Forma padrão | Massa molar (g/mol) | mEq/g | Base da escolha |
|---|---|---|---|---|
| Cloreto de sódio | anidro | 58,44 | 17,11 | sal anidro |
| Cloreto de potássio | anidro | 74,55 | 13,41 | sal anidro |
| Bicarbonato de sódio | anidro | 84,01 | 11,90 | sal anidro |
| Acetato de sódio | **anidro** | 82,03 | 12,19 | rótulo: 164 mg/mL = 2 mEq/mL (base anidra) |
| Acetato de potássio | anidro | 98,14 | 10,19 | sal anidro |
| Lactato de sódio | anidro | 112,06 | 8,92 | sal anidro |
| Carbonato de cálcio | anidro | 100,09 | 19,98 | sal anidro |
| Cloreto de cálcio | di-hidratado | 147,01 | 13,60 | ampola 10%: 100 mg/mL = 1,36 mEq/mL |
| Gluconato de cálcio | **anidro** | 430,37 | 4,65 | rótulo: 100 mg/mL = 0,465 mEq/mL (9,3 mg de Ca) |
| Sulfato de magnésio | heptaidratado | 246,48 | 8,11 | ampola 50%: 500 mg/mL = 4,06 mEq/mL |
| Cloreto de magnésio | hexaidratado | 203,30 | 9,84 | forma comum (sem rótulo conferido) |
| Citrato de sódio | di-hidratado | 294,10 | 10,20 | forma comum (sem rótulo conferido) |
| Citrato de potássio | monoidratado | 324,41 | 9,25 | forma comum (sem rótulo conferido) |

**Atenção ao gluconato de cálcio e ao acetato de sódio.** Os rótulos declaram o teor na base anidra; se o produto da sua farmácia declarar a forma hidratada, o nome do catálogo deve trazer a hidratação para valer sobre o padrão. Eletrólitos com duas formas no mercado são o principal risco de erro por um fator de ~1,04 a 1,7.

## Referências (consultadas em 17/10/2026)
Massas molares (PubChem, National Library of Medicine; conferidas uma a uma e iguais às da tabela):
- Cloreto de sódio [CID 5234](https://pubchem.ncbi.nlm.nih.gov/compound/5234) · Cloreto de potássio [CID 4873](https://pubchem.ncbi.nlm.nih.gov/compound/4873) · Bicarbonato de sódio [CID 516892](https://pubchem.ncbi.nlm.nih.gov/compound/516892) · Carbonato de cálcio [CID 10112](https://pubchem.ncbi.nlm.nih.gov/compound/10112)
- Acetato de potássio [CID 517044](https://pubchem.ncbi.nlm.nih.gov/compound/517044) · Lactato de sódio [CID 23666456](https://pubchem.ncbi.nlm.nih.gov/compound/23666456) · Acetato de sódio [CID 31372](https://pubchem.ncbi.nlm.nih.gov/compound/31372) (tri-hidratado [CID 23665404](https://pubchem.ncbi.nlm.nih.gov/compound/23665404), 136,08)
- Sulfato de magnésio [CID 24083](https://pubchem.ncbi.nlm.nih.gov/compound/24083) (heptaidratado [CID 24843](https://pubchem.ncbi.nlm.nih.gov/compound/24843), 246,48) · Cloreto de magnésio [CID 5360315](https://pubchem.ncbi.nlm.nih.gov/compound/5360315) (hexaidratado [CID 24644](https://pubchem.ncbi.nlm.nih.gov/compound/24644), 203,30)
- Cloreto de cálcio [CID 5284359](https://pubchem.ncbi.nlm.nih.gov/compound/5284359) (di-hidratado [CID 6093260](https://pubchem.ncbi.nlm.nih.gov/compound/6093260), 147,01) · Gluconato de cálcio [CID 9290](https://pubchem.ncbi.nlm.nih.gov/compound/9290) (monoidratado [CID 23724989](https://pubchem.ncbi.nlm.nih.gov/compound/23724989), 448,39)
- Citrato de sódio [CID 6224](https://pubchem.ncbi.nlm.nih.gov/compound/6224) (di-hidratado [CID 71474](https://pubchem.ncbi.nlm.nih.gov/compound/71474), 294,10) · Citrato de potássio [CID 13344](https://pubchem.ncbi.nlm.nih.gov/compound/13344) (monoidratado [CID 2735208](https://pubchem.ncbi.nlm.nih.gov/compound/2735208), 324,41)

Rótulos que fixam a base do cálculo (bulas de outros países; as bulas brasileiras dos produtos usados aqui ainda precisam ser conferidas):
- Sulfato de magnésio 50%, Pfizer/Hospira: [rótulo](https://labeling.pfizer.com/ShowLabeling.aspx?id=4511) (500 mg/mL do heptaidratado; 4,06 mEq/mL).
- Gluconato de cálcio 10%, Fresenius Kabi: [bula](https://www.Fresenius-Kabi.com/en-ca/documents/Calcium-Gluconate-ENG-v6-022720.pdf) (100 mg/mL; 9,3 mg ou 0,465 mEq de cálcio/mL).
- Acetato de sódio concentrado, Pfizer/Hospira: [rótulo](https://labeling.pfizer.com/ShowLabeling.aspx?id=4598) (164 mg/mL anidro = 2 mEq/mL de sódio e acetato); a bula australiana DBL traz o equivalente tri-hidratado (272,16 mg/mL).
- Cloreto de cálcio 10%, Medsafe (Nova Zelândia): [datasheet](https://www.medsafe.govt.nz/Profs/Datasheet/c/Calciumchlorideinj.pdf) (1 g do di-hidratado/10 mL; 1,36 mEq/mL).

## Diluições e concentração (`functions/solucoes.js`)
A concentração ("0,9%", "9 mg/mL") é da **apresentação**, não do ativo, então não entra no nome nem em `ativos`. `mgPorMl` lê "0,9%", "9 mg/mL", "6 g/L" e "10 g/100 mL" (devolve vazio se não entender, sem chutar). `mEqPorMl(composto, mg/mL)` usa o mEq/g do ativo: NaCl 0,9% = 9 mg/mL → 0,154 mEq/mL (154 mEq/L de Na⁺); ampola NaCl 20% = 3,42 mEq/mL; sulfato de magnésio 50% = 4,06 mEq/mL (igual ao rótulo); cloreto de cálcio 10% = 1,36 mEq/mL (igual ao rótulo).

**Apelidos de soros** (`APELIDOS_SOROS`, só para busca e rótulo, sem alterar nome): soro fisiológico = cloreto de sódio 0,9%; soro glicosado = glicose 5%; Ringer lactato = NaCl 6 g/L + KCl 0,3 g/L + CaCl₂·2H₂O 0,2 g/L + lactato de sódio 3,1 g/L (composição USP; o cálculo dá Na ≈ 130, K ≈ 4, Ca ≈ 2,7 mEq/L, como no rótulo). A lista é editável.

## Pendências
- Conferir com as bulas brasileiras (Anvisa/Bulário) os produtos efetivamente dispensados, principalmente gluconato de cálcio, acetato de sódio, cloreto de magnésio e citratos.
- Lítio, bário, alumínio e zinco saíram da classe `eletrolito` (seguindo a sugestão; o composto inteiro é o ativo, sem mEq). "Alendronato de Sódio" segue como "Alendronato" até decisão.
- Os de confiança `revisar` que sobraram (plantas, vacinas, interferons, extratos, água, antiácidos longos) esperam a tela de edição manual; a média já é gravada. Ésteres de sal ("Fosfato Dissódico de X"), "Maleato Ácido de X", sais de ferro e o aviso "(port. 344/98 ...)" já são tratados pela regra. O catálogo escreve "Gliconato" (com i); `chaveEletrolito` trata como gluconato.
- Tela para o João corrigir um ativo à mão (grava `ativos_origem: 'manual'`).

## Edição manual (modal do medicamento)
No modal do medicamento (MedicationProfileModal), o bloco **Ativos principais** mostra `regexmed.ativos` e a origem (automático com a confiança, ou editado à mão). **Editar** abre uma linha por componente (ativo, sal, hidratação, tipo; para eletrólito também íon, valência e massa molar, com o mEq/g calculado ao digitar). **Salvar** grava `ativos`, `ativos_origem: 'manual'` e `ativos_confianca: 'manual'`, e o Sync nunca mais mexe nesse perfil. **Voltar ao automático** apaga os três campos e o próximo Sync recalcula pela regra (só grava se a confiança for alta ou média). Regras de validação em `public/src/utils/ativosManual.js` (testes em `ativosManual.test.mjs`); componente em `public/src/ui/AtivosEditor.js` (teste de navegador em `tests/browser/ativosEditor.e2e.mjs`). Só quem pode escrever em `medication_profiles` (SuperAdmin) consegue salvar.


## Cátion e ânion separados (`ions`)
Cada eletrólito grava também `ions`: lista com o cátion (ex.: Na, carga +1) e o ânion (ex.: Cl, carga −1), cada um com `mEq_por_g`. Como as cargas se equilibram, os dois valores são iguais; ficam separados para somar cada íon sozinho nos cálculos. Os campos antigos (`ion`, `valencia`, `massa_molar`) continuam. Vale para cloreto, bicarbonato, acetato, lactato, gluconato, sulfato, carbonato, citrato e iodeto. O motor está em `functions/ativos.js` (`ionsDoEletrolito`) e a cópia da edição manual em `public/src/utils/ativosManual.js`; alterar os dois lados.

Compostos adicionados à tabela (valores por soma de massas atômicas, a conferir com as bulas): hidróxido de sódio (40,00), de potássio (56,11) e de magnésio (58,32), óxido de magnésio (40,30), gluconato de sódio (218,14), acetato de magnésio (142,39) e glicerofosfato de sódio (216,04). Os dois últimos não têm hidratação padrão: o mEq só sai quando o nome diz a hidratação. Eletrólito sem massa molar fica com confiança "média" (o ativo é gravado, sem mEq).

## Calorias, osmolaridade e soluções padrão (`functions/solucoes.js`)
Primeira etapa (só o motor de cálculo, ainda **não** grava nada no Sync): `calcularSolucao` recebe `[substância, g/L]` e devolve kcal/L, osmolaridade teórica (mOsm/L) e mEq/L por íon.
- Energia: glicose monoidratada 3,4 kcal/g; anidra 4,0 kcal/g (a conferir com João antes de ligar ao Sync).
- Osmolaridade: ideal (cada partícula conta 1; NaCl = 2, CaCl₂ = 3). Valor teórico, não substitui o rótulo.
- Soluções padrão (composição em g/L, com apelidos só para busca): soro fisiológico 0,9%, glicosado 5% e 10%, glicofisiológico, Ringer com lactato.
- Conferência: glicofisiológico dá 170 kcal/L, ~560 mOsm/L e Na⁺/Cl⁻ ~154 mEq/L (igual à tabela do blog Dr. Consulta).

### Etapa A no Sync: `regexmed.calculo`
O Sync grava `regexmed.calculo` (volume, kcal/L, kcal por embalagem, osmolaridade teórica, mEq/L por íon, `base`) só quando os dados da CMED são seguros; senão o campo é apagado/fica em branco.
- **Uma substância** reconhecida (glicose, NaCl, KCl, lactato/bicarbonato/acetato de Na, acetato de K) com concentração em %, mg/mL, g/mL ou g/L e volume na apresentação.
- **Mistura**: só se coincide (±2%) com uma solução padrão; assim a ordem trocada das concentrações na CMED é corrigida pela composição conhecida.
- Fora disso (UI, mEq, mcg, sem volume, nutrição parenteral, fármacos): em branco. Glicose sem hidratação = monoidratada (3,4 kcal/g).
Na tela do medicamento (bloco "Ativos principais") o `calculo` aparece em "Composição calculada", marcado como teórico (`public/src/utils/calculoSolucao.js`). Editar os ativos à mão não apaga nem muda esse bloco.

## Na⁺/K⁺ do sal de fármacos injetáveis (`regexmed.sais_ions`, `functions/saisFarmacos.js`)
Só injetáveis (apresentação com "Inj", "Pó Liof" ou "Pó p/ Sol"); comprimidos não têm impacto clínico por sódio do sal.
- Valor **por grama da base** (a dose da receita é da base): mEq/g = nº de Na/K no sal × 1000 ÷ massa da base. Massas da base do PubChem; ceftriaxona confere com a bula (3,6 mEq/g). Demais: conferir com as bulas.
- Tabela (17): ceftriaxona 3,61 · ampicilina 2,86 · sulbactam 4,29 · amoxicilina 2,74 · ác. clavulânico (K) 5,02 · piperacilina 1,93 · tazobactam 3,33 · cefazolina 2,20 · cefalotina 2,52 · cefoxitina 2,34 · benzilpenicilina (K) 2,99 · oxacilina 2,49 · pantoprazol 2,61 · esomeprazol 2,90 · fenitoína 3,96 · aciclovir 4,44 · ganciclovir 3,92.
- Associações aceitas: ampicilina+sulbactam, amoxicilina+clavulanato, piperacilina+tazobactam (a CMED pode trocar a ordem das doses: o antibiótico fica com a maior).
- Fica em branco: dose em UI (ex.: benzilpenicilina 5.000.000 UI), nome com forma que não é o sal (benzatina, procaína), outras associações, comprimidos.

## Catálogo interno de ativos e associações (`active_catalog`)
Coleção própria do sistema, uma ficha por princípio ativo (`a_<nome>`) e por associação (`x_<ativo1>__<ativo2>`, ordem alfabética). O Sync **só cria** fichas que faltam (ativos novos da CMED); **nunca altera nem apaga** uma ficha existente, então classe, observações e correções manuais ficam protegidas. Contagem de perfis não é gravada (mudaria a cada Sync). Escrita manual: SuperAdmin (`firestore.rules`). Código: `functions/catalogoAtivos.js`; resumo no `diff_summary.catalogo_ativos_criados`. Água/veículo fica de fora.

### Busca por genérico na receita
Na receita (`PrescriptionModal`), se o texto digitado casa com uma ficha do `active_catalog` (cada palavra começa uma palavra do nome), aparece no topo o grupo **Por princípio ativo (genérico)**: uma linha por apresentação distinta (concentração + forma + volume) com o número de produtos, sem nome de marca. Regras em `public/src/utils/genericSearch.js`: só entram produtos cujos ativos (`regexmed.ativos`) são exatamente os da ficha, em qualquer ordem. Limite: as apresentações vêm dos primeiros 300 produtos achados pela busca do ativo, então ativos com muitos produtos podem mostrar menos apresentações que o total. Só na receita; as telas hospitalares não mudaram.

## Prescrição hospitalar: o ativo/associação é o item prescrito
Na prescrição hospitalar (`HospitalPrescriptionModal.js`) e nas buscas de pedido da farmácia (`PharmacyDashboard.js`), `genericizeResults` (`public/src/utils/genericSearch.js`) troca cada produto achado (por marca, nome comercial, EAN etc.) por uma linha por apresentação distinta (concentração + forma + volume) com o nome da ficha de `active_catalog`. A marca só serve para chegar ao ativo. O `id` é o do primeiro produto da apresentação (padronização e flags de alto risco/lista 344 vêm dele). Produtos sem ficha correspondente aparecem como antes. Padronizados e catálogo global (modo excepcional) nunca se misturam na mesma linha.

## Prescrição hospitalar em caixas (etapa 1)
Medicamentos e hidratação usam `HospOrderForm.js` (caixas coloridas) com a lógica em `public/src/utils/hospOrder.js` (testada):
- Lógica 1 `[Medicação][Quantidade][Diluente + volume][Via][Frequência][Velocidade/tempo][Observação]`; Lógica 2 (mistura) começa em "+ medicação": `[Diluente + volume]{[Med 1][Qtd 1], …}[Via]…`.
- Quantidade: total, por kg, por m² (Mosteller; precisa de peso e altura do cabeçalho), mL por kg. A conta aparece abaixo da caixa.
- Volume do diluente obrigatório nas duas lógicas (exceto quando a solução é a própria medicação). Regras: lidocaína só IM; água potável só VO/sondas.
- Dose máxima opcional (por dose ou por dia), digitada pelo prescritor, e dose máxima automática de uma tabela com fonte (ver docs/dose-maxima-hospitalar.md); só avisa. O item guarda `order` e os campos antigos (`name`, `dose`, `diluent`, `speed`…), então lista, impressão e farmácia continuam funcionando.

## Prescrição hospitalar em chips (etapa 2, opção do usuário)
Além das caixas, `HospOrderChips.js` monta a mesma prescrição com **um chip por termo**: `[Medicamento (concentração e forma)] [Quantidade + diluição/rediluição] [Via] [Padrão de tomada] [Velocidade (opcional)] [Observação] [Dose máxima (opcional)]`. A chave "Caixas | Chips" fica acima do formulário (`HospitalPrescriptionModal._openOrderForm`; o navegador lembra a escolha em `hospOrderMode`). As duas telas editam a **mesma ordem** (`order`), então trocar de modo não perde nada, e todas as regras de `hospOrder.js` valem igual (dose máxima, diluente obrigatório, lidocaína só IM, água potável só VO/sonda, avisos clínicos).
- **Padrão de tomada**: a cada N horas (`8/8h`), N vezes ao dia (`3x/dia`; conta nas doses por dia da dose máxima diária) ou Contínua/Dose Única/SOS. **Horários** opcionais (`order.horarios`, "HH:MM"; botão "Sugerir" a partir de 08:00). O item guarda em `frequency` o texto "8/8h (às 08:00, 16:00, 00:00)"; a ordem guarda os dois separados. Aviso se a quantidade de horários não bate com as doses por dia.
- **Rediluição** (`order.prediluicao = {name, volume_ml, take_ml}`): primeiro preparo, antes da bolsa (reconstituir em X mL e usar Y mL). "Usar" em branco = usar tudo; "usar" maior que o preparado é erro; as regras do diluente (lidocaína, água potável) também valem para ela. Frase: `Dipirona 1 g (reconstituir em 10 mL de Água para injetáveis, usar 5 mL) em SF 0,9% 100 mL`.
- Teste de navegador: `tests/browser/hospOrderChips.e2e.mjs` (sem Firebase). Não testado ainda dentro da tela real de prescrição hospitalar (login e banco).

## Recalcular doses pelo novo peso (prescrição hospitalar)
Botão "↻ Recalcular doses" na barra do paciente (`HospitalPrescriptionModal.recalcDoses`, lógica em `recalcItemsForPatient` de `hospOrder.js`). Refaz só os itens com `order` cuja quantidade é por kg, por m² ou mL/kg, usando o peso e a altura que estão nos campos; quantidade total e itens sem `order` não mudam. Antes de aplicar mostra uma lista "antes → depois", os avisos da ordem recalculada (dose máxima, regras clínicas) e os itens que não deu para calcular (sem peso). Nada é aplicado sem confirmar. Horários, `administered` e demais campos do item ficam como estavam.

### Recalcular doses na receita comum
Botão "↻ RECALCULAR DOSES" ao lado de IMPORTAR (`PrescriptionModal.recalcDoses`, lógica pura em `public/src/utils/recalcReceita.js`, teste `recalcReceita.test.mjs`). Refaz, com o peso, altura e nascimento atuais, o texto e o total dos itens que têm fórmula `${...}` (guardada em `originalUsage`/`originalTotal`) e a dose em blocos (`originalDoseQty`, novo), e reavalia os itens com casos. Itens sem fórmula nem caso não mudam. Mostra "antes → depois", avisos e itens que não deu para calcular (ex.: sem peso); só aplica após confirmar. Itens adicionados antes desta mudança não têm `originalDoseQty`: o texto é refeito, e a dose em blocos fica como estava (aparece um aviso "Confira").
