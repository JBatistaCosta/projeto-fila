# Modelos de prescrição estruturados por medicação (piloto, dezembro/2026)

**Objetivo (pedido do João):** ter, para cada medicação, modelos de prescrição prontos no formato da caixa de blocos (dose, via, a cada, durante, momento, condição, observação), para o médico escolher em vez de montar do zero.

## O que já existe neste piloto
- **22 modelos** em `public/src/data/modelosPrescricao.js` (19 de adulto, 3 de pediatria por peso). Todos `status: 'a_conferir'`; só o João marca "revisado".
- Cada modelo guarda a `posology` no mesmo formato da caixa de blocos (ver `docs/modulo-receitas-medicas.md`, seção 6). O texto da receita **não é digitado**: é gerado por `composePosology`. Exemplo: "Tomar 1 cápsula por via oral, de 8/8 horas, por 7 dias." (amoxicilina 500 mg).
- `public/src/utils/modelosPrescricao.js`: `modelosDoAtivo(slug, publico)`, `montarItem(modelo, nome)` (devolve o item da receita já com `usage`, `total` sugerido e `posology` em sincronia) e `conferirModelo`.
- Pediatria usa a fórmula do Σ (`ml_conc`: mg/kg por dose ÷ concentração, em mL, arredondando para baixo, com teto em mg); só calcula com o peso do paciente preenchido.
- Teste: `node --test public/src/utils/modelosPrescricao.test.mjs` (todo modelo é válido, ids únicos, texto gerado, e a dose adulta por dia não passa da tabela de dose máxima).

## Limites honestos
- As posologias são as **usuais de bula/RENAME**, escritas sem copiar o trecho da bula (`trecho: null`; `fonte` genérica). Antes de "revisado", conferir cada uma com a bula da Anvisa ou o Formulário Terapêutico Nacional e preencher `fonte` e `trecho`.
- A dose em "1 comprimido" só vale para a **apresentação indicada** (`apresentacao`); outra concentração exige outro modelo.
- Não há ajuste para rim, fígado, idoso ou gestação: o campo `alerta` só lembra. É apoio, não conduta.

## Próximos passos (aguardam o "sim" do João sobre o estilo)
1. Ligar na tela: ao escolher o medicamento na receita, botão "Modelos" com os modelos do ativo (usa `montarItem`); depois, mesma lista no módulo do médico.
2. Escala: gerar os modelos dos ativos mais prescritos do `active_catalog` (lotes de ~50, por classe), sempre "a conferir".
3. Decidir escopo: receita comum x hospitalar, adulto x pediatria x idoso, uma ou várias indicações por ativo.
