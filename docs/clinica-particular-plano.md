# Plano: ambiente de clínica particular (agenda, pacientes, salas e perfis)

Status: **PLANEJAMENTO, nada implementado** (08/12/2026). Pedido do João: agenda, banco de dados de pacientes, gerenciamento de consultórios e sala de procedimento, múltiplos perfis (médico, odonto, técnico de enfermagem, enfermeiro, atendente).
Tudo que for regra normativa está marcado **(a conferir)**: ninguém revisou ainda com advogado, CRM/CRO/COREN ou vigilância sanitária.

## 1. Visão geral

Hoje o app tem dois mundos separados:

1. **Unidades (hospital/UBS)**: `institutions/{id}` com subcoleção `users/{uid}` (campo `roles`, ex.: `'ADM'`), filas, painéis de TV, farmácia, enfermagem, prescrição hospitalar. Dados ficam sob a instituição, e a regra curinga libera leitura/escrita a **qualquer membro** da instituição.
2. **Médico solo (módulo Prescrição)**: tudo sob `user_profiles/{uid}/...` (pacientes, receitas, atestados, exames, envios, locais). **Só o próprio médico** lê e escreve. Não há compartilhamento.

A clínica particular é um **terceiro mundo**: vários profissionais e uma atendente compartilham **os mesmos pacientes e a mesma agenda**, cada um vendo só o que seu perfil permite. Nem o mundo 1 (permissão ampla demais para dado clínico) nem o mundo 2 (dado preso a um único médico) servem como estão.

### O que já existe e pode ser reaproveitado

| Já existe | Onde | Como reaproveitar |
|---|---|---|
| Cadastro de paciente completo (CPF/CNS validados, endereço com CEP, alergias, peso/altura com data, busca por índice, duplicados, arquivar) | `utils/pacientesMedico.js`, `indiceBusca.js`, `ui/PacienteLookup.js`, `ui/PainelPaciente.js`, `ui/CamposEndereco.js` | Mesma ficha e mesmos componentes; muda só **onde** é gravada (coleção da clínica, não do médico) |
| Receita, atestado, exames, APAC, LME, calculadoras | módulo Prescrição (`prescricaoApp.js`) | O médico da clínica usa as mesmas telas; documentos passam a gravar também no prontuário do paciente da clínica |
| Envio digital por link seguro | `functions/envioLinks.js`, `ui/EnviarDocumentoDialog.js` | Reuso direto; base também para lembretes de consulta |
| Locais de atendimento e cabeçalho impresso | `locaisMedico.js`, `utils/cabecalhoLocal.js` | Vira "unidade da clínica" (um local por clínica) |
| Instituição + usuários + `roles` + `app_roles` | `institutions/{id}/users`, `app_roles` | Modelo de papéis por instituição é a base do vínculo profissional↔clínica |
| Sinais vitais e enfermagem (unidades) | `modules/vitalSignsModule.js`, `nursingModule.js` | Reaproveitar campos e cálculos de sinais vitais (a verificar o acoplamento com a fila) |
| Campos padronizados (data, interruptor, número), SweetAlert2, paginação, máscaras | `ui/CampoData.js`, `ui/padroesCampos.js`, `ui/dialogos.js`, `paginacao.js` | Obrigatórios em todas as telas novas (regra do AGENTS.md) |
| Auditoria | coleção `audit_logs` | Estender para acesso a prontuário (quem abriu o quê) |
| Custom claims (`isSuperAdmin`) | `functions/index.js`, regras | Estender com claims de clínica/papel (ver seção 3) |

### O que NÃO existe

Agenda, salas/consultórios como recurso reservável, vínculo paciente↔clínica compartilhado, papéis clínicos (odonto, técnico, enfermeiro, atendente) com regras de leitura por tipo de dado, odontograma, registro de procedimento, prontuário compartilhado, lembretes de consulta, financeiro/convênio.

## 2. Modelo de dados proposto

Princípio: **tudo da clínica fica sob `clinicas/{clinicaId}/...`**, para a regra do Firestore conferir o vínculo do usuário com **uma leitura só** (`clinicas/{id}/membros/{uid}`), do mesmo jeito que `institutions` já faz. Não reutilizar `institutions`: aquela regra curinga dá acesso a tudo para qualquer membro, e isso é inaceitável para prontuário.

```
clinicas/{clinicaId}
  nome, cnpj?, endereco, telefone, cnes?, fusoHorario ('America/Sao_Paulo'),
  config { duracaoPadraMin, antecedenciaMinCancelarH, lembretes{...} }

clinicas/{clinicaId}/membros/{uid}            ← vínculo profissional↔clínica
  papel: 'admin' | 'medico' | 'odonto' | 'enfermeiro' | 'tecnico_enf' | 'atendente'
  ativo: bool, desde, ate?
  registro { conselho:'CRM'|'CRO'|'COREN', numero, uf }   ← obrigatório p/ clínicos
  especialidade?, corAgenda, salasPermitidas[]

clinicas/{clinicaId}/salas/{salaId}
  nome, tipo: 'consultorio' | 'procedimento' | 'odontologico' | 'outra'
  ativa, capacidade (1), equipamentos[], observacao
  bloqueios[] (manutenção, limpeza)               ← ou subcoleção

clinicas/{clinicaId}/pacientes/{pacId}        ← mesma ficha do módulo solo + campos novos
  (campos atuais de pacientesMedico.js)
  clinicaId, criadoPor, criadoEm, arquivado, buscaChaves[]
  contatoPreferido, consentimentoLembretes {whatsapp,email,sms,data,quem}
  convenio? (só se decidirem, seção 9)

clinicas/{clinicaId}/agenda/{agId}            ← 1 documento por agendamento
  inicio, fim (Timestamp, UTC), salaId, profissionalUid, pacienteId?, pacienteNomeAvulso?
  tipo: 'consulta'|'retorno'|'procedimento'|'avaliacao'|'bloqueio'
  situacao: 'agendado'|'confirmado'|'chegou'|'em_atendimento'|'atendido'|'faltou'|'cancelado'|'remarcado'
  motivoCurto (SEM dado clínico detalhado), criadoPor, historicoSituacao[]
  chaveConflito (ver abaixo)

clinicas/{clinicaId}/atendimentos/{atId}      ← o "prontuário" por visita (só se prontuário completo)
  agId, pacienteId, profissionalUid, data
  tipoRegistro: 'medico'|'odonto'|'enfermagem'|'procedimento'
  conteudo{...} (evolução, CID-10, conduta)  ← acesso restrito por papel
  anexos[] (Storage), assinadoEm?, retificacoes[] (nunca apagar, só retificar)

clinicas/{clinicaId}/pacientes/{pacId}/sinaisVitais/{id}
  pa, fc, fr, tax, spo2, glicemia, peso, altura, dor, aferidoPor, em
clinicas/{clinicaId}/pacientes/{pacId}/odontograma/{id}   ← estado por dente + histórico
  dente (FDI 11–48, 51–85), faces, situacao, procedimento, data, profissionalUid
clinicas/{clinicaId}/procedimentos/{id}
  pacienteId, salaId, tipo, executadoPor, supervisionadoPor?, materiais[], lote?, intercorrencia?, em
clinicas/{clinicaId}/documentos/{id}          ← receita/atestado/exame emitidos (referência ao módulo Prescrição)
clinicas/{clinicaId}/acessos/{id}             ← log de acesso a prontuário (quem, quando, paciente) — só escrita por Function
```

### Conflito de horário (ponto técnico crítico)
O Firestore não tem "constraint única" nem consulta de sobreposição de intervalos. Duas atendentes podem marcar a mesma sala ao mesmo tempo. Solução proposta: **agendar por Cloud Function (callable) com transação**, que lê os agendamentos da sala e do profissional no intervalo e recusa se houver sobreposição. A regra do Firestore **proíbe criar/alterar `inicio/fim/salaId/profissionalUid` direto pelo cliente**; o cliente só muda `situacao` (chegou, atendido…). Alternativa mais simples (menos segura): agenda em "slots" fixos de 15 min com ID determinístico `{salaId}_{AAAAMMDDHHmm}` (a criação falha se o documento já existe). Recomendo a Function.

## 3. Perfis e permissões (matriz)

Legenda: **L** ler, **E** escrever/criar, **—** sem acesso, **(próprio)** só o que ele mesmo registrou, **(admin)** só a administração.

| Dado | Admin | Médico | Odonto | Enfermeiro | Técnico enf. | Atendente |
|---|---|---|---|---|---|---|
| Config da clínica, membros, salas | L/E | L | L | L | L | L (salas) |
| Agenda | L/E | L/E | L/E | L/E (proced.) | L (do dia) | L/E (agendar, confirmar, chegada) |
| Cadastro do paciente (identificação, contato) | L/E | L/E | L/E | L | L | L/E |
| Alergias, peso/altura | L/E | L/E | L/E | L/E | L/E (aferição) | L (só alerta de alergia) |
| Sinais vitais | L/E | L/E | L/E | L/E | L/E | — |
| Prontuário médico (evolução, CID, conduta) | L | L/E | — (ver nota) | L (resumo) | — | — |
| Prontuário odontológico + odontograma | L | — (ver nota) | L/E | — | — | — |
| Receita / atestado / exame | L | L/E | L/E (receita odonto; escopo CFO, a conferir) | L | — | — |
| Registro de procedimento (sala) | L | L/E | L/E | L/E | L/E (próprio; sob prescrição/supervisão) | — |
| Prescrição para administrar (medicação na sala) | L | L/E | L/E | L | L (executa) | — |
| Financeiro / convênio (se entrar) | L/E | — | — | — | — | L/E (cobrança) |
| Log de acessos | L | — | — | — | — | — |

Notas importantes:
- **Atendente nunca lê dado clínico** (diagnóstico, evolução, receita). Vê só identificação, contato, agenda e o alerta "tem alergia" (sem detalhe) se a clínica decidir. Isso é o núcleo do princípio de **necessidade/minimização** da LGPD.
- **Médico ↔ odonto**: por padrão cada um enxerga o prontuário da própria especialidade; ver o do outro exige decisão da clínica (um interruptor por clínica) e fica registrado no log. A conferir com CFM/CFO (compartilhamento entre categorias).
- **Técnico de enfermagem**: executa procedimentos prescritos e aferições; não prescreve, não faz avaliação/diagnóstico de enfermagem privativo do enfermeiro (Lei 7.498/86, Dec. 94.406/87, a conferir). A tela deve exigir "prescrição/ordem vinculada" ao registrar procedimento e permitir "supervisionado por".
- **Enfermeiro**: consulta de enfermagem/SAE registrada como `tipoRegistro: 'enfermagem'` (COFEN 358/2009, a conferir).
- **Prontuário é do paciente e a clínica é a guardiã**; nunca apagar, só retificar com histórico (a conferir: CFM 1.638/2002 e 2.299/2021; Lei 13.787/2018: guarda mínima de 20 anos; CFO para odonto, ver seção 7).

### Como implementar o papel nas regras do Firestore

Funções auxiliares novas (rascunho, **não aplicar ainda**):

```
function membro(c) { return get(/databases/$(database)/documents/clinicas/$(c)/membros/$(request.auth.uid)).data; }
function ehMembro(c) { return request.auth != null && exists(/databases/$(database)/documents/clinicas/$(c)/membros/$(request.auth.uid)) && membro(c).ativo == true; }
function papelEm(c, lista) { return ehMembro(c) && membro(c).papel in lista; }

match /clinicas/{c}/pacientes/{p} {
  allow read: if ehMembro(c);
  allow create, update: if papelEm(c, ['admin','medico','odonto','atendente','enfermeiro','tecnico_enf']);
  allow delete: if false;                       // só arquivar
}
match /clinicas/{c}/atendimentos/{a} {
  allow read:   if papelEm(c, ['admin']) ||
                   (papelEm(c, ['medico']) && resource.data.tipoRegistro == 'medico') ||
                   (papelEm(c, ['odonto']) && resource.data.tipoRegistro == 'odonto') ||
                   (papelEm(c, ['enfermeiro']) && resource.data.tipoRegistro in ['enfermagem','procedimento']);
  allow create: if papelEm(c, [request.resource.data.tipoRegistro == 'medico' ? 'medico' : 'odonto']) ...;  // detalhar
  allow update: if false;  allow delete: if false;   // retificação = novo documento
}
```

Cuidados técnicos:
- Cada `get()` em regra custa uma leitura e o limite é 10 `get()` por requisição: **papel e `ativo` num documento só** (como acima), ou levar `clinicaId` e `papel` em **custom claims** (`request.auth.token.clinicas[c]`), atualizados por Cloud Function ao mudar o vínculo. Claims são mais barato, mas só atualizam no próximo token (revogação não é instantânea): para desligar um profissional na hora, manter também a checagem `ativo` no documento.
- O Firestore **não filtra campos**: quem lê o documento lê tudo dele. Por isso dado clínico fica em coleção separada (`atendimentos`, `odontograma`), nunca dentro do documento do paciente ou da agenda.
- Cliente **não escreve** em `membros`, `acessos` nem em horário da agenda: só Cloud Functions (admin SDK). Convite de profissional por `invite_tokens` (já existe, ver `functions`) e criação do vínculo na Function.
- Teste das regras com o emulador (`@firebase/rules-unit-testing`): uma matriz de teste "papel × coleção × operação" gerada da tabela acima. **Nenhuma regra vai a produção sem esses testes.**
- Não mexer na regra curinga de `institutions`; a clínica fica em `clinicas`, isolada.

## 4. LGPD (orientação técnica, não parecer jurídico; a conferir com advogado)

Dado de saúde é **dado pessoal sensível** (LGPD art. 5º II e art. 11; Lei 13.709/2018, <https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2018/lei/l13709.htm>). Implicações para o projeto:

- **Quem é quem**: a clínica é a **controladora**; o app (João) é **operador**. Precisa de contrato/termo de uso e política de privacidade (já há uma thread aberta de política de privacidade/termos). A conferir.
- **Base legal**: tutela da saúde por profissional de saúde (art. 11, II, "f"); lembrete por WhatsApp/e-mail **precisa de consentimento registrado** (campo `consentimentoLembretes`). A conferir.
- **Minimização**: atendente sem dado clínico; mensagens de lembrete **sem diagnóstico** ("consulta dia X às Y", nunca o motivo clínico); `motivoCurto` da agenda é livre mas o treinamento deve dizer para não pôr diagnóstico.
- **Log de acesso** (`acessos`): cada abertura de prontuário grava quem/quando/qual paciente; só admin lê; Function escreve. Útil para responder incidente e pedido do titular.
- **Direitos do titular** (art. 18): exportar dados do paciente (já existe "Exportar dados" na aba Pacientes), corrigir, e **não apagar prontuário** dentro do prazo de guarda (conflito conhecido: guarda de 20 anos prevalece; a conferir).
- **Backups e exclusão**: política de retenção, backup criptografado do Firestore, e plano de resposta a incidente (comunicação à ANPD, a conferir).
- **Escopo regional**: região do Firestore e do Storage em `southamerica-east1` (São Paulo) é preferível; verificar a região atual do projeto antes (transferência internacional é ponto de atenção, a conferir).
- **Terceiros**: qualquer serviço externo que receba dado de paciente (WhatsApp API, e-mail, SMS, pagamento) exige **decisão do João e texto de privacidade** (regra já existente em `docs/privacidade-apis-publicas.md`). Resend (e-mail) já é usado nos Envios.
- **Autenticação forte**: e-mail+senha **com verificação de e-mail**, bloqueio por inatividade (a aba Pacientes já fecha após 10 min parado: replicar) e, para admin/médico, recomendar **2º fator** (Firebase Auth multifator, a verificar disponibilidade no plano).
- **Contas compartilhadas proibidas**: cada pessoa com login próprio (rastreabilidade).

## 5. Telas principais (por perfil)

1. **Agenda (todos)**: visão dia/semana por **sala** ou por **profissional** (filtro), cores por profissional, arrastar para remarcar (via Function), situação com 1 toque (chegou → em atendimento → atendido), bloqueios (almoço, manutenção). Lista do dia em tela estreita (celular da recepção).
2. **Recepção (atendente)**: busca de paciente (componente `PacienteLookup` existente), "+ Cadastrar paciente" (painel lateral existente), novo agendamento, fila de chegada, confirmação, lista de espera, impressão do comprovante de agendamento.
3. **Paciente (visão ampla)**: identificação, contatos, consentimentos, histórico de agendamentos; abas clínicas aparecem **só se o papel permitir** (esconder, não só desabilitar).
4. **Atendimento do médico**: reaproveita o módulo Prescrição com o paciente já carregado da agenda ("Atender" na agenda abre receita/atestado/exames); evolução simples, CID-10, anexos.
5. **Atendimento odontológico**: **odontograma** (SVG com 32 dentes permanentes + 20 decíduos, numeração FDI, 5 faces, legenda de situações: hígido, cárie, restaurado, ausente, implante, coroa, endodontia, etc.), plano de tratamento com procedimentos e orçamento (se cobrança entrar), evolução por dente/data. Receita/atestado odonto reaproveitam o módulo (escopo de substâncias a conferir com o CFO).
6. **Enfermagem**: sinais vitais (formulário rápido com validação de faixas), registro de procedimento (tipo, sala, material/lote, ordem de quem prescreveu, intercorrência), consulta de enfermagem (enfermeiro). Técnico: lista "a executar hoje" com a ordem vinculada.
7. **Salas**: cadastro (consultório, sala de procedimento, sala odontológica), equipamentos, bloqueios, mapa de ocupação do dia ("taxa de ocupação").
8. **Admin**: membros e papéis (convite por e-mail), registro profissional, salas, horários de funcionamento, consentimentos, **log de acessos**, exportação.
9. **Documentos e Envios**: aba Envios existente servindo à clínica (links seguros).
10. **Lembretes**: configuração de mensagem (sem dado clínico), janela de envio (ex.: 24 h antes), taxa de confirmação/falta.

## 6. Riscos

| Risco | Gravidade | Mitigação |
|---|---|---|
| Vazamento de prontuário por regra Firestore frouxa (a regra atual de `institutions` é curinga) | Alta | `clinicas` isolada; coleções clínicas separadas; testes de regra por papel no emulador; revisão antes de publicar |
| Conflito de horário (duplo agendamento) | Média | Agendar só por Function com transação |
| Fuso horário/horário de verão (Brasil não tem hoje, mas manter UTC + `fusoHorario` da clínica) | Média | Gravar Timestamp UTC, exibir no fuso da clínica; testes de borda (virada de dia) |
| Valor jurídico/regulatório do prontuário eletrônico (exige assinatura/certificação para ser "sem papel"; sistemas com SBIS-CFM) | Alta | A conferir: Resolução CFM 1.821/2007 (prontuário digital, NGS2 para dispensar papel) e Lei 13.787/2018. Começar **sem prometer** substituir o papel |
| SaMD (RDC 657/2022): software com função clínica pode ser dispositivo médico | Média | Agenda/cadastro são administrativos (baixo risco); evitar avisos/condutas automáticas no prontuário; já levantado na estratégia do projeto |
| Escopo muito grande para um desenvolvedor solo (~20 h/semana, orçamento limitado) | Alta | Etapas pequenas e **começar pelo que a recepção usa** (seção 8) |
| Custos Firebase: leituras da agenda por tela | Média | Consultas por intervalo e sala; `onSnapshot` só no dia visível; índices (`firestore.indexes.json`) |
| Cobrança/convênio (TISS/TUSS, glosa) é um produto inteiro | Alta | **Fora** da primeira versão, salvo decisão contrária |
| Bloqueio por conselho: registro profissional inválido/expirado | Baixa | Guardar número/UF/conselho; conferência manual do admin na entrada |
| Perda do dispositivo/sessão aberta na recepção | Média | Timeout de inatividade, logout, sem dado clínico na recepção |
| Responsabilidade por mensagem automática errada (paciente errado) | Média | Lembrete só após consentimento, prévia, sem dado clínico, log de envios |

## 7. Normas a conferir (fontes)

Todas **a conferir** com o conselho/jurídico; links são pontos de partida, não parecer.

- **LGPD**, Lei 13.709/2018: <https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2018/lei/l13709.htm>
- **Digitalização/guarda de prontuário**, Lei 13.787/2018 (guarda mínima de 20 anos): <https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2018/lei/l13787.htm>
- **CFM**: prontuário (Res. 1.638/2002), prontuário digital/SBIS (Res. 1.821/2007), documentos médicos eletrônicos (Res. 2.299/2021), telemedicina (Res. 2.314/2022): <https://portal.cfm.org.br/> (busca de resoluções)
- **CFO** (odontologia): prontuário e guarda (Res. 118/2012 e posteriores; Código de Ética Res. 118/2012 e atualizações): <https://website.cfo.org.br/> (conferir a resolução vigente de prontuário odontológico e o prazo de guarda)
- **COFEN**: Lei 7.498/1986 (exercício da enfermagem) <https://www.planalto.gov.br/ccivil_03/leis/l7498.htm>, Decreto 94.406/1987, Res. COFEN 358/2009 (SAE/processo de enfermagem), Res. 564/2017 (código de ética): <http://www.cofen.gov.br/>
- **ANVISA**: RDC 50/2002 (estrutura física de estabelecimentos de saúde), RDC 63/2011 (boas práticas), RDC 222/2018 (resíduos), RDC 15/2012 (processamento de produtos para saúde) e RDC 657/2022 (software como dispositivo médico): <https://www.gov.br/anvisa/pt-br>
- **Alvará/vigilância sanitária e CNES** do município (a clínica precisa; fora do app).
- **TISS/TUSS (ANS)**, se convênio entrar: <https://www.gov.br/ans/pt-br>

## 8. Etapas (cada uma vira um PR pequeno) e por onde começar

**Recomendação: começar pela Etapa 1 (clínica + membros + salas) e Etapa 2 (agenda)** porque entregam valor visível à recepção sem tocar em prontuário, onde está o maior risco. Prontuário só depois de decidir o escopo (pergunta 5).

0. **Decisões e termos** (sem código): respostas da seção 9; rascunho de política de privacidade/termos para clínica.
1. **Núcleo da clínica**: coleção `clinicas`, `membros`, convite por e-mail (Function), papel `admin`, tela Admin (membros, registro profissional). Regras + **testes de regra no emulador**.
2. **Salas**: cadastro de consultório/sala de procedimento/sala odontológica, bloqueios.
3. **Pacientes da clínica**: ficha compartilhada (reusa `pacientesMedico.js` e componentes), papéis identificação vs. clínico, busca por índice, log de acessos. Opcional: "importar meus pacientes do módulo solo" (cópia explícita, nunca automática).
4. **Agenda v1**: Function `agendar` com transação (sem sobreposição de sala/profissional), visão dia/semana por sala e por profissional, situações. Regra impede escrita direta de horário.
5. **Recepção**: lista de chegada, confirmação, lista de espera, impressão de comprovante.
6. **Atendimento médico**: botão "Atender" na agenda abre o módulo Prescrição com o paciente da clínica; documentos emitidos gravam referência em `documentos`.
7. **Enfermagem**: sinais vitais + registro de procedimento (enfermeiro e técnico, com ordem vinculada e supervisão).
8. **Odontologia**: odontograma + plano de tratamento + evolução (maior etapa; quebrar em 3 PRs: SVG/estado do odontograma; histórico por dente; plano e orçamento).
9. **Prontuário/evolução** (só se "prontuário completo"): `atendimentos`, retificação com histórico, anexos no Storage (regras de Storage por papel), guarda e exportação.
10. **Lembretes** (e-mail pelos Envios; WhatsApp só com decisão): consentimento, modelos sem dado clínico, taxa de falta.
11. **Relatórios**: ocupação de salas, faltas, atendimentos por profissional (sem dado clínico individual).
12. **Financeiro/convênio**: só se decidido; produto separado.
13. **Agendamento online pelo paciente**: só depois do núcleo estável (exige página pública, antiabuso, confirmação, LGPD reforçada).

Cada PR: docs em `docs/`, linha no `AGENTS.md`, testes (`node --test ...` e regras no emulador), hosting + regras publicados após o "sim" do João (fluxo habitual do projeto).

## 9. Perguntas para o João decidir

1. **Uma clínica ou várias unidades?** O modelo `clinicas/{id}` já permite várias; uma só simplifica telas e preço. Recomendo: uma por conta agora, mas com o `clinicaId` desde o início.
2. **Prontuário completo ou só agenda + receitas/documentos?** Prontuário completo (evolução, odontograma, guarda de 20 anos, retificação) é o que mais pesa em regra, risco e trabalho. Recomendo: agenda, pacientes, salas e documentos primeiro; prontuário na fase 2.
3. **Cobrança/convênio entra?** Particular puro (só valor da consulta) ou convênios (TISS)? Recomendo: fora da versão 1.
4. **Agendamento online pelo paciente e lembretes (WhatsApp/e-mail/SMS)?** Lembrete por e-mail dá para fazer já (Resend); WhatsApp oficial tem custo e termos de uso. Recomendo: lembrete por e-mail e link para WhatsApp manual; agendamento online depois.
5. **Odontologia desde o início ou depois?** O odontograma é um módulo grande. Recomendo: perfis e agenda valem para todos; odontograma na etapa 8.
6. **Quem usa de verdade?** Para quem é o primeiro cliente: a sua própria clínica ou clínicas de terceiros (aí entram contrato, preço, suporte e responsabilidade de operador de dados)? Isso muda a ordem.
7. **Um profissional pode ver o prontuário do outro** (ex.: médico vê o do dentista do mesmo paciente)? Padrão proposto: não, com interruptor por clínica e log.
8. **Técnico de enfermagem registra procedimento sozinho ou sempre com ordem/supervisão de enfermeiro ou médico?** Proposta: sempre com ordem vinculada (a conferir com COREN).

## 10. Decisões do João (08/12/2026)

1. **Uma clínica por conta** (modelo já tem `clinicaId`, sem tela de várias unidades).
2. **Sem prontuário completo**: ficam agenda, pacientes, salas, documentos (receita/atestado/exames), sinais vitais e registro de procedimento. Etapa 9 (`atendimentos`/evolução) **adiada**.
3. **Convênio/cobrança fora** por enquanto (etapa 12 adiada).
4. **Lembretes entram** (e-mail pelos Envios; WhatsApp só com mensagem pronta, sem API); **agendamento online pelo paciente não** (etapa 13 adiada).
5. **Odontologia depois** (etapa 8 adiada; perfil `odonto` existe, mas sem odontograma por ora).
6. **Primeiro uso na clínica do próprio João** (menos peso contratual de operador de dados; LGPD continua valendo).
7. **Prontuário entre profissionais**: seguir a proposta (cada um só o da própria especialidade; interruptor por clínica; log de acesso).
8. **Técnico de enfermagem**: não exige ordem/supervisão vinculada em cada registro; **basta estar habilitado** para o procedimento (ex.: ECG, coleta de sangue, aplicação de medicação, curativo). Implementação: o admin marca, no vínculo (`membros/{uid}.procedimentosHabilitados[]`), quais procedimentos cada profissional pode registrar; a tela só oferece esses e grava quem executou. **A conferir** com o COREN se medicação/procedimentos exigem prescrição ou protocolo da clínica (Lei 7.498/86); o app não bloqueia, mas guarda `executadoPor` e, quando houver, a prescrição de origem (campo opcional).

### Ordem final das etapas

1 núcleo da clínica e membros (com procedimentos habilitados) → 2 salas → 3 pacientes compartilhados + log de acessos → 4 agenda (Function com transação) → 5 recepção → 6 "Atender" abre o módulo Prescrição → 7 sinais vitais e procedimentos → 10 lembretes por e-mail (com consentimento) → 11 relatórios simples. Adiadas: 8, 9, 12, 13.

**Próximo passo:** abrir a Etapa 1 (núcleo da clínica) como PR rascunho, com testes das regras no emulador.

## 11. Etapa 1 entregue (núcleo da clínica, sem tela ainda)

- **Regras** (`firestore.rules`, bloco "CLÍNICA PARTICULAR"): `clinicas/{c}` lida só por membro ativo ou SuperAdmin; admin da clínica altera só `nome, cnpj, cnes, telefone, endereco, fusoHorario, config`; **ninguém cria/apaga clínica nem escreve em `membros` pelo cliente**. Nada mudou em `institutions`.
- **Vínculo**: `membros/{uid}` com `papeis` (lista; `admin` pode vir junto de UM papel clínico, ex.: dono que também é médico), `ativo`, `registro` (CRM/CRO/COREN + número + UF, exigido para médico/odonto/enfermeiro/técnico) e `procedimentosHabilitados[]` (catálogo em `functions/clinicaMembros.js`: ECG, coleta, medicação IM/EV/SC, curativo etc.).
- **Functions** (precisam de publicação): `criarClinica` (só SuperAdmin; o dono precisa já ter conta) e `gerenciarMembroClinica` (adicionar/atualizar/desativar/reativar; só admin da clínica ou SuperAdmin; nunca deixa a clínica sem admin ativo). Adicionar membro exige que a pessoa **já tenha conta** (convite por e-mail fica para depois).
- **Testes**: `node --test functions/clinicaMembros.test.js`; regras no emulador: `tests/firestore/clinica.rules.test.mjs` (mesmo modo de rodar de `medications.rules.test.mjs`, com `--test-force-exit`).
- **Ainda não existe**: tela de administração (equipe, registro profissional, procedimentos); papéis nas outras coleções (virão com salas, pacientes e agenda). Lista de procedimentos e registros profissionais: **a conferir**.
- **Para usar**: publicar regras + Functions, e o SuperAdmin chamar `criarClinica` (a tela entra na etapa 1b).

## 12. Marcação, agenda e fila de atendimento (lógica e decisões de 08/12/2026)

**Marcação**: pedido vai a uma Function com transação que confere (1) sala livre, (2) profissional livre, (3) expediente e bloqueios, (4) profissional habilitado ao tipo de sala/procedimento; só então grava com situação `agendado`. Remarcar/cancelar usam a mesma Function (histórico do horário antigo mantido). Cliente não grava horário direto.

**Situações**: `agendado → confirmado → chegou → em_atendimento → atendido`; saídas `faltou`, `cancelado`, `remarcado`. Cada mudança grava quem e quando. Atendente: marcar, confirmar, chegada, falta, remarcar, cancelar. Profissional: `em_atendimento` e `atendido`.

**Fila**: nasce no "chegou"; ordenada pela hora marcada, com tempo de espera; cada profissional chama o próximo da própria fila. Atraso: a atendente decide a ordem (o sistema só avisa). Prioridade (idoso, gestante etc.) é marca manual. Técnico/enfermeiro veem a fila de procedimentos do dia; médico só a dele; atendente vê tudo sem dado clínico.

**Decisões do João**:
1. Chamada por painel de TV: **depois**.
2. Duração padrão da consulta **20 min, configurável** (por clínica e por profissional: `config.duracaoPadraoMin` e `membros/{uid}.duracaoMin`).
3. **Entrada na fila sem marcação prévia** (encaixe/demanda espontânea): permitida. A atendente adiciona o paciente direto na fila; a Function cria um agendamento "sem horário" (`tipo: 'encaixe'`, `semHorario: true`, situação já `chegou`, hora de chegada = hora de entrada), que fica no fim da fila do profissional por ordem de chegada. Não ocupa sala até ser chamado; ao chamar, a Function confere sala e profissional livres. Aparece nos relatórios como encaixe.
## 13. Etapa 1b entregue (tela da equipe)

- Página `public/clinica.html` + `public/src/clinicaApp.js` (link "Clínica" no topo da Prescrição). Serviço `services/clinicaService.js` (lê `clinicas/{id}` e `membros`; grava só pelas Functions). Lógica em `utils/clinicaEquipe.js` (espelha `functions/clinicaMembros.js`; teste de paridade) e HTML em `ui/EquipeClinicaView.js`.
- Quem vê o quê: SuperAdmin sem clínica vê "Criar clínica" (nome + e-mail do administrador, que já precisa ter conta); administrador vê a equipe com Adicionar/Editar/Desativar/Reativar; os demais veem a equipe sem botões. Ninguém desativa a si mesmo pela tela; o servidor também impede ficar sem administrador.
- Formulário: papel (só administração, médico, dentista, enfermeiro, técnico, atendente), "também é administrador" (interruptor), registro (CRM/CRO/COREN + número + UF) só para quem exige, e procedimentos habilitados (lista de marcar) só para quem registra procedimento.
- As Functions passaram a gravar `user_profiles/{uid}.clinicaId` (atalho para a tela achar a clínica; quem manda é `membros`). **Publicar as Functions de novo** (`criarClinica`, `gerenciarMembroClinica`) e o hosting.
- Testes: `node --test public/src/utils/clinicaEquipe.test.mjs public/src/ui/EquipeClinicaView.test.mjs`. **Ainda sem teste de navegador** (e2e com Firebase simulado fica para depois); a tela precisa ser testada pelo João com login real.

## 14. Vários papéis por pessoa e formulário refeito (08/12/2026)

- Uma pessoa pode ter **vários papéis** ao mesmo tempo (ex.: administrador + médico + dentista). Os papéis são caixas de marcar (escolher itens de lista), não interruptores.
- **Um registro por conselho exigido**: médico → CRM, dentista → CRO, enfermeiro e técnico → COREN (um só COREN, mesmo com os dois papéis). Novo campo `registros: [{conselho, numero, uf}]`; o `registro` único antigo ainda é lido (e zerado ao salvar).
- Procedimentos habilitados valem se **qualquer** papel marcado registra procedimento.
- Formulário em seções (Quem é, Papéis, Registro profissional, Procedimentos), só mostra o que os papéis pedem; "Marcar todos/Limpar" nos procedimentos. Corrigido o interruptor que quebrava o layout (o CSS dos campos esticava a caixa).
- As regras do Firestore não mudaram (`papeis.hasAny`). **Publicar Functions + hosting.**

## 15. Etapa 2 entregue (salas)

- Coleção `clinicas/{c}/salas/{id}`: `nome` (único na clínica, sem diferenciar acento/caixa), `tipo` (consultório, sala de procedimento, sala odontológica, outra), `ativa`, `equipamentos[]` (lista sugerida + "Outros"), `observacao`. **Ninguém apaga sala**: desativa (`ativa=false`) e ela some da agenda, mantendo o histórico.
- Regras: toda a equipe ativa lê; só **admin** cria/edita, com validação dos campos (`salaValida`: nome 1–60, tipo da lista, `ativa` booleano, até 30 equipamentos, sem campos extras). Teste no emulador em `tests/firestore/clinica.rules.test.mjs`.
- Tela: card "Salas" em `clinica.html` abaixo da equipe (`ui/SalasClinicaView.js`, `utils/clinicaSalas.js`, funções de salas em `services/clinicaService.js`); lista paginada (10), adicionar/editar/desativar/reativar só para admin.
- **Bloqueios de horário** (manutenção, limpeza) ficam para a etapa da agenda, junto com os campos de data/hora.
- Publicar **hosting + regras** (não há Function nova).

## 16. Sala de exames (08/12/2026)

- Novo tipo de sala **"Sala de exames"** (`tipo: 'exames'`) com `modalidades[]`: os exames feitos naquela sala (ultrassonografia, endoscopia digestiva, colonoscopia, eletrocardiograma, ecocardiograma, teste ergométrico, Holter, MAPA, espirometria, EEG, ENMG, audiometria, colposcopia, nasofibrolaringoscopia, broncoscopia, cistoscopia, densitometria, mamografia, radiografia, tomografia, ressonância, capilaroscopia) mais "Outros exames" digitados. Sala de exames exige ao menos um exame; outros tipos de sala não guardam `modalidades`.
- **Objetivo (decisão do João): facilitar a confecção de laudo.** Este passo só cadastra o que cada sala realiza. O laudo em si (modelos por exame, texto estruturado, quem assina, guarda) é **outra etapa, ainda não planejada**; regras de conteúdo e responsabilidade do laudo (CFM/CFO, Lei 13.787/2018) ficam **a conferir**. Ideia para depois: ao atender na sala X, a agenda abre o laudo do exame daquela sala já com o paciente.
- Regras: `salaValida` aceita `modalidades` (lista de até 20). Publicar **hosting + regras**.

## 17. Etapa 3a entregue (pacientes da clínica e log de acessos)

- Coleção `clinicas/{c}/pacientes/{id}`: **só identificação e contato** (nome, nascimento, sexo, CPF, CNS, mãe, passaporte, endereço, telefones, e-mail, contato de recado, `arquivado`) + `buscaChaves` (índice de busca, o mesmo do módulo do médico) + `criadoPor/Em`, `atualizadoPor/Em`. **Peso, altura, alergias e comorbidades não são gravados aqui** (etapa 3b: ficam em subcoleção lida só por Function que registra o acesso). `temAlergia` (só um aviso sim/não) já existe nas regras para a recepção ver o alerta sem ver o dado; só perfis clínicos o alteram.
- Regras (`pacienteValido`): toda a equipe ativa lê; cria/edita quem é membro ativo, com lista fechada de campos, `atualizadoPor == quem está gravando` e `criadoPor` imutável; **ninguém apaga** (arquiva). Atendente não mexe em `temAlergia`.
- **Log de acessos** `clinicas/{c}/acessos/{id}`: só o servidor escreve, só o **administrador** lê. Linha = quem, ação (`criou`, `editou`, `arquivou`, `reativou`, `abriu`), paciente (id e nome) e quando; **nunca o conteúdo**. Gravações são registradas pelo gatilho `registrarGravacaoPacienteClinica` (não dá para burlar pelo cliente); a abertura da ficha pela Function `registrarAberturaPacienteClinica` (`functions/clinicaAcessos.js`).
- **Limitação honesta:** a leitura da identificação é direta no Firestore, então o log de "abriu a ficha" depende de o app chamar a Function (auditoria do fluxo, não barreira). Para dado clínico (3b) a leitura será só pela Function, aí o log passa a ser obrigatório.
- Tela (`clinica.html`): card **Pacientes** (busca por nome 3 letras / CPF-CNS 6 números / nascimento, só mostra a lista depois do Enter; resultado paginado com nome, idade e sexo; "+ Cadastrar paciente" com aviso de repetido; ficha com Editar e Arquivar/Reativar) e card **Acessos recentes** (só admin, paginado). `ui/PacientesClinicaView.js`; `ui/PainelPaciente.js` ganhou `inicial`, `titulo`, `textoSalvar` e `clinico:false` (esconde peso/altura/alergias). Na edição, campos que o painel não mostra (ex.: passaporte) são preservados.
- Testes: `node --test public/src/ui/PacientesClinicaView.test.mjs functions/clinicaAcessos.test.js` e regras no emulador (`tests/firestore/clinica.rules.test.mjs`, 9 testes). **Publicar hosting + regras + Functions** `registrarGravacaoPacienteClinica` e `registrarAberturaPacienteClinica`. LGPD: orientação técnica, não parecer jurídico; prazos de guarda e base legal **a conferir**.

## 18. Etapa 3b entregue (dados clínicos: alergias e medidas)

- Documento `clinicas/{c}/pacientes/{p}/clinico/dados` com `alergias[]` (substância, situação ativa/latente/resolvida) e `medidas[]` (data, peso kg, altura cm; mais recente primeiro). **As regras negam leitura e escrita pelo cliente**: só as Functions `lerDadosClinicosPaciente` e `salvarDadosClinicosPaciente` (`functions/clinicaClinico.js`) acessam.
- Quem pode: **ler** médico, dentista, enfermeiro e técnico; **gravar** médico, dentista e enfermeiro (técnico só lê; atendente e quem é só administrador não têm acesso). Papéis conferidos no servidor, em `membros`, a cada chamada (espelhados em `ui/DadosClinicosView.js`).
- **Log obrigatório:** a leitura grava `abriu_clinico` antes de devolver os dados; a gravação grava `editou_clinico`. Sem conteúdo no log.
- Ao gravar, a Function atualiza `temAlergia` (sim/não) no cadastro, para a recepção ver o alerta sem ver a substância; esse ajuste não gera linha duplicada no log (`acaoDaGravacao` ignora mudança só de `temAlergia`).
- Tela: botão "Dados clínicos" na ficha (só para quem pode ler); alergias editáveis em linhas; medidas: histórico paginado (10) e campos para acrescentar uma nova (nada é apagado). Limites: 50 alergias, 300 medidas; peso 0,2–500 kg, altura 20–260 cm.
- Fora desta etapa: comorbidades, uso contínuo, curvas de crescimento ligadas ao histórico. Prazos de guarda e base legal **a conferir** (orientação técnica, não parecer jurídico).
- Testes: `node --test public/src/ui/DadosClinicosView.test.mjs functions/clinicaClinico.test.js functions/clinicaAcessos.test.js` + emulador (10 testes). Publicar **hosting + regras + Functions** `lerDadosClinicosPaciente`, `salvarDadosClinicosPaciente` e `registrarGravacaoPacienteClinica` (mudou).

## 19. Etapa 4 entregue (agenda e fila)

- Coleção `clinicas/{c}/agendamentos/{id}`: paciente (id e nome), profissional, sala (opcional), `tipo` (consulta, procedimento, exame, encaixe), `dia` 'AAAA-MM-DD' + `inicioMin` (minutos desde 00:00, hora local da clínica, sem conta de fuso) + `duracaoMin`, `situacao`, histórico `situacoes[]` (quem e quando), `prioridade`, `chegouMs`, `observacao`. **Equipe lê; ninguém grava pelo cliente** (regras + teste no emulador).
- Functions (com transação): `marcarAgendamentoClinica` (só recepção/administrador; confere profissional ativo e habilitado ao tipo, paciente ativo, sala ativa e **conflito de profissional e de sala** no dia; `remarcarDe` marca o antigo como `remarcado` na mesma transação; `tipo: 'encaixe'` entra direto na fila de hoje, sem hora e sem ocupar sala) e `mudarSituacaoAgendamentoClinica` (transições da seção 12; recepção: confirmar, chegou, faltou, cancelar, prioridade; profissional do horário ou administrador: chamar e finalizar; ao chamar, confere que o profissional não está em outro atendimento e que a sala está livre). Lógica pura em `functions/clinicaAgenda.js`; espelho do cliente `utils/clinicaAgenda.js` (teste de paridade, inclusive das permissões).
- Duração: pedido > `membros/{uid}.duracaoMin` > `config.duracaoPadraoMin` da clínica > **20 min**. Habilitação: consulta/encaixe só médico ou dentista; procedimento/exame também técnico ou enfermeiro **com procedimento habilitado**.
- Fila: quem está em `chegou`; ordem = prioridade manual, depois marcados pela hora marcada, depois encaixes por ordem de chegada; mostra a espera em minutos. Médico/enfermeiro veem só a própria agenda; recepção e administrador veem tudo.
- Tela (`clinica.html`, primeiro cartão): navegação por dia, "+ Marcar horário", "+ Colocar na fila (sem marcação)", fila de espera, horários do dia (10 por página), botões só do que cada papel pode fazer, atualização automática a cada 30 s. `ui/AgendaClinicaView.js`; telas conferidas por captura de imagem.
- **Ainda não feito (honesto):** expediente semanal e bloqueios de horário das salas/profissionais (a Function ainda não recusa horário fora do expediente); telas para configurar a duração padrão da clínica e de cada profissional (o servidor já lê os campos); lembretes por e-mail/WhatsApp; painel de TV; relatórios (faltas, tempo de espera, encaixes).
- Testes: `node --test public/src/utils/clinicaAgenda.test.mjs public/src/ui/AgendaClinicaView.test.mjs functions/clinicaAgenda.test.js` + emulador (11). **Publicar hosting + regras + Functions** `marcarAgendamentoClinica` e `mudarSituacaoAgendamentoClinica`. Sem teste com login real.

## 20. Expediente, duração padrão e bloqueios de horário (etapa 4b)

- **Duração padrão:** `clinicas/{c}.config.duracaoPadraoMin` (5–480) e, por profissional, `membros/{uid}.duracaoMin` (campo novo no formulário da Equipe, validado nos dois lados). Ordem: pedido da marcação > profissional > clínica > 20 min.
- **Expediente semanal:** `config.expediente = { '0'..'6': [{ ini, fim }] }` em minutos (0 = domingo; até 3 períodos por dia; o formulário mostra 2; Firestore não aceita lista dentro de lista, por isso `{ini, fim}`). **Sem expediente definido, a agenda aceita qualquer horário.** Com expediente, o atendimento tem de caber inteiro num período; dia sem período = fechado. Encaixe (sem hora) não passa por essa checagem.
- **Bloqueios:** `clinicas/{c}/bloqueios/{id}` (`dia`, `inicioMin`, `fimMin`, `alvo` = clínica toda, sala ou profissional, `alvoId`, `motivo`, `ativo`). Equipe lê; só **admin** grava (regra `bloqueioValido`); **nunca apaga**, desativa. `marcarAgendamentoClinica` recusa horário fora do expediente ou bloqueado, com mensagem clara. Regra `configClinicaValida` limita `config` a essas duas chaves.
- Telas (`clinica.html`): cartão "Expediente e duração" (formulário com 2 períodos por dia, "Repetir segunda-feira de terça a sexta", "Limpar tudo") e cartão "Bloqueios de horário" (lista paginada, dia inteiro ou faixa, motivo, desativar/reativar). A agenda mostra o aviso "Bloqueado neste dia". Botões da agenda com ícone: "📞 Confirmar horário" (contato antes do dia) e "✅ Confirmar presença" (chegada, entra na fila), a pedido do João.
- Limites: o bloqueio de profissional/sala vale só para **novas** marcações; horários já marcados no período não são cancelados (a recepção remarca). Feriados não são automáticos (cadastrar como bloqueio da clínica toda).
- Testes: `node --test public/src/utils/clinicaExpediente.test.mjs public/src/ui/ExpedienteClinicaView.test.mjs functions/clinicaAgenda.test.js` + emulador (13). Publicar **hosting + regras + Functions** `marcarAgendamentoClinica` e `gerenciarMembroClinica`.

## 21. Lembretes de atendimento (etapa 4c)

- Botão **"✉ Lembrar"** na agenda (só recepção/administrador, só horário `agendado` ou `confirmado`). A recepção vê o texto, confere e escolhe: **e-mail** (enviado pelo servidor via Resend, remetente `noreply@mail.regexmed.com.br`) ou **WhatsApp** (abre o `wa.me` com a mensagem pronta; sem anexo; o envio é só registrado). Contato mascarado na confirmação ("m***@dominio", "(85) *****-1234").
- **Conteúdo mínimo (LGPD):** clínica, primeiro nome, dia da semana, data, hora e profissional. **Nunca** tipo de atendimento, exame, motivo ou dado clínico. Texto do e-mail e do WhatsApp iguais (teste de paridade).
- Function `enviarLembreteAgendamentoClinica` (`functions/clinicaLembrete.js`): confere papel, situação e que não houve lembrete nos últimos 10 min; e-mail precisa ser válido no cadastro do paciente; grava em `agendamentos/{id}.lembretes[]` só `{canal, uid, emMs}` (**nunca o contato**); a agenda mostra "Lembrete: E-mail em 09/12 às 14:05".
- **Manual por decisão do João** (lembretes sim, mas sem envio automático por enquanto). Envio automático (véspera do atendimento) exigiria consentimento registrado do paciente e agendador; **fica para depois**. Consentimento para contato: a recepção confirma o contato antes de enviar; registro formal de consentimento **a conferir** (orientação técnica, não parecer jurídico).
- Testes: `node --test public/src/utils/clinicaLembrete.test.mjs functions/clinicaLembrete.test.js public/src/ui/AgendaClinicaView.test.mjs`. Publicar **hosting + Function** `enviarLembreteAgendamentoClinica` (usa o segredo `RESEND_API_KEY`, como o envio de documentos). Este PR inclui o da etapa 4b (#326) por ter sido empilhado.

## 22. Layout da página da clínica (abas e cabeçalho)

- A página era uma coluna longa de cartões. Agora tem **cabeçalho fixo** (logotipo, nome da clínica, seus papéis, Prescrição, Sair) e **abas por assunto**: Agenda (com selo de quantas pessoas estão na fila), Pacientes, Equipe, Salas, Horários (expediente e bloqueios) e Acessos (log; só administrador). Só a aba aberta é desenhada; a escolha fica na URL (`#pacientes`), então recarregar volta para a mesma aba.
- Acessibilidade e celular: abas com `role="tablist"`, setas ← → trocam de aba, abas rolam na horizontal no celular, botões do cabeçalho não quebram de linha, nome do usuário some em tela estreita. A atualização automática da fila (30 s) só roda na aba Agenda.
- `ui/AbasClinicaView.js` (teste `node --test public/src/ui/AbasClinicaView.test.mjs`); CSS em `public/clinica.html` (`.cl-fixo`, `.ab-*`). Nenhuma regra, Function ou dado mudou: **só hosting**.
- Ideias futuras (não feitas): atalho "Marcar horário" no cabeçalho, agenda em grade por profissional (semana), modo escuro, tela de impressão da agenda do dia.

## 23. Atendimento por perfil e por sala (pedido do João, 08/12/2026)
- **Perfil de visualização:** quem tem mais de um papel profissional (médico, dentista, enfermeiro, técnico) escolhe e alterna o perfil na aba **Atendimento** (botões no topo; a escolha fica guardada no navegador). Quem tem um só vê o perfil fixo. Recepção e administrador sem papel profissional não veem a aba.
- **Salas vinculadas:** o administrador marca, na aba Equipe, as salas em que a pessoa atende (`membros/{uid}.salasIds`, gravado só pela Function `gerenciarMembroClinica`). Cada perfil usa só os tipos de sala dele (médico: consultório, procedimento, exames, outra; dentista: odontológica, outra; enfermagem: procedimento, exames, outra).
- **Fila do perfil:** quem já chegou e é meu paciente OU está em uma sala vinculada a mim, só dos tipos que o perfil atende (mesma regra da marcação: consulta só médico/dentista; técnico/enfermeiro só procedimento/exame e só se habilitado). Botões "Chamar" e "Chamar próximo".
- **Regra nova no servidor:** quem atende na sala do agendamento pode chamar o paciente de outro profissional (só a ação "Chamar"; o atendimento passa a ser dele e fica no histórico `situacoes`). Finalizar continua sendo de quem está atendendo (ou admin). Grava também `chamadoMs` (hora da chamada).
- **Página do atendimento em curso (por tipo):** consulta, consulta odontológica, procedimento e exame, com ficha, "Alergias e medidas" (para quem pode ler) e "Finalizar atendimento". **Ainda não existe:** registro do procedimento, laudo do exame e odontograma (as páginas avisam isso). Dados clínicos continuam só pela Function com log.
- Publicar: hosting + `functions:gerenciarMembroClinica,mudarSituacaoAgendamentoClinica` (as regras do Firestore não mudaram).
- Pendência: ninguém testou com login real; as páginas por tipo são o esqueleto onde entrarão procedimento, laudo e odontograma.

## 24. Sala escolhida na hora, conforme a lotação (pedido do João, 09/12/2026)
- A sala de atendimento depende da lotação do dia: o vínculo em `salasIds` (seção 23) só diz **onde a pessoa costuma atender**; na hora de **Chamar**, abre a janela "Em qual sala vai atender agora?" com as salas livres e as em uso (com o nome de quem está lá). Vem sugerida a sala marcada, se estiver livre; senão a primeira livre das salas da pessoa. Dá para escolher qualquer sala ativa livre (inclusive de fora do vínculo) ou "Sem sala definida".
- **Trocar de sala** durante o atendimento (botão no cartão do atendimento em curso): só quem atende ou o administrador; a sala nova precisa estar livre; fica no histórico `situacoes` (`trocouSala`).
- Servidor (`mudarSituacaoAgendamentoClinica`): confere que a sala existe e está ativa, e continua barrando sala em uso (na transação). Lógica: `opcoesSalaChamada` e `ocupacaoSalas` em `utils/clinicaAtendimento.js`. O painel da aba Atendimento mostra "livre"/"ocupada · paciente" em cada sala.
- Publicar: hosting + `functions:mudarSituacaoAgendamentoClinica`.

## 25. Marcação por especialidade e depois o profissional habilitado (pedido do João, 09/12/2026)
- Na marcação (horário ou encaixe) a ordem é: **tipo → especialidade → profissional habilitado**. A lista de especialidades traz só as de quem está habilitado para o tipo escolhido (consulta: médico/dentista; procedimento/exame: também enfermagem habilitada), com o número de profissionais; "Sem especialidade definida" aparece se houver profissional habilitado sem especialidade cadastrada. O profissional só pode ser escolhido depois da especialidade, e aparece com o registro (ex.: CRM 12345).
- **Cadastro:** na aba Equipe a pessoa tem uma lista de `especialidades` (campo de texto separado por vírgula; sem repetição, ignora acento e maiúscula, até 10). O campo antigo `especialidade` continua sendo gravado (a primeira) e lido quando só ele existe.
- **Servidor:** `marcarAgendamentoClinica` recebe `especialidade` (opcional) e recusa se o profissional não a atende (`temEspecialidade`, espelhada em `utils/clinicaAgenda.js` com teste de paridade); a especialidade fica gravada no agendamento e aparece nos cartões da agenda. A regra de habilitação por tipo não mudou.
- Publicar: hosting + `functions:gerenciarMembroClinica,marcarAgendamentoClinica`.

## 30. Agenda em grade semanal (10/12/2026)
- Na aba Agenda, botões **Dia | Semana**. A semana vai de segunda a domingo, com horas na lateral (faixa 7h–19h, ampliada para caber o expediente e qualquer atendimento fora dele), atendimentos como blocos na posição e na altura reais, **cor da barra lateral = situação**, atendimentos simultâneos lado a lado, o dia de hoje destacado e "N encaixes" no cabeçalho do dia. Cancelados e remarcados não aparecem na grade (continuam na lista do dia).
- Clicar no cabeçalho do dia abre a visão **Dia** (lista com todas as ações). ‹ › andam de semana em semana. Recepção e administrador filtram por profissional; quem é só profissional vê só a própria agenda. No celular a grade rola na horizontal (a página não estoura).
- `utils/clinicaSemana.js` (`diasDaSemana`, `faixaDeHoras`, `distribuirFaixas`), `ui/AgendaSemanaView.js`; usa `listarAgendamentosPeriodo` (um filtro só, sem índice novo); teste `node --test public/src/utils/clinicaSemana.test.mjs`. Só hosting. Limite: a grade é para consultar; marcar, remarcar e mudar situação continuam na visão Dia.
## 29. Relatórios de gestão (10/12/2026)
- Aba **Relatórios** (só administrador): período de 7, 30 ou 90 dias; indicadores de **atendimentos, atendidos, taxa de falta** (faltas ÷ atendidos+faltas, alerta a partir de 20%), **cancelados, encaixes** (e % do total) e **espera média** (mediana e % acima de 30 min); gráfico de atendimentos por dia; tabelas por profissional, especialidade e tipo (total, atendidos, faltas e espera média; 10 por página). Remarcados não contam em duplicidade.
- **LGPD:** só números agregados, nenhum nome de paciente na tela. Espera = da confirmação da presença (`chegouMs`) até ser chamado (`chamadoMs`, gravado desde a aba Atendimento); atendimentos antigos sem os dois horários ficam fora da espera.
- `utils/relatorioClinica.js` (`resumoPeriodo`), `ui/RelatorioClinicaView.js`, `listarAgendamentosPeriodo` (um filtro só em `dia`, sem índice novo); teste `node --test public/src/utils/relatorioClinica.test.mjs`. Só hosting.
## 27. Imprimir a agenda do dia (10/12/2026)
- Botão **🖨 Imprimir dia** na aba Agenda: gera uma folha A4 com horários marcados e encaixes (horário, paciente, tipo e especialidade, profissional, sala, situação), cancelados riscados, e rodapé com quem emitiu e quando. Quem é só profissional imprime só a própria agenda; recepção e administrador imprimem tudo.
- LGPD: **não** imprime a observação livre (pode ter dado clínico) nem contato do paciente; o rodapé avisa que o papel tem nomes de pacientes. Impressão por iframe escondido (sem janela nova, sem bloqueio de pop-up). `utils/agendaImpressao.js` + teste `node --test public/src/utils/agendaImpressao.test.mjs`. Só hosting.
## 28. Painel de TV da sala de espera (10/12/2026)
- Página `painel-clinica.html` (link na aba Agenda para recepção/admin): em tela cheia mostra **Chamando** (nome + sala; destaque piscando por 1 minuto e sinal sonoro quando alguém é chamado) e **Próximos** (fila na ordem real, com "prioridade"), relógio e nome da clínica. Atualiza a cada 10 s. Só lê; entra com uma conta da equipe (ex.: recepção) deixada aberta na TV.
- **LGPD:** só **primeiro nome + inicial do último sobrenome** (ex.: "Paulo L."), sala e posição; nunca CPF, contato, tipo de atendimento, especialidade, alergia ou motivo. Som precisa ser ligado uma vez com um toque (regra dos navegadores). Mostra a fila de **hoje**; a regra do Firestore já limita a leitura a membros.
- `utils/painelClinica.js` (`nomeNoPainel`, `dadosPainel`), `ui/PainelClinicaView.js`, `painelClinicaApp.js`; teste `node --test public/src/utils/painelClinica.test.mjs`. Só hosting.
- Limite: a TV depende de uma sessão logada; se a conta sair, o painel volta à tela de login.
## 26. Painel "Salas agora" na agenda (09/12/2026)
- No dia de hoje, a aba Agenda mostra cada sala ativa como **livre** (verde) ou **ocupada** (âmbar, com paciente e profissional), com o contador "N livres de M". Serve à recepção e ao administrador para decidir onde encaixar o próximo; usa todos os atendimentos do dia (não só os do profissional logado). Só hosting; atualiza junto com a agenda (a cada 30 s). `htmlSalasAgora` em `ui/AgendaClinicaView.js`.

## 31. Recibo e caixa simples (etapa 5, pedido do João, 13/12/2026)
Escolhido por João entre laudo, procedimento, recibo e lembrete. **Escopo desta etapa:** emitir recibo, cancelar (nunca apagar), caixa do dia/7/30 dias, imprimir recibo e imprimir o caixa. **Fora (a decidir depois):** saídas/despesas, convênio e TISS, nota fiscal, fechamento com conferência do dinheiro, ligação direta com o card da agenda.
- **Quem:** só `admin` e `atendente` emitem e leem (aba **Caixa**, `ui/CaixaClinicaView.js`). Só o admin cancela. Médico e demais papéis não veem valores; superadmin sem vínculo com a clínica também não (a regra exige o vínculo).
- **Dados:** `clinicas/{c}/recibos/{id}` com valor em **centavos inteiros**, forma (dinheiro, pix, cartão de crédito/débito, transferência, outra), nome do paciente, descrição curta do serviço, profissional opcional, pagador opcional (nome + CPF, para quando outra pessoa paga), `numero`, `dia`, `situacao` (`emitido` ou `cancelado`, com `motivoCancelamento`, `canceladoPor`, `canceladoEm`). **Nenhum dado clínico** (o formulário avisa para não escrever diagnóstico).
- **Numeração:** contador `clinicas/{c}/financeiro/contador` (`recibos`), que sobe de 1 em 1 **na mesma transação** que grava o recibo (`emitirRecibo`, `runTransaction`). A regra confere `numero == contador depois da gravação` (`getAfter`) e que o contador só sobe 1: dois recibos nunca saem com o mesmo número e não se pula número. Não depende de Cloud Function (por isso funciona mesmo com o faturamento do Google Cloud pendente).
- **Imutável:** recibo não se edita nem se apaga (regras). Erro = cancelar (fica no caixa, riscado, fora do total) e emitir outro.
- **Caixa:** `resumoCaixa` (total, quantidade, valor médio, por forma, por profissional só para admin; cancelados à parte). Consulta por um campo (`dia`), sem índice novo.
- **Impressão:** `htmlReciboImpressao` (valor, valor por extenso, quem pagou, forma, data; "não substitui nota fiscal") e `htmlCaixaImpressao` (uso interno, tem nomes). Mesmo `imprimirHtml` da agenda.
- **A conferir (contador/advogado):** recibo simples como comprovante para o paciente declarar despesa médica; emissão de nota fiscal (NFS-e) pelo município; tratamento de CPF do pagador (LGPD: só quando informado, nunca obrigatório).
- **Testes:** `node --test public/src/utils/clinicaFinanceiro.test.mjs public/src/ui/CaixaClinicaView.test.mjs public/src/ui/AbasClinicaView.test.mjs`; regras no emulador: `tests/firestore/clinica.rules.test.mjs` (teste "caixa", rodado com o emulador Firestore local e passou). **Publicar:** hosting + regras (`hosting,firestore:rules`); sem Functions novas.

### 31.1 Registro fiscal simples e CSV para o contador (F1, decisão do João em 13/12/2026)
Plano completo de pagamentos e fiscal: ver "Plano: integração financeira e pagamentos" (arquivo da pasta do projeto `financeiro/plano-integracao-financeira.md`). **Decisão:** pagamento só manual (Pix na chave da clínica e maquininha); sem gateway, sem webhook, sem Function. O sistema **não emite nota fiscal**.
- `notaFiscal` (opcional, 1 a 30 caracteres: letras, números, `. / - _` e espaço) pode ser informado ao emitir o recibo ou **anotado depois, uma única vez** (botão "+ Nº da nota"; regra: admin/atendente, recibo `emitido`, só esse campo, só se ainda não existe). Recibo continua imutável no resto.
- Botão "Baixar CSV (contador)" (`csvCaixa` em `utils/clinicaFinanceiro.js`): `;` como separador, vírgula decimal, UTF-8 com BOM, cancelados marcados, texto que começa com `=+-@` ganha `'` (anti-fórmula). **Sem CPF.** Leva nome do paciente: enviar só ao contador, por canal seguro (LGPD).
- **A conferir com contador:** enquadramento (autônomo/MEI/ME/PJ), obrigatoriedade e prazo da NFS-e nacional (Resolução CGSN 191/2026), onde emitir.
- Publicar: hosting + regras. Testes: `node --test public/src/utils/clinicaFinanceiro.test.mjs`; regras: teste "caixa" em `tests/firestore/clinica.rules.test.mjs` (emulador).

### 31.2 Despesas e resultado do período (F1b, pedido do João em 13/12/2026)
- Coleção `clinicas/{c}/despesas` (**só administrador** lê, lança e cancela; atendente não vê despesas nem resultado): `dia`, `valorCentavos`, `categoria` (aluguel, salários/repasses, materiais, impostos/taxas, serviços, equipamentos, marketing, outros), `descricao` (≤120), `situacao` (`lancada`/`cancelada`, cancelar exige motivo; nunca apaga). Regra `despesaValida`. Sem contador, sem Function.
- Aba Caixa (admin): KPIs "despesas" e "resultado" (recebido − despesas, em alerta se negativo), despesas por categoria, lista paginada, "+ Lançar despesa", cancelar, "Baixar CSV das despesas". `resumoDespesas`, `csvDespesas`, `validarDespesa` em `utils/clinicaFinanceiro.js`.
- "Resultado" é só diferença de caixa (recebido − despesas): **não é lucro contábil nem base de imposto** (a conferir com contador). Salário/repasse lançado como despesa contém dado pessoal de funcionário: só administrador.
- Publicar: hosting + `firestore:rules`. Testes: `node --test public/src/utils/clinicaFinanceiro.test.mjs public/src/ui/CaixaClinicaView.test.mjs`; regras: teste "despesas" em `tests/firestore/clinica.rules.test.mjs` (emulador).

