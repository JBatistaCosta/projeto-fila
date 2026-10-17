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

## 5. Padronização da marca no Sync (implementada)
`presentableTradeName` (`functions/medicationProfiles.js`) roda no Sync de perfis em `regexmed.trade_name`, para perfis novos e antigos. As tabelas editáveis ficam em `functions/brandNames.js`.

| Regra | Exemplo | Observação |
|---|---|---|
| Tirar ® ™ | `Latuda®` → `Latuda` | |
| Tirar texto de portaria entre parênteses | `Cloridrato de Tramadol (port. 344/98, L-a2)` → `Cloridrato de Tramadol` | |
| Associação com "+" colado | `Losartana+hidroclorotiazida` → `Losartana + Hidroclorotiazida` | cada parte com maiúscula; só se todas as partes tiverem 3+ letras |
| Siglas em qualquer posição | `Aas` → `AAS`, `Furp-metronidazol` → `FURP-metronidazol` | AAS, FURP |
| Siglas depois da 1ª palavra | `Alenthus Xr` → `Alenthus XR` | XR, XL, SR, MR, ER, LP, ODT, OD, HCT, BD, DC, CD, CR, CPHD, IV, IM (CD, CR e OD confirmadas no BulasMed) |
| Grafias próprias | `Novorapid` → `NovoRapid` | NovoRapid, BeneFix, FluQuadri, CataflamPRO, AtivB, HederaFlux, SonoZzz, FoQ |

- `nameKey` agora ignora ® ™ e o texto de portaria, então a mudança não gera novas pendências de revisão de nome.
- Não copiamos do BulasMed: acento (ele erra, ex. "Lípitor") nem "De/Dos" em maiúscula.
- Para incluir uma sigla ou grafia: acrescentar na tabela de `functions/brandNames.js`, nesta tabela, e rodar `node --test` em `functions/`.
- Entra nos perfis no próximo Sync depois de publicar as functions. Relatório de conferência: workflow `grafia-bulasmed.yml` (somente leitura).

### Grafias confirmadas (17/10/2026)

Depois do Sync v8, a comparação com o BulasMed deixou 22 marcas com sigla pouco comum (45 perfis). João confirmou a lista e ela entrou em `GRAFIAS_CONFIRMADAS` (`functions/brandNames.js`), valendo só para o nome exato: Diosmin SDU, Notuss TSS, Rifamicina SV Sódica, FUNED - Talidomida, Tericin AT, Pielus MX, Coristina D PRO, Dorilax DT, Dioplex DH, Apetiviton BC, Flexive CDM, Dramin B6 DL, Glyquin XM, Apetivan BC, Dexa-Citoneurin NFF, AmBisome, Somaflex AP, Bebex ADE, Colpist MT, Rinosoro SIC, CremeFenergan e DePURA. Passam a valer no próximo Sync. Acentos e hífens do BulasMed continuam sem ser copiados.
