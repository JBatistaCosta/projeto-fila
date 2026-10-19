# Módulo Prescrição (médico, sem vínculo de unidade)

Página própria: `public/prescricao.html` (código em `public/src/prescricaoApp.js`). Card **Prescrição** no portal inicial (`PORTAL_CONFIG.PRESCRIPTION` em `public/src/main.js`). Depois do login, o app vai direto para `prescricao.html`.

## O que o médico faz
- **Nova receita**: abre a mesma tela de receita do app, sem unidade, sem atendimento e sem prontuário.
- **Meus locais de atendimento**: o médico que trabalha em vários lugares cadastra nome, endereço, cidade/UF, CNES (opcional), telefones e logos. O local escolhido vira o cabeçalho da receita. O último usado fica lembrado neste navegador. Campos obrigatórios: nome, endereço e contato 1.
- **Meu cadastro**: nome, conselho (CRM etc.), UF, CPF (opcional), e-mail e telefone próprio. **E-mail e telefone próprio nunca vão para a receita** (`dadosParaReceita` em `public/src/utils/locaisMedico.js` só entrega nome, conselho, UF, CPF e sigla do conselho).

## Onde ficam os dados
- `user_profiles/{uid}.profissional` (com `prescricao_solo: true`).
- `user_profiles/{uid}/locais_atendimento/{id}`. Regra em `firestore.rules`: só o dono lê e grava. **Precisa publicar as regras** (`firestore`) além do hosting.

## Como funciona por dentro
- `localParaConfig` transforma o local em `config` com `semPadroes: true`: o cabeçalho não inventa "Prefeitura", "Secretaria" nem "Unidade de Saúde".
- `PrescriptionModal` ganhou `institutionOverride` e `soloMode` (não busca modelos de unidade e esconde "Salvar").
- Testes: `public/src/utils/locaisMedico.test.mjs`.

## Limites conhecidos
- Sem QR de verificação nem assinatura verificada (exige `institutionId` no servidor): a receita sai "sem QR".
- Sem ligação com atendimento/prontuário; use "Copiar texto" para colar no prontuário.
- Condição de médico é autodeclarada (CRM não é conferido no CFM).
- O card aparece para todos antes do login; a página exige login.
- Não testado no navegador com login real.
