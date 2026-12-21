# Módulo de calculadoras clínicas: plano de desenho e andamento

Data: 26/11/2026. **Etapa 1 feita** (ver seção 10); o restante segue como plano. Este documento organiza o desenho e as decisões do João. Todo conteúdo clínico (itens, pontos, faixas, referências) é decisão dele e entra como **"a conferir"** até ele revisar com a fonte original.

## 1. Para que serve
Ajudar o médico a **organizar o raciocínio diagnóstico e de risco** com escores e fórmulas conhecidos (ex.: Alvarado para apendicite, critérios ACR/EULAR para gota). A calculadora **apoia, nunca decide**: o resultado não é diagnóstico.

## 2. Onde se encaixa no app (o que já existe)
- O módulo do médico (`public/prescricao.html` + `public/src/prescricaoApp.js`) tem as abas `ABAS`: Receita, Atestado, Exames, Envios, Pacientes, Locais, Meu cadastro.
- **Proposta: nova aba "Calculadoras"** (entre Exames e Envios). Mesmo padrão das outras abas (`htmlAbas`, `abrirAba`).
- Reaproveitar o que já existe, sem criar nada paralelo:
  - Paciente: `ui/PacienteLookup.js` (busca), `ui/PainelPaciente.js` (cadastro lateral), `utils/pacientesMedico.js` (nascimento, sexo, peso com data, altura, alergias), `utils/idade.js` (idade em anos/meses/dias).
  - Data: `ui/CampoData.js`. Avisos/confirmações: só SweetAlert2 (`ui/dialogos.js`). Listas: sempre paginadas (`paginacao.js`).
  - CID-10: `ui/CidSearch.js` / `utils/cidPedido.js` (`inserirCidNaJustificativa`) para levar o resultado à hipótese diagnóstica.
- Regra do app: **calculadora funciona com ou sem paciente** (digitando os valores à mão). Escolher paciente só **preenche** idade, sexo, peso, altura (o médico confere e pode alterar).

### Integração com paciente (preenchimento automático)
| Dado do cadastro | Uso na calculadora |
|---|---|
| Nascimento → idade | escores com faixa etária (Wells, CURB-65, CHA2DS2-VASc, HEART), pediatria |
| Sexo | CKD-EPI, Cockcroft-Gault, Child, CHA2DS2-VASc, FIB-4 (não usa) |
| Peso (com data) | Cockcroft-Gault, IMC; aviso se peso tem 6 meses ou mais (já existe a regra) |
| Altura | IMC, superfície corporal |
| Alergias | **não entram** em cálculo; só ficam visíveis (vermelho) como em todo o módulo |

Campo preenchido automaticamente fica marcado ("do cadastro") e editável.

### Integração com receita, atestado e pedido de exames
Botões ao final do resultado (todos opcionais, sempre com pré-visualização editável):
1. **Copiar texto do resultado** (ex.: "Escore de Alvarado: 7/10 (risco alto). Itens: ... Fonte: Alvarado, 1986. Apoio à decisão."): para colar no prontuário. Não grava nada.
2. **Usar na justificativa/hipótese do pedido de exames** (reaproveita `inserirCidNaJustificativa`): ex.: "Suspeita de apendicite aguda (Alvarado 7)".
3. **Sugerir CID-10** relacionado (campo opcional do cadastro da calculadora, ex.: K35; é sugestão, o médico escolhe).
4. Fase posterior: levar para o **atestado** (campo de observação) e para a receita (não prevista de início, para não misturar com a prescrição).

## 3. Estrutura de dados padronizada (cada calculadora = 1 arquivo de dados)
Pasta nova `public/src/data/calculadoras/` (um arquivo por calculadora + `index.js`), no mesmo espírito de `doseMaxima.js`/`regrasClinicas.js`: dado separado do código, cada linha com fonte e `status: 'a_conferir'`.

```js
{
  id: 'alvarado',                 // slug estável
  nome: 'Escore de Alvarado',
  tipo: 'escore',                 // 'escore' (soma de pontos) | 'formula' | 'criterios' (classificação sim/não)
  especialidades: ['urgencia', 'cirurgia'],
  finalidade: 'Estimar a probabilidade de apendicite aguda em dor abdominal.',
  populacao: 'Adultos e crianças com dor abdominal suspeita de apendicite.',   // quando NÃO usar também
  naoUsarSe: ['Gestante (menos validado)'],
  itens: [
    { id: 'migracao', rotulo: 'Dor que migra para a fossa ilíaca direita', tipo: 'sim_nao', pontos: 1 },
    { id: 'leuco',    rotulo: 'Leucocitose (>10.000/mm³)', tipo: 'sim_nao', pontos: 2 },
    // tipos de item: sim_nao | escolha (opções com pontos) | numero (com unidade e faixas) | do_paciente (idade, sexo, peso, altura)
  ],
  faixas: [                       // interpretação do total
    { de: 0, ate: 4, rotulo: 'Baixa probabilidade', conduta: 'texto curto a conferir' },
    { de: 5, ate: 6, rotulo: 'Intermediária', conduta: '...' },
    { de: 7, ate: 10, rotulo: 'Alta probabilidade', conduta: '...' },
  ],
  resultadoMax: 10,
  cid10Sugeridos: ['K35'],
  fontes: [{ citacao: 'Alvarado A. Ann Emerg Med 1986;15:557-64', link: 'https://pubmed.ncbi.nlm.nih.gov/?term=...' }],
  versao: '1', atualizadoEm: '2026-11-26',
  aviso: 'Apoio à decisão. Não substitui o julgamento clínico. A conferir.',
  licenca: 'Escore publicado; fórmula livre. Texto próprio, sem copiar site/app comercial.',
  status: 'a_conferir',          // só João muda para 'revisado'
  casosTeste: [                   // exemplos que o código confere sozinho
    { entrada: { migracao: true, leuco: true }, total: 3 },
  ],
}
```
- **Fórmulas** (ex.: CKD-EPI, Cockcroft-Gault, IMC): mesmo cabeçalho, mas em vez de `itens/faixas` têm `entradas` (com unidade e limites plausíveis), `calcular(valores)` e `faixas` opcionais. Sempre com `casosTeste` (exemplos publicados no artigo).
- Código: motor puro em `public/src/utils/calculadoras.js` (soma, faixas, validação de limites; testes `calculadoras.test.mjs`), tela em `public/src/ui/CalculadoraView.js`. Um teste automático confere que **todo arquivo de dados tem fonte, versão, aviso e casos de teste**, e que os pontos somam o máximo declarado.
- Boas regras de tela: unidade sempre visível, faltou item = resultado "incompleto" (não chuta zero), valor fora do plausível = aviso, resultado sempre mostra **itens marcados + fonte + versão + "a conferir"**.

## 4. Lista inicial sugerida (por especialidade)
Referências em formato de citação; quando a calculadora for implementada, cada link será conferido contra a fonte. Para localizar: `https://pubmed.ncbi.nlm.nih.gov/?term=` + título.
**Primeira leva (10, sugerida):** Alvarado, ACR/EULAR gota, CURB-65, Wells (TEP), CHA2DS2-VASc, qSOFA, Glasgow, CKD-EPI 2021, IMC/superfície corporal, Centor/McIsaac.

| Especialidade | Calculadora | Tipo | Referência original |
|---|---|---|---|
| Urgência/cirurgia | **Alvarado** (apendicite) | escore | Alvarado A. Ann Emerg Med 1986;15:557 |
| Urgência/cirurgia | RIPASA ou AIR (apendicite, alternativas) | escore | Chong 2010 (RIPASA); Andersson 2008 (AIR) |
| Urgência | **qSOFA** (suspeita de sepse) | escore | Singer, JAMA 2016;315:801 (Sepsis-3) |
| Urgência | **Glasgow** (consciência) | escore | Teasdale & Jennett, Lancet 1974;2:81 |
| Urgência | HEART (dor torácica) | escore | Six, Neth Heart J 2008;16:191 |
| Urgência | Ottawa tornozelo/joelho | regra | Stiell, Ann Emerg Med 1992 / JAMA 1996 |
| Urgência | Canadian CT Head | regra | Stiell, Lancet 2001;357:1391 |
| Clínica médica | **CURB-65** (pneumonia) | escore | Lim, Thorax 2003;58:377 |
| Clínica médica | **Wells TEP**; Wells TVP; PERC | escore | Wells, Thromb Haemost 2000;83:416; Wells, NEJM 2003;349:1227; Kline, J Thromb Haemost 2008;6:772 |
| Clínica médica | **CHA2DS2-VASc**; HAS-BLED | escore | Lip, Chest 2010;137:263; Pisters, Chest 2010;138:1093 |
| Clínica médica | **CKD-EPI 2021** (TFG); Cockcroft-Gault | fórmula | Inker, NEJM 2021;385:1737; Cockcroft & Gault, Nephron 1976;16:31 |
| Clínica médica | FIB-4 (fibrose hepática); Child-Pugh; MELD-Na | escore/fórmula | Sterling, Hepatology 2006;43:1317; Pugh 1973; Kim, NEJM 2008;359:1018 |
| Clínica médica | Risco cardiovascular global (diretriz brasileira SBC) | fórmula | Diretriz de Dislipidemias da SBC (a conferir edição vigente) |
| Clínica médica | Correção de cálcio, ânion gap, Na corrigido, osmolaridade, LDL (Friedewald/Martin) | fórmula | Livros-texto; Martin, JAMA 2013;310:2061 |
| Reumatologia | **Critérios ACR/EULAR 2015 de gota**; AR 2010 (ACR/EULAR); fibromialgia ACR 2016 | critérios | Neogi, Arthritis Rheumatol 2015;67:2557; Aletaha, Arthritis Rheum 2010;62:2569; Wolfe, Semin Arthritis Rheum 2016;46:319 |
| Garganta/ORL | **Centor/McIsaac** (amigdalite estreptocócica) | escore | Centor, Med Decis Making 1981;1:239; McIsaac, CMAJ 1998;158:75 |
| Pediatria | IMC e peso/estatura por idade (curvas OMS) | fórmula+tabela | OMS (tabelas LMS; precisam ser importadas e conferidas) |
| Pediatria | Apgar; Silverman-Andersen; Glasgow pediátrico; PECARN (TCE) | escore/regra | Apgar 1953; Silverman 1956; Kuppermann, Lancet 2009;374:1160 |
| Ginecologia/obstetrícia | Idade gestacional e DPP (regra de Naegele); Bishop | fórmula/escore | Livros-texto; Bishop, Obstet Gynecol 1964;24:266 |
| Cardiologia (pré-op) | RCRI (Lee) | escore | Lee, Circulation 1999;100:1043 |
| Psiquiatria | PHQ-9, GAD-7, AUDIT (OMS) | questionário | Kroenke 2001 (PHQ-9); Spitzer 2006 (GAD-7); OMS/AUDIT 2001 |
| Neurologia | NIHSS; ABCD2 | escore | Brott, Stroke 1989;20:864; Johnston, Lancet 2007;369:283 |

## 5. Cuidados
**Clínicos**
- Aviso fixo em toda calculadora: "Apoio à decisão clínica. Não substitui o julgamento do médico. Conteúdo a conferir."
- Mostrar **população e quando não usar**; escore aplicado fora da população validada vira aviso.
- Mostrar a **versão e a data** da regra (diretrizes mudam: ex.: CKD-EPI 2009 → 2021).
- Não dar conduta terapêutica nem dose a partir do resultado (isso é da prescrição, já com dose máxima e regras próprias). Texto de "conduta" por faixa só se João decidir e com a fonte.
- Nunca gravar `diagnóstico` a partir do resultado: só texto sugerido, editável.

**Direitos autorais e licença**
- Fórmulas e critérios publicados em artigos não são "copiáveis" como texto, mas **o texto, as telas e as tabelas de sites/apps** (MDCalc, UpToDate etc.) são protegidos: escrever rótulos **com palavras próprias** e citar o artigo original; nunca copiar de sites comerciais.
- **Instrumentos com licença**: não incluir sem autorização: **MMSE** (direitos da PAR), **MoCA** (licença para uso clínico/treinamento), **Epworth** (licenciado pela Mapi), escalas de dor/qualidade de vida de editoras. PHQ-9/GAD-7 são de uso livre (Pfizer renunciou aos direitos), mas conferir a nota de uso vigente. Antes de cada escala: verificar a licença e registrar no campo `licenca`.
- Tabelas da OMS e diretrizes de sociedades (SBC, ACR/EULAR): citar a fonte; conferir termos de uso/atribuição.
- Mesma postura do restante do app: sem contornar bloqueios de site, só fontes que permitem; PDFs baixados à mão pelo João.

**LGPD (orientação técnica, não parecer jurídico)**
- Resultado com paciente identificado é **dado de saúde (sensível)**. Padrão proposto: **não gravar nada** (calcula, mostra, copia). Gravar só se o médico clicar "Salvar no prontuário do paciente".
- Se gravar: em `user_profiles/{uid}/pacientes/{id}/calculos/{id}` (só o dono lê, como o resto), com data, calculadora+versão, itens marcados e total; sem enviar a serviço externo; aparecer no histórico paginado com o "olho" de dados sensíveis; entra na **Exportar dados** e na exclusão do paciente.
- Sem rastreamento de uso por paciente em nenhum serviço de análise.

## 6. Etapas sugeridas (depois da aprovação do João)
1. Motor + tela + 3 calculadoras de exemplo (Alvarado, CURB-65, CKD-EPI) com testes e casos publicados.
2. Preenchimento pelo cadastro do paciente, copiar texto, levar para justificativa do pedido de exames.
3. Primeira leva (10) com revisão do João item por item.
4. Salvar no histórico do paciente (se ele quiser), mais especialidades.
5. Tela Super Admin para ver/revisar o catálogo (marcar "revisado"), como já existe para outros catálogos.

## 7. Decisões que dependem do João
1. Aba **"Calculadoras"** no módulo do médico: de acordo? (Alternativa: botão dentro da receita/pedido de exames.)
2. A primeira leva de 10 está boa? O que entra/sai? Quais especialidades vêm primeiro?
3. Mostrar **"conduta sugerida"** por faixa ou só o resultado e a interpretação? (Sugestão: só interpretação, sem conduta.)
4. **Gravar resultado** no paciente? (Sugestão: começar sem gravar; só "Copiar texto" e levar à justificativa.)
5. Quem revisa o conteúdo clínico e como marcar "revisado" (só João)?
6. Também no módulo de unidade (hospital/clínica) ou só no módulo do médico no início?
7. Pediatria: aceita importar as tabelas da OMS (curvas) numa etapa própria?
8. Aceita a regra "sem licença confirmada, não entra" (MMSE, MoCA, Epworth ficam de fora)?

## 8. Decisões do João (26/11/2026)
1. Aba "Calculadoras" no módulo do médico: **aprovado**.
2. Primeira leva de 10 (Alvarado, gota ACR/EULAR 2015, CURB-65, Wells TEP, CHA2DS2-VASc, qSOFA, Glasgow, CKD-EPI 2021, IMC/superfície corporal, Centor/McIsaac): **aprovada**.
3. Mostrar só **resultado e interpretação**, sem "conduta sugerida".
4. **Não gravar** o resultado no paciente (só copiar texto e levar à justificativa). Assim a etapa 4 do plano (salvar no histórico) fica **fora do escopo**.
5. **Somente no módulo do médico** (não no da unidade).
Pendentes (não respondidos): quem revisa e marca "revisado" (assumido: só João), importar tabelas da OMS na pediatria, regra "sem licença confirmada não entra".
Próximo passo quando João pedir: etapa 1 (motor + tela + Alvarado, CURB-65 e CKD-EPI com testes).

## 9. Inspiração no estilo do MDCalc, sem copiar (decisão do João, 26/11/2026)
João gosta da abordagem do MDCalc. Vale **a ideia de organização**, não o conteúdo nem o visual:
- **Pode inspirar (ideias não são protegidas):** formulário simples com resultado visível já na mesma tela; blocos "Quando usar", "Como interpretar", "Cuidados/limitações", "Fórmula ou critérios" e "Referências"; resultado com a faixa destacada e a pontuação item a item; busca e favoritos.
- **Não pode copiar:** textos, rótulos, dicas, tabelas, imagens, ícones, layout/identidade visual e a lista curada de calculadoras do MDCalc. Escrever tudo com palavras próprias a partir do **artigo original**, no visual do próprio app (mesmos componentes e cores do módulo do médico).
- **Como garantir:** cada texto vem do artigo/diretriz citado em `fontes`; não abrir o MDCalc para redigir; revisão do João antes de "revisado".
- **Estrutura de cada página de calculadora (proposta):** 1) Para que serve e quando não usar; 2) Campos (com "do cadastro" quando vier do paciente); 3) Resultado + interpretação (sem conduta); 4) Como foi calculado (itens marcados); 5) Cuidados; 6) Fontes, versão e "a conferir"; 7) Copiar texto / levar à justificativa.
- **Extras que combinam com o estilo (opcionais, para depois):** busca por nome/sigla/especialidade e favoritos do médico (guardados no perfil dele, sem dado de paciente).

## 10. Etapa 1 feita (26/11/2026)
- **Aba "Calculadoras"** no módulo do médico (`prescricaoApp.js`: `htmlAbaCalculadoras`, `ligarCalculadoras`; tela em `ui/CalculadorasView.js`). Lista com busca (nome, finalidade, especialidade) e paginação; cada calculadora abre com finalidade, população, campos, resultado ao vivo, cuidados, fontes (link de busca no PubMed), versão e aviso.
- **Motor** `utils/calculadoras.js` (soma de pontos e fórmula, campos numéricos vazios deixam o resultado "incompleto", valor fora do esperado vira erro, avisos de população, `textoResultado`, `validarCalculadora`). Testes: `calculadoras.test.mjs`, `ui/CalculadorasView.test.mjs`; navegador: bloco "calculadoras" em `tests/browser/prescricaoMedico.e2e.mjs`.
- **Dados** em `public/src/data/calculadoras/` (um arquivo por calculadora + `index.js`): `alvarado.js`, `curb65.js`, `ckdepi2021.js`, todos `status: 'a_conferir'` (só o João muda para `revisado`) com casos de teste. O teste automático recusa arquivo sem fonte com link, sem aviso, com pontuação máxima errada ou faixas com buraco.
- **Paciente (opcional):** escolher um paciente preenche só idade e sexo (e peso/altura, onde a calculadora pedir), marcados "do cadastro" e editáveis. **Nada é gravado** (nem no paciente, nem no banco); ao reabrir a aba tudo começa limpo.
- **Copiar texto para o prontuário:** resultado, itens que pontuaram, fonte, versão e aviso. **Sem nome ou dado do paciente.**
- **Ainda não feito:** levar o resultado para a justificativa do pedido de exames/atestado, sugestão de CID, as outras 7 calculadoras da primeira leva, favoritos.
- **Pontos para o João conferir nas 3 calculadoras:** (1) Alvarado: temperatura "acima de 37,3 °C" e faixas 0-4 / 5-6 / 7-10; (2) CURB-65: limite de ureia (7 mmol/L, escrito como cerca de 42 mg/dL de ureia ou nitrogênio ureico acima de 19 mg/dL) e faixas 0-1 / 2 / 3-5 (sem percentuais de mortalidade, de propósito); (3) CKD-EPI 2021: estágios KDIGO G1-G5 (a classificação só vale com marcador de lesão por mais de 3 meses nos estágios G1 e G2).

## 11. Segunda leva feita (26/11/2026): as outras 7 da primeira leva (8 calculadoras)
Arquivos novos em `public/src/data/calculadoras/`: `gota.js` (ACR/EULAR 2015), `wells-tep.js`, `chads-vasc.js`, `qsofa.js`, `glasgow.js`, `imc.js` e `superficie-corporal.js` (Mosteller; o IMC e a superfície corporal são duas calculadoras), `centor-mcisaac.js`. Agora são **11** calculadoras; a lista tem 10 por página. Todas `a_conferir`, sem percentuais de risco e sem conduta.

Recursos novos do motor (`utils/calculadoras.js`), todos testados: pontos **negativos** (`pontuacaoMinima`; ácido úrico baixo na gota, idade na Centor/McIsaac), pontos **decimais** (Wells, escritos com vírgula), `padrao` em campos de escolha (campo que não precisa ser escolhido), `regras` em ordem (idade no CHA2DS2-VASc e no McIsaac: vale a primeira que bater), `desvios` (critério de entrada e critério suficiente da gota decidem a classificação sem mostrar total), `notas`, e fórmulas sem faixas (superfície corporal). As faixas do escore passaram a valer pelo limite inferior (`de`).

**Pontos para o João conferir (conteúdo clínico):**
1. **Gota:** pesos de cada item e corte 8; critério de entrada; **critério suficiente** (cristais de urato no líquido sinovial **ou em tofo**) classificando sem somar; pontos do ácido úrico (<4 = -4; 4 a <6 = 0; 6 a <8 = 2; 8 a <10 = 3; ≥10 = 4) e líquido sinovial negativo = -2. São critérios de **classificação**, não de diagnóstico (avisado na tela).
2. **Wells (EP):** pesos (3; 3; 1,5; 1,5; 1,5; 1; 1), faixas <2, 2 a 6, >6 (no código: 0, 2 e 6,5 como limites) e a nota do modelo de dois níveis (corte 4).
3. **CHA2DS2-VASc:** pesos, idade 65-74 = 1 e ≥75 = 2, sexo feminino = 1; faixas 0 / 1 / ≥2 e a frase sobre o ponto do sexo feminino isolado (diretriz ESC 2020). Sem texto de anticoagulação (sem conduta).
4. **qSOFA:** limites FR ≥22, PAS ≤100 mmHg e alteração de consciência (Glasgow <15); corte ≥2.
5. **Glasgow:** descrições das respostas (palavras próprias) e faixas 3-8 / 9-12 / 13-15.
6. **IMC:** pontos de corte da OMS (18,5; 25; 30; 35; 40). **Superfície corporal:** Mosteller (raiz de peso × altura / 3600); altura em cm, como no cadastro do paciente.
7. **Centor/McIsaac:** idade 3-14 = +1, 15-44 = 0, ≥45 = -1; faixas (-1 a 1 / 2-3 / ≥4) são rótulos qualitativos meus, sem percentuais; aviso para menor de 3 anos.
Pendente (conferir quando cada uma for revisada): os links são buscas no PubMed pelo título; trocar por DOI/PMID quando o João confirmar.

## 12. Pedido do João (26/11/2026): Wells para TVP e critérios de classificação reumatológicos
Pesquisa feita nas fontes abertas (resumos e texto de artigos). **Verificado diretamente em texto de artigo:** LES 2019 (pesos de todos os itens, 51 pontos, corte 10) e Wells TVP (tabela dos itens e das faixas). **Confirmado só por resumos de buscas (várias fontes concordando):** AR 2010 (pesos, corte 6) e Behçet ICBD 2014 (pesos 2/2/2/1/1/1 e patergia 1, corte 4). **Não consegui abrir o texto completo** dos artigos de AR 2010 e ICBD 2014 (o site bloqueia robôs; não contornei): os detalhes de definição (limites de "positivo baixo/alto" na AR; exemplos de lesões no Behçet) vêm de memória e de resumos, por isso estão marcados "a conferir". Para fechar com certeza, o João pode baixar os PDFs à mão.

Calculadoras novas (agora 16): `wells-tvp.js`, `ar-2010.js`, `behcet-icbd.js`, `behcet-isg.js` (critério clássico de 1990: úlcera oral obrigatória + 2 de 4) e `les-2019.js`. Motor: `desvios` passam a receber os pontos por campo e o total (usado no LES: 10 pontos sem nenhum critério clínico não classifica).

**Pontos para o João conferir:**
1. **Wells TVP:** usei os 10 itens da versão de 2003 (inclui "TVP já documentada"; a de 1997 tinha 9) e faixas ≤0 / 1-2 / ≥3. A versão em dois níveis (provável/improvável) **não foi encontrada** nas fontes e não está incluída.
2. **AR 2010:** pontos das articulações (1 grande = 0; 2-10 grandes = 1; 1-3 pequenas = 2; 4-10 pequenas = 3; >10 com ≥1 pequena = 5), sorologia (0/2/3; alto = mais de 3x o limite superior), provas inflamatórias (0/1), duração ≥6 semanas (1), corte 6; critério de entrada (sinovite) e a regra da doença erosiva típica classificando sem somar.
3. **Behçet ICBD 2014:** pesos e corte 4; patergia opcional. **ISG 1990:** úlcera oral recorrente (≥3 vezes em 12 meses) obrigatória mais 2 de 4.
4. **LES 2019:** pesos de todos os domínios (somam 51), FAN ≥1:80 como entrada e corte 10. **Atenção (já confirmada na seção 13):** a exigência de "pelo menos 1 critério clínico" é a minha lembrança do quadro oficial; a leitura automática do artigo não mostrou essa frase. Conferir no PDF.

**Outras doenças reumatológicas (proposta, ainda não feitas):** SLICC 2012 (LES, alternativa), Sjögren ACR/EULAR 2016, esclerose sistêmica ACR/EULAR 2013, artrite psoriásica CASPAR 2006, espondiloartrite axial ASAS 2009, polimialgia reumática EULAR/ACR 2012, arterite de células gigantes ACR/EULAR 2022, miopatias inflamatórias EULAR/ACR 2017, síndrome antifosfolípide ACR/EULAR 2023, vasculites ANCA ACR/EULAR 2022, fibromialgia ACR 2016, SAPHO/Kawasaki fora por ora. Cada uma exige pesquisar a fonte e conferir; o João escolhe quais primeiro.

## 13. Critérios mais recentes do ACR/EULAR (26/11/2026)
O João lembrou que existem critérios mais novos (páginas do Colégio Americano de Reumatologia e da Sociedade de Reumatologia do DF). Conferi **diretamente nos PDFs oficiais do ACR** (baixados e lidos como texto):

**Versões já eram as atuais (conferidas contra o PDF):** AR 2010 (tabela e notas), LES 2019 (pesos, 51 pontos, corte 10), gota 2015 (tabela). **Confirmado:** o LES exige **pelo menos 1 critério clínico** além dos 10 pontos (Figura 2 do artigo); a nota "a conferir" foi trocada.

**Calculadoras novas (agora 25):** `ssc-2013` (esclerose sistêmica, corte 9, maior valor por categoria, critério suficiente de 9), `sjogren-2016` (corte 4, entrada e exclusões), `pmr-2012` (polimialgia, corte 4 ou 5 com ultrassom opcional, idade ≥50, ombros e PCR/VHS obrigatórios), `gca-2022` (arterite de células gigantes, ≥50 anos, corte 6), `takayasu-2022` (≤60 anos e imagem obrigatórias, corte 5), `gpa-2022` (corte 5), `mpa-2022` (corte 5), `egpa-2022` (corte 6) e `saf-2023` (síndrome antifosfolípide: entrada clínica + aPL, e **≥3 pontos clínicos E ≥3 laboratoriais**, o motor usa dois subtotais).

**Valores com sinal negativo (vasculites 2022), lidos no resumo do artigo:** GPA: p-ANCA/anti-MPO −1 e eosinófilos ≥1×10⁹/L −4; MPA: sinais sinonasais −3, c-ANCA/anti-PR3 −1, eosinófilos −4; EGPA: c-ANCA/anti-PR3 −3, hematuria −1. Pré-requisito das vasculites: diagnóstico de vasculite de pequenos/médios vasos depois de excluir imitadores (campo obrigatório na calculadora).

**Para o João conferir:** (1) Takayasu: a correspondência 1, 2 e ≥3 territórios = +1, +2, +3 vem do resumo ("+1 a +3") e da lógica da tabela; confirmar na tabela do artigo. (2) GPA/MPA/EGPA/GCA/Takayasu: as tabelas completas estão em figuras (imagem) no PDF; os pesos vieram do resumo oficial. (3) SAF: perfis de alto risco de trombose (Tabela 2) ficam como o médico avaliar; a janela de 3 anos e a persistência (≥12 semanas) estão na nota. (4) Todas seguem `a_conferir`; só o João marca "revisado".

**Ainda não feitas (disponíveis na lista do ACR):** CPPD 2023, doença relacionada ao IgG4 2019, miopatias inflamatórias 2017, fibromialgia, SLICC 2012, CASPAR, ASAS, Still do adulto, Kawasaki, entre outras. Basta o João escolher.

## 14. Lipídios e HOMA (pedido do João, 26/11/2026): 30 calculadoras
Novas: `ldl-friedewald` (LDL = CT − HDL − TG/5; aviso e não vale com TG ≥ 400), `ldl-sampson` (equação NIH 2020, até TG 800), `nao-hdl` (CT − HDL; VLDL = TG/5 na nota), `homa-ir` (glicose mg/dL × insulina / 405) e `homa-beta` (360 × insulina / (glicose − 63), só com glicemia > 63). Nova especialidade "Endocrinologia".
**Para o João conferir:** (1) as faixas de LDL e não-HDL são as de referência populacional (NCEP ATP III); metas por risco cardiovascular **não** são calculadas (seria conduta). (2) Os coeficientes da equação de Sampson foram escritos de memória e precisam ser conferidos no artigo (JAMA Cardiol 2020). (3) HOMA-IR: não há corte universal; usei 2,5 e citei que estudos brasileiros usam perto de 2,7. (4) HOMA-beta: 100% é a referência do modelo original. Fórmula de Martin/Hopkins não entrou (depende de tabela grande de fatores). Todas `a_conferir`.

## 15. Estimativa indireta de peso e estatura (Chumlea, Rabito), 26/11/2026: 35 calculadoras
Novas: `chumlea-estatura` (estatura pela altura do joelho e idade) e `chumlea-peso` (peso pela altura do joelho e circunferência do braço, coeficientes de adultos brancos). Marcam que o valor é **estimado**, avisam idade < 60 anos na estatura e trazem os cuidados de medida. Coeficientes conferidos em literatura aberta: estatura masculina (64,19 − 0,04·idade + 2,02·AJ) e peso masculino e feminino (1,19/3,21/−86,82 e 1,01/2,81/−66,04). **A conferir no artigo:** coeficientes femininos da estatura (84,88 − 0,24·idade + 1,83·AJ) e faixa etária de derivação.
**Incluídas depois (PDFs do João):** `rabito-peso` e `rabito-altura` (Rabito 2006, coeficientes do resumo colado pelo João; sexo masculino = 1, feminino = 2) e `chumlea-peso-1988` (panturrilha, joelho, braço e dobra subescapular; coeficientes do quadro de fórmulas de Melo et al., 2014, fonte secundária, a conferir no artigo original). O mesmo quadro confirma os coeficientes de peso (Ross) usados em `chumlea-peso`. O quadro traz outras equações (Chumlea 1985 por raça, Cereda, Rabito sem sexo) que **não** foram incluídas.
**Não incluída:** Stevenson 1995 (estatura pediátrica): a revisão de 2020 só cita a equação, sem os coeficientes; entra quando houver o artigo original (Arch Pediatr Adolesc Med 1995).


## 16. Risco cardiovascular (PREVENT e Pooled Cohort), 26/11/2026: 37 calculadoras
Novas: `prevent-10a` (PREVENT da AHA, modelo base, 10 anos: DCV total como resultado principal, DCV aterosclerótica e insuficiência cardíaca como resultados adicionais; adotado pela Diretriz Brasileira de Dislipidemias 2025) e `pce-2013` (Pooled Cohort Equations, ACC/AHA 2013, DCV aterosclerótica em 10 anos; equações de brancos/outras origens e de negros). O motor ganhou o campo opcional `extras(valores)` (vários resultados da mesma fórmula, mostrados abaixo do principal e no texto copiado).
**Como foi conferido:** os coeficientes vieram do pacote R aberto `preventr` (licença MIT; CRAN) e reproduzem o exemplo publicado dele (mulher de 50 anos: 14,7%, 9,2%, 8,1%) e os exemplos clássicos do ACC para a PCE (2,1%, 3,0% e 6,1%). A conferência contra o artigo original (suplemento do Circulation 2024) fica para o João; tudo "a conferir".
**Diretriz brasileira (XML enviado pelo João, 27/11/2026):** a Diretriz Brasileira de Dislipidemias 2025 recomenda o PREVENT para o risco **aterosclerótico** em 10 anos (30 a 79 anos, sem DCV). Por isso o resultado principal do `prevent-10a` é o risco aterosclerótico; DCV total e insuficiência cardíaca ficam como resultados adicionais. Faixas da Tabela 4.1: menor que 5% baixo, 5 a menos de 20% intermediário, 20% ou mais alto (a categoria final também depende de DM2, LDL-c, aterosclerose subclínica e agravantes). Recomendações (metas de LDL-c e não-HDL-c, redução percentual, uso de agravantes e do escore de cálcio) entram como `recomendacao` por faixa, atrás do Gerenciador clínico (padrão desligado), tiradas dos quadros de recomendações da diretriz. A PCE usa as categorias da diretriz americana 2018 (a conferir). TFGe entra como número (usar a calculadora CKD-EPI 2021). Não incluídas: Framingham 2008 (coeficientes não confirmados em fonte aberta), SCORE2, variantes do PREVENT com albuminúria, HbA1c ou índice social.


## 17. Diabetes (Diretriz da SBD 2026), 27/11/2026: 42 calculadoras
Fonte: capítulos da Diretriz da Sociedade Brasileira de Diabetes enviados pelo João em HTML/PDF (Diagnóstico de diabetes mellitus; Planejamento, metas e monitorização do diabetes durante a gestação). O site da SBD não abre pelo ambiente; os arquivos vieram das mãos do João.
Novas: `dm-diagnostico-sbd` (Tabela 1 e recomendações R1 a R3: normal, pré-diabetes, um exame em faixa de DM = repetir, DM; exames opcionais, ao menos um), `findrisc` (questionário da Figura 1 da diretriz, 0 a 26, faixas da diretriz), `dm2-rastreamento-sbd` (Quadro 2: indicação de rastrear e contagem de fatores de risco; sobrepeso = IMC de 25 ou mais, número não consta no texto), `gestacao-metas-glicemicas-sbd` (metas R10 e R11 de glicemia capilar na gestação, com risco de hipoglicemia) e `gestacao-hba1c-preconcepcional-sbd` (R2 e R3: ideal até 6,0%, aceitável até 6,5% com risco de hipoglicemia, acima de 9% evitar gravidez). Recomendações (intervalos de reavaliação da Tabela 3, TTGO de 1 hora, perfil de 4 ou 6 pontos etc.) ficam atrás do Gerenciador clínico (padrão desligado).
Motor: campo `opcional` em campos numéricos, `minimoPreenchidos`/`rotuloMinimo` (exige ao menos um exame), `ocultarValor` (resultado só pela faixa) e `extras` com `texto` direto.
**Não incluídos:** metas de HbA1c do diabetes fora da gestação, metas de tempo no alvo (CGM) e demais capítulos (o João ainda não os enviou); doses de insulina.

## 18. Diabetes, lote 2 (metas e insulina), 27/11/2026: 49 calculadoras
Fonte: capítulos da Diretriz da SBD 2026 enviados pelo João (Metas de controle glicêmico; Tratamento do DM1 e do DM2 no SUS). Tudo "a conferir".
- **Metas de controle glicêmico** (`dm-metas-controle-sbd`): por perfil (adulto, idoso saudável, idoso comprometido, idoso muito comprometido, criança/adolescente), compara HbA1c, glicemias, tempo no alvo (TIR/TBR) e CV com a Tabela 1. Conferir: o texto da diretriz cita HbA1c < 8,5% para idoso frágil, mas a Tabela 1 traz < 8,0%; o arquivo usa 8,5% (o texto), com nota na calculadora.
- **Níveis de hipoglicemia** (`hipoglicemia-niveis-sbd`): nível 1 (54–69), 2 (< 54), 3 (evento grave). Tem recomendação (Gerenciador).
- **Insulina (dosagem, conduta; revisar com cuidado):** `dm1-dose-insulina-sbd` (Tabela 3 do DM1, faixas em U/kg), `dm2-nph-inicio-sbd` (10 U ou 0,2 U/kg), `dm2-nph-titulacao-sbd` (+2 U se jejum > 130; −4 U ou −10% se < 70), `insulina-bolus-correcao-sbd` (1 U por 50 mg/dL acima da meta ou 1800/dose total; ajuste da Tabela 3 como informação) e `nph-glargina-sbd` (1:1 se NPH 1×/dia; −20% se 2 ou mais; aviso se > 0,5 U/kg).
- Capítulo "Dispensação de medicamentos e insumos" lido: é lista de itens do SUS, sem cálculo; fica fora.
- **Filtros e grupos (27/11/2026):** a lista ganhou filtro por Especialidade e por Objetivo (tema) e a opção "Agrupar por" objetivo ou especialidade. O tema de cada calculadora fica em `TEMA_POR_ID` (`data/calculadoras/index.js`; temas em `TEMAS`); calculadora nova precisa entrar nessa tabela (o teste confere).

## 19. Idade gestacional e DPP, 27/11/2026: 50 calculadoras
`idade-gestacional-dpp`: IG pela DUM, IG por ultrassom anterior (data do exame + semanas e dias), DPP (DUM + 280 dias) e comparação pelo critério de troca de datação do ACOG CO 700 (limites por idade no exame: 5 dias até 8s6d, 7 dias até 15s6d, 10 até 21s6d, 14 até 27s6d, 21 depois). Calcula para hoje ou para uma data escolhida. Motor ganhou o tipo de campo `data` (usa o campo de data do módulo, `aprimorarCampoData`) e o gancho `faltaDados(lidos)`. Objetivo novo "Datação e prazos"; especialidade nova "Obstetrícia". A conferir: limites do ACOG vieram de fontes secundárias (o texto original não abriu); fonte do Ministério da Saúde (regra de Naegele) citada sem link direto do PDF.

## 21. Botões Calcular/Recalcular/Limpar e UX da idade gestacional, 27/11/2026
Todas as calculadoras ganharam os botões **Calcular** (vira **Recalcular** quando há resultado; refaz a conta e leva o olhar ao resultado, útil para "hoje") e **Limpar** (zera campos e paciente). O resultado continua atualizando sozinho. Na idade gestacional: resultado grande em "X semanas e Y dias" (`formatarValor` no motor), DPP e datação adotadas logo abaixo, detalhes por método depois.
## 20. Escore de Risco Global (Framingham 2008), 27/11/2026: 51 calculadoras
O João comparou com a calculadora ER2020 da SBC (que usa o escore antigo) e viu "alto risco" onde o PREVENT dava 4,8% (mulher de 54 anos, fumante, HDL 39, CT 245, PAS 120 tratada). Motivo: modelos diferentes (Framingham estima doença cardiovascular TOTAL e dá valores maiores; PREVENT e PCE miram eventos mais específicos). `framingham-2008` (D'Agostino 2008, coeficientes de memória, **a conferir** com o artigo) dá 15,6% nesse caso e classifica como alto (> 10% na mulher; > 20% no homem; baixo < 5%; categorias da Diretriz de Prevenção Cardiovascular 2019, a conferir). O PREVENT ganhou aviso quando o risco calculado é baixo com fumo ou obesidade. A implementação do PREVENT foi conferida contra o exemplo publicado do pacote preventr (14,7 / 9,2 / 8,1%).


## 22. Pediatria e neonatologia, lote 1, 27/11/2026: 57 calculadoras
Pedido do João: calculadoras pediátricas e neonatais. Lote 1 (sem tabelas externas, tudo "a conferir"): `idade-corrigida-prematuro` (idade corrigida e pós-menstrual), `apgar`, `silverman-andersen` (pontos de corte variam entre serviços), `westley-crupe`, `glasgow-pediatrico` (menores de 2 anos) e `holliday-segar` (líquidos de manutenção; só volume, conduta). Lote 2, que depende de tabelas (o João baixa à mão, como nos outros): escores Z da OMS (peso, estatura, IMC, perímetro cefálico; tabelas LMS), nomograma de bilirrubina (Bhutani), Capurro e New Ballard (idade gestacional), PEWS, PRAM (asma), Downes, CRIB II/SNAPPE-II (licença a verificar).

## 24. Calendário da gestação, 28/11/2026
Pedido do João: na calculadora de idade gestacional, marcos importantes (trimestres, janelas de exames como morfológico e TOTG, vacinas, parto), mostrados "descendo" ao clicar no botão **📅 Calendário da gestação**.
- Como funciona: a calculadora ganhou `marcos(v)` (lista `MARCOS` em `idade-gestacional-dpp.js`, janelas em dias de IG); o motor devolve `r.marcos` (datas dd/mm/aaaa pela datação adotada, estado `passou`/`agora`/`futuro` e texto "abre em N dias"). Outra calculadora pode ter calendário próprio só definindo `marcos`.
- Tela: `htmlCalendario` em `ui/CalculadorasView.js` (fechado por padrão; filtro por tipo; "Ver todos os marcos", senão só os essenciais; "Copiar calendário" = `textoMarcos` no motor). Estado em `app.calc.cal`, só na memória; nada é gravado.
- Marcos (a conferir; de memória, MS/FEBRASGO/ACOG): trimestres; US 1º tri 11+0–13+6; morfológico 18–24 (melhor 20–22); TOTG 24–28; SGB 35–37; dTpa a partir de 20; anti-D 28–30 se Rh negativo; VSR (conferir PNI/bula); corticoide antenatal 24–33+6; termo precoce/completo/tardio, pós-termo; DPP. Só informa a janela, não indica exame.
- Testes: `calculadoras.test.mjs` (datas e estados) e e2e em `prescricaoMedico.e2e.mjs`.
- João deve conferir cada janela e a fonte (principalmente VSR, viabilidade, AAS) antes de marcar "revisado".

## 23. Opções com figura (Apgar e Capurro), 27/11/2026: 58 calculadoras
Pedido do João: Apgar, New Ballard e outra, com imagens representativas. Opção de calculadora pode ter `figura` (SVG): a tela mostra **cartões clicáveis** (rádio) em vez de lista. As figuras são **desenhos esquemáticos próprios** em `data/calculadoras/figuras.js` (nada copiado de atlas ou artigos; se o João quiser imagens reais, ele envia com licença e trocamos). Feitos: Apgar (todas as opções com figura) e `capurro-somatico` (pele, orelha, mama, mamilo, pregas; IG em dias = soma + 204). **New Ballard** fica para depois: precisa do quadro original (o João envia o PDF) para conferir as 12 linhas, as notas negativas (−1, −2) e a tabela de maturidade; só então fazemos as figuras.

## 25. Revisão das calculadoras, 28/11/2026
Área de revisão no Super Admin (liga/desliga por porção, revisor, data, observações, histórico e atualizações). Ver docs/revisao-calculadoras.md. O João revisa por lá; o rodapé da calculadora passa a mostrar o estado real da revisão.

## 26. New Ballard, 30/11/2026: 59 calculadoras
Pedido do João (27/11): New Ballard com figuras. Ele enviou o artigo original (Ballard et al., J Pediatr 1991;119:417-423) e a calculadora foi montada **a partir da Figura 1** (lida no PDF):
- 12 critérios: 6 neuromusculares (postura, janela do punho, retração do braço, ângulo poplíteo, sinal do cachecol, calcanhar à orelha) com **figuras esquemáticas próprias** (geradas do ângulo/posição de cada coluna em `figuras.js`, `FIG.ballard`) e 6 físicos (pele, lanugo, superfície plantar, mama, olho/orelha, genitais masculino ou feminino) em lista, com os textos traduzidos. Pontuações de -1 e -2 (comprimento do pé, pálpebras fundidas) como no artigo.
- Conversão (tabela de maturidade do artigo): -10 pontos = 20 semanas até 50 pontos = 44 semanas (2 semanas a cada 5 pontos); entre os pontos da tabela, interpolação linear (24 + 0,4 × pontos).
- Avisos do estudo: exame com mais de 96 horas (fora do que foi avaliado) e, abaixo de 26 semanas, melhor concordância antes de 42 horas; soma fora de -10 a 50 pontos.
- A conferir: o artigo mostra postura, cachecol e calcanhar à orelha só em desenho, então as descrições escritas e as figuras são aproximadas; as faixas (OMS) não vêm do artigo. Três pendências próprias na área de revisão (`revisao`: desenhos, conversão/faixas, tradução).

## 27. Crescimento infantil pelas curvas da OMS, 30/11/2026: 60 calculadoras
Calculadora única com todos os indicadores possíveis (peso, estatura, IMC, peso para a estatura, perímetro cefálico), z-score + percentil + classificação, idade corrigida e correção de posição. Tabelas oficiais da OMS (método LMS) geradas por script; detalhes em docs/crescimento-oms.md. O campo "Data de nascimento" pode vir do cadastro do paciente (`doPaciente: 'nascimento'`).

## 28. Velocidades, perímetro do braço e pregas na calculadora de crescimento, 30/11/2026
Pedido do João ("inclua as velocidades e item 2 e 3"): a calculadora **Crescimento infantil (OMS)** passa à versão 2 (continua 60 calculadoras). Novos campos: perímetro do braço, prega tricipital e subescapular (3 meses a 5 anos) e bloco "Velocidade" (data, peso, comprimento e perímetro cefálico anteriores). `curvasOms.js` ganhou `pb0/pt0/ps0` e `vp/vc/vh` (≈650 KB); função `calcularVelocidade` em `utils/crescimentoOms.js`. Peso para o perímetro cefálico e peso para altura do PC não existem na OMS (item 4, fora). Detalhes e regras: docs/crescimento-oms.md.

## 29. Gráficos das curvas da OMS, 30/11/2026
Pedido do João: a calculadora de crescimento (v3) desenha as curvas z −3 a +3 e o ponto da criança, um gráfico por indicador (SVG próprio, `utils/graficoCurvas.js`; novo gancho `graficos` no motor). Detalhes em docs/crescimento-oms.md.

## 30. Calculadoras abertas ao público e link por calculadora, 30/11/2026
Pedido do João: cada calculadora com endereço próprio e as calculadoras abertas ao público (exceto a importação de paciente).
- **Página pública `public/calculadoras.html`** (+ `src/calculadorasPublicas.js`): sem login e **sem Firebase** (nenhum arquivo da cadeia de importação usa Firebase; o teste de navegador confere que não há pedido a gstatic/firebase). Sem busca de paciente (é o que o João excluiu). Cada calculadora abre por **`calculadoras.html#código`** (também aceita `#calculadoras/código`); abrir pela lista muda o endereço, Voltar do navegador volta à lista, código inexistente cai na lista. Título da aba = nome da calculadora.
- **Configuração clínica padrão** na página pública: recomendações DESLIGADAS e avisos ligados (o Gerenciador clínico e as revisões ficam no Firestore, que exige login). O rodapé mostra "a conferir"; a página pública mostra todas as calculadoras, inclusive as ainda não revisadas (cada uma já traz o aviso "apoio à decisão… a conferir"). Se o João preferir só mostrar as revisadas ao público, é uma lista de códigos a decidir.
- **Botão "🔗 Copiar link"** em cada calculadora (também dentro do módulo do médico): copia o endereço público. O link não leva nenhum dado digitado.
- **Código compartilhado**: `ui/calculadorasLiga.js` (ligação da tela: lista, filtros, campos, resultado ao vivo, calendário, copiar texto/link) é usado pela aba do módulo do médico e pela página pública; o CSS passou de `prescricao.html` para `css/prescricao-base.css`.
- Tabela dos endereços das 60: docs/calculadoras-links.md, gerada por `scripts/gerar-links-calculadoras.mjs [https://site]` (rodar de novo ao incluir calculadora). Teste de navegador: `tests/browser/calculadorasPublicas.e2e.mjs`. Publicar: hosting (sem regras novas).
- Possível depois: link curto `/c/código` (regra de rewrite no Hosting), lista de revisadas só para o público, mapa do site (sitemap) para buscadores.

## 31. Link curto das calculadoras, 30/11/2026
Pedido do João ("e o link curto?"). Cada calculadora agora tem o endereço curto **`https://SITE/c/código`** (ex.: `/c/crescimento-oms`): regra `{ "source": "/c/**", "destination": "/calculadoras.html" }` no `firebase.json` (precisa publicar **hosting**). A página lê o código do caminho (`idDoEndereco`); o formato antigo `calculadoras.html#código` continua valendo. Abrir pela lista e Voltar usam `/c/código` e `/calculadoras.html`; "Copiar link" copia o curto. Como a página abre em `/c/…`, os caminhos de CSS e script em `calculadoras.html` começam com `/`. A tabela docs/calculadoras-links.md usa o link curto. Domínio ainda mais curto (ex.: um domínio só para links) só se o João pedir.

## 32. Controle dos links públicos no Gerenciador clínico, 30/11/2026
Pedido do João ("na área de Clínica, controlar as apresentações dos links, ou pelo menos ter a lista"). Seção "Calculadoras na página pública" no Gerenciador clínico (lista dos 60 links com Copiar link, interruptor de visibilidade, busca, filtro, paginação, copiar a lista). Documento `clinical_settings/publico` lido sem login por REST (ver docs/gerenciador-clinico.md). Regra de dados da página pública: a única leitura permitida é esse documento de códigos ocultos; nenhum dado de paciente ou de revisão. Também corrigido: a lista pública não tinha os botões de página (a paginação só era ligada pelo módulo do médico); agora funciona. Publicar hosting + regras.


## 33. Reumatologia: SLICC, CASPAR e ASAS, 01/12/2026
Quatro calculadoras de classificação (total passa de 60 para 64), todas "a conferir", só resultado e interpretação, nada gravado:
- `slicc-2012` (lúpus, Petri 2012): 17 critérios (11 clínicos, 6 imunológicos); classifica com 4 ou mais, incluindo 1 clínico e 1 imunológico, ou nefrite lúpica na biópsia com ANA ou anti-dsDNA. Convive com `les-2019` (sistemas diferentes).
- `caspar-2006` (artrite psoriásica, Taylor 2006): entrada = doença inflamatória articular; 3 ou mais pontos (psoríase atual 2; passada ou familiar 1, só uma conta; unhas, FR negativo, dactilite e neoformação óssea 1 cada).
- `asas-axial-2009` (Rudwaleit 2009): dor lombar de 3 meses ou mais com início antes dos 45 anos; via de imagem (sacroiliíte mais 1 característica) ou via clínica (HLA-B27 mais 2).
- `asas-periferica-2011` (Rudwaleit 2011): artrite, entesite ou dactilite mais 1 do grupo A ou 2 do grupo B.
A conferir pelo João: descrições resumidas dos critérios do SLICC (de memória, comparar com a Tabela 1); leitura do grupo B do ASAS periférico (o item de entrada conta na soma de 2); CASPAR e SLICC não trazem conduta. Os resultados "classificado" nas calculadoras ASAS e na via de nefrite do SLICC não mostram o total, porque a regra não é uma soma simples.

## 34. Pediatria: PRAM e Downes, 01/12/2026
Duas calculadoras de gravidade (total 66), "a conferir", só resultado e interpretação, nada gravado:
- `pram`: asma na criança (Chalut 2000; Ducharme 2008). 5 itens, 0 a 12; leve 0-3, moderada 4-7, grave 8-12. As fontes publicam 9-12 para grave (sem o 8); aqui o 8 entra em grave. Conferir.
- `downes`: desconforto respiratório do recém-nascido, 5 itens, 0 a 10; leve até 3, moderado 4-6, grave 7 ou mais. Itens e cortes conferidos só em fontes secundárias, que divergem; comparar com o protocolo do serviço.
**PEWS (Brighton) ficou de fora**: a tabela completa (critérios cardiovasculares e a pontuação extra de nebulização/vômito) não foi achada em fonte confiável aberta; entra se o João mandar o artigo (Monaghan 2005, Paediatric Nursing) ou outra versão oficial.

## 35. PEWS: duas versões, 02/12/2026
Total 68 calculadoras, "a conferir". O João notou que a tabela do POP difere do original; por isso há duas:
- `pews-brighton`: o **original** (Monaghan 2005), conforme a Tabela 1 de Özel 2024 (PDF enviado pelo João). Três domínios de 0 a 3 (comportamento; cardiovascular = maior entre cor/perfusão e FC; respiratório = maior entre FR, esforço e oxigênio) mais 2 pontos extras (vômito persistente no pós-operatório ou nebulização a cada 20 min, inclusive contínua). O artigo não traz faixas de risco: o resultado mostra a soma, os parciais e um aviso se algum domínio tem 3 pontos.
- `pews-rio`: **versão do POP PRO-PED-0001** (SMS-Rio/SUBHUE, 01/2025), com FC e FR numéricas por faixa etária, comportamento 0 a 3, vômito e nebulizador (+2 cada). Faixas 0; 1-2; 3-4; 5 ou mais; o fluxograma do POP está como **recomendação** (desligada por padrão no Gerenciador clínico).
Diferenças principais: o original é qualitativo (cor, enchimento capilar, retração, oxigênio) e o do Rio usa só FC/FR numéricas; nebulização a cada 20 min (artigo) contra 15 min (POP); o original soma +2 uma vez.
A conferir pelo João: no `pews-rio`, **lacunas** da tabela (ex.: FC 160-179 em menores de 3 meses) contam 1 ponto com aviso; linha do nebulizador ambígua; corte do 5; no `pews-brighton`, "acima do normal" depende da idade (o médico compara com a tabela do serviço); artigo de 2005 não lido.

## 36. Doses e diluição de emergência, 02/12/2026
Pedido do João; escopo escolhido: **adulto e criança, lista enxuta**. Três calculadoras (total 71), todas `a_conferir`, tema "dose", lógica em `public/src/utils/dosesEmergencia.js` (testes `dosesEmergencia.test.mjs`):
- `emerg-parada`: adrenalina, amiodarona, lidocaína e energia de desfibrilação na criança (AHA 2020).
- `emerg-intubacao`: etomidato, cetamina, propofol, succinilcolina, rocurônio e fentanil (referências públicas de sequência rápida).
- `emerg-outras`: adenosina, atropina (bradicardia) e glicose (hipoglicemia grave).
Entrada: tipo de paciente (adulto/criança) e peso. Saída por medicação: dose, volume a aspirar na concentração **assumida** (sempre escrita na linha) e preparo da diluição. Criança tem tetos (adrenalina 1 mg, amiodarona 300 mg, adenosina 6/12 mg, atropina 0,5 mg).
A conferir pelo João: todas as doses e tetos contra a diretriz; concentrações dos frascos (adrenalina 0,1 mg/mL após diluir, succinilcolina 10 mg/mL, etc., variam por fabricante); succinilcolina da criança (2 mg/kg), propofol e fentanil (faixas de referências, não de diretriz AHA); glicose do adulto (25 g). Os valores principais foram confirmados em buscas secundárias, o texto oficial da AHA não foi lido linha a linha. Recomenda-se **ocultar da página pública** (Gerenciador clínico) até a revisão.

## 37. Infusão contínua (mL/h), 03/12/2026

Etapa 1 de "doses mais completas e práticas". Duas calculadoras de **conversão pura** (`infusao-ml-h`: dose → mL/h; `infusao-dose`: mL/h → dose), motor em `utils/infusoes.js`.
- Usa a concentração da solução **que o médico preparou** (quantidade do fármaco ÷ volume final). Não há doses de referência, faixas nem concentrações assumidas: por isso não depende de bula nem de conduta.
- Unidades: mcg/kg/min, mcg/kg/h, mg/kg/h, mg/kg/min, mcg/min, mg/h, U/min, U/h, U/kg/h; quantidade em mg, mcg ou U. Unidade por kg exige peso; mistura de unidades incompatíveis (massa x U) é recusada.
- Extras: concentração, "para cada 1 mL/h" e volume em 24 h.
- Tudo "a conferir". Próximas etapas: apresentação do frasco selecionável e mais fármacos (etapa 2); peso/tubo/lâmina por idade e cartão imprimível (etapa 3).


## 38. Doses de emergência clínicas, 04/12/2026

Etapa 2 de "doses mais completas". Nova calculadora `emerg-clinicas` (74 no total), mesmo formato das três de emergência (adulto/criança + peso; concentração assumida mostrada em cada linha): adrenalina IM (anafilaxia), midazolam, diazepam, fenitoína, naloxona, flumazenil, sulfato de magnésio, gluconato de cálcio, bicarbonato, hidrocortisona e salbutamol (`utils/dosesEmergencia.js`, grupo `clinicas`).
- **Frasco selecionável: não feito.** O João recusou concentração selecionável para a succinilcolina; manteve-se o padrão de concentração assumida e visível. Se ele quiser, pode ser feito depois.
- Doses de diretrizes citadas e referências conhecidas; o texto oficial não foi lido linha a linha. Tudo "a conferir": doses, tetos e concentrações.
- Recomendado ocultar da página pública até a revisão (Gerenciador clínico).

## 39. Cartão de emergência, 04/12/2026

Etapa 3 de "doses mais completas". Calculadora `emerg-cartao` (75 no total; `utils/cartaoEmergencia.js`): paciente adulto ou criança, idade (criança) e peso medido opcional.
- Sem peso medido, a criança recebe peso estimado pela idade (APLS: lactente meses/2 + 4; 1 a 5 anos 2 × idade + 8; 6 a 12 anos 3 × idade + 7) com aviso.
- Via aérea: tubo com cuff = idade/4 + 3,5; sem cuff = idade/4 + 4; fixação = 3 × tubo sem cuff; lâmina por faixa etária. Adulto e lactente: faixas usuais.
- Reúne as doses dos quatro grupos de emergência (parada, intubação, clínicas, outras) numa tela; o botão "Copiar texto para o prontuário" serve como cartão. **Impressão em A5 própria: não feita** (só copiar).
- Infusões: o cartão só aponta para a calculadora de infusão (não sugere diluição nem dose).
- Tudo "a conferir". Alertas de segurança (succinilcolina e hipercalemia, etomidato, obesidade): não incluídos ainda.

## 40. Déficit de ferro (Ganzoni), 04/12/2026

Calculadora `deficit-ferro-ganzoni` (76 no total). Déficit (mg) = peso × (Hb alvo − Hb atual) × 2,4 + reserva (500 mg com 35 kg ou mais; 15 mg/kg abaixo). Extras: conta passo a passo, número de ampolas de 100 mg, faixa de ferro oral de 3 a 6 mg/kg/dia (referência pediátrica, fonte secundária) e unidades do produto oral que o médico informar (mg de ferro elementar por unidade).
- Fontes: descrição da fórmula na norma da DGS (Portugal) e o PCDT do Ministério da Saúde de 2014 (texto de tratamento **não lido**). Dose oral de adulto e duração não incluídas (sem fonte confirmada).
- A Hb alvo é digitada pelo médico (a bula do produto pode usar outra); alguns ferros EV (carboximaltose) usam tabela, não Ganzoni: aviso na tela.
- Tudo "a conferir". Próximas (pedido do João): reposição de sódio, potássio e magnésio.

## 41. Reposição de sódio, água livre, potássio e magnésio, 04/12/2026

Quatro calculadoras (80 no total), motor comum em `utils/reposicaoEletrolitos.js`. Só aritmética e limites citados; **nenhuma sugere dose total**.
- `repos-sodio` (Adrogué-Madias): ΔNa por 1 litro = (Na da solução + K adicionado − Na atual) ÷ (água corporal + 1); água corporal por grupo (0,6 / 0,5 / 0,45 × peso); déficit de sódio, volume até o alvo; aviso acima de 8 mEq/L em 24 h (faixa 6 a 8, 4 a 6 em alto risco: buscas secundárias). A fórmula tende a subestimar a elevação real.
- `repos-agua-livre`: déficit = água corporal × (Na/140 − 1); sem velocidade de correção.
- `repos-potassio`: mEq → mL do KCl 10/15/19,1% (mEq/mL pela massa molar), tempo mínimo no limite da via (periférica 10 mEq/h; central 20 mEq/h com monitor; outras fontes citam 40) e concentração/velocidade se informar o volume. **Sem fórmula de déficit** (não confirmada).
- `repos-magnesio`: g → mL (10%: 1 g/10 mL; 50%: 1 g/2 mL), mmol e mEq, tempo a 1 g/h e esquema grave de referência (2 a 4 g em 5 a 10 min). Esquemas de 1 a 2 g em 15 min a 1 h não confirmados.
- Fontes lidas só por busca (NEJM Adrogué-Madias, protocolo do MoH da Arábia Saudita, Manual MSD): tudo "a conferir". Ferro carboximaltose (tabela da bula) aguarda o PDF da bula.

## 42. Impressão A5/A4 do cartão e das doses de emergência, 04/12/2026

Botões "🖨 Imprimir A5" e "🖨 Imprimir A4" nas cinco calculadoras de emergência (`emerg-parada`, `emerg-intubacao`, `emerg-outras`, `emerg-clinicas`, `emerg-cartao`; campo `impressao: true` na calculadora). Página montada por `utils/impressaoCalculadora.js` (`htmlImpressao`, função pura) e aberta por `imprimirCalculadora` em `ui/calculadorasLiga.js` (vale na aba do médico e na página pública; nada é gravado).
- **A5**: uma coluna, fonte menor; o cartão completo ocupa 2 páginas (frente e verso). **A4**: duas colunas; o cartão completo cabe em 1 folha.
- Cada folha leva a data, a fonte, a versão e o aviso "a conferir". O tamanho do papel vem do `@page` (se a impressora estiver em outro tamanho, escolher o papel certo na janela de impressão).
- Visualização de teste (PDF) em /mnt/project-files/calculadoras-cartao/. Testes: `impressaoCalculadora.test.mjs`. Ainda sem os alertas de segurança (succinilcolina e hipercalemia, etomidato, obesidade).

## 43. Lote de reumatologia: IgG4, CPPD e miopatias inflamatórias, 04/12/2026

Três critérios de classificação (83 calculadoras no total), **com os pesos lidos nas tabelas dos artigos oficiais** (PDFs do ACR em assets.contentstack.io, baixados por link público, sem contornar bloqueio):
- `igg4-2019` (Wallace 2020, Tabela 4): entrada, exclusão (um interruptor com a lista resumida), inclusão em 8 domínios (histopatologia, imunocoloração, IgG4 sérica, glândulas, tórax, pâncreas/vias biliares, rim, retroperitônio), corte ≥ 20. Máximo 101.
- `cppd-2023` (Abhishek 2023, Tabela 2): entrada, exclusão, critérios suficientes (dente coroado ou cristais de CPP), exigência de imagem, domínios A a H, corte > 56. Máximo 83, mínimo −17.
- `miopatias-2017` (Lundberg 2017, Tabela 2): fórmula com dois conjuntos de pesos (sem e com biópsia), cortes 5,3/5,5/7,5 sem biópsia e 6,5/6,7/8,7 com biópsia; idade < 18 soma 0. A árvore de subclassificação (Figura 2) entrou na versão 2 (seção 43b).
- A exclusão do IgG4 é um único interruptor (a lista completa de 32 itens está no artigo). Tudo "a conferir"; só o João marca "revisado". Testes: `data/calculadoras/reumatoLote.test.mjs`.

### 43b. Miopatias inflamatórias: árvore de subclassificação, 04/12/2026

`miopatias-2017` versão 2: para quem atinge o corte de provável (55%), a linha "Subtipo pela árvore de subclassificação" usa a Figura 2 do artigo (lida na imagem da página 7): idade < 18 com pele = dermatomiosite juvenil, sem pele = miosite juvenil que não é DM juvenil (opinião de especialistas); idade ≥ 18 com pele (heliotropo, pápulas ou sinal de Gottron) e fraqueza objetiva (membros superiores, inferiores, flexores do pescoço ou proximal/distal nas pernas) = dermatomiosite, sem fraqueza = dermatomiosite amiopática; sem pele, miosite com corpos de inclusão se (fraqueza dos flexores dos dedos e sem resposta ao tratamento) ou vacúolos com borda na biópsia, senão polimiosite (inclui a miopatia necrosante imunomediada). Dois campos novos, sem pontos: fraqueza dos flexores dos dedos e não melhorou com o tratamento. **A conferir:** a legenda diz "finger flexor weakness and response to treatment: not improved"; foi lida como os dois juntos.


## 44. Ortopedia: Ottawa (tornozelo/pé e joelho), Mirels, Gustilo-Anderson e Beighton, 08/12/2026

Especialidade nova "Ortopedia". Cinco calculadoras (total 88), todas "a conferir":
- `ottawa-tornozelo-pe`: critérios lidos na diretriz de British Columbia (2014; PDF aberto). Pontos A a D e "4 passos"; resultado separa tornozelo, pé, os dois ou nenhum.
- `ottawa-joelho`: cinco critérios (idade ≥55, cabeça da fíbula, patela isolada, flexão <90°, 4 passos). Fonte dos critérios: página de resumo (Wikipedia citando Stiell 1997); o texto original do JAMA não abriu da nuvem. Sensibilidade/especificidade da revisão de Bachmann 2004 (PubMed).
- `mirels-1989`: pesos conferidos em tabela de acesso aberto (PMC8482272); corte ≥8 no artigo original (resumo do PubMed), ≥9 como uso comum; sem percentuais de risco (não confirmados).
- `gustilo-anderson`: tipos IIIA/IIIB/IIIC conforme o resumo do artigo de 1984 (PubMed 6471139); tipos I e II e a regra de 10 cm vêm de resumo secundário. Só classifica, sem antibiótico nem prazo (conduta fica fora).
- `beighton`: 9 itens; cortes ≥4 adultos e ≥5 crianças (uso comum; revisão de 2021 diz que não há evidência para os cortes).
Fora por falta de fonte aberta confirmada: Pittsburgh knee rule, Canadian C-spine, escores funcionais com licença (WOMAC, DASH, Oxford, Constant).
## 45. IG em dias no crescimento e campos mais claros, 08/12/2026

- `crescimento-oms` v5: novo campo "Dias além das semanas" (0 a 6) na idade gestacional ao nascer. A correção da prematuridade usa dias exatos (280 − IG em dias; pré-termo = menos de 259 dias, ou seja 36+6 ainda corrige e 37+0 não); a linha "Idade corrigida" mostra a IG de nascimento. Teste: `crescimentoIgDias.test.mjs`.
- Formulários: campo pode ter `secao` (título que agrupa os campos, ocupa a linha toda); unidade passa a aparecer dentro do campo numérico (à direita) e a faixa permitida vira dica (placeholder). `crescimento-oms` foi reorganizado em Paciente, Medidas de hoje, Perímetro do braço e pregas e Medida anterior.

## 47. Escores da Diretriz de SCA sem supra de ST (SBC 2021), 21/12/2026

Total 90 calculadoras, ambas "a conferir", fonte: Arq Bras Cardiol 2021;117(1):181-264, doi 10.36660/abc.20210180 (texto original lido).
- `timi-scassst`: 7 itens de 1 ponto (idade ≥ 65, ≥ 3 fatores de risco, DAC conhecida, AAS nos últimos 7 dias, angina grave nas últimas 24 h, marcadores de necrose elevados, desvio de ST ≥ 0,5 mm). Faixas 0-2, 3-4 e 5-7 como na diretriz (seção 5.3.1); sem conduta.
- `crusade-sangramento`: soma da Tabela 1.6 (hematócrito, clearance de creatinina, FC, sexo, IC, doença vascular, diabetes, PAS), máximo 96. A diretriz não traz cortes de categoria no texto lido: mostra só a soma. Lacunas entre faixas da tabela foram fechadas pelo limite inferior da faixa seguinte: conferir no PDF.
- Fora: GRACE (nomograma em figura), HEART (sem tabela de pontos no texto).
