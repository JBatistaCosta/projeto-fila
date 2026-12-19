# Laudos de ultrassonografia (aba "Laudos US", módulo do médico)

Etapa 1 (dezembro/2026, PR #380) etapa 2 (abdome superior, vias urinárias e pelve feminina) e etapa 3 (exames segmentares). Ajuda o médico a **montar** o laudo de ultrassom. Quem decide, escreve a impressão e assina é o médico.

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
4. Obstetrícia e medidas calculadas (idade gestacional exige tabela de fonte aberta).
5. Modelos próprios do médico (editor de frases) e importar/exportar JSON.
Depois, se o João pedir: envio ao paciente por link, ditado por voz, assinatura digital.
