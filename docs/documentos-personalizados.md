# Documentos personalizados do médico (aba "Documentos")

Primeira entrega (dezembro/2026). No módulo Prescrição (médico sem unidade) há uma aba **Documentos**, ao lado de Exames. Ela reúne formulários preenchíveis que viram uma folha impressa com o cabeçalho do local de atendimento (o mesmo do atestado).

## O que existe
- **Curva glicêmica** (`curva-glicemica`): grade em branco para o paciente anotar a glicemia.
  - Modelo *diária*: de 1 a 31 dias × momentos que o médico marca (jejum, após café/almoço/jantar, antes do almoço e do jantar, ao deitar, madrugada). O médico escolhe se a medida depois da refeição é **1 h ou 2 h após** e pode digitar **outros horários** (ex.: 15h, 22h).
  - Modelo *teste de tolerância*: uma linha com os tempos em minutos digitados pelo médico (padrão "0, 60, 120") e um campo livre "carga de glicose" (o médico define).
- **Curva pressórica** (`curva-pressorica`): de 1 a 31 dias × períodos (manhã, tarde, noite) × 1 a 3 medidas por período (**padrão 3**), hora e, se marcado, frequência cardíaca.
- Cada folha tem o nome do paciente (conforme "Nome do paciente na impressão" de Meu cadastro) e a idade, se o paciente estiver cadastrado, e um campo opcional de orientações.
- Botões **Imprimir** e **Copiar texto**; nome do paciente é obrigatório. Cada impressão grava uma linha em `user_profiles/{uid}/documentos_emitidos` (valores do formulário + texto); a lista "Últimos documentos" é paginada (10 por página) e tem **Copiar texto** e **Reimprimir** (reabre o formulário com os mesmos valores).
- Excluir um paciente apaga também os documentos dele. A tela some o formulário e a lista quando fecha por inatividade (10 minutos).

## Decisões e limites
- **Cada curva é um documento e uma folha própria** (impressão separada, histórico separado).
- **Só estrutura**: a folha sai em branco. Nenhum valor de referência, meta ou interpretação (conteúdo clínico é decisão do João). O teste `documentosPersonalizados.test.mjs` garante que o HTML não traz esses números.
- Não há "enviar ao paciente" ainda: o envio digital aceita só receita, atestado, exame e esquema (`functions/envioLinks.js`, `TIPOS`); acrescentar um tipo "documento" exige mexer nas Functions.
- Sem editor livre de modelos e sem campos personalizados criados pelo médico ainda (próxima etapa, ver abaixo).

## Código
- `public/src/utils/documentosPersonalizados.js` (dados dos tipos, validação, grade, HTML, texto e registro; sem Firebase) + teste.
- `public/src/ui/DocumentosView.js` (lista e formulário) + teste.
- `public/src/prescricaoApp.js` (`htmlAbaDocumentos`, `imprimirDocumento`, `htmlHistoricoDocumentos`), serviço em `services/medicoSoloService.js` (`registrarDocumento`, `listarDocumentosRecentes`), regra `documentos_emitidos` em `firestore.rules` (**publicar as regras**).
- Navegador: `tests/browser/prescricaoMedico.e2e.mjs` (passo "documentos").
- Para criar um tipo novo: acrescentar a entrada em `TIPOS_DOCUMENTO` e a sua grade em `montarGrade`, com testes.

## Próximas etapas (a combinar com o João)
1. Construtor de modelos próprios: o médico cria um documento com campos (texto, data, número, sim/não, lista) e variáveis do paciente, salvo em `user_profiles/{uid}/modelos_documento`.
2. Envio ao paciente (link seguro) e documentos do paciente na ficha (aba Pacientes).
3. Uso na clínica particular.
