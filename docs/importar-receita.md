# Importar receita de outros sistemas (PEC, Memed)

Botão **📥 IMPORTAR** na tela de receita (módulo da unidade e módulo Prescrição). Abre uma janela onde o médico **cola o texto** da receita de outro sistema. Só trabalha com o texto colado: não acessa nenhum site.

## Fluxo
1. Colar o texto → **Interpretar**. O formato é detectado sozinho (`detectarFormato`); se não for reconhecido, a janela avisa e **não adivinha**.
2. Pré-visualização editável, por receita (o PEC pode trazer várias): nome, marcas (uso contínuo, tipo de receita declarado), posologia (editável), total (editável) e avisos. Só a primeira receita vem marcada; o médico marca as medicações que quer.
3. Cada medicação procura o catálogo (mesma busca do campo de medicação). Só marca sozinho o candidato em que **todas as palavras do nome e os números da concentração** conferem (`candidatosDoCatalogo`); senão o médico escolhe numa lista ou deixa como **texto livre**. Item vinculado leva tarja/controle do catálogo, então a receita sai no tipo certo.
4. **Importar** acrescenta os itens à receita aberta (nunca troca os que já estão). O médico confere e imprime como de costume.

## O que o interpretador do PEC faz (`public/src/utils/importReceita.js`)
- Lê blocos "Receita N", nome + concentração, marcas (`Uso contínuo`, `Especial`, `Especial - notificação azul/amarela`), a linha `dose, frequência | via | forma`, `Período: início - fim|Indeterminado` e `Recomendações`.
- Posologia em texto: "Tomar 3 comprimidos, 1 vez ao dia, via oral. <recomendação>. Usar por N dias." / "Uso contínuo." (verbo: Tomar para oral/sublingual, Inserir para retal/vaginal, Aplicar nas demais).
- Nome de sal na ordem da DCB: "Propranolol, Cloridrato" → "Cloridrato de Propranolol".
- **Total calculado só quando é seguro**: comprimido/cápsula/drágea, dose numérica, frequência (N vezes ao dia, a cada N horas que divide 24, ou turno) e período com data final; início e fim contam como dias. **Uso contínuo** (sem data final) sai com o fornecimento de **1 mês** (`DIAS_USO_CONTINUO` = 30 dias; aviso ao lado, ajustável no campo). Senão fica vazio com aviso (líquidos, aplicações, fracionada). A conta aparece ao lado do campo.
- Avisos nunca silenciosos: linhas não reconhecidas, período ausente, recomendação com mais de uma linha (pode ser o nome do próximo item), substância da Portaria 344/98 (`listaDaSubstancia`), "Especial" declarado pela origem sem lista conhecida.
- O texto do PEC **não traz "Quantidade solicitada"**, por isso o total precisa ser conferido.

## O que o interpretador do Memed faz
Texto do botão **Copiar para prontuário** do Memed: `Nome: ...` e itens `N - Marca [concentração], Forma (embalagem) - 1 embalagem` com a posologia na linha seguinte. A posologia vem pronta do Memed e é mantida como está; o total é a quantidade de embalagens. O texto **não traz o princípio ativo**, então o item só vira controlado/tarja se for vinculado ao catálogo (aviso em cada item). Sem concentração no texto, o vínculo só é marcado sozinho se um único candidato do catálogo conferir nome e forma. O nome do paciente aparece como informação e não é importado.

## O que o interpretador do próprio sistema faz
Lê a saída do botão **Copiar texto** (`receitaTexto.js`): `N. Nome concentração ..... quantidade` e a posologia recuada na linha seguinte. Posologia e quantidade vêm como estão no texto (incluindo "Usar por N dias" e "Uso contínuo"); item sem pontilhado fica sem total, com aviso. Observações da receita (linhas sem número) **não** são importadas: aparecem como aviso. Teste de ida e volta com `receitaParaTexto`.

## Como acrescentar um formato
Incluir um registro em `FORMATOS` (`id`, `nome`, `detectar(texto)` → nota 0–1, `interpretar(texto)` → `{ receitas, avisos }`) reaproveitando `montarItem`, e testes com um exemplo real em `public/src/utils/fixtures/`.

## Testes
`node --test public/src/utils/importReceita.test.mjs public/src/utils/importCatalogo.test.mjs` e `node tests/browser/importReceita.e2e.mjs` (janela com o exemplo do PEC).

## Limites conhecidos
- Só PEC e Memed (texto de prontuário) por enquanto.
- O vínculo só marca sozinho quando nome, concentração (500 mg não casa com 500 mg/mL) e forma conferem; a lista mostra o genérico primeiro e sem linhas repetidas.
- **Apelidos de nome** (`nomesAlternativos`): o catálogo lista a insulina humana NPH como "Insulina Isofana" e a Regular como "Insulina Humana" (conferido em `simulacao-ativos.csv`). A busca também usa esses nomes, mas o vínculo achado só por apelido **nunca é marcado sozinho**: o médico escolhe. Para outro caso parecido, acrescentar em `nomesAlternativos`.
- Vínculo com o catálogo não testado com banco real (só com resultados simulados).
- Não importa dados do paciente (nome, CPF...), só medicações.
