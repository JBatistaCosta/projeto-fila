# Laudos de ultrassonografia (aba "Laudos US", módulo do médico)

Etapa 1 (dezembro/2026, PR #380) etapa 2 (abdome superior, vias urinárias e pelve feminina) etapa 3 (exames segmentares) etapa 4 (obstetrícia) e etapa 5 (meus modelos). Ajuda o médico a **montar** o laudo de ultrassom. Quem decide, escreve a impressão e assina é o médico.

## Como funciona
- Aba **Laudos US** (ao lado de Resultados). Lista de exames: *gerais* (abdome total, abdome superior, vias urinárias, pelve feminina) e *segmentares* (tireoide, partes moles, mamas, bolsa escrotal, cervical, musculoesquelético, Doppler venoso de membros inferiores, Doppler de carótidas e vertebrais). **Novo laudo** abre o formulário.
- Cada estrutura (fígado, rim direito, lobo direito da tireoide...) começa como **Normal**, com a frase padrão. O médico pode marcar **Alterado** (aparecem opções com frase pronta e um campo de descrição livre) ou **Não avaliado** ("Não avaliado." no laudo). Opções do mesmo `grupo` (ex.: grau da esteatose) se excluem.
- **Medidas** numéricas por estrutura (aceita vírgula). Cálculo mostrado na tela e no laudo, marcado "(calculado)": **volume do elipsoide** = comprimento × largura × diâmetro AP × fator: π/6 (≈ 0,524) nos órgãos em geral e **0,479 na tireoide** (Brunn et al. 1981, adotado pela OMS). Só fórmula geométrica: **nenhum valor de referência** e nenhuma classificação.
- **Impressão diagnóstica** escrita pelo médico (uma conclusão por linha, obrigatória). O botão "Sugerir a partir dos achados" só copia as frases das opções marcadas (ou "sem alterações significativas"); nunca vira conduta nem recomendação.
- Campos: paciente (busca padrão, **nome obrigatório**), data do exame (`CampoData`), indicação clínica, comentários.
- **Imprimir** (cabeçalho do local, como o atestado; sem QR, assinatura manuscrita), **Copiar texto** e histórico paginado (10 por página, Copiar texto e Reimprimir, que reabre o formulário com os mesmos dados). A tela fecha por inatividade (10 min).

## Dados e privacidade
- Histórico: `user_profiles/{uid}/laudos_us` (estado do formulário + texto; só o próprio médico; **publicar as regras**). Excluir o paciente apaga os laudos dele.
- Nada vai a serviço externo; sem IA.

## Conteúdo clínico: a conferir
Todas as frases (normal, achados, impressões) em `public/src/data/laudosUs.js` são **texto de partida "a conferir"** (`status: 'a_conferir'`). Só o João marca "revisado". Não entram valores de referência.

## Código
- `public/src/data/laudosUs.js` (modelos), `utils/laudoUs.js` (motor: estado, achados, cálculo, validação, texto, HTML, registro; sem Firebase), `ui/LaudoUsView.js` (HTML da aba), ligação em `prescricaoApp.js` (`htmlAbaLaudosUs`, `ligarLaudosUs`, `imprimirLaudo`), serviço em `services/medicoSoloService.js` (`registrarLaudoUs`, `listarLaudosUsRecentes`).
- Exame novo = entrada em `MODELOS_LAUDO_US` (`validarModelo` confere a estrutura no teste) + teste.
- Testes: `node --test public/src/utils/laudoUs.test.mjs public/src/ui/LaudoUsView.test.mjs`; navegador `tests/browser/prescricaoMedico.e2e.mjs` (passo "laudos US").

## Próximas etapas (plano aprovado)
2. ✔ Feita: abdome superior (fígado, vias biliares, vesícula, pâncreas, baço, líquido livre), vias urinárias (rins, bexiga e próstata com volume calculado) e pelve feminina (útero, endométrio, ovários com volume, fundo de saco, bexiga). Pelve masculina/obstétrica ficam para depois.
3. ✔ Feita: partes moles, mamas, bolsa escrotal, cervical, musculoesquelético e Doppler vascular (venoso de MMII; carótidas e vertebrais). Doppler guarda só medidas digitadas (velocidades, espessura médio-intimal), sem classificar estenose, e BI-RADS não entra: o médico descreve nos comentários e escreve a conclusão. Região/lado do exame vai na indicação clínica e nos comentários.
4. ✔ Feita: obstetrícia do 1º trimestre e do 2º/3º trimestres (grupo "Obstetrícia"). Cálculos (`CALCULOS` em `utils/laudoUs.js`, só mostram o número e a conclusão é do médico):
   - **Idade gestacional pelo CRL** (INTERGROWTH-21st, Papageorghiou et al., Ultrasound Obstet Gynecol 2014): GA (dias) = 40,9041 + 3,21585·√CRL + 0,348956·CRL, CRL em mm; lida no texto aberto https://media.tghn.org/articles/CRL_standards.pdf. Válida de 9+0 a 13+6 semanas; fora disso mostra "fora do intervalo do método".
   - **Idade gestacional pela biometria** (Hadlock et al., Radiology 1984;152:497, Tabela 1; cm → semanas; cópia aberta em https://obgyn.utoronto.ca/sites/default/files/Hadlock%20Radiology%201984.pdf): BPD, CC, CA e fêmur isolados e a combinação de 4 parâmetros (10,85 + 0,060·CC·F + 0,670·DBP + 0,168·CA). Válida de 12 a 42 semanas. O OCR do PDF concordou com as fórmulas conhecidas; **o João deve conferir as constantes no artigo**.
   - **Peso fetal estimado** (Hadlock et al., Am J Obstet Gynecol 1985;151:333; 4 medidas): log10(peso g) = 1,3596 − 0,00386·CA·F + 0,0064·CC + 0,00061·DBP·CA + 0,0424·CA + 0,174·F. Fonte secundária conferida: LOINC (findacode.com/loinc/11735-8). **Sem percentil nem comparação com a IG pela DUM**: não há tabela aberta lida; a conclusão (adequação ao crescimento) é do médico.
   - **ILA**: só a soma dos 4 quadrantes; sem classificação (oligo/polidrâmnio é marcado pelo médico).
   Ficam fora: morfológico detalhado, Doppler obstétrico (precisa de tabelas), percentis (INTERGROWTH/Hadlock) e DPP/IG pela DUM.
5. ✔ Feita: **Meus modelos**. Em "Copiar para editar" (em qualquer exame pronto), "+ Novo modelo" ou "Importar modelo" o médico abre o editor: título, estruturas (nome e frase de "Normal") e opções (nome, frase do achado, frase sugerida na impressão, grupo). Medidas e cálculos do exame copiado são mantidos (não editáveis ali). Usar, Editar, Duplicar, Exportar (arquivo `.json`) e Excluir; lista paginada. Modelos em `user_profiles/{uid}/modelos_laudo_us` (**publicar as regras**). O laudo emitido com modelo pessoal guarda uma **cópia do modelo** no histórico (reimprimir sai igual mesmo se o modelo mudar ou for excluído). Texto do modelo pessoal é do médico e **não é revisado** pelo sistema. Importar abre o arquivo no editor para conferir antes de salvar (nunca grava em silêncio). Código: `utils/modelosLaudoUs.js` (normalizar, validar, copiar, exportar/ler JSON; formato `laudo-us-modelo`, versão 1), `ui/ModelosLaudoUsView.js`, ligação `ligarModelosLaudoUs` em `prescricaoApp.js`; testes `node --test public/src/utils/modelosLaudoUs.test.mjs public/src/ui/ModelosLaudoUsView.test.mjs`.
Depois, se o João pedir: envio ao paciente por link, ditado por voz, assinatura digital.

## Referências bibliográficas
Cada laudo mostra, na tela, o bloco recolhível **Referências bibliográficas** (não vai para a impressão), com citação, link e para que serve. Lista única em `REFERENCIAS_LAUDO_US` (`data/laudosUs.js`); cada modelo aponta as suas em `referencias`; o teste confere que os ids existem e que os links são https. **As frases dos modelos (normal, achados, impressões) são texto de partida "a conferir" e não têm fonte própria**; as referências sustentam as fórmulas e a estrutura dos exames. Só entram fontes cuja existência foi conferida em página aberta.

- Papageorghiou AT, Kennedy SH, Salomon LJ, et al. International standards for early fetal size and pregnancy dating based on ultrasound measurement of crown-rump length in the first trimester of pregnancy. Ultrasound Obstet Gynecol. 2014 (INTERGROWTH-21st). https://media.tghn.org/articles/CRL_standards.pdf
- Hadlock FP, Deter RL, Harrist RB, Park SK. Estimating fetal age: computer-assisted analysis of multiple fetal growth parameters. Radiology. 1984;152(2):497-501. https://obgyn.utoronto.ca/sites/default/files/Hadlock%20Radiology%201984.pdf
- Hadlock FP, Harrist RB, Sharman RS, Deter RL, Park SK. Estimation of fetal weight with the use of head, body, and femur measurements: a prospective study. Am J Obstet Gynecol. 1985;151(3):333-337 (fórmula conferida no LOINC: https://www.findacode.com/loinc/11735-8--efw-from-acbpdflhadlock85.html).
- Brunn J, Block U, Ruf G, Bos I, Kunze WP, Scriba PC. Volumetrie der Schilddrüsenlappen mittels Real-time-Sonographie. Dtsch Med Wochenschr. 1981;106(41):1338-1340 (citação conferida só em fonte secundária: https://epub.ub.uni-muenchen.de/8412/).
- AIUM, ACR, SPR, SRU. Practice Parameter for the Performance of an Ultrasound Examination of the Abdomen or Retroperitoneum (2021). https://AIUM.ORG/resources/practice-parameters
- AIUM. Practice Parameter for the Performance of a Scrotal Ultrasound Examination. https://www.aium.org/resources/practice-parameters/scrotal
- AIUM. Practice Parameter for the Performance of Detailed Second- and Third-Trimester Diagnostic Obstetric Ultrasound Examinations (2019). https://aium.org/resources/practice-parameters/obstetric-(detailed-2nd-3rd-trimester-anatomy)
- Salomon LJ, et al. ISUOG practice guidelines: performance of first-trimester fetal ultrasound scan. Ultrasound Obstet Gynecol. 2013;41:102-113. https://ub01.uni-tuebingen.de/xmlui/handle/10900/120725
- Khalil A, et al. ISUOG Practice Guidelines: performance of third-trimester obstetric ultrasound scan. Ultrasound Obstet Gynecol. 2024;63:131-147. https://doi.org/10.1002/uog.27538

Sem referência própria ainda: mamas, partes moles, cervical, musculoesquelético, Doppler (carótidas e venoso) e pelve feminina (não achei página aberta confirmada; o João pode indicar as diretrizes que prefere, por exemplo as do CBR/Febrasgo/SBACV, e eu incluo).
