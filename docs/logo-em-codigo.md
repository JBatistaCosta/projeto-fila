# Logo em código (cabeçalho da receita sem Firebase Storage)

**Por quê:** o Storage ficou indisponível, então o upload de imagem do cabeçalho (PR #134) não funcionava. Agora o logo pode ser guardado **como código dentro do documento do local** (`user_profiles/{uid}/locais_atendimento/{id}`, campos `logoEsquerda` e `logoDireita`), sem enviar arquivo.

## Como usar (módulo do médico)
Aba **Locais → Editar → Imagens do cabeçalho**: ao lado de "Escolher" há o botão **🎨 Logo em código**. A janela tem duas abas:
- **📷 Converter imagem**: escolhe PNG/JPEG/WEBP. Modo *Vetor colorido* (padrão): reduz a imagem a 2–8 cores (k-means), traça cada cor e gera um SVG colorido; opções: número de cores, **escala de cinza**, tirar o fundo branco (fica transparente), remover pontinhos e cantos suaves. Modo *Vetor de uma cor*: traça os contornos e gera um SVG de **uma cor** (cor da imagem, preto ou outra), com sensibilidade do preto (automática por Otsu ou manual), remoção de pontinhos, inverter (logo clara em fundo escuro) e cantos suaves. Modo *Imagem pequena*: para logo colorido ou foto; reduz e guarda PNG/JPEG em base64 (até ~120 KB).
- **✏️ Criar com texto**: nome + linha menor + forma (só texto, cruz, círculo ou quadrado com iniciais) + letra + cor. A largura do texto é fixa (`textLength`), então sai igual em qualquer computador.
Depois "Usar este logo" e "Salvar local". O botão "Escolher (Storage)" (upload) continua existindo; se falhar, o aviso manda usar o botão novo.

**Storage ou código (por canto):** os dois logos podem existir juntos. Quando há os dois, aparecem os botões **Usar na receita: Logo em código / Imagem do Storage**; com só um, ele vale. Campos do local: `logoX` (https do Storage) + `logoXPath`, `logoXCodigo` (data:) e `logoXUsar` ('storage' | 'codigo'; sem escolha gravada, o em código vence). `logoEfetivo(local, 'Esquerda'|'Direita')` devolve o que sai no cabeçalho (`localParaConfig` já usa).

**Link (https):** ao lado de "Escolher (Storage)" há o campo **"ou cole o link da imagem"** + botão **🔗 Usar link**. Aceita só `https://` sem espaços (até 500 caracteres). O link é gravado no mesmo campo `logoX` da imagem do Storage (sem `logoXPath`, então nunca tenta apagar nada no Storage) e entra na opção "Imagem (Storage ou link)" de "Usar na receita". Limite: o link precisa abrir a imagem sem login e continuar no ar; se cair, o cabeçalho fica sem o logo (o sistema não confere o link). Só no módulo do médico (locais).

## Como funciona
- `public/src/utils/logoVetor.js` (puro, com teste): `vetorizar` (binariza, traça bordas entre pixels, simplifica com Douglas-Peucker; se passar de 40 KB simplifica mais até caber), `montarLogoTexto`, `sanitizarSvg`, `svgParaDataUri`/`dataUriParaSvg`, `logoValido`.
- `public/src/utils/logoNavegador.js` (canvas): lê os pixels e gera a imagem pequena. `public/src/ui/LogoDialog.js`: a janela. Ligação em `prescricaoApp.js` (`data-logo-codigo`, estado `imgForm[lado].codigo`).
- O valor (`logoXCodigo`) vira um endereço `data:image/svg+xml;utf8,...` (ou `data:image/png|jpeg|webp;base64,...`) no mesmo campo de URL que a receita, o atestado e os pedidos de exames já leem em `<img src>`. **Nenhum código de impressão mudou.**
- **Segurança:** `normalizarLocal` só aceita https, SVG que passe em `sanitizarSvg` (lista fechada de tags e atributos; sem script, estilo, `url()`, imagem externa, `foreignObject`) ou imagem base64 de tipo conhecido. Imagem dentro de `<img>` nunca executa script, e a lista fechada protege ainda assim.
- Tamanho: cada logo ≤ ~100 KB; o documento do Firestore aceita 1 MiB. Sem mudança em regras nem em Storage (publicar só o **hosting**).

## Limites (a conferir pelo João)
- `vetorizarCores` (mesmo arquivo): paleta k-means, um caminho por cor (as maiores primeiro) com traço fino da mesma cor para cobrir emendas; fundo branco/transparente não é pintado. Logo com degradê ou fotos: usar "Imagem pequena" ou aumentar o número de cores.
- Fonte do logo por texto depende das fontes do computador (Arial/Georgia/Courier ou similares).
- **Unidades:** o botão 🎨 também está nos logos das configurações da unidade (`main.js`/`ui/templates/settings.js` e `institution_dashboard.html/js`, atributo `data-logo-codigo`). Lá o logo em código **substitui** o `logo1_url`/`logo2_url` ao clicar em "Salvar Configurações" (não há escolha Storage/código por canto; para voltar ao Storage, escolha o arquivo de novo). Os campos continuam sendo lidos como `<img src>`. Super Admin (`admin.js`, `InstitutionsManager.js`) ainda só usa Storage. Sem teste de navegador nessas telas (só `node --check`); João deve testar.

## Clínica particular
Clínica particular (`clinica.html`): Agenda → Horários → "Editar expediente e duração" agora tem a seção **Logo da clínica** (🎨 Logo em código / Remover). O logo fica em `clinicas/{id}.config.logo` (só `data:`; só admin grava; regra `configClinicaValida` aceita `logo` até 130 mil caracteres e só `data:image/...`; **publicar regras**) e sai no cabeçalho do **recibo** (`CaixaClinicaView.cabecalho`). Impressão do caixa e agenda ainda sem logo. Sem emulador aqui: o teste de regras (`tests/firestore/clinica.rules.test.mjs`) foi escrito mas **não foi executado**.

## Testes
`node --test public/src/utils/logoVetor.test.mjs public/src/utils/locaisMedico.test.mjs`; navegador: `tests/browser/prescricaoMedico.e2e.mjs` (passo "logo em código").

## Logo da clínica (configuração)
Em Clínica › "Expediente e duração" › Logo da clínica: logo em código **ou link https** (`clinicas/{id}.config.logo`, regra `configClinicaValida` aceita `data:` até 130 mil caracteres ou https até 500). Aparece no recibo, no caixa impresso e na agenda impressa (`htmlAgendaImpressao({ logo })`, `htmlCaixaImpressao({ logo })`). Publicar hosting + regras.
