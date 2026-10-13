# Relatório de Inconsistências do Projeto

Data da análise: 2026-09-26

Este relatório documenta inconsistências identificadas no repositório após leitura e verificação direta dos arquivos envolvidos. O objetivo é apenas **documentar** os problemas encontrados (sem aplicar correções), servindo de base para decisões futuras de manutenção.

## Resumo por severidade

- **Crítico (segredos expostos):** 1.1, 1.2, 9.5
- **Estrutural/arquitetural:** 3.1, 5.2, 6.1, 9.1, 9.2
- **Convenção/nomenclatura:** 3.2, 4.1, 4.2, 4.3, 9.4
- **Manutenção/dívida técnica:** 2.1, 2.2, 7.1, 8.1, 8.2, 9.3

---

## 1. Segredos e credenciais expostas no controle de versão

### 1.1 — `.env` está rastreado pelo Git apesar de estar no `.gitignore`
- Arquivos: `.env`, `.gitignore` (linha 2: `.env`)
- O `.gitignore` lista `.env`, mas o arquivo está rastreado e possui histórico de commits. O conteúdo atual expõe em texto puro `VITE_FIREBASE_API_KEY`, `GEMINI_API_KEY` e `RESEND_API_KEY` reais.
- Inconsistência: a intenção declarada (gitignore) não corresponde à realidade (arquivo versionado com segredos ativos).

### 1.2 — `functions/serviceAccountKey.json` está rastreado pelo Git apesar de estar no `.gitignore`
- Arquivos: `functions/serviceAccountKey.json`, `.gitignore` (linha 3)
- Mesmo padrão do item 1.1: a credencial de Service Account do Firebase Admin SDK está versionada, mesmo estando explicitamente listada no `.gitignore`.

### 1.3 — Variáveis de ambiente declaradas mas não usadas pelo código
- Arquivos: `.env` (prefixo `VITE_FIREBASE_*`), `public/src/config/firebase.js`
- O projeto não usa Vite (é HTML/JS puro com imports via CDN `gstatic.com`); não há ocorrência de `import.meta.env` ou `VITE_` em `public/src`. As chaves do Firebase estão hardcoded diretamente em `public/src/config/firebase.js` (linhas 8-17), duplicando os mesmos valores já expostos em `.env`. O `.env` parece remanescente de uma tentativa de usar Vite nunca integrada de fato.

## 2. Duplicação de lógica / arquivos "fix" órfãos (pasta `tmp/`)

### 2.1 — Scripts de "fix" em `tmp/` com caminho absoluto do Windows do desenvolvedor, hoje inúteis no repositório
- Arquivos: `tmp/apply_fix.js`, `tmp/apply_fix_dynamic.js`, `tmp/fix_remnants.js`, `tmp/fix_modals.ps1`, `tmp/fix_css.ps1`, `tmp/fix_init.ps1`, `tmp_inspect.py`
- Todos referenciam caminhos fixos como `C:\Users\jbati\AntiGravity\projeto-fila\.claude\worktrees\loving-franklin\...`, ou seja, scripts avulsos rodados manualmente em uma worktree local que não existe mais.
- `tmp/apply_fix.js` e `tmp/apply_fix_dynamic.js` resolveram uma duplicação real de `window.showPortalCards = function(...)` e `const PORTAL_CONFIG = {...}` em `public/src/main.js` (a função existia duas vezes). Hoje `public/src/main.js` tem apenas 1 ocorrência de `showPortalCards = function`, ou seja, o bug já foi remendado — mas os scripts de remendo permanecem no repositório como lixo não documentado, sem teste que impeça a duplicação de reaparecer.
- `tmp/fix_modals.ps1` trunca `public/uiadmin/modals.js` nas primeiras 840 linhas (`$c[0..839]`) — sugere que o arquivo tinha conteúdo duplicado/corrompido além da linha 840, remendado via truncamento cego.
- `tmp/fix_css.ps1` sobrescreve a linha 66 de `public/css/global.css` com `}` — indício de chave de CSS não fechada corrigida manualmente.
- `tmp/fix_init.ps1` sobrescreve a linha 13 de `functions/index.js` com `initializeApp();` — indício de inicialização duplicada/incorreta do Admin SDK remendada manualmente.

### 2.2 — Scripts de "fix"/backfill de dados também acumulados em `functions/`
- Arquivos: `functions/runFixProfileForms.js`, `functions/runBackfillGroupNames.js`, `functions/runBackfillHighAlert.js`, `functions/runBackfillSubstanceIds.js`, `functions/runCleanGroups.js`, `functions/runRecountGroups.js`, `functions/runReformatNames.js`, `functions/runRegexReprocess.js`, `functions/runSeedHighAlertRules.js`, `functions/runSeedSubstances.js`, `functions/runSyncNow.js`
- 11 scripts avulsos de manutenção/migração de dados, sem padronização de nomenclatura (`run*` vs `seed*` vs `fix*`), sem diretório próprio (ex.: `functions/scripts/`) e sem documentação central de quando/como cada um deve ser executado. Cada um repete sua própria lógica de parse de `--batch=`, `--dryRun`, etc., em vez de compartilhar um utilitário comum.

## 3. Coleções do Firestore com nomenclatura duplicada/inconsistente

### 3.1 — `system_config` (singular) e `system_configs` (plural) coexistem como coleções distintas e ativas
- Arquivos: `firestore.rules` (linhas 189 e 195), `functions/index.js`, `functions/aiEnrichment.js`, `functions/medicationProfiles.js`, `functions/runRegexReprocess.js`, `public/admin.js`, `public/uiadmin/modals.js`, `public/src/services/catalogResolver.js`, `public/src/services/medicationProfileService.js`, `public/src/modules/catalogModule.js`, `public/src/ui/AiSettingsPage.js`, `public/src/main.js`
- `system_config/active_catalog_version`, `system_config/ai_settings` e `system_config/official_files` usam nome singular, enquanto `system_configs/general_settings` (configurações gerais/tema/segurança/e-mail) usa o plural. Ambas têm regras de segurança próprias e quase idênticas (`allow read: if isAuthenticated(); allow write: if isSuperAdmin();`), sugerindo que deveriam ser a mesma coleção, mas foram criadas separadamente em momentos diferentes do desenvolvimento.

### 3.2 — `currentAnnouncement` é a única coleção em camelCase; todas as demais são snake_case
- Arquivos: `firestore.rules` (linha 120, `match /currentAnnouncement/{docId}`), `public/src/main.js`, `public/src/panel/panelCore.js`, `public/src/tv.js`, `public/src/ui/templates/settings.js`
- Toda a base usa `snake_case` para coleções (`user_profiles`, `hospital_locations`, `medication_profiles`, `test_notes`, `tv_pairings`, etc.), exceto `currentAnnouncement`, usada de forma consistente com esse nome em todo o código, mas destoando do padrão do restante do schema.

## 4. Nomenclatura de arquivos inconsistente dentro dos mesmos módulos

### 4.1 — `public/src/services/` mistura `snake_case`, `camelCase` e `PascalCase`
- Arquivos: `template_engine.js` (snake_case) convivendo com `DoctorTemplateEngine.js` (PascalCase), além de `audioService.js`, `catalogResolver.js`, `exportService.js` (camelCase). Não há critério aparente — ambos `template_engine.js` e `DoctorTemplateEngine.js` lidam com templates, mas com convenções de nome diferentes.

### 4.2 — `public/src/ui/` mistura predominantemente PascalCase com exceções snake_case/lowerCase
- Arquivos: a maioria segue PascalCase (`PrescriptionModal.js`, `ExamModal.js`, `MedicationManager.js`), mas `toast.js`, `layout.js`, `templates.js` e `snippet_dropdown.js` usam lowerCase/snake_case. `snippet_dropdown.js` é o único arquivo com underscore em todo o diretório `ui/`.

### 4.3 — Dois módulos de "template" paralelos e não unificados
- Arquivos: `public/src/modules/templates_manager.js`, `public/src/services/template_engine.js`, `public/src/ui/TemplatesAdminModal.js`
- Três arquivos distintos tratando de "templates" de prescrição/documentos em três camadas diferentes (`modules`, `services`, `ui`), sem prefixo/sufixo comum, dificultando localizar qual arquivo é responsável por qual parte da funcionalidade.

## 5. Configuração duplicada (`package.json` e Firebase config)

### 5.1 — Três `package.json` distintos e não relacionados (`/`, `public/`, `functions/`)
- Arquivos: `package.json` (raiz), `public/package.json`, `functions/package.json`
- O `package.json` da raiz tem dependências de runtime do Firebase (`firebase`, `firebase-admin`, `firebase-functions`, `mathjs`) e scripts (`provision:secrets`), mas nenhum código do projeto faz `import` desses pacotes via npm/node_modules no frontend (o frontend usa imports diretos de `https://www.gstatic.com/firebasejs/...`, via CDN). As dependências `firebase`/`firebase-admin`/`firebase-functions` da raiz parecem órfãs para o runtime do site, servindo no máximo aos scripts de manutenção em `scripts/`.
- `public/package.json` existe só para o Tailwind (`build:css`/`watch:css`), sem relação com o `package.json` da raiz.

### 5.2 — Duas fontes de configuração/inicialização do Firebase no frontend com nomes confusos
- Arquivos: `public/src/config/firebase.js`, `public/src/core/firebaseConfig.js`
- `public/src/core/firebaseConfig.js` não contém nenhuma configuração do Firebase — apenas reexporta `app, auth, db, storage, functions` de `config/firebase.js` e define o estado global da aplicação (`state`, `defaultConfig`) via `window.state = state`. O nome do arquivo é enganoso (parece configuração do Firebase, mas é o "app state" central do sistema).
- Além disso, os dois arquivos são importados de formas diferentes por módulos diferentes, sem critério claro de quando usar qual.

## 6. Regras de segurança (`firestore.rules` / `storage.rules`)

### 6.1 — `firestore.rules` está marcado como incompleto em produção
- Arquivo: `firestore.rules`, linha 1: `// VERSÃO INCOMPLETA (17/04/2026)`
- O arquivo de regras realmente deployado (referenciado em `firebase.json` → `"firestore": {"rules": "firestore.rules"}`) carrega um comentário datado admitindo ser uma "versão incompleta", sem indicação do que falta ou de um plano para completá-la.

### 6.2 — Inconsistência de rigor entre regras de `storage.rules` para conteúdos semelhantes
- Arquivo: `storage.rules`
- `institutions/{institutionId}/logos/**` e `institution-assets/{institutionId}/**` (um comentado como "path antigo" e outro como "path usado pelo admin panel" — dois paths para o mesmo tipo de recurso) permitem `allow write: if request.auth != null` (qualquer usuário autenticado pode escrever, sem checar pertencimento à instituição). Já `bulas/{medId}/**` e `official_data/**` exigem `request.auth.token.isSuperAdmin == true` para escrita. Não há isolamento por instituição nas regras de logos/assets, ao contrário do padrão de outras coleções do Firestore que verificam pertencimento (`exists(.../institutions/{id}/users/{uid})`).

## 7. Versionamento (`version.json` / `updateVersion.mjs`)

### 7.1 — Cache-busting duplicado/parcial
- Arquivos: `public/version.json`, `scripts/updateVersion.mjs`, `firebase.json`
- `updateVersion.mjs` atualiza o `?v=` apenas no `<script src="src/main.js?v=...">` dentro de `public/index.html` (regex fixa só nesse arquivo/padrão). Outras páginas HTML (`admin.html`, `institution_dashboard.html`, `tv.html`, `pair.html`, `users.html`, `super_admin.html`, `sa_home.html`) carregam seus próprios `.js` sem cache-busting automatizado — mas `firebase.json` já define `Cache-Control: no-cache, must-revalidate` para todo `**/*.js` e `**/*.css`, tornando o mecanismo de `?v=` redundante para esses tipos de arquivo e, ao mesmo tempo, inconsistente entre páginas (só `index.html`/`main.js` recebe versão de query string).

## 8. Tratamento de erros inconsistente entre serviços (`public/src/services/*.js`)

### 8.1 — Ausência total de `try/catch` em alguns serviços críticos
- Arquivos: `FHIRExportService.js`, `exportService.js`, `template_engine.js`, `pharmacyStockService.js`, `pharmacyValidationService.js`
- Esses arquivos não têm nenhum bloco `try/catch`, deixando exceções (rede, parsing, Firestore) propagarem sem tratamento, ao contrário de outros serviços do mesmo diretório (`prescriptionService.js`, `susDataService.js`, `userPreferencesService.js`, `medicationSearchService.js`) que tratam erros extensivamente.

### 8.2 — Nenhum padrão comum de logging/erro (`console.error` vs `console.warn` vs silêncio vs `Toast`)
- Arquivos: todos em `public/src/services/`
- Não existe wrapper/util central de erro. Cada serviço decide individualmente se loga no console, mostra um `Toast`, relança (`throw`) ou engole a exceção silenciosamente. Exemplo: `medicationProfileService.js` tem 4 `catch` sem `console.error`/`Toast` explícito (aparentemente engolindo erros), enquanto `audioService.js` combina `console` e `Toast`.

## 9. Estrutura do repositório / artefatos suspeitos

### 9.1 — Diretório `projeto-fila/` na raiz é um gitlink (submódulo) órfão, sem `.gitmodules`
- `git ls-files -s projeto-fila` retorna modo `160000` (gitlink de submódulo) apontando para o commit `28e4aab9...`, mas não existe `.gitmodules` no repositório e o diretório está vazio no checkout local. Artefato de um `git submodule add` malfeito ou cópia acidental de repositório dentro dele mesmo (nome idêntico ao repo raiz), sem propósito aparente.

### 9.2 — `dataconnect/` configurado mas não utilizado por nenhum código do projeto
- Arquivos: `dataconnect/dataconnect.yaml`, `dataconnect/schema/schema.gql`, `firebase.json`
- Existe configuração completa do Firebase Data Connect (Postgres/Cloud SQL) com schema GraphQL, mas `firebase.json` não referencia `dataconnect` em nenhuma seção, e não há uso de `dataconnect`/`@firebasegen` em `public/src` ou `functions`. Parece feature explorada/abandonada, mas mantida no repositório.

### 9.3 — Arquivos de planejamento/tarefas versionados dentro de `public/` (pasta servida publicamente pelo Firebase Hosting)
- Arquivos: `public/task.md`, `public/implementation_plan.md`
- Ambos são documentos de planejamento interno (checklist de tarefas concluídas, plano de implementação do "Lock Screen"/PIN) e ficam dentro de `public/`, pasta servida publicamente (`"hosting": {"public": "public"}` em `firebase.json`). Não há regra de `ignore` em `firebase.json` que exclua `.md`, então esses documentos internos (que descrevem, inclusive, detalhes de segurança como timeouts de sessão e lógica de PIN) ficam potencialmente acessíveis via URL pública do site, além de serem código morto (não referenciados por nenhum HTML/JS).

### 9.4 — Mistura de extensão de módulo em `scripts/` sem critério aparente
- Arquivos: `scripts/dump_presentations.mjs`, `scripts/provisionAllUnitSecrets.mjs`, `scripts/runSyncNow.mjs`, `scripts/updateVersion.mjs` (ESM `.mjs`) vs `scripts/patch_catalog.cjs`, `scripts/test_parser.cjs` (CommonJS `.cjs`) — dois padrões de módulo Node coexistindo na mesma pasta sem documentação de critério de escolha.

### 9.5 — `functions/serviceAccountKey.json` versionado dentro do próprio diretório de deploy das Cloud Functions
- Já citado no item 1.2, mas vale destacar como inconsistência estrutural: a chave privada fica dentro da árvore empacotada/deployada como Cloud Function (`functions/`), aumentando a superfície de risco além do simples versionamento em Git.

---

*Relatório gerado a partir de leitura direta dos arquivos citados, sem execução de correções.*
