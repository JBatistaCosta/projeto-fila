# Bulas do BulasMed: banco de bulas, pareamento e lotes

O BulasMed é **referência secundária**: o próprio site diz que a bula é um registro histórico e que não substitui a bula oficial (Anvisa). O texto é mostrado com esse aviso e a IA, quando usada, só gera sugestões para revisão humana.

## Peças

| Peça | Onde | Para que serve |
|---|---|---|
| Índice de nomes | `public/src/data/bulasmedIndex.js` | nome normalizado → final do endereço da bula (a do paciente é a preferida) |
| Variantes por apresentação | `public/src/data/bulasmedVariantes.js` | nomes com mais de uma bula (comprimido x suspensão, 10 mg x 20 mg…): nome → `[[final do endereço, apresentação], …]` (708 nomes) |
| Gerador | `scripts/gerar-bulasmed-modulo.py` | gera os dois arquivos acima a partir de `scripts/bulasmed-indice.py` (só lista nome e link, 1 pedido a cada 3 s) |
| Banco de bulas | coleção `bula_texts` (leitura: logado; escrita: SuperAdmin) | texto completo por seções, `audience`, `bula_date`, `manufacturer`, `aliases`, `collected_at` |
| Lote | `.github/workflows/bulasmed-lote.yml` + `scripts/bulasmed-lote.mjs` | modo `coletar` copia bulas sem IA (até 500 por rodada e pula as já copiadas); `sem-ia` só mede; `gemini`/`anthropic` extraem sugestões |
| Barra lateral | `public/src/ui/BulaSidebar.js` | abre ao clicar no card do item na receita |

## Agendamento diário (coletar)

O workflow `bulasmed-lote.yml` roda sozinho **todo dia ≈ 03:17 (Brasília)** no modo **coletar**: sem IA (custo zero), até **200 bulas por vez**, só de quem ainda não tem bula em `bula_texts`, com pausa de 5 s entre pedidos. O resumo aparece na aba Actions (Summary). O disparo manual continua igual (comece em *Simular*). Para desligar o agendamento: Actions → *Lote de bulas do BulasMed* → "…" → *Disable workflow*.

## Bulas da Anvisa baixadas à mão (fonte oficial)

O Bulário da Anvisa **bloqueia acesso automático** e **não pode ser embutido** em outro site (`X-Frame-Options: SAMEORIGIN`); não se contorna bloqueio. Por isso **não há navegador embutido**: você navega no Bulário numa aba ao lado, baixa a "Bula do profissional" (PDF) e o sistema importa na hora.

**Caminho principal — tela no sistema:** Super Admin › Catálogo › **Bulas da Anvisa** (`BulaAnvisaImportPage.js`).
- Arraste um ou vários PDFs (ou "Escolher PDFs…"). O PDF é lido **no navegador** com pdf.js (`public/assets/pdfjs/`, carregado só nessa tela; `pdfTexto.js`), **sem IA** e sem enviar o arquivo a servidor.
- A fila mostra nome, registro, data, público, nº de seções, quantos medicamentos do catálogo a bula atende e a situação: **Pronto** (já marcado), **Já importada** (só regrava se você marcar), **Sem registro legível** ou **PDF sem texto** (não dá para importar). Nada é salvo sem o clique em **Salvar selecionados**.
- **Vigiar pasta Downloads** (só Chrome/Edge, File System Access): escolha a pasta uma vez; PDFs novos que caírem nela entram na fila sozinhos (os antigos são ignorados). A permissão vale só para a sessão.
- Na ficha do medicamento, o link **"📥 Bulário ANVISA ↗ (baixar bula)"** abre o Bulário já buscando aquele medicamento (genérico pela substância, marca pelo nome) e lembra de importar o PDF.

**Caminho em lote (alternativa):** PDFs na pasta `bulas-anvisa/` + workflow **Importar bulas da Anvisa** (`importar-bulas-anvisa.yml`, `scripts/importar-bulas-anvisa.mjs`, usa `pdftotext`; simula por padrão). Útil para muitos arquivos de uma vez.

**Formato (os dois caminhos usam `public/src/utils/anvisaPdf.js`):** leitor de registro (9 dígitos), data de aprovação, público e seções ("1. INDICAÇÕES"…); cada bula vira `bula_texts/anvisa_{registro9}_{aaaammdd}` (`source: 'anvisa'`, `aliases: ['anvisa_reg_{registro9}']`; reimportar o mesmo PDF sobrescreve). PDF sem número de registro legível não é importado.

Na receita, `BulaSidebar.js` procura primeiro a bula da Anvisa pelo registro do item (`item.catalog.registro_anvisa`, `anvisaAliasForItem` em `bulaLookup.js`); se existir, mostra "Bula · Anvisa (fonte oficial)"; senão, segue o BulasMed.

## Como o pareamento funciona

1. **Nome**: tenta marca, depois substância (`namesForItem`), normalizado sem acento, caixa e parênteses (`bulasmedKey`).
2. **Apresentação**: se o nome tem várias bulas (`BULASMED_VARIANTES`), `escolherVariante` pontua as palavras da apresentação do BulasMed contra o texto do cadastro (forma, concentração, nome). Palavra de forma igual vale 1, dose igual vale 2 e dose que a bula tem e o cadastro não tem desconta 1,5. Se nada combinar, vale a bula padrão do índice.
3. **Troca manual**: quando o nome tem mais de uma bula, a barra lateral mostra uma lista para escolher outra. A escolha vale só para aquela abertura da barra; ainda não é gravada no cadastro.
4. **Lote**: `pickCandidates` usa a mesma escolha com `cmed.presentation/concentration/form`, não repete a mesma bula (dedupe por endereço) e `coletar` ainda pula o que já está em `bula_texts` (inclusive pelos apelidos).

Exemplo: "Atak Clav" tem duas bulas no BulasMed, "(Comprimido)" e "(Pó para suspensão oral)". Um cadastro em suspensão passa a abrir a segunda.

## Limites conhecidos

- Glossário do BulasMed: palavras explicadas em balão trazem um número de referência (`<sup class="tip">2</sup>`). `htmlToText` (`functions/bulasmedFetch.js`) tira esse número desde 25/10/2026; bulas coletadas antes disso guardam "célula 2" (sem `text_version` ou com valor menor que 2). Para limpá-las: workflow "Lote de bulas do BulasMed", IA = `recoletar` (comece com Simular = true para ver quantas são); ele baixa de novo só essas, no mesmo ritmo lento (5 s entre bulas), grava por cima e mantém os apelidos. Rodar de novo até a fila zerar (até 1000 por vez, cerca de 1h45 a 5 s por bula).

- O pareamento é por texto; não há checagem rigorosa de dose ou forma, e nomes sem apresentação parecida caem na bula padrão.
- Uma ficha por grupo de substância é processada no lote; apresentações diferentes do mesmo grupo abrem a bula certa na barra lateral, mas só a primeira é buscada pelo lote.
- Bula do paciente costuma ter poucas seções (1 a 4); a do profissional tem 12 a 13. O lote prefere a do profissional quando existe.
- Relatório de grafia (somente leitura): workflow `grafia-bulasmed.yml`, usa `data/bulasmed_nomes.json` (gerado junto com o índice).
- Regerar o índice: `python3 scripts/bulasmed-indice.py saida.json` e depois `python3 scripts/gerar-bulasmed-modulo.py saida.json`; rodar os testes.

## Grafia de marcas pelo BulasMed (feito em 16/10/2026)

O BulasMed traz siglas e maiúsculas de marca (ex.: "Duomo HP", "Deocil SL", "ForITUs"). Varremos os 9.139 nomes dele atrás de siglas repetidas e o João aprovou as listadas em `MARCA_UPPERCASE` (`public/src/utils/medicalName.js` e cópia em `functions/cmedTransform.js`, sempre alterar as duas; `medicalName.test.mjs` confere).

- Ficam de fora, por serem ambíguas ou palavras comuns: LA, AP, CD, CR, PRO, SIC, AZ, PI, ADE, SPRAY, DEPOT.
- Maiúscula no meio da marca (NovoRapid, CellCept, PantoCal, ForITUs) não se recupera por regra. As 37 marcas do banco real que diferiam só na grafia foram aprovadas em 16/10/2026 e estão em `public/src/data/brandSpelling.js` (cópia em `functions/brandSpelling.js`, alterar as duas; `medicalName.test.mjs` confere). `formatBrandName` e `formatTradeName` devolvem essa grafia quando o nome inteiro da marca bate (sem acento nem caixa). Nada é gravado no banco: vale na tela e na receita, e uma nova importação da CMED não desfaz.
- Para incluir outra marca: rodar o workflow `grafia-bulasmed.yml`, aprovar as linhas e acrescentar nas duas listas.

## Posologia lida da bula (candidatos para a barra de comando; 05/12/2026)
`public/src/utils/posologiaBula.js` (`extrairPosologias`, `relatorioMarkdown`) lê a seção "POSOLOGIA E MODO DE USAR" (bula do profissional) ou "COMO DEVO USAR ESTE MEDICAMENTO?" (paciente) de um texto de bula, separa as frases com dose e frequência e passa cada uma pelo interpretador por extenso (`interpretaPosologia.js`, sem IA). Para PDF baixado à mão: `node scripts/posologiaBulaPdf.mjs bula.pdf > relatorio.md` (precisa do `pdftotext`). A saída é uma tabela com o trecho original, a linha da barra, a frase gerada e as pendências; frase não entendida fica "revisar". **Só lista candidatos**: nada é aplicado nem gravado, tudo "a conferir" pelo João. **Faixa de peso ou de idade** ("10 a 15 kg", "acima de 30 kg", "de 2 a 6 anos", "até 10 kg") **é uma prescrição distinta** (decisão do João): cada faixa vira uma linha própria com um **rótulo (label)** curto ("10 a 20 kg", "acima de 20 kg", "6 a 12 meses", "Adultos") e a condição no formato de `caseLogic.js` (`between`/`cmp`, idade em anos), pronta para virar um caso. Não lê ajuste renal/hepático. Teste: `node --test public/src/utils/posologiaBula.test.mjs`. Ainda não ligado à tela.

### Relatório de posologias a partir do banco de bulas (05/12/2026)
Sem precisar de PDF: o workflow manual **Posologias lidas das bulas** (`.github/workflows/posologia-bulas.yml`, `scripts/posologia-bulas-banco.mjs`) lê a coleção `bula_texts` (bulas do BulasMed coletadas pela rotina diária e bulas da Anvisa importadas), pega só as seções de posologia (`extrairPosologiasDeSecoes`) e gera `posologias-bulas.md` (Artifacts da execução + resumo). **Somente leitura**: não grava nada no banco. Opções: `limite` (1 a 500) e `nome` (filtra pelo nome da bula). A Anvisa continua sendo a fonte oficial; o BulasMed é referência secundária, então tudo sai "a conferir".

### Página Super Admin › Segurança › Posologias das bulas (05/12/2026)
`ui/PosologiasBulaPage.js` + `utils/posologiasBula.js` + `services/posologiasBulaService.js`; coleção `posologias_bula/{idBula}` (leitura: logado; escrita: Super Admin; publicar **hosting + regras**). São posologias **gerais** sugeridas pelas bulas já coletadas (`bula_texts`), não a prescrição de um paciente (decisão do João).
- Botão "Ler próximas bulas do banco" (10 a 100 por vez, em ordem de identificador; cada bula pode ser grande): roda `extrairPosologiasDeSecoes` e grava um documento por bula com os itens. Cada **faixa de peso, idade ou público é uma posologia distinta**, com seu **rótulo (label)**.
- Cada item mostra o trecho da bula, o comando da barra (editável, com a frase gerada na hora e as pendências) e a situação **a conferir / aprovada / descartada** (nome do revisor e data obrigatórios). Editar o comando volta o item a "a conferir". Ler de novo a mesma bula mantém as decisões (id = bula + trecho); item decidido que sumiu da bula fica marcado "não aparece mais na bula".
- Filtros: situação, busca (medicação, rótulo, trecho) e "só as que o leitor entendeu por inteiro". Lista paginada.
- Ainda **não** vira modelo nem caso por peso/idade e não aparece para o médico: próximo passo, depois que o João aprovar uma amostra. Testes: `node --test public/src/utils/posologiasBula.test.mjs`; navegador `tests/browser/posologiasBula.e2e.mjs`.
- **Exportar resultado:** botão "⬇ Exportar resultado (N)" na página: baixa em Markdown (`posologias-bulas-AAAA-MM-DD.md`) toda a lista filtrada (todas as páginas), com trecho da bula, comando (e o que o leitor tinha proposto, se foi editado), frase gerada, situação e revisão. Serve para o revisor compartilhar o resultado (`exportarMarkdown` em `utils/posologiasBula.js`). Não leva dado de paciente.

### Tipos de frase e correções do leitor (05/12/2026, a partir do primeiro relatório do João)
O primeiro relatório real mostrou frases que não são prescrição virando posologia (ex.: "caso seja necessário, a dose pode ser aumentada para 10 mg" saía como "Usar 10 mg, se necessário"). Agora cada frase tem um **tipo** (`tipoDaFrase`, em `utils/posologiaBula.js`): **posologia** (única que vira comando da barra), **titulação** (aumento de dose, "após uma semana", "1ª semana…"), **limite de dose** ("dose máxima", "não exceder"), **ajuste renal/hepático** e **com exceção** ("exceto…"). Os outros tipos não geram comando nem frase: mostram o trecho e uma nota (estruturar à mão). A página tem filtro por tipo (padrão: Posologias).
- Enfeites ("a dose recomendada é de", "recomenda-se", "deve ser tomado", "Fase de titulação") e o **nome do medicamento** saem antes de interpretar; a indicação no começo ("Para dor pós-operatória,", "Em crises agudas de gota…") vira rótulo; "Dose inicial" e "Manutenção" também; sem nada, o rótulo é "Geral".
- **Via oral inferida da apresentação** (seção "Apresentações" só com comprimido/cápsula/solução oral, sem injetável, pomada, colírio etc.): entra como "por via oral" com a nota "inferida: confira". Sem isso a via continua "Falta a via".
- O interpretador entende "diários/diária" (= 1 vez ao dia) e "durante os próximos N dias".
- Lista de palavras não entendidas resumida (6 primeiras + "e mais N").
- Ainda não faz: virar a titulação ("1ª semana … 2ª semana …") em fases automaticamente.

## Esquema por semana (dezembro/2026)
O interpretador (`interpretaPosologia.js`, `semanasEmFases`) reconhece "1ª semana: …; 2ª semana: …", "semana 2 a 4: …", "na primeira semana … na segunda semana …" e "a partir da 3ª semana: …" (fase final sem duração). Cada marca vira uma fase (`>`), com duração em semanas (faixa "2 a 4" = 3 semanas; marca isolada = 1 semana, ou até a marca seguinte). A via escrita em qualquer lugar vale para todas as fases; o texto antes da primeira marca também. Exige 2 ou mais marcas. No leitor de bulas, `frasesDe` mantém o esquema numa frase só e uma "titulação" por semana que vira fases passa a ser posologia, com a nota "convertido em fases": confira as durações. Titulação sem semanas (aumentos "gradualmente") continua separada. Tudo "a conferir".
Além do esquema completo (fases), cada título de semana ("1ª semana", "Semanas 2 a 4", "A partir da 3ª semana") vira também uma posologia própria, com o título como rótulo (`semanasSeparadas`); o esquema completo recebe o rótulo "Esquema completo". O João aprova o que quiser usar (o esquema inteiro, as semanas soltas, ou os dois).
Correções após a 2ª exportação do João: na releitura, o comando que o leitor propôs antes e que o revisor não editou é trocado pelo novo (antes ficava o antigo); "caso seja bem tolerado aumentar para:" sai das semanas; "12ª semana em diante" vira fase final; "como manutenção do tratamento" vira observação entre chaves; semanas não recebem os rótulos "Manutenção"/"Dose inicial" da frase toda; a linha da barra mostra observações entre `{}` (não mais o código interno).

## Cobertura do leitor (dezembro/2026)
Teste em 100 bulas do banco: só 3 tinham posologia reconhecida. Causa: o banco quase nunca separa "Como devo usar este medicamento?" (bula do paciente) em seção própria; o texto fica todo dentro de "IDENTIFICAÇÃO DO MEDICAMENTO". O leitor agora procura a linha do título dentro do texto todo (`recortePosologia`, até o próximo título de pergunta/seção), limpa entidades HTML que sobraram (`&reg;`, `&sup2;`) e ignora subtítulos soltos ("Posologia…", "Modo de uso"). Depois: 71 de 100 bulas com candidatos (287 frases). O relatório do banco (workflow `posologia-bulas.yml`) agora também gera `diagnostico-posologias.md` com o motivo de cada bula sem achado.
Limpeza do leitor após a 3ª exportação (263 posologias, 187 sem via): a via oral é inferida também do próprio texto ("comprimido", "cápsula", "uso oral"…, sem sinal de outra via; `viaEvidente`), sempre com a nota "confira"; "Para o tratamento de X:" vira o rótulo "X"; saem "a dose diária recomendada é de", "os pacientes devem…", "você deve tomar", "recomenda-se utilizar" e equivalências entre parênteses "(4 mg)". Frases longas com condições, populações especiais ou vários medicamentos continuam como "revisar": são para o João editar na página.

## IA para interpretar posologias (saída estruturada, dezembro/2026)
Na página Posologias das bulas, o botão "🤖 Interpretar com IA" (por item) e "🤖 IA nos itens a revisar desta página" (até 8 trechos por chamada) mandam à IA **só o trecho público da bula**; nada de paciente. Função `interpretarPosologiasIA` (`functions/posologiaIA.js`, só Super Admin, Gemini com a chave `GEMINI_API_KEY` que as Functions já usam; modelo de `system_config/ai_settings`, `providers.gemini.model`; temperatura 0). **A IA não escreve a linha da barra**: devolve JSON com esquema fixo (`responseSchema`: `trecho_id`, `tipo`, `rotulo`, `faixa` de peso/idade e `fases` com dose, unidade, via, frequência, duração, momento, condição, observação; todos os campos de lista fechada são enums). O servidor sanea a resposta (enum fora da lista ou número absurdo viram "não informado"/null); o navegador monta a linha (`utils/posologiaEstruturada.js`) e o `parseFases` confere. A sugestão fica no item (`ia.sugestoes`), roxa, "a conferir", com o botão "Usar esta linha" (copia para o comando e volta o item a "a conferir"); entra na exportação. Faixa de dose ("150 a 200 gotas") usa o menor valor e deixa a faixa como observação com aviso. Publicar: hosting + `functions:interpretarPosologiasIA`. Limites da camada gratuita do Gemini valem; sem custo registrado em `ai_usage_logs` (não é logado).

## Protocolos e consensos como segunda fonte (dez/2026)
- Na página Super Admin › Segurança › Posologias das bulas há o quadro **📚 Protocolos e consensos**. Informe título, entidade, ano e **link da fonte** (obrigatórios: entidade e link), escolha o PDF (lido no navegador por `utils/pdfTexto.js`, sem IA, nada é enviado) ou cole o texto e clique em "Ler documento".
- `utils/posologiaProtocolo.js`: `dividirProtocolo` corta por títulos de tópico (numerados ou em maiúsculas); o título curto do tópico vira prefixo do rótulo; as frases passam pelo mesmo leitor das bulas (`lerSecoes`). `montarDocProtocolo` grava em `posologias_bula/protocolo_<hash>` (mesmo id ao reler o mesmo título+ano: decisões e comandos editados ficam). Máximo de 300 itens por documento; o resto é avisado.
- O link aparece em cada item ("fonte ↗") e na exportação. Tudo "a conferir"; só o revisor aprova. A IA (botão por item/lote) vale também para esses trechos.
- Download dos PCDTs: gov.br/conitec abre daqui (robots permite); o PDF baixa com `/@@display-file/file` no fim do link. Sites que bloqueiam: baixar à mão.
- Teste: `node --test public/src/utils/posologiaProtocolo.test.mjs`; navegador `tests/browser/posologiasBula.e2e.mjs`.
- **Rotina de download dos PCDTs:** workflow manual `baixar-pcdts.yml` (Actions › Baixar PCDTs; campos: letras do índice, limite, filtro de nome) chama `scripts/baixarPcdts.mjs`: lê o índice de gov.br/saude/pt-br/assuntos/pcdt, baixa os PDFs com pausa de 2 s, para se o site bloquear (nunca contorna) e entrega a pasta `pcdts/` (com `_indice.json` com o link de cada PDF) como arquivo para baixar do GitHub (guardado 14 dias). Depois é só importar cada PDF no quadro "Protocolos e consensos", colando o link do índice.
- **Botão "Buscar PCDTs desta letra"** (no quadro de protocolos): chama as funções `listarProtocolosGov` e `baixarProtocoloGov` (`functions/protocolosGov.js`, só Super Admin; só PDFs de www.gov.br/saude e www.gov.br/conitec; para se o site bloquear; PDF até 7 MB). "Usar este PDF" baixa, lê o texto no navegador e preenche título, entidade e link; o revisor informa o ano e clica em "Ler documento". Publicar: hosting + `functions:listarProtocolosGov,functions:baixarProtocoloGov`. Teste: `node --test functions/protocolosGov.test.js`.
- **Roteiro da IA revisado (6/12/2026):** o Gemini agora recebe, além do trecho, a **fonte** (`bula` ou `protocolo`, `fonte` no pedido), pede o campo `medicamento` (nome como está no texto; em protocolo o nome vem da frase) e a instrução ficou mais estrita: só devolve item se a frase prescreve dose (descrição de estudo, % de resposta, valor de exame e diagnóstico → itens vazios), faixa de dose guarda mínimo e máximo, "mg/dia em 2 doses" não é dividido, uma alternativa por item, "na dúvida, não informado". Há 3 exemplos curtos no roteiro (`INSTRUCAO` em `functions/posologiaIA.js`). A sugestão continua "a conferir" e a linha da barra é montada pelo navegador. Publicar: hosting + `functions:interpretarPosologiasIA`.
- **Filtro do leitor de protocolos (6/12/2026):** teste em 12 PCDTs mostrou muito ruído (frases de estudo e diagnóstico viravam posologia). Agora: tópicos como Diagnóstico, Epidemiologia, Introdução e Rastreamento são ignorados; a frase só vale com dose + unidade e via/frequência, sem "%", "estudo", "grupo placebo", "valores maiores que" etc. (`ehPosologiaReal`); o nome do medicamento sai da própria frase (`medicamentoDe`: "Ácido Fólico: 5 a 10 mg", "A dose de abiraterona é…") e entra no rótulo. Nos 12 PDFs o total caiu de 113 para 66 achados, a maioria com o medicamento no rótulo. Ainda a conferir: frases sem nome claro e "Limite de dose" com comando vazio.
