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
