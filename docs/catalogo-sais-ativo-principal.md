# Catálogo RegexMed: grafia dos sais e ativo principal

Registro de outubro/2026. Os nomes aqui são `regexmed.name` dos perfis (`medication_profiles`); a formulação da CMED não muda.

## 1. Padronização da grafia (PR #105, publicada)
- Regra em `presentableName` (`functions/medicationProfiles.js`): separa por `;` ou ` – `, corrige acento pelo dicionário `ACENTOS`, põe maiúscula na primeira letra de cada parte e junta com ` – `.
- Motivo: 3.939 nomes de fórmula tinham uma parte começando em minúscula e 54 palavras apareciam com e sem acento (Sodio/Sódio). A ordem dos sais já era consistente ("Sal de Base").
- Fora do dicionário de propósito: cassia, labrea, india, zoster, cronobe, neocaina e hidroxiureia.
- `nameKey` ignora maiúscula, acento e separador, então a mudança não gera novas pendências de revisão de nome.
- Entra nos perfis existentes só no próximo **Sync** de uma versão (botão no Super Admin, ~4 min para ~26,6 mil itens). Para incluir uma palavra nova, acrescentar em `ACENTOS` e rodar `node --test` em `functions/`.

## 2. Levantamento do ativo principal (somente leitura, 17/10/2026)
Base: 2.453 partes de nome distintas entre os perfis ativos (antes do Sync da v8, por isso ainda havia "Oxido", "Virus", "Peroxido").

| Tipo | Quantidade | Exemplos | Regra para achar o ativo |
|---|---|---|---|
| Nome já é o ativo | 1.526 (~62%) | Estradiol, Losartana | nenhuma |
| "Sal de Base" | ~600 | Cloridrato de Fluoxetina, Besilato de Anlodipino | tirar o prefixo de sal |
| "Base de Contra-íon" | ~50 | Alendronato de Sódio, Montelucaste de Sódio, Benzoato de Rizatriptana | contra-íon (Sódio, Potássio, Cálcio) sai; atenção quando a base vem depois do "de" |
| Adjetivo de sal no fim | 82 | Losartana Potássica, Diclofenaco Sódico | cortar o adjetivo |
| Hidratação | ~80 | Monoidratado, Di-hidratado, Hemi-hidratado | cortar o sufixo |
| Sem ativo químico simples | ~250 | vacinas (polissacarídeo, vírus), extratos, fatores de coagulação, óleos | sem ativo, ou marcar como biológico/extrato e revisar |

Prefixos de sal mais frequentes: cloridrato 224, acetato 62, sulfato 49, fosfato 30, cloreto 30, citrato 23, maleato 22, dicloridrato 21, mesilato 15, brometo 14, fumarato 13, nitrato 10, bromidrato 9, succinato 8, hemitartarato 8, besilato 7, carbonato 7, tartarato 7, gliconato 7.

## 3. Proposta (não implementada)
- Campo separado `regexmed.ativo_principal` (lista de ativos), sem alterar o nome. Associações ("A – B") têm um ativo por parte; "principal" só quando houver critério claro.
- Lista de prefixos e contra-íons revisada pelo João; o que a regra não resolver vai para tela de revisão, como os 86 nomes.
- Etapa 2, depois: fração de base por sal (ex.: metformina cloridrato ≈ 78% de base) para cálculos de dose; exige fatores por sal.
- Primeiro passo seguro: simulação que só conta quantos nomes a regra resolve, sem gravar.

## 4. Resultado do Sync da v8 (conferido em 17/10/2026)
Após publicar as functions e rodar o Sync: 26.634 perfis ativos, **0** nomes com parte em minúscula e **0** marcas em minúscula (antes: 3.939 nomes). Restam só 7 palavras com e sem acento, todas de propósito fora do dicionário: hidroxiureia, cassia, neocaina, labrea, india, zoster, cronobe.
