# Crescimento infantil pelas curvas da OMS (calculadora)

Pedido do João (30/11/2026): z-score e percentil pelas curvas da OMS. Calculadora **"Crescimento infantil: z-score e percentil (curvas da OMS)"** (`public/src/data/calculadoras/crescimento-oms.js`), na aba Calculadoras do módulo do médico. Só informa (z-score, percentil, classificação); nada é gravado; "a conferir".

## Como calcula
- Método **LMS** da OMS: cada curva é guardada como três números (L, M, S) por idade e sexo; `z = ((medida / M)^L - 1) / (L * S)` (ou `ln(medida / M) / S` se L = 0); o percentil vem do z pela curva normal. Código: `public/src/utils/crescimentoOms.js` (funções puras, testes em `crescimentoOms.test.mjs`).
- **0 a 5 anos (padrões de 2006):** tabela do **dia de vida** (1.857 linhas), sem interpolar a idade. **5 a 19 anos (referência de 2007):** tabela **mensal** (61 a 228 meses), interpolando L, M e S linearmente entre dois meses. Peso para comprimento/estatura: passos de 0,5 cm, interpolação linear (erro < 0,01 de z).
- **Indicadores** (calcula todos os que as medidas permitem): peso para a idade (0 a 10 anos), estatura/comprimento para a idade (0 a 19), IMC para a idade (0 a 19), peso para o comprimento (menos de 24 meses) ou estatura (24 meses a 5 anos), perímetro cefálico (0 a 5 anos).
- **z ajustado:** acima de ±3, peso/idade, IMC e peso/estatura usam o ajuste recomendado pela OMS (continua linear a partir de SD2 e SD3, sem extrapolar a cauda). Estatura/idade e perímetro cefálico não são ajustados. Valores fora dos limites de plausibilidade da OMS (por exemplo z < −6 ou > +5 em peso/idade) geram aviso.
- **Idade corrigida:** com idade gestacional ao nascer abaixo de 37 semanas, usa-se a idade corrigida até 24 meses. **Posição da medida:** a OMS usa comprimento (deitado) abaixo de 24 meses e estatura (em pé) depois; se a medida foi feita do outro jeito, soma 0,7 cm (em pé antes de 24 meses) ou subtrai 0,7 cm (deitado depois).
- **Classificação** (cortes de z da OMS, a conferir): peso/idade < −2 baixo, < −3 muito baixo, > +2 elevado; estatura/idade < −2 baixa, < −3 muito baixa; IMC e peso/estatura < −2 magreza, < −3 magreza acentuada, > +1 risco de sobrepeso (até 5 anos) ou sobrepeso (a partir de 5), > +2 sobrepeso ou obesidade, > +3 obesidade (grave a partir de 5 anos); PC fora de ±2 pede atenção.

## Perímetro do braço e pregas (3 meses a 5 anos)
Tabelas diárias da OMS (dia 91 a 1856), mesmo método LMS, sem z ajustado: **perímetro do braço** (cm), **prega tricipital** e **prega subescapular** (mm). Antes de 3 meses a OMS não publica. A OMS não traz classificação oficial para pregas; a calculadora mostra z e percentil e só sinaliza abaixo de −2 ou acima de +2 como referência (braço também abaixo de −3). Medir: braço esquerdo, ponto médio entre acrômio e olécrano.

## Velocidades (0 a 24 meses)
Tabelas da OMS de **incremento** entre duas medidas: peso (intervalos de 1, 2, 3, 4 e 6 meses), comprimento e perímetro cefálico (2, 3, 4 e 6 meses). Campos "Velocidade: …anterior" (data e valores). Regras:
- O intervalo (data atual − data anterior) tem de ficar a cerca de 9 dias (0,3 mês) de um intervalo da tabela; senão a calculadora avisa quais existem.
- A linha da tabela é a **idade na primeira medida em meses completos** (0-2 mo, 1-3 mo…; no peso de 1 mês: 0-4 sem, 4 sem-2 m, 2-3 m…). Há linhas só até 24 meses no fim do intervalo (12 meses nas tabelas de perímetro cefálico de 2 e 3 meses).
- Peso em gramas: o z usa `incremento + Delta`, onde Delta é uma constante da tabela (400 g no intervalo de 1 mês, 350 g no de 6) que mantém os valores positivos; comprimento e perímetro cefálico em cm, sem Delta. Conferido contra os pontos −2, mediana e +2 SD da tabela.
- Corte de interpretação **abaixo de −2 / acima de +2** escrito por mim (a conferir). Idade corrigida da prematuridade vale também aqui.
- Fontes: https://www.who.int/tools/child-growth-standards/standards/weight-velocity , .../length-velocity , .../head-circumference-velocity , .../arm-circumference-for-age , .../triceps-skinfold-for-age , .../subscapular-skinfold-for-age. Fora desta versão: peso/comprimento e perímetro cefálico por altura (a OMS não publica).

## Gráficos das curvas (versão 3)
Pedido do João (30/11/2026): plotar as curvas e mostrar o ponto. Para cada indicador calculado (peso/idade, estatura/idade, IMC, peso/estatura, perímetro cefálico, braço e pregas), a saída mostra um gráfico SVG com as linhas z = −3, −2, −1, mediana, +1, +2, +3 da OMS (mediana verde, ±1 cinza, ±2 laranja, ±3 vermelho tracejado) e o **ponto azul** da criança com o z. Até 5 anos o eixo é a idade em meses (curvas de 0 a 60 meses, tabela diária); depois, anos (61 a 228 meses; peso até 120). Peso para comprimento/estatura usa a medida em cm no eixo x. O ponto usa a idade corrigida quando há prematuridade. Código: `curvaIndicador` em `utils/crescimentoOms.js` (pontos), `utils/graficoCurvas.js` (SVG próprio, sem biblioteca), gancho `graficos(v)` na calculadora e bloco "Curvas de crescimento" em `ui/CalculadorasView.js` (aberto por padrão; o texto copiado para o prontuário não leva gráfico). Fora desta versão: gráficos das velocidades, histórico de várias medidas na mesma curva (exigiria gravar dados do paciente: decisão do João, LGPD).

## Dados (gerados, não editar à mão)
`public/src/data/curvasOms.js` (≈650 KB) é gerado por `scripts/gerar-curvas-oms.py` a partir das planilhas oficiais de z-score da OMS ("expanded tables"), públicas e baixadas sem bloqueio:
- 0 a 5 anos: https://www.who.int/tools/child-growth-standards/standards (peso, comprimento/estatura, perímetro cefálico, peso para comprimento/estatura) e https://www.who.int/toolkits/child-growth-standards/standards/body-mass-index-for-age-bmi-for-age (IMC; a página antiga dá 404).
- 5 a 19 anos: https://www.who.int/tools/growth-reference-data-for-5to19-years/indicators (IMC, estatura, peso 5 a 10 anos).
Para regenerar: baixar as planilhas para uma pasta (nomes `wfa-boys-...`, `acfa-`, `tsfa-`, `ssfa-` e `ttt-weight`/`ttt_length`/`ttt_headc` das velocidades; ver `ARQ`, `ARQ_DIA91` e `VEL` no script) e rodar `python3 -I scripts/gerar-curvas-oms.py PASTA`; depois `node --test public/src/utils/crescimentoOms.test.mjs`. O arquivo carrega com a página do módulo do médico (importação estática); se pesar, passar para importação sob demanda.

## A conferir pelo João (pendências na área de revisão)
Tabelas (amostras contra o WHO Anthro), cortes de classificação (comparar com o Caderno da Criança do Ministério da Saúde) e as regras de idade corrigida e correção de 0,7 cm. Também: regra do intervalo e do corte ±2 das velocidades; braço e pregas sem classificação oficial. Fora desta versão: curvas de prematuros (Fenton, Intergrowth), síndrome de Down, gráfico da curva.
