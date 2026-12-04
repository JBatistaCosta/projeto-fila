# Privacidade: uso de APIs públicas de endereçamento (CEP)

Decisão do João (2026-11-25). Orientação técnica, **não parecer jurídico**: quem responde pela política é o responsável pelo sistema (e, quando houver, o DPO/encarregado).

## O que o sistema faz
- Nos cadastros de paciente e de local de atendimento (módulo Prescrição), ao digitar um CEP completo (8 números), o navegador consulta a **BrasilAPI** (`https://brasilapi.com.br/api/cep/v2/{cep}`, API aberta que reúne Correios, ViaCEP e WideNet) para sugerir rua, bairro, cidade e UF.
- **Sai do sistema só o CEP** (8 números). Nenhum nome, CPF, CNS, telefone, e-mail, ID de paciente ou do médico vai junto. A requisição é feita sem cookies (`credentials: 'omit'`) e sem referenciador (`referrerPolicy: 'no-referrer'`).
- O resultado só preenche campos **vazios**; o médico confere. Se a consulta falhar, demorar mais de 5 s ou não achar o CEP, o preenchimento segue manual.
- O CEP é dado de localidade (agrupa muitos endereços), mas combinado ao paciente forma dado pessoal; por isso nada do cadastro é enviado, só o número do CEP.

## Serviços consultados (ordem)
1. **Cache no próprio navegador** (30 dias; só CEP → rua/bairro/cidade/UF, sem dado de paciente).
2. **BrasilAPI** (`brasilapi.com.br`).
3. **ViaCEP** (`viacep.com.br`): reserva quando a BrasilAPI falha e também fonte do código IBGE do município (a BrasilAPI não informa). Mesmas regras: só os 8 números do CEP, sem cookies nem referenciador.

## Texto sugerido para a Política de Privacidade / Termos
> **Consulta de endereço.** O sistema utiliza APIs públicas de endereçamento para o autopreenchimento cadastral. Para isso é enviado apenas o CEP digitado, sem qualquer informação que identifique o paciente, o profissional ou a instituição, e sem cookies ou rastreadores. O preenchimento sugerido deve ser conferido pelo usuário, e o cadastro pode ser feito manualmente a qualquer momento.

(Equivalente à redação pedida: "o sistema utiliza APIs públicas de endereçamento para autopreenchimento cadastral sem compartilhamento de dados identificáveis".)

## Estado atual
- **O repositório ainda não tem página de política de privacidade/termos.** O texto acima está pronto para entrar quando ela existir (ou para ser enviado ao DPO do hospital).
- Aviso curto já aparece junto do campo CEP ("Buscando endereço…", "Endereço preenchido pelo CEP").
- Se a BrasilAPI sair do ar, o fluxo manual continua; trocar de provedor é mudar `URL_CEP` e o mapeamento em `public/src/utils/buscaCep.js` (testes: `buscaCep.test.mjs`).
