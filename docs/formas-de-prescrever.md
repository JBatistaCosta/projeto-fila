# Formas de prescrever: catálogo e cobertura do interpretador (atualizado em 04/12/2026)

Pedido do João: pesquisar várias formas de prescrever as mais variadas medicações, **para todos os médicos, não só ele**. Este catálogo reúne **121 formas** em 55 tipos (por especialidade, por jeito de escrever e por siglas) e mostra o que o botão **Estruturar texto** entende hoje: **83 OK**, 38 parciais (avisa o que falta; nada é adivinhado). Os exemplos são padrões comuns da prática, sem copiar bula nem site comercial; **nenhum é recomendação de dose**; tudo a conferir pelo João.

## Fontes consultadas (abertas)

- [ISMP: lista de abreviaturas, símbolos e designações de dose propensas a erro](https://home.ecri.org/blogs/ismp-resources/list-of-error-prone-abbreviations) (versão 2024; PDF: [ISMP_ErrorProneAbbreviation_List](https://online.ecri.org/hubfs/ISMP/Resources/ISMP_ErrorProneAbbreviation_List.pdf)). Orientação: não usar em prescrição escrita, digitada ou falada. Por isso a **receita sai sempre por extenso**, mesmo se o médico digitar sigla; o app só *lê* a sigla e **avisa** nas de risco (QD, U, µg, zero à direita, falta de zero à esquerda, ACM, SN).
- ISMP Brasil e Ministério da Saúde: o protocolo de segurança na prescrição recomenda evitar abreviaturas e siglas na prescrição (ver, por exemplo, o [informativo do Hospital São Camilo](https://guiafarmaceutico.hospitalsaocamilosp.org.br/informativos-cft/abreviaturas-nao-permitidas/setembro-22-abreviaturas-nao-permitidas-2)). A [Portaria SMS-SP 440/2023](https://www.prefeitura.sp.gov.br/cidade/secretarias/upload/saude/portaria_sms_g_n_440_2023.pdf) cita a RDC 471/2021 (DCB sem abreviaturas, com poucas exceções, como AAS).
- [NHS Dose Syntax (FHIR)](https://nhsconnect.github.io/Dose-Syntax-Implementation/dosage-examples-standard.html) e o [guia UK Core de medicamentos](https://simplifier.net/guide/ukcoreimplementationguideformedicines/Structure-Dosage): exemplos de dose estruturada, inclusive dose que cai em sequência (ex.: prednisolona 60 mg por dia, reduzindo 10 mg por dia). [HL7 FHIR Dosage](https://www.hl7.org/fhir/dosage.html) para os campos.
- [RENAME](https://www.gov.br/saude/pt-br/composicao/sectics/rename): lista oficial para escolher o que testar.

Legenda: OK = a frase vira estrutura sem dúvida; PARCIAL/FALHA = entendeu em parte e **avisa** o que falta.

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
| Administrar 4 g por via intravenosa de 6 em 6 horas diluídos em 100 mL, infundir em 30 minutos | PARCIAL | Falta: não entendi: diluidos 100 ml infundir 30 minutos |
| Administrar 1 ampola por via intravenosa se náusea, de 8 em 8 horas, máximo 3 ampolas por dia | OK |  |
| Administrar 1 comprimido por via oral às 8h, 14h e 20h | FALHA | Falta: Falta a duração (ex.: 30d ou uc). |
| Aplicar 2 UI por via subcutânea se glicemia entre 150 e 200, 4 UI se acima de 200 | PARCIAL | Falta: não entendi: entre 150 200 4 ui 200 |

## Com alimentos

| Exemplo | Situação | Comentário |
|---|---|---|
| Tomar 1 comprimido por via oral durante o almoço por 30 dias | PARCIAL | Falta: Falta a frequência (ex.: 8/8h, 2x, sos). |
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

## Siglas (como se escreve no papel)

| Exemplo | Situação | Comentário |
|---|---|---|
| 1 cp VO BID por 7 dias | OK | 2 vezes ao dia |
| 1 cp VO TID por 7 dias | OK | 3 vezes ao dia |
| 1 cp VO QID por 5 dias | OK | 4 vezes ao dia |
| 1 cp VO QD, uso contínuo | OK | QD é da lista de risco ISMP: avisa |
| 1 cp VO SN | OK | SN: avisa |
| 1 cp VO 8/8h ACM | OK | ACM: vira "a critério médico" e avisa |
| 1 cp VO 12/12h AC por 10 dias | OK | antes das refeições |
| 2 gts VO TID por 7 dias | OK |  |
| 1 cp VO 2x/d por 30 dias | OK |  |
| 1 amp IM DU | OK |  |
| 10 U SC antes do café | PARCIAL | Falta: Falta a dose (ex.: 1cp, 5ml, 500mg).; Falta a frequência (ex.: 8/8h, 2x, sos).; não entendi: 10 u |
| 1 cp vo JJ por 30 dias | PARCIAL | Falta: Falta a frequência (ex.: 8/8h, 2x, sos). |

## Esquema em números

| Exemplo | Situação | Comentário |
|---|---|---|
| 1-0-1 cp vo por 30 dias | OK | manhã-tarde-noite |
| 1-1-1 cp vo por 7 dias | OK |  |
| 2-0-1 cp vo, uso contínuo | OK | doses diferentes |

## Psiquiatria

| Exemplo | Situação | Comentário |
|---|---|---|
| Tomar 1 comprimido por via oral à noite, uso contínuo | PARCIAL | Falta: Falta a frequência (ex.: 8/8h, 2x, sos). |
| Tomar 1 comprimido por via oral 1 vez ao dia por 7 dias, depois 2 comprimidos 1 vez ao dia por 7 dias, depois 3 comprimidos 1 vez ao dia, uso contínuo | OK | titulação com continuação |
| Tomar 1 comprimido por via oral se agitação, de 8 em 8 horas, máximo 3 comprimidos por dia | OK |  |

## Neurologia

| Exemplo | Situação | Comentário |
|---|---|---|
| Tomar 1 comprimido por via oral de 12 em 12 horas, uso contínuo. Não suspender sem orientação. | OK | antiepiléptico |
| Tomar 1 comprimido por via oral 3 vezes ao dia, junto às refeições, uso contínuo | OK | levodopa |

## Cardiologia

| Exemplo | Situação | Comentário |
|---|---|---|
| Tomar 1 comprimido por via oral 1 vez ao dia à noite, uso contínuo | OK | estatina |
| Colocar 1 comprimido sob a língua se dor no peito, repetir em 5 minutos se necessário | OK | nitrato |

## Anticoagulação

| Exemplo | Situação | Comentário |
|---|---|---|
| Tomar 1 comprimido por via oral às segundas, quartas e sextas e meio comprimido nos demais dias, uso contínuo | PARCIAL | Falta: não entendi: 0,5 comprimido demais dias |
| Aplicar 40 mg por via subcutânea 1 vez ao dia por 10 dias | OK |  |

## Nefrologia

| Exemplo | Situação | Comentário |
|---|---|---|
| Tomar 1 comprimido por via oral após cada sessão de hemodiálise, 3 vezes por semana | PARCIAL | Falta: não entendi: sessao hemodialise |
| Tomar 2 comprimidos por via oral junto às refeições principais, uso contínuo | PARCIAL | Falta: Falta a frequência (ex.: 8/8h, 2x, sos). |

## Endocrinologia

| Exemplo | Situação | Comentário |
|---|---|---|
| Tomar 1 comprimido por via oral em jejum, 1 vez ao dia, uso contínuo | OK | levotiroxina |
| Aplicar 20 UI por via subcutânea ao deitar, uso contínuo | PARCIAL | Falta: Falta a frequência (ex.: 8/8h, 2x, sos). |
| Aplicar 4 UI por via subcutânea antes do café, antes do almoço e antes do jantar, uso contínuo | OK | insulina rápida em 3 horários |

## Pneumologia

| Exemplo | Situação | Comentário |
|---|---|---|
| Inalar 1 jato de 12 em 12 horas, uso contínuo, enxaguar a boca depois | OK | corticoide inalatório |
| Inalar 2 jatos se falta de ar, repetir a cada 20 minutos até 3 vezes | PARCIAL | Falta: não entendi: ar |

## Dermatologia

| Exemplo | Situação | Comentário |
|---|---|---|
| Aplicar na pele 2 vezes ao dia por 14 dias. Evitar exposição ao sol. | PARCIAL | Falta: Falta a dose (ex.: 1cp, 5ml, 500mg). |
| Aplicar à noite na área afetada por 30 dias | PARCIAL | Falta: Falta a dose (ex.: 1cp, 5ml, 500mg).; Falta a via (ex.: vo, iv, im, sc, top).; Falta a frequência (ex.: 8/8h, 2x, sos).; não entendi: area afetada |

## Oftalmologia

| Exemplo | Situação | Comentário |
|---|---|---|
| Usar 1 gota em cada olho de 6 em 6 horas por 7 dias, reduzir gradualmente | OK | desmame livre |
| Usar 1 gota no olho direito 4 vezes ao dia por 14 dias | OK |  |

## Otorrino

| Exemplo | Situação | Comentário |
|---|---|---|
| Usar 3 gotas no ouvido esquerdo de 8 em 8 horas por 7 dias | OK |  |

## Ginecologia / obstetrícia

| Exemplo | Situação | Comentário |
|---|---|---|
| Inserir 1 óvulo por via vaginal ao deitar por 7 dias | PARCIAL | Falta: Falta a dose (ex.: 1cp, 5ml, 500mg).; Falta a frequência (ex.: 8/8h, 2x, sos).; não entendi: 1 ovulo |
| Tomar 1 comprimido por via oral 1 vez ao dia por 21 dias, pausa de 7 dias, repetir por 6 ciclos | OK | anticoncepcional |
| Tomar 1 comprimido por via oral 1 vez ao dia durante a gestação | PARCIAL | Falta: não entendi: gestacao |

## Pediatria

| Exemplo | Situação | Comentário |
|---|---|---|
| Tomar 2,5 mL por via oral de 6 em 6 horas por 3 dias | OK |  |
| Tomar 10 gotas por via oral de 6 em 6 horas se febre | OK | sem duração |
| Tomar 1 mL por via oral 1 vez ao dia por 30 dias | OK | vitamina D |

## Geriatria

| Exemplo | Situação | Comentário |
|---|---|---|
| Tomar meio comprimido por via oral à noite por 15 dias, depois 1 comprimido à noite, uso contínuo | PARCIAL | Falta: Fase 1: Falta a frequência (ex.: 8/8h, 2x, sos).; Fase 2: Falta a frequência (ex.: 8/8h, 2x, sos). |

## Oncologia

| Exemplo | Situação | Comentário |
|---|---|---|
| Tomar 1 comprimido por via oral nos dias 1 a 14 a cada 21 dias | PARCIAL | Falta: não entendi: dias 1 14 |
| Tomar 1 comprimido por via oral 1 hora antes da quimioterapia | PARCIAL | Falta: Falta a frequência (ex.: 8/8h, 2x, sos).; não entendi: 1 quimioterapia |

## Dor / paliativo

| Exemplo | Situação | Comentário |
|---|---|---|
| Tomar 10 gotas por via oral de 4 em 4 horas e 20 gotas ao deitar, uso contínuo. Dose de resgate: 10 gotas se dor. | PARCIAL | Falta: não entendi: 20 gotas |
| Aplicar 1 adesivo na pele a cada 72 horas, uso contínuo | OK | adesivo trocado a cada 3 dias |

## Antibiótico

| Exemplo | Situação | Comentário |
|---|---|---|
| Tomar 1 comprimido por via oral de 8 em 8 horas por 7 dias, completar o tratamento mesmo sem sintomas | OK |  |
| Tomar 2 comprimidos por via oral dose única | OK |  |

## Antiparasitário

| Exemplo | Situação | Comentário |
|---|---|---|
| Tomar 1 comprimido por via oral 1 vez ao dia por 3 dias, repetir em 15 dias | OK | repetição em data |

## Suplementação

| Exemplo | Situação | Comentário |
|---|---|---|
| Tomar 1 cápsula por via oral 1 vez ao dia durante o almoço, uso contínuo | OK | vitaminas |
| Tomar 1 comprimido por via oral 1 vez por semana por 8 semanas | OK | vitamina D semanal |

## O que ainda não cobrimos e o que preciso decidir com o João

1. **Horário sem frequência** ("1 comprimido à noite", "ao deitar", "durante o almoço"): hoje a barra pede a frequência. Posso tratar manhã, noite e ao deitar sozinhos como 1 vez ao dia? (decisão clínica)
2. **Medida caseira** (colher de sopa, de chá): falta a unidade, com conversão em mL como sugestão a conferir.
3. **Dose por peso e por m²** (mg/kg, mg/kg/dia dividido em N doses, mg/m²) e **infusão** (mL/h, mcg/kg/min, diluição e tempo de infusão): maiores blocos; já existem no módulo hospitalar, falta ligar ao interpretador.
4. **Tópico sem dose** ("aplicar na pele") e **óvulo**: faltam a unidade "aplicação" para pomadas e a unidade óvulo.
5. **Parâmetros e escalas** ("se PA acima de 160", "2 UI se glicemia entre 150 e 200, 4 UI se acima de 200"): hoje viram texto livre; não há campo próprio nem trava de máximo.
6. **Ligadas a evento** ("após cada hemodiálise", "1 hora antes da quimioterapia"), **dias do ciclo** ("dias 1 a 14 a cada 21 dias") e **repetição em data** ("repetir em 15 dias"): precisam de campos novos.
7. **Doses diferentes por dia da semana** (varfarina) e **titulação por semana** com valores diferentes: a lista de partes já edita fases; falta escrever por dia da semana.
8. **Nome do medicamento junto da posologia** ("Dipirona 500 mg VO ACM"): hoje o nome é marcado como não entendido; posso ignorar o nome quando ele já está no campo do medicamento.
