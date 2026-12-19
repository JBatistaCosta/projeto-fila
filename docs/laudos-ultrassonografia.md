# Laudos de ultrassonografia (aba "Laudos US", módulo do médico)

Etapa 1 (dezembro/2026, PR #380) etapa 2 (abdome superior, vias urinárias e pelve feminina) etapa 3 (exames segmentares) e etapa 4 (obstetrícia). Ajuda o médico a **montar** o laudo de ultrassom. Quem decide, escreve a impressão e assina é o médico.

## Como funciona
- Aba **Laudos US** (ao lado de Resultados). Lista de exames: *gerais* (abdome total, abdome superior, vias urinárias, pelve feminina) e *segmentares* (tireoide, partes moles, mamas, bolsa escrotal, cervical, musculoesquelético, Doppler venoso de membros inferiores, Doppler de carótidas e vertebrais). **Novo laudo** abre o formulário.
- Cada estrutura (fígado, rim direito, lobo direito da tireoide...) começa como **Normal**, com a frase padrão. O médico pode marcar **Alterado** (aparecem opções com frase pronta e um campo de descrição livre) ou **Não avaliado** ("Não avaliado." no laudo). Opções do mesmo `grupo` (ex.: grau da esteatose) se excluem.
- **Medidas** numéricas por estrutura (aceita vírgula). Cálculo mostrado na tela e no laudo, marcado "(calculado)": **volume do elipsoide** = comprimento × largura × diâmetro AP × 0,52 (tireoide). Só fórmula geométrica: **nenhum valor de referência** e nenhuma classificação.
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
5. Modelos próprios do médico (editor de frases) e importar/exportar JSON.
Depois, se o João pedir: envio ao paciente por link, ditado por voz, assinatura digital.
