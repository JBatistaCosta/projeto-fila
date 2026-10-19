# Dose máxima na prescrição hospitalar

Decisão de 18/10/2026 (João): o **prescritor pode preencher** a dose máxima (por dose ou por dia); **se o ativo já estiver na base, o limite entra sozinho e o sistema só avisa** (nunca bloqueia).

## Peças
| Peça | Onde | O que faz |
|---|---|---|
| Tabela | `public/src/data/doseMaxima.js` | uma linha por ativo + via + público (adulto/pediátrico): `por_dose`, `por_dia`, `por_kg_dia`, `fonte`, `trecho` (texto copiado da bula) e `status: 'a_conferir'` |
| Regras | `public/src/utils/hospOrder.js` | `lookupMaxDose`, `checkTableMaxDose` (avisos), `maxDoseHint` (texto sob a caixa Quantidade), `checkMaxDose` (limite digitado, com conversão mcg/mg/g) |
| Tela | `public/src/ui/HospOrderForm.js` | mostra "Máx. (bula, a conferir): …" sob a quantidade e lista os avisos; o campo "Dose máxima (opcional)" continua valendo |
| Testes | `public/src/utils/hospOrder.test.mjs` | conferem a tabela (fonte, trecho, status), busca por idade/via e os avisos |

## Como o aviso funciona
- O ativo é achado pelo **nome da medicação** (slug, igual ao do `active_catalog`). Associações ainda não têm linha.
- Público: idade < 12 anos usa as linhas pediátricas; idade desconhecida usa só as de adulto.
- Por dia = quantidade calculada × doses por dia da frequência (só frequências em horas, ex. `8/8h`). Em Contínua/SOS/Dose única não dá para conferir o limite diário.
- Por kg/dia usa o peso do cabeçalho.
- O texto do aviso sempre cita a fonte e lembra de conferir com a bula oficial.

## De onde vieram os números (18/10/2026)
Levantamento somente leitura em `bula_texts` (banco de bulas do BulasMed) para 30 ativos hospitalares comuns. O banco ainda é pequeno e quase só tem bula do **paciente** de formas orais, então a primeira tabela tem 10 linhas: meropenem (adulto e pediátrico), dipirona inj., paracetamol, tramadol, fenitoína, omeprazol, cetoprofeno, furosemida pediátrica e ondansetrona. Sem texto de dose máxima nas bulas coletadas: dexametasona, haloperidol, midazolam, metoclopramida, cefepima, pantoprazol (inj.), morfina, ceftazidima (sem bula).

## Para crescer
1. Obter bulas profissionais dos injetáveis: BulasMed (`bulasmed-lote.yml`, poucas), Pfizer ou PDFs baixados à mão (ver "Extrair de bulas em PDF").
2. Rodar `scripts/doseMaximaPdf.mjs` e revisar os trechos listados.
3. Acrescentar a linha em `doseMaxima.js` com `fonte` e `trecho`, rodar os testes e atualizar esta página.
4. Revisão humana contra a bula oficial da Anvisa antes de tirar o `a_conferir`.

## Extrair de bulas em PDF (sem IA)
Decisão de 18/10/2026: o Bulário da Anvisa e vários fabricantes (Merck, EMS, Eurofarma) bloqueiam acesso automático; **não se contorna bloqueio**. A Pfizer permite (robots.txt livre; PDF "Profissional de Saúde" em `/files/<Produto>_Profissional_de_Saude_*.pdf`). Para o resto, a pessoa baixa o PDF profissional no navegador (Bulário: https://consultas.anvisa.gov.br/#/bulario/).

`node scripts/doseMaximaPdf.mjs bula1.pdf [bula2.pdf ...]` (precisa do `pdftotext`) lista, por bula, as frases com "dose máxima / máximo de / não exceder…", com seção, público (adulto/pediátrico), via e valores. Ignora concentração plasmática máxima. Testes: `node --test scripts/doseMaximaPdf.test.mjs`.
- Só **lista candidatos**; quem decide o valor é a revisão humana, que copia o `trecho` e a `fonte` para `doseMaxima.js` com `status: 'a_conferir'`.
- PDF escaneado (sem texto) não funciona; o script avisa "POUCO TEXTO".
- Exemplo (Meronem, Pfizer): achou "6 g por dia" (adulto) e "120 mg/kg por dia" (criança), iguais à tabela.

### Linhas vindas de PDF baixado à mão (18/10/2026)
Bulas profissionais enviadas por João (Bulário da Anvisa), lidas com `scripts/doseMaximaPdf.mjs` e conferidas no texto:
- **Ceftriaxona** (Triaxin e genérico, pó IM 500 mg/1 g): adulto até 4 g/dia ("pode ser elevada para 4 g, uma vez ao dia"); criança com meningite: 100 mg/kg/dia, dose máxima de 4 g; recém-nascido até 14 dias: não ultrapassar 50 mg/kg (só na fonte da linha, ainda sem regra própria). A bula enviada é da apresentação IM; a posologia geral vale também para EV, mas conferir a bula EV.
- **Cefazolina** (dois genéricos 1 g): adulto 6 g/dia ("Limite de dose para adultos"; já usaram até 12 g/dia em raras ocasiões).

## Regras clínicas além da dose máxima (18/10/2026)
`public/src/data/regrasClinicas.js` (cada regra com fonte, trecho e `status: 'a_conferir'`) + `checkClinicalRules` em `hospOrder.js`, chamada por `validateOrder`. Só aparece como aviso amarelo (nunca bloqueia). Tipos:
- `incompativel`: ativos que não devem ir na mesma mistura (Lógica 2). Ceftriaxona × gentamicina, amicacina, tobramicina, estreptomicina, vancomicina, fluconazol, ansacrina.
- `neonato_calcio`: ceftriaxona em recém-nascido (até 28 dias) com diluente ou componente com cálcio/Ringer. Precisa da idade do paciente.
- `idoso_limite`: cefazolina acima de 75 anos, limite de 500 mg por dose e no máximo a cada 8 h.
Resumo completo das bulas (indicações, esquemas, rim, duração): `/mnt/project-files/dose-maxima/ceftriaxona-cefazolina-esquemas.md`. Ajuste por função renal, duração e profilaxia cirúrgica ainda não são modelados (pedem creatinina/depuração no cabeçalho).

## Limites conhecidos
- Algumas linhas vêm de bulas orais; por isso `via` restringe (ex.: paracetamol só VO/sonda; a dose EV não está na tabela).
- Dose de ataque, ajuste por função renal e velocidade máxima de infusão não estão modelados.

## Bulas profissionais da Pfizer (18/10/2026)
Baixadas do site da Pfizer (robots.txt permite): Meronem, Tazocin, Precedex, Depo-Medrol. O script achou: **meropeném** (6 g/dia adulto; 120 mg/kg/dia criança), agora com fonte "bula profissional" no lugar do BulasMed. **Tazocin** (piperacilina/tazobactam): 12 g/1,5 g por dia, até 18 g/2,25 g em infecção grave; hemodiálise máx. 8 g/1 g por dia; ainda **não entrou** na tabela (associação, falta definir a chave). **Precedex** e **Depo-Medrol**: nenhuma dose máxima utilizável (só dados de animais / sem limite).

## Bulas enviadas em 18/10/2026 (midazolam, vancomicina, metronidazol, epinefrina)
- **Midazolam** (1 mg/mL e 5 mg/mL, dois fabricantes, texto igual): sedação pediátrica EV, 6 meses a 5 anos até 0,6 mg/kg e no máximo 6 mg; 6 a 12 anos até 0,4 mg/kg e no máximo 10 mg. Entrou 1 linha pediátrica com o teto de 10 mg (a tabela ainda não separa por idade; abaixo de 6 anos o limite é 6 mg, citado na fonte). Adulto: a bula só dá faixas de titulação, sem máximo, então não entrou.
- **Vancomicina**: dose usual 2 g/dia (500 mg a cada 6 h ou 1 g a cada 12 h) e velocidade máxima de 10 mg/min, infusão de no mínimo 60 min. Não é limite de dose (depende de função renal e nível sérico), por isso não entrou na tabela de dose máxima; a velocidade fica para a etapa de velocidade de infusão.
- **Metronidazol injetável** e **epinefrina 1 mg/mL**: sem dose máxima na bula. O PDF de metronidazol + nistatina (creme) não se aplica.

## ABL Brasil (ablbrasil.com.br), 18/10/2026
O site permite a leitura (robots.txt vazio; as páginas de produto têm a bula profissional e a do paciente em PDF). Baixadas 17 bulas profissionais (cefepima, vancomicina, meropeném, imipeném+cilastatina, piperacilina+tazobactam, dexmedetomidina, fentanil, metronidazol, linezolida, teicoplanina, colistimetato, ertapeném, daptomicina, azitromicina, rocurônio, etomidato, polimixina B). Entraram na tabela: **cefepima** (2 g por dose; pediátrico não excede), **colistimetato** (adulto >60 kg: 6.000.000 UI = 480 mg/24 h), **polimixina B** (25.000 UI/kg/dia), **ertapeném** pediátrico (1 g/dia). Meropeném confere com a Pfizer. **Não entraram**: imipeném+cilastatina (4 g/dia ou 50 mg/kg/dia, o menor) e piperacilina+tazobactam, por serem associações (falta definir a chave); etomidato (limite em ampolas); demais sem dose máxima na bula. Atenção: os nomes `colistimetato`, `polimixina_b` e `ertapenem` precisam bater com o catálogo para o aviso aparecer.

## Dados farmacológicos das bulas (sem IA)
`scripts/farmacologiaPdf.mjs` (testes em `farmacologiaPdf.test.mjs`) lê a seção "3. Características farmacológicas" da bula profissional em PDF e lista: o texto de mecanismo/farmacodinâmica e, da farmacocinética, os candidatos por parâmetro (meia-vida, biodisponibilidade, ligação a proteínas, volume de distribuição, depuração, pico, tempo até o pico, excreção, metabolismo), cada um com o trecho exato, os valores com unidade e a população do subtítulo (geral, idosos, crianças, insuficiência renal/hepática, diálise). Uso: `node scripts/farmacologiaPdf.mjs bula.pdf [...]`.
Limites: texto livre, então os valores são candidatos para revisão humana (nada entra no app sem conferência); linhas de tabela são ignoradas; bulas sem o título numerado usam o primeiro subtítulo "Farmacocinética/Farmacodinâmica"; imipeném+cilastatina e polimixina B saíram sem candidatos (formato diferente).
Resultado de 18/10/2026 (25 bulas): `/mnt/project-files/farmacologia/candidatos-farmacologia-2026-10-18.md`.

## Tabela de farmacologia (`public/src/data/farmacologia.js`)
Versão de 19/10/2026: 44 linhas de farmacocinética de **meropeném, cefepima, vancomicina, linezolida, metronidazol, midazolam, dexmedetomidina, fentanil, etomidato, rocurônio, teicoplanina, daptomicina, ertapeném, colistimetato, furosemida, clindamicina e tigeciclina**, escolhidas à mão a partir do relatório do `farmacologiaPdf.mjs`. Cada linha tem ativo (slug), parâmetro, população, valor (texto, pode ser faixa), unidade, fonte e o trecho copiado da bula, sempre `status: 'a_conferir'`. Ainda não alimenta nenhuma tela nem cálculo; serve de base para exibir na prescrição hospitalar e para a farmácia. Teste `farmacologia.test.mjs`: campos obrigatórios e cada número do `valor` tem de aparecer no `trecho`. Para crescer: rodar o script na bula nova, escolher as linhas, acrescentar aqui.
Ficaram de fora desta versão: piperacilina+tazobactam e imipeném+cilastatina (associações, falta definir a chave), azitromicina (os números vieram misturados de comparações) e polimixina B (formato da bula diferente). `populacao` agora sai por extenso (ex.: "pediátricos", "neonatos").

## Hypofarma (hypofarma.com.br), 19/10/2026
O `robots.txt` só bloqueia `/wp-admin/`; as bulas profissionais estão como arquivos públicos de mídia do site e foram listadas pela API pública do WordPress (`/wp-json/wp/v2/media`, sem login). Baixadas 87 bulas profissionais (23 medicamentos distintos usados no relatório). Entraram na tabela de dose máxima: **ciprofloxacino EV** (400 mg/dose, 800 mg/dia), **ondansetrona EV** (16 mg/dose), **granisetrona** (9 mg/dia), **furosemida EV/IM pediátrica** (20 mg/dia), **bupivacaína** (150 mg em 4 h), **butilbrometo de escopolamina** (100 mg/dia adulto; 1,5 mg/kg/dia criança), **diclofenaco** (150 mg/dia). **Ropivacaína** entrou com o teto da tabela de doses (300 mg por dose, bloqueio nervoso maior); a bula também traz 225 mg quando se usa outra técnica no mesmo paciente e cita 800 mg acumulados em mais de 24 h como bem tolerados (ficam na fonte). Não entraram por serem velocidade de infusão ou limite por situação (nitroprussiato, ajuste renal do ciprofloxacino). Os nomes `ciprofloxacino`, `granisetrona`, `bupivacaina`, `butilbrometo_de_escopolamina`, `diclofenaco` e `ropivacaina` precisam bater com o catálogo.

## Links das bulas profissionais e como importar de novo
Todos os PDFs usados estão em `docs/bulas-profissionais-links.json` (fonte, medicamento, link): 4 da Pfizer, 17 da ABL Brasil e 87 da Hypofarma (lista pública da API do WordPress: `https://hypofarma.com.br/wp-json/wp/v2/media?per_page=100&page=N&mime_type=application/pdf`).

Passo a passo:
1. `node scripts/baixarBulasProfissionais.mjs <pasta> [Pfizer|"ABL Brasil"|Hypofarma]` baixa com pausa de 0,5 s entre pedidos.
2. Se o site mostrar página de verificação (Hypofarma) ou erro (ABL), o script **para** e avisa. Nesse caso baixe os PDFs pelo navegador, usando os links do JSON. Nunca trocar identidade do programa nem resolver captcha.
3. `node scripts/doseMaximaPdf.mjs <pasta>/*.pdf` e `node scripts/farmacologiaPdf.mjs <pasta>/*.pdf` listam candidatos com o trecho exato; a pessoa confere antes de entrar nas tabelas (`status: 'a_conferir'`).

Hypofarma, em 19/10/2026: acrescentadas ciprofloxacino, ondansetrona, granisetrona, furosemida pediátrica, bupivacaína, butilbrometo de escopolamina, diclofenaco, ropivacaína e lidocaína (sem epinefrina: 4,5 mg/kg e 300 mg; com epinefrina a bula permite mais, então o aviso pode ser exagerado nesse caso).

## Estado em 19/10/2026 e pendências
**Pronto e publicado (PR #127 a #130):** tabela de dose máxima com ~50 linhas (Pfizer, ABL Brasil, Hypofarma e bulas enviadas), tabela de farmacologia com 44 linhas, regras clínicas (ceftriaxona, cefazolina), extratores de PDF sem IA, lista de links das bulas e script de reimportação. Tudo `a_conferir`; só avisa, nunca bloqueia.

**A conferir pelo João no app:**
- Os avisos aparecem? Testar dose acima do limite de ropivacaína, bupivacaína e lidocaína (nomes de ativo não confirmados no catálogo; os demais batem com `simulacao-ativos.csv`).
- Lidocaína com epinefrina pode gerar aviso a mais (a bula permite dose maior).

**Pendências deste módulo:**
- Associações (piperacilina+tazobactam, imipeném+cilastatina): definir a chave da associação na tabela.
- Azitromicina e polimixina B (farmacologia); velocidade de infusão da vancomicina.
- Bulas profissionais que faltam: ceftazidima, imipeném, amicacina, noradrenalina, enoxaparina, heparina (o Bulário da Anvisa não pode ser raspado; baixar à mão e enviar).
- Ajuste por função renal e duração do tratamento (exige creatinina no cabeçalho da prescrição).
- Mostrar a farmacologia na tela de prescrição (hoje só existe como dado).

**Próximo foco (decidido em 19/10/2026): voltar aos módulos de receitas e prescrições** — etapa 2 hospitalar (impressão com a frase completa, farmácia lendo a mistura, aviso para água para injetáveis EV sozinha, que é hipotônica) e testes do João na busca por genérico.
