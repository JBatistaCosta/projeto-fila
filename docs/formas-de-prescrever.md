# Formas de prescrever: catálogo e cobertura do interpretador (04/12/2026)

Pedido do João: pesquisar várias formas de prescrever as mais variadas medicações. Este catálogo reúne **65 formas** agrupadas em 35 tipos, escritas como o médico escreveria por extenso, e mostra o que o botão **Estruturar texto** já entende (**46 OK**, 19 parciais). Os exemplos são padrões comuns da prática clínica (sem copiar texto de bula ou site comercial); nenhum é recomendação de dose, e tudo é **a conferir** pelo João.

Referências abertas para o formato: [HL7 FHIR Dosage](https://www.hl7.org/fhir/dosage.html) (campos de dose, frequência, via, duração, "se necessário", máximo) e [RENAME](https://www.gov.br/saude/pt-br/composicao/sectics/rename) (lista oficial de medicamentos, para escolher o que testar).

Legenda: OK = a frase vira estrutura sem dúvida; PARCIAL = entendeu em parte e **avisa** o que falta (nada é adivinhado).

## Intervalo fixo

| Exemplo | Situação | Comentário |
|---|---|---|
| Tomar 1 comprimido por via oral de 8 em 8 horas por 7 dias | OK | antibióticos, analgésicos |
| Tomar 500 mg por via oral a cada 6 horas por 10 dias | OK |  |

## Vezes ao dia

| Exemplo | Situação | Comentário |
|---|---|---|
| Tomar 1 comprimido por via oral 2 vezes ao dia por 30 dias | OK |  |
| Tomar 1 comprimido por via oral 1 vez ao dia, uso contínuo | OK | anti-hipertensivos, estatinas |
| Tomar 1 comprimido por via oral 3 vezes ao dia antes das refeições por 10 dias | OK |  |

## Horário do dia

| Exemplo | Situação | Comentário |
|---|---|---|
| Tomar 1 comprimido por via oral pela manhã, uso contínuo | PARCIAL | Falta: Falta a frequência (ex.: 8/8h, 2x, sos). |
| Tomar 1 comprimido por via oral à noite por 30 dias | PARCIAL | Falta: Falta a frequência (ex.: 8/8h, 2x, sos). |
| Tomar 1 comprimido por via oral ao deitar, uso contínuo | PARCIAL | Falta: Falta a frequência (ex.: 8/8h, 2x, sos). |

## Doses diferentes no dia

| Exemplo | Situação | Comentário |
|---|---|---|
| Tomar 1 comprimido por via oral pela manhã e 2 comprimidos à noite, uso contínuo | OK | lamotrigina, levodopa |
| Aplicar 10 UI por via subcutânea antes do café e 6 UI antes do jantar, uso contínuo | OK | insulina |
| Aplicar 8 UI por via subcutânea antes do almoço e antes do jantar, uso contínuo | OK | insulina rápida |
| Tomar 1 comprimido por via oral às 8h e às 20h por 15 dias | OK |  |

## Semanal e mensal

| Exemplo | Situação | Comentário |
|---|---|---|
| Tomar 1 comprimido por via oral 1 vez por semana, uso contínuo | OK | alendronato, metotrexato |
| Aplicar 1 ampola por via intramuscular 1 vez por mês, uso contínuo | OK | depot, B12 |

## Dias alternados

| Exemplo | Situação | Comentário |
|---|---|---|
| Tomar 1 comprimido por via oral em dias alternados por 30 dias | OK | varfarina, espironolactona |

## Dias da semana

| Exemplo | Situação | Comentário |
|---|---|---|
| Tomar 1 comprimido por via oral às segundas, quartas e sextas, uso contínuo | OK | hemodiálise, antifúngicos |

## Dias do mês

| Exemplo | Situação | Comentário |
|---|---|---|
| Aplicar 1 ampola por via intramuscular nos dias 1 e 15 de cada mês por 6 meses | OK |  |

## Dose única

| Exemplo | Situação | Comentário |
|---|---|---|
| Aplicar 1 ampola por via intramuscular dose única | OK | penicilina benzatina |
| Tomar 4 comprimidos por via oral dose única | OK | azitromicina, albendazol |

## Se necessário

| Exemplo | Situação | Comentário |
|---|---|---|
| Tomar 1 comprimido por via oral se dor, de 6 em 6 horas | OK | analgésico SOS |
| Tomar 20 gotas por via oral de 6 em 6 horas se dor ou febre | OK |  |
| Tomar 1 comprimido por via oral se necessário, máximo 4 comprimidos por dia | OK | dose máxima diária |
| Tomar 1 comprimido por via oral se náusea, de 8 em 8 horas | OK |  |

## Meio comprimido

| Exemplo | Situação | Comentário |
|---|---|---|
| Tomar meio comprimido por via oral de 12 em 12 horas por 30 dias | OK |  |
| Tomar 1 comprimido e meio por via oral 1 vez ao dia por 7 dias | OK |  |

## Gotas

| Exemplo | Situação | Comentário |
|---|---|---|
| Tomar 30 gotas por via oral 3 vezes ao dia por 7 dias | OK |  |

## Líquidos

| Exemplo | Situação | Comentário |
|---|---|---|
| Tomar 5 mL por via oral de 8 em 8 horas por 5 dias | OK | suspensão |
| Tomar 1 colher de sopa por via oral 3 vezes ao dia por 5 dias | PARCIAL | Falta: Falta a dose (ex.: 1cp, 5ml, 500mg).; não entendi: 1 colher sopa |
| Tomar 1 colher de chá por via oral de 12 em 12 horas por 7 dias | PARCIAL | Falta: Falta a dose (ex.: 1cp, 5ml, 500mg).; não entendi: 1 colher cha |

## Por peso (pediatria)

| Exemplo | Situação | Comentário |
|---|---|---|
| Tomar 15 mg/kg por via oral de 6 em 6 horas por 3 dias | PARCIAL | Falta: Falta a dose (ex.: 1cp, 5ml, 500mg).; não entendi: 15 mg/kg |
| Tomar 50 mg/kg/dia dividido em 3 doses por 7 dias | PARCIAL | Falta: Falta a dose (ex.: 1cp, 5ml, 500mg).; Falta a via (ex.: vo, iv, im, sc, top).; Falta a frequência (ex.: 8/8h, 2x, sos).; não entendi: 50 mg/kg/dia dividido 3 |
| Tomar 0,5 mL/kg por via oral 1 vez ao dia por 5 dias | PARCIAL | Falta: Falta a dose (ex.: 1cp, 5ml, 500mg).; não entendi: 0,5 ml/kg |

## Por superfície corporal

| Exemplo | Situação | Comentário |
|---|---|---|
| Aplicar 75 mg/m2 por via intravenosa 1 vez ao dia por 5 dias | PARCIAL | Falta: Falta a dose (ex.: 1cp, 5ml, 500mg).; não entendi: 75 mg/m2 |

## Escalonamento

| Exemplo | Situação | Comentário |
|---|---|---|
| Tomar 1 comprimido por via oral 1 vez ao dia por 7 dias, depois 2 comprimidos 1 vez ao dia por 7 dias | OK | titulação |

## Desmame

| Exemplo | Situação | Comentário |
|---|---|---|
| Tomar 4 comprimidos por via oral 1 vez ao dia por 5 dias, depois 2 comprimidos por 5 dias, depois 1 comprimido por 5 dias | OK | corticoide |

## Ataque e manutenção

| Exemplo | Situação | Comentário |
|---|---|---|
| Tomar 2 comprimidos por via oral de 12 em 12 horas por 3 dias, depois 1 comprimido 1 vez ao dia por 30 dias | OK | ataque/manutenção |

## Pausa

| Exemplo | Situação | Comentário |
|---|---|---|
| Tomar 1 comprimido por via oral por 21 dias, pausa de 7 dias, repetir por 6 ciclos | PARCIAL | Falta: Falta a frequência (ex.: 8/8h, 2x, sos). |

## Início postergado

| Exemplo | Situação | Comentário |
|---|---|---|
| Iniciar em 15/12: tomar 1 comprimido por via oral 1 vez ao dia por 30 dias | OK | começar depois |

## Via tópica

| Exemplo | Situação | Comentário |
|---|---|---|
| Aplicar na pele 2 vezes ao dia por 14 dias | PARCIAL | Falta: Falta a dose (ex.: 1cp, 5ml, 500mg). |
| Aplicar uma camada fina na pele 2 vezes ao dia por 14 dias | PARCIAL | Falta: Falta a dose (ex.: 1cp, 5ml, 500mg). |

## Via oftálmica

| Exemplo | Situação | Comentário |
|---|---|---|
| Usar 1 gota em cada olho de 6 em 6 horas por 7 dias | OK | colírio |

## Via otológica

| Exemplo | Situação | Comentário |
|---|---|---|
| Usar 4 gotas no ouvido direito de 8 em 8 horas por 7 dias | OK |  |

## Via nasal

| Exemplo | Situação | Comentário |
|---|---|---|
| Usar 2 jatos em cada narina 2 vezes ao dia por 10 dias | OK |  |

## Inalatória

| Exemplo | Situação | Comentário |
|---|---|---|
| Inalar 2 jatos de 12 em 12 horas, uso contínuo | OK | bombinha |
| Inalar 2 jatos se falta de ar, de 4 em 4 horas | OK | resgate |

## Nebulização

| Exemplo | Situação | Comentário |
|---|---|---|
| Nebulizar 10 gotas diluídas em 3 mL de soro fisiológico de 6 em 6 horas por 5 dias | PARCIAL | Falta: não entendi: diluidas 3 ml soro fisiologico |

## Retal / vaginal

| Exemplo | Situação | Comentário |
|---|---|---|
| Inserir 1 supositório por via retal de 8 em 8 horas se febre | OK |  |
| Inserir 1 óvulo por via vaginal ao deitar por 7 dias | PARCIAL | Falta: Falta a dose (ex.: 1cp, 5ml, 500mg).; Falta a frequência (ex.: 8/8h, 2x, sos).; não entendi: 1 ovulo |

## Adesivo

| Exemplo | Situação | Comentário |
|---|---|---|
| Aplicar 1 adesivo na pele 1 vez por semana, uso contínuo | OK | troca semanal |

## Sublingual

| Exemplo | Situação | Comentário |
|---|---|---|
| Colocar 1 comprimido sob a língua se dor no peito | OK | nitrato |

## Injetável

| Exemplo | Situação | Comentário |
|---|---|---|
| Aplicar 1 ampola por via intramuscular de 12 em 12 horas por 3 dias | OK |  |
| Aplicar 40 mg por via subcutânea 1 vez ao dia por 10 dias | OK | enoxaparina |

## Hospitalar

| Exemplo | Situação | Comentário |
|---|---|---|
| Administrar 1 g por via intravenosa diluído em 100 mL de soro fisiológico em 30 minutos de 8 em 8 horas | PARCIAL | Falta: não entendi: diluido 100 ml soro fisiologico 30 minutos |
| Administrar 5 mL/h por via intravenosa em infusão contínua | PARCIAL | Falta: Falta a dose (ex.: 1cp, 5ml, 500mg).; Falta a frequência (ex.: 8/8h, 2x, sos).; não entendi: 5 ml/h infusao continua |
| Administrar 2 mcg/kg/min por via intravenosa em infusão contínua | PARCIAL | Falta: Falta a dose (ex.: 1cp, 5ml, 500mg).; Falta a frequência (ex.: 8/8h, 2x, sos).; não entendi: 2 mcg/kg/min infusao continua |

## Com alimentos

| Exemplo | Situação | Comentário |
|---|---|---|
| Tomar 1 comprimido por via oral durante o almoço por 30 dias | PARCIAL | Falta: Falta a frequência (ex.: 8/8h, 2x, sos).; não entendi: almoco |
| Tomar 1 comprimido por via oral em jejum, 30 minutos antes do café, uso contínuo | PARCIAL | Falta: Falta a frequência (ex.: 8/8h, 2x, sos).; não entendi: 30 minutos antes:cafe |

## Duração

| Exemplo | Situação | Comentário |
|---|---|---|
| Tomar 1 comprimido por via oral de 8 em 8 horas por 2 semanas | OK |  |
| Tomar 1 comprimido por via oral 1 vez ao dia por 3 meses | OK |  |
| Tomar 1 comprimido por via oral 1 vez ao dia até acabar | OK | até o fim da caixa |
| Tomar 1 comprimido por via oral de 12 em 12 horas até a consulta de retorno | OK |  |

## Condicional

| Exemplo | Situação | Comentário |
|---|---|---|
| Tomar 1 comprimido por via oral de 8 em 8 horas, se pressão acima de 160 por 100 | OK | parâmetro clínico |
| Aplicar 4 UI por via subcutânea se glicemia acima de 200, antes das refeições | OK | escala de insulina |

## Observação livre

| Exemplo | Situação | Comentário |
|---|---|---|
| Tomar 1 comprimido por via oral de 12 em 12 horas por 7 dias. Evitar exposição ao sol. | OK | orientação junto |
| Tomar 1 comprimido por via oral 1 vez ao dia, uso contínuo. Não suspender sem orientação. | OK |  |

## O que ainda não cobrimos (por ordem de uso) e o que preciso decidir com você

1. **Horário sem frequência** ("1 comprimido pela manhã", "à noite", "ao deitar"): hoje a barra pede a frequência. Posso tratar manhã/noite/deitar sozinhos como 1 vez ao dia? (decisão clínica sua)
2. **Medida caseira** (colher de sopa, colher de chá, copo): a unidade ainda não existe. Posso criar a unidade e deixar a conversão em mL como sugestão a conferir.
3. **Dose por peso e por superfície corporal** (mg/kg, mg/kg/dia dividido em N doses, mg/m2): o editor tem fórmula com peso, mas a barra e o interpretador ainda não ligam as duas coisas.
4. **Infusão e diluição** (mL/h, mcg/kg/min, "diluído em 100 mL em 30 minutos"): é o módulo hospitalar; falta ligar ao interpretador.
5. **Tópico sem dose** ("aplicar na pele 2 vezes ao dia") e **óvulo**: faltam a unidade "aplicação fina" e a unidade óvulo.
6. **Parâmetros e limites** ("se pressão acima de 160 por 100", "máximo 4 por dia"): hoje viram texto livre (observação ou condição); não há campo próprio nem trava de máximo.
7. **"Durante o almoço"/"30 minutos antes do café"**: precisa de frequência e do tempo antes.
