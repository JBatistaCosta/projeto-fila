# QR code e validação da receita — desenho

Estado: **proposta para revisão** (nenhum código implementado). Complementa `docs/modulo-receitas-medicas.md`.

## 1. Decisão principal: uma prescrição, vários documentos

**Recomendação:** o médico prescreve tudo numa lista só (como hoje). Ao imprimir, o sistema **agrupa os itens por tipo de receituário** e gera **um documento separado para cada grupo**, todos ligados à mesma prescrição. Cada documento tem o seu QR, o seu código e o seu registro.

Por que não "uma receita só, extraindo os controlados":
- Cada tipo é um **papel diferente** (cor, modelo, numeração e retenção próprios). Uma notificação de receita não pode carregar itens de outro tipo.
- A validade e a retenção variam por tipo; o QR/validação precisa dizer "esta é a Notificação B de tal data", não "uma receita com um pouco de tudo".
- A farmácia confere um documento por vez; misturar obriga a conferir item a item contra tipos diferentes.

O **modo manual** continua como opção: na tela de revisão o médico pode mover itens entre documentos. Regra de segurança: item controlado **não** pode ir para documento "Simples".

```
Prescrição P-123 (atendimento)
 ├─ Documento 1  Notificação B           QR → /v/9f3a…   (Diazepam)
 ├─ Documento 2  Controle Especial       QR → /v/c71b…   (Oxandrolona)
 ├─ Documento 3  Antimicrobiano          QR → /v/2e08…   (Amoxicilina)
 └─ Documento 4  Simples                 QR → /v/a5d4…   (Dipirona, Vitamina D)
```

### Grupos (receituários)

| Grupo | Listas / critério | Base no código atual |
|---|---|---|
| Notificação de Receita A | A1, A2, A3 | `getListaCode` |
| Notificação de Receita B | B1, B2 | `getListaCode` |
| Notificação de Receita Especial | C2, C3 | `getListaCode` |
| Receita de Controle Especial | C1, C4, C5 e tarja preta sem lista | `getTipoReceita` |
| Receita de Antimicrobiano | antimicrobiano sistêmico | `isSystemicAntimicrobial` |
| Receituário Simples | demais (inclui D1/D2 como hoje) | `getTipoReceita` |

Observações de texto livre ("Observação") acompanham o item anterior. Limite de itens por documento: hoje a impressão usa no máximo 9 (comum) e 3 (especial) medicamentos por folha, e quebra antes se o conteúdo não couber na altura; o limite oficial por notificação **não foi confirmado** (ver seção 8).

## 2. Identificação de cada documento

- `doc_id`: aleatório, 128 bits (não dá para adivinhar nem enumerar). É o que vai no QR.
- `codigo_curto`: 12 caracteres legíveis (ex.: `K7M4-2QXP-9TZB`), para digitar se o QR falhar.
- `numero`: sequencial por instituição e ano, **só para auditoria interna**. Não é a numeração oficial das notificações.
- `hash`: SHA-256 do conteúdo canônico (itens e quantidades, emitente, data de emissão, tipo, iniciais do paciente). Os 8 primeiros caracteres vão impressos.

## 3. Registro no servidor (emissão)

Cloud Function `emitirDocumentosReceita` (callable, exige login e vínculo com a instituição). Recebe a prescrição já agrupada, **recalcula o tipo de cada item** a partir do catálogo quando possível (evita adulteração do cliente), grava e devolve os códigos para imprimir.

`receita_documentos/{doc_id}` (coleção acessível **só pelo servidor**; as regras negam leitura e escrita ao cliente):

```
status: 'valida' | 'cancelada' | 'substituida'     (expirada é calculada por validoAte)
grupo, emitidoEm (servidor), validoAte, hash, codigoCurto, numero
prescricaoId, instituicaoId, pacienteId (interno), emitidoPor (uid)
resumo: { itens:[{nome, quantidade}], emitente:{nome, crm, uf}, unidade, pacienteIniciais }
impressoes: n, substituidoPor?, canceladoEm?, motivoCancelamento?
dispensacoes: []   (reservado para a fase futura)
```

No paciente (`patients/{id}.receitas[]`) ficam só os `doc_id`/códigos de cada documento, para rastrear.

## 4. QR code

- Conteúdo: **apenas a URL** `https://sistema.regexmed.com.br/v/{doc_id}`. Nenhum dado pessoal no QR (diferente do QR de identificação do paciente, que é criptografado).
- Gerado no momento de imprimir com `public/assets/qrcode.min.js` (já no projeto).
- Cada via impressa leva: QR, código curto, hash de 8 caracteres e o endereço de verificação.

## 5. Página pública de validação

Rota `/v/{doc_id}` (rewrite do Hosting para `verificar.html`) que chama a função HTTP `verificarReceita`.

Mostra (decisão do usuário: autenticidade + resumo conferível):
- situação: **válida**, **expirada**, **cancelada** ou **substituída**;
- tipo do documento, emissão, validade;
- médico (nome, CRM, UF) e unidade;
- iniciais do paciente;
- medicamentos com quantidades e o hash;
- aviso: "Confira se o conteúdo bate com o papel. Se diferir, não dispense."

Não mostra: CPF, endereço, diagnóstico/CID, data de nascimento completa.
Proteções: limite de consultas por IP, sem listagem nem busca, resposta mínima, registro de cada consulta (contagem e data) para auditoria.

## 6. Ciclo de vida

```
        emitir
          │
        VÁLIDA ──(passou validoAte)──► expirada
          │ \
          │  └─(médico cancela, com motivo)──► CANCELADA
          └─(receita editada depois de emitida)──► SUBSTITUÍDA  (novos documentos gerados)
```

- Reimpressão mantém o mesmo `doc_id` e incrementa `impressoes`.
- Editar uma receita já emitida cria novos documentos e marca os antigos como substituídos (a página mostra "substituída" e aponta que há versão nova, sem expor conteúdo).
- A baixa pela farmácia (dispensação, uso único, parcial em antimicrobianos) fica para uma fase futura; o registro já reserva `dispensacoes[]`.

## 7. Segurança e LGPD

- QR sem dado pessoal; identificador não enumerável; nenhuma consulta por paciente.
- Resposta pública com o mínimo para conferência; iniciais em vez do nome completo.
- Coleção sem acesso do cliente; leitura só pela função (Admin SDK).
- Emissão exige conexão: sem internet, não se imprime documento com QR (ver pergunta aberta 1).

## 8. Pontos regulatórios a confirmar

Pesquisa feita com fontes secundárias (RDC Anvisa 1.000/2025; conselhos e vigilâncias). **Confirmar no texto oficial / com a vigilância sanitária antes de usar em Notificações (A, B, C2, C3):**

1. A receita **eletrônica** de controlados exige integração ao **SNCR** e assinatura qualificada **ICP-Brasil**; isso está **fora** deste desenho. Prazo de implantação divergente entre fontes (a alteração RDC 1.028/2026 mudou datas).
2. O QR/validação deste desenho **não substitui** a numeração oficial das Notificações de Receita nem o registro no SNCR; é um mecanismo de **autenticidade da nossa emissão**.
3. O **papel** segue os modelos da Anvisa (novos modelos desde 2026): conferir se há área permitida para QR e se o layout aceita o acréscimo.
4. **Limite de itens por notificação** e **validade por tipo**: uma fonte indica 30 dias para controle especial (C1/C5); antimicrobianos 10 dias (RDC 471/2021); receituário simples sem prazo federal (tornar configurável). Não confirmado no texto oficial.
5. As duas vias permanecem no papel (esclarecimento da Anvisa sobre a RDC 1.000/2025).

## 9. Fases sugeridas

| Fase | Entrega | Observação |
|---|---|---|
| F1 ✅ | Agrupamento por tipo + tela "Documentos desta prescrição" (revisar/mover itens) | feito: `utils/receitaGroups.js`, `ui/PrintDocumentsDialog.js`, `getPrintDocumentsHTML` (ver `modulo-receitas-medicas.md` 11.10) |
| F2 ✅ | Emissão no servidor + QR e código na impressão | feito: `functions/receitaDocs.js`, `emitirDocumentosReceita`, regras, `services/receitaEmissionService.js` (ver seção 11) |
| F3 ✅ | Página e função de verificação | feito: `public/verificar.html`, `src/verificar.js`, função `verificarReceita` (ver seção 12) |
| F4 ✅ | Cancelar, substituir, expirar | feito: função `cancelarDocumentosReceita`, substituição na emissão, botão "Cancelar QR" e exclusão (ver seção 14) |
| F5 | Baixa pela farmácia | futuro; exige perfil de farmácia |

## 10. Perguntas abertas

1. **Offline:** bloquear a impressão com QR sem conexão, ou permitir "imprimir sem QR" marcado como não verificável?
2. **Validade por tipo:** valores fixos ou configuráveis pela instituição?
3. **Quem pode cancelar:** só o médico emitente, ou também administrador da unidade?
4. **Retenção dos registros:** por quanto tempo manter `receita_documentos` e o log de consultas?
5. **Pacientes sem CPF ou estrangeiros** nos controlados: como identificar no documento?

## 11. Fase 2 — como ficou (emissão + QR na impressão)

Decisões tomadas: **offline** = imprime sem QR com a faixa "Documento sem verificação eletrônica"; **validade** = padrão por tipo, configurável por instituição (`institutions/{id}.receita_validade = { simples: 90, ... }`; padrões: antimicrobiano 10 dias, simples 180, demais 30 — notificações a confirmar); **cancelar** (fase 4) = só o médico emitente (`emitidoPor` já é gravado); **sem CPF** = passaporte (estrangeiro) ou justificativa da ausência do documento (mín. 5 caracteres), ambos aceitos pela regra de CPF dos controlados e impressos na identificação do paciente.

- **Servidor** (`functions/index.js`, `emitirDocumentosReceita`, onCall): exige login e vínculo com a instituição; valida grupos (lista fechada); grava `receita_documentos/{doc_id}` (só Admin SDK; regras negam o cliente) com status, hash, código curto, nº sequencial por instituição/ano (`receita_contadores`), validade, resumo mínimo (nome e quantidade, iniciais do paciente) e `identificacao`. **Idempotente**: mesma prescrição + mesmo conteúdo = mesmos códigos (só incrementa `impressoes`).
- **Hash**: SHA-256 do conteúdo canônico (grupo, itens e quantidades, emitente, iniciais), sem data, para a reimpressão manter o mesmo documento.
- **Cliente**: `PrescriptionModal.emitDocuments` chama o serviço, gera o QR (biblioteca `qrcode` do app) e anexa `verification` a cada documento; `PrescriptionView.renderVia` imprime QR (20 mm), URL, código, hash de 8 caracteres e validade acima do rodapé do sistema.
- **Ainda não existe**: a página `/v/{doc_id}` e a função de verificação (Fase 3) — o QR já aponta para elas. Para testar ponta a ponta é preciso publicar Functions + regras (`targets=functions,firestore:rules,hosting`).

## 12. Fase 3 — como ficou (página pública de verificação)

- **Rota:** o QR abre `/v/{doc_id}` (rewrite do Hosting para `verificar.html`); sem código na URL, a página pede o **código curto** impresso na receita. A página chama `/api/verificarReceita` (rewrite para a função, mesma origem, sem CORS).
- **Função `verificarReceita`** (`functions/index.js`, GET público): aceita `?id=` (22 caracteres) ou `?codigo=` (12 caracteres, maiúsculas/minúsculas e hífen opcionais). Resposta com **lista fechada de campos** (`receitaDocs.toPublicView`): situação, tipo, nº, emissão, validade, médico (nome, conselho, número, UF), unidade, **iniciais** do paciente, medicamentos com quantidades, hash completo e hash de 8 caracteres. **Nunca** devolve CPF, passaporte/justificativa, endereço, CID, posologia nem ids internos.
- **Situação:** `valida` passa a `expirada` depois de `validoAte`; `cancelada` e `substituida` (Fase 4) prevalecem. A página mostra selo com cor, texto e ícone e, para qualquer situação diferente de válida, "Não dispense".
- **Proteções:** documento inexistente ou id inválido devolvem sempre a mesma resposta (404 `{found:false}`), para não permitir enumeração; limite de **30 consultas por minuto por IP** (contador em `receita_consultas_ip`, coleção fechada ao cliente; usa o primeiro IP de `X-Forwarded-For`, proteção básica que não impede abuso distribuído); `Cache-Control: no-store`; página `noindex` e sem referrer; texto do servidor inserido com `textContent`. Cada consulta incrementa `consultas` e grava `ultimaConsultaEm` no documento (auditoria).
- **Deploy:** `hosting` + `functions:verificarReceita` (+ `firestore:rules` para a coleção nova). Teste manual: imprimir uma receita e abrir o QR no celular.

### Domínio do QR

O endereço impresso e codificado no QR usa o **domínio do sistema**: `https://sistema.regexmed.com.br/v/{doc_id}` (constante `VERIFICATION_BASE_URL` em `functions/receitaDocs.js`, montada no servidor por `verificationUrl`). Os dois domínios (`sistema.regexmed.com.br` e `regexmed.com.br`) servem o mesmo Hosting, e o endereço antigo `fila-atendimento-472912.web.app` também continua respondendo, então QRs já impressos seguem válidos. Reimpressões de documentos já emitidos passam a trazer o endereço novo.

## 13. Assinatura digital do médico (aviso) e QR opcional

- **Situação atual:** nenhuma receita é assinada digitalmente (não há integração ICP-Brasil/SNCR). Todo documento é registrado com `assinatura: { tipo: 'nenhuma', verificada: false }`.
- **Regra de falha segura** (`receitaDocs.signatureInfo`): só conta como assinada digitalmente quando `assinatura.tipo === 'icp-brasil'` **e** `verificada === true`. Documento antigo (sem o campo), autodeclaração ou verificação pendente ⇒ **sem assinatura digital**. Não existe "marcar à mão" que a farmácia possa confundir com assinatura verdadeira.
- **O que o QR significa:** sem assinatura digital, o QR **não dá validade legal**; a receita só vale com a assinatura manuscrita do médico no papel. O QR continua útil como **conferência de integridade** (itens, quantidades, emitente e validade batem com o registro do sistema), o que ajuda a detectar papel adulterado ou falsificado.
- **Na página** (`/v/{código}`): logo abaixo do selo de situação aparece "SEM assinatura digital do médico" (âmbar), com o texto "só tem validade se estiver assinada de próprio punho no papel; o QR confirma apenas que itens e quantidades conferem com o registro", ou "Assinada digitalmente (ICP-Brasil) por <nome> em <data>" (verde) quando houver assinatura verificada.
- **No papel:** a linha "Assinatura digital: NÃO — válida somente com assinatura manuscrita do médico" (ou "SIM — <signatário>") entra no bloco do QR; no aviso de impressão sem conexão também.
- **QR opcional:** a tela "Documentos desta prescrição" tem a caixa **Imprimir com QR de verificação** (padrão ligada; lembra a última escolha neste navegador). Desligada, o sistema não registra o documento no servidor e a folha sai só para assinar à mão, sem faixa de verificação.
- **Fase futura:** assinar de fato (certificado ICP-Brasil, provedor em nuvem ou PDF assinado externamente) e integração com o SNCR para controlados; só então `assinatura.verificada` passa a `true`. Requisitos legais a confirmar (seção 8).

## 14. Fase 4 — ciclo de vida (cancelar, substituir, expirar)

- **Ligação receita ↔ documentos:** a receita salva guarda `documentos` (`doc_id`, grupo, código curto, hash, validade). O id da prescrição usado na emissão do QR passou a ser o **mesmo** id da receita salva (antes eram ids diferentes). Receitas antigas, sem `documentos`, funcionam como antes (sem botão de QR).
- **Substituir:** ao emitir um documento novo (receita editada e reimpressa com conteúdo diferente), os documentos **do mesmo grupo da mesma prescrição** que ainda estavam válidos viram `substituida` (`substituidoPor`, `substituidoEm`). Documentos de outros grupos, ou que não foram impressos agora, não são tocados. Documento cancelado, substituído ou expirado **não é reaproveitado**: reimprimir gera um documento novo. Reimprimir pela lista usa o mesmo id da receita, então reaproveita os mesmos códigos quando o conteúdo não mudou e o documento ainda é válido.
- **Cancelar** (`cancelarDocumentosReceita`, só o **médico que emitiu**, com **motivo** de 5 a 300 caracteres): marca `cancelada` (`canceladoEm`, `canceladoPor`, `motivoCancelamento`). Idempotente. Documento de outro médico ⇒ "só o médico que emitiu pode cancelar". O **motivo não aparece** na página pública; ela mostra "Receita CANCELADA — não dispense".
- **Na lista de receitas:** selo **QR** (ou **QR cancelado**) e botão **🚫 Cancelar QR** (pede o motivo, mantém a receita no histórico e grava `qr_cancelado: { em, motivo }`).
- **Ao excluir uma receita com QR ativo:** o sistema cancela o QR antes. Se não conseguir (sem internet, outro médico, servidor), pergunta: **Tentar de novo / Excluir mesmo assim** (avisando que o QR continuará válido até a data de validade) / Voltar.
- **Expirar:** calculado na leitura pela data de validade (`effectiveStatus`); não há tarefa agendada. Limpeza de registros antigos depende da decisão de retenção (pergunta aberta 4).
