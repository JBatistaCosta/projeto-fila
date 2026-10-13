# Assinatura digital ICP-Brasil das receitas (Fase 6, Etapa A)

## Princípios
- **A assinatura é ato do médico**: o sistema nunca guarda certificado nem senha, e não assina "por" ele. A chave fica no aparelho/token do médico ou no provedor em nuvem, autorizada por ele.
- `assinatura.verificada = true` só é gravado **no servidor**, depois do verificador (`functions/signing/verify.js`) aprovar: conteúdo íntegro, assinatura criptográfica válida, certificado dentro da validade, cadeia até uma **AC-Raiz ICP-Brasil**, CPF do certificado = CPF informado em "Dados do profissional" e PDF ligado ao documento (marca `RegexmedDoc` no PDF).
- **Sem raízes em `functions/signing/icp-roots/`, nada é verificado** (falha segura). As raízes oficiais devem ser baixadas do ITI (acraiz.icpbrasil.gov.br) e conferidas pela impressão digital; este ambiente não conseguiu baixá-las. O workflow manual **"Atualizar AC-Raiz da ICP-Brasil"** (`.github/workflows/update-icp-roots.yml`) baixa do ITI, seleciona só as raízes (autoassinadas, CA, não vencidas) e mostra o SHA-256 de cada uma no resumo do run; com `gravar = true` cria a branch `chore/icp-roots` e um PR em rascunho. **Confira as impressões digitais no site do ITI antes de mesclar.** O workflow não foi executado ainda (os endereços do ITI não puderam ser testados daqui).
- Tudo atrás da flag `institutions/{id}.receita_assinatura_habilitada = true` (desligada = nada muda).

## Vias
1. **Enviar PDF assinado por outro programa** (qualquer certificado ICP-Brasil): `baixarPdfReceita` → médico assina (A3, nuvem, Assinador ITI, Adobe) → `enviarPdfAssinadoReceita`.
2. **Provedor em nuvem (IntegraICP v3: VIDaaS/Valid, BirdID/Soluti…)**: `iniciarAssinaturaNuvem` (lista provedores, PKCE S256) → médico autoriza no app do provedor → retorno com `?code=<credentialId>` → `concluirAssinaturaNuvem` (assina o SHA-256 do PDF, embute o CMS, **verifica** e grava).
3. **Certificado A1 (.pfx/.p12) assinado no navegador** (opcional, desligado por padrão): exige também `receita_assinatura_a1_habilitada: true` na unidade. O médico escolhe o arquivo e digita a senha; o navegador (`services/a1Signer.js` + `public/assets/forge.min.js`, node-forge BSD) abre o .pfx **em memória**, assina os bytes do PDF preparado pelo servidor (`prepararAssinaturaA1`) e envia **só o CMS** (`concluirAssinaturaA1`); o servidor embute, **verifica com o mesmo verificador** (cadeia ICP-Brasil, CPF, integridade) e só então grava. Arquivo e senha nunca são enviados nem guardados (nem em localStorage/sessionStorage); o campo de senha é apagado após cada tentativa. `statusAssinatura` informa à tela quais vias a unidade habilitou.

**Limites do A1**: o CMS é CAdES-BES destacado (SHA-256, atributos `contentType`/`messageDigest`/`signingTime`), **sem `signingCertificateV2` e sem política AD-RB**: nosso verificador aprova, mas o validador do ITI pode apontar não conformidade com a política PAdES. A chave fica na memória do navegador durante a assinatura (menos seguro que token/nuvem). Testado só com certificados de teste, não com um .pfx ICP-Brasil real.

## Interface
Na lista de receitas salvas que têm QR, o botão ✍️ (✅ quando todos os documentos já estão assinados) abre "Assinar digitalmente": por documento, *Baixar PDF*, *Enviar PDF assinado* e *Assinar com certificado em nuvem* (escolhe o provedor, autoriza no app dele e volta para `/?sessao=…&code=…`, onde o app conclui a assinatura). Exige o CPF em "Dados do profissional". Código: `ui/SignDocumentsDialog.js`, `services/receitaAssinaturaService.js`, `main.js` (`signPrescription`). A marca "assinado" fica em `receitas[].documentos[]` apenas como atalho visual; a verdade é `receita_documentos/{id}.assinatura` (servidor).

## O que NÃO foi testado
- Chamadas reais ao IntegraICP (exigem o *channel* contratado e homologação). O cliente foi escrito conforme a documentação v3 e testado com respostas simuladas. A política `CMS` do provedor pode não gerar um CMS aceitável para PAdES; o verificador é o árbitro (se reprovar, nada é gravado) e o plano prevê o caminho `RAW` se necessário.
- Verificação com certificados ICP-Brasil reais (os testes usam uma AC de teste gerada em memória).
- Validação independente no ITI (validar.iti.gov.br) de um PDF gerado por aqui.

## Configuração do provedor
Documento Firestore `config_servidor/integraicp` (coleção fechada ao cliente): `{ channelId: "<channel>", baseUrl?: "https://services.integraicp.com.br" }`. Acesso à API: formulário "Solicitar Acesso para API de Integração" da Valid (0800-725-4565).

## Limitação conhecida
O CPF do médico só existe hoje em "Dados do profissional" (neste computador); o servidor compara o certificado com o CPF **enviado pelo cliente**. O vínculo forte é: só o `emitidoPor` assina e o certificado precisa ser ICP-Brasil válido. Guardar o CPF no perfil do servidor é uma melhoria futura.

## Conferir o PDF recebido (página `/v/{código}`)
Quando o documento está assinado digitalmente, a página mostra "Conferir o PDF recebido": o farmacêutico escolhe o PDF que recebeu (até 5 MB) e o navegador o envia por POST a `/api/conferirPdfReceita` (função `conferirPdfReceita`, pública, 30 consultas/min/IP). O servidor calcula o SHA-256 e compara com `assinatura.hashPdf` — o hash do PDF que o verificador já aprovou. Resultados: **confere** (é o original; mostra signatário e data, e avisa se a receita está cancelada/expirada), **não confere** (não dispense) ou **sem PDF assinado registrado**. O arquivo é processado em memória e descartado; a resposta nunca traz o hash esperado nem o conteúdo. A página também remete a validar.iti.gov.br para a validade legal. Não reverifica a assinatura criptográfica na hora: identidade por hash com o arquivo já verificado basta.

## Conferir as raízes da ICP-Brasil (passo a passo)
O ITI **não publica o SHA-256** das raízes. A página correta é `gov.br/iti/pt-br/assuntos/repositorio/repositorio-ac-raiz` (o endereço `gov.br/iti/repositorio` dá 404). Ela lista v5, v6, v10 (SSL), v11 (assinatura de código) e v12; **só v5, v6 e v12 servem para certificado de pessoa física**, e só elas são aceitas pelo workflow (`ICP_ROOT_VERSIONS`).
1. No seu navegador, baixe `ICP-Brasilv5.crt`, `v6` e `v12` dessa página (a conexão é validada pelo Windows, ao contrário do `curl -k` do workflow).
2. Abra o arquivo, aba **Detalhes**, e compare a impressão digital (SHA-1 e SHA-256) com a tabela do resumo do run; ou use `certutil -hashfile arquivo.crt SHA256` (vale para arquivo DER). Opcional: compare também com "Autoridade Certificadora Raiz Brasileira v5/v6" em `certmgr.msc` (Autoridades de Certificação Raiz Confiáveis).
3. Rode o workflow com `gravar = true` e `esperados` = os SHA-256 conferidos (v5, v6, v12): se qualquer raiz selecionada não estiver na lista, o workflow falha e nada é gravado.

## Via Certillion (agregador) — Etapa B alternativa à IntegraICP
Código: `functions/signing/certillion.js` (cliente) e `service.signWithCertillion`; documentação do fornecedor em `docs/certillion/` (regras R1–R16, OpenAPI, exemplos), importada do kit oficial (ver `docs/certillion/ORIGEM.md`) e referenciada em `AGENTS.md`/`CLAUDE.md`.
- **Como funciona**: `iniciarAssinaturaNuvem` lista (`find-psc-accounts`) os provedores em que o CPF do médico tem certificado e devolve uma URL de autorização por provedor (OAuth2 + PKCE); o médico autoriza no app do provedor e volta para `/?sessao=…&psc=…&code=…`; `concluirAssinaturaNuvem` troca o code, **confere que o CPF autorizado é o do médico antes de qualquer cobrança**, envia o PDF, assina uma única vez (PAdES, política AD_RB) e baixa; o verificador do servidor então confere tudo (cadeia ICP-Brasil, CPF, integridade) e só assim grava.
- **Custo (R2)**: a assinatura é cobrada por chamada bem-sucedida; por isso só upload e download têm retentativa, e a assinatura nunca é repetida. PAdES custa ~30% mais que CAdES.
- **Configuração**: variáveis de ambiente `CERTILLION_CLIENT_ID`/`CERTILLION_CLIENT_SECRET` ou documento `config_servidor/certillion` `{ clientId, clientSecret }` (coleção fechada ao cliente). Com as credenciais presentes, a Certillion passa a ser usada no lugar da IntegraICP. Chave de teste (formulário em certillion.com/fale-conosco-certillion/): 90 dias, 200 assinaturas/mês, **limite de 100 KB por arquivo** (nosso PDF é pequeno). Não há sandbox: as assinaturas de teste são ICP-Brasil reais.
- **Privacidade**: em PAdES o PDF (itens, iniciais do paciente, emitente) é enviado à Certillion; confirmar a base legal (LGPD) antes de produção. Alternativa futura: CAdES destacado só com o hash.
- **Não testado contra o serviço real**: só com servidor simulado conforme o OpenAPI; falta a chave de teste e o certificado do médico. A verificação do PDF devolvido (que pode ter sido reescrito pelo provedor) aceita o arquivo se ele preserva os bytes do PDF original (atualização incremental) ou a marca interna `RegexmedDoc`.
