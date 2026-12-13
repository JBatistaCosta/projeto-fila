# Referências internas dos resultados laboratoriais (método, fontes e lacunas)

Estado: **fase 1 em 2026-12-13** (hemograma de adultos). Tudo "a conferir"; só o João marca "revisado". Complementa docs/resultados-laboratoriais-plano.md.

## 1. Regras (decisões do João)
1. A **referência do laboratório sempre vence** (a digitada junto do resultado). A interna só entra quando o laboratório não informou.
2. Alerta só **informa** (↑/↓ e "abaixo/acima da referência"); nunca conduta.
3. **Nenhum valor é inventado nem tirado de memória.** Cada número vem de fonte aberta que foi lida, com link, citação e trecho. Fonte bloqueada (HTTP 403, captcha, robots) **não é contornada**: o João baixa o PDF.
4. Linha "a conferir" fica **desligada** nos alertas. O João revisa e a thread troca `status` para `revisado`. Para testar antes, há a chave "Usar também as linhas a conferir" (só neste navegador).
5. Sem data de nascimento, linhas com faixa de idade **não** são usadas (não se chuta a faixa).
6. A faixa depende do **método e do equipamento** do laboratório: por isso a do laboratório é preferida.

## 2. Dois tipos de valor (não misturar)
- **Intervalo de referência**: faixa de pessoas saudáveis, por sexo e idade (hemograma, creatinina, enzimas, hormônios). Vem de estudos populacionais. É o que a tabela `data/referenciasLab.js` guarda (`tipo: 'referencia'`).
- **Limite de decisão ou meta**: vem de diretriz e não depende de "normalidade" (LDL por risco, glicemia e HbA1c para diagnóstico, vitamina D, ferritina, TFG). **Não** entra nesta tabela como faixa normal; ver calculadoras (diabetes SBD, dislipidemias SBC) e a seção 5.

## 3. Formato da tabela (`public/src/data/referenciasLab.js`)
`{ exameId, unidade, sexo ('Masculino'|'Feminino'|'' = ambos), idadeMinAnos, idadeMaxAnos (anos completos), min, max, tipo, fonteId, trecho, status }`.
As fontes ficam em `public/src/data/referenciasFontes.js` (`titulo`, `citacao`, `doi`, `url`, `populacao`, `metodo`, `observacao`, `leitura`). `validarReferencias` (utils/resultadosLab.js) confere unidade do exame, faixa, sexo, fonte cadastrada, trecho e status; teste em `resultadosLab.test.mjs`. Na tela: Resultados › "Referências internas" (lista paginada com fonte e situação).
Faltam, para etapas futuras (ainda sem fonte lida): gestação por trimestre, idade em dias/meses (recém-nascido e criança), método/analisador.

## 4. O que já está na tabela (13 exames × 4 grupos = 52 linhas)
Fonte única: **Rosenfeld LG, Malta DC, Szwarcwald CL, et al.** Valores de referência para exames laboratoriais de hemograma na população adulta brasileira, Pesquisa Nacional de Saúde. *Rev Bras Epidemiol.* 2019;22(Supl 2). DOI 10.1590/1980-549720190003.supl.2. [Artigo (SciELO)](https://scielo.br/j/rbepid/a/79JFJqJnBqcpgFL4CHVGdxS/?lang=en).
- População: PNS 2014-2015, 8.952 adultos sem doenças prévias; grupos **homens e mulheres, 18-59 e 60 anos ou mais**.
- Método: **média ± 1,96 DP** (não percentis); eosinófilos e basófilos com mínimo 0 por essa fórmula.
- Exames: hemácias, hemoglobina, hematócrito, VCM, HCM, CHCM, RDW, leucócitos, eosinófilos, basófilos, linfócitos e monócitos (valores **absolutos**, /mm³) e plaquetas (/mm³).
- **Leitura**: a página foi lida por leitura automática (a versão em PDF respondeu 403 e não foi contornada). **O João deve conferir os números com as Tabelas 3 e 4 do artigo** antes de marcar "revisado".
- Fora de propósito: neutrófilos/segmentados (a fonte dá neutrófilos totais; o catálogo tem segmentados e bastões separados), percentuais da série branca, VHS e reticulócitos (a fonte não traz), menores de 18 anos e gestantes.

## 5. Fontes identificadas, por grupo do catálogo (situação)
| Grupo (exames no catálogo) | Fonte candidata | Situação |
|---|---|---|
| Hemograma, adultos (17) | PNS 2019 (acima) | **Na tabela** (13 exames). Faltam %, VHS, reticulócitos |
| Hemoglobina: limite de anemia | OMS 2011, "Haemoglobin concentrations for the diagnosis of anaemia" (WHO/NMH/NHD/MNM/11.1); Braat et al., *Lancet Haematol* 2024 (estimativas p5 de 6 meses a 65 anos; não é diretriz adotada pela OMS) | PDF da OMS **bloqueou (403)**; PubMed pediu verificação. **Preciso que o João baixe o PDF**. É limite de decisão, não faixa |
| Hemograma, crianças | CALIPER (hospital SickKids, aberto, 200+ biomarcadores por idade e sexo; banco interativo); estudos pediátricos brasileiros | Banco interativo: não dá para ler em lote aqui; **João exporta as tabelas** ou indica estudo em PDF |
| Glicose (3) | Diretriz SBD 2026 (arquivos que o João enviou; já nas calculadoras de diagnóstico) | Limites de decisão (jejum, HbA1c, TOTG): ficam nas calculadoras, não como faixa normal |
| Lipídeos (5) | Diretriz Brasileira de Dislipidemias SBC 2025 (XML enviado pelo João) | Metas de LDL por risco já nas calculadoras. A tabela de CT/HDL/TG em jejum e sem jejum só apareceu em **fontes secundárias** (CT <190, HDL >40, TG <150 jejum / <175 sem jejum; divergem) e **não foi usada**. Preciso do texto da diretriz |
| Renal e eletrólitos (12) | KDIGO 2024 (CKD-EPI/categorias de TFG e de albuminúria); intervalos de creatinina por sexo/idade de estudo brasileiro ou CALIPER (crianças) | Não lido |
| Ferro e vitaminas (7); Coagulação (6); Fígado/pâncreas/músculo (14); Coração (3); Inflamação (3); Hormônios (11); Gasometria (7) | Estudos populacionais brasileiros por analito; ELSA-Brasil (índices do hemograma; título localizado, valores não abertos); consensos (SBEM, SBPC/ML); CALIPER (crianças); bula do fabricante do teste | Não lido |
| Urina (22) e Sorologias (11) | Qualitativos: sem faixa numérica (respostas em lista); relação albumina/creatinina (KDIGO) | RAC: ver KDIGO. Resto não se aplica |
| Reumatologia (10); Imunologia (5) | Bula do kit (a faixa depende do método); ACR/EULAR para critérios (já nas calculadoras) | Não lido |

Métodos para criar intervalos: **CLSI EP28-A3c** (definição de intervalos de referência) e recomendações da IFCC. Valores de **ELSA-Brasil** e de outros estudos nacionais entram quando o texto aberto puder ser lido.

## 6. Como acrescentar uma fonte
1. Abrir a fonte oficial (se bloquear, o João baixa o PDF).
2. Cadastrar em `referenciasFontes.js` (citação, DOI/URL, população, método, como foi lida).
3. Acrescentar linhas em `referenciasLab.js` com `fonteId`, `trecho` (tabela/página) e `status: 'a_conferir'`.
4. Rodar `node --test public/src/utils/resultadosLab.test.mjs` (a validação acusa fonte ausente, faixa invertida e unidade errada).
5. O João revisa e pede para marcar `revisado`.

## 7. Pendências
- João conferir os números do hemograma (Tabelas 3 e 4 do artigo) e baixar o PDF da OMS 2011.
- João enviar (ou autorizar buscar) texto aberto de: dislipidemias SBC 2025 (tabela de CT/HDL/TG), KDIGO 2024, intervalos pediátricos (CALIPER) e estudos brasileiros de bioquímica.
- Próximas fases, na ordem: renal (creatinina, ureia, TFG), lipídeos, glicose, fígado/enzimas, tireoide e demais hormônios, ferro/vitaminas, coagulação, gasometria. Cada uma só com fonte lida.
