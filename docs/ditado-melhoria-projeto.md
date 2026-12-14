# Projeto: como melhorar o ditado de resultados (proposta, dez/2026)

Estado: **proposta, nada disso está implementado** (só a medição). Limites mantidos: offline, sem enviar áudio, sem IA generativa, tudo passa pela prévia editável, conteúdo clínico novo "a conferir".

## 1. O que sabemos (medido com voz sintética, scripts em `scripts/ditado-treino/`)
- Frase inteira ("hemoglobina treze vírgula dois"): **45% a 52%** de acerto de exame+valor.
- **Só o valor** ("treze vírgula dois", gramática pequena de números e respostas): **86% (voz faber) e 92% (voz cadu)**, e 92% a 93% com áudio limpo. Ou seja, o que derruba o acerto é ouvir o NOME do exame e a sigla, não o número.
- Causas do erro do nome: o modelo pequeno (Vosk pt, 31 MB) não conhece siglas nem várias palavras do exame (glicada, ferritina, triglicerídeos, "gê", "ene", "efe"); ruído e volume baixo pesam mais que a velocidade (docs/ditado-treino.md).
- Erros que sobram no valor: "um" antes da vírgula some ("virgula 8"), "trinta e" some, "cem" não sai.

## 2. Ideia central: o médico NÃO precisa ditar o nome do exame
O nome já está na tela (painel, busca, barra). Falar só o número é o que o modelo faz bem. Proposta em 4 etapas, da mais barata e eficaz para a mais pesada.

### Etapa 1: "Ditar só o valor" (recomendada primeiro)
- Ao abrir uma coleta com um painel (ex.: Hemograma), cada cartão de exame ganha foco em ordem. O microfone usa a gramática de valores (`gramaticaNumeros`, já criada no experimento). O médico fala "treze vírgula dois" e o valor entra no cartão em foco; "próximo"/"pula" avança; "volta" retorna; "aplicar" confirma. O Enter já desce ao exame de baixo (#346), então a navegação existe.
- Resposta qualitativa ("reagente", "não reagente", "traços") usa a mesma gramática pequena.
- O modo atual (frase inteira, com nomes) continua como "Ditado livre".
- Correções de ouvido do valor (heurísticas de texto, como as de "por cento" e "mil" que somem): acrescentar "vírgula 8" sem inteiro → pedir confirmação em vez de chutar.
- Medida de sucesso: ≥ 90% de valor certo no harness sintético (hoje 86% a 92%) e, na prática, menos correções manuais.

### Etapa 2: "Aprender com a minha correção"
- Quando o médico edita o texto ditado na prévia, o app compara "o que ouvi" com "o que ficou" e sugere "Salvar 'a gata' = agá nos meus apelidos?" (um toque). Mesmo armazenamento `res_apelidos_voz` (só no navegador, sem dado de paciente).
- Contador local de ditados e correções (só números, sem texto) para sabermos se melhora.

### Etapa 3: "Calibrar minha voz" (5 minutos, uma vez)
- Tela com os ~40 exames mais pedidos: o app mostra o nome, o médico fala, o app grava só o TEXTO reconhecido (não o áudio) e cria o apelido "como o microfone me ouve" → nome do exame. Repetir 2 vezes para achar a variação. Gera apelidos pessoais automaticamente, funciona para qualquer sotaque/microfone.
- Os erros comuns de vários médicos podem virar apelidos padrão (com autorização de cada um; só texto).

### Etapa 4: modelo maior (decisão do João, não recomendada agora)
- Vosk grande pt (≈1,6 GB) é pesado demais para o navegador. Whisper pequeno rodando no navegador (transformers.js/whisper.cpp, ≈75 a 250 MB) reconhece muito mais vocabulário e aceita um "prompt" com os nomes dos exames, mas é rede neural geral, mais lento no celular e foge do "sem IA" que o João pediu. Só avaliar se as etapas 1 a 3 não bastarem.

## 3. Ordem sugerida e esforço
1. Etapa 1 (maior ganho, 1 PR médio): UI de foco por cartão + `gramaticaNumeros` + comandos "próximo/volta".
2. Etapa 2 (1 PR pequeno).
3. Etapa 3 (1 PR médio).
4. Rever com voz real depois de cada etapa (o João manda os erros; o harness sintético só compara versões).

## 4. Riscos
- Número ouvido errado entra no cartão: por isso a prévia editável e o destaque de valor fora do normal permanecem; nada é salvo sem confirmação.
- Dado de saúde: áudio nunca sai nem é gravado; só texto reconhecido na tela; apelidos e contadores locais sem dado de paciente.
- Ferramenta de medição: `modo_numero.py` + `frases-numero.mjs` (experimento da seção 1).

## Etapa 1 implementada: "Ditar só o valor"
- Botão **🎤 Ditar só o valor** ao lado de "Ditar" no formulário de coleta. Um reconhecedor só, com gramática pequena (`gramaticaNumeros`: números, vírgula, respostas e comandos; `ui/DitadoVoz.js` → `ligarDitadoValor`), em vez dos três do ditado livre (mais leve também).
- O cartão em foco fica com contorno azul. Fale só o resultado: "treze vírgula dois" entra no campo e o foco avança para o próximo exame que aceita valor (numérico ou qualitativo; texto livre e exames sem tipo são pulados). No último, o microfone para.
- Comandos: **próximo** (pula), **volta**, **apagar** (limpa o campo), **pronto** (encerra); podem vir junto do valor ("treze vírgula dois próximo"). "menor que zero vírgula cinco" vira `<0,5`. Resposta qualitativa ("não reagente") escolhe a opção do exame.
- Valor não entendido NÃO muda nada e avisa; "vírgula oito" sem inteiro pede para repetir. A unidade falada é ignorada (a unidade tem campo próprio). O médico revisa os cartões e salva como sempre.
- Lógica pura e testada em `utils/ditadoValor.js` (`interpretarValor`, `passoDitadoValor`; `node --test public/src/utils/ditadoValor.test.mjs`). O microfone em si só se testa com voz real.

## Etapa 2 implementada: "Aprender com a minha correção"
- O ditado agora lembra o texto que colocou na barra (`aoTexto`/`aoLimpar` em `ligarDitado`). Ao **aplicar** (Enter ou "aplicar"), `sugerirApelidos` (`utils/aprenderCorrecao.js`) compara esse texto com o que ficou: só **palavras trocadas** (1 a 3 apagadas, 1 a 4 escritas) viram sugestão; número trocado, texto acrescentado, sugestão já existente e trocas grandes são ignorados; no máximo 3 por vez.
- Para cada sugestão abre um aviso (SweetAlert2): "O microfone ouviu 'a gata' e você escreveu 'hb'. Salvar como apelido?" (Salvar apelido / Agora não). Salvou, entra em "Apelidos do ditado" (localStorage, só neste navegador, sem dado de paciente).
- Contadores locais (`res_ditado_stats`: ditados aplicados e quantos tiveram correção de palavras), só números, para medir se melhora. Nada de texto é guardado.
- Teste: `node --test public/src/utils/aprenderCorrecao.test.mjs`.

## Etapa 3 implementada: calibrar o ditado (6 frases)
Objetivo (decisão do João): a calibração **alimenta o padrão do sistema**, não só a voz de uma pessoa.
- Onde: aba Resultados, nova coleta, bloco "🎯 Calibrar o ditado" (`ui/CalibrarVozView.js`, lógica em `utils/calibrarVoz.js`, `ouvirUmaFrase` em `ui/DitadoVoz.js`).
- 6 frases estratégicas (`FRASES_CALIBRACAO`), cada uma cobre um grupo de erro do Vosk: hemograma com decimais; números grandes (mil); siglas soletradas (TSH, T4, TGO, TGP); bioquímica comum; nomes que o modelo não conhece (ferritina, vitamina D/B12, HbA1c, PCR); títulos e frações (FAN 1/160; "um sobre cento e sessenta" agora vira 1/160).
- O médico lê do jeito dele; o app mostra o que ouviu, quantos exames+valores saíram certos e sugere apelidos (`sugerirApelidos`). Ele guarda os que quiser (neste navegador) e **baixa `calibracao-ditado.json`**: só texto (o que foi ouvido, contagens e apelidos), sem áudio, sem paciente.
- Envio: manual (o médico manda o arquivo ao João). Nada vai a servidor automaticamente. João reúne arquivos de vários médicos; apelidos ambíguos ou que colidem com outro exame são descartados e o que entrar vira padrão "a conferir".
- Testes: `node --test public/src/utils/calibrarVoz.test.mjs`; navegador `tests/browser/resultados.e2e.mjs`. Microfone real não testado.
