# Navegação por endereço (URL) em todos os setores

**Ideia:** o endereço do navegador mostra a tela aberta. Assim os botões Voltar/Avançar, o F5 e um link copiado levam à mesma tela.

## Regras (decisão do João, dez/2026)
- O endereço usa `#` (hash), por exemplo `prescricao.html#resultados/<id>`. Cada troca de aba/tela feita pela pessoa cria uma entrada no histórico (`history.pushState`); um ouvinte de `popstate` redesenha a tela.
- **LGPD:** o endereço leva só o **id interno** (letras, números, `_` e `-`). Nunca nome, CPF ou outro dado do paciente. O módulo comum descarta qualquer segmento fora desse padrão.
- Sem login, ou sem acesso ao id (id inexistente ou de outro médico): a tela cai na aba, sem paciente; aba desconhecida cai na aba inicial.
- Dado digitado e não salvo: trocar de aba, fechar a ficha ou usar Voltar pede confirmação (SweetAlert2, `perguntar`); fechar a página também avisa (`beforeunload`).
- Voltar/Avançar nunca empilham entradas novas (a página só reflete o endereço).

## Módulo comum
`public/src/utils/rotaUrl.js` (testes `rotaUrl.test.mjs`):
- `lerRota('#resultados/abc')` → `['resultados','abc']`; `montarHash([...])` faz o inverso.
- `criarRoteador({ aoMudar, precisaConfirmar, confirmar })` → `{ ir(partes, {substituir}), podeSair(), atual(), parar() }`.
  A página chama `ir` quando muda de tela, e `aoMudar` quando o endereço muda por fora (popstate).

## Onde está ligado
| Página | Endereços | Código |
|---|---|---|
| Módulo do médico `prescricao.html` | `#receita`, `#atestado`, `#exames`, `#resultados`, `#resultados/<id>`, `#documentos`, `#calculadoras`, `#envios`, `#pacientes`, `#pacientes/<id>` (`novo` também), `#locais`, `#cadastro` | `prescricaoApp.js` (`sincronizarUrl`, `aplicarRota`, `trocarAba`); dado não salvo = `app.sujo` (ficha do paciente e Meu cadastro) |
| Clínica `clinica.html` | `#agenda`, `#atendimento`, `#pacientes`… (id da aba) | `clinicaApp.js` (`irParaAba`; antes só `replaceState`) |
| Super Admin `super_admin.html` | `#medications`, `#bula_anvisa`… (chave da aba) | `modules/superAdminModule.js` (`switchTab`) |
| Admin global `admin.html` | `#dashboard`, `#roles`, `#auditoria`… (`ai-review` fica fora: depende de estado em memória) | `admin.js` (`switchTab`) |
| App hospitalar `index.html` | já usava `?module=…&id=<id>`; agora Voltar/Avançar redesenham a tela (`popstate` em `main.js`) | `main.js` (`updateAppURL`, `popstate`) |

## Ainda fora (próximos passos, se o João quiser)
`institution_dashboard.html`, `sa_home.html`, `painel-clinica.html`; subtelas dentro das abas do Super Admin; telas internas do app hospitalar além de `module`/`id`.
O formulário da receita (motor em `main.js`) ainda não tem aviso de "dado não salvo".

## Testes
`node --test public/src/utils/rotaUrl.test.mjs`; navegador: `tests/browser/prescricaoMedico.e2e.mjs` (último passo: navegação por endereço). Rodar o caminho real com login fica para o João conferir na tela.
