# Novidades do sistema (janela "🆕 Novidades")

Área que documenta as atualizações para o usuário: cada entrada tem **data, título, resumo (1–2 frases) e lista de mudanças**, em linguagem simples. Pedido do João em 2026-12-20.

## Como o usuário vê
- Botão flutuante **🆕 Novidades** (canto inferior esquerdo) em todas as páginas que têm o aviso de versão: `index.html` (por `main.js`), prescricao, clinica, admin, super_admin e institution_dashboard (por `src/versaoBanner.js`). Só aparece com login e se houver ao menos uma entrada **publicada**. Some na impressão.
- **Bolinha vermelha** = quantas publicadas ainda não foram lidas. **A janela nunca abre sozinha** (decisão do João): só pelo botão.
- A janela mostra da mais nova para a mais antiga, 5 por página (`paginacao.js`), com a marca "Novo" e "Ver as mudanças (n)". Esc, ✕ ou clique fora fecham.
- Ao abrir, tudo vira "lido". O "lido" fica **só no navegador** (`localStorage`, chave `novidades_lidas`); nada é gravado no servidor.
- O aviso "Nova versão disponível" ganhou o link **Ver o que mudou** (abre a mesma janela, sem recarregar).

## Quem edita
Super Admin › Segurança › **Novidades do sistema** (`ui/NovidadesAdminPage.js`): nova, editar, publicar/despublicar, paginado. **Nunca apaga** (despublicar só esconde). "Carregar histórico inicial" cria 7 **rascunhos** (`data/novidadesIniciais.js`, ids fixos, não sobrescreve o que já existe) para o João revisar e publicar. Regra de trabalho: a cada PR com mudança visível ao usuário, a thread propõe uma entrada nova (rascunho) para o João publicar.

## Dados
Coleção `novidades/{id}`: `titulo` (≤90), `resumo` (≤280), `mudancas` (lista, ≤20 de ≤220), `data` (AAAA-MM-DD), `versao` (opcional), `publicado` (bool), `criadoMs`, `atualizadoMs`. Só texto simples (a tela escapa HTML). **Nunca dado de paciente.**
Regras (`firestore.rules`, seção 10e1e3): logado lê só `publicado == true`; Super Admin lê e grava tudo; apagar é negado. O cliente consulta com `where('publicado','==',true)`.

## Arquivos
`utils/novidades.js` (validar, ordenar, não lidas), `services/novidadesService.js`, `ui/NovidadesDialog.js` (botão + janela), `ui/NovidadesAdminPage.js`, `data/novidadesIniciais.js`; ligação em `versaoBanner.js`, `main.js`, `utils/versionChecker.js` (`aoVerNovidades`) e `modules/superAdminModule.js`.

## Publicar
Hosting + regras (`firestore:rules`). Depois, no Super Admin, carregar o histórico inicial, revisar e publicar.

## Testes
`node --test public/src/utils/novidades.test.mjs public/src/utils/versionChecker.test.mjs`; navegador `tests/browser/novidades.e2e.mjs` (capturas desktop e celular). Teste das regras no emulador **não foi escrito/rodado**.
