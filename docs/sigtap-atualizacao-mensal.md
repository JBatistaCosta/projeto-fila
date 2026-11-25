# Atualização mensal da tabela SIGTAP

O SIGTAP (Tabela de Procedimentos do SUS, DATASUS) muda todo mês. O catálogo de exames guarda o código SUS de cada exame
(`examesLabTuss.js`, `examesImagemTuss.js`); esta rotina confere esses códigos na tabela do mês e marca quais exigem **APAC**.

## Por que não é automático
O download oficial (`sigtap.datasus.gov.br/tabela-unificada/app/download.jsp`) responde **403 Acesso Proibido** para acesso
automático, e o FTP do DATASUS não respondeu. Por regra do projeto, bloqueio de site **não se contorna**. Então:
uma pessoa baixa o .zip; o computador faz o resto.

## Passo a passo (1 vez por mês, ~5 minutos)
1. No dia 5 o GitHub abre sozinho a tarefa "Atualizar tabela SIGTAP (AAAA-MM)" (`.github/workflows/lembrete-sigtap.yml`).
2. Abra o site do SIGTAP > Download > "Tabela Unificada" da competência mais nova e baixe o `.zip`.
3. Extraia numa pasta e rode:
   `node scripts/importarSigtap.mjs <pasta-extraída>`
   (lê `tb_procedimento`, `tb_registro` e `rl_procedimento_registro`, pelos arquivos `*_layout.txt` do próprio zip.)
4. O script grava `public/src/data/sigtapExames.js` (competência, nome, APAC sim/não, valores) e avisa se algum código do
   catálogo **não existe mais**. Confira o aviso, abra PR e publique o hosting.
5. Teste: `node --test scripts/importarSigtap.test.mjs`.

## Observações
- APAC = o procedimento tem forma de registro cujo nome contém "APAC" em `tb_registro`.
- Código que sumiu: revisar o exame (o SUS pode ter trocado o código); não apagar sozinho.
- Os dados saem da tabela oficial; confirme sempre no SIGTAP antes de usar em faturamento.
