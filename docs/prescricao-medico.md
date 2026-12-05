# Módulo Prescrição (médico, sem vínculo de unidade)

Página própria: `public/prescricao.html` (código em `public/src/prescricaoApp.js`). Card **Prescrição** no portal inicial (`PORTAL_CONFIG.PRESCRIPTION` em `public/src/main.js`). Depois do login, o app vai direto para `prescricao.html`.

## O que o médico faz
- **Nova receita**: abre a mesma tela de receita do app, sem unidade, sem atendimento e sem prontuário.
- **Meus locais de atendimento**: o médico que trabalha em vários lugares cadastra nome, endereço, cidade/UF, CNES (opcional), telefones e logos. O local escolhido vira o cabeçalho da receita. O último usado fica lembrado neste navegador. Campos obrigatórios: nome, endereço e contato 1.
- **Meu cadastro**: nome, conselho (CRM etc.), UF, CPF (opcional), e-mail e telefone próprio. **E-mail e telefone próprio nunca vão para a receita** (`dadosParaReceita` em `public/src/utils/locaisMedico.js` só entrega nome, conselho, UF, CPF e sigla do conselho).

## Imagens do cabeçalho por local
- Cada local de atendimento aceita **até 2 imagens**: uma no canto esquerdo e outra no direito do cabeçalho da receita (logotipo, brasão...). Em Locais → Editar → "Imagens do cabeçalho": Escolher / Remover. Cada local tem as suas, então quem atende em vários lugares troca o cabeçalho inteiro ao trocar o local.
- PNG, JPEG ou WEBP, até 5 MB; o navegador reduz para no máximo 480 px (PNG continua PNG, com transparência) antes de enviar. Lógica em `public/src/utils/imagemLogo.js`.
- Ficam no Storage em `medicos/{uid}/locais/{localId}/{esquerda|direita}_{hora}.{png|jpg}`; trocar ou remover apaga o arquivo antigo; excluir o local apaga as imagens. `storage.rules`: só o próprio médico grava (imagem, menos de 2 MB); leitura aberta, porque a receita impressa abre a imagem pelo link. **Precisa publicar as regras do Storage** (alvo `storage`).
- Na receita, o canto esquerdo vira `logo2_url` e o direito `logo1_url` do `config` (os mesmos campos que a receita da unidade já usa).

## Aba Pacientes (cadastro, busca e histórico)
- A página tem 4 abas: **Receita**, **Pacientes**, **Locais**, **Meu cadastro**.
- **Pacientes**: busca por nome (sem acento, qualquer ordem) ou por CPF/CNS/telefone (a partir de 3 dígitos). Cadastro: nome (obrigatório), nascimento, sexo, CPF (conferido), CNS (15 dígitos), peso, altura, alergias, endereço, telefone. Só o médico dono vê.
- **Nova receita para este paciente** abre a receita já com os dados dele. Peso, altura e alergias digitados na receita voltam para o cadastro do paciente ao imprimir/copiar.
- **Histórico**: cada receita **impressa** vira um registro (data, ação, tipo, local, itens e o texto de prontuário). **"Copiar texto" não grava nada no histórico** (desde 28/10/2026), nem cadastra paciente avulso; só imprimir faz isso. Reimprimir a mesma receita atualiza o mesmo registro (id = id da receita + ação). Aparece no paciente e em "Últimas receitas" (aba Receita). Receita sem paciente cadastrado também entra em "Últimas receitas".
- **Campo Nome é de busca**: ao digitar 2 letras ou mais na receita, aparecem os pacientes cadastrados (nome, idade, sexo, CPF). Escolher um preenche sexo, CPF, peso, altura, alergias, endereço e idade e liga a receita a ele. Se mudar o nome depois, o vínculo se desfaz e os dados do paciente anterior são limpos.
- **Paciente avulso**: na aba Receita (ou em qualquer receita) dá para digitar só um nome, sem cadastro. Ao imprimir ou copiar, o sistema pergunta uma vez por receita se quer cadastrar esse paciente **só com o nome**; os dados se completam depois na aba Pacientes. Se já existe paciente com o mesmo nome, não pergunta (evita duplicar nem ligar a homônimo). As exigências da receita (CPF para controlados etc.) continuam as mesmas, cadastrado ou não.
- **Arquivar** (novembro/2026): o paciente some da busca e das sugestões, mas receitas, atestados e exames ficam. "Mostrar arquivados" na aba Pacientes os traz de volta; lá há **Reativar** e **Excluir de vez** (só para arquivado; apaga o histórico dele).
- Lógica testável em `public/src/utils/pacientesMedico.js` (+ `.test.mjs`); gravação em `medicoSoloService.js`; teste de navegador com Firebase simulado em `tests/browser/prescricaoMedico.e2e.mjs`.
- Ainda não existe: repetir/duplicar uma receita antiga dentro da tela (hoje dá para copiar o texto), nem importar pacientes de outra lista.

## Modelos de receita pessoais (do usuário, em qualquer módulo)
- Os modelos **pessoais** agora pertencem ao usuário: ficam em `user_profiles/{uid}/modelos_receita` e aparecem no hospital/clínica **e** no módulo Prescrição. Modelos "Clínica" continuam da unidade e "Sistema" são globais (ambos só no módulo da unidade, e o Sistema também aqui).
- Antes, o "pessoal" do hospital/clínica era gravado em `institutions/{unidade}/user_templates`, ou seja, na verdade era compartilhado por quem estava na unidade, e o médico solo não conseguia ler. Esses modelos antigos continuam aparecendo no hospital/clínica; para levá-los ao seu perfil: **Gerenciar protocolos → Exportar meus modelos** e depois **Importar**.
- **Exportar/Importar** (Gerenciar protocolos, nos dois módulos): o arquivo `.json` leva só os modelos pessoais. Importar grava como pessoal; nome repetido ganha "(2)", nunca sobrescreve; arquivo que não é do sistema é recusado. Lógica e testes em `public/src/utils/modelosReceita.js`.
- Salvar modelo no módulo Prescrição só oferece o escopo "Pessoal" (não há unidade).

## Onde ficam os dados
- `user_profiles/{uid}.profissional` (com `prescricao_solo: true`).
- `user_profiles/{uid}/locais_atendimento/{id}`, `.../pacientes/{id}`, `.../receitas_emitidas/{id}` e `.../modelos_receita/{id}`. Regras em `firestore.rules`: só o dono lê e grava. **Precisa publicar as regras** (`firestore`) além do hosting.

## Como funciona por dentro
- `localParaConfig` transforma o local em `config` com `semPadroes: true`: o cabeçalho não inventa "Prefeitura", "Secretaria" nem "Unidade de Saúde".
- `PrescriptionModal` ganhou `institutionOverride` e `soloMode` (não busca modelos de unidade e esconde "Salvar").
- Testes: `public/src/utils/locaisMedico.test.mjs`.

## Limites conhecidos
- Sem QR de verificação nem assinatura verificada (exige `institutionId` no servidor): a receita sai "sem QR".
- Sem ligação com atendimento/prontuário; use "Copiar texto" para colar no prontuário.
- Condição de médico é autodeclarada (CRM não é conferido no CFM).
- O card aparece para todos antes do login; a página exige login.
- Testado no navegador só com Firebase simulado (login e banco reais ainda não).
- O histórico guarda texto e itens enxutos, não a receita completa (sem como reabrir para editar).

## Nome obrigatório, paginação e uso contínuo (out/2026)
- **Nome do paciente obrigatório**: copiar texto, imprimir e salvar modelo com receita exigem o campo Nome (`ensureRequirements` em `PrescriptionModal.js`). Vale também no módulo de unidade. Antes, "Copiar texto" gravava no histórico mesmo sem nome.
- **Paginação**: histórico do paciente e "Últimas receitas" mostram 10 por página (`utils/paginacao.js`, botões Anterior/Próxima). A página carrega até 500 receitas por vez (`LIMITE_HISTORICO`); acima disso as mais antigas não aparecem.
- **Medicações de uso contínuo** (por paciente, campo `usoContinuo` em `user_profiles/{uid}/pacientes/{id}`: nome, posologia, quantidade): guarda-se a partir de uma receita emitida (botão "＋ Uso contínuo" em cada medicação, dentro do histórico do paciente). Nome igual (sem acento/maiúscula) **não é trocado sozinho**: aparece uma pergunta com a posologia da lista e a nova, e o médico escolhe qual continua valendo (`incluirUsoContinuo`/`resolverUsoContinuo`, em `pacientesMedico.js`). "Nova receita com o uso contínuo" abre a receita já com essas medicações. Cada item da lista tem **Editar** (nome, posologia e quantidade, na mesma posição) e **Remover**. Nome vazio ou igual ao de outra medicação da lista é recusado (`editarUsoContinuo` em `pacientesMedico.js`; testes `pacientesMedico.test.mjs` e `tests/browser/prescricaoMedico.e2e.mjs`).

## Limpar receita (ainda não finalizada)
Botão "🗑 LIMPAR RECEITA" na receita (`PrescriptionModal.clearPrescription`) e "🗑 Limpar prescrição" na barra do paciente da prescrição hospitalar (`HospitalPrescriptionModal.clearPrescription`). Pede confirmação, tira todos os itens e o rascunho guardado no navegador; peso, altura, alergias e demais dados do paciente continuam. Documentos já emitidos (QR) não são apagados.

## Nascimento editável e botões compactos (out/2026)
Na área do paciente da receita o campo **Nascimento** agora é um seletor de data visível (`#presc-dob`, antes era escondido) com a idade ao lado (`#presc-age`); serve para a receita avulsa e atualiza as fórmulas por idade. Os botões "Limpar" e "Recalcular" da barra inferior ficaram pequenos (texto curto; a explicação está no `title`).

## Modo teste (receita sem nome do paciente)
Interruptor "🧪 Modo teste" no cabeçalho da janela da receita (`#presc-test-mode`, `PrescriptionModal.isTestMode`). Desligado por padrão em toda abertura. Ligado: copiar, imprimir e salvar não exigem o nome do paciente (a impressão sai com "TESTE (sem paciente)"), e `notifyIssued` não grava histórico nem cadastra paciente avulso. As demais exigências (CPF de controlado, CID de anabolizante) continuam. Vale no módulo Prescrição e no de unidade.

## Ajustes de layout da janela da receita (out/2026)
- Barra de baixo agora quebra de linha e não estoura a janela: ações pequenas (Importar, Limpar, Recalcular) à esquerda do grupo, depois Cancelar, Copiar texto e Imprimir à direita.
- "Modo teste" ficou ao lado do título (longe do ×).
- Identificação em duas linhas (Nome, Sexo, CPF, Nascimento / Peso, Altura, Sup. corporal, Alergias, Endereço); Peso ficou mais largo; Nome tem asterisco vermelho (some no modo teste) e placeholder.
- Atenção: o CSS (`public/css/style.css`) é pré-compilado e só tem as classes já usadas; classes novas do Tailwind (ex.: `md:ml-auto`, `gap-x-3`) não existem lá. Confira antes de usar ou use `style`.

## Receita em página inteira (módulo do médico, 1ª entrega, out/2026)
No módulo Prescrição a receita deixou de ser uma janela e passou a ocupar a página inteira (mesma aba, botão "← Voltar", que redesenha a lista ao fechar). A unidade (hospital/clínica) continua com a janela.
- Como: `PrescriptionModal.pageMode = true` (ligado em `novaReceita`, `prescricaoApp.js`) chama `setupPageMode`; o CSS está em `prescricao.html` (`body.presc-page-on`, `#presc-card`; CSS próprio porque o `style.css` é pré-compilado). Os campos são os mesmos da janela (mesmos ids), então fórmulas, modo teste, rascunho e importação seguem iguais.
- Topo fixo: título, Modo teste e Voltar. Quando a **Identificação** sai da tela por cima, aparece embaixo dele uma **barra fina** com nome, idade, peso, altura e alergias (vermelho; peso/altura/idade faltando em âmbar) e "✎ editar", que sobe a página e foca no Nome. A barra é só um espelho dos campos (`#presc-thin-bar`, atualizada por `input`/`change`).
- Rodapé fixo (`#presc-sticky-bottom`) com as ações e o contador de itens.
- Teste: `tests/browser/prescricaoMedico.e2e.mjs` (rolar, barra fina, rodapé, editar, voltar).
- **Entrada guiada** (2ª entrega; interruptor "Entrada: Guiada | Clássica" no topo, escolha guardada no navegador; padrão = Guiada): só a caixa de busca aparece (com o botão Obs ao lado). Ao escolher o medicamento (catálogo ou genérico/princípio ativo; as linhas da busca mostram a apresentação) ou ligar "texto livre", surgem Total, CID-10 e Posologia. Ao adicionar, o item sobe para a lista e a caixa volta vazia **no fim**, com a página rolando para ela. Clicar em ✏️ edita o item **no próprio lugar** (a caixa aparece onde o item estava, com a faixa "Editando este item" e o botão Cancelar edição; a ordem se mantém). Teclado: Enter na busca escolhe a 1ª sugestão (ou, sem sugestão, vira texto livre); Enter no campo Qtd ou Ctrl+Enter adiciona; Esc fecha a lista, cancela a edição ou desfaz a escolha. Modo Clássico = painel completo acima da lista, como antes. Código: `setupGuidedEntry`, `_guidedSync`, `_guidedPlace`, `_insertItem` em `PrescriptionModal.js`; CSS `.pg-collapsed`/`.pe-toggle` em `prescricao.html`. Só o módulo do médico (página inteira); a unidade segue como antes. Teste: `tests/browser/prescricaoMedico.e2e.mjs`.

## Reimprimir receita (novembro/2026)
- Em cada receita do histórico (Últimas receitas e histórico do paciente) há o botão **🖨 Reimprimir**: abre a receita já emitida, com o paciente e todos os itens (inclusive observações), pronta para conferir e clicar em Imprimir (a tela de impressão separa de novo por tipo de receita e o médico ajusta). Sai com a **data de hoje**; imprimir de novo grava uma nova linha no histórico.
- Receitas novas passam a guardar, além do texto final, a apresentação, os dados do catálogo (tarja/lista da Portaria 344) e o CID de cada item (`itemParaHistorico`), para o tipo de receita sair igual. **Receitas antigas** não têm esses dados: reabrem pelo nome e posologia e aparece um aviso para conferir o tipo (comum/controle especial) na tela de impressão.
- Código: `reimprimirReceita` em `prescricaoApp.js`; teste em `tests/browser/prescricaoMedico.e2e.mjs`.

## Atestado do médico (novembro/2026, 1ª entrega)
- Aba **Atestado** no módulo Prescrição: escolhe o paciente (da lista ou nome digitado) e abre o **mesmo editor da unidade** (`CertificateModal`, em `soloMode`): texto com variáveis `@{...}`, tipo (atestado/declaração/laudo/relatório), dias, início, acompanhante e CID opcional. Cabeçalho do local de atendimento e emitente do cadastro do médico (`prepararEmitente` em `prescricaoApp.js`, o mesmo da receita).
- No modo solo: **período por extenso** ("2 (DOIS) DIAS", `utils/numeroExtenso.js`; a unidade não mudou), nome do paciente editável e obrigatório, 🧪 **Modo teste** (imprime sem nome e sem gravar), sem modelos nem "Salvar no histórico" da unidade (modelos pessoais ficam para a 2ª entrega).
- Cada atestado **impresso** grava uma linha em `user_profiles/{uid}/atestados_emitidos` (`registroAtestado`: texto do editor com variáveis, texto impresso, dias, início, CID, acompanhante, título, local). Aparece em "Últimos atestados" (aba Atestado) e em "Atestados emitidos" do paciente; **🖨 Reimprimir** reabre o texto e os parâmetros (sai com a data de hoje) e **Copiar texto**. Excluir o paciente apaga os atestados dele. Regra nova no `firestore.rules` (publicar as regras).
- Sem QR nem assinatura digital (assinatura manuscrita), como na receita. A janela é a do editor da unidade (não é página inteira); o Quill vem do CDN (também carregado em `prescricao.html`).
- Teste: `tests/browser/prescricaoMedico.e2e.mjs` (usa substitutos de Quill e SweetAlert2); unitário `numeroExtenso.test.mjs`.

## Idade com concordância (novembro/2026)
- A idade na receita, no atestado (`@{Idade}`), nos exames e na prescrição hospitalar vem de `public/src/utils/idade.js` (`idadeParaTexto`, fuso de São Paulo): menos de 1 mês em dias ("5 dias"); menos de 1 ano em meses e dias ("1 mês e 5 dias", "11 meses"); até 4 anos em anos e meses ("1 ano e 6 meses"); a partir de 5 anos só anos ("6 anos"). Singular e plural corretos ("1 ano", "1 mês"). Teste: `idade.test.mjs`. A lista de pacientes (`idadeTexto` em `pacientesMedico.js`) segue como antes.

## Atestado em página inteira (novembro/2026)
- O atestado do médico agora abre em **página inteira**, como a receita (`CertificateModal.setupSoloMode`, CSS `body.cert-page-on` em `prescricao.html`): cabeçalho com **← Voltar** e 🧪 Modo teste, **Identificação** do paciente no alto (nome, nascimento com idade, CPF, CNS, peso, altura, alergias; editável e usada nas variáveis do texto), **barra fina** fixa ao rolar (nome, idade, peso, altura, alergias) e rodapé de ações fixo.
- Botão **📄 Atestado** na barra de ações da receita (`#btn-open-cert`): abre o atestado **com o paciente atendido** (e o Modo teste, se ligado). A receita fica guardada por trás (escondida, não fechada): ao **Voltar** ela reaparece intacta, com itens e posição de rolagem. Pela aba Atestado, Voltar leva de volta à lista.
- Teste: `tests/browser/prescricaoMedico.e2e.mjs` (atestado a partir da receita, barra fina, rodapé e voltar).

## Atestado: modelos pessoais e busca de CID (novembro/2026, 2ª entrega)
- No atestado do médico, o botão **📑 Modelos** e **💾 Salvar como Modelo** voltam a funcionar, só com modelos **pessoais**, guardados em `user_profiles/{uid}/modelos_atestado` (valem em qualquer aparelho; regra nova no `firestore.rules`, publicar as regras). Cada modelo guarda nome, tipo/título, texto e HTML do editor.
- ⚙️ **Gerenciar** (renomear, ver, excluir) ganhou **⬇ Exportar** e **⬆ Importar** (arquivo JSON `regexmed-modelos-atestado`; nome repetido ganha "(2)"; arquivo de outro tipo é recusado). Código: `utils/modelosAtestado.js` (`modelosAtestado.test.mjs`) e `CertificateModal` (`exportPersonalTemplates`, `importPersonalTemplates`).
- **Busca de CID-10 (opcional)**: em "Incluir CID-10" há um campo de busca por código ou nome (mesmo catálogo `official_cid10_catalog` da receita); clicar no resultado soma o código ao campo (vários separados por " / "). O campo continua livre para digitar. O CID segue em branco por padrão.
- A unidade (hospital/clínica) não mudou.

## Pedido de exames do médico (novembro/2026)
- Aba **Exames** no módulo Prescrição: escolhe o paciente (da lista ou nome digitado; o nome é obrigatório) e abre **🧪 Exames de laboratório** (`LabExamModal`, catálogo com código TUSS, exames personalizados, observação por exame) ou **🩻 Exames de imagem** (`ExamModal`: RX, TC, RNM, USG, ECG; justificativa obrigatória). São os mesmos editores da unidade, em `soloMode`: sem modelos da unidade e sem rascunho guardado no navegador; o destino do laboratório é sempre "externo".
- O cabeçalho vem do local de atendimento (`prepararEmitente`). Sem QR nem vínculo com prontuário: o pedido sai para assinatura manuscrita.
- Cada pedido **salvo** (Salvar ou Salvar e imprimir) grava uma linha em `user_profiles/{uid}/exames_emitidos` (`registroExame`: tipo `lab`/`imagem`, o pedido inteiro, resumo, local). Salvar de novo na mesma janela atualiza a mesma linha. Aparece em "Últimos pedidos" (aba Exames) e em "Pedidos de exames" do paciente; **🖨 Reimprimir** reabre o pedido para conferir/editar e **Copiar texto**. Excluir o paciente apaga os pedidos dele. Regra nova no `firestore.rules` (publicar as regras).
- As funções globais do formulário de imagem (`setExamModality`, `addExamToPending`, `addIncidenceChip`...) saíram do `main.js` para `ui/examFormGlobals.js` (o main.js importa o mesmo arquivo; comportamento igual).
- Pendente: modelos pessoais de exames (protocolos) e pedido de exames dentro da receita.
- Teste: `tests/browser/prescricaoMedico.e2e.mjs`; unitário `pacientesMedico.test.mjs` (`registroExame`).

## Catálogo de exames com TUSS e SUS (novembro/2026)
- **Fonte oficial**: planilha "Mapeamento TUSS x SIGTAP" da ANS (TUSS tabela 22, competência 06/2016; mapeamento de abril/2017), baixada à mão da página [Padrão TISS - Tabelas relacionadas](https://www.gov.br/ans/pt-br/assuntos/prestadores/padrao-para-troca-de-informacao-de-saude-suplementar-2013-tiss/padrao-tiss-tabelas-relacionadas) (arquivo `padraotiss_mapeamento_tuss_sigtap.zip`). O gerador `scripts/gerarExamesTuss.py` lê o `.xlsx` e escreve `public/src/data/examesLabTuss.js` e `examesImagemTuss.js` (não editar à mão; para atualizar, baixe a planilha nova e rode o script). Teste: `examesTuss.test.mjs`.
- **Laboratório** (`LabExamModal`): 1.558 exames (TUSS 4.03 patologia clínica e 4.05 genética). Os ~96 mais pedidos aparecem em categorias; todos aparecem na **busca** por nome, código TUSS ou código SUS (várias palavras, até 60 resultados).
- **Imagem** (`ExamModal`, e também na unidade): 689 exames e métodos diagnósticos (RX, USG, TC, RNM, mamografia, medicina nuclear, ECG e provas funcionais, oftalmologia/ORL/urologia diagnósticas), na caixa "Buscar no catálogo TUSS / SUS"; entra na lista do pedido com a modalidade certa. O formulário estruturado (parte do corpo, incidências, contraste) continua disponível.
- **Código SUS (SIGTAP, 10 dígitos)**: aparece quando o mapeamento oficial aponta **um único** procedimento SIGTAP para o TUSS, ou quando foi escolhido à mão entre os candidatos oficiais (`SUS_ESCOLHIDO` no script, conferido pelo próprio script). Com mais de um candidato e sem escolha, fica em branco: o grau de equivalência da planilha nem sempre indica o melhor. Cobertura: laboratório 524 de 1.558 e imagem 329 de 689. A impressão mostra "TUSS / SUS" por exame; **o SUS é informativo: confirme na SIGTAP vigente antes de faturar** (a planilha é de 2017).
- **Correção importante**: vários códigos TUSS do catálogo antigo do laboratório estavam errados (ex.: o TP/coagulograma usava o código do "Inibidor do TPA", a troponina usava o da ureia, o VHS o da "Proteína C"). Todos foram refeitos pela tabela oficial; pedidos já gravados continuam com os códigos antigos.
- Limites: a tabela TUSS 22 é de 2016, então exames criados depois (ex.: alguns testes recentes) não estão; use "Exame personalizado" com código manual. Ficou fora do catálogo o que é tratamento/intervenção (ex.: ablações, trombólise) e hemoterapia.

## Catálogo de exames atualizável pelo Super Admin (novembro/2026)
- Super Admin › Catálogo › **Exames TUSS/SUS** (`ui/ExamesCatalogoPage.js`): mostra de onde vem o catálogo de laboratório e de imagem (embutido ou publicado), total de exames, quantos têm SUS e quantos foram editados à mão.
- **Atualizar**: baixe à mão o ZIP "Mapeamento TUSS x SIGTAP" da ANS (página Padrão TISS › Tabelas relacionadas), abra o `.xlsx` na tela. Ela aplica as mesmas regras do `scripts/gerarExamesTuss.py` (`utils/examesCatalogo.js`: SUS só se houver um único candidato oficial ou escolha manual de `data/examesConfig.js`) e mostra a **pré-visualização** (novos, removidos, SUS que mudou). Nada vai ao banco sem **Publicar**. Conferido: com a planilha de 2017, o resultado é idêntico ao catálogo embutido.
- **Editar SUS**: busca por nome, TUSS ou SUS; o código tem 10 dígitos (ou vazio). A edição fica marcada "(à mão)" e **é mantida nas próximas importações**.
- **Exportar CSV** e **Voltar ao embutido** (apaga o publicado).
- Onde fica: `exam_catalog/lab` e `exam_catalog/imagem` (lista `itens` de objetos `{t, n, s, sn, m, man}`); regras: leitura para logados, escrita só SuperAdmin (publicar as **regras do Firestore**). Sem documento, ou se algo falhar, as telas usam o catálogo embutido. As telas leem ao abrir o pedido de exames (`catalogoExamesService.js`).
- Os "mais pedidos" (categorias) e as escolhas de SUS manuais do código ficam em `data/examesConfig.js` (cópia em `scripts/gerarExamesTuss.py`; alterar os dois). Pedidos já emitidos não mudam.
- Testes: `utils/examesCatalogo.test.mjs`; navegador: `tests/browser/prescricaoMedico.e2e.mjs` (importar, publicar, editar SUS, telas usando o publicado).

## Busca de pacientes: só depois de digitar, com nomes parecidos (novembro/2026)
- Nenhuma lista de pacientes aparece sem o mínimo digitado: **2 letras** do nome ou **3 números** de CPF/CNS/telefone (`buscaPacienteValida` em `utils/pacientesMedico.js`). Vale para a aba Pacientes, para os campos de paciente de **Exames** e **Atestado** (sugestões `ligarBuscaPaciente`, no lugar do antigo datalist que listava todos ao focar) e para o campo Nome da receita.
- **Busca fuzzy** (`buscarPacientes`): sem acento, várias palavras em qualquer ordem, e tolerante a erro de digitação e grafia parecida (Rebeka/Rebeca, Dainele/Danielle, Rozyane/Rosiane), com a mesma lógica da busca de medicações (`medFuzzy.js`). Ordem: começa a palavra do nome, depois contém, depois parecidos.
- Testes: `pacientesMedico.test.mjs`; navegador: `tests/browser/prescricaoMedico.e2e.mjs`.

## Catálogo de exames: "como o médico pede", apelidos e pacotes (novembro/2026)
- Super Admin › Exames TUSS/SUS, tabela de edição em **3 colunas**: **1) como o médico pede** (nome do pedido + apelidos de busca, editáveis), **2) TUSS** (código e nome oficial, só leitura), **3) SIGTAP/SUS** (10 dígitos, editável). Filtros: Todos, Sem SUS, Editados à mão.
- **Nome do pedido** (`p` no item): é o que aparece na busca, no pedido e na impressão. Sem edição vale o nome dos "mais pedidos" (`examesConfig.js`) ou, na falta, o oficial do TUSS (`nomeDoPedido`). Nome em branco volta ao padrão.
- **Apelidos** (`a`): nomes adicionais/sinônimos só para a busca (ex.: "TSH", "glicemia", "raio x"); vírgula separa, repetidos somem.
- Nome, apelidos e SUS editados **sobrevivem à importação da planilha da ANS** (`preservarManuais`).
- **Pacotes** (doc `exam_catalog/pacotes`): um nome que adiciona vários exames de uma vez (ex.: Perfil lipídico, Coagulograma completo). Criados no Super Admin (nome, tipo laboratório/imagem, apelidos, exames incluídos; mínimo 2). Na busca do pedido aparece "📦 nome"; escolher adiciona todos os exames (sem repetir) e o médico pode tirar o que não quiser. O conteúdo clínico de cada pacote é decisão do Super Admin; nenhum vem pronto.
- Pendente (próxima etapa): lateralidade e incidências como **complemento** (lado, incidências, observação) com troca automática do TUSS quando houver código específico (regra cadastrada à mão por exame).
- Testes: `utils/examesCatalogo.test.mjs`; navegador: `tests/browser/prescricaoMedico.e2e.mjs`.
- A busca (Super Admin e pedidos de laboratório e imagem) também olha o **nome do procedimento SIGTAP** (ex.: "ressonância" acha o exame pelo nome SUS).

## Modelos de protocolo de exames (conjuntos com indicação e CID-10)
- Um **modelo** é um pacote de exames (ver "Pacotes") com campos a mais: `k:'modelo'`, `d` (indicação), `cid` (CID-10), `fonte`, `falt` (exames do protocolo sem código no catálogo) e `rev` (revisado por você). Fica em `exam_catalog/pacotes`.
- Os modelos são **gerados por IA em outra conversa** (especificação, validador e exemplo em `/mnt/project-files/exames-indicacoes/modelos/`) e importados em Super Admin › Catálogo › Exames TUSS/SUS › "Importar modelos de protocolo (.json)".
- Na importação (`importarModelos` em `utils/examesCatalogo.js`): TUSS que não existe no catálogo **recusa o modelo**; CID-10 em formato errado ou que não está no catálogo oficial (`official_cid10_catalog`, conferido por `conferirCid10`) é **removido com aviso**; mínimo de 2 exames. Nada vai ao banco sem clicar em Publicar.
- Todo modelo importado entra **"a conferir"**. Só você marca "Revisado" (botão na lista). Reimportar o mesmo modelo mantém o "revisado" se exames, CID e indicação não mudaram.
- No pedido de exames (laboratório e imagem), o modelo aparece com 📋 (e "(a conferir)"). Ao adicionar, a justificativa e o CID são preenchidos **só se estiverem vazios**; o médico edita à vontade.
- Testes: `examesCatalogo.test.mjs` (importar, mesclar, ida e volta) e `tests/browser/prescricaoMedico.e2e.mjs`.

## Declaração de comparecimento e encaminhamento (novembro/2026)
- No editor do atestado do médico (aba Atestado ou botão 📄 na receita), o menu **Tipo de Documento** ganhou **Declaração de comparecimento** e **Encaminhamento** (além de Atestado, Declaração, Laudo e Relatório, que já existiam). Só no módulo do médico; a unidade não mudou.
- Cada tipo traz um **texto inicial** com as variáveis `@{...}` e lacunas `____` para o médico preencher (destino/especialidade, motivo, resumo clínico, horário...). É só estrutura: nenhum conteúdo clínico pronto. O CID-10 do encaminhamento vem de `@{CID10}` (campo CID do editor).
- Ao trocar o tipo, o texto é trocado pelo modelo do tipo; se o texto já foi editado, o app **pergunta antes** de substituir. Voltar para Atestado devolve o texto padrão do atestado.
- Impressão, histórico (`atestados_emitidos`), Reimprimir, Copiar texto e modelos pessoais são os mesmos do atestado (o título impresso é o do tipo).
- Código: `public/src/utils/documentosMedico.js` (textos e tipos; teste `documentosMedico.test.mjs`) e `CertificateModal` (`trocarTextoDoTipo`). Teste de navegador: `tests/browser/prescricaoMedico.e2e.mjs`.

## Cadastro de pacientes, parte A (novembro/2026)
- **Aviso de duplicata** ao salvar (`acharDuplicatas`, `utils/pacientesMedico.js`): mesmo CPF, mesmo CNS, ou mesmo nome com o mesmo nascimento (ou sem nascimento em um dos lados). Mostra quem é (nascimento, nome da mãe) e o médico escolhe salvar mesmo assim ou não. Nome igual com nascimento diferente não avisa (homônimos).
- **Nome da mãe** (campo `nomeMae`, opcional) e **passaporte/país** (os campos já existiam no código, agora aparecem na tela). Nome da mãe aparece na lista e nas sugestões para separar homônimos.
- **Máscaras** ao digitar CPF, CNS e telefone (`mascaraCpf`, `mascaraCns`, `mascaraTelefone`).
- ~~Últimos pacientes mexidos~~ (retirado em 16/11/2026: a lista só aparece após busca explícita, ver "Busca explícita" abaixo).
- **Arquivar** no lugar de excluir (campo `arquivado`; ver acima). Arquivados não entram em `buscarPacientes` a menos que `{ arquivados: true }`.
- Testes: `pacientesMedico.test.mjs` e `tests/browser/prescricaoMedico.e2e.mjs`. Sem mudança em regras do Firestore.
- Próximas partes combinadas: alergia por substância com busca; peso/altura com data e aviso de peso antigo (6 meses); carregamento aos poucos se a lista crescer.

## Alergia por substância (novembro/2026, parte B)
- Abaixo do campo **Alergias** (aba Pacientes e identificação da receita, módulo do médico e da unidade) há a caixa "🔎 Buscar substância". Digitando 2 letras aparecem **ativos do catálogo** (`active_catalog`, só ativos, sem associações) e algumas **classes comuns** (penicilinas, cefalosporinas, sulfa, AINEs, látex, contraste iodado...; lista curta `ALERGIAS_COMUNS` em `utils/alergias.js`, ajustável). Clicar soma o nome ao campo, sem repetir; "Nega" some ao incluir uma alergia.
- O campo continua **texto livre** e é a fonte de verdade ("Dipirona, Penicilinas"): receita, atestado e as regras clínicas (`parseAllergies`/`hasAllergy`) leem o mesmo texto, então nada mudou nelas.
- Código: `utils/alergias.js` (`buscarAlergias`, `adicionarAlergia`, `listaAlergias`; testes `alergias.test.mjs`) e `ui/AlergiaPicker.js`. Sem mudança em regras do banco.
- Ainda não existe: aviso ao prescrever um medicamento cujo ativo está nas alergias do paciente.

## Peso e altura com data, aviso de peso antigo e alergia em vermelho (novembro/2026, parte C)
- O paciente guarda `pesoData` e `alturaData` (AAAA-MM-DD). A data vira a de **hoje** quando peso/altura mudam, tanto ao salvar na aba Pacientes quanto ao imprimir/copiar uma receita com valor novo (`atualizarDatasMedidas`, `utils/pacientesMedico.js`). Valor igual mantém a data antiga. Pacientes antigos não têm data até o peso mudar.
- **Aviso de peso antigo** (`avisoPesoAntigo`): peso medido há **6 meses ou mais** (`MESES_PESO_ANTIGO`) ou **sem data** gera um aviso amarelo na ficha do paciente e abaixo do campo Peso da receita (`showWeightNote`, `PrescriptionModal`), ao escolher o paciente ou abrir a receita já com ele. Só avisa, nunca bloqueia; some ao digitar outro peso.
- **Alergia em vermelho**: campo Alergias da ficha, lista de pacientes e sugestões de paciente (receita, atestado, exames) mostram "⚠ Alergia: ..." em vermelho. A receita e o atestado já mostravam em vermelho.
- Testes: `pacientesMedico.test.mjs` e `tests/browser/prescricaoMedico.e2e.mjs`. Sem mudança em regras do Firestore.

## Aviso de alergia ao prescrever (novembro/2026)
- Ao adicionar um medicamento, e ao imprimir/copiar, a receita confere o item com as alergias do paciente (`alergiasDoItem`, `utils/alergias.js`; `_avisarAlergia` em `PrescriptionModal`). Bate se o **ativo** é o mesmo (nome ou `ativos_ids` do catálogo) ou se é de uma **classe** citada na alergia (penicilinas, cefalosporinas, sulfa, AINEs, macrolídeos, quinolonas: radicais em `RADICAIS_CLASSE`).
- **Só avisa** (mensagem laranja "Paciente com alergia a X: confira ..."), nunca bloqueia. Observações e texto "Nega" não geram aviso.
- `RADICAIS_CLASSE` é uma lista curta e **a conferir** pelo médico responsável; alergia cruzada real é mais ampla, e medicamento sem ativo no catálogo (texto livre) só é pego pelo nome digitado. Vale também na receita da unidade.

## Aba Pacientes: telas separadas e busca explícita (novembro/2026, LGPD)
- **Duas telas**: a **busca** e a **ficha**. Abrir um paciente (ou "+ Novo paciente") troca a busca pela ficha, com "← Voltar à busca" no topo; o resultado da busca continua ao voltar.
- **Busca explícita**: a aba abre sem nenhum paciente. A lista só aparece ao apertar **Enter ou "Buscar"** (não a cada letra). Mínimos (`MINIMOS_ABA`): **3 letras** de nome ou **6 dígitos** de CPF, CNS, telefone ou nascimento. Busca por nome (com nomes parecidos), **nome da mãe**, **nascimento completo** (12/03/2015 ou 12032015), CPF, CNS, telefone e passaporte. Resultado em páginas de **10**, com o total.
- **Linha de cada paciente** (e das sugestões): idade com nascimento, sexo, nome da mãe, **CPF formatado** (os antigos, gravados só com números, passam a aparecer com pontos e traço), endereço (cortado) e alergia em vermelho (`detalhePaciente`).
- **Privacidade**: parado por **10 minutos**, a busca e a ficha aberta somem da tela. **Um minuto antes aparece um aviso** ("Esta tela fecha em 60 segundos") com o botão **Continuar**; qualquer clique, tecla ou rolagem cancela. Alteração não salva na ficha se perde se ninguém responder ao aviso. **Exportar dados** na ficha baixa um JSON com a ficha e o histórico (receitas, atestados e exames) do paciente, para o direito de acesso do titular. Continua valendo: só o médico dono lê (regras do Firestore), "Excluir de vez" só para arquivado. Isto é orientação técnica, não parecer jurídico.
- As **sugestões** do campo de paciente em receita, exames e atestado seguem a cada letra (2 letras ou 3 dígitos), agora com o detalhe acima.
- Testes: `pacientesMedico.test.mjs` e `tests/browser/prescricaoMedico.e2e.mjs`. Inatividade testada no navegador com tempos curtos (`app.inativoMs`/`avisoInativoMs`). Sem mudança em regras do Firestore.

## Olho para revelar dados e nomes na exibição (novembro/2026)
- **Botão do olho** (`ui/olhoRevelar.js`) nos resultados da busca da aba Pacientes e nas sugestões do campo de paciente (receita, atestado e exames): olho aberto = dados à mostra, olho cortado = escondidos. **Padrão: escondidos.** Escondido mostra só nome, idade e sexo (e a alergia, em vermelho); revelado soma nascimento, nome da mãe, CPF e endereço (`detalhePaciente(p, hoje, { revelar })`). Funciona igual no celular (é um botão, não depende de passar o mouse). A escolha vale na sessão e **volta a escondido** quando a tela fecha por inatividade. A ficha aberta mostra os campos normalmente (abrir a ficha é uma ação explícita).
- **Nome na exibição**: `formatarNomePessoa` mostra "MARIA DA SILVA" como "Maria da Silva" (de/da/do/das/dos/e em minúsculas, numeral romano em maiúsculas). Só vale para nome **todo em maiúsculas ou todo em minúsculas**; nome com letras mistas fica como está. **Nada é regravado**: o banco, a receita e a impressão usam o nome como foi digitado.
- Próximos passos combinados: botão "Buscar duplicados" com filtros (PR B) e busca no banco com índice de nomes parecidos (PR C; busca curta mostra no máximo 200 candidatos).

## Nome do paciente na impressão (novembro/2026)
- Em **Meu cadastro**: "Nome do paciente na impressão" com três opções, guardada no perfil do médico (`profissional.nomeImpressao`): **MAIÚSCULAS** (padrão), **Capitalizado** ("Maria da Silva") ou **Como digitado**. Vale na **receita, no atestado (cabeçalho e variável do texto) e nos pedidos de exames de laboratório e imagem**, só no módulo do médico (`printNameMode` nas janelas; sem modo, como a receita da unidade, o nome sai como digitado).
- Só a **impressão** muda (`nomeParaImpressao`, `utils/pacientesMedico.js`). O banco, o histórico e **"Copiar texto" guardam e saem como foi digitado**. Trocar a opção afeta documentos novos e reimpressões.
- Teste: `pacientesMedico.test.mjs` e `tests/browser/prescricaoMedico.e2e.mjs` (atestado e exame de laboratório impressos). A impressão da receita não tem teste de navegador que leia o texto impresso.

## Buscar duplicados (aba Pacientes)
Botão "Buscar duplicados" ao lado de "+ Novo paciente". Varre todos os pacientes carregados (`buscarGruposDuplicatas` em `pacientesMedico.js`) e agrupa cadastros que podem ser a mesma pessoa: mesmo CPF, mesmo CNS, nome parecido + mesmo nascimento, nome parecido + nome da mãe parecido (`nomesParecidos`: primeira palavra parecida, erro de digitação e nome do meio omitido aceitos). Filtros: por motivo, incluir arquivados, só com receita/atestado/exame emitido (`idsPacientesComHistorico` lê as três coleções só quando o filtro é ligado). Só lista e abre a ficha: **não junta** nem apaga sozinho (mesclar fica para depois, se o João pedir). Teste: `pacientesMedico.test.mjs` e `prescricaoMedico.e2e.mjs`.

## Busca de pacientes no servidor (índice `buscaChaves`)
A página **não lê mais todos os pacientes** ao abrir. `app.pacientes` é só um cache dos que já apareceram (busca, ficha, receita). Cada paciente guarda `buscaChaves` (`utils/indiceBusca.js`, `chavesIndice`): `p:` 3 primeiras letras de cada palavra do nome e do nome da mãe, `n:` chave fonética (`phoneticKey`), `d:` janelas de 6 dígitos de CPF/CNS/telefone/passaporte, `b:` nascimento. A busca (`buscarCandidatosPacientes` em `medicoSoloService.js`) consulta `array-contains-any` com as chaves do termo (palavra mais longa; número; data), recebe até 200 candidatos e `buscarPacientes` classifica no navegador (parecidos incluídos). Se passar de 200, aparece "Muitos cadastros parecidos: refine". Limite aceito: erro de digitação nas 3 primeiras letras só é achado se o som for igual (`n:`).
- Pacientes antigos: ao abrir a página, `garantirIndicePacientes` preenche o índice uma vez (marca `pacientesIndiceV` em `user_profiles/{uid}`); depois `salvarPaciente` sempre grava as chaves. Mudar a regra das chaves = subir `VERSAO_INDICE` (refaz o preenchimento).
- Leitura inteira só sob pedido explícito: botão "Buscar duplicados". Ao salvar, os possíveis duplicados vêm de consultas por nome, CPF e CNS.
- Sugestões na receita/exames/atestado consultam o servidor (espera 200 ms depois de parar de digitar). Sem mudança nas regras do Firestore. Testes: `indiceBusca.test.mjs`, `prescricaoMedico.e2e.mjs`.

## Nome do atestado pesquisa pacientes
O campo Nome da janela "Emitir Atestado Médico" (`CertificateModal.bindPatientLookup`) agora mostra os pacientes cadastrados ao digitar (mesmo `patientSearch` e olho da receita, via `ligarBuscaNoModal` em `prescricaoApp.js`); escolher preenche nascimento, CPF, CNS, peso, altura e alergias e vincula o cadastro; mudar o nome solta o vínculo. Antes só a receita tinha essa busca. Pedidos de exames escolhem o paciente antes de abrir a janela (aba Exames).

## Campo de paciente igual em todos os lugares
Um único componente, `public/src/ui/PacienteLookup.js` (`ligarBuscaPacienteNoCampo`), faz o campo de nome com sugestões na **janela da receita**, na **janela do atestado** e nos campos das abas **Atestado** e **Exames**. Regras iguais: só lista com 3 letras ou 6 números (igual à aba Pacientes), espera 200 ms depois de parar de digitar, ignora resposta velha, acha nome parecido, mostra idade/sexo e alergia em vermelho, olho para revelar CPF/mãe/endereço, Esc fecha. Escolher na receita/atestado preenche os dados e vincula o cadastro; mudar o nome solta o vínculo; nas abas preenche só o nome. A busca é uma só (`buscarParaLista` em `prescricaoApp.js`). Para criar outro campo de paciente, usar este componente. Teste: `checarCampoPaciente` em `prescricaoMedico.e2e.mjs`. Pedidos de exames não têm campo de nome na janela (o paciente vem da aba). O módulo de unidade (receita hospitalar) tem busca própria e não foi mexido.

### Cadastrar pelo campo de paciente (painel lateral)
O botão **+ Cadastrar paciente** aparece SEMPRE no fim da caixa de resultados (com resultados: "Não é nenhum deles?"; sem resultados: "Nenhum paciente encontrado"), porque a busca pode trazer nomes que não são o paciente procurado (`aoCadastrar` em `PacienteLookup.js`). Ele abre um painel à direita (`ui/PainelPaciente.js`) com o nome digitado já preenchido e os demais dados do cadastro (nascimento, sexo, mãe, CPF, CNS, telefone, peso, altura, alergias, endereço; só o nome é obrigatório). Salvar confere duplicados (mesmo aviso da aba Pacientes, `pacientesParecidos`/`confirmarSeDuplicado`), grava com o índice de busca e **usa o paciente no campo** (receita e atestado preenchem os dados e vinculam; abas preenchem o nome). Cancelar, ✕, Esc ou clicar fora fecham sem cadastrar. Funciona na janela da receita, na janela do atestado e nas abas Atestado e Exames (`cadastrarPacienteRapido` em `prescricaoApp.js`).

## Campo de data digitável (nascimento e outras datas)
O `<input type="date">` do navegador tem máscara fixa por partes (dia, mês, ano) e não aceita colar a data inteira. `public/src/ui/CampoData.js` (`aprimorarCampoData`) põe no lugar um campo de texto `dd/mm/aaaa` e **mantém o `<input type="date">` original escondido** (mesmo id, mesmo valor AAAA-MM-DD), então todo código que lê/grava `.value` ou escuta `change` segue igual; o campo visível tem o id `<id>-txt`. Regras (`utils/campoData.js`, testes `campoData.test.mjs`):
- Digitar `22091985` vira `22/09/1985`; barras digitadas são respeitadas (`2/9/1985`).
- Colar aceita `22/09/1985`, `22-09-1985`, `22.09.1985`, `22091985`, `1985-09-22`; ano de 2 dígitos só ao colar/sair do campo (nascimento escolhe o século que não cai no futuro).
- **Data impossível nunca é aceita** (mês 13, 30/02, 29/02 em ano comum): borda vermelha, mensagem e valor vazio.
- `nascimento: true` recusa data futura e antes de 1900; **as outras datas aceitam futuro** (ex.: data de início do atestado).
- Idade ao lado (`mostrarIdade`) na ficha e no painel lateral; botão 📅 abre o calendário nativo.
- Salvar/imprimir é bloqueado enquanto houver data digitada inválida (`primeiraDataInvalida`), para não virar "sem data" em silêncio.
Usado em: ficha do paciente, painel lateral de cadastro, nascimento da receita e do atestado e data de início do atestado. Novo campo de data nesses módulos deve usar o mesmo componente. Teste de navegador: bloco "Campo de data digitável" em `prescricaoMedico.e2e.mjs`.

### X dentro do campo de nome
O campo de paciente (`PacienteLookup.js`) tem um **✕ dentro da caixa** (aparece quando há texto, `data-limpar-paciente`). Clicar limpa o nome e solta o paciente escolhido: na receita e no atestado os dados que ele tinha preenchido (sexo, CPF, peso, altura, alergias, nascimento...) saem junto; nas abas Atestado e Exames só o nome. É o mesmo que apagar o nome à mão. Teste: "X no campo de nome" em `prescricaoMedico.e2e.mjs`.

## Máscaras de CPF, CNS e telefone (nov/2026)
- Componente único `ui/MascaraCampo.js` (`ligarMascara(input, 'cpf'|'cns'|'telefone')`): formata ao digitar e ao colar, mantém o cursor, aceita só números e mostra aviso vermelho se o dígito verificador não bate (CPF; CNS via `cnsValido`, definitivo 1/2 e provisório 7/8/9). O aviso não impede salvar.
- Usado na receita (`presc-cpf`), no atestado (CPF e CNS), no painel lateral e na ficha do paciente. Novo campo de CPF/CNS/telefone deve usar `ligarMascara`.
- Impressão e telas de leitura (receita, atestado `@{CPF}`/`@{CNS}`, pedidos de exame e laboratório) usam `cpfParaExibir`/`cnsParaExibir`: só formatam quando há 11/15 dígitos. O CNS é guardado só com dígitos.
- A janela de pedido de exames não tem campos de paciente editáveis (vem da aba); só exibe e imprime formatado.

- Escolher o paciente fecha a caixa de resultados e ela não reabre sozinha (o preenchimento da receita dispara `input` no nome; se o nome já é o do paciente escolhido, o campo não busca de novo).

- Local de atendimento em uso: gravado na conta (`user_profiles/{uid}.prescricao_local_ativo`, `carregarLocalAtivo`/`salvarLocalAtivo`) e, por garantia, no navegador. Ao abrir, vale o da conta; se o local foi excluído, volta ao primeiro.

- Só uma janela (receita, atestado, pedido de exames) abre por vez (`semAbrirDuas`): cliques repetidos em "Nova receita" enquanto carregava empilhavam várias receitas, e o Modo teste mostrava o aviso uma vez por receita.

## Pedido de exame de imagem do médico (nov/2026, etapa 1)
Só no módulo do médico sem unidade (`soloMode` em `ui/ExamModal.js`); a unidade continua como era.
- **CID-10 com busca** no catálogo oficial (aceita vários, separados por vírgula; `utils/cidPedido.js`). Escolher sugere a justificativa se estiver vazia; o médico edita.
- **Sem "Externo/Interno"**: não há Radiologia local, o pedido é sempre externo.
- **Catálogo TUSS/SUS é o caminho principal.** O formulário manual fica recolhido atrás de "Não achei o exame: montar à mão"; a parte do corpo é lista fechada.
- **Complementos por exame** (editáveis na própria linha): lado (RX, TC, RNM, USG, MMG), incidências (RX) e contraste (TC, RNM; o tipo só existe com contraste). Também dá para reordenar e remover.
- Sem aviso verde a cada exame adicionado; cancelar, X ou clicar fora perguntam antes de descartar se há algo preenchido.
- Fica para a etapa 2: troca de código TUSS por regra conferida (ex.: RX tórax 1 a 4 incidências), alerta de alergia a contraste, urgência e observação geral, página inteira.

### Pedido de exame de imagem do médico, etapa 2 (nov/2026)
Regras em `utils/examesImagemRegras.js` (testes em `examesImagemRegras.test.mjs`); só avisam ou ajustam o que o médico marcou, nunca bloqueiam.
- **Código TUSS por número de incidências.** O catálogo tem RX por número de incidências em: tórax (1 a 4), crânio (2 a 4), coluna cervical (3 e 5), dorsal (2 e 4), lombo-sacra (3 e 5). Ao marcar as incidências do RX, o código passa a ser o do mesmo número (nome, TUSS e SUS acompanham). Sem código para o número marcado: mantém o atual e avisa em amarelo com os números que existem. Nenhuma incidência marcada: não mexe. Conteúdo "a conferir" pelo médico.
- **Alerta de alergia a contraste** (vermelho, sob o exame): usa o texto de alergias do cadastro. Iodo/contraste iodado avisa se o tipo é iodado ou ainda não escolhido; gadolínio idem; "contraste" genérico avisa sempre. Frutos do mar não contam (não aumentam o risco com contraste iodado). Só aparece se o paciente é cadastrado e tem alergia registrada.
- **Urgência** (rotina ou urgente) e **observações do pedido**: ficam no pedido (`urgencia`, `observacaoGeral`), saem na impressão ("— URGENTE" no título e bloco Observações), no histórico e no Copiar texto (`extrasDoPedido`).
- **Página inteira** (`body.exam-page-on` em prescricao.html): esconde o módulo por trás, cabeçalho e rodapé do pedido ficam presos ao rolar; ao fechar, o módulo volta.
- Pedido de laboratório (`LabExamModal`) não foi revisado nesta etapa.


## Perguntas com SweetAlert2 e paginação (novembro/2026)
- Confirmações e avisos do módulo do médico usam **SweetAlert2** (`public/src/ui/dialogos.js`: `perguntar(titulo, texto, { confirmar, cancelar, perigo })` e `avisarErro`), nunca `confirm()`/`alert()` do navegador. Sem SweetAlert2 carregado, cai no `confirm()` simples. Nos testes de navegador o SweetAlert2 é simulado (`__swalDecide`; `globalThis.__responder` / `__recusar` decidem a resposta).
- **Toda lista é paginada** (10 por página, `utils/paginacao.js`; navegação `navPaginas` em `prescricaoApp.js`): pacientes, receitas, atestados e exames emitidos, envios (aba e ficha), locais, uso contínuo e grupos de duplicados. Lista nova precisa de paginação.

## Modelos pessoais de pedido de exames (novembro/2026)
Botão **📑 Modelos** nos pedidos de **laboratório** (topo da janela) e de **imagem** (ao lado do contador de exames), só no módulo do médico (`ui/ModelosExameDialog.js`, regras puras em `utils/modelosExames.js`, serviço em `medicoSoloService.js`). Guardam-se em `user_profiles/{uid}/modelos_exames` (campo `tipo`: `lab` | `imagem`; regra do Firestore só para o dono): nome, exames (só campos simples), CID, justificativa e observações. A janela permite **salvar o pedido atual como modelo** (mesmo nome atualiza), **usar** (soma os exames sem repetir por TUSS/nome e preenche justificativa/CID/observações só se estiverem vazios), **renomear**, **atualizar com o pedido atual** e **excluir**; lista com busca (nome ou exame) e paginação de 10. Convivem com os pacotes e os modelos de protocolo do catálogo (esses vêm do Super Admin). Não há exportação/importação em arquivo (diferente dos modelos de receita e atestado): pode ser feita depois. Testes: `node --test public/src/utils/modelosExames.test.mjs`; navegador: passos "modelos pessoais" em `tests/browser/prescricaoMedico.e2e.mjs`. Requer publicar **hosting** e **regras do Firestore**.

## Pedido de exames laboratoriais: página inteira, mais pedidos, busca e CID-10 (novembro/2026)
Só no módulo do médico (`LabExamModal` com `soloMode`; a unidade continua como era).
- **Página inteira** (`body.lab-page-on`, CSS em `prescricao.html`, igual à receita, atestado e pedido de imagem): esconde o módulo por trás e volta ao fechar. A coluna da direita (exames selecionados, **justificativa/CID** e **observações**) acompanha a rolagem, então fica sempre à vista; a lista selecionada é compacta e rola sozinha. Clicar fora do cartão **não fecha** (não perde o pedido).
- **⭐ Meus mais pedidos**: até 8 botões com os exames de laboratório que o médico mais pediu, contados nos últimos 200 pedidos do histórico (`exames_emitidos`; personalizados não entram; empate = o mais recente). Um clique adiciona (sem repetir). Só aparece quando há histórico. Lógica em `utils/buscaExames.js` (`maisPedidos`).
- **Busca**: **Enter adiciona o primeiro resultado**, limpa o campo e mantém o cursor nele. **Siglas** conhecidas (EAS, PCR, VHS, TGO/TGP, PSA, HbA1c, TSH, TTPA, TP/INR, GGT, FA, CK/CPK, LDH, FSH, LH, PTH, B12…) trazem primeiro o exame certo (`SIGLAS`; um teste confere que cada sigla acha algo no catálogo real; para incluir outra, acrescentar ao dicionário). **Erro de digitação**: só quando não há resultado, troca a palavra pela mais parecida do catálogo (1 erro até 6 letras, 2 acima) e avisa "Mostrando resultados para …". O nome que começa pelo termo vem antes dos que só o contêm.
- **CID-10**: caixa "Buscar CID-10" sob a justificativa (mesmo catálogo oficial do pedido de imagem). Escolher insere `CID-10 código - nome` na justificativa (campo único, como antes; justificativa vazia ganha "Investigação de … (CID-10 …)"), sem repetir o código. O médico edita à vontade.
- A observação de cada exame agora usa SweetAlert2 (`pedirTexto`), não `prompt()`.
- Ainda **não** feito (precisa de decisão clínica do João): usar pedido anterior como base, aviso de exame pedido há pouco tempo, rascunho automático, orientações de preparo/jejum, sugestão de exames pelo CID, urgência.
Testes: `node --test public/src/utils/buscaExames.test.mjs`; navegador: passo "página inteira, mais pedidos, Enter, sigla, erro de digitação e CID-10" em `tests/browser/prescricaoMedico.e2e.mjs`. Só **hosting**.

## Impressão que passa de uma folha: margem em toda página (novembro/2026)
Pedidos de exames (laboratório e imagem) e prescrição hospitalar usam `PrintUtils.getSharedPrintStyles()`. Antes a margem era `padding` da `.sheet` (só na 1ª e na última página): ao passar de uma folha, o conteúdo encostava na borda e a assinatura caía sozinha no topo da 2ª página. Agora a margem (15 mm × 20 mm) vem do `@page` e vale em **todas** as páginas; na impressão a `.sheet` vira bloco simples; o cabeçalho da tabela se repete a cada página, linhas, caixas, assinatura e rodapé não são cortados no meio, e títulos ficam com o que vem depois. Conferido gerando PDF com 14, 40 e 90 exames. A receita (2 vias, paisagem) tem paginação própria (`printPagination.js`) e não mudou.

## Título "Solicitação de exames" (novembro/2026)
Os dois pedidos impressos (laboratório e imagem) têm o mesmo título, **"SOLICITAÇÃO DE EXAMES"**, e o resumo do link também ("Exames solicitados"): o conteúdo mostra o que foi pedido. Na tela, o título traz uma etiqueta do tipo ("Laboratório" ou "Imagem e métodos diagnósticos"). O pedido de **imagem** já inclui **ECG, EEG, espirometria e teste ergométrico** (catálogo TUSS "Exames de imagem e métodos diagnósticos", modalidade ECG etc.; ECG convencional = TUSS 40101010, SUS 0211020036). O botão passou a se chamar "Imagem e outros métodos". Uma janela única com abas (Laboratório | Imagem | Outros) gerando um só documento ficou como possível etapa futura.

## Pedido de imagem: exames antes da indicação (novembro/2026)
Na janela do pedido de imagem os **exames desta solicitação** vêm primeiro (passo 1) e a **indicação clínica** depois (passo 2). Nela, CID-10 e urgência ficam lado a lado e a **justificativa** ocupa a largura toda, num campo de várias linhas (`textarea`, 4 linhas, redimensionável); as observações do pedido vêm logo abaixo. A justificativa impressa respeita as quebras de linha. Os ids dos campos não mudaram; o teste de navegador confere a ordem e o tamanho.

## Pedido de imagem: nome completo e contraste (2026-11-25)
`utils/nomeExame.js`: a lista, a impressão e o resumo do link mostram o nome completo ("Tomografia computadorizada de tórax", "Ressonância magnética de crânio…", "Radiografia de…", "Ultrassonografia de…"); nomes que já são completos (angiotomografia, eco…) ficam como estão. Em **TC e RM** o contraste sempre aparece (Sem / Com / Com e sem contraste); nos outros só quando há contraste. O nome do CID em MAIÚSCULAS vira caixa de frase no texto automático (`nomeCidSuave` em `cidPedido.js`).

Impressão do pedido de imagem (2026-11-25): a ordem é Paciente → **Exames solicitados** → Indicação clínica/CID-10, Justificativa e Observações (a justificativa vem abaixo da lista, como na tela).
Correção (2026-11-25): o TUSS 40807070 "Tomografia renal sem contraste" vinha como RX (a TUSS o põe no grupo 408 de radiologia); agora é TC (regra em `scripts/gerarExamesTuss.py` e dado em `examesImagemTuss.js`). Biópsias/punções guiadas por TC, RM ou US no grupo 408 continuam como RX (são procedimentos, não o exame de imagem em si).

Biópsias, punções, mamotomias, marcações pré-cirúrgicas, drenagens e marcador de local (guiados por RX/US/TC/RM) agora formam o grupo **PROC** (procedimentos guiados por imagem), não mais RX/USG (24 itens); broncografia e Artro-RM continuam como exame. Regra igual em `scripts/gerarExamesTuss.py` e `utils/examesCatalogo.js` (importação do Super Admin).

Observação por exame (pedido de imagem, 2026-11-25): cada exame da lista tem um campo "Observação deste exame"; na impressão (e no resumo do link) a linha "Obs: …" só aparece nos exames em que foi preenchida. Entra nos modelos pessoais. No pedido de laboratório a observação por exame já existia (botão no exame).

## Laudo APAC (SUS) no pedido de imagem (2026-11-25)
Botão verde **📄 APAC** no pedido de imagem do médico (`ExamModal.abrirApac`): abre a janela de conferência (`ui/ApacDialog.js`), já preenchida com paciente (nome, CNS, sexo, nascimento, mãe, telefone, endereço), exames **com código SUS/SIGTAP** (1 principal + até 5 secundários, qtde editável), CID-10 (principal/secundário tirados do campo CID), justificativa/observações, estabelecimento (nome e CNES do local ativo) e profissional (nome, CPF, conselho). O que o sistema não guarda (prontuário, raça/cor, responsável, município/IBGE/UF/CEP) é digitado ali. Imprime a **folha 1 do "Laudo para Solicitação/Autorização de Procedimento Ambulatorial"** com a mesma numeração dos campos 1–55 (`ui/ApacView.js`, lógica em `utils/apac.js`, testes `apac.test.mjs`; navegador: passo no `prescricaoMedico.e2e.mjs`). Campos de autorização (46–53) e executante (54–55) ficam em branco. Nada é gravado. Exames sem código SUS ficam fora do laudo (a janela avisa).
Pendente: lista de procedimentos que exigem APAC (João tem PDFs; comparar e marcar no catálogo) e a folha 2 do formulário.

Nomes com "ou" no pedido de imagem (2026-11-25): `utils/examesVariantes.js` divide, na busca, nomes com prefixo de modalidade (RX/US/TC/RM) que juntam alternativas ("TC - Crânio ou sela túrcica ou órbitas" → três itens: crânio, sela túrcica, órbitas), todos com o **mesmo código TUSS/SUS** (20 exames oficiais → 33 itens a mais). Frases em que "ou" é parte da definição não são divididas ("3 ou mais", "com ou sem", punções/biópsias, "acrescentar ao exame de base"). A busca acha pelo nome completo ("tomografia computadorizada de sela túrcica"), pelo nome oficial original, pelos apelidos e por sinônimos da modalidade (tc/tomografia, rm/ressonância, rx/raio x, us/ultrassom). O item cujo próprio nome tem mais das palavras digitadas aparece primeiro. Mesmo código com nomes diferentes pode estar no mesmo pedido (chave = código + nome, também nos modelos pessoais); no laudo APAC o mesmo código SUS vira um procedimento só, com a quantidade somada. Pacotes e modelos de protocolo continuam por código (mostram o nome oficial). O laboratório não foi alterado.
Sinônimos da busca de imagem (2026-11-25): ressonância = RNM = RM; ultrassonografia = USG = US = ultrassom; radiografia = RX = raio x (= raio-x); tomografia = TC. Os cinco grupos de palavras acham o mesmo conjunto de exames (teste no catálogo real em `examesVariantes.test.mjs`).
Largura fixa nas páginas inteiras (2026-11-25): o `body` da página é flex, então a caixa que envolve o pedido encolhia/crescia conforme a lista de busca (745 px vazia, 795 px com resultados). Regra em `public/prescricao.html` (`body.*-page-on > div:has(> #…overlay)` com `width:100%`); o e2e confere que a largura não muda ao buscar. Vale para receita, atestado, pedido de imagem e de laboratório.

## APAC com o formulário oficial de fundo (2026-11-25)
O laudo APAC (folha 1) passou a usar a **imagem do formulário oficial** como fundo (`public/img/apac-fls1.png`, gerada do PDF que o João enviou) e a posicionar cada dado por cima (`ui/ApacView.js`), para ficar idêntico ao papel. As medidas são em pixels da imagem a 150 dpi (A4 = 1240 x 1754) e as divisórias das caixinhas de CNES, CNS, códigos, CEP e CPF/CNS do médico estão em `BORDAS`; para ajustar um campo, mexa só nesses números. Telefone com 9 dígitos não cabe nas 8 caixinhas: sai como texto corrido sobre a linha. Na janela de conferência, a opção **"Imprimir com o formulário de fundo"** (marcada) pode ser desmarcada para imprimir só os dados em formulário APAC já impresso. Campos 46–55 continuam em branco. Teste: `ui/ApacView.test.mjs`.


**Carimbo e documento do médico no APAC (2026-11-25).** Campo 45: opção "Imprimir carimbo de identificação" (marcada por padrão) imprime linha de assinatura + nome + "Médico" + conselho/número em letra pequena (6,5 pt), deixando espaço para assinar; desmarcada, o campo fica vazio para o carimbo físico. Campo 44: CPF e CNS do médico têm cada um o seu número; ao trocar o tipo o número troca junto. O CNS do médico digitado fica só neste aparelho (`localStorage` `apacMedicoCns`).

**Contraste no APAC (2026-11-25).** O nome do procedimento no SIGTAP não diz se é com ou sem contraste; em TC e ressonância o laudo acrescenta " - SEM CONTRASTE" / " - COM CONTRASTE" / " - COM E SEM CONTRASTE" ao nome (campos 19/22/25/…), como no pedido. Mesmo código com contrastes diferentes vira procedimentos separados.

## Endereço em campos, telefones e CNES (2026-11-26)
- **Paciente:** CEP, rua, número, complemento, bairro, cidade, UF e ponto de referência (`enderecoDet`, `utils/enderecoMedico.js`, `ui/CamposEndereco.js`). O texto de uma linha (`address`) é montado sozinho a partir das partes, então APAC, atestado, exames e receita seguem lendo `address`. O nome `enderecoDet` evita conflito com o `pac.endereco` (texto) do `ApacDialog`. Cadastro antigo (só uma linha) aparece preenchido no campo "Rua / logradouro" para nada se perder.
- **Telefones do paciente:** telefone com marca "tem WhatsApp" e contato de recado/responsável (nome, parentesco, telefone). A busca (e o índice `buscaChaves`, `VERSAO_INDICE = 2`) acha também pelo telefone do contato; cadastros antigos são reindexados na primeira abertura.
- **Local de atendimento:** mesmos campos de endereço (CEP, rua, número, complemento, bairro; cidade e UF como antes), telefone e segundo telefone com "(WhatsApp)", CNES ao lado do nome (7 números; em branco se não tiver). `endereco` continua sendo a linha "rua, número, complemento — bairro". Local antigo continua igual até ser editado.
- **Impressão:** `utils/cabecalhoLocal.js` (`linhasEmitente`) monta as linhas do EMITENTE na receita, no atestado e nos pedidos de exame. Só no módulo do médico (`semPadroes`) aparecem CEP, os dois telefones com "(WhatsApp)" e o CNES; unidade/hospital imprime exatamente como antes.
- **Busca de CEP: cache → BrasilAPI → ViaCEP de reserva** (`utils/buscaCep.js`, decisão do João em 2026-11-25/26). Cache no navegador (30 dias, até 200 CEPs, só CEP→rua/bairro/cidade/UF, nunca dado de paciente); se não houver, consulta a BrasilAPI e, só se ela falhar ou não achar, o ViaCEP (`https://viacep.com.br/ws/{cep}/json/`, sem chave). Para somar outro serviço (ex.: BuscaCEP, que pode exigir token) basta acrescentar um item em `PROVEDORES`. Com 8 números, consulta `https://brasilapi.com.br/api/cep/v2/{cep}` e preenche rua e bairro **só se estiverem vazios** (o que foi digitado vale) e **sempre atualiza cidade e UF** (o CEP define o município, decisão do João em 2026-12-05; falta o número). Só o CEP sai do sistema (sem cookies, sem referenciador, sem nome/CPF/ID); se a API falhar ou demorar (5 s) o cadastro segue à mão. Texto de privacidade pronto: docs/privacidade-apis-publicas.md. Regras do Firestore não mudaram.
- Testes: `enderecoMedico.test.mjs`, `cabecalhoLocal.test.mjs`, `locaisMedico.test.mjs`, `pacientesMedico.test.mjs`; navegador `prescricaoMedico.e2e.mjs`.

**Clique fora não fecha (2026-11-26).** Na receita e no pedido de imagem em página inteira, clicar na área cinza ao lado do cartão não fecha mais o módulo (como já era no laboratório e no atestado). Só os botões Voltar/Cancelar/X fecham.


## Calculadoras clínicas (nov/2026)
Aba **Calculadoras** (entre Exames e Envios): escores e fórmulas como apoio à decisão (Alvarado, CURB-65, CKD-EPI 2021 na 1ª etapa). Nada é gravado; copiar texto sai sem dados do paciente. Detalhes e plano: docs/calculadoras-clinicas-plano.md.

## Padrão de campos (decisão do João, 26/11/2026)
- **Sim/Não = interruptor**, não caixa de marcar: `<input type="checkbox" class="sw">` (CSS em `public/prescricao.html`). Não = cinza com "NÃO"; Sim = verde com "SIM", ou **vermelho** com `data-tom="risco"` (usado nas calculadoras quando o item soma pontos). Caixa de marcar comum só para escolher itens de uma lista (exames, medicamentos a incluir, seleção em tabela).
- **Campo numérico restrito ao tipo esperado:** `data-num="int"` (só dígitos), `"dec"` (dígitos e um separador decimal, vírgula ou ponto) ou `"decneg"` (aceita "-" no início). Vale também ao colar. Lógica em `public/src/ui/padroesCampos.js` (`sanitizarNumero`, `ligarCamposNumericos`, ouvinte único para a página toda). Campos com máscara (CPF, CEP, telefone) continuam com as próprias máscaras.
- Já aplicado: calculadoras, peso/altura do paciente (receita e cadastro), CNES, IBGE, peso/altura do LME, "Tem WhatsApp", filtros "arquivados", opções de envio digital, "Imprimir com o formulário de fundo" (APAC e LME). **Novo campo sim/não ou numérico deve seguir este padrão.** Telas da unidade (fila, triagem, internação) não foram alteradas.

## CPF, CNS, nome da mãe e endereço no LME e na APAC (2026-12-01)
- Um só leitor do cadastro: `utils/dadosSus.js` (`dadosPacienteSus`). Devolve CPF, CNS (só números), mãe, telefone, responsável/telefone do contato de recado e o endereço (campo 13 = "rua, número, complemento — bairro" do endereço em campos; sem ele, a linha antiga). Município, UF e CEP vêm só do endereço do **paciente** (antes a APAC usava cidade/UF do local de atendimento do médico, o que estava errado quando o paciente mora em outra cidade; cadastro antigo fica em branco para o médico preencher).
- **APAC** (`ui/ApacDialog.js`): vem preenchida com CNS (6), mãe (9), telefone (10), responsável e telefone (11/12), endereço (13), município (14), UF (16) e CEP (17). O código IBGE do município (15) vem da busca de CEP: a BrasilAPI não o informa, então depois dela o sistema pergunta só ao ViaCEP (mesmo CEP, nada mais) e só aceita o código se a cidade for a mesma; fica guardado no cadastro (`enderecoDet.ibge`, campo escondido) e no cache do CEP (`cepCache:v2`). Cadastro antigo sem IBGE: o médico digita ou refaz o CEP. Ao imprimir, `faltandoPacienteApac` avisa (SweetAlert2) o que o formulário exige e está vazio: CNS de 15 números, mãe, endereço, município, UF, CEP; o médico decide imprimir assim mesmo.
- **LME** (`ui/LmeDialog.js`): documento do paciente (campo 21) começa em **CPF** e, sem CPF no cadastro, em **CNS**; mãe (4), telefone 1 (20) e telefone 2 (o do contato de recado). O modelo nacional de LME não tem campo de endereço. `faltandoObrigatorios` agora também avisa se faltar CPF/CNS.
- Pedido de exames: o paciente passado ao `ExamModal` agora leva mãe, telefone, `enderecoDet` e contato (antes só levava `address`, então mãe e telefone saíam vazios na APAC).
- Testes: `dadosSus.test.mjs`, `lme.test.mjs`; navegador `prescricaoMedico.e2e.mjs` (APAC vem preenchida do cadastro).

### Botão "Completar código IBGE" (2026-12-05)
- Aba Pacientes, ao lado de "Buscar duplicados" (`completarIbgeDosPacientes` em `prescricaoApp.js`, lógica em `utils/completarIbge.js`). Lê todos os pacientes **só sob este pedido**, separa os que têm CEP de 8 números e não têm `enderecoDet.ibge`, consulta **cada CEP uma vez** (cache → BrasilAPI → ViaCEP) e mostra o resumo: quantos serão completados, quantos têm cidade diferente da do CEP (a cidade e a UF passam a ser as do CEP; o resumo mostra "antes → depois", então vale conferir se o CEP está certo) e quantos têm CEP não encontrado.
- Só grava depois do "Gravar códigos" (SweetAlert2); grava o código do município e a cidade/UF do CEP. Cadastros sem CEP não entram: o aviso lembra de preencher o CEP na ficha.
- Testes: `completarIbge.test.mjs`; navegador `prescricaoMedico.e2e.mjs`. No teste de navegador, as contagens fixas das calculadoras na página pública (`59 de 60 visíveis`) passaram a ser calculadas, para não quebrar a cada calculadora nova.

## Esquema do tratamento para o paciente (2026-12-01)
Botão **🗓️ Esquema** na receita (módulo do médico): imprime uma folha A4 "Seu tratamento" feita só com a posologia em blocos que a receita já guarda (nada a mais para digitar). Parte 1, **quadro do dia** (manhã, tarde, noite, ao deitar/madrugada) com a dose, o horário sugerido e o momento (jejum, após refeição); parte 2, **linha do tempo** com uma barra por medicamento (dias de duração; uso contínuo com seta; "só quando precisar" tracejado; dias da semana/intervalos em listras). Lógica em `utils/planoTratamento.js` (horários usuais: 4/4h 6-10-14-18-22-2h, 6/6h, 8/8h 6-14-22h, 12/12h 8-20h, 24/24h 8h; 1x ao dia = manhã ou segundo o momento; 2x = manhã e noite; 3x = manhã, tarde e noite; 4x = + ao deitar), desenho em `ui/PlanoTratamentoView.js`. Itens sem posologia em blocos (texto livre) aparecem em "Outras orientações da receita". A folha avisa que é resumo e que vale a receita. Horários são sugestões: o médico não escolhe horário na receita. Enviar pelo link seguro: ver "Envio do esquema" abaixo. Falta: incluir a folha junto da receita. Testes: `planoTratamento.test.mjs`; navegador: passo no `prescricaoMedico.e2e.mjs`.

**Finalidade no esquema (2026-12-04).** Ao clicar em 🗓️ Esquema abre uma janela (`ui/PlanoTratamentoDialog.js`) com um campo "Para que serve" por medicamento (até 80 caracteres, opcional). Vem **sugerido pela classe terapêutica** do catálogo (`item.catalog.therapeutic_class`, ex.: "C09C - …" → "Controlar a pressão e proteger o coração"; tabela de prefixos em `utils/finalidadeClasse.js`, prefixo mais longo vence, linguagem simples, **a conferir pelo João**); sem classe conhecida fica em branco; o médico edita à vontade. A finalidade aparece **só no esquema** ("Para: …" no quadro do dia, na linha do tempo e em "Só se precisar"), **nunca na receita impressa**, e não é gravada (fica no item só enquanto a receita está aberta). Testes: `finalidadeClasse.test.mjs`, `planoTratamento.test.mjs`, passo no e2e.

**Retorno e exames no rodapé do esquema (2026-12-04).** A mesma janela do 🗓️ Esquema tem, no fim, "Retorno" (data, componente `CampoData`) e "Exames para levar na volta" (texto livre, até 300 caracteres), ambos opcionais. Saem num quadro destacado ao fim da folha (`rodapeHtml` em `ui/PlanoTratamentoView.js`); sem preenchimento o quadro não aparece. Não vão para a receita e não são gravados. Teste: `ui/PlanoTratamentoView.test.mjs` e passo no e2e.

**Envio do esquema pelo link seguro (2026-12-04).** Na janela de impressão do 🗓️ Esquema (módulo do médico, fora do modo teste) aparece "Enviar ao paciente", igual ao da receita. Novo tipo de documento `esquema` no servidor (`TIPOS`/`ROTULO` em `functions/envioLinks.js`) e no cliente (`TIPOS_DOCUMENTO` em `utils/envioDigital.js`, rótulo na aba Envios). Sem lista estruturada (`resumo`) na página do link: só o PDF. Aviso: é um resumo, vale a receita. **Precisa publicar Functions + hosting.** Testes: `envioDigital.test.mjs`, `functions/envioLinks.test.js`.

**Letra maior no esquema (2026-12-04).** Interruptor "Letra maior" na janela do 🗓️ Esquema (`body.grande { zoom: 1.25 }` em `ui/PlanoTratamentoView.js`), para idosos; pode passar de uma folha. Não é gravado. Teste em `PlanoTratamentoView.test.mjs`.

**Refeições no esquema (2026-12-04).** O "momento" da dose agora é lido: "antes/após/durante o almoço, jantar, café da manhã ou ceia" põe a dose na coluna certa (café = manhã, almoço = tarde, jantar/ceia = noite) e a célula mostra o rótulo ("antes do almoço"). "Antes/após as refeições" com 2 doses/dia vira café + jantar; com 3, café + almoço + jantar (outras quantidades ficam como antes). Vale para 1x ou N vezes ao dia e dose única; intervalos em horas seguem os horários usuais. Função `quandoPorRefeicao` em `utils/planoTratamento.js`; testes em `planoTratamento.test.mjs`.

## Pedido de laboratório compacto: tela e impressão (2026-12-04)
Queixa: o pedido ocupava muito espaço e "explodia" para outra folha. Medido com 14 exames: a impressão já ia para 2 folhas.
- **Impressão** (`ui/LabExamView.js`): cada exame é uma linha (☐ nome ... TUSS e SUS empilhados em letra pequena); o TUSS não sai mais duas vezes (antes aparecia ao lado do nome e na coluna) e o SUS não quebra em 3 linhas. Com **mais de 8 exames** a lista vai em **duas colunas**. O aviso sobre TUSS/SIGTAP virou nota de rodapé de 2 linhas; caixas do paciente/indicação e espaço da assinatura menores. Nomes passam por escape de HTML. Resultado: **14 e 30 exames = 1 folha; 45 exames = 2 folhas** (antes 2, 2 e 3). O conteúdo impresso é o mesmo (nome, TUSS, SUS, observação por exame, indicação/CID, observações de coleta).
- **Tela** (`ui/LabExamModal.js`, `public/css/prescricao-base.css`): cabeçalho e rodapé mais baixos, "Exame personalizado" em uma linha (nome, TUSS, +), categorias mais baixas, exame selecionado em **1 linha** (nome, códigos e categoria; a observação só aparece abaixo quando existe). Em tela de 1280x800 passou de 7 para 13 exames visíveis na lista, e a página inteira cabe sem rolar.
- **Várias folhas**: o pedido impresso é uma tabela de layout; o `thead` (cabeçalho da unidade, título, emitente e paciente) e o `tfoot` (assinatura, local/data e rodapé) **se repetem em toda folha**, para cada página ter identificação do paciente e espaço de assinatura. Os grupos (Bioquímica etc.) ficam sem nome na folha: só um espacinho separa um grupo do outro (o exame personalizado continua em cor âmbar). O quadro de indicação/CID e a lista ficam só no corpo (1ª folha em diante). Conferido com 45 exames (2 folhas).
- Teste: `tests/browser/prescricaoMedico.e2e.mjs` confere TUSS/SUS na mesma linha e que 14 exames cabem em 1 folha. Só hosting. Pedido de imagem não foi alterado.

**Trocar o local do cabeçalho ao imprimir (2026-12-05).** Na janela "Documentos desta prescrição" (`ui/PrintDocumentsDialog.js`), quando o médico tem 2 ou mais locais, aparece no topo o seletor "Local do cabeçalho" (começa no local "Em uso"). Ao imprimir, se escolheu outro, `PrescriptionModal.onTrocarLocal` (definido em `prescricaoApp.js`) torna esse o local "Em uso" (gravado na conta, como no cadastro), refaz o cabeçalho (`prepararEmitente`) e a receita sai com endereço, telefones e logotipos dele; o histórico registra o mesmo local. Com 1 local ou em unidade/hospital o seletor não aparece. Só para a receita (atestado e exames seguem usando o local em uso). Teste: `tests/browser/printDocuments.e2e.mjs`.

## Histórico de medidas: sinais vitais e antropometria (2026-12-05)
- Cada paciente guarda uma lista `medidas` no próprio cadastro (JSON; sem coleção nova, sem mudança nas regras): `{ data, peso, altura, pc (perímetro cefálico), pa, fc, fr, temp, sat, glicemia, obs }`, mais recente primeiro, até 300 registros (`utils/medidasPaciente.js`). No mesmo dia, uma nova medida completa o registro daquele dia.
- **Peso e altura atuais (`weight`/`height`, usados em receita, atestado, calculadoras e LME) são sempre a medida mais recente do histórico** (`sincronizarMedidas`, chamada por `normalizarPaciente`). Cadastro antigo (só peso/altura e as datas) vira o primeiro registro, sem inventar data (o aviso "peso sem data" continua). Mudar o peso ou a altura na ficha, na receita ou no cadastro rápido grava o valor também no histórico; medida retroativa (data mais antiga) não vira a atual; apagar o registro mais recente faz o atual voltar para o anterior. Apagar o campo de peso na ficha não apaga o histórico (apague o registro).
- Ficha do paciente › "Medidas e sinais vitais": tabela paginada (10 por página) com IMC calculado, formulário "Registrar medida" (data pelo campo de data padrão) e ✕ para apagar (SweetAlert2). Registrar/apagar atualiza só o quadro, sem perder o que está digitado na ficha.
- Os valores dos sinais vitais são só registro: nada é interpretado nem gera alerta (conteúdo clínico é decisão do João). Entram na exportação dos dados do paciente (LGPD).
- Testes: `medidasPaciente.test.mjs`; navegador `prescricaoMedico.e2e.mjs`.

## Dados clínicos: alergias e comorbidades com data e situação (2026-12-05)
- Cada alergia ou comorbidade é uma linha em `dadosClinicos` no cadastro do paciente: `tipo` (alergia/comorbidade), `nome`, `data`, `situacao` (ativa, latente ou resolvida), `fim` (só se resolvida) e `obs`. Código: `utils/dadosClinicos.js` (testes `dadosClinicos.test.mjs`); quadro "Dados clínicos" na ficha (`#quadro-clinicos`, tabela paginada + formulário).
- O campo de texto `allergies` continua existindo (alerta vermelho, aviso ao prescrever, receita) e é **derivado**: alergias ativas e latentes. Alergia resolvida sai do alerta, mas fica guardada.
- Cadastros antigos: o texto de `allergies` vira linhas ativas sem data. Tirar um nome do campo "Alergias" e salvar o marca como `resolvida` (nada é apagado); digitar de novo reativa.
- Comorbidades ficam só no registro (não entram em alertas).
- `lerPaciente()` preserva `medidas` e `dadosClinicos` ao salvar a ficha (antes o histórico de medidas poderia ser perdido).
