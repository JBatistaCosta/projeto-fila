# Treino do ditado com fala sintética (Resultados laboratoriais)

Objetivo: medir e melhorar o ditado por voz (Vosk pt-BR, offline) sem depender só de testes à mão. **Sem IA generativa e sem enviar áudio ou dado de paciente a serviço externo**: tudo roda na máquina de quem testa, com frases de teste sintéticas.

## Ferramenta (`scripts/ditado-treino/`)
- `frases.mjs`: frases de teste (nome do exame, número, sigla letra a letra, unidades). O esperado é a própria fala ideal passada pelo `normalizarDitado`.
- `gerar_e_ouvir.py`: gera cada frase com a voz Piper pt-BR (`pt_BR-faber-medium`) **variando** velocidade (`length_scale` 0,75 a 1,35), entonação e ritmo (`noise_scale`, `noise_w_scale`), tom (reamostragem com ffmpeg, mantendo a duração), volume (15% a 100%) e ruído (SNR 8 a 25 dB), com 0,4 s de silêncio antes. Depois ouve com o MESMO modelo e as MESMAS gramáticas do app (restrita, livre e de siglas) e grava palavras, confiança e tempos em JSON.
- `avaliar.mjs`: passa o JSON pelo mesmo caminho do app (`inserirSiglas` → `mesclarFala` → `normalizarDitado` → leitor da barra) e mostra acertos de texto e de **exame + valor**, por velocidade/tom/volume/ruído e as frases que mais erram. Aceita `--apelidos arquivo.json` para testar apelidos pessoais.
- Como rodar: `pip install piper-tts vosk` (o pacote `srt` pode precisar de um arquivo vazio `srt.py`), baixar a voz de huggingface.co/rhasspy/piper-voices (pt/pt_BR/faber/medium) e extrair `public/vendor/vosk/vosk-model-small-pt-0.3.tar.gz`; depois `python3 scripts/ditado-treino/gerar_e_ouvir.py --voz ….onnx --modelo vosk-model-small-pt-0.3 --saida res.json --variacoes 6` e `node scripts/ditado-treino/avaliar.mjs res.json`.
- Limite: é UMA voz sintética; ela mostra padrões do modelo, não a sua voz. Voz real continua sendo o teste final (use "Apelidos do ditado" para o que for só seu).

## O que a medição mostrou (dez/2026)
1. **Conectivo "e" dos números**: o modelo escreve "cento **i** vinte", "oitenta **em** nove" e às vezes "três **e** vírgula dois" no lugar de "treze vírgula dois". Corrigido em `normalizarDitado` (`CONECTIVO`, `consertarNumeros`). "Três e vírgula" vira 13; "três vírgula dois" continua 3,2. (a conferir)
2. **Nomes de letras**: o modelo pequeno **não conhece** "gê", "ene", "efe", "dáblio" (nem "tsh", "hdl"…), e o reconhecedor de vocabulário engole o resto das letras. Soluções: (a) terceiro reconhecedor só com letras e dígitos (`gramaticaSiglas`), cujo resultado com tempos entra no lugar do trecho engolido (`inserirSiglas`); (b) sinônimos do que o modelo escreve (`gue`/`je`→g, `eni`→n, `se`→c); (c) `ajustarSigla`: letra perdida ou trocada vira a sigla do catálogo a 1 letra de distância, e entre empate vale a mais pedida (`sh`→tsh); `hbc`/`hba`→hba1c. **Limite**: siglas com G, N, F e W (TGO, TGP, GGT, FA…) continuam falhando; diga o nome inteiro ("transaminase oxalacética") ou cadastre um apelido.
3. **Palavras que o modelo não tem** (glicada, ferritina, triglicerídeos, leucócitos em certas vozes): saem como palavras parecidas ("delicada", "retina", "conceito"). Entraram **apelidos padrão** (`data/apelidosPadraoVoz.js`, valem para todos; os do médico têm prioridade).
4. Volume baixo e ruído forte (SNR 8 dB) derrubam o acerto mais que velocidade ou tom: fale perto do microfone.

## Resultado (mesma amostra de 216 áudios, exame + valor certos)
Antes das mudanças: 42% (mesclado). Depois: 49%. Em amostra NOVA (seed 2, não usada para ajustar): 45% com as mudanças; sem o passo de siglas, 42%. O reconhecedor restrito sozinho fez 46%: com esta voz sintética o reconhecedor livre quase não ajuda (23%); vale rever a regra de mescla com fala real. É voz sintética com modelo pequeno: o número serve para comparar versões, não para prometer precisão.

## Como evoluir
- Mandar ao projeto os erros reais do seu microfone (texto da barra + o que disse) para virarem apelidos padrão.
- Trocar o modelo pequeno por um maior (Vosk `vosk-model-pt-fb-v0.1.1`, ~1,6 GB, pesado demais para o navegador) só com decisão do João.
- Tudo aqui é "a conferir"; não grava nada no paciente.

## Atalhos padrão (nome por extenso → sigla)
Em `data/apelidosPadraoVoz.js`: "transaminase oxalacética" → tgo, "transaminase pirúvica" → tgp, "gama glutamil transferase" → ggt, "hormônio tireoestimulante" → tsh, "proteína c reativa" → pcr, "velocidade de hemossedimentação" → vhs etc. Servem principalmente para siglas com G, N, F e W, que o modelo não consegue soletrar. Os apelidos do próprio médico (seção "Apelidos do ditado") continuam valendo primeiro. "A conferir".

## Apelidos padrão por exame (vários por exame)
`data/apelidosPadraoVoz.js` tem `EXAMES_APELIDOS`: para cada exame, `escrito` (o que entra na barra) e `falas` (um ou mais jeitos de falar). Entram nomes por extenso, jeitos coloquiais ("colesterol bom" → hdl, "glicemia de jejum"), soletrado como o modelo devolve ("agá dê ele" → hdl, "te gue o" → tgo, "gama gt" → ggt) e erros típicos de ouvido. Foram **filtradas** as falas que o leitor da barra já entende sozinho (176 removidas), para não trocar à toa. 76 exames com apelido, 156 falas. O médico continua tendo os dele em "Apelidos do ditado" (valem primeiro, limite de 200 só para os pessoais).
Para acrescentar: nova entrada em `EXAMES_APELIDOS` (fala sem acento, minúscula) + teste. Tudo "a conferir". Cuidado com falas curtas que existem em frases normais (ex.: "e dois" nunca pode virar estradiol).

## 2ª rodada (outras vozes)
Vozes pt-BR do Piper: `faber` (homem), `cadu` e `jeff`. A voz `jeff` quase não gera fala inteligível para o modelo (10%) e foi descartada como teste; `cadu` deu 52% (exame+valor certos) depois desta rodada. Padrões achados e tratados em `normalizarDitado` (todos "a conferir"): "por" que some ("seis vírgula cinco cento" → 6,5%), "mil" que some ("sete quatrocentos" → 7400, só dígito de 2 a 9 + centena, sem número antes), unidade sem "por" ("miligramas decilitro" → mg/dl), "hb ce"/"hbc" → hba1c. **Não resolvidos**: o "um" antes de "vírgula" some ("magnésio vírgula nove"), "trinta e" some no começo do número, FAN falado como palavra some. Peça sempre a fala real: a voz do médico é o teste final.

## Velocidade da fala x acerto (varredura, 13/12/2026)
`gerar_e_ouvir.py --velocidades 0.6,0.75,0.9,1,1.1,1.25,1.4,1.6` gera as mesmas 36 frases só variando a velocidade (sem ruído, tom e volume normais); `avaliar.mjs ARQ --curva curva.json` calcula o acerto por velocidade e `grafico_velocidade.py` desenha (imagem: `/mnt/project-files/ditado/velocidade-x-acerto.png`).
Resultado (exame + valor certos, 36 frases por ponto, erro de amostragem de uns ±8 pontos):
- Entre 0,6x e 1,25x a taxa fica numa faixa de **56% a 72%**, sem tendência clara: falar mais devagar não ajudou de forma visível.
- Acima de 1,4x cai (voz faber: 50% em 1,4x e 44% em 1,6x; voz cadu: 56% em 1,6x). Fala muito corrida perde palavras curtas ("e", "um", "por", "mil").
- Com áudio limpo o acerto é maior (56% a 72%) que na rodada com ruído e volume variados (cerca de 45% a 52%): ruído e volume baixo atrapalham mais que a velocidade.
Conclusão prática: falar em ritmo normal ou um pouco mais devagar, claro e perto do microfone.

## Comparação com o Whisper (teste offline, 2026-12-13)
`scripts/ditado-treino/whisper_ouvir.py` roda o Whisper pequeno (faster-whisper, CPU, int8) no mesmo corpus sintético (voz faber, 36 frases x 8 variações). Só experimento; **nada disso está no app**.
- Whisper pequeno sem dica: exame+valor certos **8%**. Com lista de exames como dica inicial: **23%**.
- Vosk pequeno (mesmo tipo de corpus): cerca de 45-52%; "só o valor": 86-92%.
- Erros típicos do Whisper: nome do exame deformado ("remodobina", "paquetas"), vírgula decimal perdida ("13 2"), sigla soletrada ("vê cê eme" virou "dc-1939").
- Limite do teste: uma voz sintética, sem sotaque real; uma voz humana pode mudar os números a favor do Whisper. Conclusão provisória: não compensa trocar sem medir com a voz real do João.
