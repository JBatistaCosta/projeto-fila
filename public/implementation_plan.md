# Plano de Implementação de Roteamento, Persistência e Segurança (Módulo PIN)

Este plano detalha a profunda reestruturação da inicialização da aplicação, roteamento, e gestão estrita de sessão baseada nas regras de negócio fornecidas pelo usuário-arquiteto. O objetivo é garantir que f5/refreshs não quebrem o fluxo do usuário (persistência), melhorar a experiência (roteamento URL e splash screen), e aumentar massivamente a segurança (persistência híbrida e Lock Screen com PIN).

## User Review Required

> [!WARNING]
> Esta arquitetura introduz um "Lock Screen" (Bloqueio de Sessão). Após 3 horas, a interface será embaçada (`blur(15px)`), a chave `decryptionKey` será limpa da memória, e dados sensíveis não poderão ser acessados até a validação correta do PIN. Uma falha de 3 tentativas forçará o `signOut` do Firebase.

> [!CAUTION]
> A implementação da criptografia local via "Hash" implicará uma pequena subrotina (`CryptoJS.SHA256`) local. O PIN nunca vai transitar pela rede ou Firestore; ele é apenas uma abstração para proteger a sessão temporária ativa naquele dispositivo específico (na `sessionStorage`).

## Proposed Changes

### 1. `public/index.html`

#### [MODIFY] `index.html`
- **Inserir Splash Screen HTML**: Adicionar o elemento fixo do Splash Screen (`#app-splash-screen`) imediatamente após a abertura do `<body>` e antes da div `#app`. 
- Incorporar os estilos de *pulse/heartbeat* para o logo/ícone enquanto carrega, e reservar um parágrafo `<p id="splash-status">` para informar quando há erros ou etapas cruciais (ex: `getUnitSecret`).
- **Inserir Lock Screen HTML (PinPad)**: Adicionar o esqueleto do PinPad (`#security-lock-screen`), com classe `backdrop-blur-md`, fechado/escondido por padrão, e um `<div>` para renderizar as teclas 0-9.

### 2. `public/src/main.js` (Core)

#### [MODIFY] `main.js`
- **Reestruturação Bootstrap (`onAuthStateChanged`)**:
  - Garantir a ativação unificadora: `onAuthStateChanged` passa a ser o mestre do bootstrap.
  - Tentar recuperar os dados de sessão (`institutionId`, `roleId`, `selectedPortal`) via mecanismo híbrido. Se a última atividade foi < 1h, reconectar automaticamente usando o cache.
- **Segurança (getUnitSecret)**:
  - Adicionar um bloco `try/catch` explícito antes de esconder o Splash Screen. Ao disparar `getUnitSecret` com sucesso, oculta o Splash via `hideSplashScreen()`. Em erro, a UI fica travada no Splash com informação útil para o usuário (em `#splash-status`).
- **Roteamento (History API)**:
  - `syncAppWithURL()`: Invocado em `_completeLogin()`. Lê URL `?module=doctor&id=PATX`.
    - No caso do médico, aciona `window.selectedDoctorPatientId = id` e abre o modal/ficha correspondente. Se módulo for `regulation`, abre Regulação.
  - `updateAppURL(module, id)`: Implementar `window.history.pushState(null, '', new_url)`. Injectado na função global `navigateTo()` e nas chamadas de select/close do paciente.
- **Timeout e Tracker de Inatividade**:
  - Instanciar ouvintes globais (ex: `mousemove`, `keydown`, `click`) roteados via *debounce* para atualizar a prop temporal `last_activity_timestamp`.
  - Criar um `setInterval` a cada 1 minuto (Heartbeat Cron):
    1. Notificar usuário caso falte <= 5 minutos para o Timeout das 3 horas.
    2. Ao atingir o 180º minuto: Acionar `showLockScreen()`, destruir variáveis sensíveis da RAM e SessionStorage (`_unitEncryptionKey`).

### 3. `public/src/modules/securityModule.js` (NOVO)

#### [NEW] `public/src/modules/securityModule.js`
Este arquivo orquestrará a camada de segurança que interage com o roteamento:
- **`initSecurityModule()`**: Configura `last_activity_timestamp` e gerencia a criação de PIN.
- **Lógica de Criação de PIN**:
  - Modal para "Cadastre seu PIN de Sessão Rápido de 4 Dígitos" após login, se não constar hash na `sessionStorage`.
- **Lógica de Bloqueio (`showLockScreen`)**:
  - Ao disparar, eleva um overlay com `z-index: 9999` usando `backdrop-filter: blur(15px)`.
- **PinPad Engine**:
  - Ouve eventos dos botões numéricos. Se o hash bater: limpa overlay, dispara `const getUnitSecretFn = httpsCallable(...)` novamente silenciosamente, reconectando a chave à aplicação.
  - Se errar pela 3ª vez consecutiva injeta: `executarLogoutLimpo()`.

### 4. Gestão do Estado Físico

- **`localStorage`**: Apenas não-sensíveis → `uiPreferences`, `saved_menu_collapses`.
- **`sessionStorage`**: Sensíveis passageiros → Hash do PIN, `latest_session_timestamp`.
- **Limpeza no Logout**: Atualizar a função `logout() / ctxCancelAndLogout()` para limpar tudo (`localStorage.removeItem` explícitos de cache sujo + `sessionStorage.clear()`).

## Open Questions

> [!IMPORTANT]
> - O layout numérico do **PinPad** deve suportar cliques de mouse (Mobile/Touch) E *também* digitação em teclado físico simultaneamente? (Por padrão, farei com que ambos funcionem).
> - Devo bloquear a possibilidade do usuário usar atalhos do DevTools (F12) durante a tela bloqueada, ou a preocupação é estrita com leigos apenas "olhando" a tela com `blur`?

## Verification Plan

### Automated Tests
*Não há testes e2e automatizados previamente configurados, avançar com revisão manual estrita.*

### Manual Verification
1. **Flow de Login Positivo**: Entrar com usuário, definir um PIN de 4 dígitos na primeira sessão.
2. **Reload Seguro**: Após carregar a Ficha Médica (`?module=doctor`), executar f5. A tela de Splash deve surgir e sumir suavemente e reconectar ao contexto de Doctor exatamente na ficha que estava antes de 1 hora de inatividade.
3. **Trigger de Lock**: Via console, forçar a manipulação do `last_activity_timestamp` para simular 180 minutos expirados.
4. **Resolução de Autenticação Rápida**: Ver a tela de fundo borrada (Blur 15px), o teclado PIN. Testar erro 3x para ver a ação de deslogar por completo e limpar caches local e session. Testar com acerto (1x) e observar o retorno e continuidade da usabilidade.
