# Prescrição hospitalar: regras gerais de organização (pesquisa de 22/10/2026)

Objetivo: reunir, de fontes brasileiras abertas, como uma prescrição hospitalar costuma ser organizada, para decidir o que o app deve exigir, sugerir ou apenas avisar. **É material de apoio; não substitui o protocolo da instituição nem o julgamento do prescritor.** Onde algo não foi confirmado numa fonte, está marcado **(não verificado)**.

## Fontes
1. **Protocolo de Segurança na Prescrição, Uso e Administração de Medicamentos**, Ministério da Saúde / Anvisa / Fiocruz / Fhemig, 2013 (texto lido na íntegra; cópia pública em [hospitalsantalucinda.com.br](https://www.hospitalsantalucinda.com.br/downloads/prot_meficamentos.pdf); página de divulgação no [Portal de Boas Práticas (IFF/Fiocruz)](https://portaldeboaspraticas.iff.fiocruz.br/biblioteca/protocolo-de-seguranca-na-prescricao-uso-e-administracao-de-medicamentos/)). É a base de quase tudo abaixo; as citações "Protocolo MS" vêm daqui.
2. **PRT.NSP.007 v3 (2024), HUPAA-UFAL**, protocolo hospitalar que aplica o anterior em prescrição eletrônica ([PDF](https://www.gov.br/hubrasil/pt-br/hospitais-universitarios/regiao-nordeste/hupaa-ufal/acesso-a-informacao/protocolo/nsp-svssp/prt-nsp-007-v-3-2024-melhorar-a-seguranca-no-uso-na-prescricao-e-na-administracao-de-medicamentos.pdf)).
3. **Sanarmed**, [Prescrição médica hospitalar](https://sanarmed.com/prescricao-medica-hospitalar-entenda-o-que-e-e-faca-seu-modelo/) (ordem dos itens, DEVO). Fonte didática, não normativa.
4. **Joint Commission / JCI** (elementos de uma ordem completa): resultados de busca, [SCCM](https://sccm.org/blog/joint-commission-proposes-changes-to-medication-management-standard) e [JCI MMU](https://info.jcrinc.com/rs/494-MTZ-066/images/JCI_MMU_Article_September.pdf). Só a lista de elementos foi usada; a versão final do padrão americano não foi confirmada.
5. **Aprazamento**: pareceres de Coren/Cofen ([COREN-SC 63/2017](https://www.corensc.gov.br/wp-content/uploads/2017/11/RT-063-2017-A-quem-compete-o-aprazamento-de-prescrição-médica.pdf), [Cofen 211/2025](https://www.cofen.gov.br/wp-content/uploads/2025/09/Parecer-no-211-2025-Plenario.pdf)); só os resumos da busca foram lidos.

## 1. Moldura da prescrição (cabeçalho e rodapé)
- **Paciente**: nome completo (nunca abreviado; sem "NI" para todos os não identificados: usar código por paciente + registro), prontuário/registro, leito, serviço, enfermaria/apartamento, ala. Legível. (Protocolo MS 5.1.1a)
- **Alergias** registradas com destaque e presentes em **todas** as prescrições emitidas. Peso, superfície corporal e clearance de creatinina anotados quando a dose depende deles. (Protocolo MS 5.1.2a, 5.1.2d)
- **Prescritor**: nome completo, número do conselho, assinatura. **Instituição**: nome, endereço, telefone. (Protocolo MS 5.1.1b, c)
- **Data** (e, no hospitalar, **validade: início e fim**) imprescindível; a falta de data está ligada a uso por tempo inadequado. (Protocolo MS 5.1.1d; HUPAA 6.1.1)
- **Alteração**: não rasurar; cancelar o item (ou a prescrição) e emitir novo, de modo que farmácia e enfermagem vejam a mudança nas duas vias. (Protocolo MS 5.1.6; HUPAA 6.1.8)

## 2. Ordem dos itens
Não há ordem obrigatória em norma; a prática ensinada é:
- **Repouso → dieta → oxigenoterapia (se houver) → fármacos → controles gerais e específicos.** (Sanarmed)
- Fármacos pela via: **DEVO** = **D**ieta, **E**ndovenoso (começando pelo soro), **V**ia **O**ral, **o**utras vias e cuidados. Ou seja, EV, depois VO, depois as demais. (Sanarmed, descrevendo material da USP)
- Dentro de cada item: **DDVI** = droga, dose, via, intervalo. (Sanarmed)
- Controles finais citados: sinais vitais, fisioterapia motora, profilaxia de úlceras, antiemético/laxante se necessário. (Sanarmed)
- Mnemônico de UTI "FAST HUG BID" (alimentação, analgesia, sedação, profilaxia de tromboembolismo, cabeceira, úlcera de estresse, glicemia; intestino, cateteres, desescalonamento de antibiótico): **(não verificado nesta pesquisa; vem de conhecimento geral)**. Serve como *checklist de lembretes*, não como ordem de itens.

Categorias hoje no app: Dieta, Hidratação, Medicação de uso fixo, SOS/ACM, Profilaxia, Cuidados de enfermagem.

## 3. Como escrever cada medicamento (o que o Protocolo MS pede)
Estrutura recomendada por via (Protocolo MS, "Estrutura da prescrição de medicamentos"):
- **Oral**: nome + concentração + forma farmacêutica + dose + posologia + via + orientações. *Ex.: captopril 25 mg comprimido. Administrar 50 mg de 8/8 h por via oral, 1 h antes ou 2 h depois de alimentos.*
- **Tópico**: nome + concentração + forma + via + posologia + orientações.
- **Endovenoso**: nome + concentração + forma + **dose + diluente + volume + via + velocidade de infusão + posologia + orientações**. *Ex.: anfotericina B 50 mg frasco-ampola. Reconstituir 50 mg em 10 mL de água destilada e **rediluir** para 500 mL de solução glicosada 5%. Uso endovenoso. Infundir 35 gotas/min, 1 vez/dia. Administrar em 5 horas.*
- **Intramuscular**: com diluição (ceftriaxona 1 g: diluir em 3,5 mL de lidocaína 1%, via IM profunda) ou sem (fitomenadiona 1 mL IM).
- **Subcutâneo**: nome + concentração + forma + dose + volume + via + posologia (*heparina 5.000 UI/0,25 mL: 0,25 mL SC de 12/12 h*).
- **Intratecal**: com diluente, volume, e a orientação de não reaproveitar o restante.
- **Inalatório**: dose do medicamento **e** do diluente (*fenoterol 5 gotas em 3 mL de SF 0,9% de 6/6 h*).

Regras de redação (Protocolo MS 5.1.1, 5.1.4, 5.1.5):
- Sem abreviaturas de nomes de medicamentos nem fórmulas químicas (HCTZ, MTX, KCl, NaCl); sem "U"/"UI" (escrever "unidade", "unidade internacional"); microgramas por extenso; via abreviada só se padronizada na instituição (preferir EV a IV, segundo a lista usada pelo Hospital São Camilo, baseada no ISMP Brasil; **(só um exemplo, não é norma geral)**).
- Doses no sistema métrico; "ampola", "frasco", "colher" sozinhos não são dose. Vírgula (não ponto) nas frações. Evitar zero antes da vírgula em concentração: escrever "500 mg", não "0,5 g".
- Expressões vagas **abolidas**: "uso contínuo", "não parar", "a critério médico", "usar como de costume", e "se necessário" **sem** dose, posologia, dose máxima diária e condição de uso. *Ex.: paracetamol 500 mg VO de 6/6 h se temperatura ≥ 37,5 °C; dose máxima diária 2 g.*
- Para IV/IM/SC/neuroeixo: **diluente (tipo e volume)**; para IV, também **tempo ou velocidade de infusão** e frequência. A velocidade importa (ex.: síndrome do homem vermelho com vancomicina rápida).
- **Duração do tratamento** em toda prescrição; ambulatorial de uso crônico precisa de prazo para reavaliação.
- Dose dependente de peso/superfície/creatinina: anotar o dado na prescrição. Dupla checagem em alta vigilância, pediatria, oncologia, UTI.
- Prescrição eletrônica deve permitir só as **vias descritas na literatura/fabricante** para aquele medicamento.
- Nomes parecidos: destacar as letras diferentes em maiúsculas (método *tall man*: DOPAmina × DOBUTamina; HUPAA 6.1.9). Medicamentos de alta vigilância e antimicrobianos de uso restrito (justificativa, diagnóstico, tempo previsto, exames) destacados (HUPAA 6.1.10 a 6.1.13).

## 4. Tipos de prescrição (Protocolo MS, seção 5)
Urgência/emergência (início imediato, em geral dose única); *pro re nata* (SOS: respeitar tempo mínimo entre doses e dose máxima); baseada em protocolo (início, decurso e fim definidos; típica de quimioterapia); padrão (até o prescritor suspender); padrão com data de fechamento (início e fim, típica de antimicrobiano); verbal (só emergência, escrita depois; ler de volta e confirmar).

## 5. Elementos mínimos de uma ordem completa
- Joint Commission (proposta): nome, dose, via, frequência. JCI: acrescenta **indicação** e **dose máxima** (principalmente em PRN). Protocolo MS: faltar dose, forma, via, posologia, tempo de infusão, diluente, volume, velocidade ou ter abreviatura contraindicada conta como **erro de prescrição**.
- Titulação (ex.: vasoativos): nome, via, velocidade inicial, incremento, intervalo de ajuste, velocidade máxima e **objetivo clínico** (Joint Commission, resultado de busca).

## 6. Aprazamento (horários)
No Brasil o aprazamento (definir o horário de cada dose) é tratado como atribuição da **enfermagem**, com pareceres do Coren/Cofen que divergem entre estados; o Coren-SC alerta que horários fixos padronizados podem juntar vários medicamentos no mesmo horário. **Por isso, no app os horários da prescrição devem ser opcionais** (o prescritor pode pedir horário específico, por exemplo antes das refeições) e a enfermagem aprazar o restante. Isso vale para o campo que acabei de criar no modo chips (`order.horarios`).

## 7. O que ficou sem fonte nesta pesquisa
Dieta (oral: livre, branda, pastosa, jejum; enteral: fórmula, volume, velocidade, via/técnica), hidratação (volume, velocidade em mL/h, eletrólitos adicionados) e cuidados de enfermagem: **não achei norma brasileira aberta**. Só referências gerais (protocolos estrangeiros, ex.: manutenção pediátrica do CHOP e monografias de KCl) e a recomendação, não verificada, de prescrever soro em mL/h. Antes de codificar regras nessas áreas, o ideal é conseguir o protocolo de soroterapia/nutrição de um hospital brasileiro (ex.: SBP, Ebserh, AMIB) ou o seu.

## 8. Onde o app já cumpre e onde há lacunas
**Já cumpre**: dose + diluente + volume obrigatórios para IV/IM/SC (exceto solução como própria medicação); via e frequência obrigatórias; velocidade/tempo de infusão (opcional); dose máxima (tabela + digitada); regras de diluente × via; avisos clínicos; alta vigilância e lista 344 sinalizadas; chips/caixas na ordem DDVI; rediluição (modo chips).

**Lacunas em relação ao Protocolo MS** (candidatas a regra, a decidir):
1. **SOS/ACM sem condição nem dose máxima diária**: hoje "SOS" é só uma frequência. Exigir *condição de uso* e *dose máxima diária* (e intervalo mínimo).
2. **Velocidade/tempo de infusão obrigatória para EV** (hoje opcional; só aviso).
3. **Duração do tratamento / data de fim** por item (antimicrobianos em especial), e validade da prescrição.
4. **Alergias, peso, altura (e creatinina) no cabeçalho impresso**: conferir o que sai na impressão.
5. **Ordem de impressão DEVO**: dieta, soro, EV, VO, demais vias, cuidados (hoje as categorias têm ordem própria).
6. **Via aceita por medicamento** (só as da bula): hoje a via é livre.
7. **Abreviaturas proibidas** (U, UI, HCTZ, KCl…): aviso ao digitar observação/nome livre.
8. **Zero antes da vírgula** em concentração (0,5 g → 500 mg): sugerir conversão na frase final.
9. **Justificativa e tempo previsto para antimicrobiano de uso restrito**.
10. **Titulação** (vasoativos): campos de velocidade inicial, incremento, máximo e objetivo.
