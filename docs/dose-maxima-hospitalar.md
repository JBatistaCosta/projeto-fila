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
1. Coletar bulas profissionais dos injetáveis (workflow `bulasmed-lote.yml`, modo `coletar`, sem IA).
2. Reexaminar os trechos "dose máxima" (script de diagnóstico somente leitura, como o usado em 18/10).
3. Acrescentar a linha em `doseMaxima.js` com `fonte` e `trecho`, rodar os testes e atualizar esta página.
4. Revisão humana contra a bula oficial da Anvisa antes de tirar o `a_conferir`.

## Limites conhecidos
- Algumas linhas vêm de bulas orais; por isso `via` restringe (ex.: paracetamol só VO/sonda; a dose EV não está na tabela).
- Dose de ataque, ajuste por função renal e velocidade máxima de infusão não estão modelados.
