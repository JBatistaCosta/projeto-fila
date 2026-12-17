# Versão do sistema: aviso de "nova versão" com autorização do usuário

**Regra:** a página nunca recarrega sozinha. Quando sai uma versão nova, aparece um aviso fixo (canto inferior) com **Atualizar agora** e **Depois**. Só o clique em "Atualizar agora" recarrega. "Depois" some e volta a avisar em 10 minutos. Se a tela tiver dado digitado e não salvo (receita/paciente do médico: `app.sujo`), o aviso alerta que o dado se perde.

## Como funciona
- Cada deploy do hosting roda `scripts/updateVersion.mjs` (predeploy do `firebase.json`), que grava `public/version.json` (`{ version: "<ms>-<commit>" }`). O arquivo versionado no git é só um valor inicial.
- `public/src/utils/versionChecker.js` (`initVersionChecker({ onBeforeReload, temAlteracoes })`): lê `/version.json` ao abrir, e compara de novo a cada 5 min (aba visível) e quando o usuário volta para a aba. Sem `version.json` (servidor local), não avisa. Sem Firebase nem SweetAlert2 (vale em qualquer página).
- Ligado em `index.html` (por `main.js`, com `saveContext`), e em prescricao, clinica, admin, super_admin e institution_dashboard por `public/src/versaoBanner.js`. Não ligado em páginas públicas (calculadoras, verificação, link do documento) nem nas telas de TV/painel (sem operador). Página nova interativa = acrescentar `<script type="module" src="src/versaoBanner.js">`.
- `firebase.json`: `**/*.html` e `/version.json` sem cache (antes o HTML podia ficar até 1 h em cache e a página abria "antiga" depois do deploy).
- Mudança de comportamento: antes, ao voltar para a aba, a unidade (`index.html`) recarregava sozinha com um aviso; agora também só pergunta.

## Testes
`node --test public/src/utils/versionChecker.test.mjs`; navegador `tests/browser/versaoApp.e2e.mjs` (sem aviso na mesma versão, aviso sem recarregar, "Depois", dado não salvo, "Atualizar agora").
