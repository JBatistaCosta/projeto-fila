# Resultados laboratoriais do paciente: plano (dezembro/2026)

Estado: **só plano, sem código.** Decisões do João em 2026-12-11. Todo conteúdo clínico (painéis, referências internas) nasce "a conferir"; só o João marca "revisado".

## O que é
Nova aba **Resultados** no módulo do médico (`prescricao.html`) e também um bloco na ficha do paciente (aba Pacientes), com os mesmos componentes. O médico registra os resultados de cada **coleta** (data) e acompanha a evolução.

## Decisões do João
1. Primeira entrega: lançamento manual, painéis, tabela comparativa e gráfico. Segunda: impressão/cópia e ligação com o pedido de exames.
2. Menu: aba Resultados **e** acesso pela ficha do paciente.
3. Painéis: básicos (hemograma, glicemia/HbA1c, lipídeos, função renal e eletrólitos, função hepática, tireoide, urina tipo 1, vitaminas) **mais painéis por especialidade** (reumatologia, pediatria etc.; lista a combinar com ele).
4. Referências: vale a do laboratório (digitada junto do resultado). Quando faltar, usa-se uma **referência interna** (tabela própria, "a conferir", marcada na tela como "referência interna"). Nenhum valor é inventado por nós: cada linha da tabela interna precisa de fonte e de revisão do João.
5. Privacidade: dados só na conta do médico, sem serviço externo, sem IA. Exportar e apagar disponíveis.
6. Unidades: guarda-se a unidade digitada; sem conversão automática entre unidades.
7. Acréscimo: aceitar **texto corrido de prontuário** ("Hb 13,2; Ht 40; Leuco 7.800; TSH 2,1 em 05/12/2026").

## Entrada de dados
- **Por exame ou painel**: busca no catálogo (`examesCatalogo.js`/`buscaExames.js`, com siglas). Painel abre os campos em sequência (Tab/Enter). Campo numérico com `data-num="dec"`; data com `ui/CampoData.js`; paciente com `ui/PacienteLookup.js`.
- **Colar texto** (`utils/resultadosTexto.js`, novo): reconhece "nome/sigla valor unidade [ref]" em linhas, em `;` ou separado por vírgula, vários formatos de data (dd/mm/aaaa, "em 5/12"), decimal com vírgula, milhar com ponto, sinais `<` e `>` ("<0,1"), "negativo/positivo/reagente". O que não reconhecer vira aviso. **Nunca grava em silêncio**: tudo passa por uma prévia editável (mesma regra de `importReceita.js`). Texto de laudo em PDF/imagem não entra (sem OCR, sem IA).
- Resultado qualitativo (positivo/negativo, texto) permitido além do numérico.

## Dados (`user_profiles/{uid}/pacientes/{pid}/coletas/{coletaId}`)
```
{ data: 'YYYY-MM-DD', origem: 'manual'|'texto', laboratorio?: string,
  itens: [{ exameId (código TUSS ou id do painel), nome, valor: number|null,
            texto?: string, unidade, refMin?, refMax?, refTexto?,
            refFonte: 'laboratorio'|'interna'|'' }],
  criadoEm, atualizadoEm }
```
Nunca lista dentro de lista. Regras: só o dono lê/grava (como `documentos_emitidos`); apagar o paciente apaga as coletas. Publicar hosting + regras.

## Evolução
- Tabela: uma linha por exame, uma coluna por data (mais recente à direita), paginada. Fora da referência em destaque **com texto** (não só cor), sempre informativo ("abaixo/acima da referência"), nunca conduta.
- Gráfico SVG de linha por exame (reaproveita `utils/graficoCurvas.js`), faixa de referência sombreada quando houver; unidades diferentes no mesmo exame não são misturadas (avisa).
- Alerta só quando houver referência (do laboratório ou interna).

## Referências internas
`public/src/data/referenciasLab.js` (novo): por exame, sexo e faixa de idade, com `fonte`, `trecho`, `status: 'a_conferir'`. Começa **vazio**; o João (ou a thread, com fonte aberta que ele aprovar) preenche. Referência do laboratório sempre vence a interna.

## Segunda entrega
Impressão e "Copiar texto" da tabela (nome do paciente obrigatório, como as outras), exportar CSV, botão "pedir de novo" no pedido de exames, ligação com calculadoras (usar último valor, só com ação do médico).

## Etapas
1. Dados + motor (`utils/resultadosLab.js`, painéis em `data/paineisLab.js`) com testes.
2. Aba Resultados: lançar, painéis, tabela e gráfico; regras Firestore; e2e.
3. Texto corrido (`resultadosTexto.js` + prévia) com fixtures reais anonimizadas do João.
4. Entrega 2.

## Pendências com o João
- Lista de painéis de especialidade.
- 3 a 5 exemplos reais de texto de prontuário (sem nome de paciente) para calibrar o leitor.
- Quem preenche e revisa a tabela de referência interna, e a fonte.
