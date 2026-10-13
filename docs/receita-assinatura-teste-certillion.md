# Passo a passo: testar a assinatura digital com a chave de teste da Certillion

Objetivo: assinar uma receita de verdade pelo sistema (certificado ativo + botão ✍️) e conferir o resultado. **Não há sandbox**: as assinaturas de teste são ICP-Brasil reais e contam na cota (200 por mês, arquivos de até 100 KB, chave válida por 90 dias). Faça poucas.

## 0. Antes de começar (uma vez)
- [ ] Você tem um certificado ICP-Brasil em nuvem (VIDaaS, etc.) **no seu CPF** e o app do provedor no celular.
- [ ] Seu **CPF** está preenchido em "Dados do profissional" (o certificado só vale se o CPF dele for o do médico emitente).
- [ ] As raízes ICP-Brasil v5 e v12 estão no sistema (já estão: `functions/signing/icp-roots/`). O certificado do VIDaaS deve encadear numa delas; se a sua cadeia for da v6, a assinatura será recusada (ver "Se falhar").

## 1. Pedir a chave de teste
1. Abra https://certillion.com/fale-conosco-certillion/ e peça **credenciais de teste** para integrar a API de assinatura (empresa/CNPJ, e-mail, uso: "receitas médicas, PAdES").
2. Aproveite para perguntar: **preço por assinatura** (PAdES custa ~30% mais que CAdES), plano/mínimo mensal, como migrar para produção, e se há **política AD_RB** no PAdES (o sistema pede `PADES` + `AD_RB`).
3. Você receberá `client_id` e `client_secret`. **Não envie o segredo por chat nem o coloque no repositório.**

## 2. Guardar as credenciais
O `client_secret` fica **só no Secret Manager** (nunca no Firestore, no repositório ou no chat). O `client_id` e o ambiente não são segredos.

1. **client_secret**: no GitHub, em *Settings → Secrets and variables → Actions → New repository secret*, crie **`CERTILLION_CLIENT_SECRET`** com o valor recebido. Depois rode, na aba Actions, o workflow **Guardar client_secret da Certillion (Secret Manager)**. Ele copia o valor para o Secret Manager sem imprimi-lo (você pode apagar o segredo do GitHub depois). Para trocar de chave (teste → produção), atualize o segredo do GitHub e rode o workflow de novo (cria nova versão).
2. **Publicar as funções** que usam o segredo (o deploy falha se ele não existir): `functions:statusAssinatura,functions:iniciarAtivacaoCertificado,functions:concluirAtivacaoCertificado,functions:assinarComCertificadoAtivo,functions:iniciarAssinaturaNuvem,functions:concluirAssinaturaNuvem`.
3. **client_id e ambiente**: no Console do Firebase → Firestore, documento **`config_servidor/certillion`** com os campos de texto:
   - `clientId` = o client_id recebido
   - `ambiente` = `test` (**padrão**: na dúvida o sistema trata como teste). Troque para `production` **só** quando tiver a chave de produção. Enquanto for teste, o selo mostra **TESTE**, o painel e o diálogo de assinar avisam das restrições (90 dias, 100 KB, 200 assinaturas/mês, assinaturas reais) e o servidor registra `certillion_chave_de_teste` no log.

Um campo `clientSecret` que ainda esteja nesse documento é **ignorado** (e o log avisa `certillion_config`): apague-o. (Alternativa para `client_id`/ambiente: variáveis `CERTILLION_CLIENT_ID` e `CERTILLION_ENV` nas funções.)

## 3. Ligar a assinatura na unidade
No Firestore, documento **`institutions/{id da unidade}`**: campo `receita_assinatura_habilitada` = `true` (booleano). O A1 (`receita_assinatura_a1_habilitada`) **deixe desligado**.

## 4. Testar o certificado ativo
1. Recarregue o sistema (Ctrl+F5) e entre como médico. No cabeçalho deve aparecer o selo cinza **"Certificado inativo"**.
   - Não apareceu? Veja a tabela "Se falhar" (linha *selo não aparece*).
2. Clique no selo → **Ativar certificado** → escolha o provedor/certificado → você é levado ao provedor → **autorize no app do VIDaaS**.
3. Ao voltar, aparece "Ativando o certificado digital..." e o selo fica **verde: "Certificado ativo · VIDaaS"**. Passe o mouse: mostra até que horas vale.

## 5. Testar a assinatura de uma receita
1. Faça uma receita simples (1 medicamento), **imprima com QR** (ou salve com QR) e salve.
2. Na lista de receitas, clique no ✍️ → **"Assinar com certificado ativo"**. Esperado: "Assinatura conferida (SEU NOME)" e o selo ✅ na lista.
   - Cada clique bem-sucedido **gasta 1 assinatura da cota**. Não clique de novo no que já está assinado.
3. Abra o QR da receita (`/v/…`): deve mostrar **"Assinada digitalmente (ICP-Brasil)"** e o cartão **"Conferir o PDF recebido"**.
4. No diálogo ✍️ clique **"Baixar assinado"**, volte ao QR e envie esse PDF em "Conferir o PDF recebido" → esperado **"ESTE ARQUIVO É O ORIGINAL"**. Envie qualquer outro PDF → **"NÃO CONFERE"**.
5. Valide no órgão oficial: envie o PDF baixado em https://validar.iti.gov.br. Anote o resultado (assinatura íntegra? cadeia ICP-Brasil? "política AD_RB"?). Isso mostra se o formato é aceito fora do sistema.

## 6. Testar os casos de erro (opcional, sem gastar assinatura)
- **Encerrar**: selo → "Encerrar certificado agora" → volta a cinza e o botão "certificado ativo" some do diálogo.
- **CPF errado**: mude o CPF em "Dados do profissional" e ative de novo → deve recusar ("não pertence ao médico").
- **Prazo**: o selo apaga sozinho quando a sessão expira (o provedor define o tempo; pode ser de 15 min).

## 7. O que NÃO fazer
- Não passe o `client_secret` por chat/e-mail nem o salve no repositório.
- Não assine receitas reais de pacientes na chave de teste (o PDF sobe para a Certillion; confirme a base legal da LGPD antes de produção).
- Não deixe a chave de teste em produção: ela vence em 90 dias.

## Se falhar (o que olhar)
| Sintoma | Causa provável | O que fazer |
|---|---|---|
| Selo não aparece | Flag desligada, usuário sem perfil de médico/CPF, ou credenciais ausentes (selo "informativo") | Conferir os passos 2, 3 e o CPF; recarregar com Ctrl+F5 |
| "Assinatura em nuvem ainda não configurada" | `config_servidor/certillion` ausente ou campos vazios | Passo 2 |
| "Nenhum certificado em nuvem foi encontrado para este CPF" | O CPF não tem certificado nesse provedor, ou CPF errado | Conferir CPF e o app do provedor |
| "O certificado autorizado não pertence ao médico" | Você autorizou com outro certificado/CPF | Ativar de novo com o certificado do seu CPF |
| "Não há créditos…" | Conta do provedor sem crédito (218/212) | Verificar a conta no provedor |
| "Certificado fora da cadeia confiável ICP-Brasil…" | Cadeia do certificado não é v5/v12 | Me enviar a mensagem; pode ser preciso incluir outra raiz (v6) |
| "Assinatura não confere / PDF alterado" | O provedor reescreveu o PDF de outro jeito | Me enviar o log (abaixo) |
| Erro 401 / "sessão expirou" | Sessão do provedor encerrada antes do prazo | Ativar de novo |
| Rejeitou o arquivo | Passou de 100 KB (limite da chave de teste) | Receita com poucos itens |

### Onde ver o erro detalhado
Console do Firebase → **Functions → Registros (Logs)**. Procure por: `certillion_iniciar_falhou`, `certillion_concluir_falhou`, `certificado_ativar_falhou`, `assinar_certificado_ativo_falhou`, `assinatura_ativa_recusada`. O campo `certillion` traz `{code, name, detail, http}`, o JSON original da Certillion.

### O que me enviar quando algo falhar
1. A mensagem que apareceu na tela (texto exato). 2. A linha do log com `certillion` (sem o segredo e sem tokens). 3. Em que passo parou (ativar / assinar / conferir). 4. Se foi no ITI, o texto do resultado.

## Depois que funcionar
- Pedir a **chave de produção** à Certillion (trocar o `clientId` no documento, atualizar o segredo `CERTILLION_CLIENT_SECRET` como no passo 2 e pôr `ambiente` = `production`, o que remove os avisos) e confirmar preço e a base legal (LGPD).
- Revogar/encerrar o certificado ativo ao terminar os testes.


## Pré-requisito: chave de proteção da sessão

Antes de ativar o certificado, rode uma vez o workflow **Criar chave de proteção da sessão** (Actions) e publique as funções `concluirAtivacaoCertificado` e `assinarComCertificadoAtivo`. Sem o segredo `CERT_SESSION_KEY`, a ativação responde "Proteção da sessão do certificado não configurada".
