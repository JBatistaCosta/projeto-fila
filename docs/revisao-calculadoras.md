# Revisão clínica das calculadoras (Super Admin)

Pedido do João (28/11/2026): para cada calculadora (e cada porção dela) com pendência "a conferir", uma área de revisão com botão liga/desliga, nome do revisor, data, observações, histórico de revisões e de atualizações.

## Onde fica
Super Admin › Segurança › **Revisão das calculadoras** (`public/src/ui/RevisaoCalculadorasPage.js`). Lista paginada (10 por página) com busca e filtro (todas, a conferir, revisão parcial, revisadas). O botão **Revisar** abre uma janela (popup) com 3 abas:
- **Revisão:** nome do revisor (começa com o nome do login, editável), data (padrão hoje), um interruptor por porção com observação própria, observação geral, "Marcar todas como revisadas" e **Salvar revisão**. Só salva se algo mudou, com nome e data.
- **Histórico de revisões:** quem marcou ou desfez o quê, em que versão e quando, com a observação (paginado).
- **Atualizações da calculadora:** `mudancas` do arquivo da calculadora (versão, data, texto). Ao mudar uma calculadora, subir `versao`/`atualizadoEm` e acrescentar uma linha em `mudancas` (hoje só a idade gestacional tem).

## Porções
`itensRevisao(calc)` (`utils/revisaoCalculadoras.js`): fórmula/pontuação, faixas e interpretação, recomendações (se houver), avisos/cuidados/notas, fontes e links, mais as **pendências próprias** do arquivo em `calc.revisao: [{id, rotulo, descricao}]` (ex.: coeficientes do Sampson, territórios do Takayasu, calendário da gestação, HbA1c 8,5% x 8,0%, doses de insulina). 22 calculadoras já têm pendências próprias; para outra, acrescentar o campo `revisao`.

## Fórmulas, regras e código dentro da revisão (28/11/2026)
- Cada porção tem o bloco **"Ver o que está sendo revisado"**, gerado do arquivo da calculadora por `conteudoItens(calc)`: campos e pontos, regras por campo, o **código** das funções (`calcular`, `extras`, `formatarValor`, `faltaDados`, desvios), os casos de teste (entrada e resultado esperado), faixas, recomendações, avisos/notas, fontes e, nas pendências próprias, o código e os dados relacionados (o calendário da gestação mostra as janelas).
- **Impressão digital** (`impressao`, FNV-1a de 8 caracteres) do texto de cada porção é gravada ao revisar. Se alguém mudar a fórmula, um coeficiente ou um texto **sem subir a versão**, a porção volta sozinha a pendente ("o conteúdo mudou depois da última revisão"). Qualquer alteração de caractere, até de espaço, muda a impressão. Revisões gravadas antes desse recurso (sem impressão) continuam valendo.
- No **histórico**, cada revisão guarda o **texto exato revisado** (até 6.000 caracteres) e a impressão, para comparar depois com o que está no ar.
- A tela só mostra, revisa e guarda; corrigir uma fórmula continua sendo mudança no código, que depois é revista de novo.

## Regra de validade
Uma porção só conta como revisada **na versão em que foi revisada**. Se a calculadora sobe de versão, a porção vira "desatualizada" e entra como revisão parcial até ser revista.

## No módulo do médico
O rodapé da calculadora mostra "a conferir (ainda não revisada)", "revisão parcial (x de y porções)" ou "revisada por NOME em DATA" (`rotuloEstado`). O código das calculadoras continua `status: 'a_conferir'` (o validador exige); o que vale na tela é o estado de revisão do banco. Nada clínico do paciente é gravado.

## Dados
- `clinical_reviews/{idCalculadora}`: `itens.{porção} = {revisado, revisor, data, obs, versao}`, `obs_geral`, `atualizado_em_ms`, `atualizado_por`.
- `clinical_reviews/{id}/historico/{auto}`: uma linha por mudança (`acao`: revisou, desfez, observacao). Só se cria; não se edita nem apaga.
- Regras (`firestore.rules`, bloco 10e1d): documento lido por usuário logado e gravado só por Super Admin; histórico lido e criado só por Super Admin. **Publicar hosting + regras do Firestore.**
- Serviço: `services/revisaoCalculadorasService.js` (grava documento e histórico juntos, em lote).

## Testes
`node --test public/src/utils/revisaoCalculadoras.test.mjs`; navegador `tests/browser/prescricaoMedico.e2e.mjs` (lista, janela, salvar, histórico).
