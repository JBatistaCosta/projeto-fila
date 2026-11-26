# Política de Privacidade e Termos de Uso

Decisão do João (2026-11-26). **Orientação técnica, não parecer jurídico.** Antes de divulgar de forma ampla, o texto deve passar por advogado e, quando houver, pelo DPO/encarregado.

## Onde está
- Página: `public/privacidade.html` (estática, sem login, aberta em `/privacidade.html`). Seções: quem somos, dados tratados, finalidades, serviços de terceiros, envio de documentos, consulta de CEP, segurança e prazos, direitos do titular (LGPD art. 18) e termos de uso.
- Links visíveis: rodapé de `index.html` (login/sistema), `prescricao.html` (módulo do médico), `d.html` (página do link enviado ao paciente) e `verificar.html` (verificação de receita).

## O que ainda precisa ser preenchido (marcado em `data-preencher` na página)
1. Responsável pelo sistema (nome/razão social e CPF/CNPJ).
2. E-mail de contato / encarregado (DPO).
3. Foro (comarca).
Depois disso, remover o aviso "Texto em revisão" (`id="aviso-minuta"`) e subir a versão/data no topo.

## Pontos que o texto afirma e que o código sustenta (conferir se mudarem)
- BrasilAPI recebe só o CEP: ver `privacidade-apis-publicas.md` (`utils/buscaCep.js`).
- Envio de documentos: link com validade, senha de 4 caracteres junto do link, PDF apagado ao vencer/revogar, e-mail pelo Resend sem conteúdo clínico, WhatsApp só com mensagem pronta: ver `envio-digital-documentos.md`.
- Dados sensíveis escondidos por padrão (botão do olho), fechamento da sessão por inatividade, regras do Firestore por usuário: ver `prescricao-medico.md`.
- O servidor nunca guarda certificado nem senha do médico (assinatura ICP-Brasil via Certillion, hoje desligada): ver `receita-assinatura-digital.md`.
- IA (Gemini) só em organização de catálogo/bulas, não com dados de paciente (`functions/aiEnrichment.js`). **Conferir se isso continua verdadeiro** ao criar qualquer função de IA nova.

## Regra para o futuro
Qualquer novo serviço externo que receba dado de pessoa (API, e-mail, mensageria, IA, analytics) exige: decisão do João, linha na tabela da seção 4 da página e atualização da versão/data. Pontos que a revisão jurídica deve olhar: base legal para dado de saúde (LGPD art. 11), papel de controlador/operador entre médico, unidade e REGEXMED, transferência internacional (Google, Resend, Meta/WhatsApp), prazo de guarda de prontuário, limitação de responsabilidade e foro.
