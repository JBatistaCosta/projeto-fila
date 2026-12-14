
## Etapa 1 implementada: "Ditar só o valor"
- Botão **🎤 Ditar só o valor** ao lado de "Ditar" no formulário de coleta. Um reconhecedor só, com gramática pequena (`gramaticaNumeros`: números, vírgula, respostas e comandos; `ui/DitadoVoz.js` → `ligarDitadoValor`), em vez dos três do ditado livre (mais leve também).
- O cartão em foco fica com contorno azul. Fale só o resultado: "treze vírgula dois" entra no campo e o foco avança para o próximo exame que aceita valor (numérico ou qualitativo; texto livre e exames sem tipo são pulados). No último, o microfone para.
- Comandos: **próximo** (pula), **volta**, **apagar** (limpa o campo), **pronto** (encerra); podem vir junto do valor ("treze vírgula dois próximo"). "menor que zero vírgula cinco" vira `<0,5`. Resposta qualitativa ("não reagente") escolhe a opção do exame.
- Valor não entendido NÃO muda nada e avisa; "vírgula oito" sem inteiro pede para repetir. A unidade falada é ignorada (a unidade tem campo próprio). O médico revisa os cartões e salva como sempre.
- Lógica pura e testada em `utils/ditadoValor.js` (`interpretarValor`, `passoDitadoValor`; `node --test public/src/utils/ditadoValor.test.mjs`). O microfone em si só se testa com voz real.
